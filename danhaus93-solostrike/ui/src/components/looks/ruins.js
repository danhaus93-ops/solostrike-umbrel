// Jade Temple's Pulse: a round court of carved stone in the jungle. Your pool is the stepped
// temple in the middle, every other pool a shrine round it, and its miners are the fire bowls
// beside it. A share makes a flame leap, the light in its shrine wakes, and runs as liquid jade
// along a channel in the floor to yours, whose door begins to glow.
// Temple and shrines are Gavin's paintings, laid on ones built to their measure (forge.js).
import { Shape, mat, turnY } from './forge.js';
import { createStage } from './stage.js';
import { canvasOf, seeded } from './solid.js';

const TAU = Math.PI * 2, QUARTER = Math.PI / 2;
const STONE = mat('#4b4636', 0, 0.95), SHADE = mat('#262219', 0, 0.95), EDGE = mat('#5c5641', 0, 0.9), GOLD = mat('#d3a352', 1, 0.30), JADE = mat('#1f9463', 0, 0.12), DARK = mat('#050706', 0, 0.9), SEAM = mat('#4a3716', 0, 0.5, 1), HEARTH = mat('#150f08', 0, 0.8, 0.5), GLASS = mat('#0f5338', 0, 0.06, 1), WATER = mat('#0b3626', 0, 0.06, 1), COAL = mat('#17130f', 0, 0.9);
const A = 2048, tile = (x, y, w, h, rough = 0.9, bright = 1.22) => mat('#ffffff', 0, rough, 0, bright, [x / A, y / A, (x + w) / A, (y + h) / A]);
const BLOCKS = tile(516, 1090, 500, 250, 0.95, 1), CAPS = tile(1030, 1090, 250, 250, 0.95, 1), GATE = tile(2, 1086, 508, 508, 0.6);

// ── the two paintings, measured as they were looked at ───────────────────────────────
// at: where it lies on the sheet, k: how much larger the sheet's is; x0, y0: the corner it was looked at from
const TEMPLE = { at: [0, 0, 1274, 1078], x0: 720, y0: 10, k: 1 / 0.7064, cx: 1172, foot: 738, s: 0.00150, v: 0.00176, w: 1274, h: 1078,
  floors: [[645, 738, 428], [562, 645, 367], [487, 562, 322], [412, 487, 277], [338, 412, 242], [270, 338, 207], [203, 270, 172], [125, 203, 112], [68, 125, 115], [50, 68, 98], [32, 50, 78], [15, 32, 54]] };
const SHRINE = { at: [1280, 0, 764, 801], x0: 10, y0: 10, k: 1 / 0.689, cx: 360, foot: 716, s: 0.00098, v: 0.00114, w: 1016, h: 1065,
  floors: [[615, 716, 345], [297, 615, 284], [200, 297, 318], [165, 203, 265], [112, 165, 223], [62, 112, 180], [13, 62, 135]] };
const UV = (M, x, y) => [((x - M.x0) * M.k) / M.w, ((y - M.y0) * M.k) / M.h], X = (M, x) => (x - M.cx) * M.s, Y = (M, y) => (M.foot - y) * M.v;
export const SIZES = { temple: [856 * TEMPLE.s, 724 * TEMPLE.v], shrine: [690 * SHRINE.s, 704 * SHRINE.v] };

