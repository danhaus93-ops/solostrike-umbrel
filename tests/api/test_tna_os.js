'use strict';
// An Antminer with TNA-OS (3.9.67), Gavin's S19 XP among them. It speaks cgminer and is taken for one of those, and it has the web
// interface of a Bitaxe as well. "Restart it through its own web page first, and only cut the power if that doesn't help": it was
// sent the command of an Avalon, which it doesn't know. When it is restarted: test_miner_care.js. Here: how, against one that
// answers as its makers write (github.com/CryptoIceMLH/TNA-OS-BITMAIN and TNA-OS-CANAAN, API.md of Dec 28, 2026).
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_tna_os.js
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), http = require('http'), net = require('net'), os = require('os'), path = require('path');
const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src'), IP = '127.0.0.77', USER = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq.S19XP';
const poller = require(path.join(SRC, 'miner-poller.js')), { dispatch, tnaRestart } = require(path.join(SRC, 'miner-control.js')), { canRestart, isTna } = require(path.join(SRC, 'miner-care.js'));

// what its page says (API.md 2.1), as much of it as matters here. A single board, like Gavin's
const INFO = { ASICModel: 'BM1366', asicModel: 'BM1366', deviceModel: 'Antminer S19 XP', asicCount: 110, version: '0.8.1', hostname: 'TNA-Miner', uptimeSeconds: 90000, systemUptimeSecs: 90100, hashRate: 32650, hashRate_1m: 32900.5, hashRate_10m: 32800,
  sharesAccepted: 98, sharesRejected: 0, bestDiff: 226485.5, bestSessionDiff: 1520.3, power: 904, voltage: 13330, coreVoltage: 13300, coreVoltageActual: 13330, minVoltage: 11.88, maxVoltage: 15.12, powerState: 'running', autoPowerOn: true, powerError: '',
  temp: 51.9, vrTemp: 51.5, fanspeed: 60, autofanspeed: 1, fanRpm: [2456, 2496, 2556, 2536], frequency: 525, targetFrequency: 525, stratumURL: 'stratum+tcp://umbrel.local:3333', stratumPort: 0, stratumUser: USER, boards: [] };
