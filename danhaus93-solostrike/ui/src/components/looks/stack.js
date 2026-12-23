// Greenback's pools (decks.js): stacks of banknotes in the round, banded, with the B in the
// middle; the more miners a pool has, the higher its stack. Everything is ink on paper, as on
// the back of a note. Gavin: "FYI coins dont pour out. bills do with the B in the middle!"
import { box, canvasOf, once, seeded, stand } from './solid.js';
import { canvasFrom, shadeInk } from './bank.js';

const TAU = Math.PI * 2, INK = '#123a2b', GREEN = '#2c6a4d', PALE = '#d3e4c6', PAPER = '#f3f6e9';
// lathe-work: k waves of n petals between the radii r0 and r1, squeezed by q
const lathe = (c, r0, r1, n, k, q = 1) => { const m = n * 14; for (let j = 0; j < k; j++) { c.beginPath(); for (let i = 0; i <= m; i++) { const t = (i / m) * TAU, r = (r0 + r1) / 2 + ((r1 - r0) / 2) * Math.cos(n * t + (TAU * j) / k); if (i) c.lineTo(r * Math.cos(t), r * q * Math.sin(t)); else c.moveTo(r, 0); } c.stroke(); } };
// the B in one colour, h high, at the middle of where c stands
let glyph = null; const tints = {};
export const useGlyph = (im) => { if (im && !glyph) glyph = canvasFrom(im); return glyph ? 1 : 0; };
const mark = (c, h, colour) => {
  if (!glyph) return; if (!tints[colour]) { const cv = canvasOf(glyph.width, glyph.height), k = cv.getContext('2d'); k.drawImage(glyph, 0, 0); k.globalCompositeOperation = 'source-in'; k.fillStyle = colour; k.fillRect(0, 0, cv.width, cv.height); tints[colour] = cv; }
  const w = h * 1.11; c.drawImage(tints[colour], -w / 2, -w / 2, w, w);                      // the glyph fills 0.9 of its picture's height
};
export const noteMark = (c, h, colour) => mark(c, h, colour);
// the face of a note, 520 x 230. k: 1 with the B, 0 before that picture is there
export const NOTE = [520, 230];
export const noteFace = once(() => {
  const [w, h] = NOTE, cv = canvasOf(w, h), c = cv.getContext('2d'); c.fillStyle = PAPER; c.fillRect(0, 0, w, h); c.fillStyle = PALE; c.fillRect(12, 12, w - 24, h - 24);
  c.strokeStyle = GREEN; c.lineWidth = 1.3; c.save(); c.beginPath(); c.rect(12, 12, w - 24, h - 24); c.clip(); for (const x of [118, w - 118]) { c.save(); c.translate(x, h / 2); lathe(c, 18, 100, 16, 9, 0.9); c.restore(); } c.restore();
  // the border, white lines on ink
  c.fillStyle = INK; c.beginPath(); c.rect(12, 12, w - 24, h - 24); c.rect(40, 40, w - 80, h - 80); c.fill('evenodd'); c.strokeStyle = 'rgba(243,246,233,.8)'; c.lineWidth = 1.7; for (const [n, q] of [[34, 0], [34, Math.PI]]) for (const s of [0, 1]) { c.beginPath(); for (let x = 14; x <= w - 14; x += 3) { const y = (s ? h - 26 : 26) + 9 * Math.sin((x / w) * n * Math.PI + q); if (x > 14) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); c.beginPath(); for (let y = 14; y <= h - 14; y += 3) { const x = (s ? w - 26 : 26) + 9 * Math.sin((y / h) * 15 * Math.PI + q); if (y > 14) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); }
  for (const x of [38, w - 38]) for (const y of [38, h - 38]) { c.save(); c.translate(x, y); c.fillStyle = PAPER; c.beginPath(); c.ellipse(0, 0, 27, 24, 0, 0, TAU); c.fill(); c.strokeStyle = INK; c.lineWidth = 3.4; c.stroke(); mark(c, 28, INK); c.restore(); }
  // the B in the middle
  c.translate(w / 2, h / 2); c.fillStyle = PAPER; c.beginPath(); c.ellipse(0, 0, 90, 82, 0, 0, TAU); c.fill(); c.fillStyle = INK; c.beginPath(); c.ellipse(0, 0, 83, 75, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(243,246,233,.9)'; c.lineWidth = 1.6; lathe(c, 64, 80, 26, 4, 0.9); c.fillStyle = PAPER; c.beginPath(); c.ellipse(0, 0, 60, 54, 0, 0, TAU); c.fill(); mark(c, 88, INK); return cv;
});
const strap = (c, x, y, w, h, b) => { c.fillStyle = PAPER; c.fillRect(x, y, w, h); c.fillStyle = INK; c.fillRect(x, y, 5, h); c.fillRect(x + w - 5, y, 5, h); c.fillStyle = '#a5341f'; c.fillRect(x + 11, y, 6, h); c.fillRect(x + w - 17, y, 6, h); if (b) { c.save(); c.translate(x + w / 2, y + h / 2); mark(c, b, INK); c.restore(); } };
// two bundles side by side from above, from their long side and from their ends
const above = once((k) => { const [w, h] = NOTE, cv = canvasOf(w, h * 2), c = cv.getContext('2d'), im = noteFace(k); for (const y of [0, h]) { c.drawImage(im, 0, y); strap(c, w / 2 - 66, y, 132, h, 104); c.strokeStyle = INK; c.lineWidth = 7; c.strokeRect(0, y, w, h); } return cv; });
const leaves = (c, x, w, h, s) => { const r = seeded(s); c.fillStyle = PALE; c.fillRect(x, 0, w, h); c.strokeStyle = GREEN; for (let y = 5; y < h - 2; y += 6.4) { c.lineWidth = 1.2 + 2 * r(); c.beginPath(); const a = r() < 0.3 ? r() * w * 0.4 : 0, b = r() < 0.3 ? w - r() * w * 0.4 : w; c.moveTo(x + a, y + (r() - 0.5) * 2); c.lineTo(x + b, y + (r() - 0.5) * 2); c.stroke(); } };
const LAYER = 118;
const long = once((k) => { const w = NOTE[0], n = k >> 1, cv = canvasOf(w, LAYER * n), c = cv.getContext('2d'); for (let i = 0; i < n; i++) { c.save(); c.translate(0, i * LAYER); leaves(c, 0, w, LAYER, 11 + i * 7); strap(c, w / 2 - 66, 0, 132, LAYER, 74); c.strokeStyle = INK; c.lineWidth = 7; c.strokeRect(0, 0, w, LAYER); c.restore(); } return cv; });
const ends = once((k) => { const w = NOTE[1], n = k >> 1, cv = canvasOf(w * 2, LAYER * n), c = cv.getContext('2d'); for (let i = 0; i < n; i++) { c.save(); c.translate(0, i * LAYER); for (const x of [0, w]) { leaves(c, x, w, LAYER, 23 + i * 5 + x); c.strokeStyle = INK; c.lineWidth = 7; c.strokeRect(x, 0, w, LAYER); } c.restore(); } return cv; });

// n layers of them; W along the notes, D across two of them, H a layer
export const STACK = { w: 0.57, d: 0.50, h: 0.12 };
export const layersOf = (miners) => Math.max(2, Math.min(6, 2 + Math.floor(miners / 2)));
export function drawStack(E, p, scale, turn, n, k) {
  const u = E.unit() * scale, fine = u > 46, line = Math.max(0.6, u * 0.011), r = seeded(97 + p.i * 31), one = (v, m, h0) => box(v, { w: STACK.w, d: STACK.d, h0, h1: h0 + STACK.h * m, dark: PALE, ink: INK, line, shade: false, over: shadeInk, T: { front: long(m * 2 + k), side: ends(m * 2 + k), top: above(k) } });
  if (!fine) { one(stand(E, p.x, p.z, p.y, turn, scale), n, 0); return; }
  for (let i = 0; i < n; i++) one(stand(E, p.x + (r() - 0.5) * 0.045, p.z + (r() - 0.5) * 0.045, p.y, turn + (r() - 0.5) * 0.16, scale), 1, i * STACK.h);
}
// a note in the air: w wide on the screen, turned by a, tumbling by f
export function drawNote(E, x, y, w, a, f, k) {
  const c = E.ctx, im = E.sized(noteFace(k), ((w * NOTE[1]) / NOTE[0]) * E.D), h = (w * NOTE[1]) / NOTE[0], s = 0.28 + 0.72 * Math.abs(Math.cos(f)); c.save(); c.translate(x, y); c.rotate(a); c.transform(1, 0, 0.22 * Math.sin(f), s, 0, 0);
  c.fillStyle = 'rgba(6,28,19,.35)'; c.fillRect(-w / 2 + w * 0.03, -h / 2 + h * 0.12, w, h); c.drawImage(im, -w / 2, -h / 2, w, h); c.strokeStyle = PAPER; c.lineWidth = Math.max(0.8, w * 0.022); c.strokeRect(-w / 2, -h / 2, w, h); c.strokeStyle = INK; c.lineWidth = Math.max(0.5, w * 0.012); c.strokeRect(-w / 2 - w * 0.012, -h / 2 - w * 0.012, w * 1.024, h + w * 0.024); c.restore();
}
