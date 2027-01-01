'use strict';
// An Antminer's page on a phone (3.9.70): what the miner says of itself, put in order; how much of its work it does twice, out of
// its log; which of its chips found the shares; and what it is told. Gavin's S19 XP with TNA-OS 0.8.1, as it answered on Dec 31.
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_machine.js
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src'), IP = '127.0.0.78', NAME = 'bc1qexampleexampleexampleexampleexample00.S19XP';
const M = require(path.join(SRC, 'machine.js'));

const { INFO, KEY, S21, line } = require('./antminer_rig.js');
const miner = { info: INFO, logs: '', got: [], how: {} };
let web; const real = http.request;
before(async () => {
  web = http.createServer((q, a) => {
    let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => {
      a.setHeader('content-type', 'application/json'); const h = miner.how[q.url]; if (q.method !== 'GET') miner.got.push([q.method, q.url, b && JSON.parse(b)]);
      if (h === 'page') { a.setHeader('content-type', 'text/html'); return a.end('<!doctype html><html></html>'); }
      if (typeof h === 'number') { a.statusCode = h; return a.end('{}'); } if (h) return a.end(JSON.stringify(h));
      if (q.method !== 'GET') return a.end('{"ok":true}');
      const say = { '/api/system/info': miner.info, '/api/system/asic': { ASICModel: 'BM1366', absMaxFrequency: 585, defaultFrequency: 485 }, '/api/system/logs': { logs: miner.logs } }[q.url]; if (!say) { a.statusCode = 404; return a.end('{}'); } a.end(JSON.stringify(say));
    });
  });
  await new Promise((r) => web.listen(0, '127.0.0.1', r)); const port = web.address().port;
  http.request = (o, ...r) => real.call(http, o && o.host === IP ? { ...o, host: '127.0.0.1', port: miner.gone ? 1 : port } : o, ...r);
});
after(() => { http.request = real; web.close(); });
const fresh = (how = {}, info = {}) => { M.counts.clear(); miner.got = []; miner.how = how; miner.gone = false; miner.logs = ''; miner.info = { ...INFO, ...info }; };
const OF = { real: 39.3e12, best: 4.1e9, ports: { platform: 'umbrel', coin: 'btc', main: '3333', sv2: '3336' }, coin: 'LoneStrike' };

test('his own, put in order', async () => {
  fresh({ '/api/power/state': 'page' }); miner.logs = ['noise', line(1000, 215657), line(2000, 215739), line(3100, 215814), 'pool: authorized bc1qexampleexampleexampleexampleexample00.S19XP'].join('\n');
  const r = await M.look(IP, NAME, OF), p = r.page; assert.equal(r.ok, true);
  assert.deepEqual([p.model, p.version, p.boards, p.mhz, p.target, p.maxMhz, p.watts, p.guessed, p.best, p.up], ['Antminer S19 XP', '0.8.1', 1, 425, 425, 585, 863, true, 4.1e9, 51146]);
  assert.deepEqual([p.real, p.says], [39.3e12, 44796330000000]); assert.deepEqual(p.temp, { in: 46.44, out: 64, warn: 60, hot: 62, danger: 75, cool: 50, blind: false }); assert.deepEqual(p.fan, { pct: 81, rpm: 7507, auto: true, target: 55, hand: 81, pid: [8, 0.3, 0.5] });
  assert.deepEqual(p.slots.map((s) => [s.id, s.name, s.state, s.th]), [[0, '', 'empty', 0], [1, '', 'empty', 0], [2, 'J12', 'mining', 43332e9]]);
  assert.deepEqual(p.pools.map((x) => [x.name, x.mine, x.backup, x.what, x.diff, x.used, x.alive]), [['LoneStrike', true, false, 'SV2 · 3336', 37529, true, true], ['LoneStrike', true, true, 'SV1 · 3333', 1000, false, true]]);
  assert.deepEqual(p.sys, { name: 'TNA-Miner', ip: IP, cable: true, got: 14.63, sent: 82.89, down: 1.39, up: 0, mac: '02:dc:ce:cb:be:59', dhcp: null, cpuMhz: 667, cpuTemp: 45, load: 2.2, loads: [2.34, 2.35], ram: [54, 228] }); assert.deepEqual([p.volt, p.chips, p.power, 'screen' in p], [{ fixed: true, mv: 12500, lo: 11880, hi: 15120, set: 12940, typed: 12500 }, { n: 110, of: 110, kind: 'BM1366' }, null, false]);
  // 3.9.73, the rest of what its own page has
  assert.deepEqual([p.oil, p.free, p.early, p.presets, p.should, p.bestNow], [{ on: false, more: 15, pump: 2, speed: 100, cooler: 1 }, { on: false, at: 95 }, null, null, 425 * 98340 * 1e6, 3946841922.48]); assert.deepEqual(p.line, { extra: [false, false], keep: false }); assert.deepEqual([p.slots[2].apart, p.slots[2].on, p.chart.day], [{ on: false, mhz: 0 }, true, []]);
  assert.ok(!('heat' in p.slots[2]) && !('own' in p.slots[2]), 'its chips have no thermometer, and say 0');
  assert.deepEqual(p.twice, { pct: 7, n: 3 }); assert.equal(p.limit, 395);
  assert.ok(!p.log.join().includes('exampleexample') && p.log[4].includes('bc1qexam…le00.S19XP'), p.log[4]);
  // nothing of its keys and addresses goes along
  assert.ok(!JSON.stringify(p).includes(KEY.slice(0, 6)) && !JSON.stringify(p).includes('192.168.50.228'));
});

