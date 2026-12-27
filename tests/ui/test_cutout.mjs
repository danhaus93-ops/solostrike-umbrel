// The miner cut out of its photo (3.9.52: danhaus93-solostrike/ui/src/cutout.js): that the cut found is the cheapest
// there is, tried against every possible one on small grids, and that a thing in front of a room comes out whole, with
// clean edges and nothing of the room, and in a moment.
// Run: node --test tests/ui/test_cutout.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const { cheapestCut, cutOut } = await import(new URL('../../danhaus93-solostrike/ui/src/cutout.js', import.meta.url));
const rnd = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const DX = [1, -1, 0, 0, 1, -1, -1, 1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

test('the cut is the cheapest one: against every possible one, on 300 small grids', () => {
  const W = 4, H = 3, n = W * H;
  for (let k = 0; k < 300; k++) {
    const r = rnd(k + 1), use = k % 3 === 0 ? Uint8Array.from({ length: n }, () => (r() < 0.8 ? 1 : 0)) : null, ends = Float32Array.from({ length: n }, () => (r() < 0.25 ? 0 : Math.round((r() - 0.5) * 40))), caps = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) for (let d = 0; d < 8; d++) { const x = i % W + DX[d], y = (i / W | 0) + DY[d]; if (x >= 0 && y >= 0 && x < W && y < H && r() < 0.8) caps[i * 8 + d] = Math.round(r() * 12); }
    const inUse = (i) => !use || use[i];
    const price = (at) => { let p = 0; for (let i = 0; i < n; i++) if (inUse(i)) { if (at(i)) p += Math.max(0, -ends0[i]); else p += Math.max(0, ends0[i]); if (at(i)) for (let d = 0; d < 8; d++) { const x = i % W + DX[d], y = (i / W | 0) + DY[d], j = y * W + x; if (x >= 0 && y >= 0 && x < W && y < H && inUse(j) && !at(j)) p += caps0[i * 8 + d]; } } return p; };
    const ends0 = ends.slice(), caps0 = caps.slice(), got = cheapestCut(W, H, ends, caps, use); let best = Infinity;
    for (let m = 0; m < 1 << n; m++) best = Math.min(best, price((i) => (m >> i) & 1));
    assert.ok(Math.abs(price((i) => got[i]) - best) < 1e-3, `grid ${k}: ${price((i) => got[i])}, the cheapest is ${best}`);
  }
});

// a room (a wall and a table, uneven, noisy) and a thing in it: a body, a leg, a hole one sees the room through
function photo(side, thing, seed = 3, room = [[196, 186, 172], [104, 72, 46]]) {
  const r = rnd(seed), d = new Uint8ClampedArray(side * side * 4), is = new Uint8Array(side * side);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const i = y * side + x, t = thing(x / side, y / side), base = t || (y < side * 0.66 ? room[0].map((v) => v - (x / side) * 26) : room[1].map((v) => v + 12 * Math.sin(y / 5 + 2 * Math.sin(x / 40)))); if (t) is[i] = 1; for (let c = 0; c < 3; c++) d[i * 4 + c] = base[c] + (r() - 0.5) * 16; d[i * 4 + 3] = 255; }
  return { d, is };
}
const same = (d, is) => { let a = 0, b = 0; for (let i = 0; i < is.length; i++) { const v = d[i * 4 + 3] / 255; a += Math.min(v, is[i]); b += Math.max(v, is[i]); } return a / b; };
const miner = (x, y) => (x > 0.3 && x < 0.72 && y > 0.18 && y < 0.7 ? (Math.hypot(x - 0.51, y - 0.46) < 0.15 ? [22, 23, 26] : [236, 120, 24]) : x > 0.36 && x < 0.46 && y >= 0.7 && y < 0.84 ? [214, 100, 18] : null);

test('a miner on a table comes out whole, without the room, in a moment', () => {
  const { d, is } = photo(480, miner), t = Date.now(), share = cutOut(d, 480), ms = Date.now() - t;
  assert.ok(same(d, is) > 0.97, 'like the thing itself: ' + same(d, is).toFixed(3)); assert.ok(Math.abs(share - is.reduce((a, b) => a + b, 0) / is.length) < 0.02, String(share)); assert.ok(ms < 8000, ms + ' ms');
  for (const i of [0, 479, 479 * 480, 480 * 480 - 1, 240, 240 * 480]) assert.equal(d[i * 4 + 3], 0, 'the edge is the room');
  // nothing of the wall's color is left along the cut
  let rim = 0, pale = 0; for (let i = 0; i < is.length; i++) if (d[i * 4 + 3] > 90 && d[i * 4 + 3] < 250) { rim++; if (d[i * 4 + 2] > 120) pale++; } assert.ok(rim > 500 && pale / rim < 0.02, `${pale} of ${rim}`);
});

test('a dark one in a dark room, and what is no miner at all', () => {
  const dark = photo(480, (x, y) => (Math.abs(x - 0.5) < 0.26 && Math.abs(y - 0.5) < 0.2 ? [66, 70, 80] : null), 5, [[30, 32, 37], [22, 23, 27]]); cutOut(dark.d, 480); assert.ok(same(dark.d, dark.is) > 0.95, same(dark.d, dark.is).toFixed(3));
  // an empty wall, one color, noise: no crash, and an answer the dashboard can tell from a miner or shows beside the photo
  for (const make of [() => [128, 128, 128], () => [255, 255, 255], (r) => [r() * 255, r() * 255, r() * 255], (r) => [180 + r() * 9, 170 + r() * 9, 160 + r() * 9]]) { const r = rnd(9), d = new Uint8ClampedArray(480 * 480 * 4); for (let i = 0; i < 480 * 480; i++) { const c = make(r); d.set([c[0], c[1], c[2], 255], i * 4); } const share = cutOut(d, 480); assert.ok(share >= 0 && share <= 1, String(share)); }
});