const PAGE = '<!doctype html><html><head><title>TNA-OS</title></head><body></body></html>';
const miner = { info: { ...INFO }, got: [], how: {}, maker: 'Bitmain' };      // how: { path: status, or 'page' | 'breaks' | { json } }
let web, cg, port; const real = { request: http.request, get: http.get };
before(async () => {
  web = http.createServer((q, a) => {
    let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => {
      a.setHeader('content-type', 'application/json'); if (q.method === 'GET') { if (q.url === '/api/system/info') return a.end(JSON.stringify(miner.info)); a.statusCode = 404; return a.end('{}'); }
      miner.got.push([q.method, q.url, b]); const h = miner.how[q.url];
      if (h === 'breaks') return q.socket.destroy();
      if (h === 'page') { a.setHeader('content-type', 'text/html'); return a.end(PAGE); }
      if (typeof h === 'number') { a.statusCode = h; return a.end('{"ok":false,"err":"not found"}'); }
      return a.end(JSON.stringify(h || { ok: true, msg: 'restarting' }));
    });
  });
  await new Promise((r) => web.listen(0, '127.0.0.1', r)); port = web.address().port;
  for (const f of ['request', 'get']) http[f] = (o, ...r) => real[f].call(http, o && o.host === IP ? { ...o, host: '127.0.0.1', port: miner.gone ? 1 : port } : o, ...r);
  // cgminer's port, with each answer in an envelope of its own
  cg = net.createServer((s) => { s.on('error', () => {}); if (miner.shut) return s.destroy(); s.on('data', (d) => { const c = JSON.parse(d.toString()); if (c.command === 'ascset') miner.got.push(['4028', c.command, c.parameter]);
    const ok = [{ STATUS: 'S', Msg: 'TNA-OS' }], say = { pools: { STATUS: ok, POOLS: [{ POOL: 0, URL: 'stratum+tcp://umbrel.local:3333', User: USER, Status: 'Alive', 'Stratum Active': true }] }, summary: { STATUS: ok, SUMMARY: [{ Elapsed: 90000, 'GHS 5s': 32900, Accepted: 98 }] }, version: { STATUS: ok, VERSION: [{ 'TNA-OS': '0.8.1', Type: 'Antminer S19 XP' }] } }[c.command] || { STATUS: [{ STATUS: 'E', Msg: 'invalid command' }] };
    s.end(JSON.stringify({ id: 1, [c.command]: [{ ...say, id: 1 }] })); }); });
  await new Promise((r, no) => cg.once('error', no).listen(4028, IP, r));
  const every = global.setInterval; global.setInterval = (...a) => { const t = every(...a); t.unref(); return t; };
  await poller.startMinerPoller({ getMeta: () => [{ name: USER, ip: IP, userAgent: 'TNA-OS/S19-XP' }], getPayoutAddress: () => USER.split('.')[0], getWorkerVendor: () => miner.maker, configDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ls-tna-')), enabled: false });
  global.setInterval = every;
});
after(() => { Object.assign(http, real); web.close(); cg.close(); });
const fresh = (how = {}, info = {}) => { miner.got = []; miner.how = how; miner.gone = false; miner.info = { ...INFO, ...info }; };
const ctx = (rec) => ({ httpTunable: !!rec.live.httpTunable, model: rec.live.model }), S19 = { httpTunable: true, model: 'Antminer S19 XP' }, NANO = { httpTunable: true, model: 'Avalon Nano 3S' };
const did = () => miner.got.map((g) => (g[2] ? `${g[1]} ${g[2]}` : g[1]));

test('read: both of its ways, whether its boards have power, and whether it mines by itself after a start', async () => {
  fresh(); const r = await poller.pollOne(USER); assert.equal(r.error, null); assert.equal(r.adapter, 'cgminer'); assert.ok(isTna(r) && canRestart(r));
  assert.deepEqual([r.live.httpTunable, r.live.standby, r.live.autoPowerOn, r.live.model, r.live.firmwareVersion, r.live.uptimeSec, r.alignment.status], [true, false, true, 'Antminer S19 XP', '0.8.1', 90000, 'aligned']);
  fresh({}, { powerState: 'idle', autoPowerOn: false, hashRate: 0 }); const i = await poller.pollOne(USER); assert.deepEqual([i.live.standby, i.live.autoPowerOn], [true, false]);
  // an older one that doesn't say is not taken for resting, and a Bitaxe has no such words
  const { powerState, autoPowerOn, ...old } = INFO; const o = poller.extractEspMinerLive(old); assert.equal('standby' in o || 'autoPowerOn' in o, false);
});

// 3.9.74. Gavin: "I moved the miner over to BCH and its not showing the page at all!" Over SV2, LoneStrike Cash only knows its name, and
// with no maker known its web page is asked first. That is a Bitaxe's kind of page, and so it was one
test('no maker known: it is the same miner, in every way', async () => {
  fresh(); const known = await poller.pollOne(USER), same = (r) => { const { lastCheckedAt, hrSamples, counter, ...rest } = r; return rest; };
  for (const maker of [null, 'OSS']) { poller.forget(USER); miner.maker = maker; const r = await poller.pollOne(USER); assert.deepEqual(same(r), same(known), String(maker)); assert.ok(r.live.phonePage && isTna(r) && canRestart(r)); }
  // one that the app had already taken for a Bitaxe is right with the next look
  miner.maker = null; poller.forget(USER, 'esp-miner'); const again = await poller.pollOne(USER); assert.deepEqual([again.adapter, again.live.phonePage, again.alignment.status], ['cgminer', true, 'aligned']);
  // a Bitaxe stays one, and an Antminer whose other way in is shut still has its page
  poller.forget(USER); fresh({}, { deviceModel: 'Bitaxe Gamma', ASICModel: 'BM1370', asicCount: 1 }); const b = await poller.pollOne(USER); assert.deepEqual([b.adapter, b.live.phonePage], ['esp-miner', undefined]);
  poller.forget(USER); fresh(); miner.shut = true; const s = await poller.pollOne(USER); miner.shut = false; assert.deepEqual([s.live.phonePage, s.live.model, s.error], [true, 'Antminer S19 XP', null]); miner.maker = 'Bitmain'; poller.forget(USER);
});

// 3.9.74: its page asks how a change went while its mining restarts, and was told that it is for an Antminer S19 XP only
test('away for a minute, it is still that miner', async () => {
  fresh(); poller.forget(USER); const on = await poller.pollOne(USER); assert.equal(on.phonePage, true); miner.gone = true; miner.shut = true; const off = await poller.pollOne(USER); miner.gone = miner.shut = false;
  assert.deepEqual([off.live, off.phonePage, off.alignment.status], [null, true, 'unreachable']); const back = await poller.pollOne(USER); assert.ok(back.live.phonePage && back.phonePage);
  // only its web page is too slow this once
  miner.gone = true; const slow = await poller.pollOne(USER); assert.deepEqual([slow.adapter, slow.live.phonePage, slow.phonePage], ['cgminer', true, true]);
  // but ten minutes without it: it may have another firmware by now
  const clock = Date.now; Date.now = () => clock() + 601e3; const later = await poller.pollOne(USER); Date.now = clock; miner.gone = false; assert.deepEqual([later.adapter, later.live.phonePage, later.phonePage], ['cgminer', undefined, undefined]);
  // another miner under the same name is not
  fresh({}, { deviceModel: 'Bitaxe Gamma', ASICModel: 'BM1370', asicCount: 1 }); miner.shut = true; poller.forget(USER); const b = await poller.pollOne(USER); miner.shut = false; assert.equal(b.phonePage, undefined); poller.forget(USER); fresh();
});

test('his own, word for word: its fans, the speed it was told, and a power supply that it cannot set (3.9.69)', () => {
  const his = { ...INFO, fanrpm: 0, fanRpm: [265914, 7507, 0, 0], fanspeed: 81, frequency: 350, defaultFrequency: 360, coreVoltage: 12940, coreVoltageActual: 12500, defaultCoreVoltage: 12940, psuBypass: true }; delete his.targetFrequency;
  const l = poller.extractEspMinerLive(his); assert.deepEqual([l.fanRpm, l.fanPct, l.frequencyMhz, l.frequencySetMhz, l.coreVoltageMv, l.coreVoltageSetMv, l.voltageFixed], [7507, 81, 350, 360, 12500, 12940, true]);
  const n = poller.extractEspMinerLive(INFO); assert.deepEqual([n.fanRpm, n.frequencySetMhz, 'voltageFixed' in n && n.voltageFixed !== null], [2556, 525, false]);
  assert.equal(poller.extractEspMinerLive({ ...his, fanspeed: 100, fanRpm: [265914, 62001, 0, 0] }).fanRpm, null, 'at full speed it only says nonsense: then nothing, and not that they stand still');
  // fans that all stand still are told, and a Bitaxe's fan and speed stay as they were
  assert.equal(poller.extractEspMinerLive({ ...his, fanRpm: [0, 0, 0, 0] }).fanRpm, 0); assert.equal(poller.extractEspMinerLive({ ...INFO, fanRpm: [0, 0] }).fanRpm, 0);
  const b = poller.extractEspMinerLive({ ASICModel: 'BM1370', fanrpm: 4200, frequency: 575, defaultFrequency: 525 }); assert.deepEqual([b.fanRpm, b.frequencySetMhz ?? null, b.voltageFixed ?? null], [4200, null, null]);
});

test('started again through its own page: its program the first time, all of it after that. Nothing goes to port 4028', async () => {
  fresh(); const r = await poller.pollOne(USER); miner.got = [];
  assert.deepEqual(await dispatch(IP, r.adapter, 'restart', {}, ctx(r)), { ok: true, restart: true, how: 'restart' }); assert.deepEqual(await dispatch(IP, r.adapter, 'restart', { whole: true }, ctx(r)), { ok: true, restart: true, how: 'reboot' });
  assert.deepEqual(did(), ['/api/system/restart', '/api/system/reboot']);
});

test('what an older version may do with a command: not know it, answer with its web page, or go down before it answers', async () => {
  for (const [how, want, asked] of [
    [{ '/api/system/restart': 404 }, 'reboot', 2], [{ '/api/system/restart': 405 }, 'reboot', 2], [{ '/api/system/restart': 'page' }, 'reboot', 2], [{ '/api/system/restart': 'breaks' }, 'restart', 1], [{ '/api/system/restart': { message: 'System will restart shortly.' } }, 'restart', 1],
    [{ '/api/system/restart': 404, '/api/system/reboot': 'page' }, null, 2], [{ '/api/system/restart': { ok: false, err: 'busy' } }, null, 1], [{ '/api/system/restart': 500 }, null, 1]]) {
    fresh(how); const r = await tnaRestart(IP, false); assert.deepEqual([r.ok ? r.how : null, miner.got.length], [want, asked], JSON.stringify(how));
  }
  fresh({ '/api/system/reboot': 404 }); assert.equal((await tnaRestart(IP, true)).how, 'restart');
  fresh({ '/api/system/restart': 500 }); assert.deepEqual(await dispatch(IP, 'cgminer', 'restart', {}, S19), { ok: false, error: 'http_500', message: 'restart failed or miner unreachable' }); assert.equal(miner.got.length, 1, 'and never the command of an Avalon');
  fresh(); miner.gone = true; const g = await dispatch(IP, 'cgminer', 'restart', {}, S19); assert.deepEqual([g.ok, g.error], [false, 'ECONNREFUSED']);
});

test('an Avalon with it: the same, and its own command if its page fails. One without goes on as before', async () => {
  fresh(); assert.equal((await dispatch(IP, 'cgminer', 'restart', {}, NANO)).how, 'restart'); assert.deepEqual(did(), ['/api/system/restart']);
  fresh({ '/api/system/restart': 404, '/api/system/reboot': 404 }); await dispatch(IP, 'cgminer', 'restart', {}, NANO); assert.deepEqual(did(), ['/api/system/restart', '/api/system/reboot', 'ascset 0,reboot,0']);
  fresh(); await dispatch(IP, 'cgminer', 'restart', {}, { model: 'Avalon Nano 3S' }); assert.deepEqual(did(), ['ascset 0,reboot,0']);
});

test('power for its boards: an Antminer has one command for it, an Avalon another. Never for a miner that has neither', async () => {
  fresh(); assert.equal((await dispatch(IP, 'cgminer', 'power-on', {}, S19)).ok, true); assert.deepEqual(did(), ['/api/power/on']);
  fresh({ '/api/power/on': 404 }); assert.equal((await dispatch(IP, 'cgminer', 'power-on', {}, NANO)).ok, true); assert.deepEqual(did(), ['/api/power/on', '/api/system/power {"on":true}']);
  fresh({ '/api/power/on': { ok: false, err: 'Locked by TNA Switch' } }); const r = await dispatch(IP, 'cgminer', 'power-on', {}, S19); assert.deepEqual([r.ok, r.message, miner.got.length], [false, 'Locked by TNA Switch', 1]);
  fresh(); for (const [a, c] of [['esp-miner', { httpTunable: true }], ['cgminer', {}], [null, {}]]) assert.equal((await dispatch(IP, a, 'power-on', {}, c)).ok, false); assert.deepEqual(miner.got, []);
});
