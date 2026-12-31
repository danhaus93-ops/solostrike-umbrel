'use strict';
// Smart plugs (3.9.64): a miner that hangs so badly that a restart doesn't help, or that can't be restarted from here at
// all, gets its power cut for some seconds. Asked for by kai-theorangewizard on r/BitAxe ("the plug app can cut the power,
// but it does not know when"); Gavin: "How could we integrate a smart plug for restarting?" When it happens is miner-care.js's
// to say; here is which plug belongs to which miner, and how it goes off AND ON AGAIN. The second half is what matters:
//
//   • before a plug is switched off, it is written down that it is off, and until when. If this app is stopped, updated or
//     loses its power in those seconds, the first thing it does afterwards is to switch it on;
//   • a plug that can, is told to switch on again by itself (Shelly, Tasmota, most of Kasa's);
//   • it is only done when the plug itself says that it is on. Until then it is tried again and again, and if that takes
//     long, its owner is told;
//   • one that is off already is left alone: its owner did that.
//
// Logins are kept in a file of their own, never go into a backup, and never go back to a dashboard. Kasa's is not even
// kept: only the codes that are made from it.
const net = require('net'), fs = require('fs');
const { sameMiner } = require('../worker-name');
const { oops, netsOf, homeAddress, plain } = require('./net');
const web = require('./web'), kasa = require('./kasa');

const BRANDS = { kasa, shelly: web.shelly, tasmota: web.tasmota, govee: web.govee, ha: web.ha, url: web.url };
const SHORT = 10, LONG = 30, LEAST = 3, MOST = 120, MANY = 64;
const EACH_MS = 60e3, CLOUD_MS = 10 * 60e3, AGAIN_MS = 15 * 60e3;
const OFF_YET = [1200, 2500, 3000, 4000, 5000];      // when it is asked whether it is off: at home it knows at once, a cloud hears of it some seconds later
const TRIES = [0, 2, 5, 10, 20, 30, 60];      // seconds between tries to switch one on again; the last for as long as it takes
// a large power supply holds its charge for some seconds: such a miner needs a longer pause to forget everything
const large = (m) => !!m && (/antminer|whatsminer|\b[stlm]\d{2}(?!\d)|avalon\s*(?:q\b|mini|a?1\d{3})/i.test(String(m.type || '')) || Number(m.hashrate) > 20e12);
const FIELDS = ['host', 'port', 'way', 'kind', 'child', 'n', 'gen', 'device', 'type', 'instance', 'entity', 'meter', 'model', 'name'];
const text = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);

// The computer this runs on, as a container sees it: where Umbrel's own Home Assistant answers
function hostAddress(file = '/proc/net/route') {
  try { for (const l of fs.readFileSync(file, 'utf8').split('\n').slice(1)) { const f = l.trim().split(/\s+/); if (f[1] === '00000000' && /^[0-9A-F]{8}$/i.test(f[2]) && f[2] !== '00000000') return Buffer.from(f[2], 'hex').reverse().join('.'); } } catch { /* not in a container */ }
  return null;
}

