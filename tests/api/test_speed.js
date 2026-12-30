// How fast each miner is now (api/src/speed.js, 3.9.55). Gavin, 37.44 TH/s on Firepower beside the 43.80 TH/s of his
// S19's own page: "why the hash rate not more accurate???" Miners are played here share by share, as chance has it,
// with the engine's own arithmetic beside them, for hours.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createSpeed, ownOf, arrived, speedOf, plain } = require('../../danhaus93-solostrike/api/src/speed.js');

const T32 = 2 ** 32, TH = 1e12, MIN = 60e3;
const dice = (seed) => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// miners: { name: { hr: (ms) => its true speed, says: (ms) => what it says of itself, or null, part: how much of its work reaches this pool, per: seconds a share } }
function play(miners, { minutes, seed = 1, each = 10e3, at = () => {}, before = () => {} }) {
  const r = dice(seed), state = { hashrate: { measured: 0, current: 0 }, workers: {}, shareCounters: {} }, records = {}, ema = {}, next = {}, t0 = Date.UTC(2026, 11, 28), speed = createSpeed({ recordOf: (n) => records[n] || null });
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  for (const n of Object.keys(miners)) { ema[n] = 0; next[n] = -Math.log(1 - r()); }
  for (let ms = 0; ms <= minutes * MIN; ms += 1000) {
    const now = t0 + ms; before(ms, state, records);
    for (const [n, m] of Object.entries(miners)) {
      const hr = m.hr(ms) * (m.part ?? 1), per = m.per || 3.3, d = m.diff || (m.diff = (Math.max(hr, m.hr(0) || hr) * per) / T32); let got = 0;
      const c = state.shareCounters[n] || (state.shareCounters[n] = { accepted: 0, sdiffSum: 0 });
      next[n] -= hr / (d * T32); while (next[n] <= 0) { got++; next[n] += -Math.log(1 - r()); }
      if (got) { c.accepted += got; c.lastOkAt = now; if (!m.cash) c.sdiffSum += got * d; }
      // Cash's SV2 pool: the last whole minute's work, and nothing before there is one
      if (m.cash) { c.eng = {}; m.part_ = (m.part_ || 0) + got * d; c.sdiffSum += (m.whole || 0) / 60; if (ms % MIN === 0) { m.whole = m.part_; m.part_ = 0; ema[n] = (m.whole * T32) / 60; state.workers[n] = Object.assign(state.workers[n] || { name: n, status: 'online' }, { hashrate1m: ema[n] }); } }
      if (m.cash) { if (ms % MIN === 20e3 && m.says) { const said = m.says(ms) * (1 + 0.012 * gauss()), old_ = records[n] ? records[n].hrSamples : []; records[n] = { lastCheckedAt: now, live: { hashrateReported: said }, hrSamples: [...old_, { ts: now, hr: said }].slice(-60) }; } continue; }
      // ckpool, decay_time(): a second's shares into its last minute
      const p = 1 - Math.exp(-1 / 60); ema[n] = (ema[n] + got * d * T32 * p) / (1 + p);
      if (ms % MIN === 0 && ms) { state.workers[n] = Object.assign(state.workers[n] || { name: n, status: 'online' }, { hashrate1m: ema[n] }); }
      if (ms % MIN === 20e3) { const own = m.says ? m.says(ms) : null; if (own != null) { const said = own * (1 + 0.012 * gauss()), old = records[n] ? records[n].hrSamples : []; records[n] = { lastCheckedAt: now, live: { hashrateReported: said, ...(m.live || {}) }, hrSamples: [...old, { ts: now, hr: said }].slice(-60) }; } }
    }
    if (ms % MIN === 0) state.hashrate.measured = Object.values(ema).reduce((a, b) => a + b, 0);
    if (ms % each === 0) { speed.look(state, now); at(ms, state, records); }
  }
  return state;
}
const off = (list) => Math.sqrt(list.reduce((n, x) => n + x * x, 0) / list.length), S19 = 43.8 * TH;

test("Gavin's S19: the dashboard says what the miner says, and not a sixth beside it", () => {
  const old = [], now_ = []; let first = null;
  play({ s19: { hr: () => S19, says: () => S19 } }, { minutes: 180, at: (ms, st) => { if (st.hashrate.current > 0 && first == null) first = [ms, st.hashrate.current]; if (ms < 5 * MIN) return; old.push(st.hashrate.measured / S19 - 1); now_.push(st.hashrate.current / S19 - 1); } });
  assert.ok(off(old) > 0.1 && off(old) < 0.22, `the engine's last minute is off by ${(100 * off(old)).toFixed(1)}%`);
  assert.ok(off(now_) < 0.012, `ours by ${(100 * off(now_)).toFixed(2)}%`); assert.ok(Math.max(...now_.map(Math.abs)) < 0.05, `at worst ${Math.max(...now_.map(Math.abs))}`);
  assert.ok(first[0] <= 2 * MIN && Math.abs(first[1] / S19 - 1) < 0.05, `from the start on, not after five minutes: ${first[1] / TH} TH/s`);
});

