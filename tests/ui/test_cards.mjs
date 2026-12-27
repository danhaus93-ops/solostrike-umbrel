// The numbers behind the cards of 3.9.37 (components/cards/stats.js) and what became of
// the cards that joined another one (card-ids.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_cards.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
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

// Gavin, Dec 23, on 6.51 TH/s: 24H 694 TH/s and 7D 777 TH/s after a rental, and every other
// bar empty
test('after a rental the averages of the miners at home still have their bars, and the rental runs off the scale', () => {
  const T = 1e12, his = [5.49, 4.84, 4.68, 5.42, 5.39, 694, 777].map((v) => v * T), week = Array.from({ length: 10080 }, (_, i) => ({ ts: i * 60e3, hr: (i % 1440 > 1300 && i > 7000 ? 22000 : 5 + (i % 7) / 10) * T }));
  const usual = S.usualHr(week);
  assert.ok(usual > 5 * T && usual < 5.7 * T, `usual ${usual}`);
  const b = his.map(S.barScale(his, { usual, refs: [6.51 * T, 6.87 * T] }));
  b.slice(0, 5).forEach((x, i) => assert.ok(!x.over && x.pct > 44 && x.pct <= 68, `${i}: ${x.pct}`));
  assert.ok(b[0].pct > b[1].pct && b[1].pct > b[2].pct, 'to scale among themselves');
  assert.deepEqual(b.slice(5).map((x) => [x.pct, x.over, x.says]), [[100, true, '126×'], [100, true, '142×']]);
  assert.deepEqual(b.slice(0, 3).map((x) => x.says), ['100%', '88%', '85%']);
  // while it runs, everything is measured by it
  const renting = [22000, 21900, 22100, 21000, 7000, 1800, 250].map((v) => v * T), r = renting.map(S.barScale(renting, { usual }));
  assert.ok(r.every((x) => !x.over) && r[2].pct === 100 && r[6].pct === 2.5 && Math.abs(r[4].pct - 31.7) < 0.1);
  // an ordinary week: as it always was, a part of the largest
  const plain = [245, 245, 244, 243, 242, 240, 239].map((v) => v * T), p = plain.map(S.barScale(plain, { usual: 243 * T, refs: [244 * T, 254 * T] }));
  assert.ok(p.every((x, i) => !x.over && Math.abs(x.pct - (plain[i] / (254 * T)) * 100) < 1e-9));
  // the miners just went off: that is not a rental, and the bars show it
  const off = [0, 0.1, 0.2, 5, 5.4, 5.4, 5.5].map((v) => v * T), o = off.map(S.barScale(off, { usual }));
  assert.ok(o.every((x) => !x.over) && o[0].pct === 0 && o[1].pct === 2.5 && o[6].pct === 100);
  const part = [9, 9, 9, 120, 134, 134, 134].map((v) => v * T); assert.ok(part.map(S.barScale(part, { usual: 134 * T })).every((x) => !x.over));
  // nothing known of the week, or nothing at all
  assert.ok(his.map(S.barScale(his)).every((x) => !x.over)); assert.equal(S.usualHr([{ hr: 5 }]), 0); assert.equal(S.usualHr(null), 0);
  assert.deepEqual(S.barScale([0, 0])(0), { pct: 0, over: false, says: '0%' });
});

test("the averages: from the dashboard's own record, as Firepower has them, and the pool's only where it has none", async () => {
  // Gavin's two cards after an update restarted the pool: 7D was 571 TH/s on one and 4.99 on the other
  const { windowsOf } = await load('components/cards/stats.js');
  const own = { hr1m: 3.78e12, hr5m: 3.98e12, hr15m: 4.87e12, hr1h: 4.84e12, hr6h: 5.18e12, hr24h: 5.27e12, hr7d: 571e12 }, pool = { hashrateWindows: { hr1m: 6.06e12, hr5m: 4.66e12, hr15m: 4.66e12, hr1h: 4.96e12, hr6h: 4.96e12, hr1d: 4.96e12, hr7d: 4.99e12 } };
  const { hr24h, ...rest } = own;
  assert.deepEqual(windowsOf({ averages: own }, pool), { ...rest, hr1d: hr24h });
  assert.deepEqual(windowsOf({ averages: { hr1m: 1e12, hr7d: 0 } }, pool), { ...pool.hashrateWindows, hr1m: 1e12 });
  assert.deepEqual(Object.values(windowsOf(null, null)), [0, 0, 0, 0, 0, 0, 0]);
});

test('nor does a rental make them unsteady', () => {
  const T = 1e12, day = Array.from({ length: 1440 }, (_, i) => ({ ts: i * 60e3, hr: (i > 200 && i < 400 ? 22000 : 5 + (i % 2) / 5) * T }));
  assert.equal(S.steadiness(day).pct, 0);
  const s = S.steadiness(day, 5.1 * T); assert.ok(s.pct > 97 && s.sd < 0.2 * T);
  assert.ok(S.steadiness(day.slice(201, 400), 5.1 * T).mean > 21000 * T, 'nothing but the rental: then that');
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
  assert.equal(I.ALL_CARD_IDS.length, 21);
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
  assert.equal(now.length, 21); assert.equal(new Set(now).size, 21);
  assert.deepEqual(I.orderFrom(null), I.DEFAULT_ORDER);
  assert.deepEqual(I.orderFrom(['health', 'hashrate']).slice(0, 3), ['health', 'hashrate', 'strikevel']);
  assert.deepEqual(I.orderFrom(['gone', 'hashrate']).filter((x) => x === 'gone'), []);
});

