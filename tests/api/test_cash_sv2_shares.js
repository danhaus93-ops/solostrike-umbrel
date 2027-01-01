'use strict';
// LoneStrike Cash, 3.9.54: the shares of miners on its Stratum V2 pool are counted in the pool's own totals, as those of
// V1 miners always were. Gavin: "Sound effects work on btc but not bch!" The sound of a share landing listens to the
// pool's count, and in Cash that only had the V1 pool's log: with his miners on V2 it stood at 0. The Share windows and
// /metrics said 0 too.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { createEngineBridge } = require(path.join(SRC, 'cash', 'engine-bridge.js'));
const ADDR = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt';
const key = (n) => `${ADDR}.${n}`;

// an engine whose list the test writes, and a clock of the test's own
function rig(state, t0 = 1_800_000_000_000) {
  const real = Date.now; let T = t0, rows = [], up = true;
  Date.now = () => T;
  const bridge = createEngineBridge({ url: 'http://engine.test', fetchImpl: async () => { if (!up) throw new Error('down'); return { ok: true, json: async () => ({ workerList: rows }) }; } });
  return {
    get now() { return T; }, bridge,
    sec: () => Math.floor(T / 1000),
    // one look at the engine, `secs` after the last, and the three status polls that come before the next one
    async look(list, secs = 5) { T += secs * 1000; rows = list; await bridge.poll(); for (let i = 0; i < 3; i++) bridge.apply(state, { address: ADDR }); },
    set up(v) { up = v; }, end() { Date.now = real; },
  };
}
const row = (r, name, accepted, more = {}) => ({ name, proto: 'SV2', accepted, rejected: 0, rejectReasons: null, hs: { '1m': 6e12, '5m': 6e12 }, best: 1000, last: r.sec() - 1, firstSeen: r.sec() - 30, idle: false, ...more });
const pool = (t0, more = {}) => ({ workers: {}, shareCounters: {}, shareStatsStartedAt: t0, shares: { acceptedCount: 0, rejectedCount: 0, stale: 0, rejectReasons: {}, acceptedSdiffSum: 0, ...more } });

test('every share a V2 miner sends is in the pool\'s count, once', async () => {
  const T0 = 1_800_000_000_000, state = pool(T0 - 3600000, { acceptedCount: 100, rejectedCount: 1, stale: 1, rejectReasons: { Stale: 1, Duplicate: 1 }, acceptedSdiffSum: 5000 });
  state.shareCounters[key('S19XP')] = { protocol: 'sv1', accepted: 100, rejected: 1, stale: 1, sdiffSum: 5000, rejectReasons: { Stale: 1, Duplicate: 1 }, bestSinceReset: 77 };
  const r = rig(state, T0);
  try {
    // one that came since the count began, and one the engine has known for longer
    await r.look([row(r, 'white1', 8), row(r, 'old1', 5000, { firstSeen: r.sec() - 86400 })]);
    assert.equal(state.shares.acceptedCount, 108, 'the new miner\'s 8; not the 5000 from before the count began');
    assert.equal(state.shareCounters[key('white1')].accepted, 8);
    assert.equal(state.shareCounters[key('old1')].accepted, 0);
    await r.look([row(r, 'white1', 12), row(r, 'old1', 5003)]);
    assert.equal(state.shares.acceptedCount, 115, '4 and 3 more');
    assert.equal(state.shareCounters[key('S19XP')].accepted, 100, 'a V1 miner\'s are its own');
    // the work: 12 TH/s for 5 seconds, in shares of difficulty 1
    assert.ok(Math.abs(state.shares.acceptedSdiffSum - (5000 + (12e12 * 5) / 2 ** 32)) < 1e-3, `the work they stand for (${state.shares.acceptedSdiffSum})`);
    // refused ones, in the words the pages know; a late one is stale, as in ckpool's log
    await r.look([row(r, 'white1', 12, { rejected: 4, rejectReasons: { 'stale-share': 2, 'difficulty-too-low': 1 } }), row(r, 'old1', 5003)]);
    assert.deepEqual([state.shares.acceptedCount, state.shares.rejectedCount, state.shares.stale], [115, 3, 3], 'two stale; one too easy and one without a reason are refused');
    assert.deepEqual(state.shares.rejectReasons, { Stale: 3, Duplicate: 1, 'Above target': 1 });
    const c = state.shareCounters[key('white1')];
    assert.deepEqual([c.accepted, c.rejected, c.stale, c.rejectReasons], [12, 2, 2, { Stale: 2, 'Above target': 1 }]);
    assert.equal(c.lastRejectReason, 'Above target');
    // its connection starts over: what it had done stays counted
    await r.look([row(r, 'white1', 1), row(r, 'old1', 5003)]);
    assert.equal(state.shares.acceptedCount, 115);
    await r.look([row(r, 'white1', 6), row(r, 'old1', 5004)]);
    assert.equal(state.shares.acceptedCount, 121);
    // the engine stops for a while; nothing is lost or counted twice
    r.up = false; await r.look([]); r.up = true;
    await r.look([row(r, 'white1', 9), row(r, 'old1', 5004)]);
    assert.equal(state.shares.acceptedCount, 124);
    // the counts are the sums of the miners', which is how a restart brings them back
    const sum = (f) => Object.values(state.shareCounters).reduce((n, x) => n + (x[f] || 0), 0);
    assert.deepEqual([sum('accepted'), sum('rejected'), sum('stale')], [124, 3, 3]);
    assert.ok(Math.abs(sum('sdiffSum') - state.shares.acceptedSdiffSum) < 1e-6);
  } finally { r.end(); }
});

