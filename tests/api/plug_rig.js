'use strict';
// Pretend smart plugs for the tests (3.9.64): each answers the way the real one does, on an address of its own (127.0.0.x),
// so that looking for them goes over a whole "home network". The Kasa ones were tried with the python-kasa library, which
// is written against the real plugs: it found them, logged in and switched them. (The Shellys' and Tasmotas' passwords
// with Python's own requests library.)
const crypto = require('crypto'), http = require('http'), net = require('net'), dgram = require('dgram');

const PORTS = { old: 19999, udp: 12002, new: 18080 };      // and Shelly's and Tasmota's (LS_PLUG_HTTP_PORT)
const sha = (a, ...b) => crypto.createHash(a).update(Buffer.concat(b.map((x) => (typeof x === 'string' ? Buffer.from(x) : x)))).digest();
const opened = [];
const listen = (s, port, host) => new Promise((done, no) => { s.once('error', no); s.listen(port, host, () => { opened.push(s); done(s); }); });
const bind = (s, port, host) => new Promise((done, no) => { s.once('error', no); s.bind(port, host, () => { opened.push(s); done(s); }); });
const text = (req) => new Promise((done) => { const l = []; req.on('data', (c) => l.push(c)); req.on('end', () => done(Buffer.concat(l))); });
const reply = (res, code, o, headers = {}) => { const b = Buffer.isBuffer(o) ? o : Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)); res.writeHead(code, { 'Content-Length': b.length, ...headers }); res.end(b); };

// what a plug remembers of what was done to it. scale: how much faster than the clock its own timers run
function memory(on = true, scale = 100) {
  const m = { on, log: [], dead: false, deaf: 0, timer: null, scale, note(what) { m.log.push(what); } };
  m.put = (v, why = '') => { m.on = v; m.log.push(`${v ? 'on' : 'off'}${why}`); };
  m.after = (seconds, v) => { clearTimeout(m.timer); m.timer = setTimeout(() => m.put(v, ' by itself'), (seconds * 1000) / m.scale); };
  return m;
}