test('beside a small one that says nothing, and with more of them, each has its own', () => {
  const st = play({ s19: { hr: () => S19, says: () => S19 }, nerd: { hr: () => 1.2 * TH }, q: { hr: () => 6 * TH, says: () => 6 * TH, per: 5 } }, { minutes: 90, seed: 7 });
  assert.ok(Math.abs(st.workers.s19.hashrate / S19 - 1) < 0.03); assert.ok(Math.abs(st.workers.q.hashrate / (6 * TH) - 1) < 0.03); assert.ok(Math.abs(st.workers.nerd.hashrate / (1.2 * TH) - 1) < 0.1);
  assert.equal(st.hashrate.current, st.workers.s19.hashrate + st.workers.nerd.hashrate + st.workers.q.hashrate); assert.ok(st.workers.s19.hashrate1m > 0, 'what the engine said is still there');
});

test('a rental, which nobody can ask: what arrived since it runs as fast as now', () => {
  const PH = 1e15, old = [], now_ = []; play({ rent: { hr: () => 70.5 * PH, per: 1.1 } }, { minutes: 240, seed: 3, at: (ms, st) => { if (ms < 30 * MIN) return; old.push(st.hashrate.measured / (70.5 * PH) - 1); now_.push(st.hashrate.current / (70.5 * PH) - 1); } });
  assert.ok(off(now_) < off(old) / 3 && off(now_) < 0.03, `${off(old)} before, ${off(now_)} now`);
});

test("LoneStrike Cash's own SV2 pool, which tells whole minutes: his NerdQAxe, 3.12 TH/s on the screen", () => {
  for (const says of [true, false]) {
    const old = [], now_ = [], early = []; play({ white1: { hr: () => 4.8 * TH, cash: true, ...(says ? { says: () => 4.8 * TH } : {}) } }, { minutes: 240, seed: 29, at: (ms, st) => { const e = st.hashrate.current / (4.8 * TH) - 1; if (ms > 2.5 * MIN && ms < 8 * MIN) early.push(e); if (ms < 10 * MIN) return; old.push(st.hashrate.measured / (4.8 * TH) - 1); now_.push(e); } });
    assert.ok(off(old) > 0.18, `the last whole minute: ${off(old)}`); assert.ok(off(now_) < (says ? 0.02 : 0.09), `${says}: ${off(now_)}`); assert.ok(off(early) < 0.3, `at the start: ${off(early)}`);
  }
});

test("one that hangs isn't believed: its page says 1.2 TH/s, and nothing arrives", () => {
  const seen = []; play({ axe: { hr: (ms) => (ms < 60 * MIN ? 1.2 * TH : 0), says: () => 1.2 * TH } }, { minutes: 70, seed: 11, at: (ms, st) => seen.push([ms / MIN, st.hashrate.current / TH, st.hashrate.measured / TH]) });
  const at = (m) => seen.find((x) => x[0] >= m); assert.ok(at(59)[1] > 1.1); assert.ok(at(62.5)[1] <= at(62.5)[2] + 1e-9, 'after two minutes it is what the engine says'); assert.ok(at(66)[1] < 0.1, `and then nothing: ${at(66)[1]}`);
});

test('another unit, two miners under one name, half of it for another pool, a second pool', () => {
  const kilo = play({ a: { hr: () => S19, says: () => S19 * 1000 } }, { minutes: 20, seed: 5 }); assert.ok(kilo.hashrate.current < S19 * 1.4, 'GH/s for TH/s');
  const two = play({ a: { hr: () => 2 * S19, says: () => S19 } }, { minutes: 30, seed: 6 }); assert.ok(Math.abs(two.hashrate.current / (2 * S19) - 1) < 0.12, 'both are counted');
  const half = play({ a: { hr: () => S19, part: 0.5, says: () => S19 } }, { minutes: 60, seed: 8 }); assert.ok(Math.abs(half.hashrate.current / (S19 / 2) - 1) < 0.12, 'what comes here');
  const now = Date.now(), r = { lastCheckedAt: now, live: { hashrateReported: 5 } }; assert.equal(ownOf(r, now), 5); assert.equal(ownOf({ ...r, live: { ...r.live, onFallback: true } }, now), null); assert.equal(ownOf({ ...r, live: { ...r.live, stratumConnected: false } }, now), null);
  assert.equal(ownOf({ ...r, lastCheckedAt: now - 4 * MIN }, now), null, 'an old reading'); assert.equal(ownOf(null, now), null); assert.equal(ownOf({ ...r, live: { hashrateReported: 5, hr1m: 7 } }, now), 7);
  assert.equal(ownOf({ ...r, live: { hashrateReported: 110 }, hrSamples: [{ ts: now - 130e3, hr: 90 }, { ts: now - 70e3, hr: 100 }, { ts: now - 1e3, hr: 110 }] }, now), 100, 'the last three'); assert.equal(ownOf({ ...r, live: { hashrateReported: 50 }, hrSamples: [{ ts: now - 70e3, hr: 100 }, { ts: now, hr: 50 }] }, now), 50, 'it has just been slowed down');
});

