'use strict';
// TP-Link's plugs, Kasa and Tapo (3.9.64). They speak in one of two ways:
//
//   • the old one, on port 9999: anybody in the home network may ask, no login. Kasa plugs as they were sold for years.
//   • the new one ("KLAP"), on port 80: the same questions, wrapped up with a key made from the owner's TP-Link login. A plug
//     can change over to it with an update of its own (HS103 with firmware 1.1.3 has).
//
// And two languages: Kasa's ("system": {"set_relay_state"…}) and the newer one of Tapo and some Kasa plugs ("set_device_info").
// Which plug wants what is found out by asking it, not by its model. The login itself is not kept: only the codes that
// are made from it, which is all a plug ever checks. How it goes was learnt from the python-kasa project, and is tested
// against it.
const crypto = require('crypto'), dgram = require('dgram'), net = require('net');
const { oops, request, open, hostsOf, sweep } = require('./net');

const md5 = (...b) => crypto.createHash('md5').update(Buffer.concat(b)).digest();
const sha1 = (...b) => crypto.createHash('sha1').update(Buffer.concat(b)).digest();
const sha256 = (...b) => crypto.createHash('sha256').update(Buffer.concat(b)).digest();
const T = (s) => Buffer.from(String(s), 'utf8');
const mac12 = (m) => String(m || '').replace(/[^0-9a-f]/gi, '').toUpperCase();

// ── the old way ──────────────────────────────────────────────────────────────
function hide(buf) { let k = 171; const out = Buffer.alloc(buf.length); for (let i = 0; i < buf.length; i++) out[i] = k = k ^ buf[i]; return out; }
function show(buf) { let k = 171; const out = Buffer.alloc(buf.length); for (let i = 0; i < buf.length; i++) { out[i] = k ^ buf[i]; k = buf[i]; } return out; }
function askOld(host, msg, { ms = 4000, port = 9999 } = {}) {
  return new Promise((done, no) => {
    const s = net.connect({ host, port }); let got = Buffer.alloc(0), over = false;
    const end = (e, v) => { if (over) return; over = true; clearTimeout(timer); s.destroy(); if (e) no(e.kind ? e : oops('silent', e.code || e.message)); else done(v); };
    const timer = setTimeout(() => end(oops('silent', 'timeout')), ms);
    s.on('error', (e) => end(e)); s.on('close', () => end(oops('silent', 'cut off')));
    s.on('connect', () => { const b = hide(T(JSON.stringify(msg))), n = Buffer.alloc(4); n.writeUInt32BE(b.length); s.write(Buffer.concat([n, b])); });
    s.on('data', (c) => {
      got = Buffer.concat([got, c]); if (got.length < 4) return;
      const n = got.readUInt32BE(0); if (n > 1e6) return end(oops('odd', 'too long an answer'));
      if (got.length >= n + 4) { try { end(null, JSON.parse(show(got.subarray(4, n + 4)).toString('utf8'))); } catch { end(oops('odd', 'not JSON')); } }
    });
  });
}

// ── the new way ──────────────────────────────────────────────────────────────
const codeOf = (user, pass) => ({ v1: md5(md5(T(user)), md5(T(pass))).toString('hex'), v2: sha256(sha1(T(user)), sha1(T(pass))).toString('hex') });
// What is kept of a login: the codes it can stand for. The app writes the address in small letters for some plugs, and
// some go by the password they were set up with
function login({ user, pass }) {
  const u = String(user || '').trim(), p = String(pass || ''), small = u.toLowerCase();
  const all = [[u, p], [small, p], [u, 'kasaSetup'], [small, 'kasaSetup']], seen = new Set();
  return { who: u.replace(/^(.).*(@.*)$/, '$1…$2').slice(0, 80), codes: all.filter(([a, b]) => !seen.has(a + '\n' + b) && seen.add(a + '\n' + b)).map(([a, b]) => codeOf(a, b)) };
}
// plugs that never saw an account answer to one of these
const NO_ACCOUNT = [['kasa@tp-link.net', 'kasaSetup'], ['test@tp-link.net', 'test'], ['', '']].map(([a, b]) => codeOf(a, b));