// ── Kasa: the questions ──────────────────────────────────────────────────────
function iot(m, { mac, name, model = 'HS103(US)', children = null, watts = null, type = 'IOT.SMARTPLUGSWITCH', timers = true }) {
  let rules = [];
  const kids = children && children.map((c, i) => ({ id: `${mac.replace(/:/g, '')}0${i}`, alias: c, m: i ? memory(true, m.scale) : m }));
  const ask = (q) => {
    const who = q.context && kids ? kids.find((k) => k.id === q.context.child_ids[0]) : null, me = who ? who.m : m, out = {};
    for (const [target, cmds] of Object.entries(q)) {
      if (target === 'context') continue; out[target] = {};
      for (const [cmd, arg] of Object.entries(cmds)) {
        const ok = (o) => { out[target][cmd] = { ...o, err_code: 0 }; };
        if (cmd === 'get_sysinfo') ok({ alias: name, model, mac, mic_type: type, sw_ver: '1.1.3 Build 240415 Rel.171212', hw_ver: '5.0', rssi: -51, on_time: 60, feature: watts == null ? 'TIM' : 'TIM:ENE', deviceId: '8006' + mac, ...(kids ? { child_num: kids.length, children: kids.map((k) => ({ id: k.id, alias: k.alias, state: k.m.on ? 1 : 0, on_time: 60 })) } : { relay_state: m.on ? 1 : 0 }) });
        else if (cmd === 'set_relay_state') { me.put(!!arg.state); ok({}); }
        else if (target === 'time') ok(cmd === 'get_timezone' ? { index: 13 } : { year: 2026, month: 12, mday: 30, hour: 17, min: 0, sec: 0 });
        else if (target === 'emeter' && watts != null) ok(me.on ? { power_mw: watts * 1000 } : { power_mw: 0 });
        else if (target === 'count_down' && timers) {
          if (cmd === 'get_rules') ok({ rule_list: rules }); else if (cmd === 'delete_all_rules') { rules = []; clearTimeout(me.timer); ok({}); }
          else { rules = [{ ...arg, id: 'R1', remain: arg.delay }]; me.after(arg.delay, !!arg.act); ok({ id: 'R1' }); }
        } else out[target][cmd] = { err_code: -1, err_msg: 'module not support' };
      }
    }
    return out;
  };
  return { ask, kids, rules: (r) => { rules = r; } };
}
function smart(m, { mac, name, model = 'P110', watts = null, children = null }) {
  const kids = children && children.map((c, i) => ({ id: 'KID' + i, name: c, m: i ? memory(true, m.scale) : m })), b64 = (s) => Buffer.from(s).toString('base64');
  const one = (q, me, kid) => {
    if (q.method === 'get_device_info') return { error_code: 0, result: { device_id: kid ? kid.id : 'D' + mac, model, mac: mac.replace(/:/g, '-'), type: 'SMART.TAPOPLUG', fw_ver: '1.3.1 Build 240621 Rel.162048', hw_ver: '1.0', region: 'US', specs: '', avatar: 'plug', nickname: b64(kid ? kid.name : name), ...(kids && !kid ? {} : { device_on: me.on }) } };
    if (q.method === 'set_device_info') { me.put(!!q.params.device_on); return { error_code: 0 }; }
    if (q.method === 'get_energy_usage' && watts != null) return { error_code: 0, result: { current_power: me.on ? watts * 1000 : 0 } };
    if (q.method === 'component_nego') return { error_code: 0, result: { component_list: [{ id: 'device', ver_code: 2 }, ...(watts == null ? [] : [{ id: 'energy_monitoring', ver_code: 2 }]), ...(kids ? [{ id: 'control_child', ver_code: 1 }, { id: 'child_device', ver_code: 1 }] : [])] } };
    if (q.method === 'multipleRequest') return { error_code: 0, result: { responses: q.params.requests.map((r) => ({ method: r.method, ...one(r, me, kid) })) } };
    if (q.method === 'get_child_device_list' && kids) return { error_code: 0, result: { child_device_list: kids.map((k) => ({ device_id: k.id, nickname: b64(k.name), device_on: k.m.on })) } };
    if (q.method === 'control_child' && kids) { const k = kids.find((x) => x.id === q.params.device_id); return { error_code: 0, result: { responseData: one(q.params.requestData, k.m, k) } }; }
    return { error_code: -1002 };
  };
  return { ask: (q) => (q.method ? one(q, m, null) : { error_code: -1002 }), kids };
}
const hide = (b, back) => { let k = 171; return Buffer.from(b.map((x) => { const v = k ^ x; k = back ? x : v; return v; })); };
// The old way: port 9999, TCP and UDP
async function kasaOld(host, o = {}) {
  const m = memory(o.on !== false, o.scale), t = iot(m, o);
  const tcp = net.createServer((s) => { s.on('error', () => {}); if (m.dead) return s.destroy(); s.on('data', (d) => { if (m.dead) return s.destroy(); if (m.deaf > 0) { m.deaf--; return s.destroy(); } const b = hide(Buffer.from(JSON.stringify(t.ask(JSON.parse(hide(d.subarray(4), true).toString()))))), n = Buffer.alloc(4); n.writeUInt32BE(b.length); s.write(Buffer.concat([n, b]).subarray(0, 9)); setTimeout(() => s.end(Buffer.concat([n, b]).subarray(9)), 3); }); });
  await listen(tcp, PORTS.old, host);
  if (!o.quiet) { const u = await bind(dgram.createSocket('udp4'), PORTS.old, host); u.on('message', (d, f) => { if (!m.dead) u.send(hide(Buffer.from(JSON.stringify(t.ask(JSON.parse(hide(d, true).toString()))))), f.port, f.address); }); }
  return { m, ...t, stop: () => tcp.close() };
}
// The new way: port 80, wrapped up with the owner's login. version 1 or 2
async function kasaNew(host, { user = '', pass = '', version = 2, tapo = false, ...o } = {}) {
  const m = memory(o.on !== false, o.scale), t = tapo ? smart(m, o) : iot(m, o), code = version === 2 ? sha('sha256', sha('sha1', user), sha('sha1', pass)) : sha('md5', sha('md5', user), sha('md5', pass)); let s = {};
  const srv = http.createServer(async (req, res) => {
    const b = await text(req), u = new URL(req.url, 'http://x'); if (m.dead) return req.socket.destroy(); if (m.deaf > 0) { m.deaf--; return req.socket.destroy(); }
    if (u.pathname === '/app/handshake1') {
      if (b.length !== 16) return reply(res, 400, '');
      s = { l: b, r: crypto.randomBytes(16), id: crypto.randomBytes(16).toString('hex').toUpperCase() }; m.note('handshake');
      return reply(res, 200, Buffer.concat([s.r, version === 2 ? sha('sha256', s.l, s.r, code) : sha('sha256', s.l, code)]), { 'Set-Cookie': `TP_SESSIONID=${s.id};TIMEOUT=86400` });
    }
    if (req.headers.cookie !== `TP_SESSIONID=${s.id}`) return reply(res, 403, '');
    if (u.pathname === '/app/handshake2') { s.ok = b.equals(version === 2 ? sha('sha256', s.r, s.l, code) : sha('sha256', s.r, code)); return reply(res, s.ok ? 200 : 403, ''); }
    if (u.pathname !== '/app/request' || !s.ok) return reply(res, 403, '');
    const key = sha('sha256', 'lsk', s.l, s.r, code).subarray(0, 16), iv = sha('sha256', 'iv', s.l, s.r, code), sig = sha('sha256', 'ldk', s.l, s.r, code).subarray(0, 28), seq = Number(u.searchParams.get('seq')), n = Buffer.alloc(4); n.writeInt32BE(seq);
    const first = iv.readInt32BE(28); if (seq !== ((first + (s.n = (s.n || 0) + 1)) | 0) || !b.subarray(0, 32).equals(sha('sha256', sig, n, b.subarray(32)))) return reply(res, 400, '');
    const full = Buffer.concat([iv.subarray(0, 12), n]), d = crypto.createDecipheriv('aes-128-cbc', key, full), q = JSON.parse(Buffer.concat([d.update(b.subarray(32)), d.final()]).toString());
    const c = crypto.createCipheriv('aes-128-cbc', key, full), sealed = Buffer.concat([c.update(JSON.stringify(t.ask(q))), c.final()]); reply(res, 200, Buffer.concat([sha('sha256', sig, n, sealed), sealed]));
  });
  await listen(srv, PORTS.new, host);
  if (!o.quiet) {
    const u = await bind(dgram.createSocket('udp4'), PORTS.udp, host);
    u.on('message', (d, f) => { if (m.dead) return; if (d[0] !== 2 || !JSON.parse(d.subarray(16)).params.rsa_key) return; u.send(Buffer.concat([d.subarray(0, 16), Buffer.from(JSON.stringify({ result: { device_id: 'x', device_type: tapo ? 'SMART.TAPOPLUG' : 'IOT.SMARTPLUGSWITCH', device_model: o.model || (tapo ? 'P110' : 'HS103(US)'), ip: host, mac: (o.mac || '').replace(/:/g, '-'), mgt_encrypt_schm: { is_support_https: false, encrypt_type: 'KLAP', http_port: PORTS.new, lv: version } }, error_code: 0 }))]), f.port, f.address); });
  }
  return { m, ...t, forget: () => { s = {}; }, stop: () => new Promise((r) => srv.close(r)) };
}

