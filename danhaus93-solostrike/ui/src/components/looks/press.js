// Greenback's Pulse: the money printer. Your pool is a printing press in the middle, with its
// rollers and flywheel turning; every other pool is a screw press of its own, and a belt
// carries its fresh notes into yours. A share brings one press down, and a note runs in.
// Gavin, of what stood here before: "I still dont think the greenback pulse is in par. We need
// something else." It is built and lit like a real machine (forge.js), not drawn in ink.
import { Shape, createForge, mat, shift, turnX, turnY } from './forge.js';
import { canvasOf, seeded } from './solid.js';
import { noteFace, noteMark, useGlyph } from './stack.js';

const TAU = Math.PI * 2;
// what things are made of
const GREEN = mat('#0f6b48', 0, 0.16), DEEP = mat('#0a4430', 0, 0.2), BLACK = mat('#16201c', 0, 0.2), BRASS = mat('#d8a94e', 1, 0.26), GOLD = mat('#f0c96c', 1, 0.16), STEEL = mat('#c6d2cc', 1, 0.24), IRON = mat('#46534d', 0.75, 0.42), RUBBER = mat('#1d2722', 0, 0.62), BELT = mat('#24332b', 0, 0.7, 0, 2), PAPER = mat('#e3efd4', 0, 0.85), WOOD = mat('#6d4522', 0, 0.42), INK = mat('#074a30', 0, 0.03, 1), WINDOW = mat('#1a8a58', 0, 0.08, 1), RIM = mat('#e2b557', 1, 0.3), STONE = mat('#22302a', 0, 0.3);
const tile = (x, y, w, h) => mat('#ffffff', 0, 0.8, 0, 1, [x / 1024, y / 1024, (x + w) / 1024, (y + h) / 1024]);
const NOTE = tile(2, 2, 508, 224), EDGE = tile(2, 262, 508, 116), ENDS = tile(2, 390, 252, 116), SIGN = tile(516, 4, 248, 248), PLATE = tile(516, 262, 380, 118);