// a stepped thing with four like sides, each with the painting on it. open: [which step has a round opening, x, y, r]
function stepped(M, far, open) {
  const s = new Shape(), m = tile(...M.at), F = M.floors, wall = (y0, y1, z, a, b, za = z) => s.quad([[X(M, a), Y(M, y1), z], [X(M, b), Y(M, y1), z], [X(M, b), Y(M, y0), za], [X(M, a), Y(M, y0), za]], [0, z === za ? 0 : (za - z) / ((y1 - y0) * M.v), 1], m, [UV(M, a, y1), UV(M, b, y1), UV(M, b, y0), UV(M, a, y0)]);
  const side = () => {
    F.forEach(([y0, y1, hw], i) => {
      const z = hw * M.s, a = M.cx - hw, b = M.cx + hw, up = F[i + 1], lip = 3;
      if (open && open[0] === i && !far) {
        // round the opening
        const [, ox, oy, r] = open, n = 36, on = (t) => { const c = Math.cos(t), q = Math.sin(t), k = Math.min(c > 0 ? (b - ox) / c : c < 0 ? (a - ox) / c : 1e9, q > 0 ? (y1 - oy) / q : q < 0 ? (y0 - oy) / q : 1e9); return [ox + c * k, oy + q * k]; }, P = (x, y) => { const [u, v] = UV(M, x, y); return s.p([X(M, x), Y(M, y), z], [0, 0, 1], m, u, v); };
        const cuts = [...Array(n).keys()].map((j) => (j * TAU) / n).concat([[b, y0], [b, y1], [a, y0], [a, y1]].map(([x, y]) => (Math.atan2(y - oy, x - ox) + TAU) % TAU)).sort((q, w) => q - w); let was = null; for (const t of [...cuts, cuts[0] + TAU]) { const [ex, ey] = on(t), now = [P(ox + Math.cos(t) * r, oy + Math.sin(t) * r), P(ex, ey)]; if (was) { s.tri(was[0], was[1], now[1]); s.tri(was[0], now[1], now[0]); } was = now; }
        // and the depth of its wall
        for (let j = 0; j < n; j++) { const t0 = (j * TAU) / n, t1 = ((j + 1) * TAU) / n, q = (t, d) => [X(M, ox + Math.cos(t) * r), Y(M, oy + Math.sin(t) * r), z - d]; s.quad([q(t0, 0), q(t1, 0), q(t1, 0.05), q(t0, 0.05)], [-Math.cos((t0 + t1) / 2), Math.sin((t0 + t1) / 2), 0], SHADE); }
      } else wall(y0, y1, z, a, b);
      // the ledge above it; the last one is its top
      const zi = up ? up[2] * M.s : 0, h = Y(M, y0), g = (x, q) => [0.5 + (0.5 * x) / 0.66, 0.5 + (0.5 * q) / 0.66]; void lip; if (!up || zi < z - 1e-4) s.quad([[-z, h, z], [z, h, z], [zi, h, zi], [-zi, h, zi]], [0, 1, 0], CAPS, [g(-z, z), g(z, z), g(zi, zi), g(-zi, zi)]);
      else s.quad([[-zi, h, zi], [zi, h, zi], [z, h, z], [-z, h, z]], [0, -1, 0], SHADE);
      if (!far && z > 0.09 && (!up || zi < z - 1e-4)) { const e = M.v * 9, d = 0.011; s.quad([[-z - d, h - e, z + d], [z + d, h - e, z + d], [z + d, h, z + d], [-z - d, h, z + d]], [0, 0.25, 1], STONE); s.quad([[-z - d, h, z + d], [z + d, h, z + d], [z - 0.006, h + 0.005, z - 0.006], [-z + 0.006, h + 0.005, z - 0.006]], [0, 1, 0.7], EDGE); s.quad([[-z, h - e, z], [z, h - e, z], [z + d, h - e, z + d], [-z - d, h - e, z + d]], [0, -1, 0], SHADE); }
    });
  };
  for (let q = 0; q < 4; q++) s.with(turnY(q * QUARTER), side); return { s, m, wall, each: (fn) => { for (let q = 0; q < 4; q++) s.with(turnY(q * QUARTER), fn); } };
}
function temple(far) {
  const M = TEMPLE, { s, m, wall, each } = stepped(M, far, null), k = M.s;
  each(() => {
    // the great stair, the gate house at its foot with the round door, and the steps up to it
    wall(203, 414, 292 * k, 1052, 1270, 176 * k);
    if (!far) for (const x of [-112, 80]) s.plate(x * k, (x + 26) * k, [[150 * k, Y(M, 420)], [300 * k, Y(M, 420)], [300 * k, Y(M, 398)], [186 * k, Y(M, 192)], [150 * k, Y(M, 192)]], STONE, 0.004, STONE);
    const zf = 392 * k, a = X(M, 1016), b = X(M, 1324), t = Y(M, 412), f = Y(M, 655);
    wall(412, 655, zf, 1016, 1324); s.quad([[a, t, zf], [b, t, zf], [b, t, 0.2], [a, t, 0.2]], [0, 1, 0], CAPS, [[0.2, 0.9], [0.8, 0.9], [0.8, 0.3], [0.2, 0.3]]); s.quad([[a, f, 0.2], [a, f, zf], [a, t, zf], [a, t, 0.2]], [-1, 0, 0], BLOCKS); s.quad([[b, f, zf], [b, f, 0.2], [b, t, 0.2], [b, t, zf]], [1, 0, 0], BLOCKS);
    if (!far) { const z2 = zf + 0.018, [p, q] = [1006, 1336]; wall(410, 466, z2, p, q); const x0 = X(M, p), x1 = X(M, q), y0 = Y(M, 466), y1 = Y(M, 410); s.quad([[x0, y1, z2], [x1, y1, z2], [x1, y1, zf - 0.02], [x0, y1, zf - 0.02]], [0, 1, 0], STONE); s.quad([[x0, y0, zf], [x1, y0, zf], [x1, y0, z2], [x0, y0, z2]], [0, -1, 0], SHADE); for (const [x, n] of [[x0, -1], [x1, 1]]) s.quad([[x, y0, zf - 0.02], [x, y0, z2], [x, y1, z2], [x, y1, zf - 0.02]], [n, 0, 0], STONE); }
    // the door itself, as large as it was painted by itself
    const cy = Y(M, 562), r = 93 * k, zd = zf + 0.006, c = s.p([0, cy, zd], [0, 0, 1], GATE, 0.5, 0.5), n = far ? 14 : 40; let was = null; for (let i = 0; i <= n; i++) { const w = (i / n) * TAU, q = s.p([Math.cos(w) * r, cy - Math.sin(w) * r, zd], [0, 0, 1], GATE, 0.5 + 0.5 * Math.cos(w), 0.5 + 0.5 * Math.sin(w)); if (was != null) s.tri(c, was, q); was = q; }
    const zs = 512 * k; s.quad([[X(M, 1000), 0, zs], [X(M, 1342), 0, zs], [X(M, 1330), f, zf - 0.004], [X(M, 1012), f, zf - 0.004]], [0, 1, 0.9], m, [UV(M, 1000, 764), UV(M, 1342, 764), UV(M, 1330, 656), UV(M, 1012, 656)]);
    for (const x of [X(M, 1004), X(M, 1338)]) { const q = [s.p([x, 0, zs], [Math.sign(x), 0, 0], BLOCKS, 0, 1), s.p([x, 0, zf - 0.02], [Math.sign(x), 0, 0], BLOCKS, 0.4, 1), s.p([x, f, zf - 0.02], [Math.sign(x), 0, 0], BLOCKS, 0.4, 0.5)]; s.tri(q[0], q[1], q[2]); }
  });
  return s;
}
// the light round the door, and in the crack between its halves
const seam = () => { const s = new Shape(), M = TEMPLE, k = M.s, z = 392 * k + 0.0075, cy = Y(M, 562), r0 = 92 * k, r1 = 99 * k, n = 44; for (let q = 0; q < 4; q++) s.with(turnY(q * QUARTER), () => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, p = (t, r) => [Math.cos(t) * r, cy + Math.sin(t) * r, z]; s.quad([p(a, r0), p(a, r1), p(b, r1), p(b, r0)], [0, 0, 1], SEAM); } s.quad([[-1.7 * k, cy - r0, z], [1.7 * k, cy - r0, z], [1.7 * k, cy + r0, z], [-1.7 * k, cy + r0, z]], [0, 0, 1], SEAM);
  // and in the doorway at the top
  const w = 19 * k, z2 = 112 * k + 0.002; s.quad([[-w, Y(M, 200), z2], [w, Y(M, 200), z2], [w, Y(M, 152), z2], [-w, Y(M, 152), z2]], [0, 0, 1], HEARTH); }); return s; };
