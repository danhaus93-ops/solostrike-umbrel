// Tests for the Year in Review (3.9.23): the year's summary the API builds
// from its daily snapshots and the blocks found (api/src/snapshots.js), and
// the full state payload that carries it (api/src/state-transform.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_year_review.js
//
// The daily snapshots are kept 400 days now (were 90), so a whole year is
// there in December; the payload sends the summary instead of the snapshots.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { yearSummary, reviewYear, applyDailySnapshot, captureDailySnapshot, refreshDailySnapshot, MAX_DAILY_SNAPSHOTS } = require(path.join(SRC, 'snapshots.js'));
const { transformState } = require(path.join(SRC, 'state-transform.js'));

const DAY = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
// a day's snapshot, as captureDailySnapshot writes it
const snap = (date, hr, extra = {}) => ({ date, capturedAt: Date.parse(date + 'T00:05:00Z'), avgHashrate: hr, peakHashrate: hr * 1.08,
  currentHashrate: hr, workAccepted: 0, workRejected: 0, bestShare: 0, blocksFound: 0, workersTotal: 3, workersOnline: 3, ...extra });

test('daily snapshots are kept for more than a year', () => {
  assert.ok(MAX_DAILY_SNAPSHOTS >= 366, `${MAX_DAILY_SNAPSHOTS} days`);
  const s = { daily: [] };
  const t0 = Date.parse('2026-01-01T00:00:00Z');
  for (let i = 0; i < 420; i++) applyDailySnapshot(s, snap(iso(t0 + i * DAY), 1e14));
  assert.equal(s.daily.length, MAX_DAILY_SNAPSHOTS, 'trimmed to the limit');
  assert.equal(s.daily[s.daily.length - 1].date, iso(t0 + 419 * DAY), 'the newest kept');
});

test('the year\'s summary: hashes, days, average and peak, best share, streak, blocks, crew', () => {
  const daily = [snap('2025-12-31', 9e14)];  // last year: left out
  for (let d = 1; d <= 20; d++) {
    if (d === 8) continue;  // a day off: the streak starts again
    daily.push(snap(`2026-03-${String(d).padStart(2, '0')}`, d <= 10 ? 1e14 : 2e14, { bestShare: d * 1e9, workersTotal: d < 15 ? 2 : 4 }));
  }
  daily.push(snap('2026-03-21', 0));  // switched off: not a day mining
  const blocks = [
    { height: 1, ts: Date.parse('2026-03-05T10:00:00Z') },
    { height: 2, timestamp: Date.parse('2026-06-01T10:00:00Z') },
    { height: 3, ts: Date.parse('2025-11-01T10:00:00Z') },             // last year
    { height: 4, ts: Date.parse('2026-04-01T10:00:00Z'), external: true },  // not ours
  ];
  const r = yearSummary({ daily }, blocks, 2026, 0, Date.parse('2026-12-28T12:00:00Z'));
  assert.equal(r.year, 2026);
  assert.equal(r.from, '2026-03-01');
  assert.equal(r.to, '2026-03-21');
  assert.equal(r.daysMined, 19);
  const sum = 9 * 1e14 + 10 * 2e14;
  assert.equal(r.avgHashrate, sum / 19);
  assert.equal(r.peakHashrate, 2e14 * 1.08);
  assert.equal(r.hashes, sum * 86400, 'each day\'s average hashrate for a day');
  assert.equal(r.bestShare, 20e9);
  assert.equal(r.streak, 12, 'March 9th to 20th');
  assert.equal(r.blocks, 2, 'this year\'s own blocks');
  assert.equal(r.miners, 4);
});

test('this year\'s best counts the best share right now; last year\'s doesn\'t', () => {
  const daily = [snap('2026-12-01', 1e14, { bestShare: 5e9 })];
  assert.equal(yearSummary({ daily }, [], 2026, 9e9, Date.parse('2026-12-20T00:00:00Z')).bestShare, 9e9);
  assert.equal(yearSummary({ daily }, [], 2026, 9e9, Date.parse('2027-01-05T00:00:00Z')).bestShare, 5e9);
});

test('no mining and no blocks that year: no summary', () => {
  assert.equal(yearSummary({ daily: [snap('2025-06-01', 1e14)] }, [], 2026), null);
  assert.equal(yearSummary({ daily: [snap('2026-06-01', 0)] }, [], 2026), null);
  assert.equal(yearSummary(null, null, 2026), null);
  assert.equal(yearSummary({}, undefined, 2026), null);
  // a block alone is a year worth showing
  const r = yearSummary({ daily: [] }, [{ ts: Date.parse('2026-02-02T00:00:00Z') }], 2026);
  assert.equal(r.blocks, 1);
  assert.equal(r.daysMined, 0);
  assert.equal(r.streak, 0);
});