// ── Shelly, the first ones and the later ones ────────────────────────────────
async function shelly(host, { gen = 2, mac = 'C45BBE001122', name = null, pass = '', watts = null, on = true, scale, outlets = 1 } = {}) {
  const ms = Array.from({ length: outlets }, () => memory(on, scale)), m = ms[0], realm = 'shellyplugus-' + mac.toLowerCase(), nonces = new Set();
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), q = u.searchParams, n = Number(q.get('id') || (u.pathname.match(/^\/relay\/(\d)/) || [])[1] || 0), me = ms[n]; if (m.dead) return req.socket.destroy(); if (m.deaf > 0) { m.deaf--; return req.socket.destroy(); }
    if (u.pathname === '/shelly') return reply(res, 200, gen === 2 ? { name, id: realm, mac, model: 'SNPL-00116US', gen: 2, app: 'PlugUS', auth_en: !!pass } : { type: 'SHPLG-U1', mac, auth: !!pass, fw: '1.14' });
    if (pass) {
      const a = String(req.headers.authorization || '');
      if (gen === 2) {
        const of = (k) => (a.match(new RegExp(`${k}="?([^",]+)`)) || [])[1] || '', h = (x) => sha('sha256', x).toString('hex');
        if (!nonces.has(of('nonce')) || of('response') !== h(`${h(`admin:${realm}:${pass}`)}:${of('nonce')}:${of('nc')}:${of('cnonce')}:auth:${h(`${req.method}:${req.url}`)}`)) { const nonce = crypto.randomBytes(8).toString('hex'); nonces.add(nonce); return reply(res, 401, '', { 'WWW-Authenticate': `Digest qop="auth", realm="${realm}", nonce="${nonce}", algorithm=SHA-256` }); }
      } else if (a !== 'Basic ' + Buffer.from('admin:' + pass).toString('base64')) return reply(res, 401, '401 Unauthorized', { 'WWW-Authenticate': 'Basic realm="shelly"' });
    }
    if (gen === 2) {
      const st = (x, i) => ({ id: i, output: x.on, ...(watts == null ? {} : { apower: x.on ? watts : 0 }) });
      if (u.pathname === '/rpc/Shelly.GetStatus') return reply(res, 200, { sys: { mac }, ...Object.fromEntries(ms.map((x, i) => ['switch:' + i, st(x, i)])) });
      if (u.pathname === '/rpc/Shelly.GetConfig') return reply(res, 200, { sys: { device: { name, mac } }, ...Object.fromEntries(ms.map((x, i) => ['switch:' + i, { id: i, name: outlets > 1 && i ? `Outlet ${i + 1}` : null }])) });
      if (u.pathname === '/rpc/Switch.GetStatus') return reply(res, 200, st(me, n));
      if (u.pathname === '/rpc/Switch.Set') { const v = q.get('on') === 'true', was = me.on; me.put(v); if (q.get('toggle_after')) me.after(Number(q.get('toggle_after')), !v); return reply(res, 200, { was_on: was }); }
    } else {
      if (u.pathname === '/status') return reply(res, 200, { relays: ms.map((x) => ({ ison: x.on })), meters: ms.map((x) => ({ power: x.on ? watts || 0 : 0 })) });
      if (u.pathname === '/settings') return reply(res, 200, { name, relays: ms.map(() => ({ name: null })) });
      if (u.pathname.startsWith('/relay/')) { const v = q.get('turn') === 'on'; me.put(v); if (q.get('timer')) me.after(Number(q.get('timer')), !v); return reply(res, 200, { ison: v }); }
    }
    reply(res, 404, 'Not Found');
  });
  await listen(srv, PORTS.new, host); return { m, ms };
}

