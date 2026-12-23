// The bank in the middle of Pulse's mesh, yours, in both of LoneStrike Cash's own looks
// (decks.js). Gavin: "Maybe have the central pool a bank? and the pools/vaults tube into it?"
//
// The Vault's is of pale stone, stepped as the 1930s built them, with lit windows, a round
// vault door for an entrance and a brass collector on its roof where the tubes come in.
// Greenback's is the one on the back of a note: columns, a pediment and a dome, all in ink.
import { BRASS_PIPE, box, brassOf, canvasOf, once, pane, pipe, poly, seeded, stand } from './solid.js';

// ── The Vault's ──────────────────────────────────────────────────────────────────────
const stone = (w, h, dark = 0) => {
  const cv = canvasOf(w, h), c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, w * 0.3, h), r = seeded(w + h); g.addColorStop(0, '#f3ecd9'); g.addColorStop(0.5, '#cfc5ac'); g.addColorStop(1, '#a0967e'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 260; i++) { c.fillStyle = r() < 0.5 ? `rgba(255,252,240,${0.10 * r()})` : `rgba(60,48,28,${0.10 * r()})`; c.fillRect(r() * w, r() * h, 1 + r() * 7, 1 + r() * 1.6); }
  if (dark) { c.fillStyle = `rgba(20,16,8,${dark})`; c.fillRect(0, 0, w, h); }
  return [cv, c];
};
// a tall window: a brass frame, its top stepped, light behind the bars; on: all the lamps are lit
const pane1 = (c, x, y, w, h, on) => {
  c.fillStyle = '#1a1206'; c.fillRect(x - 5, y - 4, w + 10, h + 8); c.fillStyle = brassOf(c, x, y, x + w, y + h); c.fillRect(x - 3, y - 2, w + 6, h + 4);
  const g = c.createLinearGradient(0, y, 0, y + h); if (on) { g.addColorStop(0, '#fffdf0'); g.addColorStop(0.6, '#fff0b0'); g.addColorStop(1, '#ffd978'); } else { g.addColorStop(0, '#ffeeb0'); g.addColorStop(0.45, '#e9b95a'); g.addColorStop(1, '#8f5f1e'); } c.fillStyle = g; c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(40,24,4,.85)'; c.fillRect(x + w / 2 - 1.4, y, 2.8, h); for (let q = y + 22; q < y + h - 6; q += 26) c.fillRect(x, q, w, 2);
};
const FW = 800, FH = 600;
const face = once((k) => {                                                  // k: 1 at rest, 2 with its lamps lit
  const on = k % 2 === 0, [cv, c] = stone(FW, FH), rnd = seeded(5);
  c.strokeStyle = 'rgba(70,58,36,.28)'; c.lineWidth = 1.6; for (let y = 46; y < FH; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(FW, y); c.stroke(); }
  // the entrance: a bay of black marble with stepped brass round it
  const x0 = FW / 2 - 134, x1 = FW / 2 + 134; c.fillStyle = '#0d1512'; c.fillRect(x0, 78, x1 - x0, FH - 78);
  for (let i = 0; i < 14; i++) { c.strokeStyle = `rgba(200,226,210,${0.06 + 0.16 * rnd()})`; c.lineWidth = 0.8 + rnd() * 1.4; c.beginPath(); let x = x0 + rnd() * (x1 - x0), y = 90 + rnd() * (FH - 100); c.moveTo(x, y); for (let q = 0; q < 6; q++) { x += (rnd() - 0.5) * 46; y += (rnd() - 0.4) * 44; c.lineTo(Math.max(x0, Math.min(x1, x)), y); } c.stroke(); }
  for (const [d, w] of [[0, 9], [16, 4], [26, 2.4]]) { c.strokeStyle = brassOf(c, x0, 78, x1, FH); c.lineWidth = w; c.beginPath(); c.moveTo(x0 + d, FH); c.lineTo(x0 + d, 118 + d); c.lineTo(x0 + 30 + d, 118 + d); c.lineTo(x0 + 30 + d, 84 + d); c.lineTo(x1 - 30 - d, 84 + d); c.lineTo(x1 - 30 - d, 118 + d); c.lineTo(x1 - d, 118 + d); c.lineTo(x1 - d, FH); c.stroke(); }
  // a sunburst over the door
  c.save(); c.translate(FW / 2, 222); for (let i = -7; i <= 7; i++) { c.save(); c.rotate(i * 0.2); c.fillStyle = i % 2 ? '#8a6326' : '#f3d690'; c.beginPath(); c.moveTo(-1.4, -18); c.lineTo(-5, -92 + Math.abs(i) * 5); c.lineTo(5, -92 + Math.abs(i) * 5); c.lineTo(1.4, -18); c.closePath(); c.fill(); c.restore(); } c.restore();
  // the windows, between piers of stone that stand out a little
  for (const s of [0, 1]) for (let i = 0; i < 3; i++) { const x = s ? FW - 34 - 46 - i * 78 : 34 + i * 78; pane1(c, x, 96, 46, 400, on); }
  for (const x of [8, 86, 164, 242, FW - 28, FW - 106, FW - 184, FW - 262]) { const g = c.createLinearGradient(x, 0, x + 20, 0); g.addColorStop(0, 'rgba(255,250,234,.75)'); g.addColorStop(0.5, 'rgba(255,250,234,.12)'); g.addColorStop(1, 'rgba(50,38,18,.5)'); c.fillStyle = g; c.fillRect(x, 60, 20, FH - 110); c.fillStyle = brassOf(c, x, 50, x + 20, 74); c.fillRect(x - 2, 50, 24, 14); }
  c.fillStyle = brassOf(c, 0, 0, FW, 30); c.fillRect(0, 0, FW, 26); c.fillStyle = 'rgba(40,24,4,.55)'; for (let x = 6; x < FW; x += 16) c.fillRect(x, 4, 6, 18); c.fillRect(0, 26, FW, 3);
  c.fillStyle = '#101a16'; c.fillRect(0, FH - 46, x0 - 8, 46); c.fillRect(x1 + 8, FH - 46, FW, 46); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, FH - 46, x0 - 8, 3); c.fillRect(x1 + 8, FH - 46, FW, 3);
  return cv;
});
const DOOR = { x: FW / 2, y: 388, r: 132 };                                 // where the round door goes on it
const flank = once((k) => {
  const on = k % 2 === 0, w = 700, [cv, c] = stone(w, FH); c.strokeStyle = 'rgba(70,58,36,.28)'; c.lineWidth = 1.6; for (let y = 46; y < FH; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  for (let i = 0; i < 8; i++) pane1(c, 38 + i * 82.6, 96, 46, 400, on);
  for (let i = 0; i < 9; i++) { const x = 9 + i * 82.6, g = c.createLinearGradient(x, 0, x + 18, 0); g.addColorStop(0, 'rgba(255,250,234,.75)'); g.addColorStop(0.5, 'rgba(255,250,234,.12)'); g.addColorStop(1, 'rgba(50,38,18,.5)'); c.fillStyle = g; c.fillRect(x, 60, 18, FH - 110); c.fillStyle = brassOf(c, x, 50, x + 18, 74); c.fillRect(x - 2, 50, 22, 14); }
  c.fillStyle = brassOf(c, 0, 0, w, 30); c.fillRect(0, 0, w, 26); c.fillStyle = 'rgba(40,24,4,.55)'; for (let x = 6; x < w; x += 16) c.fillRect(x, 4, 6, 18); c.fillRect(0, 26, w, 3); c.fillStyle = '#101a16'; c.fillRect(0, FH - 46, w, 46); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, FH - 46, w, 3); return cv;
});
const attic = once((k) => { const w = k === 1 ? 600 : 510, h = 150, [cv, c] = stone(w, h); for (let i = 0; i < Math.round(w / 40); i++) { const x = 14 + i * 40; c.fillStyle = 'rgba(40,30,12,.42)'; c.fillRect(x, 26, 13, h - 40); c.fillStyle = 'rgba(255,250,234,.55)'; c.fillRect(x + 13, 26, 3, h - 40); } c.fillStyle = brassOf(c, 0, 0, w, 24); c.fillRect(0, 0, w, 16); c.fillRect(0, h - 10, w, 10); if (k === 1) { c.translate(w / 2, h * 0.94); for (let i = -6; i <= 6; i++) { c.save(); c.rotate(i * 0.235); c.fillStyle = i % 2 ? '#8a6326' : '#f3d690'; c.beginPath(); c.moveTo(-1.6, -14); c.lineTo(-7, -96 + Math.abs(i) * 4); c.lineTo(7, -96 + Math.abs(i) * 4); c.lineTo(1.6, -14); c.closePath(); c.fill(); c.strokeStyle = 'rgba(40,24,4,.7)'; c.lineWidth = 1; c.stroke(); c.restore(); } } return cv; });
const step = once((k) => { const [cv, c] = stone(400, k === 1 ? 24 : 340, k === 1 ? 0.12 : 0); if (k === 1) { c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(0, 0, 400, 4); c.fillStyle = 'rgba(20,14,4,.35)'; c.fillRect(0, 18, 400, 6); } return cv; });
const roof = once(() => { const cv = canvasOf(420, 360), c = cv.getContext('2d'); c.fillStyle = '#2b3933'; c.fillRect(0, 0, 420, 360); c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 2; for (let x = 0; x < 420; x += 30) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 360); c.stroke(); } c.strokeStyle = brassOf(c, 0, 0, 420, 360); c.lineWidth = 14; c.strokeRect(7, 7, 406, 346); c.strokeStyle = 'rgba(20,14,4,.6)'; c.lineWidth = 2; c.strokeRect(15, 15, 390, 330); return cv; });
const brass = once(() => { const cv = canvasOf(300, 20), c = cv.getContext('2d'); c.fillStyle = brassOf(c, 0, 0, 300, 20); c.fillRect(0, 0, 300, 20); c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(0, 0, 300, 3); c.fillStyle = 'rgba(30,18,2,.45)'; c.fillRect(0, 15, 300, 5); return cv; });

