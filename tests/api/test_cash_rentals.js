// LoneStrike Cash's rentals (api/src/cash/rentals.js, 3.9.31), for the "Crack
// the Vault" card: which workers are one, and what the card is told about it --
// through connections and engines that restart, a block found ten minutes in,
// and an update of the app -- on both protocols.
//
//   cd danhaus93-solostrike/api && npm ci && node --test ../../tests/api/test_cash_rentals.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const { createRentals, kindByName } = require(path.join(API, 'src', 'cash', 'rentals.js'));
const { createEngineBridge } = require(path.join(API, 'src', 'cash', 'engine-bridge.js'));
const { toSharedBlock } = require(path.join(API, 'src', 'cash', 'blocks.js'));

const ADDR = 'bitcoincash:qr6m7j9njldwwzlg9v7v53unlr4jkmx6eylep8ekg2';
const T0 = Date.UTC(2026, 11, 22, 12, 0, 0), MIN = 60e3, HOUR = 3600e3, PH = 1e15, T232 = 4294967296;

function setup(file) {
  const clock = { t: T0 };
  const r = createRentals({ file, now: () => clock.t });
  const workers = {};
  const see = (name, hr, more = {}) => { workers[name] = { name, status: 'online', hashrate: hr, hashrate5m: hr, ...more }; };
  const list = () => r.list({ workers, hashrate: { current: Object.values(workers).reduce((a, w) => a + (w.status === 'online' ? w.hashrate : 0), 0) } });
  // one accepted share, credited `diff`, `sdiff` hard, `at` ms into the test
  const share = (name, at, sdiff, { diff = 5e5, agent = 'x/1', ok = true } = {}) => {
    clock.t = T0 + at;
    r.share(name, { createdate: `${Math.floor((T0 + at) / 1000)},${((T0 + at) % 1000) * 1e6}`, workername: name, diff, sdiff, agent, result: ok });
  };
  return { r, clock, workers, see, list, share };
}

test('which worker names are rentals', () => {
  const yes = { braiins: 'braiins', 'big.braiins-2': 'braiins', BRAIINS: 'braiins', hashpower: 'braiins', nicehash: 'nicehash', mrr: 'mrr', rental: 'rental', rental2: 'rental' };
  for (const [n, kind] of Object.entries(yes)) {
    assert.equal(kindByName(`${ADDR}.${n}`), kind, n);
    assert.equal(kindByName(n), kind, n + ', without the address');
  }
  for (const n of ['bitaxe', 'white1', 'mybraiins', 'myrental', 's19xp', '']) assert.equal(kindByName(`${ADDR}.${n}`), null, n);
});

test('the tags are the ones the SV1 pool starts high (umbrel-bch-apps, rental-difficulty.patch)', () => {
  // the pool's list, as its patch has it: strcasestr() on "<address>.<name>"
  for (const tag of ['.braiins', '.hashpower', '.nicehash', '.rental', '.mrr']) assert.ok(kindByName(ADDR + tag), tag);
});

test('SV1: an unnamed 10 PH/s worker is one, home miners beside it are not', () => {
  const { see, list, share } = setup();
  see(`${ADDR}.bitaxe`, 1.2e12); see(`${ADDR}.farm`, 10 * PH);
  for (let i = 0; i < 40; i++) { share(`${ADDR}.bitaxe`, i * 3000, 2000, { diff: 900 }); share(`${ADDR}.farm`, i * 3000, 9e6, { diff: 7.5e6 }); }
  const l = list();
  assert.deepEqual(l.map((x) => [x.name, x.kind, x.proto]), [[`${ADDR}.farm`, 'fast', 'sv1']]);
  assert.equal(l[0].accepted, 40);
  assert.ok(l[0].share > 0.99);
});

test('SV1: NiceHash is one by its software, whatever the name and the hashrate', () => {
  const { see, list, share } = setup();
  see(`${ADDR}.x`, 3e14);
  share(`${ADDR}.x`, 0, 6e5, { agent: 'NiceHash/1.0.0' });
  assert.equal(list()[0].kind, 'nicehash');
});

test('a rate that wavers round 1 PH/s keeps its card; a home miner that never reached it has none', () => {
  const { see, list, share, clock } = setup();
  const n = `${ADDR}.farm`;
  see(n, 1.05 * PH); share(n, 0, 1e6); assert.equal(list().length, 1);
  for (let i = 1; i <= 60; i++) { see(n, (i % 2 ? 0.8 : 0.7) * PH); share(n, i * MIN, 1e6); assert.equal(list().length, 1, `minute ${i}`); }
  // under half of it for a quarter of an hour: not a rental any more
  for (let i = 61; i <= 85; i++) { see(n, 0.3 * PH); share(n, i * MIN, 1e6); list(); }
  assert.equal(list().length, 0);
  see(`${ADDR}.s21`, 0.27 * PH); share(`${ADDR}.s21`, 86 * MIN, 1e6);
  assert.equal(list().length, 0);
  void clock;
});