test('which year: this one from December 15th, last year\'s until January 16th (UTC)', () => {
  const at = (s) => reviewYear(Date.parse(s));
  assert.equal(at('2026-12-14T23:59:59Z'), null);
  assert.equal(at('2026-12-15T00:00:00Z'), 2026);
  assert.equal(at('2026-12-31T23:59:59Z'), 2026);
  assert.equal(at('2027-01-01T00:00:00Z'), 2026);
  assert.equal(at('2027-01-16T23:59:59Z'), 2026, 'the end of January 15th anywhere');
  assert.equal(at('2027-01-17T00:00:00Z'), null);
  assert.equal(at('2027-07-04T12:00:00Z'), null);
});

test('the full payload carries the summary, not the daily snapshots; the compact one neither', () => {
  const daily = [];
  for (let d = 1; d <= 30; d++) daily.push(snap(`2026-11-${String(d).padStart(2, '0')}`, 1.4e14));
  const state = {
    workers: {}, shares: { accepted: 1 }, bestshare: 3e9, blocks: [], network: { height: 1, difficulty: 1.45e14 },
    hashrate: { current: 1.4e14, history: [], week: [] }, networkStats: {},
    snapshots: { daily, closestCalls: [{ diff: 3e9 }], lastRollupDate: '2026-11-30' },
  };
  const was = Date.now;
  try {
    Date.now = () => Date.parse('2026-12-20T12:00:00Z');
    const full = transformState(state);
    assert.equal(full.snapshots.daily, undefined, 'the 400 days stay on the server');
    assert.deepEqual(full.snapshots.closestCalls, [{ diff: 3e9 }], 'the rest of the snapshots still go');
    assert.equal(full.yearReview.year, 2026);
    assert.equal(full.yearReview.daysMined, 30);
    assert.equal(full.yearReview.bestShare, 3e9);
    assert.ok(Array.isArray(state.snapshots.daily) && state.snapshots.daily.length === 30, 'the server\'s own copy untouched');
    const compact = transformState(state, { compact: true });
    assert.equal('yearReview' in compact, false, 'compact updates leave it as it was');
    Date.now = () => Date.parse('2026-07-04T12:00:00Z');
    assert.equal(transformState(state).yearReview, null, 'outside the season: none');
  } finally {
    Date.now = was;
  }
});

// ── 3.9.50: 2026 as a whole ─────────────────────────────────────────────────
// "So the year in review card dont really fit. It can only show the last 7 days
// and not all of 2026?" Up to 3.9.23 every restart emptied the daily snapshots;
// what the engine has added up since its first miner tells the year instead.
const H = 2 ** 32;
const since = Date.parse('2026-04-21T15:00:00Z');
const engine = { work: 4e11, best: 97.6e9, since };
const kept = (from, to, hr, extra = () => ({})) => {
  const out = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += DAY) out.push(snap(iso(t), hr, extra(iso(t))));
  return out;
};
const near = (a, b, what) => assert.ok(Math.abs(a / b - 1) < 1e-9, `${what}: ${a} for ${b}`);

test('2026, whose days begin in late December, is told by the engine\'s own totals', () => {
  const daily = kept('2026-12-19', '2026-12-26', 6.4e14, (d) => (d === '2026-12-23' ? { peakHashrate: 9.81e16, workersTotal: 5 } : {}));
  const now = Date.parse('2026-12-26T14:00:00Z');
  const r = yearSummary({ daily }, [{ ts: Date.parse('2026-08-01T00:00:00Z') }], 2026, 1e9, now, engine);
  assert.equal(r.whole, true);
  assert.deepEqual([r.from, r.to, r.days], ['2026-04-21', '2026-12-26', 250]);
  near(r.hashes, 4e11 * H, 'every hash since the first miner');
  near(r.avgHashrate, 4e11 * H / ((now - since) / 1000), 'over that time');
  assert.equal(r.bestShare, 97.6e9, 'the best ever, though the pool\'s own began again after a block');
  assert.deepEqual([r.peakHashrate, r.peakFrom], [9.81e16, '2026-12-19'], 'the peak, and since when it is known');
  assert.equal(r.blocks, 1);
  assert.equal(r.miners, 5);
});

test('in January it is what it was on the last day of the year', () => {
  const now = Date.parse('2027-01-10T12:00:00Z');
  const noted = [...kept('2026-12-19', '2026-12-31', 1e14, (d) => ({ workSinceStart: d === '2026-12-31' ? 4.2e11 : 4e11, bestEver: 97.6e9 })), ...kept('2027-01-01', '2027-01-10', 1e14, () => ({ workSinceStart: 9e11, bestEver: 5e12 }))];
  const r = yearSummary({ daily: noted }, [], 2026, 5e12, now, { work: 9e11, best: 5e12, since });
  near(r.hashes, 4.2e11 * H, 'not what January added');
  assert.equal(r.bestShare, 97.6e9);
  assert.deepEqual([r.to, r.days], ['2026-12-31', 255]);
  near(r.avgHashrate, 4.2e11 * H / ((Date.UTC(2027, 0, 1) - since) / 1000), 'over the year\'s part of it');
  // days that didn't note it (3.9.50 came in January): without what January made
  const before = [...kept('2026-12-20', '2026-12-31', 1e14, () => ({ bestShare: 3e9 })), ...kept('2027-01-01', '2027-01-10', 1e14)];
  const q = yearSummary({ daily: before }, [], 2026, 5e12, now, { work: 9e11, best: 5e12, since });
  near(q.hashes, 9e11 * H - 1e14 * 86400 * 9.5, 'nine days and a half of January taken off');
  assert.equal(q.bestShare, 3e9);
});

