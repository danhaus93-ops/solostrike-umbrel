'use strict';
// 3.9.37: when each miner was off, the last difficulty changes and the solo blocks
// that came by (api/src/card-records.js), and how the page gets them.
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_card_records.js
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const SRC = path.join(__dirname, '../../danhaus93-solostrike/api/src/');
const { createOutageLog, createStrikeWatch, noteSolo, createEpochs, cleanPrice, cleanWatts, GONE_MS, MAX_OUTAGES } = require(SRC + 'card-records.js');
const { transformState } = require(SRC + 'state-transform.js');

const T0 = Date.UTC(2026, 11, 20, 8), MIN = 60e3, H = 60 * MIN;
const on = (t) => ({ status: 'online', lastSeen: t }), off = (t) => ({ status: 'offline', lastSeen: t });

test('off from its last share until it is back; a short quiet stretch is nothing', () => {
  const log = createOutageLog();
  assert.equal(log.poll({ s19: on(T0), axe: on(T0) }, T0 + 1000), false);
  assert.equal(log.poll({ s19: off(T0), axe: on(T0 + 5 * MIN) }, T0 + 5 * MIN), false, 'five minutes: not yet');
  assert.equal(log.poll({ s19: off(T0), axe: on(T0 + 11 * MIN) }, T0 + 11 * MIN), true);
  assert.deepEqual(log.list, [{ w: 's19', from: T0, to: null }]);
  assert.equal(log.poll({ s19: off(T0), axe: on(T0 + 12 * MIN) }, T0 + 12 * MIN), false, 'nothing new while it stays off');
  assert.equal(log.poll({ s19: on(T0 + 45 * MIN), axe: on(T0 + 45 * MIN) }, T0 + 45 * MIN), true);
  assert.deepEqual(log.list, [{ w: 's19', from: T0, to: T0 + 45 * MIN }]);
});

test('off again right after it was back: the same time off', () => {
  const log = createOutageLog([{ w: 's19', from: T0, to: T0 + 30 * MIN }]);
  log.poll({ s19: off(T0 + 33 * MIN) }, T0 + 50 * MIN);
  assert.deepEqual(log.list, [{ w: 's19', from: T0, to: null }]);
  log.poll({ s19: on(T0 + 90 * MIN) }, T0 + 90 * MIN);
  log.poll({ s19: off(T0 + 5 * H) }, T0 + 6 * H);
  assert.equal(log.list.length, 2, 'hours later: another one');
});

test('one that left the crew was not off', () => {
  const log = createOutageLog();
  log.poll({ rent: off(T0), s19: on(T0) }, T0 + 20 * MIN);
  assert.equal(log.list.length, 1);
  log.poll({ s19: on(T0 + 21 * MIN) }, T0 + 21 * MIN);
  assert.equal(log.list.length, 1, 'right after a restart the list may not be whole yet');
  assert.equal(log.poll({ s19: on(T0 + 40 * MIN) }, T0 + 21 * MIN + GONE_MS), true);
  assert.deepEqual(log.list, []);
});

test('kept a week, never without end, and only what is whole from the saved file', () => {
  const log = createOutageLog([{ w: 'a', from: T0, to: T0 + H }, { w: 'b', from: T0 + 5 * 24 * H, to: T0 + 5 * 24 * H + H }, { w: 3 }, null, { w: 'c', from: 'x', to: null }]);
  assert.equal(log.list.length, 2);
  log.poll({}, T0 + 7 * 24 * H + 2 * H);
  assert.deepEqual(log.list.map((o) => o.w), ['b']);
  const many = createOutageLog(Array.from({ length: 400 }, (_, i) => ({ w: 'w' + i, from: T0 + i, to: T0 + i + H })));
  assert.equal(many.list.length, MAX_OUTAGES);
  assert.equal(many.list.at(-1).w, 'w399', 'the newest stay');
  assert.deepEqual(createOutageLog('nonsense').list, []);
});

test('solo blocks as they come by, each once, the newest first', () => {
  const nb = [{ height: 105, pool: 'AntPool', isSolo: false, timestamp: 1000 }, { height: 104, pool: 'Solo CK', isSolo: true, timestamp: 900 }, { height: 99, pool: 'Braiins Solo', isSolo: true, timestamp: 400 }];
  let l = noteSolo(undefined, nb);
  assert.deepEqual(l, [{ h: 104, pool: 'Solo CK', t: 900e3 }, { h: 99, pool: 'Braiins Solo', t: 400e3 }]);
  assert.equal(noteSolo(l, nb), l, 'nothing new: the same list');
  l = noteSolo(l, [{ height: 120, pool: 'LoneStrike', isSolo: true, timestamp: 9000 }]);
  assert.deepEqual(l.map((b) => b.h), [120, 104, 99]);
  for (let h = 200; h < 240; h++) l = noteSolo(l, [{ height: h, pool: 'Solo CK', isSolo: true, timestamp: h }]);
  assert.equal(l.length, 12); assert.equal(l[0].h, 239);
  assert.deepEqual(noteSolo(null, null), []);
});