// 3.9.74. The engine reads a refused share in its pool's log at once, and asks the pool why every ten seconds: the count comes first, its
// reasons a look or two later. Gavin's S19 XP had 15 refused shares and a reason for 2 of them: "Having too many rejects on the app!"
test('a refused share gets its reason, however late that comes', async () => {
  const T0 = 1_800_000_000_000, state = pool(T0 - 3600000), r = rig(state, T0), c = () => state.shareCounters[key('S19XP')];
  const both = () => { const x = c(); return [[x.rejected, x.stale, x.rejectReasons], [state.shares.rejectedCount, state.shares.stale, state.shares.rejectReasons]]; }, same = (v) => assert.deepEqual(both(), [v, v]);
  try {
    await r.look([row(r, 'S19XP', 10)]); same([0, 0, {}]); assert.equal(c().lastRejectAt, undefined);
    await r.look([row(r, 'S19XP', 12, { rejected: 5, rejectReasons: {} })]); same([5, 0, {}]); const at = c().lastRejectAt; assert.equal(at, r.now, 'when it was refused is known before the reason');
    await r.look([row(r, 'S19XP', 14, { rejected: 5, rejectReasons: { 'difficulty-too-low': 4, 'stale-share': 1 } })]);
    same([4, 1, { 'Above target': 4, Stale: 1 }]); assert.equal(c().lastRejectAt, at, 'and is not the time the reason came');
    // the next ones, one with its reason and two without, and then theirs; the time didn't fit: as in ckpool's own words
    await r.look([row(r, 'S19XP', 15, { rejected: 8, rejectReasons: { 'difficulty-too-low': 4, 'stale-share': 2 } })]); same([6, 2, { 'Above target': 4, Stale: 2 }]);
    await r.look([row(r, 'S19XP', 16, { rejected: 8, rejectReasons: { 'difficulty-too-low': 4, 'stale-share': 2, 'invalid-share': 2 } })]); same([6, 2, { 'Above target': 4, Stale: 2, 'Ntime out of range': 2 }]);
    for (let i = 0; i < 3; i++) await r.look([row(r, 'S19XP', 17 + i, { rejected: 8, rejectReasons: { 'difficulty-too-low': 4, 'stale-share': 2, 'invalid-share': 2 } })]);
    same([6, 2, { 'Above target': 4, Stale: 2, 'Ntime out of range': 2 }]);
    // it connects again: both start over, and what it had stays
    await r.look([row(r, 'S19XP', 1, { rejected: 1, rejectReasons: {} })]); await r.look([row(r, 'S19XP', 2, { rejected: 1, rejectReasons: { 'stale-share': 1 } })]);
    same([6, 2, { 'Above target': 4, Stale: 2, 'Ntime out of range': 2 }]);      // (a count below the last one is no new share: it has to pass it)
  } finally { r.end(); }
});

