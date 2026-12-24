// Pulse's Strike Mesh in LoneStrike Cash's own looks. Gavin: "What if we just go with the original
// design but in each of the themes? I feel like it scales better." So it is the block of pools every
// theme has (constellation-cube.js: where each pool stands, the turning, the zoom, the lightning), and
// a look only says what its things are made of:
//
//   Greenback     blocks an engraver cut, in green ink, yours in red; his zigzag lightning on paper
//   The Vault     safes in green enamel, yours of brass
//   High Roller   dice of green glass and black, yours of gold; a miner is a chip
//   Jade Temple   carved blocks of jade, yours of gold
//
// block: a pool, s half its side, T how the mesh is turned, k how far it has breathed in (0..1);
// aura: what is round it; bead: a miner, k how fresh its share is; bolt: from one pool to another; spark: a share on its
// way to its pool. ink: it is printed on paper, so nothing shines.
import { look } from './look.js';
import { rng } from '../steam/spark.js';

const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const canvasOf = (w, h = w) => { const c = document.createElement('canvas'); c.width = c.height = 1; c.width = Math.round(w); c.height = Math.round(h); return c; };
const FILES = { safe: '/vault/safe.webp?v=4146e173', dial: '/vault/dial.webp?v=f11d54c8', tile: '/jade/tile.webp?v=23152db0', chip: '/roll/chip.webp?v=99f2199b' };
const pics = {}, told = new Set();
function pic(k) {
  if (!pics[k] && typeof Image !== 'undefined') { const im = new Image(); pics[k] = im; im.decoding = 'async'; im.onload = () => { for (const f of [...told]) f(); }; im.src = FILES[k]; }
  const im = pics[k]; return im && im.complete && im.naturalWidth > 0 ? im : null;
}
// says when a picture has come, for the mesh that stands still (Performance Mode)
export const whenMeshPainted = (f) => { told.add(f); return () => told.delete(f); };