test('it shows from its first shares, before the pool lists it; what is no rental waits for the pool', () => {
  const { see, list, share, clock } = setup(), me = `${ADDR}.braiins`;
  share(me, 0, 9e6);
  assert.deepEqual(list().map((r) => [r.name, r.accepted, r.hashrate]), [[me, 1, 0]]);
  share(`${ADDR}.s19`, 500, 9e6); share(`${ADDR}.big`, 600, 9e6, { diff: 5e6 });
  assert.equal(list().length, 1);
  // back after a day: the pool has it as offline until its next look
  see(`${ADDR}.rental`, 0, { status: 'offline' }); share(`${ADDR}.rental`, 1000, 9e6);
  assert.equal(list().length, 2);
  // it stopped before the pool ever listed it: no card for ten minutes over nothing
  clock.t = T0 + 1000 + 91e3;
  assert.deepEqual(list(), []);
});

test('its speed is right from the first minute, while the pool\'s own rate for it is still climbing', () => {
  // 10 PH/s at 500,000: a share every 0.2 s, at random moments
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const { see, list, share, clock } = setup(), me = `${ADDR}.braiins`, mean = (5e5 * T232) / (10 * PH), at = {};
  let next = 0;
  for (let t = 0; t <= 1200; t++) {
    while (next <= t) { share(me, Math.round(next * 1000), 6e5); next += -Math.log(1 - rnd()) * mean; }
    // what the pool says of it: nothing for a minute, then its decaying 5-minute rate
    if (t >= 60) see(me, 10 * PH * (1 - Math.exp(-t / 300)));
    clock.t = T0 + t * 1000;
    at[t] = list()[0];
  }
  assert.equal(at[5].hashrate, 0);                                 // too soon to say
  for (const s of [30, 60, 120, 299, 300, 301, 600, 1200]) assert.ok(Math.abs(at[s].hashrate / (10 * PH) - 1) < 0.2, `${s} s: ${at[s].hashrate / PH} PH/s`);
  for (const s of [130, 600, 1200]) assert.ok(Math.abs(at[s].average / (10 * PH) - 1) < 0.1, `on average at ${s} s: ${at[s].average / PH}`);
  // it stops: the figure falls with it
  clock.t += 200e3;
  assert.ok(list()[0].hashrate < 4.5 * PH, String(list()[0].hashrate / PH));
});

test('its part of the pool, beside home miners, by its real speed', () => {
  const { see, list, share, clock } = setup(), me = `${ADDR}.braiins`;
  see(`${ADDR}.s19`, 100e12); see(me, 1 * PH);                      // the pool has it at a tenth so far
  for (let i = 0; i <= 60; i++) share(me, i * 1000, 6e6, { diff: (10 * PH) / T232 });
  clock.t = T0 + 60e3;
  const r = list()[0];
  assert.ok(Math.abs(r.share - 10 / 10.1) < 0.002, String(r.share));
});

test('what it delivered on average is the work it was credited, not a guess', () => {
  const { see, list, share } = setup();
  const n = `${ADDR}.braiins`; see(n, 10 * PH);
  share(n, 0, 6e5); assert.equal(list()[0].average, null, 'not stated in the first minutes');
  // 10 PH/s for an hour, in shares credited 7.5M
  const every = (7.5e6 * T232) / (10 * PH) * 1000;
  for (let t = every; t <= HOUR; t += every) share(n, t, 8e6, { diff: 7.5e6 });
  const x = list()[0];
  assert.ok(Math.abs(x.average / (10 * PH) - 1) < 0.01, String(x.average));
  share(n, HOUR + 1000, 1, { ok: false });
  assert.equal(list()[0].rejected, 1);
});