test('a miner that leaves keeps its shares in the count, and its best is the engine\'s to say', async () => {
  const T0 = 1_800_000_000_000, state = pool(T0), r = rig(state, T0);
  try {
    await r.look([row(r, 'white1', 40, { best: 9e9 }), row(r, 'nano', 5)]);
    assert.equal(state.shares.acceptedCount, 45);
    assert.equal(state.shareCounters[key('white1')].bestSinceReset, 9e9);
    await r.look([row(r, 'nano', 6)]);
    assert.equal(state.workers[key('white1')], undefined, 'it leaves the crew');
    assert.equal(state.shares.acceptedCount, 46);
    assert.deepEqual([state.shareCounters[key('white1')].accepted, state.shareCounters[key('white1')].bestSinceReset, state.shareCounters[key('white1')].bestSdiff], [40, 0, 0]);
    // the same connection is heard from again (a small miner can be quiet for an hour)
    await r.look([row(r, 'white1', 41), row(r, 'nano', 6)]);
    assert.equal(state.shares.acceptedCount, 47, 'one more, not 41');
  } finally { r.end(); }
});

test('resetting the share statistics starts the V2 miners over too', async () => {
  const T0 = 1_800_000_000_000, state = pool(T0), r = rig(state, T0);
  try {
    await r.look([row(r, 'white1', 40, { rejected: 2, rejectReasons: { 'stale-share': 2 } })]);
    // what POST /api/reset-share-stats does, before the engine has reset its own
    for (const c of Object.values(state.shareCounters)) { c.accepted = 0; c.rejected = 0; c.stale = 0; c.bestSdiff = 0; c.sdiffSum = 0; c.rejectReasons = {}; c.lastRejectReason = null; c.lastRejectAt = null; }
    Object.assign(state.shares, { acceptedCount: 0, rejectedCount: 0, stale: 0, rejectReasons: {}, acceptedSdiffSum: 0 }); state.shareStatsStartedAt = r.now;
    await r.look([row(r, 'white1', 41, { rejected: 2, rejectReasons: { 'stale-share': 2 } })]);
    assert.equal(state.shares.acceptedCount, 1);
    // then the engine's counts start over; the pool's own reasons go on where they were
    await r.look([row(r, 'white1', 0, { rejected: 0, rejectReasons: { 'stale-share': 2 } })]);
    await r.look([row(r, 'white1', 3, { rejected: 1, rejectReasons: { 'stale-share': 3 } })]);
    assert.deepEqual([state.shares.acceptedCount, state.shares.rejectedCount, state.shares.stale, state.shares.rejectReasons], [4, 0, 1, { Stale: 1 }]);
  } finally { r.end(); }
});

test('a rental\'s connections come and go: its shares are counted from its totals', async () => {
  const T0 = 1_800_000_000_000, state = pool(T0), r = rig(state, T0);
  const rental = (accepted, a, more = {}) => row(r, 'braiins', accepted, { conns: 60, rental: { w: a * 1000, a, r: 0, b: 0, n: 0, tries: [], t0: T0 + 1000, last: r.now }, ...more });
  try {
    await r.look([rental(20, 20)]);
    await r.look([rental(4, 55)]);          // most of its connections were replaced: the row has 4, and it sent 35 more
    await r.look([rental(30, 90)]);
    assert.equal(state.shares.acceptedCount, 90);
  } finally { r.end(); }
});