// ── Tasmota ──────────────────────────────────────────────────────────────────
async function tasmota(host, { mac = '24:A1:60:00:11:22', name = 'Athom', pass = '', watts = null, on = true, scale, outlets = 1 } = {}) {
  const ms = Array.from({ length: outlets }, () => memory(on, scale)), m = ms[0], P = (i) => (outlets > 1 ? 'POWER' + (i + 1) : 'POWER');
  const srv = http.createServer((req, res) => {
    const q = new URL(req.url, 'http://x').searchParams, c = q.get('cmnd'); if (m.dead) return req.socket.destroy(); if (m.deaf > 0) { m.deaf--; return req.socket.destroy(); }
    if (!req.url.startsWith('/cm')) return reply(res, req.url === '/' ? 200 : 302, '<html>Tasmota</html>');
    if (pass && (q.get('user') !== 'admin' || q.get('password') !== pass)) return reply(res, 401, { WARNING: 'Need user=<username>&password=<password>' });
    if (c === 'Status 0') return reply(res, 200, { Status: { DeviceName: name, FriendlyName: ms.map((x, i) => (outlets > 1 ? `Rail ${i + 1}` : name)) }, StatusNET: { Mac: mac }, StatusSTS: Object.fromEntries(ms.map((x, i) => [P(i), x.on ? 'ON' : 'OFF'])), StatusSNS: watts == null ? {} : { ENERGY: { Power: m.on ? watts : 0 } } });
    const go = c.replace(/^Backlog /, '').split(';').map((x) => x.trim()); let wait = 0;
    for (const x of go) { const d = x.match(/^Delay (\d+)$/), p = x.match(/^Power(\d) (ON|OFF)$/); if (d) wait += Number(d[1]) / 10; else if (p) { const me = ms[p[1] - 1]; if (wait) me.after(wait, p[2] === 'ON'); else me.put(p[2] === 'ON'); } else return reply(res, 200, { Command: 'Unknown' }); }
    reply(res, 200, go.length > 1 ? {} : { POWER: m.on ? 'ON' : 'OFF' });
  });
  await listen(srv, PORTS.new, host); return { m, ms };
}