// ── paintings ────────────────────────────────────────────────────────────────────────
// notes, their edges in a pile, the medal with the B, the maker's plate: all on one sheet
function sheet(k) {
  const cv = canvasOf(1024, 1024), c = cv.getContext('2d'), r = seeded(19); c.drawImage(noteFace(k), 0, 0, 512, 228);
  const pile = (x, y, w, h, band) => { c.fillStyle = '#dbe9cc'; c.fillRect(x, y, w, h); for (let q = y + 2; q < y + h; q += 3) { c.fillStyle = `rgba(22,84,56,${0.16 + 0.42 * r()})`; c.fillRect(x + (r() < 0.2 ? r() * w * 0.2 : 0), q, w, 0.9 + r() * 1.1); } if (band) { c.fillStyle = '#f7f4e2'; c.fillRect(x + w / 2 - 44, y, 88, h); c.fillStyle = '#b23a22'; c.fillRect(x + w / 2 - 36, y, 5, h); c.fillRect(x + w / 2 + 31, y, 5, h); } };
  pile(0, 260, 512, 120, true); pile(0, 388, 256, 120, false);
  // the medal
  c.save(); c.translate(640, 128); const g = c.createRadialGradient(-30, -40, 10, 0, 0, 128); g.addColorStop(0, '#2aa873'); g.addColorStop(0.7, '#0f6b48'); g.addColorStop(1, '#083b28'); c.fillStyle = g; c.fillRect(-128, -128, 256, 256); c.strokeStyle = 'rgba(240,201,108,.9)'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 104, 0, TAU); c.stroke(); c.lineWidth = 1.6; for (let j = 0; j < 4; j++) { c.beginPath(); for (let i = 0; i <= 400; i++) { const a = (i / 400) * TAU, q = 88 + 9 * Math.cos(26 * a + (j * TAU) / 4); if (i) c.lineTo(Math.cos(a) * q, Math.sin(a) * q); else c.moveTo(q, 0); } c.stroke(); } noteMark(c, 118, '#ffe9ae'); c.restore();
  // the plate
  { const g2 = c.createLinearGradient(514, 260, 700, 380); g2.addColorStop(0, '#f3d690'); g2.addColorStop(0.5, '#c79a4b'); g2.addColorStop(1, '#e9c67a'); c.fillStyle = g2; c.fillRect(514, 260, 384, 122); c.strokeStyle = '#5a3c12'; c.lineWidth = 4; c.strokeRect(524, 270, 364, 102); c.save(); c.translate(706, 321); noteMark(c, 84, '#4a300c'); c.fillStyle = '#4a300c'; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) c.fillRect(s * (62 + i * 24) - 7, -26 + i * 4, 14, 52 - i * 8); c.restore(); }
  return cv;
}
// a printing plate: the note cut into brass
function plate(k) { const cv = canvasOf(512, 256), c = cv.getContext('2d'); c.drawImage(noteFace(k), 0, 0, 512, 256); c.globalCompositeOperation = 'color'; c.fillStyle = '#c58e33'; c.fillRect(0, 0, 512, 256); c.globalCompositeOperation = 'multiply'; c.fillStyle = '#e2b562'; c.fillRect(0, 0, 512, 256); c.globalCompositeOperation = 'source-over'; c.strokeStyle = '#6d4a18'; c.lineWidth = 6; c.strokeRect(0, 0, 512, 256); return cv; }
const lathe = (c, r0, r1, n, k) => { const m = n * 14; for (let j = 0; j < k; j++) { c.beginPath(); for (let i = 0; i <= m; i++) { const t = (i / m) * TAU, r = (r0 + r1) / 2 + ((r1 - r0) / 2) * Math.cos(n * t + (TAU * j) / k); if (i) c.lineTo(r * Math.cos(t), r * Math.sin(t)); else c.moveTo(r, 0); } c.stroke(); } };
// the floor: a note's lathe-work laid in brass and pale stone into green
function ground() {
  const S = 1024, R = S / 2, cv = canvasOf(S, S), c = cv.getContext('2d'); c.translate(R, R); const g = c.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, '#1b6a4b'); g.addColorStop(0.55, '#11513a'); g.addColorStop(1, '#0a3526'); c.fillStyle = g; c.fillRect(-R, -R, S, S);
  c.lineWidth = 1.7; c.strokeStyle = 'rgba(196,236,208,.34)'; lathe(c, R * 0.60, R * 0.86, 36, 8); c.strokeStyle = 'rgba(196,236,208,.20)'; lathe(c, R * 0.36, R * 0.63, 24, 8); c.strokeStyle = 'rgba(236,200,116,.85)'; c.lineWidth = 2.2; lathe(c, R * 0.885, R * 0.955, 72, 3); for (const [q, w] of [[0.965, 5], [0.875, 4], [0.35, 4]]) { c.lineWidth = w; c.beginPath(); c.arc(0, 0, R * q, 0, TAU); c.stroke(); } return cv;
}
// a bay of the works below: green iron pillars, a tall window with light behind it
function bay() {
  const cv = canvasOf(256, 512), c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, '#0d4a34'); g.addColorStop(0.5, '#15694a'); g.addColorStop(1, '#0b3d2b'); c.fillStyle = g; c.fillRect(0, 0, 256, 512);
  const x = 146, r = 62, y0 = 168, y1 = 430, arch = (q) => { c.beginPath(); c.moveTo(x - r - q, y1 + q); c.lineTo(x - r - q, y0); c.arc(x, y0, r + q, Math.PI, 0); c.lineTo(x + r + q, y1 + q); c.closePath(); }; arch(15); c.fillStyle = '#c79a4b'; c.fill(); arch(9); c.fillStyle = '#083123'; c.fill(); arch(0); const w = c.createLinearGradient(0, 100, 0, y1); w.addColorStop(0, '#ffe9ad'); w.addColorStop(0.5, '#f0bd5c'); w.addColorStop(1, '#a86a20'); c.fillStyle = w; c.fill(); c.save(); c.clip(); c.fillStyle = '#083123'; c.fillRect(x - 3, 90, 6, 360); for (let y = y0 - 34; y < y1; y += 44) c.fillRect(x - r, y, 2 * r, 5); c.restore();
  const p = c.createLinearGradient(14, 0, 62, 0); p.addColorStop(0, '#0a3526'); p.addColorStop(0.35, '#2f9a70'); p.addColorStop(1, '#072a1d'); c.fillStyle = p; c.fillRect(14, 40, 46, 440); c.fillStyle = '#d8a94e'; for (const y of [30, 52, 462, 484]) c.fillRect(8, y, 58, 9); return cv;
}

