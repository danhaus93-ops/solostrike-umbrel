'use strict';
// The smart plugs that are switched with a plain web request (3.9.64). Gavin: "Is there a way to build it so several plug
// brands work without having to build this for each individual maker?" There is: what they have in common is done once
// (smart-plugs.js), and a brand is a short recipe: find, read, set, and promise where a plug can switch itself on again.
//
//   shelly   in the home network; Plus, Pro and later ("rpc") as well as the first ones ("relay/0")
//   tasmota  in the home network; every plug with that firmware
//   govee    through Govee's own servers, with a key from the Govee app
//   ha       whatever Home Assistant can switch
//   url      two web addresses, one for off and one for on: for everything else
const crypto = require('crypto');
const { oops, request, json, open, hostsOf, sweep, plain, isLan } = require('./net');

const hex = (s) => crypto.createHash('sha256').update(s).digest('hex'), mac12 = (m) => String(m || '').replace(/[^0-9a-f]/gi, '').toUpperCase();
const PORT = Number(process.env.LS_PLUG_HTTP_PORT) || 80, AT = (host) => 'http://' + host + (PORT === 80 ? '' : ':' + PORT);      // another one only in the tests
const num = (v) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

// A plug that wants its password says how it wants to hear it: once in the open (the first Shellys), or as a proof
async function askAt(host, path, login, ms = 4000) {
  const url = AT(host) + path, user = 'admin', pass = (login && login.pass) || '';
  let r = await request(url, { ms }); if (r.status !== 401) return r;
  const want = String(r.headers['www-authenticate'] || ''), of = (k) => (want.match(new RegExp(`${k}="?([^",]+)`, 'i')) || [])[1] || '';
  if (!pass) throw oops('login');
  if (/^digest/i.test(want)) {
    const cn = crypto.randomBytes(8).toString('hex'), nc = '00000001', ha1 = hex(`${user}:${of('realm')}:${pass}`), ha2 = hex(`GET:${path}`), proof = hex(`${ha1}:${of('nonce')}:${nc}:${cn}:auth:${ha2}`);
    r = await request(url, { ms, headers: { Authorization: `Digest username="${user}", realm="${of('realm')}", nonce="${of('nonce')}", uri="${path}", cnonce="${cn}", nc=${nc}, qop=auth, response="${proof}", algorithm=SHA-256` } });
  } else r = await request(url, { ms, headers: { Authorization: 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64') } });
  if (r.status === 401) throw oops('login');
  return r;
}
const good = (r) => { if (r.status < 200 || r.status > 299) throw oops('odd', `HTTP ${r.status}`); return r; };
const local = async ({ nets, host }, meet) => {
  if (host) return meet(host, 4000);
  return (await sweep(hostsOf(nets), async (h) => ((await open(h, PORT)) ? meet(h, 2500) : null))).flat();
};

// ── Shelly ───────────────────────────────────────────────────────────────────
const shelly = {
  async find(where, login) {
    return local(where, async (host, ms) => {
      const d = json(good(await request(AT(host) + '/shelly', { ms }))), mac = mac12(d.mac); if (!mac || !(d.gen || d.type)) return [];
      const base = { host, model: String(d.app || d.type || 'Shelly').replace(/^Plug/, 'Plug '), gen: d.gen ? 2 : 1 }, name = d.name || `Shelly ${mac.slice(-6)}`;
      if (d.auth_en || d.auth) { if (!login || !login.pass) return [{ ...base, key: mac, name, login: true }]; }
      try {
        if (d.gen) {
          const st = json(good(await askAt(host, '/rpc/Shelly.GetStatus', login, ms))), cf = json(good(await askAt(host, '/rpc/Shelly.GetConfig', login, ms))), own = (cf.sys && cf.sys.device && cf.sys.device.name) || name;
          const ids = Object.keys(st).map((k) => (k.match(/^switch:(\d+)$/) || [])[1]).filter(Boolean);
          return ids.map((n) => ({ ...base, n: Number(n), key: ids.length > 1 ? `${mac}-${n}` : mac, name: ids.length > 1 ? (cf[`switch:${n}`] && cf[`switch:${n}`].name) || `${own} ${Number(n) + 1}` : own, on: !!st[`switch:${n}`].output, watts: num(st[`switch:${n}`].apower) }));
        }
        const st = json(good(await askAt(host, '/status', login, ms))), cf = json(good(await askAt(host, '/settings', login, ms))), relays = st.relays || [], own = cf.name || name;
        return relays.map((x, n) => ({ ...base, n, key: relays.length > 1 ? `${mac}-${n}` : mac, name: relays.length > 1 ? (cf.relays && cf.relays[n] && cf.relays[n].name) || `${own} ${n + 1}` : own, on: !!x.ison, watts: st.meters && st.meters[n] ? num(st.meters[n].power) : null }));
      } catch (e) { if (e.kind === 'login') return [{ ...base, key: mac, name, login: true }]; throw e; }
    });
  },
  async read(p, login) {
    if (p.gen === 1) { const st = json(good(await askAt(p.host, '/status', login))), x = (st.relays || [])[p.n || 0]; if (!x) throw oops('odd'); return { on: !!x.ison, watts: st.meters && st.meters[p.n || 0] ? num(st.meters[p.n || 0].power) : null }; }
    const s = json(good(await askAt(p.host, `/rpc/Switch.GetStatus?id=${p.n || 0}`, login))); if (typeof s.output !== 'boolean') throw oops('odd'); return { on: s.output, watts: num(s.apower) };
  },
  async set(p, on, login) { good(await askAt(p.host, p.gen === 1 ? `/relay/${p.n || 0}?turn=${on ? 'on' : 'off'}` : `/rpc/Switch.Set?id=${p.n || 0}&on=${!!on}`, login)); },
  // off, and by itself on again
  async cut(p, seconds, login) { good(await askAt(p.host, p.gen === 1 ? `/relay/${p.n || 0}?turn=off&timer=${Math.ceil(seconds)}` : `/rpc/Switch.Set?id=${p.n || 0}&on=false&toggle_after=${Math.ceil(seconds)}`, login)); return true; },
};

// ── Tasmota ──────────────────────────────────────────────────────────────────
const cm = async (host, cmnd, login, ms) => {
  const r = await request(`${AT(host)}/cm?${login && login.pass ? `user=admin&password=${encodeURIComponent(login.pass)}&` : ''}cmnd=${encodeURIComponent(cmnd)}`, { ms });
  let j = null; try { j = json(r); } catch { /* not one of these */ }
  if (j && /password/i.test(String(j.WARNING || ''))) throw oops('login');
  if (!j || r.status !== 200) throw oops('odd', `HTTP ${r.status}`); return j;
};
const energy = (sns) => { const e = sns && sns.ENERGY; return e ? num(Array.isArray(e.Power) ? e.Power[0] : e.Power) : null; };
const tasmota = {
  async find(where, login) {
    return local(where, async (host, ms) => {
      let s; try { s = await cm(host, 'Status 0', login, ms); } catch (e) { if (e.kind === 'login') return [{ host, key: host, name: 'Tasmota', model: 'Tasmota', login: true }]; throw e; }
      if (!s.Status || !s.StatusSTS) return [];
      const mac = mac12(s.StatusNET && s.StatusNET.Mac) || host, sts = s.StatusSTS, many = Object.keys(sts).map((k) => (k.match(/^POWER(\d+)$/) || [])[1]).filter(Boolean), own = s.Status.DeviceName || (s.Status.FriendlyName || [])[0] || 'Tasmota';
      if (sts.POWER !== undefined) return [{ host, key: mac, n: 1, name: own, model: 'Tasmota', on: sts.POWER === 'ON', watts: energy(s.StatusSNS) }];
      return many.map((n) => ({ host, key: `${mac}-${n}`, n: Number(n), name: (s.Status.FriendlyName || [])[n - 1] || `${own} ${n}`, model: 'Tasmota', on: sts['POWER' + n] === 'ON', watts: null }));
    });
  },
  async read(p, login) {
    const s = await cm(p.host, 'Status 0', login), sts = s.StatusSTS || {}, v = sts['POWER' + (p.n || 1)] ?? sts.POWER; if (v === undefined) throw oops('odd');
    return { on: v === 'ON', watts: sts.POWER !== undefined ? energy(s.StatusSNS) : null };
  },
  async set(p, on, login) { await cm(p.host, `Power${p.n || 1} ${on ? 'ON' : 'OFF'}`, login); },
  async cut(p, seconds, login) { const n = p.n || 1; await cm(p.host, `Backlog Power${n} OFF; Delay ${Math.ceil(seconds * 10)}; Power${n} ON`, login); return true; },
};

// ── Govee ────────────────────────────────────────────────────────────────────
const GOVEE = process.env.LS_GOVEE_URL || 'https://openapi.api.govee.com';
const toGovee = async (path, login, body) => {
  if (!login || !login.key) throw oops('login');
  const r = await request(GOVEE + '/router/api/v1' + path, { method: body ? 'POST' : 'GET', ms: 9000, headers: { 'Govee-API-Key': login.key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify({ requestId: crypto.randomUUID(), payload: body }) : null });
  if (r.status === 401 || r.status === 403) throw oops('login');
  if (r.status === 429) throw oops('busy', 'too many requests');
  const j = json(r); if (r.status !== 200 || (j.code && j.code !== 200)) throw oops(j.code === 401 ? 'login' : 'odd', `${r.status} ${j.code || ''} ${String(j.message || j.msg || '').slice(0, 80)}`); return j;
};
const SWITCHES = [['devices.capabilities.on_off', /^powerSwitch$/], ['devices.capabilities.toggle', /^socketToggle\d+$/]];
const govee = {
  cloud: true,
  async find(_, login) {
    const list = (await toGovee('/user/devices', login)).data || [], out = [];
    for (const d of list) {
      if (!d || !d.device || !(d.type === 'devices.types.socket' || /^H508/i.test(d.sku))) continue;
      const has = (d.capabilities || []).filter((c) => SWITCHES.some(([t, i]) => c && c.type === t && i.test(c.instance))), single = has.filter((c) => c.type === SWITCHES[1][0]);
      const base = { model: d.sku, device: d.device, host: null }, name = d.deviceName || d.sku;
      if (single.length > 1) single.forEach((c, i) => out.push({ ...base, key: `${d.device}-${c.instance}`, type: c.type, instance: c.instance, name: `${name} ${i + 1}` }));
      else out.push({ ...base, key: d.device, type: 'devices.capabilities.on_off', instance: 'powerSwitch', name });
    }
    await Promise.all(out.slice(0, 12).map(async (p) => { try { Object.assign(p, await govee.read(p, login)); } catch { /* it is listed, that is enough */ } }));
    return out;
  },
  async read(p, login) {
    const has = ((await toGovee('/device/state', login, { sku: p.model, device: p.device })).payload || {}).capabilities || [], of = (t, i) => { const c = has.find((x) => x && x.type === t && x.instance === i); return c && c.state ? c.state.value : undefined; };
    if (of('devices.capabilities.online', 'online') === false) throw oops('silent', 'Govee says it is offline');
    const v = of(p.type, p.instance); return { on: v === undefined || v === '' ? null : Number(v) === 1, watts: null };
  },
  async set(p, on, login) { await toGovee('/device/control', login, { sku: p.model, device: p.device, capability: { type: p.type, instance: p.instance, value: on ? 1 : 0 } }); },
};

// ── Home Assistant ───────────────────────────────────────────────────────────
const toHa = async (path, login, body) => {
  if (!login || !login.key || !login.url) throw oops('login');
  const r = await request(login.url + '/api' + path, { method: body ? 'POST' : 'GET', ms: 9000, headers: { Authorization: 'Bearer ' + login.key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : null });
  if (r.status === 401 || r.status === 403) throw oops('login');
  return json(good(r));
};
const wattsOf = (all, id) => {
  const own = id.split('.')[1], s = all.find((x) => x.entity_id === `sensor.${own}_power` || x.entity_id === `sensor.${own}_current_consumption`) || all.find((x) => x.entity_id.startsWith(`sensor.${own}_`) && x.attributes && x.attributes.device_class === 'power');
  if (!s) return null; const w = num(s.state); return w == null ? null : /^kw$/i.test((s.attributes || {}).unit_of_measurement || '') ? w * 1000 : w;
};
const ha = {
  async find(_, login) {
    const all = await toHa('/states', login); if (!Array.isArray(all)) throw oops('odd');
    return all.filter((e) => e && /^switch\./.test(e.entity_id) && /^(?:on|off)$/.test(e.state))
      .map((e) => ({ key: e.entity_id, entity: e.entity_id, host: null, model: e.entity_id.slice(7), name: (e.attributes && e.attributes.friendly_name) || e.entity_id.slice(7), on: e.state === 'on', watts: wattsOf(all, e.entity_id), outlet: !!(e.attributes && e.attributes.device_class === 'outlet') }))
      .sort((a, b) => b.outlet - a.outlet || (b.watts != null) - (a.watts != null) || a.name.localeCompare(b.name)).slice(0, 80);
  },
  async read(p, login) {
    const e = await toHa('/states/' + encodeURIComponent(p.entity), login); if (!/^(?:on|off)$/.test(e.state)) throw oops('silent', 'Home Assistant can not reach it');
    let watts = null; if (p.meter !== false) { try { watts = wattsOf(await toHa('/states', login), p.entity); } catch { /* not that important */ } if (watts == null) p.meter = false; }
    return { on: e.state === 'on', watts };
  },
  async set(p, on, login) { await toHa(`/services/switch/turn_${on ? 'on' : 'off'}`, login, { entity_id: p.entity }); },
};

// ── any other: two web addresses ─────────────────────────────────────────────
const url = {
  async read() { return { on: null, watts: null }; },      // nothing to ask it by
  async set(p, on) { good(await request(on ? p.urlOn : p.urlOff, { ms: 9000 })); },
};
// Does this address leave the home network? (Private mode)
const leaves = (u) => { try { const h = new URL(u).hostname; return !(isLan(plain(h)) || /\.local$/i.test(h) || !h.includes('.')); } catch { return true; } };

module.exports = { shelly, tasmota, govee, ha, url, leaves };
