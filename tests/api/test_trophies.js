// The trophy room's list (3.9.51, api/src/trophies.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_trophies.js
//
// Twelve milestones, each with its day. What a pool had reached before it had a trophy room stands
// there without a word being said; what it reaches from then on is told once, and stays.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { createTrophies, facts, IDS, steps } = require(path.join(API, 'trophies.js'));
const { transformState } = require(path.join(API, 'state-transform.js'));

const MIN = 60e3, DAY = 86400e3, G = 1e9, T0 = Date.UTC(2026, 11, 26, 16);
const none = { first: 0, work: 0, sv2: 0, best: 0, shares: [], crew: 0, rental: null, crowns: [], blocks: [] };
function room(o = {}) {
  const told = [], now = () => now.t; now.t = o.at || T0; const t = createTrophies({ now, onNew: (l) => told.push(l), ...o });
  return { t, now, told, check: (f) => t.check({ ...none, ...f }), got: () => t.view().got, ids: () => Object.keys(t.view().got).sort() };
}

test('a new pool: its first share is the first trophy, told the moment it comes', () => {
  const r = room(); assert.deepEqual(r.check({}), []); assert.deepEqual(r.got(), {});
  r.now.t += 20 * MIN; r.check({ first: r.now.t - 5000, best: 4000 });
  assert.deepEqual(r.told, [[{ id: 'pick', at: T0 + 20 * MIN - 5000 }]]); r.check({ first: T0 + 20 * MIN - 5000, best: 4000 }); assert.equal(r.told.length, 1);
  // and one that had its first share a minute before the first look is just as new
  const s = room(); s.check({ first: T0 - MIN, best: 4000 }); assert.equal(s.told.length, 1);
});

test('what was reached before there was a trophy room says nothing, with its day where it is known', () => {
  const r = room(), old = { first: T0 - 130 * DAY, work: 3e21, best: 121 * G, crew: 6, rental: { at: T0 - 20 * DAY, who: 'x.braiins' }, blocks: [{ at: T0 - 9 * DAY, who: 'x.s19' }],
    shares: [{ d: 121 * G, at: T0 - 40 * DAY, who: 'x.s19' }, { d: 14 * G, at: T0 - 90 * DAY, who: 'x.axe' }] };
  r.check(old); assert.deepEqual(r.told, []);
  assert.deepEqual(r.ids(), ['block', 'bolt', 'bronze', 'gold', 'medal', 'pick', 'shield', 'silver', 'target']);
  const g = r.got(); assert.ok(Object.values(g).every((x) => x.early));
  assert.equal(g.pick.at, T0 - 130 * DAY); assert.equal(g.medal.at, T0 - 30 * DAY); assert.equal(g.target.at, T0 - 20 * DAY);
  assert.deepEqual([g.gold.at, g.gold.by], [T0 - 40 * DAY, true], 'that day, or earlier'); assert.deepEqual([g.silver.at, g.silver.by], [T0 - 90 * DAY, true]);
  assert.equal(g.bolt.at, null, 'nobody knows when'); assert.equal(g.shield.at, null);
  // a rare share during the update itself is old news, too, but the day it came is known
  assert.ok(!JSON.stringify(r.told).includes('gold'));
});

test('the steps: each once, with its miner, the ones it skipped as well', () => {
  const r = room(); r.check({ first: T0 - DAY, best: 5e8 }); r.now.t += MIN;
  r.check({ first: T0 - DAY, best: 140 * G, shares: [{ d: 140 * G, at: r.now.t - 3000, who: 'x.s19' }] });
  assert.deepEqual(r.told, [[{ id: 'bronze', at: T0 + MIN - 3000, who: 'x.s19' }, { id: 'silver', at: T0 + MIN - 3000, who: 'x.s19' }, { id: 'gold', at: T0 + MIN - 3000, who: 'x.s19' }]]);
  r.now.t += MIN; r.check({ best: 1e12 }); assert.deepEqual(r.told[1], [{ id: 'grand', at: r.now.t }], 'a share nobody can name');
  // a reset of the best share later takes nothing away
  r.now.t += MIN; r.check({ best: 0 }); assert.equal(r.got().grand.at, T0 + 2 * MIN); assert.equal(r.told.length, 2);
});