const HOLE = [1, 362, 458, 97];
function shrine(far) {
  const M = SHRINE, { s, m, wall, each } = stepped(M, far, HOLE), k = M.s; void wall;
  each(() => { const z0 = 343 * k, z1 = 428 * k, f = Y(M, 624); s.quad([[X(M, 164), 0, z1], [X(M, 554), 0, z1], [X(M, 546), f, z0], [X(M, 172), f, z0]], [0, 1, 0.8], m, [UV(M, 164, 738), UV(M, 554, 738), UV(M, 546, 626), UV(M, 172, 626)]); for (const x of [X(M, 166), X(M, 552)]) { const q = [s.p([x, 0, z1], [Math.sign(x), 0, 0], BLOCKS, 0, 1), s.p([x, 0, z0], [Math.sign(x), 0, 0], BLOCKS, 0.4, 1), s.p([x, f, z0], [Math.sign(x), 0, 0], BLOCKS, 0.4, 0.5)]; s.tri(q[0], q[1], q[2]); } });
  return s;
}
export const ORB = [Y(SHRINE, HOLE[2]), 0.158, 284 * SHRINE.s];                                // how high the light in a shrine is, and its radius
export const DOOR = [Y(TEMPLE, 562), 392 * TEMPLE.s];                          // where the temple's door is
const jewels = () => { const s = new Shape(), M = TEMPLE, d = 392 * M.s, h = Y(M, 645); for (const a of [1, -1]) for (const b of [1, -1]) { s.box(a * d, h, b * d, 0.075, 0.030, 0.075, STONE, 0.006); s.box(a * d, h + 0.030, b * d, 0.062, 0.010, 0.062, GOLD, 0.003); s.box(a * d, h + 0.040, b * d, 0.050, 0.095, 0.050, GLASS, 0.010); s.box(a * d, h + 0.135, b * d, 0.056, 0.008, 0.056, GOLD, 0.003); } const t = Y(M, 15); s.box(0, t, 0, 0.13, 0.014, 0.13, GOLD, 0.004); s.box(0, t + 0.014, 0, 0.098, 0.098, 0.098, GLASS, 0.014); return s; };
const sphere = (r, m, n = 14) => new Shape().turned(0, 0, 0, Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI / 2 + (i / n) * Math.PI; return [r * Math.cos(a), r * Math.sin(a)]; }), m, 22);