// ── a block ──────────────────────────────────────────────────────────────────────────
const V = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
// a side: the corner at its upper left as you look at it, the ones along and down from there, and the way it faces
const SIDES = [['front', 4, 5, 7, [0, 0, 1]], ['right', 5, 1, 6, [1, 0, 0]], ['back', 1, 0, 2, [0, 0, -1]], ['left', 0, 4, 3, [-1, 0, 0]], ['top', 0, 1, 4, [0, -1, 0]], ['bottom', 7, 6, 3, [0, 1, 0]]];
// the sides we see of a block at x, y: draw(name, its corner, along, down, how much light it gets, 0..1)
export function sides(x, y, s, T, draw) {
  const p = V.map(([a, b, d]) => [x + (a * T.cy - d * T.sy) * s, y + (b * T.cx - (a * T.sy + d * T.cy) * T.sx) * s]);
  for (const [name, o, u, v, n] of SIDES) {
    const z1 = n[0] * T.sy + n[2] * T.cy, z = n[1] * T.sx + z1 * T.cx; if (z < 0.012) continue;
    const nx = n[0] * T.cy - n[2] * T.sy, ny = n[1] * T.cx - z1 * T.sx, O = p[o];
    draw(name, O, [p[u][0] - O[0], p[u][1] - O[1]], [p[v][0] - O[0], p[v][1] - O[1]], clamp(0.36 + 0.74 * (-0.42 * nx - 0.70 * ny + 0.44 * z)));
  }
}
// a painting, kept at the size it is shown in too: small ones would shimmer
const halves = new WeakMap();
function near(cv, px) {
  let L = halves.get(cv); if (!L) { L = [cv]; while (L[L.length - 1].width > 24) { const a = L[L.length - 1], b = canvasOf(a.width / 2, a.height / 2), c = b.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(a, 0, 0, b.width, b.height); L.push(b); } halves.set(cv, L); }
  let at = L[0]; for (const q of L) if (q.width >= px * 1.15) at = q; return at;
}
const path = (c, O, u, v) => { c.beginPath(); c.moveTo(O[0], O[1]); c.lineTo(O[0] + u[0], O[1] + u[1]); c.lineTo(O[0] + u[0] + v[0], O[1] + u[1] + v[1]); c.lineTo(O[0] + v[0], O[1] + v[1]); c.closePath(); };
function pane(c, cv, O, u, v, D, dark, tint = '2,8,5') {
  const im = near(cv, Math.max(Math.hypot(u[0], u[1]), Math.hypot(v[0], v[1])) * D), w = im.width, h = im.height;
  c.save(); c.transform(u[0] / w, u[1] / w, v[0] / h, v[1] / h, O[0], O[1]); c.drawImage(im, 0, 0);
  if (dark > 0.01) { c.globalCompositeOperation = 'source-atop'; c.globalAlpha = 1; c.restore(); path(c, O, u, v); c.fillStyle = `rgba(${tint},${dark.toFixed(3)})`; c.fill(); } else c.restore();
}
// blocks with a painting on every side: skin(own, i, name) → a canvas, or null while its pictures load;
// plain: the colour under it, and all there is of it when there are hundreds
const painted = ({ skin, plain, edge, deep = 0.72 }) => (c, x, y, s, T, own, i, D, many) => {
  const base = plain[own ? 0 : 1 + (i % (plain.length - 1))];
  sides(x, y, s, T, (name, O, u, v, light) => {
    const cv = many ? null : skin(own, i, name), dark = (1 - light) * deep;
    path(c, O, u, v); c.fillStyle = `rgb(${base.map((q) => Math.round(q * (cv ? 0.8 : 0.35 + 0.65 * light))).join()})`; c.fill();
    if (cv) pane(c, cv, O, u, v, D, dark);
    if (edge && !many) { path(c, O, u, v); c.strokeStyle = edge; c.lineWidth = 0.6; c.lineJoin = 'round'; c.stroke(); }
  });
};
const glows = {};
// a soft light, r across to where it ends, made once
function glow(c, x, y, r, rgb, a) {
  if (!(a > 0.004)) return; let cv = glows[rgb];
  if (!cv) { cv = glows[rgb] = canvasOf(96); const g = cv.getContext('2d'), q = g.createRadialGradient(48, 48, 0, 48, 48, 48); for (const [z, k] of [[0, 1], [0.18, 0.62], [0.45, 0.22], [1, 0]]) q.addColorStop(z, `rgba(${rgb},${k})`); g.fillStyle = q; g.fillRect(0, 0, 96, 96); }
  c.globalAlpha = Math.min(1, a); c.drawImage(cv, x - r, y - r, r * 2, r * 2); c.globalAlpha = 1;
}
const made = {};
const once = (k, make) => made[k] || (made[k] = make());
// a ball of glass or metal, lit from the upper left
const ball = (k, tones) => once(k, () => { const cv = canvasOf(64), g = cv.getContext('2d'), q = g.createRadialGradient(22, 20, 2, 32, 32, 31); tones.forEach((t, i) => q.addColorStop(i / (tones.length - 1), t)); g.fillStyle = q; g.beginPath(); g.arc(32, 32, 31, 0, TAU); g.fill(); return cv; });
const put = (c, cv, x, y, r) => c.drawImage(cv, x - r, y - r, r * 2, r * 2);
// the way lightning takes from a to b
function jagged(c, a, b, seed) {
  const r = rng(seed), dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, n = 5 + Math.min(11, Math.round(l / 24)); let off = 0;
  c.beginPath(); c.moveTo(a.x, a.y); for (let i = 1; i < n; i++) { off += (r() - 0.5) * 15 - off * 0.35; c.lineTo(a.x + (dx * i) / n - (dy / l) * off, a.y + (dy * i) / n + (dx / l) * off); } c.lineTo(b.x, b.y);
}
// it, in a look's colours: [its light, its body, its core]
function light(c, a, b, seed, k, [far, mid, core], thick = 1) {
  jagged(c, a, b, seed); c.lineJoin = c.lineCap = 'round';
  for (const [rgb, al, w] of [[far, 0.16, 8], [far, 0.38, 4], [mid, 0.9, 1.9], [core, 1, 0.9]]) { c.strokeStyle = `rgba(${rgb},${(al * k).toFixed(3)})`; c.lineWidth = w * thick; c.stroke(); }
}
const spark = (far, core) => (c, x, y) => { glow(c, x, y, 9, far, 0.9); glow(c, x, y, 3.6, core, 1); };
// the beads of the looks that shine: yours, the others', and how they flare up at a share
const beads = (mine, rest, far, r0 = 1) => (c, x, y, r, own, k, i) => { const cv = own ? mine() : rest(i); if (k > 0) glow(c, x, y, r * (2.6 + 3.4 * k), far, 0.35 + 0.65 * k); if (cv) put(c, cv, x, y, r * r0 * (1 + 0.45 * k)); if (k > 0.02) glow(c, x, y, r * (1.1 + k), '255,255,255', k); };