// saved, logins: what keep() and keepLogins() were given last. ips(): the miners' addresses. miner(name): { type, hashrate }.
// tell(event, payload): the webhooks. locked(): is Private mode on?
function createSmartPlugs({ saved = [], logins = {}, keep = async () => {}, keepLogins = async () => {}, ips = () => [], miner = () => null, tell = () => {}, locked = () => false, log = () => {}, now = Date.now,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)), brands = BRANDS, ports = null, gateway = hostAddress, home = homeAddress, nets = netsOf } = {}) {
  const all = new Map(), live = new Map(), seenLast = new Map(), refound = {}; let searching = null, closed = false;
  for (const p of Array.isArray(saved) ? saved : []) if (p && typeof p.id === 'string' && brands[p.brand]) all.set(p.id, { ...p, miners: Array.isArray(p.miners) ? p.miners.filter((m) => typeof m === 'string') : [] });
  let known = logins && typeof logins === 'object' ? { ...logins } : {};
  const save = () => Promise.resolve(keep([...all.values()])).catch((e) => log('', `could not be kept: ${e.message}`));
  const now_ = (p) => { let s = live.get(p.id); if (!s) live.set(p.id, (s = { on: undefined, watts: null, error: null, at: 0, bad: 0, doing: null })); return s; };
  const seconds = (p) => p.seconds || (p.miners.some((m) => large(miner(m))) ? LONG : SHORT);
  const shut = (p) => locked() && (brands[p.brand].cloud || (p.brand === 'url' && (web.leaves(p.urlOn) || web.leaves(p.urlOff))));
  const on1 = (name) => { for (const p of all.values()) if (p.miners.includes(name)) return p; return null; };

  // ── what a plug says of itself ─────────────────────────────────────────────
  async function look(p) {
    const s = now_(p);
    try {
      if (shut(p)) throw oops('private');
      const r = await brands[p.brand].read(p, known[p.brand]);
      Object.assign(s, { on: r.on, watts: r.on === false ? null : r.watts ?? null, error: null, at: now(), bad: 0 });
      if (r.name && r.name !== p.name) { p.name = text(r.name, 80); save(); }
      return s;
    } catch (e) { Object.assign(s, { error: e.kind || 'odd', at: now(), bad: s.bad + 1, watts: null }); throw e.kind ? e : oops('odd', e.message); }
  }
  // Its address may have changed: routers hand them out anew. It is looked for by its own number
  async function refind(p) {
    if (!p.host || !brands[p.brand].find || now() - (refound[p.brand] || 0) < AGAIN_MS) return false;
    refound[p.brand] = now();
    const { found } = await search(p.brand, {}), f = found.find((x) => x.key === p.key) || (p.child == null && found.find((x) => x.login && x.key === p.key)); if (!f) return false;
    for (const k of FIELDS) if (f[k] !== undefined && k !== 'name') p[k] = f[k];
    if (brands[p.brand].forget) brands[p.brand].forget(p.host); save(); log(p.name, `is at ${p.host} now`); return true;
  }
  async function poll() {
    await Promise.all([...all.values()].map(async (p) => {
      const s = now_(p); if (s.doing || p.brand === 'url' || now() - s.at < (brands[p.brand].cloud ? CLOUD_MS : EACH_MS) - 5e3) return;
      try { await look(p); } catch (e) { if ((e.kind === 'silent' || e.kind === 'odd') && s.bad >= 3) try { if (await refind(p)) await look(p); } catch { /* next time */ } }
    }));
  }

  // ── off, and on again ──────────────────────────────────────────────────────
  async function on(p, tries = Infinity) {
    const s = now_(p), b = brands[p.brand]; let told = false;
    for (let i = 0; i < tries && !(closed && i); i++) {
      if (i) await sleep(TRIES[Math.min(i, TRIES.length - 1)] * 1000);
      if (!all.has(p.id)) return false;
      try {
        await b.set(p, true, known[p.brand]);
        if (p.brand !== 'url') { await sleep(1200); if ((await look(p)).on === false) throw oops('odd', 'it is still off'); } else s.on = null;
        delete p.off; await save(); if (b.release) await b.release(p, known[p.brand]).catch(() => {}); if (told) log(p.name, 'is on again'); return true;
      } catch (e) {
        log(p.name, `did not switch on (${e.message}), try ${i + 1}`);
        if (i >= 4 && !told) { told = true; tell('miner_restart', { workers: (p.miners.length ? p.miners : [p.name]).map((name) => ({ name, plugOff: true, plug: p.name })) }); }
      }
    }
    return false;
  }
  // auto: nobody asked for it just now. begun(): it is off. Answers when the power is back
  async function cut(p, { auto = false, begun = () => {} } = {}) {
    const s = now_(p), b = brands[p.brand], secs = seconds(p), login = known[p.brand];
    if (s.doing || closed) return { ok: false, error: 'busy' };
    s.doing = 'off'; let off = false;
    try {
      if (shut(p)) throw oops('private');
      if (p.brand !== 'url') { const r = await look(p); if (r.on === false && auto) { s.doing = null; return { ok: false, error: 'off' }; } }
      p.off = { at: now(), until: now() + secs * 1000 }; await save();
      if (closed) throw oops('busy', 'this app is about to stop');
      off = true;
      s.going = (async () => { if (b.cut) return b.cut(p, secs, login); if (b.promise) await b.promise(p, secs + 3, login).catch(() => false); return b.set(p, false, login); })(); await s.going;
      if (p.brand !== 'url') {      // it says yes to everything; is it off?
        let r; for (const [i, wait] of OFF_YET.entries()) {
          await sleep(wait); r = await look(p); if (!r.on || closed) break;
          if (i === 0) await b.set(p, false, login);
        }
        if (r.on && !closed) throw oops('stuck', 'it does not switch off');
      } else s.on = null;
    } catch (e) {
      s.error = e.kind || 'odd'; log(p.name, `was not switched off (${e.message})`);
      const done = () => { s.doing = null; };
      // it may have heard it all the same, also when it says that it is on: so the last thing it hears is "on"
      if (off) { s.doing = 'on'; on(p, 8).then(done, done); } else done();
      return { ok: false, error: e.kind || 'odd' };
    }
    log(p.name, `off for ${secs} seconds${auto ? '' : ', by hand'}`); begun();
    await sleep(Math.max(0, p.off.until - now())); s.doing = 'on';
    const back = on(p).then((ok) => { s.doing = null; return ok; }, () => { s.doing = null; return false; });
    // a minute of trying is waited for, the rest goes on behind
    const ok = await Promise.race([back, sleep(90e3).then(() => false)]);
    return ok ? { ok: true, seconds: secs, at: now() } : { ok: false, error: 'stays off' };
  }
  // The ones that were off when this app stopped
  function resume() {
    for (const p of all.values()) if (p.off) {
      const s = now_(p), end = () => { s.doing = null; }; s.doing = 'on'; log(p.name, 'was off when this app stopped, it is switched on');
      sleep(Math.min(Math.max(0, p.off.until - now()), MOST * 1000)).then(() => on(p)).then(end, end);
    }
  }
  // This app is about to stop: none is left behind in the dark. The next start looks after them once more, and at once.
  // One that is just being switched off is waited for: "on" has to be the last thing it hears
  async function close() {
    closed = true; const dark = [...all.values()].filter((p) => p.off); if (!dark.length) return;
    const light = async (p) => { await Promise.resolve(now_(p).going).catch(() => {}); await brands[p.brand].set(p, true, known[p.brand]); if (p.off) p.off.until = now(); };
    await Promise.race([Promise.all(dark.map((p) => light(p).catch(() => {}))).then(save), sleep(2500)]);
  }

  // ── what the dashboard may do ──────────────────────────────────────────────
  async function search(brand, { host = null, login = known[brand] }) {
    const found = await brands[brand].find({ host, nets: nets([...ips(), ...[...all.values()].map((p) => p.host)]), ports }, login);
    const uniq = new Map(); for (const f of found) if (f && f.key) uniq.set(f.key, { ...f, id: `${brand}:${f.key}`, brand });
    const list = [...uniq.values()]; return { found: brand === 'ha' ? list : list.sort((a, c) => String(a.name).localeCompare(String(c.name), undefined, { numeric: true })) };      // Home Assistant's come with the outlets first
  }
  async function loginOf(brand, body) {
    if (brand === 'kasa') return body.user && body.pass ? kasa.login({ user: text(body.user, 200), pass: String(body.pass).slice(0, 200) }) : known.kasa;
    if (brand === 'shelly' || brand === 'tasmota') return body.pass ? { pass: String(body.pass).slice(0, 200) } : known[brand];
    if (brand === 'govee') return body.key ? { key: text(body.key, 200) } : known.govee;
    if (brand === 'ha') {
      if (!body.key || !body.url) return known.ha;
      let u; try { const t = text(body.url, 300).replace(/\/+$/, ''); u = new URL(/^https?:\/\//i.test(t) ? t : 'http://' + t); } catch { throw oops('address'); }
      if (!u.port && u.protocol === 'http:') u.port = '8123';
      const base = u.origin, key = text(body.key, 2000), ways = [base], gw = /\.local$/i.test(u.hostname) || u.hostname === 'localhost' ? gateway() : null;
      if (gw) ways.push(`${u.protocol}//${gw}:${u.port || 443}`);      // names ending in .local mean nothing in here; on the same Umbrel it answers at the host's own address
      for (const url of ways) { try { await brands.ha.find({}, { url, key }); return { url, key }; } catch (e) { if (e.kind === 'login' || url === ways[ways.length - 1]) throw e; } }
    }
    return known[brand];
  }
  async function find(brand, body = {}) {
    if (!brands[brand] || !brands[brand].find) return { ok: false, error: 'odd' };
    if (searching) return { ok: false, error: 'busy' };
    const host = body.host ? home(body.host) : null; if (body.host && !host) return { ok: false, error: 'address' };
    if (locked() && brands[brand].cloud) return { ok: false, error: 'private' };
    searching = brand;
    try {
      const login = await loginOf(brand, body), given = login !== known[brand], { found } = await search(brand, { host, login }), wants = found.filter((f) => f.login).length;
      if (given && wants && wants === found.length) return { ok: false, error: 'login' };      // it fits none of them
      if (given) { known = { ...known, [brand]: login }; await keepLogins(known); for (const p of all.values()) if (p.brand === brand) { if (kasa === brands[brand]) kasa.forget(p.host); now_(p).at = 0; } }
      for (const f of found) { seenLast.set(f.id, f); const p = all.get(f.id); if (p && !f.login) for (const k of FIELDS) if (f[k] !== undefined) p[k] = f[k]; }
      if (found.some((f) => all.has(f.id))) await save();
      return { ok: true, wants, found: found.map((f) => ({ id: f.id, brand, name: text(f.name, 80), model: text(f.model, 60), host: f.host || null, on: f.on ?? null, watts: f.watts ?? null, login: !!f.login })) };
    } catch (e) { log(brand, `could not be looked for (${e.message})`); return { ok: false, error: e.kind === 'login' && (brand === 'govee' || brand === 'ha') ? 'key' : e.kind || 'odd' }; }
    finally { searching = null; }
  }
  async function add(body = {}) {
    if (all.size >= MANY) return { ok: false, error: 'odd' };
    let p;
    if (body.brand === 'url') {
      const ok = (u) => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } }, off = text(body.off, 500), onn = text(body.on, 500);
      if (!ok(off) || !ok(onn)) return { ok: false, error: 'web' };
      p = { id: `url:${now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, brand: 'url', name: text(body.name, 80) || 'Plug', urlOff: off, urlOn: onn, miners: [] };
    } else {
      const f = seenLast.get(body.id); if (!f || f.login) return { ok: false, error: 'odd' };
      if (all.has(f.id)) return { ok: true, id: f.id };
      p = { id: f.id, key: f.key, brand: f.brand, miners: [] }; for (const k of FIELDS) if (f[k] !== undefined) p[k] = k === 'name' || k === 'model' ? text(f[k], 80) : f[k];
      Object.assign(now_(p), { on: f.on, watts: f.watts ?? null, at: now() });
    }
    all.set(p.id, p); await save(); log(p.name, `added (${p.brand})`); return { ok: true, id: p.id };
  }
  async function change({ id, miners, seconds: n } = {}) {
    const p = all.get(id); if (!p) return { ok: false, error: 'odd' };
    if (Array.isArray(miners)) {
      p.miners = [...new Set(miners.filter((m) => typeof m === 'string' && m && m.length <= 300))].slice(0, MANY);
      for (const o of all.values()) if (o !== p) o.miners = o.miners.filter((m) => !p.miners.includes(m));      // a miner hangs on one plug
      if (p.seen) for (const k of Object.keys(p.seen)) if (!p.miners.includes(k)) delete p.seen[k];
    }
    if (n !== undefined) { const v = Math.round(Number(n)); if (n === null) delete p.seconds; else if (Number.isFinite(v)) p.seconds = Math.min(MOST, Math.max(LEAST, v)); }
    await save(); return { ok: true };
  }
  async function remove(id) {
    const p = all.get(id); if (!p) return { ok: true };
    if (now_(p).doing) return { ok: false, error: 'busy' };
    all.delete(id); live.delete(id); await save();
    if (known[p.brand] && ![...all.values()].some((o) => o.brand === p.brand)) { const { [p.brand]: _, ...rest } = known; known = rest; await keepLogins(known); }      // the login of the last of its brand goes too
    return { ok: true };
  }
  async function test(id) {
    const p = all.get(id); if (!p) return { ok: false, error: 'odd' };
    if (p.brand === 'url') return { ok: true, on: null, watts: null };
    try { let s; try { s = await look(p); } catch (e) { if (e.kind !== 'silent' || !(await refind(p))) throw e; s = await look(p); } return { ok: true, on: s.on, watts: s.watts }; } catch (e) { return { ok: false, error: e.kind || 'odd' }; }
  }
  // By hand: answers as soon as it is off
  const cycle = (id) => { const p = all.get(id); if (!p) return Promise.resolve({ ok: false, error: 'odd' }); return new Promise((done) => { cut(p, { begun: () => done({ ok: true, miners: p.miners }) }).then((r) => done(r), () => done({ ok: false, error: 'odd' })); }); };

  return {
    list(watched = false) {
      if (watched) for (const p of all.values()) if (brands[p.brand].cloud && !now_(p).doing && now() - now_(p).at > 60e3) look(p).catch(() => {});      // somebody is looking at the page
      return [...all.values()].map((p) => { const s = now_(p); return { id: p.id, brand: p.brand, name: p.name, model: p.model || null, host: p.host || null, miners: p.miners, seconds: seconds(p), on: s.on ?? null, watts: s.watts, error: s.error, doing: s.doing, unread: p.miners.filter((m) => !(p.seen && p.seen[m])) }; });
    },
    find, add, change, remove, test, cycle, poll, resume, close,
    has: (name) => !!on1(name),
    // the other miners on its plug: they go off with it
    mates: (name) => { const p = on1(name); return p ? p.miners.filter((m) => m !== name) : []; },
    // for miner-care.js: one that hangs. Answers when its power is back
    cut: (name) => { const p = on1(name); return p ? cut(p, { auto: true }) : Promise.resolve({ ok: false, error: 'none' }); },
    // was this miner ever read? Of one that never says anything of itself nobody knows whether it hangs or mines elsewhere
    wasRead: (name) => { const p = on1(name); return !!(p && p.seen && p.seen[name]); },
    note(records) { let fresh = false; for (const p of all.values()) for (const m of p.miners) { const r = records && records[m]; if (r && r.live && !r.error && !(p.seen && p.seen[m])) { p.seen = { ...p.seen, [m]: true }; fresh = true; } } if (fresh) save(); },
    // it was given another name in the app's own Controls
    rename(from, to) { let fresh = false; for (const p of all.values()) if (p.miners.some((m) => sameMiner(m, from))) { p.miners = [...new Set(p.miners.map((m) => (sameMiner(m, from) ? to : m)))]; if (p.seen && p.seen[from]) { p.seen[to] = true; delete p.seen[from]; } fresh = true; } if (fresh) save(); },
    of: (name) => { const p = on1(name); if (!p) return null; const s = now_(p); return { id: p.id, name: p.name, brand: p.brand, on: s.on ?? null, watts: s.watts, error: s.error, doing: s.doing, seconds: seconds(p), miners: p.miners }; },
    get size() { return all.size; },
  };
}

module.exports = { createSmartPlugs, large, hostAddress, homeAddress, plain, isIP: net.isIP };
