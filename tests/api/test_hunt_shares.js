'use strict';
// The shares that LoneStrike's Nonce Field and Hash Ticker are made of (3.9.55; api/src/hunt-shares.js, and the nonce and the
// hash that go out with each beat, share-beat.js). Gavin: "Everything needs to be accurate, real and functional!"
const { test } = require('node:test'), assert = require('node:assert/strict');
const { createHuntShares, detailOf, startOf, strength, lifeOf, MOST } = require('../../danhaus93-solostrike/api/src/hunt-shares.js');
const { createBeats, LAG } = require('../../danhaus93-solostrike/api/src/share-beat.js');

const ONE = 0xffffn << 208n, hex = (n) => n.toString(16).padStart(64, '0'), turned = (h) => h.match(/../g).reverse().join('');
const difficulty = (hash) => Number((ONE * 10n ** 12n) / BigInt(`0x${hash}`)) / 1e12;
// a block of the real chain: height 125,552, with the nonce and the hash that everyone can look up
const REAL = { nonce: '9546a142', hash: '00000000000000001e8d6829a8a21adc5d38d0a473b144b6765798e61f98bd1d' };
const line = (hash, nonce, more = {}) => ({ workername: 'bc1q.rig', sdiff: difficulty(hash), nonce, hash, result: true, ...more });