// ── the machines ─────────────────────────────────────────────────────────────────────
const NIP = 0.555, CYL = 0.165;                                              // where the paper goes between its two cylinders
const HALL = {
  big() {
    const s = new Shape(); s.box(0, 0, 0, 1.16, 0.045, 1.06, STONE, 0.012); s.box(0, 0.045, 0, 1.07, 0.05, 0.97, DEEP, 0.012); s.box(0, 0.094, 0, 1.085, 0.014, 0.985, BRASS, 0.005); s.box(0, 0.104, 0, 1.035, 0.008, 0.935, DEEP, 0.003);
    // its two sides, of cast iron in green enamel, lined in brass
    const arch = [...Array(37)].map((_, i) => { const t = Math.PI * (1 - i / 36), q = 2 / 2.6; return [0.37 * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** q, 0.50 + 0.52 * Math.abs(Math.sin(t)) ** q]; }), P = [[-0.37, 0.105], ...arch, [0.37, 0.105], [0.26, 0.105], [0.235, 0.150], [0.16, 0.195], [0, 0.225], [-0.16, 0.195], [-0.235, 0.150], [-0.26, 0.105]], small = (k, dy) => P.map(([z, y]) => [z * k, 0.56 + (y - 0.56) * k + dy]);
    for (const q of [1, -1]) { const a = q * 0.375, b = q * 0.445, o = q * 0.462; s.plate(Math.min(a, b), Math.max(a, b), P, GREEN, 0.016, GREEN); s.plate(Math.min(b, o), Math.max(b, o), small(0.84, 0), DEEP, 0.010, BRASS); for (const [z, y] of [[-0.31, 0.14], [0.31, 0.14], [-0.32, 0.5], [0.32, 0.5], [-0.17, 0.91], [0.17, 0.91]]) s.rod(Math.min(b, o) , Math.max(b, o) + (q > 0 ? 0.008 : 0), y, z, 0.017, GOLD, 10); }
    for (const [y, z] of [[0.93, 0.165], [0.93, -0.165], [0.17, 0.31], [0.17, -0.31]]) s.rod(-0.40, 0.40, y, z, 0.017, BRASS, 12);
    // the ink trough, lit from inside
    s.box(0, 0.925, 0, 0.72, 0.105, 0.20, BLACK, 0.014); for (const q of [1, -1]) s.box(0, 0.948, q * 0.101, 0.60, 0.058, 0.012, WINDOW, 0.004); s.box(0, 1.03, 0, 0.76, 0.018, 0.24, BRASS, 0.006); s.box(0, 1.044, 0, 0.71, 0.008, 0.19, BLACK, 0.003);
    // the medal on top of it
    s.box(0, 1.048, 0, 0.16, 0.03, 0.07, BRASS, 0.008);
    s.with(shift(0, 1.205, 0), () => s.with(turnX(Math.PI / 2), () => s.turned(0, 0, 0, [[0, -0.022], [0.118, -0.022], [0.118, 0.022], [0, 0.022]], [DEEP, GOLD, DEEP], 40).turned(0, 0, 0, [[0.116, -0.034], [0.136, -0.030], [0.142, 0], [0.136, 0.030], [0.116, 0.034], [0.110, 0.022]], GOLD, 40)));
    for (const q of [1, -1]) { const m = { ...SIGN, m: [0, 50, 0, 100] }, n = 40, c = s.p([0, 1.205, 0.0235 * q], [0, 0, q], m, 0.5, 0.5); let was = null; for (let i = 0; i <= n; i++) { const t = (i / n) * TAU, k = s.p([Math.cos(t) * 0.115 * q, 1.205 + Math.sin(t) * 0.115, 0.0235 * q], [0, 0, q], m, 0.5 + 0.5 * Math.cos(t), 0.5 - 0.5 * Math.sin(t)); if (was != null) s.tri(c, was, k); was = k; } }
    // where the sheets come out: a table with a pile of them
    s.box(0, 0.105, 0.47, 0.70, 0.13, 0.13, GREEN, 0.012); s.box(0, 0.232, 0.47, 0.72, 0.014, 0.16, BRASS, 0.005); s.box(0, 0.242, 0.47, 0.68, 0.006, 0.125, DEEP, 0.002); s.box(0, 0.246, 0.462, 0.56, 0.05, 0.13, PAPER, 0.003, { top: NOTE, front: EDGE, ends: ENDS });
    // the reel of paper behind
    for (const q of [1, -1]) s.box(q * 0.40, 0.105, -0.44, 0.05, 0.32, 0.10, GREEN, 0.012); s.rod(-0.44, 0.44, 0.37, -0.44, 0.02, STEEL, 12); return s;
  },
  reel() { const s = new Shape(); s.rod(-0.345, 0.345, 0, 0, 0.155, PAPER, 28, { cap: mat('#cfdcbf', 0, 0.8) }); for (const q of [1, -1]) { const a = q * 0.340, b = q * 0.356; s.rod(Math.min(a, b), Math.max(a, b), 0, 0, 0.066, BRASS, 24, { e: 0.005 }); for (let i = 0; i < 3; i++) s.with(turnX((i * TAU) / 3), () => s.rod(Math.min(a, b) - (q < 0 ? 0.005 : 0), Math.max(a, b) + (q > 0 ? 0.005 : 0), 0.043, 0, 0.010, GOLD, 10)); } return s; },
  // bare paper goes in at the back, notes come out at the front
  bare() { return new Shape().web([[-0.44, 0.525], [-0.36, 0.53], [-0.26, 0.545], [-0.14, NIP], [0, NIP]], 0.54, PAPER, 0.243); },
  web() { return new Shape().web([[0, NIP], [0.14, NIP], [0.24, 0.545], [0.32, 0.505], [0.375, 0.44], [0.405, 0.36], [0.425, 0.30]], 0.54, mat('#ffffff', 0, 0.75, 0, 1), 0.243); },
  drum() { return new Shape().rod(-0.365, 0.365, 0, 0, CYL, mat('#ffffff', 0.9, 0.3, 0, 1), 36, { cap: BRASS, wrap: 4 }); },
  roll() { return new Shape().rod(-0.365, 0.365, 0, 0, CYL, STEEL, 36, { cap: BRASS }).rod(-0.372, 0.372, 0, 0, 0.05, GOLD, 16); },
  ink() { return new Shape().rod(-0.36, 0.36, 0, 0, 0.046, mat('#0f8a57', 0, 0.08), 20, { cap: BRASS }); },
  fly() {
    // in the plane of its turning, its middle at nought
    const s = new Shape(), on = (a, f) => s.with(turnX(a), f); s.with(([a, b, c], n) => (n ? [b, -a, c] : [b, -a, c]), () => s.turned(0, 0, 0, [[0.315, -0.028], [0.36, -0.032], [0.372, -0.018], [0.372, 0.018], [0.36, 0.032], [0.315, 0.028], [0.305, 0], [0.315, -0.028]], GREEN, 48).turned(0, 0, 0, [[0.373, -0.012], [0.377, 0], [0.373, 0.012]], GOLD, 48));
    s.rod(-0.045, 0.045, 0, 0, 0.062, BRASS, 24); s.rod(-0.06, 0.06, 0, 0, 0.028, GOLD, 16); for (let i = 0; i < 6; i++) on((i * TAU) / 6, () => { s.box(0, 0.05, 0, 0.03, 0.27, 0.042, GREEN, 0.01); s.rod(-0.018, 0.018, 0.285, 0, 0.026, GREEN, 12); });
    on(0.52, () => { s.rod(-0.115, -0.02, 0.335, 0, 0.014, STEEL, 10); s.rod(-0.115, -0.045, 0.335, 0, 0.026, WOOD, 14); }); return s;
  },
  gear() { const s = new Shape(); s.rod(-0.018, 0.018, 0, 0, 0.150, BRASS, 40, { e: 0.006 }); s.rod(-0.026, 0.026, 0, 0, 0.055, GOLD, 20); for (let i = 0; i < 22; i++) s.with(turnX((i * TAU) / 22), () => s.box(0, 0.146, 0, 0.034, 0.032, 0.022, BRASS, 0.006)); for (let i = 0; i < 5; i++) s.with(turnX((i * TAU) / 5), () => s.rod(-0.021, 0.021, 0.100, 0, 0.024, DEEP, 14)); return s; },

  // the others': a screw press. k: green or black
  small(k) {
    const s = new Shape(k > 1 ? 0.45 : 1), E = k % 2 ? BLACK : GREEN; for (const a of [-1, 1]) for (const b of [-1, 1]) s.turned(a * 0.205, 0, b * 0.15, [[0, 0], [0.034, 0], [0.034, 0.018], [0.024, 0.026]], BRASS, 12);
    s.box(0, 0.024, 0, 0.50, 0.095, 0.40, E, 0.018); s.box(0, 0.117, 0, 0.47, 0.012, 0.37, BRASS, 0.004); s.box(0, 0.126, 0, 0.435, 0.006, 0.335, E, 0.002); s.box(0, 0.129, 0, 0.35, 0.026, 0.26, STEEL, 0.007);
    s.box(0, 0.046, 0.201, 0.20, 0.054, 0.006, BRASS, 0.002, { front: { ...PLATE, m: [120, 90, 0, 100] } }); s.box(0, 0.046, -0.201, 0.20, 0.054, 0.006, BRASS, 0.002, { front: { ...PLATE, m: [120, 90, 0, 100] } });
    for (const q of [1, -1]) s.turned(q * 0.198, 0.129, 0, [[0.040, 0], [0.040, 0.026], [0.030, 0.036], [0.023, 0.044], [0.023, 0.46], [0.031, 0.47], [0.036, 0.49], [0.036, 0.50]], [BRASS, BRASS, BRASS, STEEL, BRASS, BRASS, BRASS], 16);
    s.box(0, 0.625, 0, 0.51, 0.095, 0.135, E, 0.020); for (const q of [1, -1]) { s.box(0, 0.644, q * 0.0685, 0.185, 0.057, 0.006, BRASS, 0.002, { front: { ...PLATE, m: [120, 90, 0, 100] } }); s.turned(q * 0.198, 0.72, 0, [[0.034, 0], [0.034, 0.016], [0.020, 0.028], [0, 0.030]], GOLD, 12); }
    s.turned(0, 0.72, 0, [[0.062, 0], [0.062, 0.03], [0.050, 0.042], [0.030, 0.042]], BRASS, 6); return s;
  },
  screw(k) { const s = new Shape(k ? 0.5 : 1), T = []; if (k) T.push([0.027, 0.41], [0.027, 0.90]); else for (let y = 0.41; y < 0.90; y += 0.016) T.push([0.029, y], [0.0225, y + 0.008]); s.box(0, 0.355, 0, 0.31, 0.045, 0.17, STEEL, 0.009); s.box(0, 0.398, 0, 0.13, 0.022, 0.11, BRASS, 0.006); s.turned(0, 0, 0, T, STEEL, 14); return s; },
  wheel(k) { const s = new Shape(k ? 0.45 : 1); s.turned(0, 0.885, 0, [[0.155, 0.004], [0.172, 0], [0.182, 0.012], [0.172, 0.026], [0.155, 0.022], [0.150, 0.013], [0.155, 0.004]], GOLD, 32); s.turned(0, 0.875, 0, [[0.040, 0], [0.040, 0.05], [0.022, 0.062], [0, 0.064]], BRASS, 16); for (let i = 0; i < 4; i++) s.with(turnY((i * TAU) / 4), () => { s.rod(0.03, 0.156, 0.899, 0, 0.0105, BRASS, 8); s.turned(0.180, 0.895, 0, [[0, 0], [0.018, 0.006], [0.024, 0.022], [0.018, 0.038], [0, 0.044]], GOLD, 10); }); return s; },
  pile() { return new Shape().box(0, 0, 0, 0.30, 1, 0.132, PAPER, 0.002, { top: NOTE, front: EDGE, ends: ENDS }); },
  note() { const s = new Shape(), n = 8, w = 0.22, d = 0.097, h = (u) => 0.016 * Math.sin((u + 0.5) * Math.PI) ; for (let i = 0; i < n; i++) { const a = i / n - 0.5, b = (i + 1) / n - 0.5, sl = (h(b) - h(a)) / (w / n); s.quad([[a * w, h(a), d / 2], [b * w, h(b), d / 2], [b * w, h(b), -d / 2], [a * w, h(a), -d / 2]], [-sl, 1, 0], NOTE, [[i / n, 1], [(i + 1) / n, 1], [(i + 1) / n, 0], [i / n, 0]]); } return s; },
  bottle(k) { const s = new Shape(k ? 0.4 : 1); s.turned(0, 0, 0, [[0, 0], [0.046, 0], [0.054, 0.005], [0.057, 0.014], [0.057, 0.066], [0.054, 0.080], [0.046, 0.092], [0.034, 0.101], [0.026, 0.108], [0.023, 0.116], [0.023, 0.124]], INK, 20); s.turned(0, 0.121, 0, [[0.030, 0], [0.031, 0.004], [0.031, 0.024], [0.027, 0.031], [0.018, 0.034], [0, 0.034]], GOLD, 16); return s; },
  // a belt one long, from its press inwards (along z)
  belt() { const s = new Shape(); for (const q of [1, -1]) s.box(q * 0.132, 0.058, 0.5, 0.022, 0.046, 1, BRASS, 0.006); const y = 0.088; s.quad([[-0.121, y, 1], [0.121, y, 1], [0.121, y, 0], [-0.121, y, 0]], [0, 1, 0], BELT, [[1, 0], [1, 1], [0, 1], [0, 0]]); s.box(0, 0.05, 0.5, 0.24, 0.03, 0.98, IRON, 0.004); return s; },
  end() { const s = new Shape(); s.rod(-0.120, 0.120, 0.070, 0, 0.018, RUBBER, 12); s.rod(-0.146, 0.146, 0.070, 0, 0.011, GOLD, 10); for (const q of [1, -1]) s.box(q * 0.132, 0, 0, 0.026, 0.06, 0.04, IRON, 0.005); return s; },
  mouth() { const s = new Shape(); s.box(0, 0.0, 0, 0.36, 0.24, 0.05, BRASS, 0.012); s.quad([[-0.138, 0.045, 0.0258], [0.138, 0.045, 0.0258], [0.138, 0.205, 0.0258], [-0.138, 0.205, 0.0258]], [0, 0, 1], mat('#04130c', 0, 0.9)); return s; },
  patch() { return new Shape().quad([[-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5]], [0, 1, 0], BLACK); },
  disc() { const s = new Shape(), n = 96, m = mat('#ffffff', 0, 0.30, 0, 1), c = s.p([0, 0, 0], [0, 1, 0], m, 0.5, 0.5); let a = null; for (let i = 0; i <= n; i++) { const t = (i / n) * TAU, q = s.p([Math.cos(t), 0, Math.sin(t)], [0, 1, 0], m, 0.5 + 0.5 * Math.cos(t), 0.5 + 0.5 * Math.sin(t)); if (a != null) s.tri(c, a, q); a = q; } return s; },
};
// how high the two are, and what they need round them
export const PRESS = { own: { w: 1.28, h: 1.47 }, other: { w: 0.54, h: 0.94 }, over: 1.52 };