test('a connection is counted under its name, once the engine knows it', async () => {
  const T0 = 1_800_000_000_000, state = pool(T0), r = rig(state, T0);
  try {
    await r.look([row(r, 'sv2-1.2', 2, { firstSeen: r.sec() })]);
    assert.equal(state.shares.acceptedCount, 0, 'the first seconds: no name yet');
    await r.look([row(r, 'white1', 5, { firstSeen: r.sec() - 5 })]);
    assert.equal(state.shares.acceptedCount, 5, 'all of them, once');
    assert.equal(state.shareCounters[key('sv2-1.2')], undefined);
    // one that never gets one counts after a minute, and leaves no counter behind when it goes
    for (let i = 0; i < 14; i++) await r.look([row(r, 'white1', 5), row(r, 'sv2-7.1', i, { firstSeen: r.sec() - i * 5 })]);
    assert.equal(state.shares.acceptedCount, 18);
    await r.look([row(r, 'white1', 5)]);
    assert.equal(state.shareCounters[key('sv2-7.1')], undefined);
    assert.equal(state.shares.acceptedCount, 18, 'the count of the pool never goes down (/metrics calls it a counter)');
  } finally { r.end(); }
});

test('two rows of one name, or a row that goes over to the other: nothing is counted twice', async () => {
  const T0 = 1_800_000_000_000, state = pool(T0), r = rig(state, T0);
  try {
    await r.look([row(r, 'white1', 30)]);
    assert.equal(state.shares.acceptedCount, 30);
    // the V1 pool has one of that name now, and both send shares: the V2 row goes to a key of its own
    Object.assign(state.workers[key('white1')], { protocol: undefined, lastSeen: r.now + 4000 });
    await r.look([row(r, 'white1', 33)]);
    assert.ok(state.workers[key('white1') + ' (SV2)']);
    assert.equal(state.shares.acceptedCount, 33);
    // and back, when that one is forgotten
    delete state.workers[key('white1')];
    await r.look([row(r, 'white1', 37)]);
    assert.equal(state.workers[key('white1')].protocol, 'sv2');
    assert.equal(state.workers[key('white1') + ' (SV2)'], undefined);
    assert.equal(state.shares.acceptedCount, 37);
  } finally { r.end(); }
});

// ── Over a restart, and from the version before ─────────────────────────────────
// the share watcher of LoneStrike Cash with a persist.json, in a process of its own (which coin it is, it reads once)
function restored(persist, env = { LS_COIN: 'bch' }) {
  const { spawnSync } = require('child_process');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-cash-count-')), logs = path.join(root, 'logs'), cfg = path.join(root, 'config');
  fs.mkdirSync(logs); fs.mkdirSync(cfg); fs.writeFileSync(path.join(cfg, 'persist.json'), JSON.stringify(persist));
  const script = `
    const { startShareWatcher } = require(${JSON.stringify(path.join(SRC, 'share-watcher.js'))});
    const state = {}; startShareWatcher({ state, logDir: ${JSON.stringify(logs)}, savePersist: () => {}, broadcast: () => {} });
    console.log('RESULT ' + JSON.stringify(state)); process.exit(0);`;
  const e = { ...process.env, CONFIG_DIR: cfg, ...env }; for (const k of Object.keys(e)) if (e[k] === null) delete e[k];
  const r = spawnSync(process.execPath, ['-e', script], { env: e, encoding: 'utf8', timeout: 30000 });
  const line = (r.stdout || '').split('\n').find((l) => l.startsWith('RESULT ')); assert.ok(line, `no result: ${r.stdout}\n${r.stderr}`);
  return JSON.parse(line.slice(7));
}