// how high it is, and where on its roof the tube from the pool at angle a goes in: r from its middle, h up
export const BANK_H = 1.16;
export const PORT = { r: 0.205, h: 1.05 };
const M = { w: 0.94, d: 0.82, h0: 0.105, h1: 0.81, dark: '#3b3424' };       // its main block
const TOP = 1.0;                                                             // its roof
export const FOOT = { w: 1.14, d: 1.02 };
const steps = (B, S) => { for (let i = 0; i < 3; i++) B({ w: FOOT.w - i * 0.06, d: FOOT.d - i * 0.06, h0: i * 0.035, h1: (i + 1) * 0.035, T: S }); };
// lit: 0..1, how bright its lamps are
export function drawBank(E, p, scale, turn, lit, pic) {
  const v = stand(E, p.x, p.z, p.y, turn, scale), c = v.c, door = pic('round');
  steps((o) => box(v, { dark: '#3b3424', ...o }), { front: step(1), side: step(1), top: step(2) });
  box(v, { ...M, T: { front: face(1), side: flank(1) } });
  if (lit > 0.01) { c.save(); c.globalAlpha = Math.min(1, lit); box(v, { ...M, dark: null, shade: false, T: { front: face(2), side: flank(2) } }); c.restore(); }
  // the round door stands out of the wall
  if (door) { const w = M.w * ((DOOR.r * 2) / FW), hh = M.h1 - M.h0, h = hh * ((DOOR.r * 2) / FH), y = M.h0 + hh * (1 - DOOR.y / FH); pane(v, canvasFrom(door), v.at(-w / 2, M.d / 2 + 0.016, y + h / 2), v.way(w, 0, 0), v.V(0, 0, -h), Math.min(1, v.lit(v.N) + 0.12)); }
  box(v, { w: 0.98, d: 0.86, h0: 0.81, h1: 0.845, T: { front: brass(), side: brass(), top: roof() }, dark: '#3b2609' });
  box(v, { w: 0.68, d: 0.58, h0: 0.845, h1: 0.98, T: { front: attic(1), side: attic(2) }, dark: '#3b3424' });
  box(v, { w: 0.71, d: 0.61, h0: 0.98, h1: TOP, T: { front: brass(), side: brass(), top: roof() }, dark: '#3b2609' });
}
// the pipes on its roof that the tubes go into, a ring of them; before: those this side of its middle
export function bankPorts(E, p, scale, turn, taps, before) {
  const v = stand(E, p.x, p.z, p.y, turn, scale);
  taps.map((a) => [Math.cos(a) * PORT.r, Math.sin(a) * PORT.r]).map(([x, z]) => [v.toUs([x, z]), x, z]).filter(([q]) => (q >= 0) === before).sort((a, b) => a[0] - b[0]).forEach(([, x, z]) => {
    const n = v.N[0] * x + v.N[1] * z, r = v.R[0] * x + v.R[1] * z; pipe(v, { r, n, h0: TOP, h1: TOP + 0.018, rad: 0.074, cols: BRASS_PIPE }); pipe(v, { r, n, h0: TOP, h1: PORT.h, rad: 0.054, cols: BRASS_PIPE, mouth: '#a87a30' });
  });
}
// the brass drum in the middle of them, with a ring of green glass
export function bankDrum(E, p, scale, turn, lit, light) {
  const v = stand(E, p.x, p.z, p.y, turn, scale), g = Math.round(lit * 10) / 10, mix = (a, b) => Math.round(a + (b - a) * g);
  pipe(v, { h0: TOP, h1: TOP + 0.03, rad: 0.135, cols: BRASS_PIPE }); pipe(v, { h0: TOP, h1: BANK_H, rad: 0.1, cols: BRASS_PIPE });
  pipe(v, { h0: 1.055, h1: 1.105, rad: 0.1035, cols: [[0, '#0d3a26'], [0.38, `rgb(${mix(84, 236)},${mix(216, 255)},${mix(150, 232)})`], [0.7, `rgb(${mix(34, 130)},${mix(120, 236)},${mix(80, 170)})`], [1, '#0d3a26']] });
  const top = pipe(v, { h0: 1.12, h1: BANK_H, rad: 0.118, cols: BRASS_PIPE }); v.c.fillStyle = '#c79a4b'; v.c.beginPath(); v.c.ellipse(top[0], top[1], 0.1 * v.u, 0.1 * v.u * v.cs.p, 0, 0, 7); v.c.fill(); v.c.fillStyle = `rgba(${light},${(0.25 + 0.6 * lit).toFixed(2)})`; v.c.beginPath(); v.c.ellipse(top[0], top[1], 0.06 * v.u, 0.06 * v.u * v.cs.p, 0, 0, 7); v.c.fill();
}
// a loaded picture as a canvas, which knows its own size
const drawn = new WeakMap();
export const canvasFrom = (im) => { if (!drawn.has(im)) { const cv = canvasOf(im.naturalWidth, im.naturalHeight); cv.getContext('2d').drawImage(im, 0, 0); drawn.set(im, cv); } return drawn.get(im); };