test('one that brings a quarter less than it says shows what it brings, once chance is ruled out', () => {
  const st = play({ a: { hr: () => S19, part: 0.75, says: () => S19 } }, { minutes: 200, seed: 9 }); assert.ok(Math.abs(st.hashrate.current / (S19 * 0.75) - 1) < 0.06, `${st.hashrate.current / TH} of ${(S19 * 0.75) / TH}`);
});

test('a change of speed is seen within minutes, with and without its word', () => {
  for (const says of [true, false]) {
    const hr = (ms) => (ms < 100 * MIN ? 40 * TH : 20 * TH), seen = []; play({ a: { hr, ...(says ? { says: hr } : {}) } }, { minutes: 130, seed: 13, at: (ms, st) => seen.push([ms / MIN, st.hashrate.current / TH]) });
    const at = (m) => seen.find((x) => x[0] >= m)[1]; assert.ok(at(99) > 36); assert.ok(at(says ? 103 : 107) < 26, `${says}: ${at(says ? 103 : 107)}`); assert.ok(at(129) > 17 && at(129) < 23, `${says}: ${at(129)}`);
  }
});

test('off for a while, on again; counts that start again; a pool that stops', () => {
  const gone = (ms) => (ms > 60 * MIN && ms < 90 * MIN ? 0 : S19), st = play({ a: { hr: gone } }, { minutes: 100, seed: 17 }); assert.ok(Math.abs(st.hashrate.current / S19 - 1) < 0.25, `not mixed with the time it was off: ${st.hashrate.current / TH}`);
  const again = play({ a: { hr: () => S19, says: () => S19 } }, { minutes: 60, seed: 19, before: (ms, s) => { if (ms === 40 * MIN) for (const c of Object.values(s.shareCounters)) { c.accepted = 0; c.sdiffSum = 0; } }, at: (ms, s) => { assert.ok(s.hashrate.current >= 0 && Number.isFinite(s.hashrate.current)); if (ms > 5 * MIN) assert.ok(Math.abs(s.hashrate.current / S19 - 1) < 0.45, `${ms / MIN}: ${s.hashrate.current / TH}`); } }); assert.ok(Math.abs(again.hashrate.current / S19 - 1) < 0.05);
  // the engine's files are old: it says 0, and nothing a miner says makes that more
  const speed = createSpeed({ recordOf: () => ({ lastCheckedAt: Date.now(), live: { hashrateReported: S19 } }) }), dead = { hashrate: { measured: 0 }, workers: { a: { name: 'a', hashrate1m: 0, hashrate: S19 } }, shareCounters: { a: { accepted: 900, sdiffSum: 1e9 } } };
  assert.equal(speed.look(dead), 0); assert.equal(dead.workers.a.hashrate, 0);
});

test('a miner with a share every five minutes, one that is new, and a pool nobody asked', () => {
  const slow = []; play({ n: { hr: () => 5e6, per: 300 } }, { minutes: 600, seed: 23, at: (ms, st) => { if (ms > 300 * MIN) slow.push(st.hashrate.current / 5e6 - 1); } }); assert.ok(off(slow) < 0.9, `${off(slow)}`);
  assert.equal(speedOf(5, null, 9), 5, 'nothing has arrived yet'); assert.equal(speedOf(0, { hr: 5, n: 50, silent: 0, long: 9 }, 9), 0); assert.equal(arrived([]), null); assert.equal(arrived([{ t: 0, work: 0, n: 0 }]), null);
  const s = { hashrate: { measured: 7, current: 1 }, workers: { a: { hashrate1m: 7, hashrate: 0 }, b: { hashrate: 3 } } }; plain(s); assert.deepEqual([s.hashrate.current, s.workers.a.hashrate, s.workers.b.hashrate], [7, 7, 3]);
  // miners that aren't listed yet are in the pool's number, and stay in it
  const speed = createSpeed(), few = { hashrate: { measured: 100 }, workers: { a: { hashrate1m: 40 } }, shareCounters: {} }; assert.equal(speed.look(few), 100);
  const empty = { hashrate: {}, workers: {} }; assert.equal(speed.look(empty), 0);
  // one that left yesterday, with the last number the engine had for it
  const was = { hashrate: { measured: 40 }, workers: { a: { hashrate1m: 38, status: 'online', lastSeen: Date.now() }, gone: { hashrate1m: 90, status: 'offline', lastSeen: Date.now() - 3600e3 } }, shareCounters: { a: { accepted: 1, sdiffSum: 1, lastOkAt: Date.now() } } };
  assert.equal(createSpeed().look(was), 40);
});