test('the best tries, the hardest first, and every new try numbered', () => {
  const { see, list, share } = setup();
  const n = `${ADDR}.braiins`; see(n, 10 * PH);
  [6e5, 41.2e9, 7e6, 18.9e9, 12e9, 3e9, 9e5].forEach((d, i) => share(n, i * 1000, d));
  const x = list()[0];
  assert.deepEqual(x.vault.top, [41.2e9, 18.9e9, 12e9]);
  assert.deepEqual(x.tries.map((t) => t[0]), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(x.tries[1][1], 41.2e9);
});

test('a block ten minutes in: a new vault, the run goes on', () => {
  const { r, see, list, share } = setup();
  const n = `${ADDR}.braiins`; see(n, 10 * PH);
  for (let i = 0; i <= 200; i++) share(n, i * 3000, i === 100 ? 2.1e9 : 7e5);
  const before = list()[0];
  assert.equal(before.blocks.length, 0);
  share(n, 10 * MIN + 1500, 584e9);                                   // the block's own share
  assert.equal(list()[0].vault.top[0], 584e9, 'until the block is on record, its share is the best try');
  // found 87 ms after that share came in; its header has the job's time, 25 s older
  const at = T0 + 10 * MIN + 1587, rec = { height: 942201, worker: 'braiins', time: Math.floor(at / 1000) - 25, foundAt: at / 1000, netdiff: 559e9 };
  share(n, 10 * MIN + 4000, 44e6);                                    // already for the next one
  r.blocks([{ ...rec, state: 'unconfirmed' }], 3.1312);
  const x = list()[0];
  assert.deepEqual(x.blocks, [{ height: 942201, ts: at, amount: 3.1312 }]);
  assert.equal(x.vault.since, at, 'the new vault starts at the block');
  assert.deepEqual(x.vault.top, [44e6], 'with only what came after it');
  assert.equal(x.vault.work, 0);
  assert.equal(x.since, before.since, 'the run is the same one');
  assert.equal(x.accepted, 203);
  r.blocks([{ ...rec, state: 'confirmed' }], 3.1312);
  assert.equal(list()[0].blocks.length, 1, 'the same block again is no second one');
  share(n, 4 * HOUR, 9e8);                                            // hours to go, and a second block
});

test('the share that solved a block is never a try at the next vault, whichever is read first', () => {
  for (const [name, order] of [['the share first', ['share', 'block']], ['the block first', ['block', 'share']]]) {
    const { r, see, list, share } = setup(), n = `${ADDR}.braiins`; see(n, 10 * PH);
    for (let i = 0; i <= 20; i++) share(n, i * 3000, 7e5);
    // an engine that only knows the second it was found in: the share is 0.4 s into it
    const sec = Math.floor((T0 + 70e3) / 1000);
    for (const what of order) {
      if (what === 'share') share(n, 70400, 584e9);
      else r.blocks([{ height: 7, worker: 'braiins', time: sec, foundAt: sec, netdiff: 559e9, state: 'unconfirmed' }], 3.1312);
    }
    share(n, 71000, 5e6);
    assert.deepEqual(list()[0].vault.top, [5e6], name);
    share(n, 200e3, 600e9);                                             // but a second block's is that vault's best
    assert.equal(list()[0].vault.top[0], 600e9, name);
  }
});

test('a block another miner found, or found elsewhere, opens no vault', () => {
  const { r, see, list, share } = setup();
  const n = `${ADDR}.braiins`; see(n, 10 * PH); share(n, 0, 7e5); share(n, MIN, 5e9);
  const time = Math.floor((T0 + MIN) / 1000);
  r.blocks([{ height: 1, worker: 'bitaxe', time }, { height: 2, worker: 'external', external: true, time },
    { height: 3, worker: 'SV2', source: 'sv2-bridge', finder: 'braiins', time },   // an SV2 worker of the same name
    { height: 4, worker: 'braiins', time: Math.floor(T0 / 1000) - 7200 }], 3.13);  // one from before it began
  assert.equal(list()[0].blocks.length, 0);
  assert.deepEqual(list()[0].vault.top, [5e9, 7e5]);
});

test('a block that is orphaned is taken back', () => {
  const { r, see, list, share } = setup();
  const n = `${ADDR}.braiins`; see(n, 10 * PH); share(n, 0, 7e5); share(n, MIN, 6e11);
  const b = { height: 942201, worker: 'braiins', time: Math.floor((T0 + MIN) / 1000), state: 'unconfirmed' };
  r.blocks([b], 3.13); assert.equal(list()[0].blocks.length, 1);
  r.blocks([{ ...b, state: 'orphaned' }], 3.13); assert.equal(list()[0].blocks.length, 0);
});

test('it goes when the rental does, and comes back as the same run within the hour', () => {
  const { see, list, share, clock, workers } = setup();
  const n = `${ADDR}.braiins`; see(n, 10 * PH); share(n, 0, 7e5); share(n, MIN, 5e9);
  clock.t = T0 + 5 * MIN; assert.equal(list().length, 1);
  workers[n].status = 'offline'; assert.equal(list().length, 0, 'offline');
  workers[n].status = 'online'; clock.t = T0 + 12 * MIN; assert.equal(list().length, 0, 'ten minutes of silence');
  share(n, 40 * MIN, 7e5);
  assert.deepEqual([list()[0].since, list()[0].accepted], [T0, 3], 'back after 39 minutes: the same run');
  share(n, 40 * MIN + HOUR + MIN, 7e5);
  assert.deepEqual([list()[0].since, list()[0].accepted, list()[0].vault.top], [T0 + 101 * MIN, 1, [7e5]], 'after more than an hour: a new one');
});

test('kept across an update of the app, and no share counted twice', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ls-rentals-')), 'rentals.json');
  const a = setup(file), n = `${ADDR}.braiins`;
  a.see(n, 10 * PH);
  for (let i = 0; i < 50; i++) a.share(n, i * 3000, i === 7 ? 41.2e9 : 7e5);
  a.r.blocks([{ height: 9, worker: 'braiins', time: Math.floor((T0 + 30000) / 1000) }], 3.13);
  a.r.save(true);
  const b = setup(file); b.clock.t = T0 + 4 * MIN; b.see(n, 10 * PH);
  assert.equal(b.r.load(), 1);
  // the share log is read again from where its position was last saved
  for (let i = 30; i < 50; i++) b.share(n, i * 3000, 7e5);
  for (let i = 80; i < 85; i++) b.share(n, i * 3000, 7e5);
  const x = b.list()[0];
  assert.deepEqual([x.accepted, x.blocks.length, x.since], [55, 1, T0]);
  // an old file is not today's rental
  const c = setup(file); c.clock.t = T0 + 5 * HOUR; assert.equal(c.r.load(), 0);
});