// ── what they are made of ────────────────────────────────────────────────────────────
const S = 192;
// one hue instead of another: every point by its brightness, along these colours
function toned(im, stops, keep = null) {
  const cv = canvasOf(S), c = cv.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, S, S);
  const d = c.getImageData(0, 0, S, S), q = d.data;
  for (let i = 0; i < q.length; i += 4) {
    const l = (q[i] * 0.3 + q[i + 1] * 0.59 + q[i + 2] * 0.11) / 255, k = keep ? clamp(keep(q[i], q[i + 1], q[i + 2])) : 0; let a = stops[0], b = stops[stops.length - 1];
    for (let n = 1; n < stops.length; n++) if (l <= stops[n][0]) { a = stops[n - 1]; b = stops[n]; break; }
    const f = clamp((l - a[0]) / Math.max(1e-3, b[0] - a[0])); for (let n = 0; n < 3; n++) { const t = a[1][n] + (b[1][n] - a[1][n]) * f; q[i + n] = t + (q[i + n] - t) * k; }
  }
  c.putImageData(d, 0, 0); return cv;
}
const GOLDS = [[0, [38, 22, 4]], [0.22, [112, 72, 20]], [0.5, [201, 152, 66]], [0.8, [255, 226, 150]], [1, [255, 250, 226]]];
const isGold = (r, g, b) => (r - b - 26) / 34;                              // the brass on the safe stays brass

// the light round a block: yours, the others'
const aura = (mine, rest, a) => (c, x, y, s, own, k) => glow(c, x, y, s * 3.4, own ? mine : rest, a * (0.75 + 0.5 * k));
const vault = {
  yaw: 0.62, pitch: -0.40, line: '214,168,92', net: '150,190,170', aura: aura('255,206,112', '64,214,150', 0.42),
  block: painted({
    plain: [[196, 146, 62], [18, 92, 62]], edge: 'rgba(3,10,7,.55)', deep: 0.62,
    skin(own, i, name) {
      const im = pic('safe'), dial = pic('dial'); if (!im || !dial) return null; const door = name === 'front' || name === 'back';
      return once(`safe${own}${door}`, () => {
        const cv = own ? toned(im, [[0, [96, 60, 16]], [0.10, [150, 104, 38]], [0.35, [214, 166, 78]], [0.75, [255, 232, 164]], [1, [255, 252, 232]]]) : toned(im, [[0, [8, 58, 38]], [0.08, [14, 92, 60]], [0.30, [42, 158, 106]], [0.7, [168, 236, 200]], [1, [244, 255, 250]]], isGold), c = cv.getContext('2d');
        const q = c.createLinearGradient(0, S * 0.2, 0, S * 0.8), g = c.createLinearGradient(0, 0, S, S); (own ? ['#b98440', '#8a5d22'] : ['#17805a', '#0c5038']).forEach((k, n) => q.addColorStop(n, k)); GOLDS.slice(2).concat(GOLDS.slice(2)).forEach(([, k], n, a) => g.addColorStop(n / (a.length - 1), `rgb(${k.join()})`));
        c.fillStyle = q; c.fillRect(S * 0.20, S * 0.20, S * 0.60, S * 0.60); c.strokeStyle = own ? '#5d3a10' : g; c.lineWidth = S * 0.055; c.strokeRect(S * 0.03, S * 0.03, S * 0.94, S * 0.94);
        c.fillStyle = own ? '#5d3a10' : g; for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { c.beginPath(); c.arc(x * S, y * S, S * 0.20, 0, TAU); c.fill(); }
        if (door) c.drawImage(dial, S * 0.24, S * 0.24, S * 0.52, S * 0.52);
        return cv;
      });
    },
  }),
  bead: beads(() => ball('brass', ['#fffbe6', '#ffdc8c', '#b9822f', '#4a2c08']), () => ball('lamp', ['#f2fff8', '#7df0ba', '#1a9a66', '#063c28']), '96,240,176'),
  bolt: (c, a, b, k, seed, w) => light(c, a, b, seed, k, ['40,214,140', '150,255,210', '244,255,250'], w), spark: spark('96,240,176', '244,255,250'),
};

