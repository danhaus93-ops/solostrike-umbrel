'use strict';
// Smart plugs (3.9.64, api/src/plugs/): each brand is found, read and switched the way its real one talks (plug_rig.js),
// and a plug that was switched off comes on again, whatever happens in between. That last one is the important part: a
// miner that hangs costs an hour, a plug that stays off costs the night.
const { test, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
process.env.LS_PLUG_HTTP_PORT = '18080';
const R = require('./plug_rig');
const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { createSmartPlugs, large } = require(path.join(SRC, 'plugs'));
const { netsOf, homeAddress } = require(path.join(SRC, 'plugs', 'net'));
after(R.stopAll); beforeEach(R.stopAll);

const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what, ms = 5000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await f()) return; await nap(10); } assert.fail('never: ' + what); };
const ME = { user: 'gavin@example.com', pass: 'Secret 123' };
// a hundred times as fast as the clock
function house({ saved = [], logins = {}, miners = {}, locked = () => false, ...more } = {}) {
  const w = { kept: structuredClone(saved), logins: structuredClone(logins), keeps: [], told: [], log: [] };
  w.p = createSmartPlugs({ saved, logins, keep: async (l) => { w.kept = structuredClone(l); w.keeps.push(w.kept); }, keepLogins: async (l) => { w.logins = structuredClone(l); }, miner: (n) => miners[n] || null, tell: (e, x) => w.told.push([e, x]), log: (n, l) => w.log.push(`${n}: ${l}`), locked,
    sleep: (ms) => nap(ms / 100), ports: { ...R.PORTS, ms: 400 }, home: (v) => v, nets: () => ['127.0.0'], gateway: () => null, ...more });
  w.of = (id) => w.p.list().find((x) => x.id === id);
  return w;
}
const names = (r) => r.found.map((f) => f.name + (f.login ? ' (login)' : ''));

test('Kasa: the old ones are found without a login, a strip outlet by outlet, and lamps are left out', async () => {
  await R.kasaOld('127.0.0.11', { mac: 'AA:BB:CC:00:00:11', name: 'Shelf', model: 'HS110(US)', watts: 97.5 });
  await R.kasaOld('127.0.0.12', { mac: 'AA:BB:CC:00:00:12', name: 'Strip', model: 'HS300(US)', children: ['Left', 'Right'], on: false });
  await R.kasaOld('127.0.0.13', { mac: 'AA:BB:CC:00:00:13', name: 'Lamp', model: 'KL130(US)', type: 'IOT.SMARTBULB' });
  const w = house(), r = await w.p.find('kasa');
  assert.deepEqual([r.ok, r.wants, names(r), r.found.map((f) => [f.model, f.host, f.on])], [true, 0, ['Left', 'Right', 'Shelf'], [['HS300', '127.0.0.12', false], ['HS300', '127.0.0.12', true], ['HS110', '127.0.0.11', true]]]);
  const id = 'kasa:AABBCC000011'; assert.deepEqual(await w.p.add({ id }), { ok: true, id }); assert.deepEqual(await w.p.test(id), { ok: true, on: true, watts: 97.5 });
  assert.equal(w.of(id).watts, 97.5); assert.deepEqual(w.logins, {}, 'nothing was asked for');
});

