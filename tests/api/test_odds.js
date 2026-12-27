// The odds, the hashrates behind them and the network's hashrate (api/src/odds.js, 3.9.45).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_odds.js
//
// Until 3.9.44 the odds were your last minute's hashrate against the network's over the last 120 blocks. Both
// jump by luck. On December 25th 2026 the network read 750 EH/s after a slow day, with a difficulty made for
// 964, and everybody's odds looked 29% better than they were (a tester asked where 250 EH/s had gone).
//
//   - the odds follow from the difficulty and your hashrate alone, exactly, whatever the network reads
//   - a hashrate too small for floating point still has its chance; nothing mining, or no difficulty yet, has none
//   - yours is the last hour's while it is steady, and the last minutes' as soon as it really changes
//   - the network's is the last week's, as on mempool.space, and the last day's goes with it (3.9.54: until then
//     the day's took its place when luck didn't explain the difference. Gavin, on December 27th, with 1084 EH/s
//     here and 876 there: "What about the network hash rate? Comparing with Gobrrr they are different!")
//   - it is asked for once per block, and what an older node can't answer is taken from getmininginfo
//   - with chance simulated: how far off all of this is, before and after, and how soon a real drop shows
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const { oddsFor, steadyHashrate, createNetworkHashrate, WEEK_BLOCKS, DAY_BLOCKS } = require(path.join(API, 'src', 'odds.js'));
const { transformState } = require(path.join(API, 'src', 'state-transform.js'));

const D = 134676186573113.9;                    // December 25th 2026
const near = (a, b, share, what) => assert.ok(Math.abs(a / b - 1) <= share, `${what || ''} ${a} is not within ${100 * share}% of ${b}`);

test('the odds are the difficulty\'s: 238 TH/s find a block every 77 years', () => {
  const o = oddsFor(238e12, D);
  near(o.expectedDays / 365, 77.07, .001);
  near(1 / o.perBlock, D * 2 ** 32 / 600 / 238e12, 1e-6);                 // a ten-minute slot
  near(1 / o.perBlock / 144, o.expectedDays, 1e-6, 'one in so many blocks, at 144 a day, is the expected time:');
  near(o.perYear, 1 - Math.exp(-365 / o.expectedDays), 1e-9);
  near(o.perDay * 7, o.perWeek, .001);
  near(oddsFor(476e12, D).expectedDays * 2, o.expectedDays, 1e-12, 'twice the hashrate, half the time:');
});

test('a chance is never over 100%, however easy the chain', () => {
  const o = oddsFor(5e12, 4.6e-10);                                       // regtest
  for (const k of ['perBlock', 'perDay', 'perWeek', 'perMonth', 'perYear']) assert.equal(o[k], 1, k);
});

test('a NerdMiner has a chance, too', () => {
  const o = oddsFor(78e3, D);
  assert.ok(o.perDay > 0 && o.perDay < 1e-12, o.perDay);                  // 1 - (1 - p) ** 144 is 0 for it
  near(o.perDay, 144 * o.perBlock, 1e-6);
});

test('nothing mining, or no difficulty yet: no odds, and nothing that looks like some', () => {
  for (const [hr, d] of [[0, D], [undefined, D], [1e12, 0], [1e12, undefined], [NaN, D], [-1, D]]) {
    assert.deepEqual(oddsFor(hr, d), { perBlock: 0, expectedDays: null, perDay: 0, perWeek: 0, perMonth: 0, perYear: 0 });
  }
});

test('what the screens get does not move with the network\'s hashrate', () => {
  const at = (hashrate, compact) => transformState({ hashrate: { current: 5e12, averages: { hr1h: 5e12 } }, network: { difficulty: D, hashrate }, workers: {}, shares: {} }, { compact });
  const odds = at(750e18).odds;
  near(odds.expectedDays, D * 2 ** 32 / 5e12 / 86400, 1e-9);
  for (const hr of [840e18, 1125e18, 0, undefined]) assert.deepEqual(at(hr).odds, odds);
  assert.deepEqual(at(750e18, true).odds, odds, 'in a live update as well');
  assert.equal(at(750e18).hashrate.steady, 5e12);
  assert.equal(at(750e18, true).hashrate.steady, 5e12);
});

const T = 1e12;
test('your hashrate for the odds: the last hour\'s while it is steady', () => {
  assert.equal(steadyHashrate({ current: 6.1 * T, averages: { hr5m: 5.4 * T, hr15m: 5.2 * T, hr1h: 5 * T } }), 5 * T);
  assert.equal(steadyHashrate({ current: 3.6 * T, averages: { hr5m: 4.2 * T, hr15m: 4.8 * T, hr1h: 5 * T } }), 5 * T);
});

test('a rental starts, a miner is unplugged: the last minutes\'', () => {
  assert.equal(steadyHashrate({ current: 10e15, averages: { hr5m: 6e15, hr15m: 2e15, hr1h: .5e15 } }), 6e15, 'it is still coming in');
  assert.equal(steadyHashrate({ current: 10e15, averages: { hr5m: 10e15, hr15m: 9.9e15, hr1h: 4e15 } }), 9.9e15, 'it has been there for a while');
  assert.equal(steadyHashrate({ current: 3.4 * T, averages: { hr5m: 3.3 * T, hr15m: 3.4 * T, hr1h: 4.6 * T } }), 3.4 * T, 'one of three miners off');
});