test('what it does twice: kept from look to look, and begun again with another speed or a new start', () => {
  M.counts.clear(); const at = (...rows) => rows.map(([a, b]) => line(a, b)).join('\n'), see = (t, mhz) => M.twiceOf(M.noteLog('a', t, mhz));
  assert.equal(see(at([100, 10], [200, 20]), 460), null, 'two counts say too little'); assert.deepEqual(see(at([200, 20], [300, 30], [400, 40]), 460), { pct: 9.1, n: 4 });
  assert.deepEqual(see(at([400, 40], [500, 50]), 460), { pct: 9.1, n: 5 }, 'each count once'); assert.equal(see(at([500, 50], [600, 50]), 395), null, 'another speed');
  assert.deepEqual(see(at([700, 50], [800, 50]), 395), { pct: 0, n: 4 }); assert.equal(see(at([5, 0], [9, 0]), 395), null, 'its program started again'); assert.equal(see('', 395), null); assert.equal(M.twiceOf(M.noteLog('b', undefined, 0)), null);
});

test('the speed up to which nothing is done twice: known of his, measured of others, remembered', async () => {
  assert.equal(M.known('BM1366', 110, '0.8.1'), 396); assert.equal(M.known('BM1366', 110, '0.12.5'), 0); assert.equal(M.known('BM1366', 77, '0.8.1'), 0);
  fresh(); let r = await M.look(IP, NAME, OF); assert.deepEqual([r.page.twice, r.page.limit], [null, 396]);
  const found = []; fresh({}, { version: '0.12.5' }); miner.logs = [line(0, 0), line(860, 140), line(1720, 280)].join('\n'); r = await M.look(IP, NAME, { ...OF, found: (m) => found.push(m) }); assert.deepEqual([r.page.twice.pct, r.page.limit, found], [14, 366, [366]]);
  fresh({}, { version: '0.12.5' }); r = await M.look(IP, NAME, { ...OF, limit: 366 }); assert.equal(r.page.limit, 366); fresh({}, { version: '0.12.5' }); r = await M.look(IP, NAME, OF); assert.equal(r.page.limit, 0);
});