test('a year whose days are all there is told by them, and so is one the engine began before', () => {
  const now = Date.parse('2027-12-28T12:00:00Z');
  const daily = kept('2027-01-01', '2027-12-28', 1e14);
  const was = yearSummary({ daily }, [], 2027, 2e9, now);
  assert.deepEqual(yearSummary({ daily }, [], 2027, 2e9, now, { work: 5e12, best: 9e12, since }), was, 'the engine\'s totals go back to 2026');
  assert.equal(was.whole, undefined);
  assert.equal(was.daysMined, 362);
  // installed on a day the snapshots have too
  const late = kept('2027-11-03', '2027-12-28', 1e14);
  assert.equal(yearSummary({ daily: late }, [], 2027, 2e9, now, { work: 5e10, best: 9e9, since: Date.parse('2027-11-03T09:00:00Z') }).whole, undefined);
});

test('totals that can\'t be right are left alone; miners off since before the days began still have their year', () => {
  const daily = kept('2026-12-19', '2026-12-26', 1e14), now = Date.parse('2026-12-26T14:00:00Z');
  for (const e of [null, undefined, {}, { work: 0, best: 0, since }, { work: 1e9, best: 1, since: 0 }]) assert.equal(yearSummary({ daily }, [], 2026, 0, now, e).whole, undefined, JSON.stringify(e));
  const off = kept('2026-12-19', '2026-12-26', 0);
  assert.equal(yearSummary({ daily: off }, [], 2026, 0, now), null);
  assert.equal(yearSummary({ daily: off }, [], 2026, 0, now, engine).whole, true);
});

test('each day notes the engine\'s totals, and a file being written never takes them back', () => {
  const state = { workers: {}, shares: {}, blocks: [], hashrate: { history: [] }, pool: { sinceStart: { work: 7e10, best: 3e9, since } } };
  const s = { daily: [] }, now = Date.parse('2026-12-31T23:59:00Z');
  refreshDailySnapshot(s, captureDailySnapshot(state, { now }));
  state.pool.sinceStart = { work: 0, best: 0, since: 0 };                 // just started, nothing read yet
  refreshDailySnapshot(s, captureDailySnapshot(state, { now }));
  assert.deepEqual([s.daily[0].workSinceStart, s.daily[0].bestEver], [7e10, 3e9]);
  delete state.pool;
  assert.equal(captureDailySnapshot(state, { now }).workSinceStart, 0);
});

test('the status poller adds up what the engine keeps for each address', async () => {
  const fs = require('node:fs'), os = require('node:os');
  const { startStatusPoller } = require(path.join(SRC, 'status-poller.js'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-year-'));
  fs.mkdirSync(path.join(dir, 'pool')); fs.mkdirSync(path.join(dir, 'users'));
  const put = (n, o) => fs.writeFileSync(path.join(dir, 'users', n), typeof o === 'string' ? o : JSON.stringify(o));
  const at = Math.floor(since / 1000);
  put('bc1qone', { hashrate1m: '1T', lastshare: at, workers: 1, shares: 3e11, bestshare: 1e9, bestever: 97600000000, authorised: at + 86400, worker: [{ workername: 'bc1qone.a', shares: 3e11, bestever: 97600000000, lastshare: at }] });
  put('bc1qtwo', { hashrate1m: '0', lastshare: at, workers: 0, shares: 1e11, bestshare: 0, bestever: 5e9, authorised: at, worker: [] });
  put('bc1qold', { shares: 5, bestever: 1, authorised: -94, worker: [] });      // a time that is none
  const state = { workers: {}, shares: {}, hashrate: { history: [] }, pool: {}, blocks: [] };
  const real = global.setInterval; let poll;
  global.setInterval = (f, ms) => { poll = f; return real(() => {}, 1e8).unref(); };
  try { startStatusPoller(state, () => {}, dir); } finally { global.setInterval = real; }
  const until = async (f) => { for (let i = 0; i < 100; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(JSON.stringify(state.pool.sinceStart)); };
  await until(() => state.pool.sinceStart);
  assert.deepEqual(state.pool.sinceStart, { work: 4e11 + 5, best: 97600000000, since });
  put('bc1qone', '{"hashrate1m": "1T", "sha');                             // half written
  delete state.pool.sinceStart; await poll();
  assert.deepEqual(state.pool.sinceStart, { work: 4e11 + 5, best: 97600000000, since }, 'what it said last');
  fs.rmSync(dir, { recursive: true, force: true });
});