// ── Greenback's ──────────────────────────────────────────────────────────────────────
const INK = '#123a2b', PAPER = '#eef4e5';
const sheet = (w, h, fill = PAPER) => { const cv = canvasOf(w, h), c = cv.getContext('2d'); c.fillStyle = fill; c.fillRect(0, 0, w, h); c.strokeStyle = c.fillStyle = INK; c.lineWidth = 2; return [cv, c]; };
const hatch = (c, x, y, w, h, gap, lw, a = 1) => { c.save(); c.globalAlpha = a; c.lineWidth = lw; c.strokeStyle = INK; c.beginPath(); for (let q = y + gap / 2; q < y + h; q += gap) { c.moveTo(x, q); c.lineTo(x + w, q); } c.stroke(); c.restore(); };
const column = (c, x, y, w, h) => {
  c.fillStyle = PAPER; c.fillRect(x - w * 0.62, y, w * 1.24, h); c.strokeStyle = INK; c.lineWidth = 2.4; c.strokeRect(x - w / 2, y + 22, w, h - 42); for (const [a, b, q] of [[0.62, 0, 10], [0.55, 10, 12], [0.56, h - 20, 9], [0.64, h - 11, 11]]) { c.fillStyle = PAPER; c.fillRect(x - w * a, y + b, 2 * w * a, q); c.strokeRect(x - w * a, y + b, 2 * w * a, q); }
  c.lineWidth = 1.5; c.beginPath(); for (const q of [-0.3, -0.08, 0.13, 0.27, 0.36, 0.43]) { c.moveTo(x + w * q, y + 24); c.lineTo(x + w * q, y + h - 22); } c.stroke(); c.save(); c.globalAlpha = 0.8; hatch(c, x + w * 0.16, y + 24, w * 0.33, h - 46, 4, 1.3); c.restore();
};
// k: which side of it, and + 2 with the lamps lit
const LAMP = '#ffd76a', glass = (k) => (k > 2 ? LAMP : INK);
const portico = once((k) => {
  const w = k % 2 ? 680 : 200, h = 470, [cv, c] = sheet(w, h, glass(k)); if (k < 3) hatch2(c, 0, 0, w, h);
  if (k % 2) {
    const x = w / 2; c.fillStyle = PAPER; c.fillRect(x - 48, 150, 96, h - 150); c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(x - 42, 158, 84, h - 158); c.beginPath(); c.moveTo(x, 158); c.lineTo(x, h); c.stroke(); for (const q of [-21, 21]) for (let y = 172; y < h - 40; y += 76) { c.lineWidth = 2; if (k > 2) { c.fillStyle = LAMP; c.fillRect(x + q - 14, y, 28, 60); } c.strokeRect(x + q - 14, y, 28, 60); }
    for (let i = 0; i < 6; i++) column(c, 46 + i * ((w - 92) / 5), 0, 52, h);
  } else { column(c, 38, 0, 52, h); column(c, w - 38, 0, 52, h); } return cv;
});
const hatch2 = (c, x, y, w, h) => { c.strokeStyle = 'rgba(238,244,229,.42)'; c.lineWidth = 1.4; c.beginPath(); for (let q = y + 3; q < y + h; q += 5) { c.moveTo(x, q); c.lineTo(x + w, q); } c.stroke(); };
const wall2 = once((k) => {
  const w = k % 2 ? 840 : 650, h = 470, [cv, c] = sheet(w, h), n = k % 2 ? 9 : 7; hatch(c, 0, 0, w, h, 23, 1.6, 0.55); c.lineWidth = 1.2; for (let y = 0, i = 0; y < h; y += 23, i++) { c.beginPath(); for (let x = i % 2 ? 24 : 0; x < w; x += 48) { c.moveTo(x, y + 12); c.lineTo(x, y + 34); } c.globalAlpha = 0.5; c.stroke(); c.globalAlpha = 1; }
  for (let i = 0; i < n; i++) for (const [y, hh] of [[56, 150], [262, 160]]) { const x = (w / n) * (i + 0.5); c.fillStyle = PAPER; c.fillRect(x - 28, y - 12, 56, hh + 20); c.lineWidth = 2.4; c.strokeStyle = INK; c.strokeRect(x - 28, y - 12, 56, hh + 20); c.fillStyle = glass(k); c.fillRect(x - 19, y, 38, hh); if (k < 3) hatch2(c, x - 19, y, 38, hh); else { c.lineWidth = 2; c.strokeRect(x - 19, y, 38, hh); } c.fillStyle = k > 2 ? INK : PAPER; c.fillRect(x - 1.6, y, 3.2, hh); c.fillRect(x - 19, y + hh * 0.48, 38, 3.2); c.beginPath(); c.moveTo(x - 33, y - 12); c.lineTo(x, y - 30); c.lineTo(x + 33, y - 12); c.closePath(); c.fillStyle = PAPER; c.fill(); c.lineWidth = 2; c.stroke(); } return cv;
});
const band = once((k) => { const w = 700, h = 60, [cv, c] = sheet(w, h); c.lineWidth = 2.4; for (const y of [2, 14, h - 3]) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } for (let x = 4; x < w; x += 14) c.fillRect(x, 18, 7, 9); hatch(c, 0, 32, w, 24, 4.4, 1.3, k === 1 ? 0.5 : 0.85); return cv; });
const treads = once((k) => { const [cv, c] = sheet(480, k === 1 ? 26 : 400); if (k === 1) hatch(c, 0, 6, 480, 20, 4.6, 1.5, 0.8); else hatch(c, 0, 0, 480, 400, 26, 1.3, 0.35); return cv; });
const tiles = once(() => { const [cv, c] = sheet(420, 380); hatch(c, 0, 0, 420, 380, 9, 1.5, 0.7); return cv; });
export const HOUSE_H = 1.215;
const DOME = 0.215, EAVE = 0.70;                                              // the radius of its dome; how high its walls and their band go
export function drawHouse(E, p, scale, turn, lit) {
  const v = stand(E, p.x, p.z, p.y, turn, scale), c = v.c, lw = Math.max(0.6, v.u * 0.008), S = { front: treads(1), side: treads(1), top: treads(2) }, B = (o) => box(v, { dark: PAPER, ink: INK, line: lw, shade: false, over: shadeInk, ...o });
  // with its lamps lit it is laid over itself
  const both = (o, T) => { B({ ...o, T: T(0) }); if (lit > 0.01) { c.save(); c.globalAlpha = Math.min(1, lit); B({ ...o, dark: null, T: T(2) }); c.restore(); } };
  steps(B, S);
  both({ w: 0.92, d: 0.70, h0: 0.105, h1: 0.63 }, (k) => ({ front: wall2(1 + k), side: wall2(2 + k) })); B({ w: 0.96, d: 0.74, h0: 0.63, h1: EAVE, T: { front: band(1), side: band(2), top: tiles() } });
  // the porch before it, its columns and its gable
  const P = 0.1, n = 0.35 + P / 2, g = 0.4, rise = 0.185; both({ w: 0.74, d: P, n, h0: 0.105, h1: 0.63 }, (k) => ({ front: portico(1 + k), side: portico(2 + k) })); B({ w: 0.79, d: P + 0.03, n, h0: 0.63, h1: EAVE, T: { front: band(1), side: band(2), top: tiles() } });
  const ridge = EAVE + rise, g0 = n + P / 2 + 0.015, a = v.at(-g, g0, EAVE), b = v.at(g, g0, EAVE), t = v.at(0, g0, ridge), t2 = v.at(0, -0.12, ridge), a2 = v.at(-g, -0.12, EAVE), b2 = v.at(g, -0.12, EAVE);
  const slope = (q0, q1, q2, q3) => { poly(c, [q0, q1, q2, q3], PAPER, INK, lw); c.save(); c.beginPath(); for (const q of [q0, q1, q2, q3]) c.lineTo(q[0], q[1]); c.clip(); c.strokeStyle = INK; c.lineWidth = lw * 0.6; c.beginPath(); for (let i = 1; i < 14; i++) { const s = i / 14; c.moveTo(q0[0] + (q3[0] - q0[0]) * s, q0[1] + (q3[1] - q0[1]) * s); c.lineTo(q1[0] + (q2[0] - q1[0]) * s, q1[1] + (q2[1] - q1[1]) * s); } c.stroke(); c.restore(); };
  const al = Math.atan2(rise, g), up = Math.cos(al) * v.cs.p, sd = Math.sin(al) * v.cs.h, rr = v.toUs(v.R); if (up - sd * rr > 0.02) slope(a, t, t2, a2); if (up + sd * rr > 0.02) slope(b, t, t2, b2);
  poly(c, [a, b, t], PAPER, INK, lw * 1.2); const k = (s, y) => v.at(-g * s, g0, EAVE + y); poly(c, [k(0.76, 0.024), k(-0.76, 0.024), v.at(0, g0, ridge - 0.04)], INK); const m = v.at(0, g0, EAVE + 0.07), rx = v.way(0.05, 0, 0); c.save(); c.transform(rx[0], rx[1], 0, 0.05 * v.cs.h * v.u, m[0], m[1]); c.fillStyle = PAPER; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore();
  // the drum and the dome, in lines that follow it
  const q = DOME * v.u, base = v.at(0, -0.02, 0.76), top = v.at(0, -0.02, 0.885), pp = v.cs.p; c.lineWidth = lw; c.strokeStyle = INK;
  const drum = (y0, y1, r) => { c.beginPath(); c.ellipse(base[0], y0, r, r * pp, 0, 0, Math.PI); c.lineTo(base[0] - r, y1); c.ellipse(base[0], y1, r, r * pp, 0, Math.PI, 0); c.closePath(); c.fillStyle = PAPER; c.fill(); c.stroke(); };
  drum(base[1], top[1], q); if (lit > 0.01) { c.save(); c.globalAlpha = Math.min(1, lit); c.fillStyle = LAMP; c.fill(); c.stroke(); c.restore(); }
  c.lineWidth = lw * 1.7; c.beginPath(); for (let i = 0; i < 24; i++) { const an = E.yaw + (i * Math.PI) / 12, z = Math.sin(an); if (z < 0.08) continue; const x = base[0] + Math.cos(an) * q, y = z * q * pp; c.moveTo(x, base[1] + y - lw * 2); c.lineTo(x, top[1] + y + lw * 2); } c.stroke(); c.lineWidth = lw;
  drum(top[1], top[1] - 0.02 * v.u, q * 1.07); const cy = top[1] - 0.02 * v.u;
  c.beginPath(); c.arc(base[0], cy, q, Math.PI, 0); c.ellipse(base[0], cy, q, q * pp, 0, 0, Math.PI); c.closePath(); c.fillStyle = PAPER; c.fill(); c.stroke(); c.save(); c.clip(); c.lineWidth = lw * 0.75; for (let i = 0; i < 16; i++) { const an = E.yaw + (i * Math.PI) / 8, x = Math.cos(an), z = Math.sin(an); if (z < -0.35) continue; c.beginPath(); for (let j = 0; j <= 10; j++) { const e = (j / 10) * (Math.PI / 2), X = base[0] + x * Math.cos(e) * q, Y = cy + z * Math.cos(e) * q * pp - Math.sin(e) * q * v.cs.h; if (j) c.lineTo(X, Y); else c.moveTo(X, Y); } c.stroke(); }
  c.lineWidth = lw * 0.7; c.beginPath(); for (let i = 0; i < 14; i++) { const y = cy + q * pp - (i / 14) * q * 1.4; c.moveTo(base[0] + q * (0.34 - i * 0.012), y); c.lineTo(base[0] + q, y); } c.stroke(); c.restore();
  // the lantern on it, where the notes go in
  const l0 = cy - q * v.cs.h, r = 0.056 * v.u, one = (y0, y1, rad, fill = PAPER) => { c.lineWidth = lw; c.beginPath(); c.ellipse(base[0], y0, rad, rad * pp, 0, 0, Math.PI); c.lineTo(base[0] - rad, y1); c.ellipse(base[0], y1, rad, rad * pp, 0, Math.PI, 0); c.closePath(); c.fillStyle = fill; c.fill(); c.stroke(); };
  one(l0 + r * 0.3, l0 - r * 1.1, r); if (lit > 0.01) { c.save(); c.globalAlpha = Math.min(1, lit); one(l0 + r * 0.3, l0 - r * 1.1, r, LAMP); c.restore(); } one(l0 - r * 1.0, l0 - r * 1.35, r * 1.3); c.fillStyle = INK; c.beginPath(); c.ellipse(base[0], l0 - r * 1.35, r * 0.95, r * 0.95 * pp, 0, 0, 7); c.fill();
}
// the darker side of a thing in ink: more lines, not grey
export const shadeInk = (c, w, h, right) => { if (right < 0.12) return; const n = Math.round(4 + 26 * right); c.strokeStyle = 'rgba(18,58,43,.62)'; c.lineWidth = Math.max(0.7, h * 0.006); c.beginPath(); for (let i = 0; i < n; i++) { const y = ((i + 0.5) / n) * h; c.moveTo(0, y); c.lineTo(w, y); } c.stroke(); };