const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
const DICE = [['#fff3c4', '#e9bb58', '#a8701f', '#33200a', '#7a5316'], ['#5fe0a2', '#149a62', '#06573a', '#fff0be', '#c08a34'], ['#5a5f5c', '#1d2321', '#070a09', '#ffeab0', '#b9812c']];     // yours, green glass, black: from its light corner to the dark one, then the pips
const roll = {
  yaw: 0.62, pitch: -0.40, line: '240,207,134', net: '240,207,134', aura: aura('255,214,120', '70,210,140', 0.34),
  block: painted({
    plain: [[190, 138, 52], [12, 112, 74], [24, 30, 28]], edge: null, deep: 0.58,
    skin(own, i, name) {
      const kind = own ? 0 : 1 + (i % 2), A = [[1, 2, 3], [2, 4, 1], [3, 1, 5], [4, 5, 1], [5, 3, 6], [6, 2, 4]][(i * 5) % 6], n = { front: A[0], back: 7 - A[0], right: A[1], left: 7 - A[1], top: A[2], bottom: 7 - A[2] }[name];
      return once(`die${kind}${n}`, () => {
        const cv = canvasOf(S), c = cv.getContext('2d'), D = DICE[kind], g = c.createLinearGradient(0, 0, S, S); g.addColorStop(0, D[0]); g.addColorStop(0.34, D[1]); g.addColorStop(1, D[2]);
        c.fillStyle = D[2]; c.fillRect(0, 0, S, S); c.fillStyle = g; c.beginPath(); c.roundRect ? c.roundRect(3, 3, S - 6, S - 6, S * 0.17) : c.rect(3, 3, S - 6, S - 6); c.fill();
        c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.34)'; c.stroke();
        for (const [x, y] of PIPS[n]) { const X = S / 2 + x * S * 0.255, Y = S / 2 + y * S * 0.255, r = S * 0.098, q = c.createRadialGradient(X + r * 0.35, Y + r * 0.45, r * 0.1, X, Y, r); q.addColorStop(0, D[3]); q.addColorStop(1, D[4]); c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(X - 2, Y - 2, r * 1.12, 0, TAU); c.fill(); c.fillStyle = q; c.beginPath(); c.arc(X, Y, r, 0, TAU); c.fill(); }
        return cv;
      });
    },
  }),
  bead: beads(() => chip(0), (i) => chip(1 + (i % 3)), '255,208,110', 1.28),
  bolt: (c, a, b, k, seed, w) => light(c, a, b, seed, k, ['255,198,84', '255,228,152', '255,250,230'], w), spark: spark('255,196,90', '255,250,230'),
};
const CHIPS = [['#e0ab45', '#fff4cf'], ['#0f7a50', '#f6ecd0'], ['#b3242c', '#f6ecd0'], ['#171c1a', '#e8c47a']];
const chip = (k) => once(`chip${k}`, () => { const cv = canvasOf(64), c = cv.getContext('2d'), [a, b] = CHIPS[k]; c.fillStyle = a; c.beginPath(); c.arc(32, 32, 30, 0, TAU); c.fill(); c.strokeStyle = b; c.lineWidth = 10; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(32, 32, 25, (i * TAU) / 6, (i * TAU) / 6 + 0.42); c.stroke(); } c.fillStyle = b; c.beginPath(); c.arc(32, 32, 14, 0, TAU); c.fill(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 2; c.beginPath(); c.arc(32, 32, 30, 0, TAU); c.stroke(); return cv; });

