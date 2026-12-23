// The Vault's pools (decks.js): square bank safes in the round, not pictures of them. Gavin,
// of the round ones that stood here first: "Should we have tesla coils again???"
//
// Every flat side is a painting laid into its parallelogram (solid.js says why that is exact),
// so a safe turns with the floor under a finger, its door, its dial and its wheel standing out
// from it. It has a door in front and one behind: there is no dull side to see. When a share
// comes from it its wheel turns and light shows round its door, and no more than that: "the
// vaults flicker and go transparent at times" was a light thrown over the whole of it.
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
const once = (make) => { const got = {}; return (k) => got[k] || (got[k] = make(k)); };

// 0: brushed steel (your own), 1: green enamel, 2: black enamel; all with brass
const COAT = [
  { hi: '#e6eeea', mid: '#98a49e', lo: '#4c5752', line: '#8a6326', gloss: 0.5, steel: true },
  { hi: '#2f7f5a', mid: '#17543a', lo: '#0a2c1e', line: '#e3b75f', gloss: 0.3 },
  { hi: '#4a554f', mid: '#232b27', lo: '#0c110f', line: '#e3b75f', gloss: 0.34 },
];
const brassOf = (c, x0, y0, x1, y1) => { const g = c.createLinearGradient(x0, y0, x1, y1); for (const [q, v] of [[0, '#fdeab6'], [0.28, '#c79a4b'], [0.5, '#f3d690'], [0.74, '#8a6326'], [1, '#d9b266']]) g.addColorStop(q, v); return g; };
// a painted sheet of metal w x h: its coat, fallen light, the marks of the brush
function sheet(k, w, h, r = 6) {
  const K = COAT[k], cv = canvasOf(w, h), c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, w * 0.35, h);
  g.addColorStop(0, K.hi); g.addColorStop(0.35, K.mid); g.addColorStop(1, K.lo); c.beginPath(); c.roundRect ? c.roundRect(0, 0, w, h, r) : c.rect(0, 0, w, h); c.fillStyle = g; c.fill(); c.save(); c.clip();
  let s = 7 + k; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < h * (K.steel ? 1.5 : 0.35); i++) { c.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.02 + rnd() * (K.steel ? 0.08 : 0.03)})` : `rgba(0,0,0,${0.02 + rnd() * (K.steel ? 0.08 : 0.04)})`; c.fillRect(rnd() * w * 0.5 - 10, rnd() * h, w * (0.3 + rnd()), 0.6 + rnd() * 1.2); }
  c.restore(); return [cv, c];
}
const edge = (c, x, y, w, h, up, a = 0.6, t = 3) => { c.lineWidth = t; c.strokeStyle = up ? `rgba(255,255,255,${a * 0.62})` : `rgba(0,0,0,${a})`; c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y); c.lineTo(x + w, y); c.stroke(); c.strokeStyle = up ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.5})`; c.beginPath(); c.moveTo(x + w, y); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.stroke(); };
// a gold line round a panel, stepped at its corners as the 1930s had them
const stepped = (c, x, y, w, h, s, lw, v) => { c.lineWidth = lw; c.strokeStyle = v; c.lineJoin = 'miter'; c.beginPath(); c.moveTo(x + 2 * s, y); c.lineTo(x + w - 2 * s, y); c.lineTo(x + w - 2 * s, y + s); c.lineTo(x + w - s, y + s); c.lineTo(x + w - s, y + 2 * s); c.lineTo(x + w, y + 2 * s); c.lineTo(x + w, y + h - 2 * s); c.lineTo(x + w - s, y + h - 2 * s); c.lineTo(x + w - s, y + h - s); c.lineTo(x + w - 2 * s, y + h - s); c.lineTo(x + w - 2 * s, y + h); c.lineTo(x + 2 * s, y + h); c.lineTo(x + 2 * s, y + h - s); c.lineTo(x + s, y + h - s); c.lineTo(x + s, y + h - 2 * s); c.lineTo(x, y + h - 2 * s); c.lineTo(x, y + 2 * s); c.lineTo(x + s, y + 2 * s); c.lineTo(x + s, y + s); c.lineTo(x + 2 * s, y + s); c.closePath(); c.stroke(); };
const FW = 380, FH = 540, SW = 330;
const corners = (c, w, h, l) => { for (const [x, y, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) { c.save(); c.translate(x, y); c.scale(sx, sy); c.beginPath(); c.moveTo(0, 0); c.lineTo(l, 0); c.lineTo(l * 0.86, l * 0.26); c.lineTo(l * 0.26, l * 0.26); c.lineTo(l * 0.26, l * 0.86); c.lineTo(0, l); c.closePath(); c.fillStyle = brassOf(c, 0, 0, l, l); c.fill(); c.strokeStyle = 'rgba(30,18,4,.85)'; c.lineWidth = 2; c.stroke(); c.fillStyle = 'rgba(50,30,6,.8)'; for (const [a, b] of [[l * 0.13, l * 0.13], [l * 0.7, l * 0.12], [l * 0.12, l * 0.7]]) { c.beginPath(); c.arc(a, b, l * 0.05, 0, 7); c.fill(); } c.restore(); } };
const front = once((k) => {
  const [cv, c] = sheet(k, FW, FH); edge(c, 2, 2, FW - 4, FH - 4, true, 0.55, 4);
  c.fillStyle = 'rgba(0,0,0,.82)'; c.fillRect(34, 40, FW - 68, FH - 84); edge(c, 33, 39, FW - 66, FH - 82, false, 0.7, 3); corners(c, FW, FH, 62); return cv;
});
const DW = 296, DH = 440;
const door = once((k) => {
  const K = COAT[k], [cv, c] = sheet(k, DW, DH, 4); edge(c, 2, 2, DW - 4, DH - 4, true, 0.7, 4);
  const line = K.steel ? brassOf(c, 0, 0, DW, DH) : K.line; stepped(c, 20, 20, DW - 40, DH - 40, 13, 4.2, line); stepped(c, 31, 31, DW - 62, DH - 62, 13, 1.6, line);
  // its name plate, blank, with a fan over it
  c.fillStyle = brassOf(c, DW / 2 - 50, 0, DW / 2 + 50, 40); c.beginPath(); c.rect(DW / 2 - 46, 48, 92, 24); c.fill(); c.strokeStyle = 'rgba(40,24,4,.9)'; c.lineWidth = 1.6; c.stroke();
  // its lower panel: a sunburst pressed into the metal
  c.save(); c.translate(DW / 2, DH - 44); for (let i = -5; i <= 5; i++) { c.save(); c.rotate(i * 0.235); c.fillStyle = i % 2 ? line : 'rgba(0,0,0,.35)'; c.beginPath(); c.moveTo(-1.6, -12); c.lineTo(-4.4, -66 + Math.abs(i) * 4); c.lineTo(4.4, -66 + Math.abs(i) * 4); c.lineTo(1.6, -12); c.closePath(); c.globalAlpha = 0.85; c.fill(); c.restore(); } c.restore();
  return cv;
});
const side = once((k) => {
  const K = COAT[k], [cv, c] = sheet(k, SW, FH); edge(c, 2, 2, SW - 4, FH - 4, true, 0.55, 4); const line = K.steel ? brassOf(c, 0, 0, SW, FH) : K.line;
  c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(44, 50, SW - 88, FH - 100); edge(c, 44, 50, SW - 88, FH - 100, false, 0.5, 3); stepped(c, 58, 64, SW - 116, FH - 128, 13, 3.4, line); stepped(c, 68, 74, SW - 136, FH - 148, 13, 1.4, line); corners(c, SW, FH, 62);
  c.fillStyle = brassOf(c, 0, 0, 12, 12); for (let y = 92; y < FH - 70; y += 46) for (const x of [22, SW - 22]) { c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); } return cv;
});
const lid = once((k) => { const [cv, c] = sheet(k, FW, SW); edge(c, 2, 2, FW - 4, SW - 4, true, 0.6, 4); stepped(c, 40, 40, FW - 80, SW - 80, 13, 3.2, COAT[k].steel ? brassOf(c, 0, 0, FW, SW) : COAT[k].line); return cv; });