test('a restart brings the count back, and only what came since is added', async () => {
  const start = Date.now() - 86400000, state = pool(start), r = rig(state, Date.now() - 60000);
  let saved;
  try { await r.look([row(r, 'white1', 40, { rejected: 1, rejectReasons: { 'stale-share': 1 } }), row(r, 'nano', 5)]); await r.look([row(r, 'white1', 44, { rejected: 1, rejectReasons: { 'stale-share': 1 } }), row(r, 'nano', 5)]); saved = JSON.parse(JSON.stringify({ shareCounters: state.shareCounters, shareStatsStartedAt: state.shareStatsStartedAt })); } finally { r.end(); }
  const back = restored(saved);
  assert.deepEqual([back.shares.acceptedCount, back.shares.stale, back.shareStatsStartedAt], [49, 1, start], 'the counts and the day they began');
  assert.ok(back.shares.acceptedSdiffSum > 0);
  const again = rig({ workers: {}, ...back }, Date.now()), st = { workers: {}, ...back };
  try { await again.look([]); } finally { again.end(); }
  const r2 = rig(st, Date.now());
  try {
    await r2.look([row(r2, 'white1', 46, { rejected: 2, rejectReasons: { 'stale-share': 2 }, firstSeen: r2.sec() - 7200 }), row(r2, 'nano', 5, { firstSeen: r2.sec() - 7200 })]);
    assert.deepEqual([st.shares.acceptedCount, st.shares.stale], [51, 2]);
  } finally { r2.end(); }
});

test('the first start after the update', () => {
  const began = Date.now() - 5 * 86400000, now = Date.now();
  // what 3.9.53 kept of a V2 miner: the engine's own counts, without the work
  const old = { protocol: 'sv2', accepted: 3020, rejected: 1, rejectReasons: { 'stale-share': 1 }, bestSdiff: 9, bestSinceReset: 9, lastShareAt: now - 5000, firstSeen: now - 7200000, stale: 0 };
  let st = restored({ shareCounters: { [key('white1')]: old }, shareStatsStartedAt: began });
  assert.equal(st.shares.acceptedCount, 0);
  assert.ok(st.shareStatsStartedAt >= now, 'V2 miners only: the count begins now, and says so');
  assert.deepEqual(st.shareCounters[key('white1')].eng, { a: 3020, r: 1, why: { 'stale-share': 1 } }, 'what the engine had said is known: those shares aren\'t counted');
  assert.deepEqual([st.shareCounters[key('white1')].accepted, st.shareCounters[key('white1')].rejectReasons], [0, {}]);
  // with V1 miners too: their counts stay, and the day
  const v1 = { protocol: 'sv1', accepted: 700, rejected: 2, stale: 1, sdiffSum: 700 * 500, rejectReasons: { Stale: 1, 'Above target': 2 }, lastShareAt: now - 5000, firstSeen: began };
  st = restored({ shareCounters: { [key('white1')]: old, [key('S19XP')]: v1 }, shareStatsStartedAt: began });
  assert.deepEqual([st.shares.acceptedCount, st.shares.rejectedCount, st.shares.stale, st.shares.acceptedSdiffSum, st.shareStatsStartedAt], [700, 2, 1, 350000, began]);
  assert.deepEqual(st.shares.rejectReasons, { Stale: 1, 'Above target': 2 });
  // LoneStrike: its engine logs both kinds itself, and nothing of theirs is touched
  const btc = { protocol: 'sv2', accepted: 900, rejected: 0, stale: 0, sdiffSum: 900 * 500, rejectReasons: {}, lastShareAt: now - 5000, firstSeen: began };
  st = restored({ shareCounters: { 'bc1qtest.nano': btc }, shareStatsStartedAt: began }, { LS_COIN: null });
  assert.deepEqual([st.shares.acceptedCount, st.shareCounters['bc1qtest.nano'].accepted, st.shareCounters['bc1qtest.nano'].eng, st.shareStatsStartedAt], [900, 900, undefined, began]);
});

