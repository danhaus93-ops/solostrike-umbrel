// Things in the round on Pulse's deck (decks.js): safes, a bank, stacks of cash. The deck is
// seen in parallel, so every flat side of a box is a parallelogram on the screen, and a canvas
// draws a side's painting into one exactly. That gives solid things that turn with the floor
// under a finger, for the price of a few paintings made once.
export const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
// a painting made when it is first needed, one for each k
export const once = (make) => { const got = {}; return (k = 0) => got[k] || (got[k] = make(k)); };
export const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

// How something that stands at x, z on a floor of height y is seen. turn: the way its front
// faces on the floor; scale: how large it is drawn
export function stand(E, x, z, y, turn, scale = 1) {
  const c = E.ctx, cs = E.cs, f = E.at(x, z, y), u = E.unit() * E.near(f.z) * scale;
  // from its middle on the floor: a along the floor (world), h up; as a point, and as a way
  const V = (a, b, h = 0) => [(a * cs.c - b * cs.s) * u, ((a * cs.s + b * cs.c) * cs.p - h * cs.h) * u], P = (a, b, h = 0) => { const v = V(a, b, h); return [f.x + v[0], f.y + v[1]]; };
  const toUs = (v) => v[0] * cs.s + v[1] * cs.c, right = (v) => v[0] * cs.c - v[1] * cs.s, neg = (v) => [-v[0], -v[1]];
  const F = [Math.cos(turn), Math.sin(turn)], N = toUs(F) >= 0 ? F : neg(F);          // its front, or its back, whichever we see
  let R = [-N[1], N[0]]; if (right(R) < 0) R = neg(R);                                    // along that side, to the right
  const Q = toUs(R) >= 0 ? R : neg(R), D = right(N) >= 0 ? N : neg(N);                      // the other side we see, and along it to the right
  // how much light a wall that faces n gets: from the upper left, before it
  const lit = (n) => { const a = right(n), b = toUs(n); return 0.52 + 0.66 * (-0.5 * a - 0.5 * b * cs.p + 0.68 * b * cs.h); };
  return {
    E, c, cs, f, u, V, P, N, R, Q, D, F, right, toUs, lit, back: N !== F,
    // a point r to the right along the front, n out of the middle towards it, h up
    at: (r, n, h) => P(R[0] * r + N[0] * n, R[1] * r + N[1] * n, h),
    way: (r, n, h) => V(R[0] * r + N[0] * n, R[1] * r + N[1] * n, h),
  };
}
// a painting into the parallelogram at o, along a and down b; shade: 1 full light, less is darker
export function pane(v, im, o, a, b, shade = 1, over = null) {
  const c = v.c, small = v.E.sized(im, Math.max(Math.hypot(b[0], b[1]), Math.hypot(a[0], a[1]) * (im.height / im.width), 1) * v.E.D), w = small.width, h = small.height;
  c.save(); c.transform(a[0] / w, a[1] / w, b[0] / h, b[1] / h, o[0], o[1]); c.drawImage(small, 0, 0, w, h);
  if (over) over(c, w, h);
  if (shade < 1) { c.fillStyle = `rgba(1,7,4,${((1 - shade) * 0.92).toFixed(3)})`; c.fillRect(0, 0, w, h); }
  c.restore();
}
export const poly = (c, pts, fill, line, w = 1) => { c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (line) { c.strokeStyle = line; c.lineWidth = w; c.lineJoin = 'round'; c.stroke(); } };
// A box: w along its front, d deep, from h0 up to h1; r, n: where its middle is, from the
// thing's. T: { front, side, top } paintings (one left out is not drawn); dark: what is under
// them, so that no light comes through where two sides meet; ink: lines round its edges
export function box(v, { w, d, h0, h1, r = 0, n = 0, T, dark = '#0a100d', ink = null, line = 1, shade = true, top = 0.98, over = null }) {
  const c = v.c, hw = w / 2, hd = d / 2, q = v.Q[0] === v.R[0] && v.Q[1] === v.R[1] ? 1 : -1, e = v.D[0] === v.N[0] && v.D[1] === v.N[1] ? 1 : -1, H = v.V(0, 0, -(h1 - h0)), W = v.way(w, 0, 0), at = (a, b, h) => v.at(r + a, n + b, h);
  if (dark) poly(c, [at(-hw, hd, h0), at(hw, hd, h0), at(q * hw, -hd, h0), at(q * hw, -hd, h1), at(-q * hw, -hd, h1), at(-hw, hd, h1), at(-hw, hd, h0)].slice(0, 6), dark);
  if (T.side && Math.abs(v.right(v.N)) > 0.015) pane(v, T.side, at(q * hw, -e * hd, h1), v.way(0, e * d, 0), H, shade ? v.lit(v.Q) : 1, over && ((k, x, y) => over(k, x, y, v.right(v.Q))));
  if (T.front) pane(v, T.front, at(-hw, hd, h1), W, H, shade ? v.lit(v.N) : 1, over && ((k, x, y) => over(k, x, y, v.right(v.N))));
  if (T.top) pane(v, T.top, at(-hw, -hd, h1), W, v.way(0, d, 0), shade ? top : 1);
  if (ink) { c.strokeStyle = ink; c.lineWidth = line; c.lineJoin = 'round'; c.beginPath(); const go = (pts) => pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); go([at(-hw, hd, h0), at(hw, hd, h0), at(hw, hd, h1), at(-hw, hd, h1), at(-hw, hd, h0)]); go([at(q * hw, hd, h0), at(q * hw, -hd, h0), at(q * hw, -hd, h1), at(q * hw, hd, h1)]); go([at(-hw, hd, h1), at(-hw, -hd, h1), at(hw, -hd, h1), at(hw, hd, h1)]); c.stroke(); }
}
// an upright round pipe from h0 to h1 at r, n; cols: its light from left to right
export function pipe(v, { r = 0, n = 0, h0, h1, rad, cols, mouth = null }) {
  const c = v.c, a = v.at(r, n, h0), b = v.at(r, n, h1), q = rad * v.u, p = v.cs.p, g = c.createLinearGradient(a[0] - q, 0, a[0] + q, 0); cols.forEach(([s, k]) => g.addColorStop(s, k));
  c.fillStyle = g; c.beginPath(); c.ellipse(a[0], a[1], q, q * p, 0, 0, Math.PI); c.lineTo(b[0] - q, b[1]); c.ellipse(b[0], b[1], q, q * p, 0, Math.PI, 0); c.closePath(); c.fill();
  if (mouth) { c.fillStyle = mouth; c.beginPath(); c.ellipse(b[0], b[1], q * 0.84, q * 0.84 * p, 0, 0, Math.PI * 2); c.fill(); }
  return b;
}
export const BRASS_PIPE = [[0, '#3b2609'], [0.22, '#a87a30'], [0.42, '#fbe6ae'], [0.62, '#b98a3c'], [1, '#3b2609']];
export const brassOf = (c, x0, y0, x1, y1) => { const g = c.createLinearGradient(x0, y0, x1, y1); for (const [q, v] of [[0, '#fdeab6'], [0.28, '#c79a4b'], [0.5, '#f3d690'], [0.74, '#8a6326'], [1, '#d9b266']]) g.addColorStop(q, v); return g; };