test('Kasa and Tapo with the new lock: one login for all, wrong ones are told, and only codes of it are kept', async () => {
  await R.kasaNew('127.0.0.13', { mac: 'AA:BB:CC:00:00:13', name: 'Two', ...ME }); await R.kasaNew('127.0.0.14', { mac: 'AA:BB:CC:00:00:14', name: 'One', version: 1, ...ME });
  await R.kasaNew('127.0.0.15', { mac: 'AA:BB:CC:00:00:15', name: 'Rack', tapo: true, watts: 138.21, ...ME }); await R.kasaNew('127.0.0.16', { mac: 'AA:BB:CC:00:00:16', name: 'Bar', tapo: true, model: 'P304M', children: ['A', 'B'], ...ME });
  const w = house(); let r = await w.p.find('kasa'); assert.deepEqual([r.ok, r.wants, names(r)], [true, 4, ['HS103 (login)', 'HS103 (login)', 'P110 (login)', 'P304M (login)']]);
  assert.deepEqual(await w.p.add({ id: r.found[0].id }), { ok: false, error: 'odd' }, 'not before it let us in');
  assert.deepEqual(await w.p.find('kasa', { user: ME.user, pass: 'wrong' }), { ok: false, error: 'login' }); assert.deepEqual(w.logins, {}, 'a wrong one is not kept');
  r = await w.p.find('kasa', { user: ' Gavin@Example.com ', pass: ME.pass }); assert.deepEqual([r.ok, r.wants, names(r)], [true, 0, ['A', 'B', 'One', 'Rack', 'Two']], 'typed with a capital letter and a space');
  const kept = JSON.stringify(w.logins); assert.ok(!kept.includes(ME.pass) && !/gavin/i.test(kept) && w.logins.kasa.who === 'G…@Example.com', kept); assert.ok(w.logins.kasa.codes.every((c) => /^[0-9a-f]{32}$/.test(c.v1) && /^[0-9a-f]{64}$/.test(c.v2)));
  for (const f of r.found) { await w.p.add({ id: f.id }); assert.deepEqual(await w.p.test(f.id), { ok: true, on: true, watts: f.name === 'Rack' ? 138.21 : null }, f.name); }
  // the whole way with one of each kind
  for (const n of ['A', 'One', 'Rack', 'Two']) { const id = r.found.find((f) => f.name === n).id; assert.equal((await w.p.cycle(id)).ok, true, n); assert.equal(w.of(id).on, false, n); await until(() => !w.of(id).doing, n + ' is done'); assert.equal(w.of(id).on, true, n); }
  // the next start knows them, with what was kept
  const v = house({ saved: w.kept, logins: w.logins }); assert.deepEqual(await v.p.test(r.found[2].id), { ok: true, on: true, watts: null });
});

test('Kasa: a plug that was never in an account needs no login, and one that forgot us is asked again', async () => {
  const k = await R.kasaNew('127.0.0.13', { mac: 'AA:BB:CC:00:00:13', name: 'Fresh', user: 'kasa@tp-link.net', pass: 'kasaSetup' }), w = house(), r = await w.p.find('kasa'); assert.deepEqual([r.wants, names(r)], [0, ['Fresh']]);
  const { id } = await w.p.add({ id: r.found[0].id }), before = k.m.log.filter((x) => x === 'handshake').length; await w.p.test(id); await w.p.test(id); assert.equal(k.m.log.filter((x) => x === 'handshake').length, before, 'one greeting is enough');
  k.forget(); assert.equal((await w.p.test(id)).ok, true); assert.equal(k.m.log.filter((x) => x === 'handshake').length, before + 1);
});

test('where the call over the network does not get through, each door is knocked at', async () => {
  await R.kasaOld('127.0.0.11', { mac: 'AA:BB:CC:00:00:11', name: 'Old', quiet: true }); await R.kasaNew('127.0.0.13', { mac: 'AA:BB:CC:00:00:13', name: 'New', quiet: true, ...ME });
  const w = house(), r = await w.p.find('kasa', ME); assert.deepEqual(names(r), ['New', 'Old']);
  const one = await w.p.find('kasa', { host: '127.0.0.11' }); assert.deepEqual(names(one), ['Old'], 'and one address alone');
});

test('Shelly, the first ones and the later ones, with and without a password', async () => {
  const a = await R.shelly('127.0.0.21', { mac: 'C45BBE000021', name: 'Garage', watts: 1076.4 }), b = await R.shelly('127.0.0.22', { mac: 'C45BBE000022', pass: 'shh 1' }), c = await R.shelly('127.0.0.23', { mac: 'C45BBE000023', gen: 1, name: 'First', pass: 'shh 1', watts: 40 }); await R.shelly('127.0.0.24', { mac: 'C45BBE000024', name: 'Pro', outlets: 2 });
  const w = house(); let r = await w.p.find('shelly'); assert.deepEqual([r.ok, r.wants, names(r)], [true, 2, ['Garage', 'Outlet 2', 'Pro 1', 'Shelly 000022 (login)', 'Shelly 000023 (login)']]);
  assert.equal((await w.p.find('shelly', { pass: 'no' })).wants, 2, 'the others are there all the same');
  r = await w.p.find('shelly', { pass: 'shh 1' }); assert.deepEqual([r.wants, names(r)], [0, ['First', 'Garage', 'Outlet 2', 'Pro 1', 'Shelly 000022']]);
  for (const [n, m, watts] of [['Garage', a.m, 1076.4], ['Shelly 000022', b.m, null], ['First', c.m, 40]]) {
    const { id } = await w.p.add({ id: r.found.find((f) => f.name === n).id }); assert.deepEqual(await w.p.test(id), { ok: true, on: true, watts });
    assert.equal((await w.p.cycle(id)).ok, true, n); await until(() => !w.of(id).doing, n); assert.deepEqual(m.log.slice(0, 2), ['off', 'on by itself'], n + ' was told to come on again by itself'); assert.equal(m.on, true);
  }
});