test('after a restart a V2 miner has its last 24 hours, whatever the V1 pool says of it', async () => {
  const T0 = Date.now(), hours = Array.from({ length: 40 }, (_, i) => ({ ts: T0 - (41 - i) * 900000, status: 'online' })), state = pool(T0 - 3600000);
  state.sv2StatusHistory = { [key('white1')]: hours };
  // what the first look at the V1 pool's file makes of a miner that was there three days ago
  state.workers[key('white1')] = { name: key('white1'), status: 'offline', lastSeen: T0 - 3 * 86400000, statusHistory: [{ ts: T0, status: 'offline' }], hashrate: 0 };
  const r = rig(state, T0);
  try {
    await r.look([row(r, 'white1', 4)]);
    const w = state.workers[key('white1')];
    assert.deepEqual([w.protocol, w.status, w.statusHistory.length], ['sv2', 'online', 41]);
    assert.ok(w.statusHistory.every((x) => x.status === 'online'), 'and no mark for having been off');
    assert.equal(state.workers[key('white1') + ' (SV2)'], undefined);
  } finally { r.end(); }
});

// ── A miner that goes from one pool to the other ───────────────────────────────
test('a miner that goes over from V2 to V1 is on at once, and an old V1 entry leaves a V2 miner alone', async () => {
  const realSetInterval = global.setInterval;
  global.setInterval = (fn, ms) => { const t = realSetInterval(fn, Math.min(ms, 40)); t.unref(); return t; };      // the poller's 2 seconds
  const quiet = console.log; console.log = () => {};
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-cash-move-')); fs.mkdirSync(path.join(dir, 'pool'), { recursive: true }); fs.mkdirSync(path.join(dir, 'users'));
    fs.writeFileSync(path.join(dir, 'pool', 'pool.status'), ['{"runtime":86400,"lastupdate":1765990000,"Users":1,"Workers":1,"Idle":0,"Disconnected":0}',
      '{"hashrate1m":"1T","hashrate5m":"1T","hashrate15m":"1T","hashrate1hr":"1T","hashrate6hr":"1T","hashrate1d":"1T","hashrate7d":"1T"}', '{"SPS1m":0.1,"SPS5m":0.1,"SPS15m":0.1,"SPS1h":0.1}', '{"diff":"0.30","accepted":10,"rejected":0,"bestshare":10}'].join('\n') + '\n');
    const sec = () => Math.floor(Date.now() / 1000);
    const v1 = (list) => { const f = path.join(dir, 'users', ADDR); fs.writeFileSync(f + '.new', JSON.stringify({ worker: list.map(([n, last, rate]) => ({ workername: key(n), hashrate1m: rate, hashrate5m: rate, hashrate1hr: rate, hashrate1d: rate, hashrate7d: rate, lastshare: last, shares: 50, bestshare: 7 })) })); fs.renameSync(f + '.new', f); };
    let list = [];
    const bridge = createEngineBridge({ url: 'http://engine.test', fetchImpl: async () => ({ ok: true, json: async () => ({ workerList: list }) }) });
    const { startStatusPoller } = require(path.join(SRC, 'status-poller.js'));
    const state = { hashrate: { current: 0, history: [], week: [], averages: {} }, workers: {}, pool: {}, shares: { accepted: 0, rejected: 0, spsHistory: [] }, bestshare: 0, bestHistory: [] };
    const wait = async (ok, what) => { for (let i = 0; i < 100; i++) { if (ok()) return; await new Promise((r) => setTimeout(r, 40)); } assert.fail(what + ': ' + JSON.stringify(state.workers)); };
    const some = (ms) => new Promise((r) => setTimeout(r, ms));
    // on V2; the V1 pool still has it from three days ago
    v1([['white1', sec() - 3 * 86400, '0'], ['S19XP', sec(), '134T']]);
    list = [{ name: 'white1', proto: 'SV2', accepted: 10, rejected: 0, hs: { '1m': 1.2e12, '5m': 1.2e12, '1h': 1.1e12, '1d': 1e12 }, last: sec() - 40, firstSeen: sec() - 4000, best: 5 }];
    await bridge.poll();
    startStatusPoller(state, () => {}, dir, (st) => bridge.apply(st, { address: ADDR }));
    await wait(() => state.workers[key('white1')] && state.workers[key('white1')].protocol === 'sv2', 'the V2 miner in the crew');
    const it = state.workers[key('white1')]; it.statusHistory.unshift({ ts: Date.now() - 3600000, status: 'online' });
    await some(300);
    assert.equal(state.workers[key('white1')], it, 'the same row all the while: its last 24 hours stay');
    assert.equal(it.statusHistory.length, 2);
    assert.deepEqual([it.status, it.hashrate, state.workers[key('white1') + ' (SV2)']], ['online', 1.2e12, undefined]);
    // now it is on V1: the engine lists the V2 connection for another hour, quiet
    list = [{ ...list[0], hs: { '1m': 0, '5m': 0, '1h': 1e12, '1d': 1e12 }, last: sec() - 300, idle: true }]; await bridge.poll();
    v1([['white1', sec(), '1.1T'], ['S19XP', sec(), '134T']]);
    await wait(() => state.workers[key('white1')].protocol !== 'sv2', 'the row is the V1 pool\'s');
    await some(300);
    const w = state.workers[key('white1')], names = () => Object.keys(state.workers).map((k) => k.slice(ADDR.length + 1)).sort();
    assert.deepEqual([w.status, w.hashrate, w.protocol], ['online', 1.1e12, undefined], 'on, with what the V1 pool says');
    assert.equal(w, it, 'and its last 24 hours are still its own');
    assert.deepEqual(names(), ['S19XP', 'white1'], 'one miner, one row');
    assert.deepEqual(bridge.sv2Crew(), { workers: 0, idle: 0, users: 0, best: 0 }, 'and it is not counted as a quiet one of the V2 pool');
    // and back to V2, by a new connection: the V1 pool goes on listing it
    v1([['white1', sec() - 60, '1.1T'], ['S19XP', sec(), '134T']]); await some(120);
    list = [{ ...list[0], accepted: 2, hs: { '1m': 1.3e12, '5m': 1.3e12, '1h': 1e12, '1d': 1e12 }, firstSeen: sec() - 20, last: sec() - 2, idle: false }]; await bridge.poll();
    await wait(() => state.workers[key('white1')].protocol === 'sv2', 'it is the V2 pool\'s again'); await some(200);
    assert.equal(state.workers[key('white1')], it);
    assert.deepEqual([it.status, it.hashrate, names()], ['online', 1.3e12, ['S19XP', 'white1']], 'the same row, with its nickname and its picture');
    // two miners of one name, at once: two rows, and the one that stops is shown as off
    list = [{ ...list[0], accepted: 9, last: sec() - 1, firstSeen: sec() - 20 }]; await bridge.poll(); v1([['white1', sec() + 1, '5T'], ['S19XP', sec(), '134T']]);
    await wait(() => state.workers[key('white1')].protocol !== 'sv2', 'the V1 one has the name'); list = [{ ...list[0], accepted: 11, last: sec() + 2 }]; await bridge.poll();
    await wait(() => state.workers[key('white1') + ' (SV2)'], 'and the V2 one a row of its own');
    list = [{ ...list[0], idle: true }]; await bridge.poll(); await some(200);
    assert.deepEqual([state.workers[key('white1')].status, state.workers[key('white1') + ' (SV2)'].status], ['online', 'offline']);
  } finally { console.log = quiet; global.setInterval = realSetInterval; }
});