test('the largest cup is 1 T, and 500 G in LoneStrike Cash, where a block takes about that', () => {
  assert.deepEqual(steps(false).at(-1), ['grand', 1e12]); assert.deepEqual(steps(true).at(-1), ['grand', 500 * G]);
  const cash = room({ cash: true }); cash.check({}); cash.now.t += MIN; cash.check({ best: 600 * G }); assert.ok(cash.got().grand);
  const btc = room(); btc.check({}); btc.now.t += MIN; btc.check({ best: 600 * G }); assert.ok(!btc.got().grand);
});

test('days: 100 since the first share, and a year', () => {
  const r = room(), first = T0 - 99.99 * DAY; r.check({ first }); assert.ok(!r.got().medal); r.now.t += 0.02 * DAY; r.check({ first });
  assert.deepEqual(r.told, [[{ id: 'medal', at: first + 100 * DAY }]]); r.now.t += 265 * DAY; r.check({ first }); assert.equal(r.told[1][0].id, 'lantern');
});

test('1 ZH of work: LoneStrike Cash adds up what its SV2 pool did, over restarts, and not over a gap', () => {
  const r = room({ cash: true }); let f = { first: T0 - DAY, work: 9e20, sv2: 1e18 };          // 1 EH/s: a minute of it is 0.06 ZH
  r.check(f); r.now.t += MIN; r.check(f); assert.ok(!r.got().bolt); r.now.t += MIN; r.check(f); assert.deepEqual(r.told.map((l) => l[0].id), ['bolt']);
  const a = room({ cash: true }); f = { ...f, work: 0 }; a.check(f); a.now.t += 4 * MIN; a.check(f); assert.equal(a.t.save().sv2, 2.4e20);
  const b = room({ cash: true, saved: JSON.parse(JSON.stringify(a.t.save())), at: a.now.t + 3600e3 }); b.check(f); assert.equal(b.t.save().sv2, 2.4e20, 'the hour it was off is not counted');
  b.now.t += 6 * MIN; b.check(f); assert.equal(b.t.save().sv2, 2.4e20, 'nor one nobody watched');
});

test('blocks and weeks won can come again: the trophy counts them, with the day of the last', () => {
  const r = room(); r.check({ blocks: [{ at: T0 - DAY, who: 'x.a' }] }); assert.deepEqual(r.got().block, { at: T0 - DAY, early: true, who: 'x.a', n: 1 });
  r.now.t += DAY; r.check({ blocks: [{ at: r.now.t - 9000, who: 'x.b' }, { at: T0 - DAY, who: 'x.a' }] }); assert.deepEqual(r.told, [[{ id: 'block', at: T0 + DAY - 9000, who: 'x.b', n: 2 }]]);
  r.now.t += DAY; r.check({ crowns: [{ w: 1, at: r.now.t - MIN, luck: 5 }] }); assert.deepEqual(r.told[1], [{ id: 'crown', at: r.now.t - MIN, n: 1 }]);
  r.now.t += 7 * DAY; r.check({ crowns: [{ w: 1, at: 5, luck: 5 }, { w: 2, at: r.now.t - MIN, luck: 5 }] }); assert.equal(r.told[2][0].n, 2);
  // an orphaned one goes from the list: the trophy stays
  r.check({ blocks: [] }); assert.equal(r.got().block.n, 2); assert.equal(r.told.length, 3);
});