const PARTS = {
  temple: (far) => temple(far === 'far'), shrine: (far) => shrine(far === 'far'), seam, jewels, orb: () => sphere(ORB[1], GLASS),
  bowl: () => new Shape().turned(0, 0, 0, [[0.040, 0], [0.040, 0.008], [0.034, 0.014], [0.018, 0.024], [0.018, 0.034]], STONE, 18).turned(0, 0.032, 0, [[0.020, 0], [0.040, 0.012], [0.054, 0.030]], STONE, 18).turned(0, 0.062, 0, [[0.0535, 0], [0.0575, 0.010], [0.0575, 0.018]], JADE, 18).turned(0, 0.080, 0, [[0.0590, 0], [0.0615, 0.004], [0.0590, 0.010], [0.050, 0.010]], GOLD, 18).turned(0, 0.082, 0, [[0.052, 0.004], [0, -0.006]], COAL, 18),
  // a piece of the channel, one long: its two stone lips, and what runs in it
  bed: () => { const s = new Shape(); for (const q of [1, -1]) s.box(q * 0.043, 0, 0.5, 0.018, 0.012, 1, STONE, 0.004); s.quad([[-0.035, 0.003, 1], [0.035, 0.003, 1], [0.035, 0.003, 0], [-0.035, 0.003, 0]], [0, 1, 0], DARK); return s; },
  run: () => new Shape().quad([[-0.034, 0.0055, 1], [0.034, 0.0055, 1], [0.034, 0.0055, 0], [-0.034, 0.0055, 0]], [0, 1, 0], WATER),
};