test('Tasmota, one outlet or several', async () => {
  const a = await R.tasmota('127.0.0.31', { mac: '24:A1:60:00:00:31', name: 'Athom', watts: 97, pass: 'p&w 1' }), b = await R.tasmota('127.0.0.32', { mac: '24:A1:60:00:00:32', outlets: 3 });
  const w = house(); let r = await w.p.find('tasmota'); assert.deepEqual([r.wants, names(r)], [1, ['Rail 1', 'Rail 2', 'Rail 3', 'Tasmota (login)']]);
  r = await w.p.find('tasmota', { pass: 'p&w 1' }); assert.deepEqual([r.wants, names(r)], [0, ['Athom', 'Rail 1', 'Rail 2', 'Rail 3']]);
  const { id } = await w.p.add({ id: r.found[0].id }), two = (await w.p.add({ id: r.found[2].id })).id; assert.deepEqual(await w.p.test(id), { ok: true, on: true, watts: 97 });
  await w.p.cycle(id); await until(() => !w.of(id).doing, 'done'); assert.deepEqual(a.m.log.slice(0, 2), ['off', 'on by itself']);
  await w.p.cycle(two); await until(() => !w.of(two).doing, 'done'); assert.deepEqual([b.ms[0].log, b.ms[1].log.slice(0, 2), b.ms[2].log], [[], ['off', 'on by itself'], []], 'only that outlet');
});

test('nothing else in the network is taken for a plug', async () => {
  const http = require('http'), odd = (code, body, type = 'text/html') => http.createServer((q, s) => { s.writeHead(code, { 'Content-Type': type }); s.end(body); });
  const a = odd(200, '<html>router</html>'), b = odd(401, 'no'), c = odd(200, '{"mac":""}', 'application/json'), d = http.createServer(() => {}); let n = 41; for (const s of [a, b, c, d]) await new Promise((r) => s.listen(18080, `127.0.0.${n++}`, r));
  try { const w = house(); for (const x of ['kasa', 'shelly', 'tasmota']) assert.deepEqual(await w.p.find(x), { ok: true, wants: 0, found: [] }, x); } finally { for (const s of [a, b, c, d]) { s.close(); s.closeAllConnections(); } }
});