const jade = {
  yaw: 0.62, pitch: -0.40, line: '150,225,165', net: '150,205,160', aura: aura('255,204,104', '80,226,130', 0.40),
  block: painted({
    plain: [[184, 134, 52], [52, 124, 72]], edge: 'rgba(8,14,8,.5)', deep: 0.6,
    skin(own) {
      const im = pic('tile'); if (!im) return null;
      return once(`tile${own}`, () => (own ? toned(im, GOLDS.map(([l, k]) => [l * 0.62, k])) : toned(im, [[0, [6, 34, 18]], [0.16, [22, 92, 50]], [0.36, [64, 168, 96]], [0.62, [176, 238, 178]], [1, [248, 255, 240]]], (r, g, b) => (r - g + 14) / 26)));
    },
  }),
  bead: beads(() => ball('gold', ['#fffbe6', '#ffdc8c', '#b9822f', '#4a2c08']), () => ball('jade', ['#f4fff0', '#a4efb0', '#3a9a58', '#0f3a20']), '130,255,160'),
  bolt: (c, a, b, k, seed, w) => light(c, a, b, seed, k, ['50,220,110', '170,255,180', '246,255,240'], w), spark: spark('130,255,160', '246,255,240'),
};

// ── Greenback: ink on paper ──────────────────────────────────────────────────────────
const INK = ['165,52,31', '18,58,43'], PAPER = '#f1f6e8';
// the sides of a block as an engraver shades them: a rosette in a frame, lines, or lines both ways
const plate = (own, tone) => once(`plate${own}${tone}`, () => {
  const cv = canvasOf(S), c = cv.getContext('2d'), ink = INK[own ? 0 : 1], m = S * 0.075; c.fillStyle = PAPER; c.fillRect(0, 0, S, S); c.strokeStyle = `rgb(${ink})`;
  const lines = (step, w, turn) => { c.save(); c.translate(S / 2, S / 2); c.rotate(turn); c.lineWidth = w; c.beginPath(); for (let y = -S; y < S; y += step) { c.moveTo(-S, y); c.lineTo(S, y); } c.stroke(); c.restore(); };
  if (tone > 0) lines(9, tone > 1 ? 4.2 : 3.0, 0); if (tone > 1) lines(9, 2.6, Math.PI / 4);
  c.fillStyle = PAPER; c.beginPath(); c.arc(S / 2, S / 2, S * 0.29, 0, TAU); if (tone < 2) c.fill();
  c.lineWidth = 2.6; for (const [R, r, n] of [[0.235, 0.050, 12], [0.150, 0.040, 8]]) { for (const f of [0, Math.PI / n]) { c.beginPath(); for (let i = 0; i <= 200; i++) { const t = (i / 200) * TAU, q = S * (R + r * Math.cos(n * t + f * n)); i ? c.lineTo(S / 2 + Math.cos(t) * q, S / 2 + Math.sin(t) * q) : c.moveTo(S / 2 + Math.cos(t) * q, S / 2 + Math.sin(t) * q); } c.stroke(); } }
  c.fillStyle = `rgb(${ink})`; c.beginPath(); c.arc(S / 2, S / 2, S * 0.055, 0, TAU); c.fill();
  c.strokeStyle = PAPER; c.lineWidth = 9; c.strokeRect(m, m, S - 2 * m, S - 2 * m); c.strokeStyle = `rgb(${ink})`; c.lineWidth = 3; c.strokeRect(m, m, S - 2 * m, S - 2 * m); c.lineWidth = 11; c.strokeRect(0, 0, S, S); return cv;
});
const note = {
  ink: true, yaw: 0.62, pitch: -0.40, line: '18,58,43', net: '18,58,43',
  // a ring that goes out from yours, over and over
  aura(c, x, y, s, own, k) { if (!own) return; c.strokeStyle = `rgba(${INK[0]},${(0.6 - 0.5 * k).toFixed(3)})`; c.lineWidth = 1; c.beginPath(); c.arc(x, y, s * (1.9 + 0.9 * k), 0, TAU); c.stroke(); },
  block(c, x, y, s, T, own, i, D, many) {
    const ink = INK[own ? 0 : 1];
    sides(x, y, s, T, (name, O, u, v, light) => {
      const tone = light > 0.74 ? 0 : light > 0.46 ? 1 : 2;
      if (many) { path(c, O, u, v); c.fillStyle = tone === 0 ? PAPER : `rgba(${ink},${tone === 1 ? 0.45 : 0.8})`; c.fill(); } else pane(c, plate(own, tone), O, u, v, D, 0);
      path(c, O, u, v); c.strokeStyle = `rgb(${ink})`; c.lineWidth = many ? 0.5 : 0.9; c.lineJoin = 'round'; c.stroke();
    });
  },
  // a coin: its rim, and three strokes of shade; a share is a burst of short lines
  bead(c, x, y, r, own, k) {
    const ink = INK[own ? 0 : 1]; if (k > 0.02) { c.strokeStyle = `rgba(${INK[0]},${Math.min(1, k * 1.5)})`; c.lineWidth = 0.9; c.beginPath(); for (let i = 0; i < 12; i++) { const t = (i * TAU) / 12, a = r * 1.5, b = r * (2.2 + 2.2 * (1 - k)) * (i % 2 ? 0.8 : 1.15); c.moveTo(x + Math.cos(t) * a, y + Math.sin(t) * a); c.lineTo(x + Math.cos(t) * b, y + Math.sin(t) * b); } c.stroke(); }
    c.fillStyle = PAPER; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.strokeStyle = `rgb(${ink})`; c.lineWidth = 0.55; c.beginPath(); for (const d of [0.05, 0.38, 0.68]) { const h = Math.sqrt(1 - d * d) * r * 0.86; c.moveTo(x - h * 0.2 + d * r * 0.5, y + d * r); c.lineTo(x + h, y + d * r); } c.stroke(); c.lineWidth = 1; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  },
  // a white line between two of ink, sharp at its corners
  bolt(c, a, b, k, seed, w) { c.globalAlpha = Math.min(1, k * 1.3); jagged(c, a, b, seed); c.lineJoin = 'miter'; c.lineCap = 'butt'; for (const [ink, l] of [[`rgb(${INK[1]})`, 4.2], ['#fdfff8', 2.0]]) { c.strokeStyle = ink; c.lineWidth = l * w; c.stroke(); } c.globalAlpha = 1; },
  spark(c, x, y) { c.fillStyle = `rgb(${INK[0]})`; c.beginPath(); c.arc(x, y, 2, 0, TAU); c.fill(); c.strokeStyle = `rgba(${INK[0]},.55)`; c.lineWidth = 0.7; c.beginPath(); c.arc(x, y, 4, 0, TAU); c.stroke(); },
};

const LOOKS = { note, vault, roll, jade };
export const meshLook = (id = look()) => LOOKS[id] || null;