test('kept over a restart: nothing is told twice, and what is no trophy is not taken in', () => {
  const a = room(); a.check({ first: T0 - DAY }); a.now.t += MIN; a.check({ first: T0 - DAY, best: 2 * G, crew: 5 }); assert.deepEqual(a.told[0].map((x) => x.id), ['bronze', 'shield']);
  const saved = JSON.parse(JSON.stringify(a.t.save())), b = room({ saved, at: a.now.t + 5 * MIN }); b.check({ first: T0 - DAY, best: 2 * G, crew: 5 }); assert.deepEqual(b.told, []); assert.deepEqual(b.got(), a.got());
  b.now.t += MIN; b.check({ first: T0 - DAY, best: 12 * G, crew: 5 }); assert.deepEqual(b.told[0].map((x) => x.id), ['silver']);
  const c = room({ saved: { opened: 5, got: { pick: { at: 'x', who: 7 }, cup: { at: 5 }, gold: 'yes', block: { at: 9, n: -4 } } } });
  assert.deepEqual(c.got(), { pick: { at: null }, block: { at: 9, n: 1 } });
  for (const bad of [null, 'x', [], { got: null }]) assert.deepEqual(room({ saved: bad }).got(), {});
});

test('a message that cannot be sent keeps no trophy back', () => {
  const now = () => T0, t = createTrophies({ now, onNew: () => { throw new Error('no net'); } }); t.check({ ...none, first: T0 - 1000 }); assert.ok(t.view().got.pick);
});

test('what the state says: miners on, a rental is none of yours, blocks of somebody else are not either', () => {
  const w = (name, status = 'online') => ({ name, status }), at = T0 - 3 * DAY, s = {
    pool: { sinceStart: { work: 1e12, best: 7 * G, since: T0 - 200 * DAY } }, bestshare: 5 * G, bestshareLifetime: 21 * G, bestDiffPulse: { d: 20 * G, ts: at / 1000 },
    shareCounters: { 'x.s19': { firstSeen: T0 - 190 * DAY }, 'x.braiins': { firstSeen: T0 - 60 * DAY } },
    workers: { a: w('x.s19'), b: w('x.axe1', 'warning'), c: w('x.axe2'), d: w('x.axe3', 'offline'), e: w('x.braiins'), f: w('x.big') }, rentals: [{ name: 'x.big', since: T0 - DAY }],
    snapshots: { closestCalls: [{ diff: 21 * G, ts: at, workerName: 'x.s19' }, null] },
    blocks: [{ height: 3, timestamp: at, finder: 'x.s19' }, { height: 2, external: true, timestamp: at }, { height: 1, state: 'orphaned', timestamp: at }] };
  const f = facts(s, { sv2: 5, crowns: [] });
  assert.equal(f.first, T0 - 200 * DAY); assert.equal(f.work, 1e12 * 2 ** 32); assert.equal(f.best, 21 * G); assert.equal(f.crew, 3); assert.equal(f.sv2, 5);
  assert.deepEqual(f.rental, { at: T0 - 60 * DAY, who: 'x.braiins' }); assert.deepEqual(f.blocks, [{ at, who: 'x.s19' }]);
  assert.deepEqual(f.shares.map((x) => [x.d, x.at]), [[21 * G, at], [20 * G, at]]);
  // a rental by its hashrate alone, and a pool with nothing yet
  assert.equal(facts({ rentals: [{ name: 'x.big', since: 5 }] }).rental.who, 'x.big');
  const n = facts({}); assert.deepEqual([n.first, n.work, n.best, n.crew, n.rental, n.blocks.length], [0, 0, 0, 0, null, 0]);
  // an engine whose totals don't say since when: the first miner's first share does
  assert.equal(facts({ shares: { acceptedCount: 9 }, shareCounters: { a: { firstSeen: 77 } } }).first, 77);
});

test('the dashboard gets them with every update, and what the next ones are measured by', () => {
  const r = room(); r.check({ first: T0 - 5 * DAY, best: 3 * G, work: 4e20, crew: 2 }); const v = r.t.view();
  assert.deepEqual(v.now, { best: 3 * G, work: 4e20, first: T0 - 5 * DAY, crew: 2 }); assert.equal(v.opened, T0);
  for (const compact of [false, true]) { const o = transformState({ workers: {}, trophies: v, weekLuck: { luck: 2 } }, { compact }); assert.deepEqual(o.trophies, v); assert.equal(o.weekLuck.luck, 2); }
  assert.equal(transformState({ workers: {} }, { compact: true }).trophies, null); assert.equal(new Set(IDS).size, 12);
});
