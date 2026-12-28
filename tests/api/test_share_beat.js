'use strict';
// One beat for every share (3.9.54; api/src/share-beat.js), and LoneStrike Cash's Stratum V2 shares as they land
// (cash/sv2-shares.js). Gavin: "Should we have the pick axe strike and bolts match the actual shares?" And then, that
// no more than three a second can be shown: "But then it wont look accurate?" So the numbers of all beats add up.
const { after, test } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const { createBeats, LAG, GAP } = require('../../danhaus93-solostrike/api/src/share-beat.js');
const { createSv2Shares, difficulty } = require('../../danhaus93-solostrike/api/src/cash/sv2-shares.js');
const { createEngineBridge } = require('../../danhaus93-solostrike/api/src/cash/engine-bridge.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-beat-')); after(() => fs.rmSync(dir, { recursive: true, force: true }));

// a clock of its own: shares are told at the moment they are seen; → the beats, by when they are due
function run(shares) {
  let t = 1e12; const todo = [], out = [], told = []; const add = (at, f) => { todo.push([at, f]); todo.sort((a, b) => a[0] - b[0]); };
  const b = createBeats({ now: () => t, later: (f, ms) => { add(t + ms, f); return 1; }, tell: (l) => { for (const [wait, n, d, best, rented] of l) { out.push({ due: t + wait, n, d, best, rented }); told.push(wait); } } });
  for (const [seen, ...args] of shares) add(1e12 + seen, () => { const [at, d, o = {}] = args; b.share(1e12 + at, d, { ...o, ...(o.from != null ? { from: 1e12 + o.from } : {}) }); });
  while (todo.length) { const [at, f] = todo.shift(); t = Math.max(t, at); f(); } return { out: out.map((x) => ({ ...x, due: Math.round(x.due - 1e12) })), told, b };
}

test('a share now and then: each has a beat of its own, in the rhythm in which they landed', () => {
  const at = [0, 3100, 3900, 9000, 9500], { out, told } = run(at.map((x, i) => [x + [40, 480, 210, 500, 10][i], x, 1000 + i]));
  assert.deepEqual(out.map((b) => b.due), at.map((x) => x + LAG)); assert.deepEqual(out.map((b) => [b.n, b.d, b.best]), at.map((_, i) => [1, 1000 + i, 0]));
  assert.ok(told.every((w) => w >= 700 && w <= 1000), `told in time for the pickaxe to be raised: ${told}`);
});
test('never more than three a second, and none is left out: they share a beat, which has the best one’s difficulty', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, shares = []; let t = 0;
  for (let i = 0; i < 4000; i++) { t += -Math.log(1 - rnd()) * 30; shares.push([t + 500 * rnd(), t, 1000 / Math.max(1e-6, rnd())]); }      // some thirty a second
  const { out } = run(shares); assert.equal(out.reduce((a, b) => a + b.n, 0), 4000);
  for (let i = 1; i < out.length; i++) assert.ok(out[i].due - out[i - 1].due >= GAP - 1, `${out[i].due - out[i - 1].due} ms apart`);
  for (let i = 0, a = 0; i < out.length; i++) { while (a < out.length && out[a].due <= out[i].due - 1000) a++; assert.ok(i - a + 1 <= 3, 'three in a second'); }
  assert.ok(Math.abs(Math.max(...out.map((b) => b.d)) / Math.max(...shares.map((s) => s[2])) - 1) < 1e-4); assert.ok(out.at(-1).due < t + LAG + 3 * GAP, 'and it doesn’t fall behind');
});
test('one that is seen late comes at once, one from before a restart not at all; a new best one says so', () => {
  assert.deepEqual(run([[4000, 1000, 5], [4000, 1010, 9, { best: true }], [5000, -60000, 7], [5000, 5000, NaN], [6000, 6000, -3]]).out.map((b) => [b.due, b.n, b.d, b.best]), [[4030, 2, 9, 1], [5000 + LAG, 1, 0, 0], [6000 + LAG, 1, 0, 0]]);
});
test('a rental’s shares are told as such, beside those of your own miners', () => {
  const { out } = run([[1000, 1000, 5e7, { who: 'x.braiins' }], [1010, 1010, 9000], [1020, 1020, 3e8, { who: 'x.braiins' }], [1030, 1030, 4e6, { who: 'x.mrr' }], [4000, 4000, 8000]]);
  assert.deepEqual(out.map((b) => [b.n, b.d, b.rented]), [[4, 3e8, [['x.braiins', 2, 3e8], ['x.mrr', 1, 4e6]]], [1, 8000, undefined]]);
});
test('where only the number is known they are spread over the time in which they came', () => {
  const { out } = run([[5000, 5000, 0, { n: 5, from: 0 }]]); assert.equal(out.reduce((a, b) => a + b.n, 0), 5);
  assert.deepEqual(out.map((b) => b.due), [2800, 3800, 4800, 5800, 6800].map((x) => Math.max(5030, x)).filter((x, i, a) => a.indexOf(x) === i).map((x, i) => (i ? Math.max(x, 5030 + GAP * i) : x)).slice(0, out.length)); assert.ok(out.length >= 3);
  assert.equal(run([[5000, 5000, 0, { n: 100000, from: 0 }]]).out.reduce((a, b) => a + b.n, 0), 100000); assert.equal(run([[0, 0, 1, { n: 0 }]]).out.length, 0);
});