// Safes stand on the floor at p.x, p.z. SIZE: width, depth, height and the pipe on top, in the
// deck's units; own and other pools'
export const SIZE = { own: { w: 0.82, d: 0.72, h: 1.16, pipe: 0.17, r: 0.075 }, other: { w: 0.5, d: 0.44, h: 0.7, pipe: 0.12, r: 0.052 } };
const LIFT = 0.035;                                                         // it stands on feet
export const tallOf = (S) => LIFT + S.h + S.pipe;
// E: the deck's view; k: its coat; turn: the way its door faces on the floor; hot: 0..1, something has just come in
export function drawSafe(E, p, S, scale, k, turn, hot, pic, glow, light) {
  const c = E.ctx, cs = E.cs, f = E.at(p.x, p.z, p.y), u = E.unit() * E.near(f.z) * scale, hw = S.w / 2, hd = S.d / 2, lift = LIFT;
  // a point on the screen, x and z along the floor from its middle, y up from it
  const P = (x, y, z) => [f.x + (x * cs.c - z * cs.s) * u, f.y + ((x * cs.s + z * cs.c) * cs.p - y * cs.h) * u], V = (x, y, z) => [(x * cs.c - z * cs.s) * u, ((x * cs.s + z * cs.c) * cs.p - y * cs.h) * u];
  let N = [Math.cos(turn), Math.sin(turn)]; const toUs = (v) => v[0] * cs.s + v[1] * cs.c, right = (v) => v[0] * cs.c - v[1] * cs.s, neg = (v) => [-v[0], -v[1]];
  if (toUs(N) < 0) N = neg(N);
  let R = [-N[1], N[0]]; if (right(R) < 0) R = neg(R);                      // along the door, to the right
  const Q = toUs(R) >= 0 ? R : neg(R), D = right(N) >= 0 ? N : neg(N);       // the side we see, and along it, to the right
  const lit = (n) => { const x = right(n), z = toUs(n); return 0.52 + 0.66 * (-0.5 * x - 0.5 * z * cs.p + 0.68 * z * cs.h); };
  const px = E.D, H0 = lift, H1 = lift + S.h, fine = S.w * u > 9;
  // one side: its picture into the parallelogram at o, along a and down b; then its light, and a gleam where the metal catches it
  const face = (im, o, a, b, shade, gleam) => {
    const w = im.width || im.naturalWidth, h = im.height || im.naturalHeight, small = E.sized(im, Math.max(Math.hypot(b[0], b[1]), 1) * px), sw = small.width || small.naturalWidth, sh = small.height || small.naturalHeight;
    c.save(); c.transform(a[0] / sw, a[1] / sw, b[0] / sh, b[1] / sh, o[0], o[1]); c.drawImage(small, 0, 0, sw, sh);
    if (gleam != null && fine) { const x = sw * (0.5 + gleam), g = c.createLinearGradient(x - sw * 0.42, 0, x + sw * 0.42, sh * 0.2), v = COAT[k].gloss; g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(236,255,246,${v})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, sw, sh); }
    if (shade < 1) { c.fillStyle = `rgba(1,7,4,${(1 - shade) * 0.92})`; c.fillRect(0, 0, sw, sh); }
    c.restore(); return w / h;
  };
  const poly = (pts, v) => { c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.fillStyle = v; c.fill(); };
  // its feet
  if (fine) for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { const q = P(R[0] * hw * 0.84 * a + N[0] * hd * 0.8 * b, 0.03, R[1] * hw * 0.84 * a + N[1] * hd * 0.8 * b); c.fillStyle = '#6d4a18'; c.beginPath(); c.arc(q[0], q[1], 0.05 * u, 0, 7); c.fill(); c.fillStyle = '#e3b75f'; c.beginPath(); c.arc(q[0] - 0.012 * u, q[1] - 0.014 * u, 0.026 * u, 0, 7); c.fill(); }
  const at = (r, n, y) => P(R[0] * r + N[0] * n, y, R[1] * r + N[1] * n);
  const sF = lit(N), sQ = lit(Q), down = V(0, -S.h, 0), wide = V(R[0] * S.w, 0, R[1] * S.w), deep = V(D[0] * S.d, 0, D[1] * S.d);
  // under everything one dark shape, so that no light comes through where two sides meet
  const q = Q === R || (Q[0] === R[0] && Q[1] === R[1]) ? 1 : -1; poly([at(-hw, hd, H0), at(hw, hd, H0), at(hw, hd, H1), at(hw, -hd, H1), at(-hw, -hd, H1), at(-hw, hd, H1)], '#0a100d');
  const e = P(Q[0] * hw - D[0] * hd, H1, Q[1] * hw - D[1] * hd);
  if (Math.abs(right(N)) > 0.02) face(side(k), e, deep, down, sQ, -right(Q) * 0.9);
  face(front(k), at(-hw, hd, H1), wide, down, sF, null);
  face(lid(k), at(-hw, -hd, H1), wide, V(N[0] * S.d, 0, N[1] * S.d), 0.98, -0.1);
  // the light that comes out round the door when something lands
  const dw = S.w * (DW / FW), dh = S.h * (DH / FH), dy = lift + S.h * (0.5 + 0.004), out = S.d * 0.075;
  if (hot > 0) { c.save(); c.globalCompositeOperation = 'lighter'; c.lineJoin = 'round'; const o = [at(-dw / 2, hd, dy + dh / 2), at(dw / 2, hd, dy + dh / 2), at(dw / 2, hd, dy - dh / 2), at(-dw / 2, hd, dy - dh / 2)]; for (const [v, w] of [[0.3, 0.06], [0.85, 0.024]]) { c.strokeStyle = `rgba(${light},${v * hot})`; c.lineWidth = w * u; c.beginPath(); o.forEach((z, i) => (i ? c.lineTo(z[0], z[1]) : c.moveTo(z[0], z[1]))); c.closePath(); c.stroke(); } c.restore(); }
  // the door stands out of its frame: its edge first
  const da = (r, y, n) => at(r, hd + n, dy + y);
  if (fine) { const s = right(N) > 0 ? -1 : 1; poly([da((s * dw) / 2, dh / 2, 0), da((s * dw) / 2, dh / 2, out), da((s * dw) / 2, -dh / 2, out), da((s * dw) / 2, -dh / 2, 0)], '#8a6326'); poly([da(-dw / 2, dh / 2, 0), da(dw / 2, dh / 2, 0), da(dw / 2, dh / 2, out), da(-dw / 2, dh / 2, out)], '#f3d690'); }
  face(door(k), da(-dw / 2, dh / 2, out), V(R[0] * dw, 0, R[1] * dw), V(0, -dh, 0), sF, -right(N) * 0.9);
  if (fine) {
    // two hinges, the dial, and the wheel on its shaft
    for (const y of [0.3, -0.3]) { const a = da(-dw / 2 - 0.012, dh * (y + 0.065), out * 0.9), b = da(-dw / 2 - 0.012, dh * (y - 0.065), out * 0.9); c.lineCap = 'round'; c.strokeStyle = '#2a1c08'; c.lineWidth = 0.062 * S.w * u * 1.25; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.strokeStyle = '#c79a4b'; c.lineWidth = 0.062 * S.w * u; c.stroke(); c.strokeStyle = 'rgba(255,240,196,.8)'; c.lineWidth = 0.018 * S.w * u; c.stroke(); }
    const round = (im, r, y, n, size, spin, shade) => { if (!im) return; const o = da(r, y, n), a = V(R[0] * size, 0, R[1] * size), b = V(0, -size, 0), s = E.sized(im, size * u * px), w = s.width || s.naturalWidth, h = s.height || s.naturalHeight; c.save(); c.transform(a[0] / w, a[1] / w, b[0] / h, b[1] / h, o[0], o[1]); c.rotate(spin); c.drawImage(s, -w / 2, -h / 2, w, h); c.restore(); if (shade < 0.9) { c.save(); c.transform(a[0], a[1], b[0], b[1], o[0], o[1]); c.fillStyle = `rgba(1,7,4,${(1 - shade) * 0.6})`; c.beginPath(); c.arc(0, 0, 0.42, 0, 7); if (size > S.w * 0.5) c.arc(0, 0, 0.0, 0, 7); c.globalAlpha = size > S.w * 0.5 ? 0.35 : 1; c.fill(); c.restore(); } };
    const cast = (r, y, n, size) => { const o = da(r, y, n), a = V(R[0] * size, 0, R[1] * size), b = V(0, -size, 0); c.save(); c.transform(a[0], a[1], b[0], b[1], o[0], o[1]); const g = c.createRadialGradient(0.06, 0.08, 0.1, 0.06, 0.08, 0.56); g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(0.7, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(0.06, 0.08, 0.56, 0, 7); c.fill(); c.restore(); };
    const y1 = dh * 0.185, y2 = -dh * 0.10, ds = S.w * 0.27, ws = S.w * 0.52;
    cast(0, y1, out, ds); round(pic('dial'), 0, y1, out + S.d * 0.05, ds, p.i * 1.7 + hot * 1.4, sF);
    cast(0, y2, out, ws * 0.8); const a = da(0, y2, out), b = da(0, y2, out + S.d * 0.17); c.strokeStyle = '#3b2a0c'; c.lineCap = 'butt'; c.lineWidth = 0.1 * S.w * u; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.strokeStyle = '#d9b266'; c.lineWidth = 0.07 * S.w * u; c.stroke();
    round(pic('wheel'), 0, y2, out + S.d * 0.17, ws, p.i * 0.9 - hot * hot * 3.2, sF);
  }
  // the pipe on its roof, where the glass tube comes out
  const t0 = P(0, H1, 0), t1 = P(0, H1 + S.pipe, 0), r = S.r * u, tube = (y0, y1, rr) => { const g = c.createLinearGradient(t0[0] - rr, 0, t0[0] + rr, 0); for (const [z, v] of [[0, '#3b2609'], [0.22, '#a87a30'], [0.42, '#fbe6ae'], [0.62, '#b98a3c'], [1, '#3b2609']]) g.addColorStop(z, v); c.fillStyle = g; c.beginPath(); c.ellipse(t0[0], y0, rr, rr * cs.p, 0, 0, Math.PI); c.lineTo(t0[0] - rr, y1); c.ellipse(t0[0], y1, rr, rr * cs.p, 0, Math.PI, 0); c.closePath(); c.fill(); };
  tube(t0[1], t0[1] - (t0[1] - t1[1]) * 0.22, r * 1.55); tube(t0[1] - (t0[1] - t1[1]) * 0.2, t1[1], r); tube(t1[1] + (t0[1] - t1[1]) * 0.16, t1[1], r * 1.24);
  c.fillStyle = '#a87a30'; c.beginPath(); c.ellipse(t1[0], t1[1], r * 1.1, r * 1.1 * cs.p, 0, 0, 7); c.fill();
  if (hot > 0) mouthLight(E, p, S, scale, hot, glow, light);
  return q;
}
// the light in the mouth of its pipe
export function mouthLight(E, p, S, scale, hot, glow, light) {
  const c = E.ctx, f = E.at(p.x, p.z, p.y), u = E.unit() * E.near(f.z) * scale, y = f.y - tallOf(S) * E.cs.h * u; c.save(); c.globalCompositeOperation = 'lighter'; glow(c, f.x, y, S.r * 2.6 * u, light, 0.6 * hot); c.restore();
}