// ── Govee and Home Assistant: their address is read when the module is loaded ─
const fresh = (env) => { for (const [k, v] of Object.entries(env)) process.env[k] = v; for (const k of Object.keys(require.cache)) if (k.includes(`${path.sep}plugs${path.sep}`)) delete require.cache[k]; return require(path.join(SRC, 'plugs')).createSmartPlugs; };
test('Govee: one key for all, only its plugs, and "off" that switches on is noticed', async () => {
  const g = await R.govee('127.0.0.51', { key: 'k-1', devices: [{ id: 'A1', sku: 'H5086', name: 'Garage' }, { id: 'A2', sku: 'H5082', name: 'Twin', toggles: ['socketToggle1', 'socketToggle2'] }, { id: 'A3', sku: 'H6159', name: 'Strip light', type: 'devices.types.light' }, { id: 'A4', sku: 'H5080', name: 'Odd', backwards: true }] });
  const make = fresh({ LS_GOVEE_URL: g.url }), w = { kept: [], logins: {}, told: [], log: [] }; const p = make({ keep: async (l) => { w.kept = l; }, keepLogins: async (l) => { w.logins = l; }, sleep: (ms) => nap(ms / 100), tell: (...a) => w.told.push(a), log: (n, l) => w.log.push(n + ': ' + l) }), of = (id) => p.list().find((x) => x.id === id);
  assert.deepEqual(await p.find('govee'), { ok: false, error: 'key' }); assert.deepEqual(await p.find('govee', { key: 'nope' }), { ok: false, error: 'key' }); assert.deepEqual(w.logins, {});
  const r = await p.find('govee', { key: ' k-1 ' }); assert.deepEqual([r.ok, r.found.map((f) => [f.name, f.on])], [true, [['Garage', true], ['Odd', true], ['Twin 1', true], ['Twin 2', true]]]); assert.deepEqual(w.logins, { govee: { key: 'k-1' } });
  const a = (await p.add({ id: 'govee:A1' })).id, odd = (await p.add({ id: 'govee:A4' })).id; assert.deepEqual(await p.test(a), { ok: true, on: true, watts: null });
  assert.equal((await p.cycle(a)).ok, true); await until(() => !of(a).doing, 'done'); assert.deepEqual(g.all[0].m.log, ['off', 'on']);
  assert.deepEqual(await p.cycle(odd), { ok: false, error: 'stuck' }); await until(() => !of(odd).doing, 'the odd one has heard "on" once more'); assert.equal(g.all[3].m.on, true); assert.ok(w.kept.every((x) => !x.off), 'nothing is left to be switched on');
  g.all[0].online = false; assert.deepEqual(await p.test(a), { ok: false, error: 'silent' });
  const before = g.all.calls; await p.poll(); await p.poll(); assert.ok(g.all.calls - before <= 2, 'Govee counts the questions: it is not asked every minute');
});
// 3.9.65, before Gavin pressed the button at his S19 XP: a cloud can go on saying "on" for some seconds. It was asked twice in four
// seconds, taken for a plug that does not switch off, and left alone: off, for good
test('Govee: its servers hear of it some seconds later, or not at all, and the plug is on again all the same', async () => {
  for (const [what, late] of [['two seconds', 20], ['ten seconds', 100], ['forever', 1e6]]) {      // a hundred times as fast
    const g = await R.govee('127.0.0.52', { key: 'k', devices: [{ id: 'A1', sku: 'H5080', name: 'Rig', late }] }), w = { kept: [], told: [], log: [] };
    const p = fresh({ LS_GOVEE_URL: g.url })({ logins: { govee: { key: 'k' } }, keep: async (l) => { w.kept = structuredClone(l); }, sleep: (ms) => nap(ms / 100), tell: (...a) => w.told.push(a), log: (n, l) => w.log.push(n + ': ' + l) }), m = g.all[0].m;
    await p.find('govee'); const { id } = await p.add({ id: 'govee:A1' }), of = () => p.list().find((x) => x.id === id), r = await p.cycle(id);
    assert.deepEqual(r.ok ? r.ok : r.error, late < 1e6 ? true : 'stuck', what); await until(() => !of().doing, 'done, ' + what, 20000);
    assert.equal(m.on, true, `${what}: it stayed off\n${w.log.join('\n')}`); assert.ok(m.log.includes('off')); assert.equal(m.log.at(-1), 'on', what); assert.ok(w.kept.every((x) => !x.off), what); R.stopAll();
  }
});
test('an address on the internet that begins like one at home is not one: its certificate counts, and Private mode does not go there', () => {
  const { selfMade } = require(path.join(SRC, 'plugs', 'net')), { leaves } = require(path.join(SRC, 'plugs', 'web'));
  for (const [url, home] of [['https://192.168.1.5/off', 1], ['https://10.0.0.9:8123', 1], ['https://[fe80::1]/x', 1], ['https://10.example.com/off', 0], ['https://192.168.1.5.example.com/off', 0], ['https://openapi.api.govee.com', 0]]) {
    assert.equal(selfMade(new URL(url)), !!home, url); assert.equal(leaves(url), !home, url);
  }
  assert.equal(selfMade(new URL('http://192.168.1.5')), false, 'there is none to check'); assert.equal(leaves('http://homeassistant.local:8123'), false); assert.equal(leaves('http://plug/off'), false);
});
test('Home Assistant: outlets first, the watts beside them, and the name that only a phone knows', async () => {
  const h = await R.homeAssistant('127.0.0.61', { key: 'tok', switches: [{ id: 'switch.zigbee_led', name: 'LED' }, { id: 'switch.rack', name: 'Rack', outlet: true, watts: 412 }, { id: 'switch.gone', name: 'Gone', gone: true }] });
  const w = house(); assert.deepEqual(await w.p.find('ha', { url: h.url, key: 'no' }), { ok: false, error: 'key' }); assert.deepEqual(await w.p.find('ha', { url: 'http://127.0.0.62:1', key: 'tok' }), { ok: false, error: 'silent' });
  const r = await w.p.find('ha', { url: h.url + '/', key: 'tok' }); assert.deepEqual([r.ok, r.found.map((f) => [f.name, f.on, f.watts])], [true, [['Rack', true, 412], ['LED', true, null]]]); assert.deepEqual(w.logins, { ha: { url: h.url, key: 'tok' } });
  const { id } = await w.p.add({ id: 'ha:switch.rack' }); assert.deepEqual(await w.p.test(id), { ok: true, on: true, watts: 412 }); await w.p.cycle(id); await until(() => !w.of(id).doing, 'done'); assert.deepEqual(h.all[1].m.log, ['off', 'on']);
  const v = house({ gateway: () => '127.0.0.61' }); assert.equal((await v.p.find('ha', { url: `umbrel.local:${h.port}`, key: 'tok' })).ok, true, 'umbrel.local means nothing inside a container'); assert.deepEqual(v.logins.ha.url, h.url);
});
test('two web addresses, for everything else', async () => {
  const x = await R.plainWeb('127.0.0.71'), w = house(); assert.deepEqual(await w.p.add({ brand: 'url', name: 'Mine', off: 'ftp://x', on: x.on }), { ok: false, error: 'web' });
  const { id } = await w.p.add({ brand: 'url', name: 'Mine', off: x.off, on: x.on }); assert.equal((await w.p.cycle(id)).ok, true); await until(() => !w.of(id).doing, 'done'); assert.deepEqual(x.m.log, ['off', 'on']); assert.deepEqual(await w.p.test(id), { ok: true, on: null, watts: null });
});

