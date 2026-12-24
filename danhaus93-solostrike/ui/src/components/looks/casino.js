// High Roller's Pulse: a casino floor. Your pool is the jackpot machine in the middle, every
// other pool a slot machine of its own on a roulette wheel of a floor, and its miners are the
// stacks of chips beside it. A share is played: a chip hops from its stack into the machine,
// the lever comes down, the reels turn, and a run of lights goes along the floor to yours.
// The machines are Gavin's paintings, laid on ones built to their measure (forge.js).
import { Shape, mat, shift, turnX, turnY } from './forge.js';
import { createStage, from } from './stage.js';
import { canvasOf, seeded } from './solid.js';
import { noteMark, useGlyph } from './stack.js';

const TAU = Math.PI * 2;
const GREEN = mat('#0e5f41', 0, 0.14), DEEP = mat('#07382a', 0, 0.22), BLACK = mat('#14181a', 0, 0.12), SIDE_B = mat('#1a2420', 0, 0.84), SIDE_G = mat('#0c5a3c', 0, 0.84), BRASS = mat('#cda15c', 1, 0.27), GOLD = mat('#efcf8d', 1, 0.17), DARK = mat('#050807', 0, 0.8), WOOD = mat('#4a2715', 0, 0.16), BALL = mat('#f4f1e6', 0, 0.06), BULB = mat('#fff3d0', 0, 0.2, 1), KNOB = mat('#0c7a4e', 0, 0.04);
const A = 2048, tile = (x, y, w, h, rough = 0.34, bright = 1) => mat('#ffffff', 0, rough, 0, bright, [x / A, y / A, (x + w) / A, (y + h) / A]);
const STRIP = [1690, 4, 124, 992], TOP = [4, 1404, 248, 248], SIDE = [264, 1404, 744, 120];
// the signs with their numbers, 1 to 20 and over
const signAt = (n) => { const i = Math.max(1, Math.min(20, n)) - 1; return [1026 + (i % 4) * 252, 1404 + Math.floor(i / 4) * 102, 248, 98]; };
const REEL = tile(...STRIP, 0.3), CHIP = tile(...TOP, 0.5), EDGE = tile(...SIDE, 0.5);

// ── the two paintings, measured in their own pixels ──────────────────────────────────
// foot: where it stands; the rest are lines across it (y) and along it (x)
const K = 1 / 1290;
const SLOT = {
  x: 0, w: 777, h: 1285, cx: 389, foot: 1276, base: [5, 771, 1210], body: [58, 721], low: 871, lip: 821, back: 755, head: [75, 708, 388], holes: [[194, 306], [331, 443], [467, 578]], hy: [507, 707], tray: [222, 556, 1150, 1206],
  sign: [109, 668, 61, 353], neck: [202, 574], crest: [[285, 62], [300, 38], [340, 21], [362, 5], [412, 5], [434, 21], [474, 38], [490, 62]],
  bulbs: [...[146, 206, 266, 326, 386, 446, 506, 566, 630].flatMap((x) => [[x, 95], [x, 322]]), ...[153, 210, 265].flatMap((y) => [[142, y], [630, y]])],
};
const JACK = {
  x: 800, w: 873, h: 1328, cx: 438, foot: 1321, base: [9, 871, 1248], body: [50, 828], low: 927, lip: 879, back: 820, head: [78, 800, 408], holes: [[224, 347], [374, 496], [524, 647]], hy: [537, 750], tray: [262, 612, 1200, 1252],
  crown: [[175, 405], [175, 205], [182, 183], [208, 156], [243, 131], [272, 121], [286, 92], [332, 64], [386, 50], [400, 13], [437, 3], [475, 13], [488, 50], [544, 64], [588, 92], [602, 121], [634, 131], [668, 156], [694, 183], [699, 205], [699, 405]],
  wings: [[106, 408], [106, 303], [130, 284], [146, 234], [176, 203], [300, 150], [574, 150], [698, 203], [728, 234], [744, 284], [768, 303], [768, 408]],
  bulbs: [[1119, 48], [1119, 102], [1119, 152], [1119, 200], [1119, 248], [1119, 297], [1119, 347], [1052, 83], [1008, 110], [1013, 157], [1018, 205], [1023, 250], [1030, 298], [1018, 347], [1187, 83], [1234, 110], [1229, 157], [1223, 205], [1217, 250], [1209, 298], [1222, 347], [958, 157], [915, 192], [913, 244], [914, 297], [914, 347], [1282, 157], [1324, 192], [1326, 244], [1326, 297], [1325, 347], [966, 347], [1069, 347], [1171, 347], [1274, 347]].map(([x, y]) => [(x - 730) / 0.8935, (y - 10) / 0.8935]),
};
// how far forward each line of its front is
const DEEPTH = { back: -0.20, front: 0.20, ledge: 0.09, top: 0.05 };
const X = (M, x) => (x - M.cx) * K, Y = (M, y) => (M.foot - y) * K;
const fwd = (M, y) => { const Z = DEEPTH; return y >= M.low ? Z.front : y >= M.lip ? Z.front - 0.006 * (1 - (y - M.lip) / (M.low - M.lip)) : y >= M.back ? Z.ledge + (Z.front - 0.006 - Z.ledge) * ((y - M.back) / (M.lip - M.back)) : Z.top + (Z.ledge - Z.top) * ((y - M.head[2]) / (M.back - M.head[2])); };
const edge = (M, y) => { const [a, b] = M.body, [c, d, t] = M.head, k = Math.max(0, Math.min(1, (y - t) / (M.lip - t))); return [c + (a - c) * k, d + (b - d) * k]; };
export const SIZE = { slot: [766 * K, 1276 * K], jack: [862 * K, 1318 * K] };
const BIG = 1.20;                                                            // yours is larger