// ── in the poller: what the engine said is kept apart, and what is shown is set once a look is complete
test('the poller: the shown number, the short averages, and a chart of what arrived', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), real = global.setInterval; global.setInterval = (fn, ms) => { const t = real(fn, ms); t.unref(); return t; };
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-speed-')), t = Date.now(); for (const d of ['pool', 'users']) fs.mkdirSync(path.join(dir, d));
    const rates = (h) => Object.fromEntries(['1m', '5m', '15m', '1hr', '6hr', '1d', '7d'].map((k) => [`hashrate${k}`, h]));
    fs.writeFileSync(path.join(dir, 'pool/pool.status'), [{ runtime: 7200, lastupdate: Math.floor(t / 1000), Users: 1, Workers: 1, Idle: 0, Disconnected: 0 }, rates('37.4T'), { diff: 1, accepted: 100, rejected: 0, bestshare: 5, SPS1m: .3, SPS5m: .3, SPS15m: .3, SPS1h: .3 }].map((x) => JSON.stringify(x)).join('\n'));
    fs.writeFileSync(path.join(dir, 'users/bc1qx'), JSON.stringify({ ...rates('37.4T'), lastshare: Math.floor(t / 1000), workers: 1, shares: 100, bestshare: 5, worker: [{ workername: 'bc1qx.s19', ...rates('37.4T'), lastshare: Math.floor(t / 1000), shares: 100, bestshare: 5 }] }));
    // the last hour: 30 TH/s arrived, and for the last quarter of it better is known
    const history = Array.from({ length: 60 }, (_, i) => ({ ts: t - (59 - i) * MIN - 5e3, hr: 30 * TH, ...(i >= 45 ? { now: S19 } : null) }));
    const { startStatusPoller } = require('../../danhaus93-solostrike/api/src/status-poller.js'), state = { hashrate: { current: 0, history, week: [], averages: {} }, workers: {}, pool: {}, shares: { spsHistory: [] }, shareCounters: { 'bc1qx.s19': { lastDiff: 65536 } }, bestshare: 0 }, seen = []; let looks = 0;
    startStatusPoller(state, (m) => seen.push(m.data.hashrate.current), dir, () => { seen.push('polled'); }, { speed: (st) => { looks++; for (const w of Object.values(st.workers)) w.hashrate = S19; st.hashrate.current = S19; } });
    for (let i = 0; i < 80 && !looks; i++) await new Promise((r) => setTimeout(r, 25));
    assert.deepEqual([state.hashrate.measured, state.hashrate.current, state.workers['bc1qx.s19'].hashrate1m, state.workers['bc1qx.s19'].hashrate], [37.4 * TH, S19, 37.4 * TH, S19]);
    assert.equal(state.workers['bc1qx.s19'].diff, 65536, 'its difficulty, by which a slow miner gets longer for its next share (3.9.62): from its last one');
    assert.deepEqual(seen.slice(0, 2), ['polled', S19], 'nobody sees the one before the other'); assert.equal(state.pool.hashrateWindows.hr1m, 37.4 * TH, 'the page of the engine\'s own numbers keeps them');
    const a = state.hashrate.averages, near = (x, y) => assert.ok(Math.abs(x / y - 1) < 0.02, `${x / TH}, not ${y / TH}`); near(a.hr5m, (4 * S19 + 37.4 * TH) / 5); assert.ok(a.hr15m > 42 * TH); assert.ok(a.hr1h < 31 * TH, 'an hour: what arrived');
    assert.equal(history[history.length - 1].hr, 37.4 * TH, 'and so is the chart'); assert.equal(history[history.length - 1].now, undefined, 'at the first look nothing better is known yet'); assert.ok(history.slice(0, -21).every((p) => !('now' in p)) || history.length <= 61);
  } finally { global.setInterval = real; }
});

test('the server asks the miners', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../danhaus93-solostrike/api/src/server.js'), 'utf8'); assert.match(src, /speed: createSpeed\(\{ recordOf: getRecordForWorker \}\)\.look/);
});