// The pool's state as it comes in (tidy.js, 3.9.53): an empty entry in a list trips no card, and what is whole is not touched
test('an empty entry in one of the pool\'s lists is left out, and nothing else changes', async () => {
  const { tidy } = await import(new URL('../../danhaus93-solostrike/ui/src/tidy.js', import.meta.url).href);
  const whole = { workers: [{ name: 'a', statusHistory: [{ ts: 1 }] }], netBlocks: [{ height: 1 }], trophies: { got: { bolt: { n: 1 } } }, networkStats: { peers: [{ pubkey: 'x' }] }, fees: [null, 1] }, was = whole.workers;
  assert.equal(tidy(whole), whole); assert.equal(whole.workers, was, 'the same list, so nothing is drawn again for it'); assert.deepEqual(whole.fees, [null, 1], 'only the lists it knows');
  const s = tidy({ workers: [null, { name: 'a', statusHistory: [null, { ts: 1 }] }, undefined], rentals: [null, { name: 'r', vault: null }, { name: 'b', tries: [null, [1, 2]], blocks: [null, { amount: 3 }], vault: { top: [null, 5] } }], topFinders: [{ count: 0 }, null], networkStats: { peers: [null, { pubkey: 'x' }] }, snapshots: { closestCalls: [{ diff: 1 }, null], bestTrend: null }, hashrate: { history: [null, { ts: 1, hr: 2 }] }, trophies: { got: { bolt: null, pick: { n: 1 } } } });
  assert.deepEqual(s, { workers: [{ name: 'a', statusHistory: [{ ts: 1 }] }], rentals: [{ name: 'b', tries: [[1, 2]], blocks: [{ amount: 3 }], vault: { top: [5] } }], topFinders: [{ count: 0 }], networkStats: { peers: [{ pubkey: 'x' }] }, snapshots: { closestCalls: [{ diff: 1 }], bestTrend: null }, hashrate: { history: [{ ts: 1, hr: 2 }] }, trophies: { got: { pick: { n: 1 } } } });
  for (const x of [null, undefined, 7, {}]) assert.equal(tidy(x), x);
  const pool = fs.readFileSync(new URL('../../danhaus93-solostrike/ui/src/hooks/usePool.js', import.meta.url), 'utf8'); assert.equal(pool.match(/tidy\((?:stateData|msg\.data)\)/g).length, 2, 'both ways it comes in');
});

// The computer's pages wrote every hashrate in T: "70500.0 T" for a rental, "0.0 T" for a NerdMiner (3.9.53)
test('a hashrate on the computer\'s pages stands in the unit it needs', () => {
  const page = fs.readFileSync(new URL('../../danhaus93-solostrike/ui/src/components/DesktopPages.jsx', import.meta.url), 'utf8');
  const { hrIn, hrFromTo } = new Function(`${/^function hrIn\(.*$/m.exec(page)[0]}\n${/^const hrFromTo=.*$/m.exec(page)[0]}\nreturn { hrIn, hrFromTo };`)();
  assert.deepEqual([70.5e15, 135e12, 999.94e12, 1.2e18, 480e9, 980e3, 0, null, 'x'].map(hrIn), ['70.5 P', '135.0 T', '999.9 T', '1.2 E', '480.0 G', '980.0 K', '0.0 T', '0.0 T', '0.0 T']);
  assert.deepEqual([hrFromTo(237.4e12, 252.1e12), hrFromTo(900e12, 1.1e15)], ['237.4 / 252.1 T', '900.0 T / 1.1 P']);
  assert.ok(!/toFixed\(1\)\s*\+\s*' T'|1e12\)\.toFixed/.test(page), 'none is written in T by hand');
});

// 3.9.53: a tablet whose clock was slow said "-852s ago", and with every cookie blocked the page was only an error
test('a clock that is slow and a browser that keeps nothing', async () => {
  const u = await import(new URL('../../danhaus93-solostrike/ui/src/utils.js', import.meta.url).href), now = Date.now();
  assert.deepEqual([u.fmtAgoShort(now + 852e3), u.fmtAgoShort(now - 125e3), u.fmtUptime(now + 9e5)], ['0s', '2m', '0m']);
  const no = () => { throw new Error('The operation is insecure.'); }, had = globalThis.window, w = {};
  const kept = { getItem: () => 'as it was', setItem() {} };
  Object.defineProperty(w, 'localStorage', { configurable: true, get: no }); Object.defineProperty(w, 'sessionStorage', { configurable: true, get: () => kept });
  try {
    globalThis.window = w; await import(new URL('../../danhaus93-solostrike/ui/src/storage.js?t=1', import.meta.url).href);
  } finally { if (had === undefined) delete globalThis.window; else globalThis.window = had; }
  w.localStorage.setItem('a', 1); assert.equal(w.localStorage.getItem('a'), '1'); assert.equal(w.localStorage.getItem('b'), null); assert.equal(w.localStorage.length, 1); assert.equal(w.localStorage.key(0), 'a');
  w.localStorage.removeItem('a'); assert.equal(w.localStorage.length, 0); assert.equal(w.sessionStorage, kept, 'one that works stays');
  const main = fs.readFileSync(new URL('../../danhaus93-solostrike/ui/src/main.jsx', import.meta.url), 'utf8'); assert.ok(main.startsWith("import './storage.js';\n"), 'before anything that asks');
});