// a piece of its painting on it, between the lines y0 and y1 (x: from, to at the top; at the foot)
const paint = (s, M, m, y0, y1, a, b = a, dz = 0) => { const z0 = fwd(M, y0) + dz, z1 = fwd(M, y1) + dz, h = (y1 - y0) * K, n = [0, (z1 - z0) / h, 1]; return s.quad([[X(M, b[0]), Y(M, y1), z1], [X(M, b[1]), Y(M, y1), z1], [X(M, a[1]), Y(M, y0), z0], [X(M, a[0]), Y(M, y0), z0]], n, m, [[b[0] / M.w, y1 / M.h], [b[1] / M.w, y1 / M.h], [a[1] / M.w, y0 / M.h], [a[0] / M.w, y0 / M.h]]); };
const fan = (s, M, m, P, z) => { const cx = P.reduce((q, p) => q + p[0], 0) / P.length, cy = P.reduce((q, p) => q + p[1], 0) / P.length, at = ([x, y]) => s.p([X(M, x), Y(M, y), z], [0, 0, 1], m, x / M.w, y / M.h), c = at([cx, cy]), q = P.map(at); for (let i = 0; i < q.length; i++) s.tri(c, q[i], q[(i + 1) % q.length]); };
const upright = (s, M, P, z0, z1, m, rim) => s.with(turnY(Math.PI / 2), () => s.plate(-z1, -z0, P.map(([x, y]) => [X(M, x), Y(M, y)]), m, 0.007, rim));

function machine(M, far) {
  const s = new Shape(), m = tile(M.x, 0, M.w, M.h, 0.8, 1.2), [bx, by, bt] = M.base, H = Y(M, M.head[2]), Z = DEEPTH, own = !!M.crown;
  s.box(X(M, (bx + by) / 2), 0, 0.012, (by - bx) * K, Y(M, bt) * 0.62, 0.47, BLACK, 0.010); s.box(X(M, (bx + by) / 2), Y(M, bt) * 0.62, 0.008, (by - bx - 34) * K, Y(M, bt) * 0.42, 0.44, BLACK, 0.008);
  // its two sides, in black enamel edged with brass (yours: green)
  for (const q of [0, 1]) { const at = (y) => edge(M, y)[q], P = [[Z.back, Y(M, bt)], [Z.front, Y(M, bt)], [Z.front, Y(M, M.low)], [Z.front - 0.006, Y(M, M.lip)], [Z.ledge, Y(M, M.back)], [Z.top, H], [Z.back, H]], x = X(M, at(M.lip)), t = 0.020 * (q ? -1 : 1); s.plate(Math.min(x, x + t), Math.max(x, x + t), P, own ? SIDE_G : SIDE_B, 0.007, BRASS); }
  const w = (X(M, M.body[1]) - X(M, M.body[0])) - 0.03;
  s.quad([[-w / 2, H - 0.004, Z.top], [w / 2, H - 0.004, Z.top], [w / 2, H - 0.004, Z.back], [-w / 2, H - 0.004, Z.back]], [0, 1, 0], SIDE_G); s.quad([[w / 2, Y(M, bt), Z.back + 0.004], [-w / 2, Y(M, bt), Z.back + 0.004], [-w / 2, H, Z.back + 0.004], [w / 2, H, Z.back + 0.004]], [0, 0, -1], DEEP);
  if (!far) { for (let i = 0; i < 5; i++) s.box(0, Y(M, bt) + 0.12 + i * 0.05, Z.back - 0.002, w * 0.62, 0.018, 0.014, BRASS, 0.004); }
  // its front, in four pieces that bend where the painting does
  const E = (y) => edge(M, y).map((x, i) => x + (i ? -4 : 4));
  paint(s, M, m, M.low, bt + 3, E(M.low), E(bt)); paint(s, M, m, M.lip, M.low, E(M.lip), E(M.low)); paint(s, M, m, M.back, M.lip, E(M.back), E(M.lip));
  if (far) paint(s, M, m, M.head[2], M.back, E(M.head[2]), E(M.back));
  else {
    // and round the three openings, behind which the reels turn
    const [y0, y1] = M.hy, U = [E(y0)[0], ...M.holes.flat(), E(y1)[1]]; paint(s, M, m, M.head[2], y0, E(M.head[2]), E(y0)); paint(s, M, m, y1, M.back, E(y1), E(M.back)); for (let i = 0; i < 8; i += 2) paint(s, M, m, y0, y1, [U[i], U[i + 1]]);
    for (const [a, b] of M.holes) { const x0 = X(M, a), x1 = X(M, b), Y0 = Y(M, y1), Y1 = Y(M, y0), za = fwd(M, y1), zb = fwd(M, y0), d = 0.045; s.quad([[x0, Y0, za - d], [x0, Y0, za], [x0, Y1, zb], [x0, Y1, zb - d]], [1, 0, 0], DARK); s.quad([[x1, Y0, za], [x1, Y0, za - d], [x1, Y1, zb - d], [x1, Y1, zb]], [-1, 0, 0], DARK); s.quad([[x0, Y1, zb], [x1, Y1, zb], [x1, Y1, zb - d], [x0, Y1, zb - d]], [0, -1, 0], DARK); s.quad([[x0, Y0, za - d], [x1, Y0, za - d], [x1, Y0, za], [x0, Y0, za]], [0, 1, 0], DARK); }
    s.quad([[-w / 2, Y(M, M.back), -0.10], [w / 2, Y(M, M.back), -0.10], [w / 2, H, -0.10], [-w / 2, H, -0.10]], [0, 0, 1], DARK);
    // the dish the notes come out in
    const [a, b, c, d] = M.tray, zt = Z.front + 0.034; s.box(X(M, (a + b) / 2), Y(M, d), Z.front + 0.016, (b - a) * K, (d - c) * K, 0.034, BRASS, 0.006); s.quad([[X(M, a + 5), Y(M, d - 3), zt], [X(M, b - 5), Y(M, d - 3), zt], [X(M, b - 5), Y(M, c + 3), zt], [X(M, a + 5), Y(M, c + 3), zt]], [0, 0, 1], m, [[(a + 5) / M.w, (d - 3) / M.h], [(b - 5) / M.w, (d - 3) / M.h], [(b - 5) / M.w, (c + 3) / M.h], [(a + 5) / M.w, (c + 3) / M.h]]);
  }
  if (own) { upright(s, M, M.wings, -0.05, 0.012, DEEP, BRASS); upright(s, M, M.crown, 0.0, 0.066, DEEP, BRASS); fan(s, M, m, M.crown, 0.0672); }
  else {
    const [a, b, c, d] = M.sign; s.box(X(M, (M.neck[0] + M.neck[1]) / 2), H - 0.01, 0.0, (M.neck[1] - M.neck[0]) * K, 0.06, 0.07, BLACK, 0.006); s.box(X(M, (a + b) / 2), Y(M, d), 0.030, (b - a) * K, (d - c) * K, 0.062, BRASS, 0.014);
    s.quad([[X(M, a + 12), Y(M, d - 12), 0.0618], [X(M, b - 12), Y(M, d - 12), 0.0618], [X(M, b - 12), Y(M, c + 12), 0.0618], [X(M, a + 12), Y(M, c + 12), 0.0618]], [0, 0, 1], m, [[(a + 12) / M.w, (d - 12) / M.h], [(b - 12) / M.w, (d - 12) / M.h], [(b - 12) / M.w, (c + 12) / M.h], [(a + 12) / M.w, (c + 12) / M.h]]);
    upright(s, M, [...M.crest, [490, 70], [285, 70]], 0.012, 0.050, BRASS, BRASS); fan(s, M, m, M.crest, 0.0512);
  }
  // the boss of its lever
  s.rod(X(M, M.body[1]) - 0.004, X(M, M.body[1]) + 0.030, 0.30, 0.03, 0.036, BRASS, 18, { e: 0.008 }); return s;
}
const lampsOf = (M, phase, z) => { const s = new Shape(); M.bulbs.map((b, i) => [b, i]).filter(([, i]) => i % 3 === phase).forEach(([[x, y]]) => s.with(shift(X(M, x), Y(M, y), z), () => s.with(turnX(Math.PI / 2), () => s.turned(0, 0, 0, [[0.0115, 0], [0.0108, 0.005], [0.007, 0.0095], [0, 0.0115]], BULB, 8)))); return s; };
const R0 = 0.094;                                                             // a reel's radius
const reelAt = (M, i) => { const [a, b] = M.holes[i], y = (M.hy[0] + M.hy[1]) / 2; return [X(M, (a + b) / 2), Y(M, y), fwd(M, y) - R0 - 0.004]; };