// ── paintings ────────────────────────────────────────────────────────────────────────
// weathered stone laid in courses: cols x rows blocks, a little moss
function masonry(c, x, y, w, h, cols, rows, seed, base = [84, 78, 64]) {
  const r = seeded(seed), bh = h / rows; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#1d1b18'; c.fillRect(x, y, w, h);
  for (let j = 0; j < rows; j++) { const off = (j % 2 ? 0.5 : 0) + r() * 0.2; for (let i = -1; i <= cols; i++) { const bx = x + ((i + off) * w) / cols, bw = w / cols, k = 0.78 + r() * 0.36, g = c.createLinearGradient(0, y + j * bh, 0, y + (j + 1) * bh); g.addColorStop(0, `rgb(${base.map((v) => Math.min(255, v * k * 1.22) | 0)})`); g.addColorStop(0.25, `rgb(${base.map((v) => (v * k) | 0)})`); g.addColorStop(1, `rgb(${base.map((v) => (v * k * 0.68) | 0)})`); c.fillStyle = g; c.fillRect(bx + 1.5, y + j * bh + 1.5, bw - 3, bh - 3); } }
  speckle(c, x, y, w, h, r, (w * h) / 26); c.restore();
}
function speckle(c, x, y, w, h, r, n) {
  for (let i = 0; i < n; i++) { c.fillStyle = r() < 0.5 ? `rgba(0,0,0,${0.05 + 0.16 * r()})` : `rgba(232,224,204,${0.03 + 0.10 * r()})`; const q = 0.8 + r() * 2.4; c.fillRect(x + r() * w, y + r() * h, q, q * (0.6 + r())); }
  for (let i = 0; i < n / 700; i++) { const px = x + r() * w, py = y + r() * h, q = 8 + r() * 34, g = c.createRadialGradient(px, py, 0, px, py, q); g.addColorStop(0, `rgba(72,104,38,${0.16 + 0.26 * r()})`); g.addColorStop(1, 'rgba(72,104,38,0)'); c.fillStyle = g; c.fillRect(px - q, py - q, 2 * q, 2 * q); }
}
function sheet(pic) {
  const cv = canvasOf(A, A), c = cv.getContext('2d'); c.fillStyle = '#4a443c'; c.fillRect(0, 0, A, A);
  for (const [M, k] of [[TEMPLE, 'temple'], [SHRINE, 'shrine']]) { const im = pic(k); if (im) { const [x, y, w, h] = M.at; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); masonry(c, x, y, w, h, 9, 14, 5); c.drawImage(im, x, y, w, h); c.restore(); } }
  const d = pic('door'); c.fillStyle = '#1d5a40'; c.fillRect(0, 1084, 512, 512); if (d) c.drawImage(d, 0, 1084, 512, 512);
  masonry(c, 514, 1088, 504, 254, 4, 4, 91); masonry(c, 1028, 1088, 254, 254, 5, 5, 17, [60, 56, 44]); { const r = seeded(4); for (let i = 0; i < 26; i++) { const px = 1028 + r() * 254, py = 1088 + r() * 254, q = 10 + r() * 34, g = c.createRadialGradient(px, py, 0, px, py, q); g.addColorStop(0, `rgba(58,84,30,${0.22 + 0.3 * r()})`); g.addColorStop(1, 'rgba(58,84,30,0)'); c.save(); c.beginPath(); c.rect(1028, 1088, 254, 254); c.clip(); c.fillStyle = g; c.fillRect(px - q, py - q, 2 * q, 2 * q); c.restore(); } } return cv;
}
// The court from straight above: rings of worn slabs, and round its edge the band of jade
// and gold that runs round the temple's own door
function ground(pic) {
  const S = 1536, R = S / 2, cv = canvasOf(S, S), c = cv.getContext('2d'), r = seeded(23); c.translate(R, R); c.fillStyle = '#12100e'; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
  const rings = [0, 0.13, 0.27, 0.42, 0.57, 0.71, 0.835];
  for (let i = 1; i < rings.length; i++) { const a = rings[i - 1] * R, b = rings[i] * R, n = Math.max(6, Math.round((TAU * (a + b)) / 2 / ((b - a) * 1.35))), o = r() * TAU; for (let k = 0; k < n; k++) { const t0 = o + (k * TAU) / n, t1 = t0 + TAU / n, g0 = 2.2 / Math.max(20, a), g1 = 2.2 / b, q = 0.74 + r() * 0.42, m = (a + b) / 2, tm = (t0 + t1) / 2, col = [72, 69, 58].map((v) => v * q); c.beginPath(); c.arc(0, 0, b - 2.2, t0 + g1, t1 - g1); c.arc(0, 0, a + 2.2, t1 - g0, t0 + g0, true); c.closePath(); const g = c.createLinearGradient(Math.cos(tm) * m - 60, Math.sin(tm) * m - 60, Math.cos(tm) * m + 60, Math.sin(tm) * m + 60); g.addColorStop(0, `rgb(${col.map((v) => (v * 1.18) | 0)})`); g.addColorStop(1, `rgb(${col.map((v) => (v * 0.72) | 0)})`); c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(214,204,180,.13)'; c.lineWidth = 1.6; c.stroke(); } }
  c.save(); c.beginPath(); c.arc(0, 0, R * 0.835, 0, TAU); c.clip(); speckle(c, -R, -R, S, S, r, 60000);
  // cracks
  for (let i = 0; i < 22; i++) { let a = r() * TAU, q = Math.sqrt(r()) * R * 0.8, x = Math.cos(a) * q, y = Math.sin(a) * q, d = r() * TAU; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 6; k++) { d += (r() - 0.5) * 1.3; x += Math.cos(d) * 16; y += Math.sin(d) * 16; c.lineTo(x, y); } c.strokeStyle = 'rgba(8,7,5,.6)'; c.lineWidth = 1 + r() * 1.6; c.stroke(); } c.restore();
  // the band, taken off the painted door and laid round twice
  const gold = c.createLinearGradient(-R, -R, R, R); for (const [q, v] of [[0, '#f3d58f'], [0.3, '#a87a34'], [0.5, '#e6bf72'], [0.72, '#8a6126'], [1, '#d9b062']]) gold.addColorStop(q, v);
  c.beginPath(); c.arc(0, 0, R * 0.975, 0, TAU); c.arc(0, 0, R * 0.845, 0, TAU, true); c.fillStyle = '#14573c'; c.fill();
  const im = pic('door'); if (im) { const w = im.naturalWidth, D = w / 2, n = 1440, r0 = D * 0.815, r1 = D * 0.955, a = R * 0.852, b = R * 0.968; for (let i = 0; i < n; i++) { const t = (i / n) * TAU, u = (t * 2) % TAU, sx = D + Math.cos(u) * r0, sy = D + Math.sin(u) * r0; void sx; void sy; c.save(); c.rotate(t); c.beginPath(); c.rect(a, -((TAU / n) * b) / 2 - 0.6, b - a, (TAU / n) * b + 1.2); c.clip(); const k = (b - a) / (r1 - r0); c.translate(a, 0); c.scale(k, k); c.translate(-r0, 0); c.rotate(-u); c.drawImage(im, -D, -D); c.restore(); } }
  for (const [q, w] of [[0.848, 0.012], [0.972, 0.014]]) { c.beginPath(); c.arc(0, 0, R * q, 0, TAU); c.strokeStyle = 'rgba(0,0,0,.65)'; c.lineWidth = R * (w + 0.007); c.stroke(); c.strokeStyle = gold; c.lineWidth = R * w; c.stroke(); }
  const v = c.createRadialGradient(0, 0, R * 0.3, 0, 0, R); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.22)'); c.fillStyle = v; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill(); return cv;
}
// the wall under an upper court: courses of stone with a jade panel in each bay, vines over the edge
function bay() {
  const cv = canvasOf(256, 512), c = cv.getContext('2d'), r = seeded(61); masonry(c, 0, 0, 256, 512, 3, 9, 33, [98, 91, 80]);
  c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(66, 146, 124, 220); const g = c.createLinearGradient(70, 150, 186, 362); g.addColorStop(0, '#2aa873'); g.addColorStop(0.5, '#166345'); g.addColorStop(1, '#0c3a29'); c.fillStyle = g; c.fillRect(74, 154, 108, 204); c.strokeStyle = '#c99b4a'; c.lineWidth = 5; c.strokeRect(74, 154, 108, 204);
  c.strokeStyle = 'rgba(6,34,23,.9)'; c.lineWidth = 7; for (const [ox, oy] of [[88, 168], [88, 268]]) { c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + 80, oy); c.lineTo(ox + 80, oy + 76); c.lineTo(ox + 18, oy + 76); c.lineTo(ox + 18, oy + 22); c.lineTo(ox + 58, oy + 22); c.lineTo(ox + 58, oy + 52); c.lineTo(ox + 38, oy + 52); c.stroke(); }
  for (const y of [0, 492]) { c.fillStyle = '#c99b4a'; c.fillRect(0, y + 6, 256, 5); c.fillStyle = '#134f38'; c.fillRect(0, y + 11, 256, 12); }
  c.lineWidth = 3; for (let i = 0; i < 7; i++) { let x = r() * 256, y = 0; const l = 60 + r() * 230; c.strokeStyle = `rgb(${50 + r() * 30 | 0},${80 + r() * 40 | 0},34)`; c.beginPath(); c.moveTo(x, y); while (y < l) { x += (r() - 0.5) * 16; y += 14; c.lineTo(x, y); if (r() < 0.75) { c.save(); c.fillStyle = `rgb(${46 + r() * 34 | 0},${104 + r() * 50 | 0},44)`; c.translate(x + (r() - 0.5) * 16, y); c.rotate(r() * 3); c.beginPath(); c.ellipse(0, 0, 8, 4, 0, 0, TAU); c.fill(); c.restore(); c.moveTo(x, y); } } c.stroke(); }
  return cv;
}