// ---- SV2: what Cash's engine says about a rental -------------------------------
// (umbrel-bch-apps: dashboard/server.js; tests/sv2-telemetry checks that side)
function engine(boot = 1000) {
  const y = { w: 0, a: 0, r: 0, b: 0, n: 0, tries: [], t0: 0, last: 0 };
  return {
    boot, y,
    work(at, w, a, diffs = []) {
      const t = T0 + at;
      if (!y.t0) y.t0 = t;
      y.w += w; y.a += a; y.last = Math.max(y.last, t);
      for (const d of diffs) { y.tries.push([++y.n, t, d]); if (y.tries.length > 512) y.tries.shift(); }
    },
  };
}

test('SV2: its work, shares and tries, look by look', () => {
  const { r, see, list, clock } = setup(), n = `${ADDR}.braiins`, e = engine();
  see(n, 10 * PH, { protocol: 'sv2' });
  e.work(0, 4e6, 40, [7e5, 41.2e9]); clock.t = T0 + 5000; r.fromEngine(n, e.y, e.boot);
  e.work(6000, 1e6, 10, [8e5]); clock.t = T0 + 10000; r.fromEngine(n, e.y, e.boot); r.fromEngine(n, e.y, e.boot);
  const x = list()[0];
  assert.deepEqual([x.proto, x.accepted, x.work, x.tries.length, x.vault.top], ['sv2', 50, 5e6, 3, [41.2e9, 8e5, 7e5]]);
  assert.equal(x.since, T0, 'from its first share, not from the first look');
});

test('SV2: the engine restarts, or this API does: nothing lost, nothing counted twice', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ls-rentals-')), 'rentals.json');
  const { r, see, list, clock } = setup(file), n = `${ADDR}.braiins`, e = engine(1000);
  see(n, 10 * PH);
  e.work(0, 4e6, 40, [7e5, 41.2e9]); clock.t = T0 + 5000; r.fromEngine(n, e.y, e.boot);
  // the engine starts over: its totals from 0, its log's tail read again
  const e2 = engine(2000);
  e2.work(0, 0, 0, [7e5, 41.2e9]); e2.work(20000, 2e6, 20, [9e5]);
  clock.t = T0 + 25000; r.fromEngine(n, e2.y, e2.boot);
  let x = list()[0];
  assert.deepEqual([x.accepted, x.work, x.tries.length], [60, 6e6, 3]);
  // this API restarts while the rental mines on
  r.save(true); e2.work(40000, 1e6, 10, [5e6]);
  const b = setup(file); b.clock.t = T0 + 45000; b.r.load(); b.see(n, 10 * PH); b.r.fromEngine(n, e2.y, e2.boot);
  x = b.list()[0];
  assert.deepEqual([x.accepted, x.work, x.tries.length, x.since], [70, 7e6, 4, T0]);
});