test('the limit is gone once it runs above it and does nothing twice, and back as soon as it does', async () => {
  const at = (mhz, ...rows) => { fresh({}, { frequency: mhz, boards: INFO.boards.map((b) => (b.chips ? { ...b, frequency: mhz } : b)) }); miner.logs = rows.map(([a, b]) => line(a, b)).join('\n'); }, found = [], of = { ...OF, found: (m) => found.push(m) };
  at(460.4, [1000, 50], [2131, 50], [3262, 50]); let p = (await M.look(IP, NAME, of)).page; assert.deepEqual([p.twice.pct, p.limit, found], [0, 396, []], 'three counts say too little');
  at(460.4, [1000, 50], [2131, 50], [3262, 50], [4393, 50]); p = (await M.look(IP, NAME, of)).page; assert.deepEqual([p.limit, found], [0, [-1]]);
  at(395.4, [1000, 50], [2131, 50], [3262, 50], [4393, 50]); p = (await M.look(IP, NAME, { ...of, limit: -1 })).page; assert.deepEqual([p.limit, found], [0, [-1]], 'remembered at every speed');
  at(395.4, [1000, 50], [2131, 50], [3262, 50], [4393, 50]); p = (await M.look(IP, NAME, of)).page; assert.deepEqual([p.limit, found], [396, [-1]], 'nothing twice below the limit proves nothing');
  at(460.4, [1000, 50], [1860, 190], [2720, 330]); p = (await M.look(IP, NAME, { ...of, limit: -1 })).page; assert.deepEqual([p.limit, found], [396, [-1, 396]], 'its mining began anew, and with it the old size');
});

test('its lines of the last hour, and what a newer one says of its boards', async () => {
  const now = Date.now(), samples = [{ ts: now - 2 * 3600e3, hr: 1e12, t: 40 }, { ts: now - 120e3, hr: 44e12, pw: 800, t: 63.5, f: 75 }, { ts: now - 60e3, hr: 45e12, pw: 800 }];
  fresh({ '/api/power/state': { powerState: 'idle' } }, { powerMeasured: true, targetFrequency: 500 }); const p = (await M.look(IP, NAME, { ...OF, samples })).page;
  assert.deepEqual([p.chart.says.map((x) => x[1]), p.chart.temp.map((x) => x[1]), p.chart.fan.map((x) => x[1])], [[44e12, 45e12], [63.5], [75]]); assert.deepEqual([p.power, p.guessed, p.target], ['idle', false, 500]);
});

test('its day, its presets, and a pool outside that only has the same port', async () => {
  const now = Date.now(), M5 = 300e3, history = { timestampBase: now - 300 * M5, timestamps_1d: Array.from({ length: 300 }, (_, i) => (i + 1) * M5), hashrate_1d: Array.from({ length: 300 }, (_, i) => (i === 299 ? 0 : 44000 + i)) };
  const other = [{ url: 'stratum+tcp://solo.ckpool.org:3333', host: 'stratum+tcp://solo.ckpool.org:3333', port: 3333, protocol: 'v1', user: 'x', status: 'alive' }, { url: 'sv2://umbrel.local:3336/' + KEY, port: 3336, protocol: 'v2', user: 'x' }, { url: '', host: '', port: 3333 }];
  fresh({ '/api/system/asic': { absMaxFrequency: 585, userPresets: [{ name: 'Night', frequency: 350, voltage: 12.5 }, { name: 'All it can', frequency: 460, voltage: 12940 }, { name: '' }, null] } }, { history, autoPowerOn: false, stratum: { pools: other } });
  const p = (await M.look(IP, NAME, OF)).page; assert.equal(p.chart.day.length, 299, 'the last day, and nothing that is 0'); assert.deepEqual(p.chart.day[298], [Math.round((now - M5) / 1000), 44298e9]); assert.equal(p.early, false);
  assert.deepEqual(p.presets, [{ name: 'Night', mhz: 350, mv: 12500 }, { name: 'All it can', mhz: 460, mv: 12940 }]); assert.deepEqual(p.pools.map((x) => [x.name, x.mine]), [['solo.ckpool.org', false], ['LoneStrike', true]]);
});

test('chips that tell their temperature (an S21, a T21), and those that are counted by the miner itself', async () => {
  fresh({}, { ...S21, boards: [S21.boards[0], S21.boards[1], { ...S21.boards[2], chipTempsSupported: false }] });
  const { slots, chips } = (await M.look(IP, NAME, OF)).page; assert.deepEqual([slots[0].heat[0], slots[0].heat[107], slots[0].heat.length, slots[0].own[0], slots[0].quiet], [60, 71, 108, 600, null]); assert.deepEqual([slots[1].heat.length, slots[1].heat[50], slots[1].quiet[3]], [107, 86, 420]);
  assert.ok(!('heat' in slots[2]) && slots[2].own, 'one that says it has none is believed'); assert.deepEqual(chips, { n: 323, of: 324, kind: 'BM1368' }, 'one chip is missing');
});

