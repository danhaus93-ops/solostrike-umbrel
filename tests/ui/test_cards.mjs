// The numbers behind the cards of 3.9.37 (components/cards/stats.js) and what became of
// the cards that joined another one (card-ids.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_cards.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui', 'src');
const load = (f) => import(pathToFileURL(path.join(SRC, f)).href);
const S = await load('components/cards/stats.js');
const I = await load('card-ids.js');
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, TH = 1e12;
// ten past three in the afternoon, in whatever time zone the test runs
const NOW = (() => { const d = new Date(2026, 11, 16, 15, 10, 0); return d.getTime(); })();
const near = (a, b, e = 1e-6, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} is not ${b}`);
// a point a minute for a week; off: [from, to, factor]
const week = (off = [], to = NOW, n = 10080) => Array.from({ length: n }, (_, k) => { const ts = to - (n - 1 - k) * MIN; const o = off.find(([a, b]) => ts >= a && ts < b); return { ts, hr: 100 * TH * (o ? o[2] : 1) }; });

test('the week: seven rows of 24 hours, today the last, what is to come empty', () => {
  const m = S.weekMap(week(), NOW);
  assert.equal(m.rows.length, 7);
  assert.ok(m.rows.every((r) => r.hours.length === 24));
  assert.equal(new Date(m.rows[6].day).getDate(), 16);
  assert.equal(new Date(m.rows[0].day).getDate(), 10);
  assert.ok(m.rows[6].hours[15].now);
  assert.equal(m.rows[6].hours[16], null);
  assert.ok(m.rows[6].hours[14] && !m.rows[6].hours[14].now);
  near(m.rows[3].hours[4].v, 100 * TH, 1);
  assert.equal(m.rows.flatMap((r) => r.hours).filter((c) => c && (c.dip || c.burst)).length, 0);
});

test('the week: an hour far under what is usual around it is a dip, a rental far over it a burst; the hour under way is neither best nor lowest', () => {
  const at = new Date(2026, 11, 14, 6, 0).getTime(), rent = new Date(2026, 11, 13, 20, 0).getTime();
  const m = S.weekMap(week([[at, at + 50 * MIN, 0.3], [rent, rent + 3 * HOUR, 40]]), NOW);
  const c = m.rows[4].hours[6];
  assert.ok(c.dip);
  assert.equal(m.low, c);
  assert.ok(m.rows[3].hours[21].burst && !m.rows[3].hours[21].dip);
  assert.equal(new Date(m.best.at).getHours() >= 20, true);
  // the usual is the median around it: three rented hours do not make the hours beside them dips
  assert.ok(!m.rows[3].hours[19].dip && !m.rows[3].hours[23].dip);
  // the pool stopped two minutes ago: the hour under way has little, and is not "the lowest hour"
  const n = S.weekMap(week([[NOW - 10 * MIN, NOW + MIN, 0]]), NOW);
  assert.ok(!n.low.now);
});

test('the week: nothing to show of an empty or a broken history', () => {
  for (const x of [null, undefined, [], [null], [{ ts: 0, hr: 1 }], [{ ts: NOW, hr: NaN }]]) {
    const m = S.weekMap(x, NOW);
    assert.equal(m.hours, 0); assert.equal(m.best, null); assert.equal(m.low, null);
    assert.deepEqual(S.hashDips(x, [], m, NOW), []);
  }
});

test('dips: ten minutes or more, with the miners that were off then, the newest first', () => {
  const a = NOW - 30 * HOUR, b = NOW - 50 * HOUR, c = NOW - 70 * HOUR;
  const w = week([[a, a + 48 * MIN, 0.4], [b, b + 95 * MIN, 0.6], [c, c + 6 * MIN, 0.1]]), m = S.weekMap(w, NOW);
  const out = [{ w: 'x.s19', from: a - MIN, to: a + 47 * MIN }, { w: 'x.avalon', from: b, to: b + 95 * MIN }, { w: 'x.bitaxe', from: NOW - 5 * HOUR, to: null }];
  const d = S.hashDips(w, out, m, NOW);
  assert.equal(d.length, 2, 'six minutes is no dip');
  assert.deepEqual(d.map((x) => x.who), [['x.s19'], ['x.avalon']]);
  near(d[0].to - d[0].from, 48 * MIN, 3 * MIN); near(d[1].to - d[1].from, 95 * MIN, 3 * MIN);
  near(d[0].low, 40 * TH, 1); assert.ok(!d[0].open);
  // one that still lasts
  const w2 = week([[NOW - 40 * MIN, NOW + MIN, 0]]), e = S.hashDips(w2, [], S.weekMap(w2, NOW), NOW);
  assert.equal(e.length, 1); assert.ok(e[0].open); assert.deepEqual(e[0].who, []); assert.ok(e[0].to <= NOW);
  // two with a short breath between them are one
  const w3 = week([[a, a + 30 * MIN, 0.2], [a + 36 * MIN, a + 60 * MIN, 0.2]]);
  assert.equal(S.hashDips(w3, [], S.weekMap(w3, NOW), NOW).length, 1);
});

test('how steady: 100 without a change, never under 0', () => {
  assert.equal(S.steadiness([{ hr: 5 }, { hr: 5 }, { hr: 5 }]).pct, 100);
  assert.equal(S.steadiness([{ hr: 0 }, { hr: 0 }]).pct, 0);
  assert.equal(S.steadiness([{ hr: 0 }, { hr: 0 }, { hr: 0 }, { hr: 0 }, { hr: 100 }]).pct, 0);
  assert.equal(S.steadiness([{ hr: 1 }]), null); assert.equal(S.steadiness(null), null);
});

test('shares: a day in bars of shares a minute, with nothing where nothing was kept', () => {
  const h = Array.from({ length: 720 }, (_, k) => ({ ts: NOW - k * MIN, sps: 0.5 })), b = S.shareBars(h, 72, NOW);
  assert.equal(b.length, 72); near(b[71], 30); near(b[36], 30); assert.equal(b[10], null);
  assert.ok(S.shareBars(null, 10, NOW).every((x) => x === null));
});

test('refused shares: their part of all, the reasons by size', () => {
  const r = S.refused({ acceptedCount: 990, rejectedCount: 8, stale: 2, rejectReasons: { Stale: 2, 'Above target': 7, Duplicate: 1, None: 0 } });
  near(r.pct, 1); assert.deepEqual(r.list.map((x) => x.name), ['Above target', 'Stale', 'Duplicate']); near(r.list[0].pct, 70);
  assert.deepEqual(S.refused(null), { pct: null, list: [] });
  assert.equal(S.smallPct(0.0002), '0.00020%'); assert.equal(S.smallPct(12.34), '12.3%'); assert.equal(S.smallPct(null), '—'); assert.equal(S.smallPct(0), '0%');
});

test("a miner's day: its quarter hours, how long it was off, and when it came back", () => {
  const Q = 15 * MIN, hist = Array.from({ length: 96 }, (_, k) => ({ ts: NOW - (95 - k) * Q - 2 * MIN, status: 'online' }));
  const full = S.minerDay({ name: 'a', status: 'online', statusHistory: hist }, [], NOW);
  assert.ok(full.slots.every((x) => x === true)); assert.equal(full.offMs, 0); assert.equal(full.back, null); assert.equal(full.since, null);
  // the log knows it to the second, whatever the quarter's own sample said
  const from = NOW - 5 * HOUR, to = from + 46 * MIN, d = S.minerDay({ name: 'a', status: 'online', statusHistory: hist }, [{ w: 'a', from, to }, { w: 'b', from, to: null }], NOW);
  assert.equal(d.offMs, 46 * MIN); assert.equal(d.back, to); assert.equal(d.slots.filter((x) => x === false).length, 3);
  // off now
  const gone = S.minerDay({ name: 'a', status: 'offline', lastSeen: 5, statusHistory: hist }, [{ w: 'a', from: NOW - HOUR, to: null }], NOW);
  assert.equal(gone.since, NOW - HOUR); assert.equal(gone.back, null); assert.equal(gone.slots[95], false); near(gone.offMs, HOUR);
  // no log yet (the first day after the update): the samples alone
  const old = S.minerDay({ name: 'a', status: 'online', statusHistory: hist.map((e, k) => (k > 40 && k < 44 ? { ...e, status: 'offline' } : e)) }, undefined, NOW);
  near(old.offMs, 45 * MIN); assert.ok(old.back > NOW - 14 * HOUR && old.back < NOW - 12 * HOUR);
  // connected an hour ago: what is not known is not called off
  const young = S.minerDay({ name: 'n', status: 'online', statusHistory: hist.slice(-4) }, [], NOW);
  assert.equal(young.slots.filter((x) => x === null).length, 92); assert.equal(young.offMs, 0);
  near(S.crewOnline([full, d]), 100 * (1 - 46 / (2 * 1440)), 0.01); assert.equal(S.crewOnline([]), null);
});

test('near strikes: a block at the top, a step up for every digit, labels that do not touch', () => {
  const s = S.strikeScale(1.4829e14, 2e8);
  near(s.at(1.4829e14), 1); assert.ok(s.at(4e10) < 1 && s.at(4e10) > s.at(2e8)); near(s.at(4e11) - s.at(4e10), s.at(4e9) - s.at(4e8));
  assert.deepEqual(s.ticks, [1e6, 1e9, 1e12]);
  assert.equal(S.strikeScale(1000, 5000).at(1), 0);
  const y = S.spread([100, 101, 102, 300], 80, 320, 40);
  for (let i = 1; i < y.length; i++) assert.ok(y[i] - y[i - 1] >= 40 - 1e-9);
  assert.ok(y[0] >= 80 && y[3] <= 320);
  assert.deepEqual(S.spread([10, 20], 50, 200, 30), [50, 80]);
  const b = S.bestSteps([{ ts: 1, best: 5 }, { ts: 2, best: 5 }, { ts: 3, best: 9 }, { ts: 4, best: 9 }]);
  assert.equal(b.rose, 3); assert.equal(b.pts.filter((p) => p.up).length, 1); assert.equal(b.pts[b.pts.length - 1].d, 9);
  assert.equal(S.bestSteps(null, [{ ts: 1, best: 5 }, { ts: 2, best: 6 }]).rose, 2);
  // an open page: the two days it was given, and the day's newer points
  const live = S.bestSteps([{ ts: 1, best: 5 }, { ts: 2, best: 5 }], [{ ts: 2, best: 5 }, { ts: 3, best: 8 }]);
  assert.equal(live.rose, 3); assert.equal(live.pts[live.pts.length - 1].d, 8);
  assert.deepEqual(S.bestSteps(null, null).pts, []);
});

test('the network: how many blocks are waiting, and what every retarget changed', () => {
  near(S.waiting(1.55e6, false), 1); near(S.waiting(32e6, true), 1); assert.equal(S.waiting(undefined, false), 0);
  const c = S.epochChanges([{ h: 1, t: 1, d: 100 }, { h: 2, t: 2, d: 110 }, null, { h: 3, t: 3, d: 99 }]);
  assert.equal(c.length, 2); near(c[0].chg, 10); near(c[1].chg, -10); assert.deepEqual(S.epochChanges(null), []);
});

test('power: the watts of all over the hashrate of all, not the mean of the miners', () => {
  const w = (name, hr, powerW, status = 'online', efficiencyJTH) => ({ name, hashrate: hr * TH, status, live: { powerW, efficiencyJTH } });
  const f = S.fleetPower([w('s19', 100, 3000), w('bitaxe', 1, 15), w('off', 50, 900, 'offline'), { name: 'dumb', hashrate: TH, status: 'online' }], 0.1);
  assert.deepEqual(f.list.map((r) => r.w.name), ['bitaxe', 's19']); near(f.jth, 3015 / 101); near(f.cost, 3.015 * 24 * 0.1); near(f.kwh, 72.36);
  assert.equal(S.fleetPower([], 0.1).jth, null); assert.equal(S.fleetPower([w('a', 1, 15)], 0).cost, null);
  const t = S.crewTotals([w('a', 1, 15), w('b', 2, 30), w('c', 9, 90, 'offline')]);
  assert.equal(t.on, 2); near(t.hr, 3 * TH); assert.equal(t.watts, 45); assert.equal(t.temp, null);
});

test('the cards: each has a place, and one that joined another hands its place on', () => {
  assert.equal(I.ALL_CARD_IDS.length, 19);
  assert.deepEqual([...I.ALL_CARD_IDS].sort(), [...I.DEFAULT_ORDER].sort());
  assert.ok([...I.DEFAULT_PRESET, ...I.MINIMAL_PRESET].every((id) => I.ALL_CARD_IDS.includes(id)));
  assert.deepEqual(I.migrateCardIds(['stability', 'hashwindows', 'spswindows', 'rejects', 'shares', 'effort', 'besttrend', 'reliability', 'connstates']), ['hashwindows', 'shares', 'luck', 'closestcalls', 'connstates']);
  assert.deepEqual(I.migrateCardIds(['odds', 'hashpulse', 'netstrikes', 'topfinders']), ['hunt', 'hashrate', 'pulse', 'network', 'jumpers']);
  assert.equal(I.migrateCardIds(null), null);
  // someone who had only the averages' stability on sees the card that has it now
  assert.deepEqual(I.visibleFrom(['hashrate', 'stability']), ['hashrate', 'hashwindows']);
  assert.deepEqual(I.visibleFrom(null), I.EVERYTHING_PRESET); assert.deepEqual(I.visibleFrom([]), I.EVERYTHING_PRESET); assert.deepEqual(I.visibleFrom(['nothing']), []);
});

test("the cards' order: a saved one keeps its places, a card new to it goes after the one it follows", () => {
  const old = ['hashrate', 'strikevel', 'pulse', 'workers', 'stratum', 'hunt', 'network', 'node', 'hashwindows', 'spswindows', 'connstates', 'reliability', 'stability', 'luck', 'effort', 'retarget', 'fleeteff', 'rejects', 'shares', 'best', 'besttrend', 'closestcalls', 'jumpers', 'recent', 'health'];
  const now = I.orderFrom(old);
  assert.equal(now.length, 19); assert.equal(new Set(now).size, 19);
  assert.deepEqual(I.orderFrom(null), I.DEFAULT_ORDER);
  assert.deepEqual(I.orderFrom(['health', 'hashrate']).slice(0, 3), ['health', 'hashrate', 'strikevel']);
  assert.deepEqual(I.orderFrom(['gone', 'hashrate']).filter((x) => x === 'gone'), []);
});
