// The luck of the week and the Luckiest Striker race (3.9.51, api/src/week-luck.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_week_luck.js
//
// A pool's luck is its best share over the work it did since Monday, 0:00 UTC. What it promises on
// its card has to hold: "1x is what to expect, so everyone has the same chance."
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const L = require(path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src', 'week-luck.js'));

const HOUR = 3600e3, DAY = 24 * HOUR, MONDAY = Date.UTC(2026, 11, 21), W = L.weekOf(MONDAY);      // Monday, December 21, 2026
const clock = (t) => { const c = () => c.t; c.t = t; return c; };

test('the week begins on Monday, 0:00 UTC, everywhere', () => {
  assert.equal(new Date(L.weekStart(W)).toISOString(), '2026-12-21T00:00:00.000Z');
  assert.equal(L.weekOf(MONDAY - 1), W - 1); assert.equal(L.weekOf(MONDAY + 7 * DAY - 1), W); assert.equal(L.weekOf(MONDAY + 7 * DAY), W + 1);
});

test('a week: its work, its best share, and the hours that were mined', () => {
  const now = clock(MONDAY + 10 * 60e3), w = L.createWeek({ now });
  assert.equal(w.forBroadcast(), null, 'nothing to say yet');
  w.share(100, 250); w.share(100, 90); now.t += HOUR; w.share(100, 700); now.t += 5 * HOUR; w.share(100, 120);
  const { w: week, b, k, h } = w.get().cur; assert.deepEqual({ week, b, k, h }, { week: W, b: 700, k: 400, h: 3 });
  assert.equal(L.luckOf(w.get().cur), 1.75);
  // an hour with miners on and no share counts as mined, once
  now.t += HOUR; w.on(); w.on(); assert.equal(w.get().cur.h, 4);
  // what is no share, or cannot be one
  for (const [d, b] of [[0, 5e9], [-1, 5e9], [NaN, 5e9]]) w.share(d, b);
  w.share(100, 1e17); assert.equal(w.get().cur.b, 700); assert.equal(w.get().cur.k, 500);
});

test('on Monday it starts over; the last one stays, and a share that comes in late still counts there', () => {
  const now = clock(MONDAY - HOUR), w = L.createWeek({ now });
  w.share(1000, 4000); now.t = MONDAY + 1000; assert.equal(w.get().cur.k, 0);
  w.share(1000, 9000, MONDAY - 2000); w.share(10, 11);
  const { cur, before } = w.get(); assert.deepEqual([before.w, before.k, before.b], [W - 1, 2000, 9000]); assert.deepEqual([cur.w, cur.k, cur.b], [W, 10, 11]);
  // a pool that was off for a whole week has no last one
  now.t = MONDAY + 15 * DAY; assert.equal(w.get().before, null); assert.equal(w.get().cur.w, W + 2);
});

test('kept over a restart, on the same day and across a Monday', () => {
  const now = clock(MONDAY + DAY), a = L.createWeek({ now }); a.share(50, 80); a.share(50, 20);
  const saved = JSON.parse(JSON.stringify(a.save()));
  const b = L.createWeek({ saved, now }); assert.deepEqual(b.get(), a.get());
  now.t = MONDAY + 8 * DAY; const c = L.createWeek({ saved, now }); assert.equal(c.get().cur.k, 0); assert.deepEqual([c.get().before.k, c.get().before.b], [100, 80]);
  now.t = MONDAY + 30 * DAY; assert.equal(L.createWeek({ saved, now }).get().before, null);
  for (const bad of [null, 7, 'x', { cur: 5 }, { cur: { w: W, b: 'x', k: null } }]) assert.equal(L.createWeek({ saved: bad, now: clock(MONDAY + DAY) }).get().cur.k, 0);
});

test('the best one is kept with its miner and its time, for the weekly report', () => {
  const now = clock(MONDAY + DAY), w = L.createWeek({ now }); w.share(10, 50, now.t - 5000, 'x.axe'); w.share(10, 40, now.t, 'x.s19'); assert.deepEqual([w.get().cur.at, w.get().cur.who], [now.t - 5000, 'x.axe']);
  const again = L.createWeek({ saved: JSON.parse(JSON.stringify(w.save())), now }); assert.equal(again.get().cur.who, 'x.axe'); again.share(10, 90, now.t); assert.equal(again.get().cur.who, undefined, 'one nobody can name');
  again.engine({ cur: { w: W, b: 300, k: 5, at: now.t - 9, who: 'x.sv2' } }); assert.deepEqual([again.get().cur.b, again.get().cur.at, again.get().cur.who], [300, now.t - 9, 'x.sv2']);
});

test('LoneStrike Cash: the shares of its SV2 pool, which its engine counts, belong to the week', () => {
  const now = clock(MONDAY + DAY), w = L.createWeek({ now }); w.share(100, 300);
  w.engine({ cur: { w: W, b: 900, k: 400 }, before: { w: W - 1, b: 5, k: 10 } }); assert.deepEqual([w.get().cur.k, w.get().cur.b], [500, 900]);
  w.engine({ cur: { w: W, b: 200, k: 450 }, before: null }); assert.deepEqual([w.get().cur.k, w.get().cur.b], [550, 300], 'its newest word counts, not every one');
  w.engine({ cur: { w: W - 3, b: 1e9, k: 1 } }); assert.deepEqual([w.get().cur.k, w.get().cur.b], [100, 300], 'not another week');
  w.engine(undefined); assert.equal(w.get().cur.k, 100);
  // miners on SV2 only
  const s = L.createWeek({ now }); s.engine({ cur: { w: W, b: 70, k: 100 } }); s.on(); assert.deepEqual(s.forBroadcast(), [W, 70, 100, 1]);
});

test('what is sent is read back; what cannot be is left out', () => {
  const now = clock(MONDAY - HOUR), w = L.createWeek({ now }); w.share(8192, 1e6); now.t = MONDAY + 3 * HOUR; w.share(8192, 123456.789);
  const wire = JSON.parse(JSON.stringify(w.forBroadcast())); assert.deepEqual(wire, [W, 123456.789, 8192, 1, 1e6, 8192, 1]);
  const r = L.readWeek(wire, now.t); assert.deepEqual(r.cur, { w: W, b: 123456.789, k: 8192, h: 1 }); assert.deepEqual(r.before, { w: W - 1, b: 1e6, k: 8192, h: 1 });
  assert.ok(JSON.stringify(wire).length < 90, 'short: a broadcast has little room');
  const bad = [undefined, null, 'x', {}, [], [W], [W, 1, 1], [W, 1, 1, 1, 1], [W, '1', 1, 1], [W, -1, 1, 1], [W, 1, 1, NaN], [W + 0.5, 1, 1, 1], [W - 2, 1, 1, 1], [W + 2, 1, 1, 1], [W, 1, 1, 169], [W, 1e17, 1e12, 3], [W, 5e9, 1, 3], [W, 1, 1e30, 3]];
  for (const x of bad) assert.equal(L.readWeek(x, now.t), null, JSON.stringify(x));
  // one half of it that cannot be does not take the other with it
  assert.equal(L.readWeek([W, 5, 5, 3, 1e17, 1, 3], now.t).before, null); assert.equal(L.readWeek([W, 5, 5, 3, 1e17, 1, 3], now.t).cur.k, 5);
});

test('in the race: whoever mined at least half of the hours the week has had', () => {
  const x = (h) => ({ w: W, b: 10, k: 5, h });
  assert.ok(L.enough(x(1), MONDAY + 30 * 60e3)); assert.ok(L.enough(x(5), MONDAY + 10 * HOUR)); assert.ok(!L.enough(x(4), MONDAY + 10 * HOUR));
  assert.ok(L.enough(x(84), MONDAY + 7 * DAY)); assert.ok(!L.enough(x(83), MONDAY + 7 * DAY));
  assert.ok(!L.enough({ ...x(100), k: 0 }, MONDAY + DAY)); assert.ok(!L.enough(null, MONDAY));
});

const sent = (w, luck, h = 168) => ({ before: { w, b: luck * 1000, k: 1000, h }, cur: null });
test("last week's winner: three have to race, and the last word of the old week may take an hour", () => {
  const now = clock(MONDAY + 10 * 60e3), c = L.createChampions({ now });
  c.hear('aa', { alias: 'Rocky', rf: 'US-TX' }, sent(W - 1, 4)); c.hear('bb', {}, sent(W - 1, 9)); assert.equal(c.last(), null, 'two are no race');
  c.hear('cc', {}, sent(W - 1, 2)); assert.equal(c.last(), null, 'not within the first hour');
  now.t = MONDAY + 61 * 60e3; const l = c.last();
  assert.equal(l.w, W - 1); assert.equal(l.racers, 3); assert.deepEqual(l.top.map((x) => [x.id, x.luck, x.alias, x.rf]), [['bb', 9, null, null], ['aa', 4, 'Rocky', 'US-TX'], ['cc', 2, null, null]]);
  // one who mined a lucky hour only is not among them
  c.hear('dd', {}, sent(W - 1, 5000, 2)); assert.equal(c.last().top[0].id, 'bb'); assert.equal(c.last().racers, 3);
  assert.deepEqual(c.won(), []);
});

test('where you stand in a week', () => {
  const now = clock(MONDAY + 2 * HOUR), c = L.createChampions({ now }); for (const [id, l] of [['aa', 1], ['bb', 9], ['you', 6.5]]) c.hear(id, {}, sent(W - 1, l));
  assert.deepEqual(c.place(W - 1), { no: 2, of: 3 }); assert.equal(c.place(W), null, 'nobody has mined this one yet'); assert.equal(L.createChampions({ now }).place(W - 1), null);
});

test('a win of your own is kept, and counted once', () => {
  const now = clock(MONDAY + 2 * HOUR), c = L.createChampions({ now }); for (const [id, l] of [['aa', 1], ['bb', 2], ['you', 6.5]]) c.hear(id, {}, sent(W - 1, l));
  c.last(); c.last(); assert.deepEqual(c.won(), [{ w: W - 1, at: MONDAY, luck: 6.5 }]); assert.equal(c.changed, 1);
  const again = L.createChampions({ saved: JSON.parse(JSON.stringify(c.save())), now }); assert.equal(again.last().top[0].id, 'you'); assert.equal(again.won().length, 1); assert.equal(again.changed, 0);
  // the next week belongs to somebody else, and the crown stays
  now.t += 7 * DAY; for (const [id, l] of [['aa', 7], ['bb', 2], ['you', 1.1]]) again.hear(id, {}, sent(W, l)); assert.equal(again.last().top[0].id, 'aa'); assert.equal(again.won().length, 1);
  assert.ok(again.save().list.every((x) => x.w >= W), 'what is older than last week is forgotten');
});

test('a crowd of pools does not fill the memory', () => {
  const now = clock(MONDAY + 2 * HOUR), c = L.createChampions({ now }); for (let i = 0; i < 3000; i++) c.hear(`p${i}`, {}, sent(W - 1, i % 50)); assert.ok(c.last().racers <= 2000); assert.equal(c.save().list.length, 40);
});

test('the same chance for a Bitaxe and for a farm', () => {
  // shares as a pool sees them: a share of difficulty d is at least d, and at least N times d once in N
  let seed = 7; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const lucks = (diff, shares) => Array.from({ length: 1500 }, () => { const w = L.createWeek({ now: clock(MONDAY + DAY) }); for (let i = 0; i < shares; i++) w.share(diff, diff / rnd()); return L.luckOf(w.get().cur); });
  const part = (a, x) => a.filter((l) => l >= x).length / a.length, small = lucks(1000, 60), large = lucks(500000, 900);
  for (const x of [1, 2, 5]) for (const a of [small, large]) assert.ok(Math.abs(part(a, x) - (1 - Math.exp(-1 / x))) < 0.045, `${x}: ${part(a, x)}`);
});