test('a share’s nonce and hash are those of the engine’s log, digit for digit', () => {
  assert.deepEqual(detailOf(line(REAL.hash, REAL.nonce)), [0x9546a142, REAL.hash.slice(0, 28)]);
  assert.deepEqual(detailOf(line(turned(REAL.hash), REAL.nonce, { sdiff: difficulty(REAL.hash) })), [0x9546a142, REAL.hash.slice(0, 28)], 'written the other way round, it is turned');
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) {
    const h = hex(BigInt(`0x${Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(rnd() * 16)]).join('')}`) >> BigInt(Math.floor(28 + rnd() * 60))), d = difficulty(h), n = Math.floor(rnd() * 2 ** 32);
    assert.deepEqual(detailOf(line(h, n.toString(16).padStart(8, '0'), { sdiff: d })), [n, h.slice(0, 28)]);
    assert.ok(Math.abs(Number(`0x${startOf(d)}`) / Number(`0x${h.slice(0, 28)}`) - 1) < 1e-9, 'and a difficulty tells what its hash begins with');
  }
});
test('where the log doesn’t say, or what it says can’t be, only what is certain is told', () => {
  const d = difficulty(REAL.hash), sure = `${REAL.hash.slice(0, 20)}`;      // the zeros and five digits, less one that the difficulty can't tell
  for (const hash of [undefined, '', 'ab'.repeat(32), 'xyz', '0'.repeat(64)]) { const [n, h] = detailOf({ sdiff: d, nonce: REAL.nonce, hash }); assert.equal(n, 0x9546a142); assert.ok(h.length <= 21 && h.startsWith(sure), `${hash}: ${h}`); }
  assert.deepEqual(detailOf({ sdiff: d, nonce: 'nope', hash: REAL.hash }), [null, REAL.hash.slice(0, 28)]);
  assert.equal(detailOf({ nonce: '' }), null); assert.equal(detailOf(null), null); assert.deepEqual(detailOf({ nonce: '0000000a' }), [10, '']);
});
test('a beat goes out with the nonce, the hash and the miner of its best share', () => {
  let t = 1e12; const todo = [], told = [], add = (at, f) => { todo.push([at, f]); todo.sort((a, b) => a[0] - b[0]); };
  const b = createBeats({ now: () => t, later: (f, ms) => { add(t + ms, f); return 1; }, tell: (l) => told.push(...l) });
  const x = (n) => [n, `000${n}`, `rig${n}`];
  for (const [at, d, o] of [[0, 500, { x: x(1) }], [20, 9000, { x: x(2) }], [40, 70, { x: x(3), who: 'bc1q.braiins' }], [3000, 80, { x: x(4) }], [6000, 90, {}], [9000, 0, { n: 3, from: 1e12 + 8990, x: x(5) }]]) add(1e12 + at, () => b.share(1e12 + at, d, o));
  while (todo.length) { const [at, f] = todo.shift(); t = Math.max(t, at); f(); }
  assert.deepEqual(told[0].slice(1), [3, 9000, 0, [['bc1q.braiins', 1, 70]], x(2)], 'three in one: the best one’s'); assert.deepEqual(told[1].slice(1), [1, 80, 0, 0, x(4)], 'no rental: a 0 in its place');
  assert.deepEqual(told[2].slice(1), [1, 90, 0], 'the log said nothing'); assert.ok(told.slice(3).every((o) => o.length === 4), 'nor of shares that were only counted');
  assert.ok(LAG > 0);
});
test('they are kept for as long as they are good for, and handed over with whose they are', () => {
  let t = 1e12; const hr = 1.2e12, s = createHuntShares({ now: () => t, hashrate: () => hr }), at = (secs) => (secs * hr) / 2 ** 32;      // a share as good as this pool finds in so many seconds
  s.told([[0, 1, at(2), 0, 0, [1, '0001', 'a.rig']], [350, 4, at(60), 0, [['a.rent', 1, 5]], [2, '0002', 'a.rent']], [700, 1, at(3600), 0, 0, [3, '0003', 'a.rig']], [1050, 1, at(5), 1, 0, [4, '0004', 'b.rig']], [1400, 1, 7, 0]]);
  const got = s.all(); assert.deepEqual(got.names, ['a.rig', 'a.rent', 'b.rig']); assert.deepEqual(got.shares.map((x) => [x[0] - t, x[2], x[3], x[4], x[6]]), [[0, 1, '0001', 0, 0], [350, 2, '0002', 1, 0], [700, 3, '0003', 0, 0], [1050, 4, '0004', 2, 1]]);
  assert.deepEqual(got.shares.map((x) => Math.round(x[5] * 100)), [0, 42, 100, 100]);
  const left = (mins) => { t = 1e12 + mins * 60e3; return s.all().shares.map((x) => x[2]); };
  assert.deepEqual(left(9), [1, 2, 3, 4]); assert.deepEqual(left(11), [2, 3, 4], 'an ordinary one for ten minutes'); assert.deepEqual(left(100), [3, 4]); assert.deepEqual(left(23 * 60), [3, 4], 'a great one for a day'); assert.deepEqual(left(24 * 60 + 1), []);
  assert.deepEqual([lifeOf(0), lifeOf(1), lifeOf(9), strength(9, true, 0), strength(9, false, 0), strength(0, false, 1e12)], [600e3, 86400e3, 86400e3, 1, 0, 0]);
});
test('never more than a page can show: those with the least time left go first', () => {
  let t = 1e12; const hr = 70e15, s = createHuntShares({ now: () => t, hashrate: () => hr }); for (let i = 0; i < 3000; i++) { t += 340; s.told([[0, 9, i % 100 ? 1e6 : (3600 * hr) / 2 ** 32, 0, 0, [i, 'ff', 'a.rent']]]); }
  const got = s.all().shares; assert.equal(got.length, MOST); assert.equal(got.filter((x) => x[2] % 100 === 0).length, 30, 'all the great ones'); assert.equal(got.at(-1)[2], 2999); assert.ok(got.every((x, i) => !i || x[0] >= got[i - 1][0]), 'in the order in which they came');
  assert.ok(JSON.stringify(s.all()).length < 60000, `${JSON.stringify(s.all()).length} bytes`);
});
test('they come back after a restart, and what isn’t one doesn’t', () => {
  let t = 1e12; const a = createHuntShares({ now: () => t, hashrate: () => 1e12 }), b = createHuntShares({ now: () => t, hashrate: () => 1e12 }); a.told([[0, 1, 1000, 0, 0, [7, '00ab', 'a.rig']], [0, 1, 5e9, 1, 0, [null, '00cd', 'b.rig']]]);
  const saved = JSON.parse(JSON.stringify(a.save())); t += 30e3; b.told([[0, 1, 2000, 0, 0, [8, '00ef', 'b.rig']]]); b.load(saved); assert.deepEqual(b.all().shares.map((x) => [x[2], x[3], b.all().names[x[4]]]), [[7, '00ab', 'a.rig'], [null, '00cd', 'b.rig'], [8, '00ef', 'b.rig']]);
  for (const bad of [null, {}, { names: 1, shares: [] }, { names: ['a'], shares: [null, [1], [t, 5, 'x', 'ff', 0, 0, 0], [t, 5, 1, 5, 0, 0, 0], [t, 5, 1, 'ff', 3, 0, 0], [t + 9e6, 5, 1, 'ff', 0, 0, 0]] }]) b.load(bad);
  assert.equal(b.all().shares.length, 3);
});
