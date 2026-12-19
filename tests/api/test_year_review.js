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
const { yearSummary, reviewYear, applyDailySnapshot, MAX_DAILY_SNAPSHOTS } = require(path.join(SRC, 'snapshots.js'));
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