// ── off, and on again ────────────────────────────────────────────────────────
const shelf = async (o = {}, more = {}) => { const k = await R.kasaOld('127.0.0.11', { mac: 'AA:BB:CC:00:00:11', name: 'Shelf', ...o }), w = house(more), id = 'kasa:AABBCC000011'; await w.p.find('kasa', { host: '127.0.0.11' }); await w.p.add({ id }); await w.p.change({ id, miners: ['a.rig'] }); return { k, w, id }; };
test('before a plug goes off it is written down, and it is on again at the end, looked after to the last', async () => {
  const { k, w, id } = await shelf({ timers: false }); w.keeps.length = 0; const put = k.m.put; let written = null; k.m.put = (v, y) => { if (!v) written = structuredClone(w.kept); put(v, y); };
  const r = await w.p.cut('a.rig'); assert.deepEqual([r.ok, r.seconds], [true, 10]); assert.deepEqual(k.m.log, ['off', 'on']);
  assert.ok(written[0].off && written[0].off.until - written[0].off.at === 10000, 'on the disk before it went dark'); assert.equal(w.kept[0].off, undefined, 'and gone afterwards'); assert.equal(w.of(id).on, true);
});
test('one that can is told to switch on by itself, in case we are not there any more', async () => {
  const { k, w } = await shelf({ scale: 40 }); const real = k.m.put; let ours = 0; k.m.put = (v, y) => { if (v && !y) { ours++; return; } real(v, y); };      // it never hears our own "on"
  const r = await w.p.cut('a.rig'); assert.equal(r.ok, true); assert.ok(ours > 0); assert.ok(k.m.log.includes('on by itself'), k.m.log.join());
});
test('its owner’s own timer is left alone', async () => {
  const { k, w } = await shelf(); k.rules([{ id: 'X', name: 'Night', enable: 1, remain: 900, act: 0 }]); assert.equal((await w.p.cut('a.rig')).ok, true); assert.deepEqual(k.m.log, ['off', 'on']);
});
test('a plug that does not answer for a while is tried until it is on, and its owner is told once', async () => {
  const { k, w, id } = await shelf({ timers: false }); const put = k.m.put; k.m.put = (v, y) => { put(v, y); if (!v) setTimeout(() => { k.m.dead = true; }, 20); };
  const going = w.p.cut('a.rig'); await until(() => w.told.length, 'told', 9000); assert.deepEqual(w.told, [['miner_restart', { workers: [{ name: 'a.rig', plugOff: true, plug: 'Shelf' }] }]]); assert.equal(w.of(id).doing, 'on'); assert.ok(w.kept[0].off, 'still written down');
  assert.deepEqual(await w.p.remove(id), { ok: false, error: 'busy' }); k.m.dead = false; await going; await until(() => k.m.on && !w.of(id).doing, 'on again'); assert.equal(w.told.length, 1); assert.equal(w.kept[0].off, undefined);
});
test('this app is stopped in those seconds: the next start switches it on', async () => {
  const { k, w, id } = await shelf({ timers: false }, { sleep: () => new Promise(() => {}) });      // its clock stands still: as good as gone
  w.p.cut('a.rig'); await until(() => !k.m.on, 'off'); const left = structuredClone(w.kept); assert.ok(left[0].off);
  const v = house({ saved: left }); v.p.resume(); assert.equal(v.of(id).doing, 'on'); await until(() => k.m.on && !v.of(id).doing, 'on again'); assert.equal(v.kept[0].off, undefined);
});
test('and when it is asked to stop, it switches on what is off', async () => {
  const { k, w } = await shelf({ timers: false }, { sleep: (ms) => (ms >= 5000 ? new Promise(() => {}) : nap(ms / 100)) }); w.p.cut('a.rig'); await until(() => !k.m.on, 'off'); await w.p.close(); assert.equal(k.m.on, true);
});
test('asked to stop while it is just being switched off, and while that is being checked: "on" is the last thing the plug hears', async () => {
  for (const when of ['going', 'checked']) {
    const { k, w } = await shelf({ timers: false }); w.p.cut('a.rig'); await until(() => (when === 'going' ? w.kept[0].off : !k.m.on), when); await w.p.close(); await nap(150); assert.equal(k.m.on, true, `${when}: ${k.m.log}`); assert.equal(k.m.log.at(-1), 'on');
    assert.deepEqual(await w.p.cut('a.rig'), { ok: false, error: 'busy' }, 'and nothing new is begun'); R.stopAll();
  }
});
test('a plug that is off already is left alone, but by hand it is switched on', async () => {
  const { k, w, id } = await shelf({ on: false, timers: false }); assert.deepEqual(await w.p.cut('a.rig'), { ok: false, error: 'off' }); assert.deepEqual([k.m.log, w.of(id).doing], [[], null]);
  assert.equal((await w.p.cycle(id)).ok, true); await until(() => !w.of(id).doing, 'done'); assert.equal(k.m.on, true);
});
test('no answer: nothing is done, and nothing is left behind', async () => {
  const { k, w, id } = await shelf(); k.m.dead = true; assert.deepEqual(await w.p.cut('a.rig'), { ok: false, error: 'silent' }); assert.deepEqual([w.of(id).doing, w.of(id).error, w.kept[0].off], [null, 'silent', undefined]); assert.deepEqual(await w.p.cut('nobody'), { ok: false, error: 'none' });
});
test('not twice at the same time', async () => { const { k, w } = await shelf({ timers: false }), a = w.p.cut('a.rig'); assert.deepEqual(await w.p.cut('a.rig'), { ok: false, error: 'busy' }); await a; assert.deepEqual(k.m.log, ['off', 'on']); });