const PARTS = {
  slot: (far) => machine(SLOT, far === 'far'), jack: (far) => machine(JACK, far === 'far'),
  bulbs: (k) => lampsOf(SLOT, k, 0.0615), crown: (k) => lampsOf(JACK, k, 0.067),
  reel: () => new Shape().rod(-0.0445, 0.0445, 0, 0, R0, REEL, 40, { cap: DARK, e: 0.002, wrap: 1 }),
  wide: () => new Shape().rod(-0.0485, 0.0485, 0, 0, R0, REEL, 40, { cap: DARK, e: 0.002, wrap: 1 }),
  lever: () => new Shape().turned(0, 0, 0, [[0.0115, -0.01], [0.0105, 0.30]], GOLD, 10).turned(0, 0.29, 0, [[0.012, 0], [0.026, 0.008], [0.036, 0.024], [0.039, 0.042], [0.036, 0.060], [0.026, 0.074], [0.012, 0.081], [0, 0.082]], KNOB, 20).turned(0, 0.278, 0, [[0.016, 0], [0.019, 0.006], [0.016, 0.014]], GOLD, 12),
  chips: (n) => new Shape().turned(0, 0, 0, [[0, 0], [0.056, 0], [0.056, 0.0108 * n], [0.056, 0.0108 * n]], [EDGE, { ...EDGE, r: [EDGE.r[0], EDGE.r[3] - (EDGE.r[3] - EDGE.r[1]) * (n / 10), EDGE.r[2], EDGE.r[3]] }, EDGE], 28, 1).turned(0, 0.0108 * n, 0, [[0.056, 0], [0, 0.0004]], mat('#f1e9d2', 0, 0.5), 28),
  lid: () => { const s = new Shape(), n = 28, c = s.p([0, 0.0012, 0], [0, 1, 0], CHIP, 0.5, 0.5); let a = null; for (let i = 0; i <= n; i++) { const t = (i / n) * TAU, q = s.p([Math.cos(t) * 0.0555, 0.0012, Math.sin(t) * 0.0555], [0, 1, 0], CHIP, 0.5 + 0.5 * Math.cos(t), 0.5 + 0.5 * Math.sin(t)); if (a != null) s.tri(c, a, q); a = q; } return s; },
  // what its sign says: how many miners play here
  says: (n) => { const [a, b, c, d] = [174, 604, 124, 294], z = 0.0632, [sx, sy, sw, sh] = signAt(n); return new Shape().quad([[X(SLOT, a), Y(SLOT, d), z], [X(SLOT, b), Y(SLOT, d), z], [X(SLOT, b), Y(SLOT, c), z], [X(SLOT, a), Y(SLOT, c), z]], [0, 0, 1], tile(sx, sy, sw, sh, 0.5, 1.4), [[0, 1], [1, 1], [1, 0], [0, 0]]); },
  // a light let into the floor: its brass seat, and its glass
  seat: () => new Shape().turned(0, 0, 0, [[0.030, 0], [0.029, 0.006], [0.020, 0.008]], BRASS, 14),
  pip: () => new Shape().turned(0, 0.004, 0, [[0.0195, 0], [0.018, 0.007], [0.011, 0.013], [0, 0.015]], BULB, 12),
  ball: () => new Shape().turned(0, 0, 0, Array.from({ length: 11 }, (_, i) => { const a = -Math.PI / 2 + (i / 10) * Math.PI; return [0.036 * Math.cos(a), 0.036 + 0.036 * Math.sin(a)]; }), BALL, 20),
  // what your machine stands on
  dais: () => new Shape().turned(0, 0, 0, [[0.535, 0], [0.535, 0.022], [0.520, 0.034], [0.492, 0.036]], [DEEP, GOLD, BRASS], 64).turned(0, 0, 0, [[0.492, 0.036], [0.482, 0.052], [0, 0.0525]], [BRASS, BLACK], 64),
};
// a chip's lid can lie on a whole stack or fly by itself