const hash = (d) => ((0xffffn << 208n) * 1000n / BigInt(Math.round(d * 1000))).toString(16).padStart(64, '0');
const line = (at, d, who = '1, channel_id: 2') => `${new Date(at).toISOString().replace('Z', `${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}Z`)}  INFO pool_sv2::channel_manager::mining_message_handler: SubmitSharesExtended: valid share | downstream_id: ${who}, sequence_number: 7, share_hash: ${hash(d)}, share_work: 65536\n`;
test('Cash: each Stratum V2 share, with its difficulty, from the pool’s own log', () => {
  const file = path.join(dir, 'pool_sv2.log'), seen = []; let t = Date.now(); fs.writeFileSync(file, line(t - 500, 77));
  const s = createSv2Shares({ file, now: () => t, onShare: (at, d, name) => seen.push([at, Math.round(d), name]) }), add = (x) => { fs.appendFileSync(file, x); s.look(); };
  s.look(); assert.equal(seen.length, 0, 'what was there already is no news');
  add(line(t, 4090000)); assert.deepEqual(seen.at(-1), [t, 4090000, '']);
  add(`${line(t + 5, 12).slice(0, 90)}`); assert.equal(seen.length, 1, 'half a line waits'); fs.appendFileSync(file, line(t + 5, 12).slice(90)); s.look(); assert.equal(seen.length, 2);
  add('2026-12-27T00:00:00.000000Z  INFO something else\n' + line(t + 10, 500, '3, channel_id: 1') + line(t + 11, 600)); assert.deepEqual(seen.slice(2).map((x) => x[1]), [500, 600]);
  // whose it is: told by the engine, by the second in which one connection alone had a share
  s.whose('bch.white1', Math.floor(t / 1000)); s.whose('bch.white1', 1); t += 3000; add(line(t, 700, '9, channel_id: 9')); s.whose('bch.avalon', Math.floor(t / 1000)); t += 3000; add(line(t, 800, '9, channel_id: 9')); assert.equal(seen.at(-1)[2], 'bch.avalon');
  // the engine cuts the log short in place: what is left in it was heard before
  const kept = fs.readFileSync(file, 'utf8').split('\n').slice(-3).join('\n'), n = seen.length; fs.writeFileSync(file, kept); s.look(); assert.equal(seen.length, n); t += 1000; add(line(t, 900)); assert.deepEqual(seen.at(-1).slice(0, 2), [t, 900]);
  assert.equal(difficulty('zz'), 0); assert.equal(Math.round(difficulty(hash(1))), 1);
});
test('Cash: no share has two beats, also when the engine has counted it before its line was read; without a log the count has to do', () => {
  const file = path.join(dir, 'pause.log'), beats = []; let t = Date.now(), soon = []; fs.writeFileSync(file, '');
  const make = (file_) => createSv2Shares({ file: file_, now: () => t, later: (f, ms) => soon.push([t + ms, f]), onShare: (at, d) => beats.push(Math.round(d)) }), wait = (ms) => { t += ms; const due = soon.filter(([at]) => at <= t); soon = soon.filter(([at]) => at > t); for (const [, f] of due) f(); };
  const s = make(file), count = (s_, from) => s_.counted(from, () => beats.push('counted')); s.look();
  // a slow miner: a share after two minutes. Its line is there, and nobody has looked yet
  t += 120e3; fs.appendFileSync(file, line(t, 500)); count(s, t - 5000); wait(2000); assert.deepEqual(beats, [500]);
  // the count is here, and the line comes half a second after it
  t += 120e3; count(s, t - 5000); wait(500); fs.appendFileSync(file, line(t, 600)); wait(500); wait(5000); s.look(); assert.deepEqual(beats, [500, 600]);
  // the engine's count is up to a quarter of a minute behind the log
  t += 15000; count(s, t - 5000); wait(2000); assert.deepEqual(beats, [500, 600]); assert.equal(soon.length, 0);
  // the log falls silent, or there is none: the count has to do, once for each time it is told
  t += 300e3; count(s, t - 5000); wait(2000); assert.deepEqual(beats, [500, 600, 'counted']); const gone = make(path.join(dir, 'none.log')); gone.look(); count(gone, t - 5000); wait(2000); count(gone, t - 5000); wait(2000); assert.deepEqual(beats.slice(3), ['counted', 'counted']);
});
test('Cash: if that log says nothing, the engine’s count has to do', async () => {
  let a = 100; const counted = [], last = [];
  const b = createEngineBridge({ url: 'http://x', fetchImpl: async () => ({ ok: true, json: async () => ({ workerList: [{ name: 'white1', proto: 'SV2', accepted: a, last: Math.floor(Date.now() / 1000) - 2, hs: {} }] }) }), onCount: (n, from, to) => counted.push([n, to >= from]), onLast: (k, s) => last.push([k, Math.round(Date.now() / 1000 - s)]) });
  await b.poll(); a += 4; await b.poll(); await b.poll(); a = 2; await b.poll(); assert.deepEqual(counted, [[4, true]]);
  b.apply({ workers: {}, shares: {}, shareCounters: {} }, { address: 'bitcoincash:q' }); assert.equal(last[0][0], 'bitcoincash:q.white1'); assert.ok(last[0][1] >= 1 && last[0][1] <= 4);
});