// ── whose it is ──────────────────────────────────────────────────────────────
test('a miner hangs on one plug, a plug can have several, and a large miner gets a longer pause', async () => {
  const miners = { 'a.s19': { type: 'Antminer S19 XP' }, 'a.bitaxe': { type: 'Bitaxe Gamma' }, 'a.big': { type: '', hashrate: 3.3e13 } };
  await R.kasaOld('127.0.0.12', { mac: 'AA:BB:CC:00:00:12', name: 'S', children: ['One', 'Two'] }); const w = house({ miners }), r = await w.p.find('kasa', { host: '127.0.0.12' }), [one, two] = r.found.map((f) => f.id); await w.p.add({ id: one }); await w.p.add({ id: two }); await w.p.add({ id: two }); assert.equal(w.p.size, 2);
  await w.p.change({ id: one, miners: ['a.bitaxe', 'a.bitaxe', 7, ''] }); assert.deepEqual([w.of(one).miners, w.of(one).seconds], [['a.bitaxe'], 10]); await w.p.change({ id: two, miners: ['a.bitaxe', 'a.s19'] }); assert.deepEqual([w.of(one).miners, w.of(two).miners, w.of(two).seconds, w.p.mates('a.s19'), w.p.mates('x')], [[], ['a.bitaxe', 'a.s19'], 30, ['a.bitaxe'], []]);
  await w.p.change({ id: two, seconds: 500 }); assert.equal(w.of(two).seconds, 120); await w.p.change({ id: two, seconds: 0 }); assert.equal(w.of(two).seconds, 3); await w.p.change({ id: two, seconds: 'x' }); assert.equal(w.of(two).seconds, 3); await w.p.change({ id: two, seconds: null }); assert.equal(w.of(two).seconds, 30); await w.p.change({ id: one, miners: ['a.big'] }); assert.equal(w.of(one).seconds, 30);
  assert.equal(w.p.of('a.s19').name, 'Two'); assert.equal(w.p.of('x'), null); assert.equal(w.p.has('a.s19'), true);
  w.p.rename('a.s19', 'a.loki'); assert.deepEqual(w.kept[1].miners, ['a.bitaxe', 'a.loki']);
  assert.equal(w.p.wasRead('a.loki'), false); w.p.note({ 'a.loki': { live: null, error: 'timeout' } }); assert.equal(w.p.wasRead('a.loki'), false); w.p.note({ 'a.loki': { live: {}, error: null } }); assert.equal(w.p.wasRead('a.loki'), true); assert.deepEqual(w.kept[1].seen, { 'a.loki': true });
  for (const t of ['Antminer S19 XP', 'Antminer S21', 'Whatsminer M50', 'Avalon Q', 'Avalon Mini 3']) assert.ok(large({ type: t }), t); for (const t of ['Bitaxe Gamma', 'NerdQAxe++', 'Avalon Nano 3S', 'NerdOctaxe', 'Bitaxe 601', '']) assert.ok(!large({ type: t, hashrate: 9e12 }), t);
});
test('what a dashboard is told holds no login, and the last plug of a brand takes its login along', async () => {
  await R.kasaNew('127.0.0.13', { mac: 'AA:BB:CC:00:00:13', name: 'Two', ...ME }); const w = house(); await w.p.find('kasa', ME); const id = 'kasa:AABBCC000013'; await w.p.add({ id }); assert.ok(w.logins.kasa); const said = JSON.stringify(w.p.list(true)); assert.ok(!/code|v1|v2|gavin|Secret/i.test(said), said);
  await w.p.remove(id); assert.deepEqual([w.kept, w.logins], [[], {}]);
});
test('the router gave it another address: it is found again by its number', async () => {
  let k = await R.kasaOld('127.0.0.11', { mac: 'AA:BB:CC:00:00:11', name: 'Shelf' }); let t = 1e12; const w = house({ now: () => t }), id = 'kasa:AABBCC000011'; await w.p.find('kasa'); await w.p.add({ id }); await w.p.change({ id, miners: ['a.rig'] });
  R.stopAll(); k = await R.kasaOld('127.0.0.19', { mac: 'AA:BB:CC:00:00:11', name: 'Shelf' }); for (let i = 0; i < 3; i++) { t += 60e3; await w.p.poll(); } assert.deepEqual([w.of(id).host, w.of(id).on, w.of(id).miners], ['127.0.0.19', true, ['a.rig']]); assert.equal(w.kept[0].host, '127.0.0.19'); assert.ok(k);
});
test('Private mode: nothing leaves the house, what is in it still works', async () => {
  let priv = false; const { k, w, id } = await shelf({ timers: false }, { locked: () => priv }); await w.p.add({ brand: 'url', name: 'Far', off: 'https://example.com/off', on: 'https://example.com/on' }); await w.p.add({ brand: 'url', name: 'Near', off: 'http://192.168.1.9/off', on: 'http://192.168.1.9/on' }); priv = true;
  assert.deepEqual(await w.p.find('govee', { key: 'k' }), { ok: false, error: 'private' }); assert.deepEqual(await w.p.cycle(w.p.list().find((p) => p.name === 'Far').id), { ok: false, error: 'private' }); assert.equal((await w.p.cycle(id)).ok, true); await until(() => k.m.on && !w.of(id).doing, 'done');
});
test('where is looked, and which addresses may be typed in', () => {
  assert.deepEqual(netsOf(['192.168.1.5', '::ffff:192.168.1.6', '192.168.7.9', '10.21.0.1', '100.101.1.1', '8.8.8.8', '127.0.0.1', '', null, '10.0.0.4']), ['192.168.1', '192.168.7', '10.0.0']);
  for (const a of ['192.168.1.50', '10.0.0.9', '172.16.3.4', '100.101.2.3', '::ffff:192.168.1.50']) assert.ok(homeAddress(a), a); for (const a of ['8.8.8.8', 'example.com', '127.0.0.1', 'localhost', '192.168.1.50/x', '', null]) assert.equal(homeAddress(a), null, String(a));
});