test('before there is an hour of it, what there is; nobody mining, nothing', () => {
  assert.equal(steadyHashrate({ current: 3 * T }), 3 * T);
  assert.equal(steadyHashrate({ current: 3 * T, averages: { hr5m: 2.5 * T, hr15m: 2.5 * T, hr1h: 2.5 * T } }), 2.5 * T);
  assert.equal(steadyHashrate({ current: 0, averages: { hr5m: T, hr15m: T, hr1h: T } }), 0);
  for (const h of [null, undefined, {}]) assert.equal(steadyHashrate(h), 0);
});

const asked = [];
const node = (week, day) => createNetworkHashrate(async (method, params) => {
  asked.push([method, ...params]);
  const v = params[0] === WEEK_BLOCKS ? week : params[0] === DAY_BLOCKS ? day : NaN;
  if (v instanceof Error) throw v;
  return v;
});

test('the network\'s hashrate: the last week\'s, with the last day\'s beside it', async () => {
  asked.length = 0;
  assert.deepEqual(await node(841e18, 750e18)('a', 1), { hashrate: 841e18, hashrateOver: 'week', hashrateWeek: 841e18, hashrateDay: 750e18 });
  assert.deepEqual(asked, [['getnetworkhashps', 1008], ['getnetworkhashps', 144]]);
});

test('it stays the week\'s, however far from it the day is', async () => {
  for (const [week, day] of [[876.05e18, 1084e18], [1000e18, 400e18], [1000e18, 2500e18]]) assert.deepEqual(await node(week, day)('a', 1), { hashrate: week, hashrateOver: 'week', hashrateWeek: week, hashrateDay: day });
  assert.deepEqual(await node(new Error('x'), 5e18)('a', 1), { hashrate: 5e18, hashrateOver: null, hashrateWeek: 5e18, hashrateDay: 5e18 }, 'a node with less than a week of blocks');
});

test('once per block; again if the node did not answer', async () => {
  const f = node(841e18, 834e18);
  asked.length = 0; await f('a', 1); await f('a', 1); await f('b', 1);
  assert.equal(asked.length, 4);
  const no = node(new Error('Method not found'), new Error('Method not found'));
  asked.length = 0;
  assert.deepEqual(await no('a', 9e20), { hashrate: 9e20, hashrateOver: null, hashrateWeek: 9e20, hashrateDay: 9e20 }, 'getmininginfo\'s, and nothing said about how long it is over');
  await no('a', 9e20);
  assert.equal(asked.length, 4);
});

// ---- with chance in it ----------------------------------------------------------------------------------
let seed = 20261225;
const random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (((t ^ (t >>> 14)) >>> 0) + .5) / 4294967296; };   // the same every time
const wait = (mean) => -mean * Math.log(random());
const spread = (xs) => Math.sqrt(xs.reduce((s, x) => s + (x - 1) ** 2, 0) / xs.length);
const blocks = (...runs) => { const at = [0]; for (const [hr, n] of runs) for (let i = 0; i < n; i++) at.push(at[at.length - 1] + wait(10 / hr)); return at; };
const over = (at, i, n) => 10 * n / (at[i] - at[i - n]);
const said = (at, i) => createNetworkHashrate(async (_, [n]) => over(at, i, n))(i);

test('luck moves the network\'s number by 4%, where it was 9%', async () => {
  const at = blocks([1, 60000]), now = [], was = [];
  for (let i = 1100; i < at.length; i += 40) { now.push((await said(at, i)).hashrate); was.push(over(at, i, 120)); }
  assert.ok(spread(was) > .08 && spread(was) < .11, `was ${spread(was)}`);
  assert.ok(spread(now) < .05, `now ${spread(now)}`);
});

test('half the network goes dark: the day\'s, beside it, says so in about a day', async () => {
  const hours = [];
  for (let k = 0; k < 60; k++) {
    const at = blocks([1, 1100], [.5, 700]);
    let i = 1101;
    while (i < at.length && !((await said(at, i)).hashrateDay < .65)) i++;
    hours.push((at[Math.min(i, at.length - 1)] - at[1100]) / 60);
  }
  hours.sort((a, b) => a - b);
  assert.ok(hours[30] < 36, `half the time within ${hours[30].toFixed(0)} hours`);
  assert.ok(hours[54] < 60, `nine times in ten within ${hours[54].toFixed(0)} hours`);
});

test('one miner: the odds shown are right within 4%, where they were off by a fifth', () => {
  // the pool's rate as the engine works it out (it fades over a minute, written once a minute), 18 shares a minute
  const poisson = (m) => { let n = 0, t = wait(1); while (t < m) { n++; t += wait(1); } return n; };
  let rate = 1; const minutes = [];
  for (let m = 0; m < 9000; m++) { for (let s = 0; s < 12; s++) rate = rate * Math.exp(-1 / 12) + poisson(1.5) / 1.5 * (1 - Math.exp(-1 / 12)); minutes.push(rate); }
  const mean = (i, n) => { let s = 0; for (let k = i - n + 1; k <= i; k++) s += minutes[k]; return s / n; };
  const at = blocks([1, 9000]), now = [], was = [];
  for (let i = 200; i < 9000; i += 7) {
    now.push(steadyHashrate({ current: minutes[i], averages: { hr5m: mean(i, 5), hr15m: mean(i, 15), hr1h: mean(i, 60) } }));
    was.push(minutes[i] / over(at, i, 120));
  }
  assert.ok(spread(was) > .15, `was ${spread(was)}`);
  assert.ok(spread(now) < .045, `now ${spread(now)}`);
});