// ── the works ────────────────────────────────────────────────────────────────────────
const wayOf = (E, p, k) => { const a = p.r - 0.40 * k, b = p.f === 1 ? 0.66 * k * BIG : E.floors[p.f - 2].R + 0.05; return [a, b, Math.max(4, Math.min(16, Math.round((a - b) / 0.055)))]; };
export const BIG = 1.12;
export const FRONT_JADE = Math.PI / 2 - 0.36;
export function createRuins(pic, ready) {
  const T = createStage({
    parts: PARTS, paint: { sheet: () => [sheet(pic)], floor: () => [ground(pic)], bay: () => [bay(), true] }, bays: 0.62,
    rim: [[[0.0, -0.060], [0.022, -0.054], [0.034, -0.034], [0.034, 0.002], [0.022, 0.020], [-0.014, 0.022], [-0.028, 0.004]], STONE], foot: [[[-0.05, -0.24], [0.05, -0.22], [0.05, -0.15], [0.01, -0.14], [0.01, -0.05]], [STONE, STONE, GOLD, STONE]],
  }); if (!T) return null;
  const { F, S, P } = T;
  return {
    lost: T.lost, destroy: T.destroy,
    draw(E, t, busy, k) {
      // its fires are drawn over it (decks.js): until a share comes nothing in it changes
      if (!T.begin(E, t, ready, !busy.length && E.lit < 0.004 && E.pools.every((p) => p.glow < 0.004))) return F.canvas; T.step(t);
      const here = new Map(busy.map((b) => [b.p, b])), u = E.unit(), far = u * k < 40 ? 'far' : undefined, K = k * BIG, o = E.pools[0];
      for (const p of E.pools) { if (p.own) T.shade(p.x, p.y, p.z, 1.62 * K, 1.62 * K, FRONT_JADE, 0.7); else T.shade(p.x, p.y, p.z, 0.92 * k, 0.92 * k, p.a, 0.75); if (u > 7.5) for (const b of p.bulbs) T.shade(b.x, b.y, b.z, 0.19 * k, 0.19 * k, 0, 0.55); }
      F.flush(true);
      F.draw(S('temple', far), { x: o.x, y: o.y, z: o.z, scale: K, turn: FRONT_JADE, painting: P.sheet }); F.draw(S('seam'), { x: o.x, y: o.y, z: o.z, scale: K, turn: FRONT_JADE, glow: 0.04 + 0.96 * E.lit, lamp: [1.35, 1.12, 0.52] });
      if (!far) F.draw(S('jewels'), { x: o.x, y: o.y, z: o.z, scale: K, turn: FRONT_JADE, glow: 0.05 + 0.95 * E.lit, lamp: [0.42, 1.5, 0.95] });
      for (const p of E.pools) {
        if (!p.own) {
          const b = here.get(p), q = b ? b.q : -1, U = { x: p.x, y: p.y, z: p.z, scale: k, turn: p.a, painting: P.sheet }; F.draw(S('shrine', far), U); if (!far) F.draw(S('orb'), { ...U, move: [0, ORB[0], 0], glow: 0.05 + 0.95 * Math.min(1, p.glow * 1.15), lamp: [0.72, 1.6, 1.15] });
          // the light on its way: it fills the channel behind it, and runs dry after
          const [a, c, n] = wayOf(E, p, k), C = Math.cos(p.a), D = Math.sin(p.a), l = (a - c) / n, head = q < 0 ? -1 : (q - 0.16) / 0.52, tail = q < 0 ? -1 : (q - 0.50) / 0.44;
          if (a > c) { F.draw(S('bed'), { x: C * a, y: p.y, z: D * a, scale: k, turn: p.a + Math.PI, stretch: [1, 1, (a - c) / k] }); for (let j = 0; j < n; j++) { const v = (j + 0.5) / n, up = E.clamp((head * 1.12 - v) * 7, 0, 1), dry = E.clamp((tail * 1.12 - v) * 4, 0, 1), on = q < 0 ? 0 : up * (1 - dry), r = a - j * l; F.draw(S('run'), { x: C * r, y: p.y, z: D * r, scale: k, turn: p.a + Math.PI, stretch: [1, 1, (l * 1.02) / k], glow: 0.07 + 0.93 * on, lamp: [0.30, 1.55, 0.95] }); } }
        }
        if (u > 7.5) for (const b of p.bulbs) F.draw(S('bowl'), { x: b.x, y: b.y, z: b.z, scale: k * 1.15, turn: b.tone * 9 });
      }
      F.flush(); return F.canvas;
    },
    // how far the light of a share has come: [x, z] on its floor
    runner(E, p, q, k) { const [a, c] = wayOf(E, p, k), s = ((q - 0.16) / 0.52) * 1.12; if (s < 0 || s > 1 || a <= c) return null; const r = a + (c - a) * s; return [Math.cos(p.a) * r, Math.sin(p.a) * r]; },
  };
}
export const RUINS = { own: { w: SIZES.temple[0] * BIG, h: SIZES.temple[1] * BIG }, other: { w: SIZES.shrine[0], h: SIZES.shrine[1] } };