test("one that doesn't answer, and one that is something else", async () => {
  fresh(); miner.gone = true; assert.equal((await M.look(IP, NAME, OF)).ok, false); fresh({ '/api/system/info': 'page' }); assert.deepEqual(await M.look(IP, NAME, OF), { ok: false, error: 'other' });
  fresh({ '/api/system/info': { hashRate: 1 } }); assert.deepEqual(await M.look(IP, NAME, OF), { ok: false, error: 'other' }); fresh({ '/api/system/asic': 404, '/api/system/logs': 'page' }); const r = await M.look(IP, NAME, OF); assert.deepEqual([r.ok, r.page.maxMhz, r.page.log], [true, 600, []]);
});

test('its chips, by the shares they found', () => {
  // as his come in: the number's bytes the other way round; above the core, 0 to 111, below it the place, and each chip has a 200th of that
  const swap = (n) => (((n & 255) << 24) | ((n >>> 8 & 255) << 16) | ((n >>> 16 & 255) << 8) | (n >>> 24)) >>> 0, all = [];
  const of = (chip, i, part = 200, wide = 1) => swap((((i * 7919) % 112) * 2 ** 25 + Math.floor((chip + (i * 0.618034 % 1) * wide) / part * 2 ** 25)) >>> 0);
  for (let c = 0; c < 110; c++) for (let i = 0; i < (c === 7 ? 0 : c === 9 ? 3 : 10); i++) all.push(of(c, i + c * 13));
  const f = M.chipsFrom(all, 'BM1366', 110); assert.deepEqual(f, Array.from({ length: 110 }, (_, c) => (c === 7 ? 0 : c === 9 ? 3 : 10)), 'all 110, up to the last'); assert.deepEqual(M.chipsFrom(all.map(swap), 'BM1366', 110), f, 'either way round');
  const last = M.lastOf(all.map((n, i) => [1000 + i, n, 1]), 'BM1366', 110); assert.deepEqual([last[0], last[7], last[109]], [1009, 0, 1000 + all.length - 1], 'and when each found its last'); assert.equal(M.lastOf(all.map((n) => [1, n, 1]), 'BM1370', 110), null);
  // too fast, each runs a sixth into the next one's piece, and the last one over the end
  const fast = []; for (let c = 0; c < 110; c++) for (let i = 0; i < 40; i++) fast.push(of(c, i * 3 + c, 200, 1.16)); const g = M.chipsFrom(fast, 'BM1366', 110); assert.ok(g && Math.min(...g) > 25 && g[109] >= 40, String(g));
  assert.equal(M.chipsFrom(all.slice(0, 200), 'BM1366', 110), null, 'too few to say'); assert.equal(M.chipsFrom(all, 'BM1370', 110), null); assert.equal(M.chipsFrom(all, 'BM1366', 0), null);
  assert.equal(M.chipsFrom(Array.from({ length: 2000 }, (_, i) => (i * 2654435761) >>> 0), 'BM1366', 110), null, 'from anywhere: nothing rather than something wrong');
  for (const part of [128, 256]) { const l = []; for (let c = 0; c < 110; c++) for (let i = 0; i < 10; i++) l.push(of(c, i + c * 13, part)); assert.equal(M.chipsFrom(l, 'BM1366', 110), null, `pieces of another size: a ${part}th`); }
});