const sessions = new Map();      // host:port → { cookie, key, iv, sig, seq, till }
async function shake(host, port, known, ms) {
  const mine = crypto.randomBytes(16), at = `http://${host}:${port}/app/`, type = { 'Content-Type': 'application/octet-stream' };
  const one = await request(at + 'handshake1', { method: 'POST', headers: type, body: mine, ms });
  if (one.status !== 200 || one.body.length !== 48) throw oops('odd', `HTTP ${one.status} to the first word`);
  const its = one.body.subarray(0, 16), proof = one.body.subarray(16); let found = null;
  for (const c of [...((known && known.codes) || []), ...NO_ACCOUNT]) {
    const v2 = Buffer.from(c.v2, 'hex'), v1 = Buffer.from(c.v1, 'hex');
    if (sha256(mine, its, v2).equals(proof)) { found = { code: v2, answer: sha256(its, mine, v2) }; break; }
    if (sha256(mine, v1).equals(proof)) { found = { code: v1, answer: sha256(its, v1) }; break; }
  }
  if (!found) throw oops('login');
  const jar = [].concat(one.headers['set-cookie'] || []).join(';'), id = (jar.match(/TP_SESSIONID=([^;,\s]+)/) || [])[1], lasts = Number((jar.match(/TIMEOUT=(\d+)/) || [])[1]) || 86400, cookie = id ? { Cookie: 'TP_SESSIONID=' + id } : {};
  const two = await request(at + 'handshake2', { method: 'POST', headers: { ...type, ...cookie }, body: found.answer, ms });
  if (two.status !== 200) throw oops('odd', `HTTP ${two.status} to the second word`);
  const of = (word) => sha256(T(word), mine, its, found.code), iv = of('iv');
  return { cookie, key: of('lsk').subarray(0, 16), iv: iv.subarray(0, 12), seq: iv.readInt32BE(28), sig: of('ldk').subarray(0, 28), till: Date.now() + Math.max(60, lasts - 1200) * 1000 };
}
const word4 = (n) => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b; };
async function askNew(host, port, msg, known, ms = 4000) {
  const at = `${host}:${port}`;
  for (let go = 0; ; go++) {
    let s = sessions.get(at);
    if (!s || s.till < Date.now()) { s = await shake(host, port, known, ms); sessions.set(at, s); }
    s.seq = (s.seq + 1) | 0;
    const iv = Buffer.concat([s.iv, word4(s.seq)]), c = crypto.createCipheriv('aes-128-cbc', s.key, iv), sealed = Buffer.concat([c.update(T(JSON.stringify(msg))), c.final()]), seq = s.seq;
    let r; try { r = await request(`http://${at}/app/request?seq=${seq}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', ...s.cookie }, body: Buffer.concat([sha256(s.sig, word4(seq), sealed), sealed]), ms }); }
    catch (e) { sessions.delete(at); throw e; }
    if (r.status !== 200) { sessions.delete(at); if (go) throw oops('odd', `HTTP ${r.status}`); continue; }      // it was started again, say, and knows nobody any more
    try {
      const d = crypto.createDecipheriv('aes-128-cbc', s.key, iv); return JSON.parse(Buffer.concat([d.update(r.body.subarray(32)), d.final()]).toString('utf8'));
    } catch { sessions.delete(at); throw oops('odd', 'could not be read'); }
  }
}

// ── the two languages ────────────────────────────────────────────────────────
const say = (p, msg, known, ms) => (p.way === 'old' ? askOld(p.host, msg, { ms, port: p.port || 9999 }) : askNew(p.host, p.port || 80, msg, known, ms));
const fine = (part) => { if (!part || (part.err_code && part.err_code !== 0)) throw oops('odd', part ? `error ${part.err_code}` : 'no such answer'); return part; };
async function kasa(p, target, cmd, arg, known, ms) {
  const r = await say(p, { ...(p.child ? { context: { child_ids: [p.child] } } : null), [target]: { [cmd]: arg } }, known, ms);
  return fine(r && r[target] && r[target][cmd]);
}
async function tapo(p, method, params, known, ms) {
  const plainAsk = (m, a) => ({ method: m, ...(a ? { params: a } : null), request_time_milis: Date.now(), terminal_uuid: 'bG9uZXN0cmlrZQ==' });
  let r = await say(p, p.child ? plainAsk('control_child', { device_id: p.child, requestData: { method, params } }) : plainAsk(method, params), known, ms);
  if (p.child && r && r.error_code === 0) r = (r.result && r.result.responseData) || r;
  if (!r || r.error_code !== 0) throw oops(r && (r.error_code === -1501 || r.error_code === 1111) ? 'login' : 'odd', r ? `error ${r.error_code}` : 'no such answer');
  return r.result || {};
}
const b64 = (s) => { try { return Buffer.from(String(s || ''), 'base64').toString('utf8').trim(); } catch { return ''; } };
const plug = (host, port, way, kind, mac, model, name, more) => ({ key: mac12(mac) || host, name: name || model || 'Kasa', model: String(model || '').replace(/\(.*$/, ''), host, port, way, kind, ...more });

// What is at an address: its outlets, each a plug of its own
async function meet(host, known, { way, port, ms } = {}) {
  const p = { host, port, way };
  let info = null;
  try { const r = await say(p, { system: { get_sysinfo: {} } }, known, ms); info = r && r.system && r.system.get_sysinfo; } catch (e) { if (e.kind !== 'odd' || way === 'old') throw e; }
  if (info && !info.err_code) {
    const mac = info.mac || info.mic_mac || info.ethernet_mac, type = String(info.mic_type || info.type || ''); if (type && !/PLUG|SWITCH/i.test(type)) return [];      // a lamp, a camera
    const meter = /ENE/.test(info.feature || '');
    if (Array.isArray(info.children) && info.children.length) return info.children.map((c) => plug(host, port, way, 'kasa', mac, info.model, c.alias, { child: String(c.id), key: `${mac12(mac)}-${c.id}`, on: c.state === 1, meter }));
    return info.relay_state == null ? [] : [plug(host, port, way, 'kasa', mac, info.model, info.alias, { on: info.relay_state === 1, meter })];
  }
  const d = await tapo(p, 'get_device_info', null, known, ms), type = String(d.type || '');
  if (type && !/PLUG|SWITCH/i.test(type)) return [];
  if (d.device_on == null) {      // a strip: its outlets are devices of their own
    const list = (await tapo(p, 'get_child_device_list', { start_index: 0 }, known, ms)).child_device_list || [];
    return list.filter((c) => c && c.device_id).map((c, i) => plug(host, port, way, 'tapo', d.mac, d.model, b64(c.nickname) || `${d.model} ${i + 1}`, { child: c.device_id, key: `${mac12(d.mac)}-${c.device_id}`, on: !!c.device_on, meter: null }));
  }
  return [plug(host, port, way, 'tapo', d.mac, d.model, b64(d.nickname), { on: !!d.device_on, meter: null })];
}

// ── looking for them ─────────────────────────────────────────────────────────
// Every address is asked in both ways at once; it takes three seconds for a whole home network
let hello = null;
function helloNew() {
  if (hello) return hello;
  const { publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 });
  const body = T(JSON.stringify({ params: { rsa_key: publicKey.export({ type: 'spki', format: 'pem' }) } })), head = Buffer.alloc(16);
  head[0] = 2; head[1] = 0; head.writeUInt16BE(1, 2); head.writeUInt16BE(body.length, 4); head[6] = 17; head[7] = 0; crypto.randomBytes(4).copy(head, 8); head.writeUInt32BE(0x5a6b7c8d, 12);
  const all = Buffer.concat([head, body]); all.writeUInt32BE(require('zlib').crc32(all), 12);
  return (hello = all);
}
function shout(hosts, { ms = 2600, ports = [9999, 20002] } = {}) {
  return new Promise((done) => {
    const s = dgram.createSocket('udp4'), got = new Map(), old = hide(T('{"system":{"get_sysinfo":{}}}')), fresh = helloNew(); let over = false;
    const end = () => { if (over) return; over = true; try { s.close(); } catch { /* it is */ } done([...got.values()]); };
    s.on('error', end);
    s.on('message', (m, from) => {
      try {
        if (from.port === ports[0]) { const i = JSON.parse(show(m).toString('utf8')).system.get_sysinfo; if (i) got.set(from.address, { host: from.address, way: 'old', port: ports[0] }); }
        else if (from.port === ports[1] && !got.has(from.address)) {
          const r = JSON.parse(m.subarray(16).toString('utf8')).result || {}, e = r.mgt_encrypt_schm || {};
          if (/PLUG|SWITCH/i.test(String(r.device_type || ''))) got.set(from.address, { host: from.address, way: 'new', port: Number(e.http_port) || 80, model: String(r.device_model || '').replace(/\(.*$/, ''), mac: r.mac });
        }
      } catch { /* somebody else's */ }
    });
    s.bind(0, async () => {
      for (let round = 0; round < 2 && !over; round++) {
        for (let i = 0; i < hosts.length && !over; i++) {
          s.send(old, ports[0], hosts[i], () => {}); s.send(fresh, ports[1], hosts[i], () => {});
          if (i % 32 === 31) await new Promise((r) => setTimeout(r, 8));
        }
        await new Promise((r) => setTimeout(r, Math.min(500, ms / 4)));
      }
    });
    setTimeout(end, ms);
  });
}
// Where such a call does not get through: knock at each door
async function knock(host, { oldPort = 9999, newPort = 80 } = {}) {
  if (await open(host, oldPort)) return { host, way: 'old', port: oldPort };
  if (!(await open(host, newPort))) return null;
  const r = await request(`http://${host}:${newPort}/app/handshake1`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: crypto.randomBytes(16), ms: 2500 });
  return r.status === 200 && r.body.length === 48 ? { host, way: 'new', port: newPort } : null;
}
async function find({ nets, host, ports }, known) {
  const hosts = host ? [host] : hostsOf(nets), to = ports || {};
  let there = await shout(hosts, { ports: [to.old || 9999, to.udp || 20002], ms: to.ms || (host ? 1500 : 2600) });
  if (!there.length) there = await sweep(hosts, (h) => knock(h, { oldPort: to.old, newPort: to.new }));
  const out = [];
  await Promise.all(there.map(async (t) => {
    try { out.push(...(await meet(t.host, known, { way: t.way, port: t.port, ms: 5000 }))); }
    catch (e) { if (e.kind === 'login') out.push({ ...plug(t.host, t.port, 'new', null, t.mac, t.model || 'Kasa', t.model || 'Kasa'), login: true }); }
  }));
  return out;
}

// ── one plug ─────────────────────────────────────────────────────────────────
async function read(p, known) {
  if (p.kind === 'tapo') {
    const d = await tapo(p, 'get_device_info', null, known);
    let watts = null; if (p.meter !== false) try { const w = await tapo(p, 'get_energy_usage', null, known); watts = Number.isFinite(w.current_power) ? w.current_power / 1000 : null; } catch (e) { if (e.kind === 'silent') throw e; p.meter = false; }
    return { on: !!d.device_on, watts, name: b64(d.nickname) || null };
  }
  const i = await kasa({ ...p, child: null }, 'system', 'get_sysinfo', {}, known), c = p.child ? (i.children || []).find((x) => String(x.id) === p.child) : null;
  if (p.child && !c) throw oops('odd', 'that outlet is gone');
  let watts = null; if (p.meter) try { const w = await kasa(p, 'emeter', 'get_realtime', {}, known); watts = Number.isFinite(w.power_mw) ? w.power_mw / 1000 : Number.isFinite(w.power) ? w.power : null; } catch (e) { if (e.kind === 'silent') throw e; }
  return { on: (c ? c.state : i.relay_state) === 1, watts, name: c ? c.alias : i.alias };
}
const set = (p, on, known) => (p.kind === 'tapo' ? tapo(p, 'set_device_info', { device_on: !!on }, known) : kasa(p, 'system', 'set_relay_state', { state: on ? 1 : 0 }, known));

// Asks the plug itself to switch on again after so many seconds, whatever becomes of us in the meantime. It has one such
// timer. If its owner has it running, it is left alone
async function promise(p, seconds, known) {
  if (p.kind === 'tapo') return false;
  try {
    const had = ((await kasa(p, 'count_down', 'get_rules', {}, known)).rule_list || []); if (had.some((r) => r && r.enable === 1 && r.name !== 'LoneStrike' && Number(r.remain) > 0)) return false;
    if (had.length) await kasa(p, 'count_down', 'delete_all_rules', {}, known);
    await kasa(p, 'count_down', 'add_rule', { enable: 1, delay: Math.ceil(seconds), act: 1, name: 'LoneStrike' }, known); return true;
  } catch (e) { if (e.kind === 'silent' || e.kind === 'login') throw e; return false; }
}
const release = async (p, known) => { if (p.kind !== 'tapo') try { await kasa(p, 'count_down', 'delete_all_rules', {}, known); } catch { /* it runs out by itself */ } };

module.exports = { find, read, set, promise, release, login, forget: (host) => { for (const k of sessions.keys()) if (k.startsWith(host + ':')) sessions.delete(k); }, _: { hide, show, codeOf, askOld, askNew, meet, sessions } };