test('the epochs: a few headers a poll, each once, and one more with every change', async () => {
  let calls = 0; const rpc = async (m, [a]) => { calls++; return m === 'getblockhash' ? 'h' + a : { difficulty: 1000 + Number(a.slice(1)) / 2016, time: 5000 + Number(a.slice(1)) }; };
  const e = createEpochs(rpc, { n: 13, perCall: 4 }), tip = 2016 * 400 + 700;
  assert.equal((await e.update(tip)).length, 4);
  for (let i = 0; i < 4; i++) await e.update(tip);
  assert.equal(e.list().length, 13); assert.equal(calls, 26);
  await e.update(tip + 5); assert.equal(calls, 26, 'all there: nothing asked');
  assert.deepEqual(e.list().at(-1), { h: 2016 * 400, t: (5000 + 2016 * 400) * 1000, d: 1400 });
  const l = await e.update(tip + 2016); assert.equal(calls, 28);
  assert.equal(l.length, 13); assert.equal(l.at(-1).h, 2016 * 401); assert.equal(l[0].h, 2016 * 389);
  // a young chain, a node that fails half way, and one that starts over
  assert.equal((await createEpochs(rpc).update(100)).length, 1);
  let n = 0; const bad = createEpochs(async (m, p) => { if (++n > 5) throw new Error('timeout'); return rpc(m, p); });
  await assert.rejects(bad.update(tip)); assert.equal(bad.list().length, 2);
  assert.equal((await e.update(2016 * 3)).at(-1).h, 2016 * 3);
});

test('the price of a kWh', () => {
  for (const [v, want] of [[0.12, 0.12], ['0.12', 0.12], ['0,31', 0.31], [31, 31], [0, null], ['', null], [null, null], [0.1234567, 0.12346]]) assert.equal(cleanPrice(v), want, String(v));
  for (const v of ['abc', -1, NaN, Infinity, 1e9, {}, [], true]) assert.equal(cleanPrice(v), undefined, String(v));
  // and the watts on the BareBones page (3.9.71)
  for (const [v, want] of [[905, 905], ['905', 905], ['905,6', 906], [0, null], ['', null], [null, null], [0.2, null], [1e7, 1e7]]) assert.equal(cleanWatts(v), want, String(v));
  for (const v of ['abc', -1, NaN, Infinity, 2e7, {}, [], true]) assert.equal(cleanWatts(v), undefined, String(v));
});

test('the page gets them: whole on loading, and in a broadcast only right after a change', () => {
  const st = { workers: {}, shareCounters: {}, outages: [{ w: 'a', from: 1, to: 2 }], _outagesAt: Date.now() - 5 * MIN, soloSeen: [{ h: 1, pool: 'x', t: 1 }], retarget: { history: [{ h: 0, t: 1, d: 1 }] }, kwhPrice: 0.12 };
  const whole = transformState(st), small = transformState(st, { compact: true });
  assert.deepEqual(whole.outages, st.outages); assert.ok(!('outages' in small));
  assert.deepEqual(transformState({ ...st, _outagesAt: Date.now() }, { compact: true }).outages, st.outages);
  for (const s of [whole, small]) { assert.equal(s.soloSeen.length, 1); assert.equal(s.kwhPrice, 0.12); assert.equal(s.retarget.history.length, 1); assert.ok(!('_outagesAt' in s)); }
  assert.deepEqual(transformState({ workers: {} }).outages, []);
});

test('a new near strike reaches an open page: for a minute the live updates carry the two short lists', () => {
  const watch = createStrikeWatch(), a = { workerName: 'a', diff: 5, ts: 1 }, b = { workerName: 'b', diff: 9, ts: 2 }, big = { daily: [1], bestTrend: [1] };
  assert.equal(watch({ closestCalls: [a] }, T0), false, 'what was there at the start is no news');
  assert.equal(watch({ closestCalls: [a] }, T0 + 5000), false);
  assert.equal(watch({ closestCalls: [b, a] }, T0 + 10e3), true);
  assert.equal(watch({ closestCalls: [b, a] }, T0 + 69e3), true);
  assert.equal(watch({ closestCalls: [b, a] }, T0 + 71e3), false);
  assert.equal(watch({ closestCalls: [b, a], blockEffort: [{ height: 1, effortPct: 40 }] }, T0 + 80e3), true, 'a block of yours, too');
  assert.equal(watch({ closestCalls: [], blockEffort: [{ height: 1, effortPct: 40 }] }, T0 + 200e3), true, 'and a reset');
  assert.equal(watch(null, T0 + 900e3), true);
  const st = { workers: {}, shareCounters: {}, snapshots: { ...big, closestCalls: [b, a], blockEffort: [] } };
  assert.ok(!('snapshots' in transformState(st, { compact: true })));
  assert.deepEqual(transformState(st, { compact: true, strikes: true }).snapshots, { closestCalls: [b, a], blockEffort: [] });
  assert.ok(!('snapshots' in transformState({ workers: {} }, { compact: true, strikes: true })));
});