test("the pool's files: his shares of the last hours, no one else's, none that didn't count", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-mach-')), now = Date.now(), t = Math.floor(now / 1000), one = (at, o = {}) => JSON.stringify({ workername: NAME, nonce: '0a0b0c0d', diff: 30000, result: true, createdate: `${at},5`, ...o });
  fs.mkdirSync(path.join(dir, '000efdaa')); fs.mkdirSync(path.join(dir, 'pool')); fs.writeFileSync(path.join(dir, '000efdaa', '6a.sharelog'), [one(t - 60), one(t - 30, { result: false, 'reject-reason': 'Stale' }), one(t - 25, { result: false, error: 'Above target' }), one(t - 24, { result: false, 'reject-reason': 'Stale' }), one(t - 7 * 3600), one(t - 20, { workername: NAME + '2' }), 'cut off {', one(t - 10, { nonce: 'ffffffff', diff: 60000 })].join('\n')); fs.writeFileSync(path.join(dir, '000efdaa', 'x.log'), one(t));
  const got = await M.sharesOf(dir, NAME, 6, now); assert.deepEqual(got, { good: [[t - 60, 0x0a0b0c0d, 30000], [t - 10, 0xffffffff, 60000]], bad: [[t - 30, 'Stale'], [t - 25, 'Above target'], [t - 24, 'Stale']] }); assert.deepEqual(await M.sharesOf(path.join(dir, 'none'), NAME, 6), { good: [], bad: [] });
  assert.deepEqual(M.refused(got.bad), [{ why: 'Stale', n: 2, last: (t - 24) * 1000 }, { why: 'Above target', n: 1, last: (t - 25) * 1000 }], 'why they were refused, the most frequent first'); assert.deepEqual(M.refused(got.bad, (t - 26) * 1000).map((r) => [r.why, r.n]), [['Above target', 1], ['Stale', 1]]); assert.deepEqual(M.refused([]), []);
  const each = Array.from({ length: 1440 }, (_, i) => [t - 5760 + i * 4, 1, 30000]), a = M.arrived(each, now); assert.equal(a.length, 12); for (const [, v] of a.slice(1)) assert.ok(Math.abs(v / (30000 * 2 ** 32 / 4) - 1) < 0.02, v); assert.deepEqual(M.arrived([], now), []);
  assert.ok(Math.abs(M.hourOf(each, now) / (30000 * 2 ** 32 / 4) - 1) < 0.01); assert.ok(Math.abs(M.hourOf(each.filter((x) => x[0] > t - 1800), now) / (30000 * 2 ** 32 / 4) - 1) < 0.01, 'begun half an hour ago'); assert.equal(M.hourOf([], now), 0);
});