// ── Govee's servers ──────────────────────────────────────────────────────────
// backwards: a plug that takes "off" for "on", as somebody wrote of his H5086. late: how many ms its servers go on saying what it was
// before it was switched
async function govee(host, { key, devices }) {
  const all = devices.map((d) => ({ ...d, m: memory(d.on !== false, d.scale), online: true })), srv = http.createServer(async (req, res) => {
    const b = await text(req); all.calls = (all.calls || 0) + 1;
    if (req.headers['govee-api-key'] !== key) return reply(res, 401, { code: 401, message: 'unauthorized' });
    if (req.url === '/router/api/v1/user/devices') return reply(res, 200, { code: 200, message: 'success', data: all.map((d) => ({ sku: d.sku, device: d.id, deviceName: d.name, type: d.type || 'devices.types.socket', capabilities: (d.toggles || ['powerSwitch']).map((i) => ({ type: i === 'powerSwitch' ? 'devices.capabilities.on_off' : 'devices.capabilities.toggle', instance: i, parameters: {} })) })) });
    const { requestId, payload: p } = JSON.parse(b), d = all.find((x) => x.id === p.device && x.sku === p.sku); if (!requestId || !d) return reply(res, 200, { code: 404, message: 'device not found' });
    if (req.url.endsWith('/device/state')) return reply(res, 200, { requestId, code: 200, msg: 'success', payload: { sku: d.sku, device: d.id, capabilities: [{ type: 'devices.capabilities.online', instance: 'online', state: { value: d.online } }, ...(d.toggles || ['powerSwitch']).map((i) => ({ type: i === 'powerSwitch' ? 'devices.capabilities.on_off' : 'devices.capabilities.toggle', instance: i, state: { value: (d.was && Date.now() < d.was.until ? d.was.on : d.m.on) ? 1 : 0 } }))] } });
    if (req.url.endsWith('/device/control')) { if (![0, 1].includes(p.capability.value)) return reply(res, 200, { code: 400, message: 'Parameter value out of range' }); if (d.late && !(d.was && Date.now() < d.was.until)) d.was = { on: d.m.on, until: Date.now() + d.late }; d.m.put(d.backwards ? true : p.capability.value === 1); return reply(res, 200, { requestId, code: 200, msg: 'success', capability: { ...p.capability, state: { status: 'success' } } }); }
    reply(res, 404, {});
  });
  await listen(srv, 0, host); return { url: `http://${host}:${srv.address().port}`, all };
}

// ── Home Assistant ───────────────────────────────────────────────────────────
async function homeAssistant(host, { key, switches, port = 0 }) {
  const all = switches.map((s) => ({ ...s, m: memory(s.on !== false, s.scale) })), srv = http.createServer(async (req, res) => {
    const b = await text(req); if (req.headers.authorization !== 'Bearer ' + key) return reply(res, 401, '401: Unauthorized');
    const list = [{ entity_id: 'light.desk', state: 'on', attributes: {} }, ...all.flatMap((s) => [{ entity_id: s.id, state: s.gone ? 'unavailable' : s.m.on ? 'on' : 'off', attributes: { friendly_name: s.name, ...(s.outlet ? { device_class: 'outlet' } : {}) } }, ...(s.watts == null ? [] : [{ entity_id: `sensor.${s.id.slice(7)}_power`, state: String(s.m.on ? s.watts : 0), attributes: { device_class: 'power', unit_of_measurement: 'W' } }])])];
    if (req.url === '/api/states') return reply(res, 200, list);
    const one = req.url.match(/^\/api\/states\/(.+)$/); if (one) { const e = list.find((x) => x.entity_id === decodeURIComponent(one[1])); return e ? reply(res, 200, e) : reply(res, 404, { message: 'Entity not found.' }); }
    const go = req.url.match(/^\/api\/services\/switch\/turn_(on|off)$/); if (go) { const s = all.find((x) => x.id === JSON.parse(b).entity_id); s.m.put(go[1] === 'on'); return reply(res, 200, []); }
    reply(res, 404, {});
  });
  await listen(srv, port, host); return { url: `http://${host}:${srv.address().port}`, all, port: srv.address().port };
}
// Two web addresses
async function plainWeb(host, m = memory(true)) {
  const srv = http.createServer((req, res) => { if (m.dead) return reply(res, 500, 'no'); m.put(req.url === '/on'); reply(res, 200, 'ok'); }); await listen(srv, 0, host); return { m, on: `http://${host}:${srv.address().port}/on`, off: `http://${host}:${srv.address().port}/off` };
}
const stopAll = () => { for (const s of opened.splice(0)) try { s.close(); if (s.closeAllConnections) s.closeAllConnections(); } catch { /* it is */ } };

module.exports = { PORTS, kasaOld, kasaNew, shelly, tasmota, govee, homeAssistant, plainWeb, stopAll, memory };