test('SV2: a big fleet that was there long before is counted from the first look', () => {
  const { r, see, list, clock } = setup(), n = `${ADDR}.farm`, e = engine();
  see(n, 2 * PH);
  e.work(0, 9e12, 1e6, [7e5]); e.work(5 * HOUR, 1e6, 10, [7e5]);
  clock.t = T0 + 5 * HOUR + 2000; r.fromEngine(n, e.y, e.boot);
  assert.equal(list()[0].accepted, 0);
  e.work(5 * HOUR + 5000, 2e6, 20, [6e6]); clock.t += 10000; r.fromEngine(n, e.y, e.boot);
  assert.deepEqual([list()[0].accepted, list()[0].work, list()[0].vault.top], [20, 2e6, [6e6]]);
});

test('SV2: back with the same name after more than an hour: a new run with only what is new', () => {
  const { r, see, list, clock } = setup(), n = `${ADDR}.braiins`, e = engine();
  see(n, 10 * PH); e.work(0, 4e6, 40, [41.2e9]); clock.t = T0 + 5000; r.fromEngine(n, e.y, e.boot);
  e.work(3 * HOUR, 1e6, 10, [8e5]); clock.t = T0 + 3 * HOUR + 4000; r.fromEngine(n, e.y, e.boot);
  const x = list()[0];
  assert.deepEqual([x.since, x.accepted, x.work, x.vault.top], [T0 + 3 * HOUR, 10, 1e6, [8e5]]);
});

test('SV2: the block its engine names it for opens the vault', () => {
  const { r, see, list, clock } = setup(), n = `${ADDR}.braiins (SV2)`, e = engine();
  see(n, 10 * PH); e.work(0, 4e6, 40, [7e5]); e.work(10 * MIN, 4e8, 400, [2.1e9]); clock.t = T0 + 10 * MIN + 5000; r.fromEngine(n, e.y, e.boot);
  const time = Math.floor((T0 + 10 * MIN + 3000) / 1000);
  r.blocks([{ height: 5, worker: 'SV2', source: 'sv2-bridge', foundAt: time, time: time - 400 }], 3.13);
  assert.equal(list()[0].blocks.length, 0, 'not while no one is named');
  r.blocks([{ height: 5, worker: 'SV2', source: 'sv2-bridge', finder: 'braiins', foundAt: time, time: time - 400 }], 3.13);
  assert.deepEqual([list()[0].blocks.length, list()[0].vault.top, list()[0].vault.since], [1, [], time * 1000]);
  assert.equal(toSharedBlock({ height: 5, worker: 'SV2', source: 'sv2-bridge', finder: 'braiins', time }).finder, 'braiins');
  assert.equal(toSharedBlock({ height: 5, worker: 'SV2', source: 'sv2-bridge', time }).finder, null);
});

test('the engine bridge hands each SV2 rental over, and home miners not', async () => {
  const got = [], e = engine(77);
  e.work(0, 4e6, 40, [7e5]);
  const row = (name, more) => ({ name, proto: 'SV2', hashrate: '10.00 PH/s', hs: { '1m': 10 * PH, '5m': 10 * PH }, accepted: 1, last: Math.floor(Date.now() / 1000), ...more });
  const b = createEngineBridge({ url: 'http://x', onRental: (k, y, boot) => got.push([k, y.w, boot]),
    fetchImpl: async () => ({ ok: true, json: async () => ({ boot: 77, workerList: [row('braiins', { rental: e.y }), row('white1')] }) }) });
  await b.poll(); b.apply({ workers: {}, shareCounters: {} }, { address: ADDR });
  assert.deepEqual(got, [[`${ADDR}.braiins`, 4e6, 77]]);
});

test('"Reset best" clears the best tries; "Reset share stats" starts the count over', () => {
  const { r, see, list, share } = setup(), n = `${ADDR}.braiins`;
  see(n, 10 * PH); share(n, 0, 41.2e9); share(n, 1000, 7e5);
  r.reset('best', `${ADDR}.other`); assert.equal(list()[0].vault.top.length, 2);
  r.reset('best'); assert.deepEqual([list()[0].vault.top, list()[0].accepted], [[], 2]);
  r.reset('stats'); share(n, 5000, 9e5);
  assert.deepEqual([list()[0].accepted, list()[0].vault.top, list()[0].since], [1, [9e5], T0 + 1000]);
});