test('what it is told: only what was changed, within its bounds, at the right place', async () => {
  fresh(); assert.deepEqual(await M.tell(IP, 'set', { mhz: 395, warn: 60, hot: 64 }), { ok: true }); assert.deepEqual(miner.got, [['PATCH', '/api/system', { frequency: 395 }], ['PATCH', '/api/thermal/thresholds', { normal: { warn: 60, hot: 64 } }]]);
  assert.deepEqual(M.writes({ mhz: 5, auto: true, hand: 50, target: 99, screen: false, say: 'a' }), { sys: { frequency: 100, autofanspeed: 1, pidTargetTemp: 70 }, heat: {} }); assert.deepEqual(M.writes({ auto: false, hand: 5 }).sys, { autofanspeed: 0, fanspeed: 20 });
  // 3.9.73. Gavin: "Theres actually alot of the setting left out. Pretty much EVERYTHING!!!!"
  assert.deepEqual(M.writes({ fixed: false, typed: 99999, mv: 12940, blind: true, free: true, freeAt: 200, early: false, p: 7.5, i: 0.25, d: 99, cool: 10, name: ' S19XP-1 ' }), { sys: { psuBypass: false, bypassVoltage: 16000, coreVoltage: 12940, ignoreTempSensorFault: true, bdocMode: true, bdocOverheatTemp: 120, autoPowerOn: false, pidP: 7.5, pidI: 0.25, pidD: 20, hostname: 'S19XP-1' }, heat: { bdoc: { bdocOverheat: 120 }, rebootCooldown: 20 } });
  assert.deepEqual(M.writes({ oil: true, more: 10, pump: 3 }, INFO), { sys: { immersionMode: true, immersionConfig: { pumpChannel: 3, pumpSpeed: 100, radiatorChannel: 1, tempOffset: 10 } }, heat: { immersion: { offset: 10 } } }, 'its pump and radiator go along as a whole');
  for (const name of ['', 'two words', '-x', 'ü', 'a'.repeat(40), 7, null]) assert.deepEqual(M.writes({ name }), { sys: {}, heat: {} }, String(name));
  fresh(); assert.deepEqual(await M.tell(IP, 'set', { warn: 70, hot: 62 }), { ok: false, error: 'order' }); assert.deepEqual(await M.tell(IP, 'set', {}), { ok: false, error: 'empty' }); assert.deepEqual(await M.tell(IP, 'uninstall'), { ok: false, error: 'bad_action' }); assert.deepEqual(miner.got, []);
  for (const [what, v, want] of [['restart', {}, '/api/system/restart'], ['reboot', {}, '/api/system/reboot'], ['off', {}, '/api/power/off'], ['on', {}, '/api/power/on'], ['board', { board: 2 }, '/api/board/2/reset'], ['enable', { board: 2, on: false }, '/api/board/2/enable']]) { fresh(); assert.equal((await M.tell(IP, what, v)).ok, true, what); assert.equal(miner.got[0][1], want); }
  fresh(); assert.deepEqual(await M.tell(IP, 'reboot'), { ok: true, how: 'reboot' }); fresh({ '/api/system/reboot': 404 }); assert.deepEqual(await M.tell(IP, 'reboot'), { ok: true, how: 'restart' }, 'a version that can only do the half of it: the page says so');
  fresh(); await M.tell(IP, 'enable', { board: 2, on: false }); assert.deepEqual(miner.got[0][2], { enabled: false }); fresh({ '/api/power/off': 'page' }); assert.deepEqual(await M.tell(IP, 'off'), { ok: false, error: 'unknown', message: undefined }); fresh(); assert.equal((await M.tell(IP, 'board', {})).ok, false);
  fresh({}, { psuBypass: true }); assert.deepEqual(await M.tell(IP, 'set', { fixed: false }, 1), { ok: false, error: 'not_taken' }, 'it said ok, and still shows the old one'); fresh({}, { psuBypass: false, pidP: 7.5 }); assert.deepEqual(await M.tell(IP, 'set', { fixed: false, p: 7.5 }, 1), { ok: true }); fresh({}, { pidP: 8 }); assert.deepEqual(await M.tell(IP, 'set', { p: 7.5 }, 1), { ok: false, error: 'not_taken' });
  fresh(); assert.deepEqual(await M.tell(IP, 'keep', { name: ' All it can ', mhz: 460, mv: 12900 }), { ok: true }); assert.deepEqual(miner.got, [['POST', '/api/presets', { name: 'All it can', chip: 'BM1366', frequency: 460, voltage: 12.9 }]]); assert.deepEqual(await M.tell(IP, 'keep', { name: ' ' }), { ok: false, error: 'empty' });
  fresh({ '/api/presets/All%20it%20can': { ok: true } }); assert.deepEqual(await M.tell(IP, 'forget', { name: 'All it can' }), { ok: true }); assert.deepEqual(miner.got.map((g) => g.slice(0, 2)), [['DELETE', '/api/presets/All%20it%20can']]);
  fresh(); assert.deepEqual(await M.tell(IP, 'apart', { board: 2, on: true, mhz: 430 }), { ok: true }); assert.deepEqual(await M.tell(IP, 'apart', { board: 2, on: false }), { ok: true }); assert.deepEqual(miner.got, [['POST', '/api/board/2/frequency', { override: true, mhz: 430 }], ['POST', '/api/board/2/frequency', { override: false }]]); assert.deepEqual(await M.tell(IP, 'apart', { board: 2, on: true }), { ok: false, error: 'empty' });
  fresh({ '/api/system/ping': { success: true, rtt: 0.42 } }); assert.deepEqual(await M.tell(IP, 'ping', { pool: 0 }), { ok: true, ms: 0.4 }); assert.deepEqual(miner.got[0][2], { target: '192.168.50.228' }); fresh({ '/api/system/ping': { success: false, rtt: 0 } }); assert.equal((await M.tell(IP, 'ping')).ok, false);
});