export function createWorks(ready) {
  const F = createForge(); if (!F) return null;
  const kept = {}, S = (k, a) => kept[k + (a || '')] || (kept[k + (a || '')] = F.shape(HALL[k](a))), T = {};
  const painted = (k) => { if (T.k === k) return T; T.k = k; T.sheet = F.painting(sheet(k)); { const cv = canvasOf(512, 256); cv.getContext('2d').drawImage(noteFace(k), 0, 0, 512, 256); T.web = F.painting(cv, true); } T.plate = F.painting(plate(k), true); T.floor = T.floor || F.painting(ground()); T.bay = T.bay || F.painting(bay(), true); return T; };
  const ring = (R) => { const k = 'ring' + R.toFixed(3); return kept[k] || (kept[k] = F.shape(new Shape().turned(0, 0, 0, [[R, -0.058], [R + 0.022, -0.052], [R + 0.036, -0.03], [R + 0.032, 0], [R + 0.012, 0.014], [R - 0.03, 0.014], [R - 0.05, 0.004]], RIM, 96))); };
  const base = (R) => { const k = 'base' + R.toFixed(3); return kept[k] || (kept[k] = F.shape(new Shape().turned(0, 0, 0, [[R - 0.06, -0.20], [R + 0.03, -0.18], [R + 0.03, -0.14], [R - 0.01, -0.13], [R - 0.01, -0.05]], [RIM, RIM, RIM, DEEP], 96))); };
  const wall = (R, H) => { const n = Math.max(10, Math.round((R * TAU) / (H * 0.5))), k = 'wall' + R.toFixed(3) + H.toFixed(2); return kept[k] || (kept[k] = F.shape(new Shape().turned(0, 0, 0, [[R - 0.012, -H], [R - 0.012, -0.05]], mat('#ffffff', 0, 0.78, 0, 1), 96, n))); };
  let a = 0, last = 0, fast = 0, seen = '', was = null;
  return {
    canvas: F.canvas, lost: F.lost, destroy: F.destroy,
    // E: the deck; busy: the shares on their way { p, q }; k: how large they are
    draw(E, t, busy, scale) {
      const view = `${E.yaw}|${E.zoom}|${E.cs.p}|${E.at(0, 0, 0).y}|${E.W}x${E.H}@${E.D}|${ready()}`; if (E.pools === was && view === seen && E.pools.length > 9 && t - last < 30) return F.canvas; was = E.pools; seen = view;
      const P = painted(ready()), dt = Math.min(60, t - last); last = t; fast += (E.lit - fast) * 0.08; if (!E.quiet) a += (dt / 1000) * (0.9 + 5.2 * fast); F.begin(E);
      const lift = (p) => p.y, own = E.pools[0], here = new Map(busy.map((b) => [b.p, b]));
      E.floors.forEach((f, i) => { const y = f.y, last = i === E.floors.length - 1; F.draw(S('disc'), { y, stretch: [f.R, 1, f.R], painting: P.floor }); F.draw(ring(f.R), { y }); if (last) F.draw(base(f.R), { y }); else F.draw(wall(f.R, E.tall), { y, painting: P.bay }); });
      // shadows on the floors
      const shade = (x, y, z, w, d, turn, dark) => F.draw(S('patch'), { x, y: y + 0.0025, z, stretch: [w, 1, d], turn, glow: dark }); F.flush();
      for (const p of E.pools) { const k = scale; if (p.own) shade(p.x, p.y, p.z, 1.78 * k, 1.65 * k, FRONT, 0.72); else { shade(p.x, p.y, p.z, 0.80 * k, 0.70 * k, p.a, 0.62); const [r0, L] = beltOf(E, p, k); shade(Math.cos(p.a) * (r0 - L / 2), p.y, Math.sin(p.a) * (r0 - L / 2), 0.46 * k, L + 0.1, p.a, 0.5); } if (E.unit() > 7.5) for (const b of p.bulbs) shade(b.x, b.y, b.z, b.h * 0.85, b.h * 0.85, 0, 0.5); }
      F.flush(true);
      // yours
      const far = E.unit() * scale < 52 ? 2 : 0, O = { x: own.x, y: lift(own), z: own.z, scale: scale * BIG, turn: FRONT, painting: P.sheet }, lit = E.lit;
      F.draw(S('big'), { ...O, glow: 0.45 + 0.55 * lit, lamp: [0.30, 1.35, 0.72] }); F.draw(S('reel'), { ...O, spin: -a * 0.5, move: [0, 0.37, -0.44] }); F.draw(S('bare'), { ...O, two: true }); F.draw(S('web'), { ...O, painting: P.web, roll: -a * 0.7, two: true });
      F.draw(S('drum'), { ...O, move: [0, NIP + CYL + 0.002, 0], spin: (a), painting: P.plate }); F.draw(S('roll'), { ...O, move: [0, NIP - CYL - 0.002, 0], spin: (-a) }); for (const z of [0.072, -0.072]) F.draw(S('ink'), { ...O, move: [0, NIP + 2 * CYL + 0.032, z], spin: (-a * 3) });
      F.draw(S('fly'), { ...O, move: [-0.525, 0.53, 0], spin: (-a * 0.8) }); F.draw(S('gear'), { ...O, move: [0.492, NIP + CYL, 0], spin: (a) }); F.draw(S('gear'), { ...O, move: [0.492, NIP - CYL, 0], spin: (-a + TAU / 44) });
      for (const p of E.pools) {
        if (!p.own) {
          const U = { x: p.x, y: p.y, z: p.z, scale, turn: p.a, painting: P.sheet }, b = here.get(p), q = b ? b.q : -1, high = 0.05 + 0.024 * Math.min(6, p.n);
          // it comes down, prints, and goes up again
          const down = q < 0 ? 0 : q < 0.10 ? (q / 0.10) ** 2 : q < 0.15 ? 1 : q < 0.34 ? 1 - ((q - 0.15) / 0.19) ** 0.8 : 0, way = 0.355 - 0.155 - high;
          F.draw(S('small', p.i % 2 + far), U); F.draw(S('pile'), { ...U, move: [0, 0.155, 0], stretch: [1, high, 1] }); F.draw(S('screw', far), { ...U, move: [0, -way * down, 0] }); F.draw(S('wheel', far), { ...U, move: [0, -way * down, 0], spin: p.i * 0.7 - down * 7, up: true });
          const [r0, L] = beltOf(E, p, scale), B = { x: Math.cos(p.a) * r0, y: p.y, z: Math.sin(p.a) * r0, scale, turn: p.a + Math.PI }; F.draw(S('belt'), { ...B, stretch: [1, 1, L / scale], roll: E.quiet ? 0 : a * 1.2 }); F.draw(S('end'), { ...B, move: [0, 0, 0.02] }); F.draw(S('end'), { ...B, move: [0, 0, L / scale - 0.02] });
          if (p.f > 1) { const R = E.floors[p.f - 2].R; F.draw(S('mouth'), { x: Math.cos(p.a) * R, y: p.y, z: Math.sin(p.a) * R, scale, turn: p.a }); }
          if (q > 0.13 && q < 0.92) { const s = E.clamp((q - 0.16) / 0.72, 0, 1), r = r0 + 0.10 * (1 - Math.min(1, s * 6)) - L * s, hop = 0.12 * Math.sin(Math.min(1, s * 7) * Math.PI); F.draw(S('note'), { x: Math.cos(p.a) * r, y: p.y + (0.094 + hop) * scale, z: Math.sin(p.a) * r, scale, turn: p.a, painting: P.sheet, two: true }); }
        }
        if (E.unit() > 7.5) for (const b of p.bulbs) { const on = E.quiet ? 0 : E.clamp(1 - (t - b.lit) / 1100, 0, 1); F.draw(S('bottle', far), { x: b.x, y: b.y, z: b.z, scale: b.h / 0.155, turn: 0.4 + b.tone * 6, glow: 0.05 + 0.95 * on, lamp: [0.34, 1.45, 0.80] }); }
      }
      F.flush(); return F.canvas;
    },
  };
}
const BIG = 1.1;                                                             // yours is drawn a little larger than it is modelled
export const FRONT = Math.PI / 2 - 0.42;
// where the belt of pool p begins, and how long it is
export const beltOf = (E, p, k) => { const r0 = p.r - 0.21 * k, to = p.f === 1 ? 0.60 * k : E.floors[p.f - 2].R; return [r0, Math.max(0.06, r0 - to)]; };
