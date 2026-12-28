// How high Firepower's line stands (ui/src/fire-scale.js, 3.9.54). Gavin, his 1.19 TH/s along the floor under
// "Peak 416 TH/s", days after a rental: "I think it shouldn't be flat!"
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawnAt, fadeOut, fireScale } from '../../danhaus93-solostrike/ui/src/fire-scale.js';
import { dayLine } from '../../danhaus93-solostrike/ui/src/wall.js';

const home = (n, hr = 1.2) => Array.from({ length: n }, (_, i) => hr * (1 + 0.06 * Math.sin(i / 7)));
const near = (a, b, d = 0.01) => assert.ok(Math.abs(a - b) <= d * Math.abs(b), `${a}, not ${b}`);

test('without a rental in it: as high as its highest point, and that is the peak', () => {
  const v = home(60), s = fireScale(v, 1.2); assert.deepEqual([s.top, s.peak, s.over], [Math.max(...v), Math.max(...v), []]); assert.equal(fadeOut(s), null); assert.equal(drawnAt(1.25, s), 1.25);
  // a second miner, a miner that is off for a while, a pool that is new and one that has nothing
  for (const [w, usual] of [[[...home(30), ...home(30, 3)], 1.2], [[...home(30), ...home(10, 0.2), ...home(20)], 1.2], [home(60, 900), 0], [[], 1.2], [[1, 2], 1], [[0, 0, 0, 0, 0, 0], 0]]) assert.deepEqual([fireScale(w, usual).over.length, fireScale(w, usual).top], [0, Math.max(0, ...w)]);
});
test('a rental is a tower: your own miners set the height, and it says how high it went', () => {
  const v = [...home(100), 300, 9000, ...Array(20).fill(70500), 9000, 40, 3, ...home(60)], s = fireScale(v, 1.2);
  near(s.top, 1.27); assert.equal(s.peak, 70500); assert.deepEqual(s.over, [{ from: 100, to: 124, peak: 70500 }]); assert.ok(s.top / (s.top * s.room) > 0.5 && s.top / (s.top * s.room) < 0.65);
  assert.ok(drawnAt(70500, s) > s.top * s.room && drawnAt(70500, s) < s.top * s.room * 1.2, 'a little out of the picture'); assert.equal(drawnAt(1.2, s), 1.2); assert.match(fadeOut(s, 18).maskImage, /18px/);
});
test('two rentals are two towers; a short break in one is not', () => {
  const v = [...home(300), ...Array(40).fill(12400), 1.2, 1.2, 1.2, ...Array(10).fill(12000), ...home(200), ...Array(30).fill(70500), ...home(400)], s = fireScale(v, 1.2);
  assert.deepEqual(s.over.map((o) => o.peak), [12400, 70500]); assert.equal(s.peak, 70500);
});
test('while one mines, everything is to scale; and when it was nearly all there is', () => {
  assert.deepEqual(fireScale([...home(40), ...Array(20).fill(70500)], 1.2).over, []);
  assert.deepEqual(fireScale([...Array(90).fill(70500), ...home(5)], 1.2).over, []);
});
test('the line on the wall, too', () => {
  const now = Date.UTC(2026, 11, 27, 12), hist = Array.from({ length: 1440 }, (_, i) => ({ ts: now - (1439 - i) * 60e3, hr: i > 600 && i < 720 ? 70500 : 1.2 * (1 + 0.06 * Math.sin(i / 40)) }));
  const flat = dayLine(hist, 144, now), good = dayLine(hist, 144, now, 1.2), ends = (v) => [...v.slice(0, 55), ...v.slice(80)];
  assert.ok(ends(flat).every((x) => x > 0.1 && x < 0.5) && flat[65] > 0.6, 'where nobody knows what is usual: a level of its own for each'); assert.ok(Math.max(...ends(good)) > 0.9 && Math.max(...ends(good)) <= 1 && Math.min(...good) >= 0 && good[65] > 1.2);
});

// Gavin, Dec 27, his S19 beside the Bitaxe for half an hour: "Why is the average line just about gone in wall mode now?"
test('a big miner beside a small one: neither level is gone from the wall', () => {
  const now = Date.UTC(2026, 11, 28, 0, 13), at = (i) => now - (1439 - i) * 60e3, small = (i) => 1.2e12 * (1 + 0.1 * Math.sin(i / 23)), hist = Array.from({ length: 1440 }, (_, i) => ({ ts: at(i), hr: i < 1400 ? small(i) : 1.2e12 + 36e12 * Math.min(1, (i - 1399) / 18) * (1 + 0.12 * Math.sin(i / 3)) }));
  const v = dayLine(hist, 144, now, 1.2e12), before = v.slice(0, 139); assert.ok(v.every((x) => x >= 0 && x <= 1));
  assert.ok(Math.min(...before) > 0.15 && Math.max(...before) < 0.5, `the day before it: ${Math.min(...before)} to ${Math.max(...before)}`); assert.ok(Math.max(...before) - Math.min(...before) > 0.1, 'and its ups and downs can be seen');
  assert.ok(v[143] > 0.65, `the big one stands higher: ${v[143]}`);
  // hours later, and once it is off again
  const later = dayLine(Array.from({ length: 1440 }, (_, i) => ({ ts: at(i), hr: i < 700 ? small(i) : 43e12 * (1 + 0.05 * Math.sin(i / 9)) })), 144, now, 1.2e12); assert.ok(Math.min(...later.slice(0, 69)) > 0.15 && Math.min(...later.slice(72)) > 0.7);
  const off = dayLine(Array.from({ length: 1440 }, (_, i) => ({ ts: at(i), hr: i < 1200 ? 43e12 * (1 + 0.05 * Math.sin(i / 9)) : small(i) })), 144, now, 43e12); assert.ok(Math.min(...off.slice(121)) > 0.15 && Math.min(...off.slice(0, 119)) > 0.7);
  // a rental that mines now; a pool that stood still, which is at the bottom; and a second miner of the same kind, which is to scale as ever
  const rent = dayLine(Array.from({ length: 1440 }, (_, i) => ({ ts: at(i), hr: i < 1300 ? small(i) : 70.5e15 })), 144, now, 1.2e12); assert.ok(Math.min(...rent.slice(0, 129)) > 0.15 && rent[143] > 0.7);
  const still = dayLine(Array.from({ length: 1440 }, (_, i) => ({ ts: at(i), hr: i < 200 ? 0 : i < 1200 ? small(i) : 43e12 })), 144, now, 1.2e12); assert.equal(still[5], 0); assert.ok(still[60] > 0.15);
  const two = dayLine(Array.from({ length: 1440 }, (_, i) => ({ ts: at(i), hr: small(i) * (i < 720 ? 1 : 2) })), 144, now, 1.2e12); assert.ok(Math.max(...two) > 0.99);
});