// ── paintings ────────────────────────────────────────────────────────────────────────
// what is on the reels, drawn round 0, 0 in a square of about 84
const ON = [
  (c) => noteMark(c, 74, '#0b7a4c'),
  (c) => { c.fillStyle = '#c3282d'; c.strokeStyle = '#5b0c10'; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-30, -36); c.lineTo(32, -36); c.lineTo(32, -20); c.quadraticCurveTo(6, 4, 4, 38); c.lineTo(-18, 38); c.quadraticCurveTo(-16, 2, 8, -18); c.lineTo(-16, -18); c.lineTo(-18, -8); c.lineTo(-30, -8); c.closePath(); c.fill(); c.stroke(); },
  (c) => { const g = c.createLinearGradient(-30, -30, 30, 30); g.addColorStop(0, '#b9ffe0'); g.addColorStop(0.5, '#18a86d'); g.addColorStop(1, '#04513a'); c.fillStyle = g; c.strokeStyle = '#04402d'; c.lineWidth = 2.6; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-20, -30); c.lineTo(20, -30); c.lineTo(38, -8); c.lineTo(0, 36); c.lineTo(-38, -8); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.moveTo(-38, -8); c.lineTo(38, -8); c.moveTo(-20, -30); c.lineTo(-13, -8); c.lineTo(0, 36); c.lineTo(13, -8); c.lineTo(20, -30); c.stroke(); },
  (c) => { for (const y of [-24, 0, 24]) { c.fillStyle = '#16251f'; c.fillRect(-36, y - 9, 72, 18); c.strokeStyle = '#c99a4b'; c.lineWidth = 2.6; c.strokeRect(-34, y - 7, 68, 14); } },
  (c) => { const g = c.createLinearGradient(-30, 0, 30, 0); g.addColorStop(0, '#f8dd9a'); g.addColorStop(0.6, '#d9a441'); g.addColorStop(1, '#8a5a16'); c.fillStyle = g; c.strokeStyle = '#5b3a0c'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-34, 24); c.quadraticCurveTo(-22, 14, -21, -8); c.quadraticCurveTo(-18, -36, 0, -36); c.quadraticCurveTo(18, -36, 21, -8); c.quadraticCurveTo(22, 14, 34, 24); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.arc(0, 30, 7, 0, TAU); c.fill(); c.stroke(); },
  (c) => { c.fillStyle = '#c3282d'; c.strokeStyle = '#5b0c10'; c.lineWidth = 2.4; for (const [x, y] of [[-17, 18], [17, 22]]) { c.beginPath(); c.arc(x, y, 15, 0, TAU); c.fill(); c.stroke(); } c.strokeStyle = '#1c6b43'; c.lineWidth = 4; c.beginPath(); c.moveTo(-15, 4); c.quadraticCurveTo(-8, -22, 12, -34); c.quadraticCurveTo(16, -10, 17, 8); c.stroke(); c.fillStyle = '#239a5f'; c.beginPath(); c.ellipse(24, -30, 14, 7, 0.4, 0, TAU); c.fill(); },
  (c) => { c.strokeStyle = '#6d4a18'; c.lineWidth = 17; c.lineCap = 'butt'; const u = () => { c.beginPath(); c.moveTo(-24, 34); c.quadraticCurveTo(-34, -30, 0, -30); c.quadraticCurveTo(34, -30, 24, 34); c.stroke(); }; u(); c.strokeStyle = '#e3bd6e'; c.lineWidth = 11; u(); c.fillStyle = '#5b3a0c'; for (const [x, y] of [[-24, 16], [-26, -6], [-14, -24], [14, -24], [26, -6], [24, 16]]) { c.beginPath(); c.arc(x, y, 2.6, 0, TAU); c.fill(); } },
  (c) => { c.save(); c.rotate(0.7); c.fillStyle = '#7a4a22'; c.fillRect(-4, -26, 8, 66); c.fillStyle = '#c9d6cf'; c.strokeStyle = '#2a3732'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-40, -8); c.quadraticCurveTo(0, -44, 40, -8); c.quadraticCurveTo(0, -26, -40, -8); c.closePath(); c.fill(); c.stroke(); c.restore(); },
];
// the sign's picture for miners: a pickaxe, lit
const pickaxe = (c) => { c.rotate(0.72); c.shadowColor = 'rgba(255,200,110,.9)'; c.shadowBlur = 14; c.fillStyle = '#ffdf9c'; c.fillRect(-4, -24, 8, 60); c.beginPath(); c.moveTo(-36, -8); c.quadraticCurveTo(0, -42, 36, -8); c.quadraticCurveTo(0, -24, -36, -8); c.closePath(); c.fill(); };
export const drawOn = (c, i, s = 1) => { c.save(); c.scale(s, s); ON[((i % ON.length) + ON.length) % ON.length](c); c.restore(); };
function sheet(pic) {
  const cv = canvasOf(A, A), c = cv.getContext('2d'); c.fillStyle = '#0d4f37'; c.fillRect(0, 0, A, A);
  for (const [M, k] of [[SLOT, 'slot'], [JACK, 'jack']]) { const im = pic(k); if (im) c.drawImage(im, M.x, 0, M.w, M.h); }
  // the reels' strip: eight things on ivory
  const [x, y, w, h] = STRIP; c.fillStyle = '#efe6cc'; c.fillRect(x - 4, y - 4, w + 8, h + 8); for (let i = 0; i < 8; i++) { c.save(); c.translate(x + w / 2, y + (i + 0.5) * (h / 8)); c.strokeStyle = 'rgba(110,84,40,.35)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-w / 2, -h / 16); c.lineTo(w / 2, -h / 16); c.stroke(); drawOn(c, i, 1.12); c.restore(); }
  // a chip from above
  { const [cx, cy, q] = [TOP[0] + 124, TOP[1] + 124, 124]; c.save(); c.translate(cx, cy); c.fillStyle = '#0f6b48'; c.beginPath(); c.arc(0, 0, q + 3, 0, TAU); c.fill(); c.fillStyle = '#f1e9d2'; for (let i = 0; i < 8; i++) { c.beginPath(); const a = (i / 8) * TAU; c.arc(0, 0, q + 3, a - 0.17, a + 0.17); c.arc(0, 0, q * 0.76, a + 0.17, a - 0.17, true); c.closePath(); c.fill(); } c.lineWidth = 4; c.strokeStyle = '#f1e9d2'; c.beginPath(); c.arc(0, 0, q * 0.69, 0, TAU); c.stroke(); c.fillStyle = '#f1e9d2'; c.beginPath(); c.arc(0, 0, q * 0.6, 0, TAU); c.fill(); noteMark(c, 104, '#0b6b45'); c.restore(); }
  // the signs
  for (let n = 1; n <= 20; n++) { const [x, y, w, h] = signAt(n); c.save(); c.beginPath(); c.rect(x - 2, y - 2, w + 4, h + 4); c.clip(); const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#04140e'); g.addColorStop(1, '#0a3225'); c.fillStyle = g; c.fillRect(x - 2, y - 2, w + 4, h + 4); c.strokeStyle = 'rgba(240,206,140,.5)'; c.lineWidth = 3; c.strokeRect(x + 6, y + 6, w - 12, h - 12); c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = '400 74px "Limelight","Josefin Sans",Georgia,serif'; const T = n < 20 ? String(n) : '20+', tw = c.measureText(T).width, x0 = x + (w - tw - 66) / 2; c.save(); c.translate(x0 + 26, y + h / 2 + 2); c.scale(0.82, 0.82); pickaxe(c); c.restore(); c.shadowColor = 'rgba(255,200,110,.95)'; c.shadowBlur = 16; c.fillStyle = '#fff1cb'; for (let k = 0; k < 2; k++) c.fillText(T, x0 + 64, y + h / 2 + 5); c.restore(); }
  // a stack of ten from the side
  { const [sx, sy, sw, sh] = SIDE, r = seeded(5); c.save(); c.beginPath(); c.rect(sx - 4, sy - 4, sw + 8, sh + 8); c.clip(); for (let j = 0; j < 10; j++) { const yy = sy + (j * sh) / 10; c.fillStyle = j % 2 ? '#0e6343' : '#107350'; c.fillRect(sx - 4, yy, sw + 8, sh / 10); c.fillStyle = '#f1e9d2'; const o = r() * 0.6 - 0.3; for (let i = -1; i < 9; i++) c.fillRect(sx + ((i + 0.5 + o * 0.35) / 8) * sw - 17, yy, 34, sh / 10); c.fillStyle = 'rgba(2,20,12,.75)'; c.fillRect(sx - 4, yy, sw + 8, 1.6); c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(sx - 4, yy + 2, sw + 8, 1.6); } c.restore(); }
  return cv;
}
// The floor from straight above: a roulette wheel. Its numbers run round the rim in red and
// black, and inside them is green cloth with brass laid into it
const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const RING = [0.80, 0.955];                                            // where its numbers run, in floor radii
function ground() {
  const S = 1536, R = S / 2, cv = canvasOf(S, S), c = cv.getContext('2d'), r = seeded(77); c.translate(R, R);
  const cloth = c.createRadialGradient(-R * 0.1, -R * 0.2, 0, 0, 0, R); cloth.addColorStop(0, '#17885a'); cloth.addColorStop(0.6, '#0f6845'); cloth.addColorStop(1, '#0a4a32'); c.fillStyle = cloth; c.fillRect(-R, -R, S, S);
  for (let i = 0; i < 26000; i++) { const a = r() * TAU, q = Math.sqrt(r()) * R * 0.8; c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.045)' : 'rgba(0,20,10,.09)'; c.fillRect(Math.cos(a) * q, Math.sin(a) * q, 1 + r() * 2.4, 1); }
  const brass = c.createLinearGradient(-R, -R, R, R); for (const [q, v] of [[0, '#fbe9bb'], [0.25, '#b98a45'], [0.45, '#f0d08c'], [0.65, '#9a6f31'], [1, '#e8c680']]) brass.addColorStop(q, v);
  const [r0, r1] = [RING[0] * R, RING[1] * R], n = WHEEL.length, seg = TAU / n;
  WHEEL.forEach((v, i) => {
    const a = i * seg, b = a + seg; c.beginPath(); c.arc(0, 0, r1, a, b); c.arc(0, 0, r0, b, a, true); c.closePath(); const g = c.createRadialGradient(0, 0, r0, 0, 0, r1), red = i % 2; g.addColorStop(0, v === 0 ? '#07663f' : red ? '#7c1417' : '#0c0f10'); g.addColorStop(0.55, v === 0 ? '#12a067' : red ? '#c02327' : '#23292b'); g.addColorStop(1, v === 0 ? '#0a7a4c' : red ? '#8f181c' : '#111517'); c.fillStyle = g; c.fill();
    c.save(); c.rotate(a + seg / 2); c.translate(r1 - R * 0.045, 0); c.rotate(-Math.PI / 2); c.fillStyle = '#f6eed6'; c.font = `700 ${Math.round(R * 0.062)}px "Limelight","Josefin Sans",Georgia,serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(v), 0, 0); c.restore();
  });
  c.strokeStyle = brass; c.lineWidth = R * 0.0075; for (let i = 0; i < n; i++) { const a = i * seg; c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); c.stroke(); }
  c.beginPath(); c.arc(0, 0, (r0 + r1 * 1.25) / 2.25, 0, TAU); c.lineWidth = R * 0.004; c.stroke();
  for (const [q, w] of [[RING[1], 0.016], [RING[0], 0.018]]) { c.beginPath(); c.arc(0, 0, R * q, 0, TAU); c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = R * (w + 0.006); c.stroke(); c.strokeStyle = brass; c.lineWidth = R * w; c.stroke(); }
  // the wooden rim
  c.beginPath(); c.arc(0, 0, R * 1.02, 0, TAU); c.arc(0, 0, R * 0.964, 0, TAU, true); c.fillStyle = '#3c1d0f'; c.fill();
  // brass in the cloth: a sunburst and its fans, as on the machines
  const m = 24; for (let i = 0; i < m; i++) { c.save(); c.rotate((i * TAU) / m); c.fillStyle = brass; const l = i % 2 ? 0.60 : 0.72; c.beginPath(); c.moveTo(R * 0.34, -R * 0.0035); c.lineTo(R * l, -R * 0.0012); c.lineTo(R * l, R * 0.0012); c.lineTo(R * 0.34, R * 0.0035); c.closePath(); c.fill(); c.restore(); }
  c.strokeStyle = brass; for (const [q, w] of [[0.745, 0.004], [0.755, 0.0018]]) { c.beginPath(); c.arc(0, 0, R * q, 0, TAU); c.lineWidth = R * w; c.stroke(); }
  for (let i = 0; i < m; i++) { c.save(); c.rotate(((i + 0.5) * TAU) / m); c.translate(R * 0.745, 0); for (const q of [0.03, 0.052, 0.074]) { c.lineWidth = R * 0.0028; c.beginPath(); c.arc(0, 0, R * q, Math.PI / 2 + 0.2, Math.PI * 1.5 - 0.2); c.stroke(); } c.restore(); }
  return cv;
}
// the wall under an upper floor: green marble between brass pilasters, a row of lights along it
function bay() {
  const cv = canvasOf(256, 512), c = cv.getContext('2d'), r = seeded(31); const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#0c4a35'); g.addColorStop(1, '#06271c'); c.fillStyle = g; c.fillRect(0, 0, 256, 512); c.lineJoin = 'round';
  for (let i = 0; i < 26; i++) { let x = r() * 256, y = r() * 512; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (r() - 0.4) * 60; y += (r() - 0.5) * 50; c.lineTo(x, y); } c.strokeStyle = `rgba(190,232,208,${0.06 + 0.16 * r()})`; c.lineWidth = 0.7 + r() * 1.8; c.stroke(); }
  const b = c.createLinearGradient(0, 0, 46, 0); for (const [q, v] of [[0, '#4a3010'], [0.3, '#f0d08c'], [0.55, '#b0813f'], [1, '#3c260c']]) b.addColorStop(q, v); c.fillStyle = b; c.fillRect(0, 60, 40, 420); c.fillStyle = 'rgba(0,0,0,.35)'; for (const x of [9, 19, 29]) c.fillRect(x, 74, 2.4, 392);
  c.strokeStyle = '#d3a95f'; c.lineWidth = 5; for (const q of [0, 20, 40]) { c.beginPath(); c.moveTo(66 + q, 430 - q * 1.6); c.lineTo(148, 330 - q * 1.6); c.lineTo(230 - q, 430 - q * 1.6); c.stroke(); }
  for (const y of [16, 496]) { c.fillStyle = '#5a3c16'; c.fillRect(0, y - 17, 256, 34); c.fillStyle = b; c.fillStyle = '#d3a95f'; c.fillRect(0, y - 14, 256, 4); c.fillRect(0, y + 10, 256, 4); for (let x = 16; x < 256; x += 32) { const q = c.createRadialGradient(x, y, 0, x, y, 11); q.addColorStop(0, '#fffbe6'); q.addColorStop(0.45, '#ffdf96'); q.addColorStop(1, 'rgba(255,190,90,0)'); c.fillStyle = q; c.fillRect(x - 11, y - 11, 22, 22); } }
  return cv;
}

// ── the works ────────────────────────────────────────────────────────────────────────
const ease = (q) => 1 - (1 - Math.min(1, Math.max(0, q))) ** 3, step8 = TAU / 8;
export const FRONT = Math.PI / 2 - 0.42;
// a pool's own row of lights: how far out it begins, how far in it ends, how many
const wayOf = (E, p, k) => { const a = p.r - 0.33 * k, b = p.f === 1 ? 0.555 * k * BIG * 0.94 + 0.05 : E.floors[p.f - 2].R + 0.07, n = Math.max(2, Math.round((a - b) / 0.088) + 1); return [a, b, n]; };

export function createCasino(pic, ready) {
  const T = createStage({
    parts: PARTS, paint: { sheet: () => [sheet(pic)], floor: () => [ground()], bay: () => [bay(), true] },
    rim: [[[0.0, -0.058], [0.024, -0.052], [0.040, -0.028], [0.036, 0.008], [0.016, 0.026], [-0.020, 0.024], [-0.040, 0.004]], WOOD], foot: [[[-0.06, -0.21], [0.03, -0.19], [0.03, -0.15], [-0.01, -0.14], [-0.01, -0.05]], [BRASS, BRASS, BRASS, BLACK]],
  }); if (!T) return null;
  const { F, S, P } = T, turned = new Map(); let ballAt = 0.6, own = { from: [0, 0, 0], to: [0, 0, 0], t: -1e9, on: false };
  // where the reels of machine i are: they turn while its share is played, and stop one after the other
  const reels = (i, b, q) => {
    let r = turned.get(i); if (!r) { const s = seeded(i * 733 + 11); s(); r = { seed: -1, from: [0, 0, 0], to: [0, 1, 2].map(() => Math.floor(s() * 8) * step8) }; turned.set(i, r); }
    if (b && b.seed !== r.seed) { const s = seeded((b.seed % 99991) + 3); s(); r.seed = b.seed; r.from = r.to; r.to = r.from.map((v, j) => v + (2 + j) * TAU + Math.floor(s() * 8) * step8); }
    return r.to.map((v, j) => (b ? r.from[j] + (v - r.from[j]) * ease((q - 0.05) / (0.27 + 0.09 * j)) : v));
  };
  return {
    lost: T.lost, destroy: T.destroy,
    // busy: the shares being played { p, q, b }; k: how large things are
    draw(E, t, busy, k) {
      if (!T.begin(E, t, ready)) return F.canvas; const dt = T.step(t); if (!E.quiet) ballAt -= dt / 4200 * TAU * (1 + 2.2 * E.lit) * 0.5;
      const here = new Map(busy.map((b) => [b.p, b])), u = E.unit(), far = u * k < 46 ? 'far' : undefined, yours = E.pools[0], blink = E.quiet ? 0 : Math.floor(t / 150) % 3;
      // shadows
      for (const p of E.pools) { const f = T.facing(E, p.own ? FRONT : p.a); if (p.own) T.shade(p.x, p.y + 0.052 * k, p.z, 1.14 * k * BIG, 0.86 * k * BIG, f, 0.85); else T.shade(p.x, p.y, p.z, 0.86 * k, 0.74 * k, f, 0.8); if (u > 7.5) for (const b of p.bulbs) T.shade(b.x, b.y, b.z, 0.19 * k, 0.19 * k, 0, 0.6); }
      F.draw(S('dais'), { x: yours.x, y: yours.y, z: yours.z, scale: k * BIG * 0.94 }); F.flush(true);
      F.draw(S('dais'), { x: yours.x, y: yours.y, z: yours.z, scale: k * BIG * 0.94 });
      // the ball, on its way round the wheel
      { const f = E.floors[0], r = f.R * (RING[0] + 0.045); F.draw(S('ball'), { x: Math.cos(ballAt) * r, y: f.y, z: Math.sin(ballAt) * r, scale: k }); }
      // yours: its lights run while something comes in, and its reels turn
      if (E.lit > 0.55 && !own.on && t - own.t > 1300) { const s = seeded(((t | 0) % 9973) + 7); s(); own = { on: true, t, from: own.to, to: own.to.map((v, j) => v + (2 + j) * TAU + Math.floor(s() * 8) * step8) }; } if (E.lit < 0.3) own.on = false;
      const all = [], ringed = 28, chase = E.quiet ? 0 : (t / 90) % ringed; if (!far || u > 24) for (let j = 0; j < ringed; j++) { const a = (j / ringed) * TAU, d = E.lit > 0.05 ? Math.min(...[0, 1, 2, 3].map((q) => { const v = (((j - chase - (q * ringed) / 4) % ringed) + ringed) % ringed; return Math.min(v, ringed - v); })) : 9; all.push([yours.x + Math.cos(a) * 0.505 * k * BIG * 0.94, yours.y + 0.034 * k * BIG * 0.94, yours.z + Math.sin(a) * 0.505 * k * BIG * 0.94, E.lit * Math.exp(-d * d * 0.35), 0.8]); }
      for (const p of E.pools) {
        const b = here.get(p), q = b ? b.q : -1, M = p.own ? JACK : SLOT, z = p.own ? k * BIG : k, turn = T.facing(E, p.own ? FRONT : p.a), U = { x: p.x, y: p.y + (p.own ? 0.052 * k * BIG * 0.94 : 0), z: p.z, scale: z, turn, painting: P.sheet };
        F.draw(S(p.own ? 'jack' : 'slot', far), U);
        if (!far) {
          const a = p.own ? own.to.map((v, j) => (E.quiet ? v : own.from[j] + (v - own.from[j]) * ease((t - own.t) / (800 + 260 * j)))) : reels(p.i, E.quiet ? null : b && b.b, q);
          for (let j = 0; j < 3; j++) F.draw(S(p.own ? 'wide' : 'reel'), { ...U, move: reelAt(M, j), spin: a[j] });
          // its lever
          const down = p.own ? (E.quiet ? 0 : Math.max(0, 1 - Math.abs((t - own.t) / 260 - 1))) : q < 0 ? 0 : q < 0.055 ? q / 0.055 : Math.max(0, 1 - (q - 0.075) / 0.13); F.draw(S('lever'), { ...U, move: [X(M, M.body[1]) + 0.044, 0.30, 0.03], spin: 0.16 + 1.25 * ease(Math.min(1, down)) });
          if (!p.own) F.draw(S('says', Math.max(1, Math.min(20, p.n))), U);
          // the lights on its sign
          const lit = p.own ? E.lit : p.glow; for (let j = 0; j < 3; j++) F.draw(S(p.own ? 'crown' : 'bulbs', j), { ...U, glow: lit > 0.06 ? (j === blink ? 1 : 0.18) * Math.min(1, 0.3 + lit) + 0.22 * (1 - lit) : 0.34, lamp: [1.55, 1.18, 0.62] });
        }
        if (!p.own) {
          const [a, c, n] = wayOf(E, p, k), C = Math.cos(p.a), D = Math.sin(p.a), s = q < 0 ? -9 : (q - 0.40) / 0.46;
          if (u > 16) for (let j = 0; j < n; j++) { const r = a + ((c - a) * j) / (n - 1), d = (j / (n - 1) - s * 1.12 + 0.06) * (n - 1), on = q < 0 ? 0 : d > 0 ? Math.exp(-d * d * 1.6) : Math.exp(-d * d * 0.16); all.push([C * r, p.y, D * r, on]); }
        }
        if (u > 7.5) for (const b2 of p.bulbs) {
          const n = 5 + Math.floor(b2.tone * 5.99), gone = t - b2.lit, fly = !E.quiet && gone >= 0 && gone < 300 ? gone / 300 : -1, h = 0.0108 * n; F.draw(S('chips', n), { x: b2.x, y: b2.y, z: b2.z, scale: k * 1.12, turn: b2.tone * 9, painting: P.sheet }); F.draw(S('lid'), { x: b2.x, y: b2.y + h * k * 1.12, z: b2.z, scale: k * 1.12, turn: b2.tone * 9, painting: P.sheet });
          // the chip that is played
          if (fly >= 0) { const [ex, ez] = from(p.x, p.z, turn, z, [0.13, 0.14]), ey = p.y + 0.44 * z, e = fly * fly * (3 - 2 * fly), y0 = b2.y + h * k * 1.12; F.draw(S('chips', 1), { x: b2.x + (ex - b2.x) * e, y: y0 + (ey - y0) * e + 0.34 * k * Math.sin(Math.PI * fly), z: b2.z + (ez - b2.z) * e, scale: k * 1.12, spin: fly * 7, painting: P.sheet }); F.draw(S('lid'), { x: b2.x + (ex - b2.x) * e, y: y0 + (ey - y0) * e + 0.34 * k * Math.sin(Math.PI * fly) + 0.012 * k, z: b2.z + (ez - b2.z) * e, scale: k * 1.12, spin: fly * 7, painting: P.sheet }); }
        }
      }
      for (const [x, y, z, on, w = 1] of all) { F.draw(S('seat'), { x, y, z, scale: k * w }); F.draw(S('pip'), { x, y, z, scale: k * w, glow: 0.16 + 0.84 * on, lamp: on > 0.05 ? [1.35, 1.5, 0.95] : [1.3, 1.0, 0.55] }); }
      F.flush(); return F.canvas;
    },
    // where a pool's lights are on their way, for the glow over it: [x, z] on its floor
    runner(E, p, q, k) { const [a, c] = wayOf(E, p, k), s = (q - 0.40) / 0.46; if (s < 0 || s > 1.02) return null; const r = a + (c - a) * Math.min(1, s * 1.12); return [Math.cos(p.a) * r, Math.sin(p.a) * r]; },
  };
}
export const CASINO = { own: { w: SIZE.jack[0] * BIG * 1.06, h: SIZE.jack[1] * BIG + 0.06 }, other: { w: SIZE.slot[0] * 1.1, h: SIZE.slot[1] }, big: BIG, sign: { own: 0.86 * SIZE.jack[1], other: 0.835 * SIZE.slot[1] } };
