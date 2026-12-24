// The Hunt's "The Strike" in LoneStrike Cash's own looks and in Steampunk (3.9.39). Gavin: "What
// about in hunt he lightening strike? Should it also match the overall theme of each?" The other
// themes have lightning alone (lightning-webgl.js); here it is made of what the theme is made of,
// and strikes something that belongs there:
//
//   Greenback     a storm an engraver cut, over his rocks and his anvil, all in ink on paper
//   The Vault     arcs from a brass rail to a wall of deposit boxes; the one struck springs open
//   High Roller   golden lightning on the numbers of a roulette table
//   Jade Temple   a storm over the temple; carved seals light up, and the door between them
//   Steampunk     a row of Tesla coils under the clouds, passing it on from one to the next
//
// How often it strikes goes by the pool's hashrate, as it did before: about once a second with a
// few miners, three times with a rack of them. One in twenty is a golden one.
import { IS_CASH } from '../../coin.js';
import { SPARK, glow, jag, rng } from '../steam/spark.js';

const TAU = Math.PI * 2, LASTS = 1.15;             // how long what was struck shows it, in seconds
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (v) => { const q = clamp(v); return q * q * (3 - 2 * q); };
const got = {};
const pic = (src) => { if (!got[src] && typeof Image !== 'undefined') { const im = new Image(); im.decoding = 'async'; im.src = src; got[src] = im; } const im = got[src]; return im && im.complete && im.naturalWidth > 0 ? im : null; };
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const line = (c, pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); };
const rays = (c, x, y, r0, r1, n, rgb, a, w) => { if (a <= 0) return; c.strokeStyle = `rgba(${rgb},${Math.min(1, a)})`; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < n; i++) { const t = (i * TAU) / n, l = i % 2 ? 0.6 : 1; c.moveTo(x + Math.cos(t) * r0, y + Math.sin(t) * r0); c.lineTo(x + Math.cos(t) * (r0 + (r1 - r0) * l), y + Math.sin(t) * (r0 + (r1 - r0) * l)); } c.stroke(); };
// a bolt of light with a few twigs, in the colours of col: k, how bright; w, how wide
function light(c, a, b, seed, k, w, col, twigs = 2, wild = 0.30) {
  const pts = jag(a, b, seed, wild, 0), r = rng(seed + 5), far = Math.hypot(b.x - a.x, b.y - a.y), one = (p, q, z) => { c.lineJoin = c.lineCap = 'round'; for (const [rgb, al, lw] of [[col.far, 0.16, 11], [col.far, 0.34, 5.5], [col.mid, 0.85, 2.3], [col.core, 0.98, 1.05]]) { c.strokeStyle = `rgba(${rgb},${al * q})`; c.lineWidth = lw * z; line(c, p); c.stroke(); } };
  c.save(); c.globalCompositeOperation = 'lighter'; one(pts, k, w);
  for (let i = 0; i < twigs; i++) { const p = pts[Math.floor(pts.length * (0.2 + 0.55 * r()))], d = Math.atan2(b.y - a.y, b.x - a.x) + (r() < 0.5 ? -1 : 1) * (0.4 + 0.7 * r()), l = far * (0.16 + 0.24 * r()); one(jag(p, { x: p.x + Math.cos(d) * l, y: p.y + Math.sin(d) * l }, seed + 11 + i, 0.42, 0), k * 0.7, w * 0.55); }
  glow(c, b.x, b.y, 13 * w + 5, col.far, 0.75 * k); glow(c, b.x, b.y, 5 * w + 2, col.core, k); c.restore();
}
const GOLD = { far: '255,198,84', mid: '255,228,152', core: '255,250,230' };      // brass, not Bitcoin's orange
// storm clouds along the top, from the painted valley (tools/storm_art.py), h high, in the theme's own colour
const cloudy = (g, h, tint, a = 1) => { const im = g.pics.sky; if (!im) return null; const cv = canvasOf(g.W * g.D, h * g.D), c = cv.getContext('2d'), sw = im.naturalWidth || im.width, k = Math.max(g.W / sw, h / (sw * 0.42)) * g.D; c.imageSmoothingQuality = 'high'; c.drawImage(im, (cv.width - sw * k) / 2, -sw * 0.10 * k, sw * k, ((im.naturalHeight || im.height) * k)); c.globalCompositeOperation = 'color'; c.fillStyle = tint; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'destination-in'; const q = c.createLinearGradient(0, 0, 0, cv.height); q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(0.45, `rgba(0,0,0,${a * 0.85})`); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(0, 0, cv.width, cv.height); const e = c.createLinearGradient(0, 0, cv.width, 0), z = Math.min(0.2, 22 / g.W); for (const [p, v] of [[0, 0], [z, 1], [1 - z, 1], [1, 0]]) e.addColorStop(p, `rgba(0,0,0,${v})`); c.fillStyle = e; c.fillRect(0, 0, cv.width, cv.height); const up = c.createLinearGradient(0, 0, 0, 16 * g.D); up.addColorStop(0, 'rgba(0,0,0,0)'); up.addColorStop(1, '#000'); c.fillStyle = up; c.fillRect(0, 0, cv.width, cv.height); return cv; };
// a picture w by h (or a part of it), at the size it is shown in
const fitted = (g, im, w, h, from = null) => { const key = `${im.src || ''}|${w.toFixed(1)}|${from ? from.join() : ''}`; if (!g.kept.has(key)) { const cv = canvasOf(w * g.D, h * g.D), c = cv.getContext('2d'), [sx, sy, sw, sh] = from || [0, 0, im.naturalWidth || im.width, im.naturalHeight || im.height]; c.imageSmoothingQuality = 'high'; c.drawImage(im, sx, sy, sw, sh, 0, 0, cv.width, cv.height); g.kept.set(key, cv); } return g.kept.get(key); };

// ── Greenback ────────────────────────────────────────────────────────────────────────
const INK = '18,58,43', RED = '165,52,31', PAPER = '#eff4e6';
// a zigzag as in old prints: long strokes down, short ones back, broad in the middle and sharp at both ends. side(f): the line f of its width to the right of its middle (-1: its left edge)
function zigzag(a, b, seed, n, w) {
  const r = rng(seed), dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, flip = seed % 2 ? 1 : -1, mid = [];
  for (let i = 0; i <= n; i++) { const end = i === 0 || i === n, t = i / n, off = end ? 0 : (i % 2 ? 1 : -1) * flip * len * (0.050 + 0.030 * r()), u = end ? t : t + (i % 2 ? 0.36 : -0.32) / n; mid.push({ x: a.x + dx * u + nx * off, y: a.y + dy * u + ny * off, w: w * Math.min(1, t / 0.16) * (1 - t) ** 0.72 }); }
  const out = mid.map((p, i) => { const A = mid[Math.max(0, i - 1)], B = mid[Math.min(n, i + 1)], u = (q, z) => { const l = Math.hypot(z.x - q.x, z.y - q.y) || 1; return [-(z.y - q.y) / l, (z.x - q.x) / l]; }, e = i > 0 ? u(A, p) : u(p, B), f = i < n ? u(p, B) : u(A, p), mx = e[0] + f[0], my = e[1] + f[1], l = Math.hypot(mx, my) || 1, k = 1 / Math.max(0.42, (mx * e[0] + my * e[1]) / l); return [(mx / l) * k, (my / l) * k]; });
  return { mid, side: (f) => mid.map((p, i) => ({ x: p.x - out[i][0] * p.w * f, y: p.y - out[i][1] * p.w * f })) };
}
// an engraver's storm cloud: round shapes, one over the other, shaded with lines along their undersides
function engravedClouds(c, W, h, seed) {
  const r = rng(seed), ink = (a) => `rgba(${INK},${a})`;
  for (let i = 0; i < W / 5; i++) { const x = r() * W * 1.1, y = h * (0.45 + 0.35 * r()), l = h * (0.25 + 0.55 * r()); c.strokeStyle = ink(0.16 + 0.18 * r()); c.lineWidth = 0.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x - l * 0.34, y + l); c.stroke(); }     // rain, far off
  for (const [y0, R] of [[0.56, 0.30], [0.34, 0.36], [0.06, 0.42]]) {
    let x = -h * 0.3 + r() * h * 0.2; while (x < W + h * 0.4) {
      const q = h * R * (0.78 + 0.5 * r()), y = h * y0 + (r() - 0.5) * h * 0.13; c.fillStyle = PAPER; c.beginPath(); c.arc(x, y, q, 0, TAU); c.fill();
      c.save(); c.beginPath(); c.arc(x, y, q, 0, TAU); c.clip(); c.lineCap = 'butt';
      for (let k = 0, d = 0; d < q * 0.80; k++) { const z = d / q, a0 = 0.10 + 0.9 * z + 0.25 * r() * z, a1 = Math.PI - 0.16 - 0.95 * z - 0.25 * r() * z; if (a1 > a0) { c.strokeStyle = ink(0.95 - 0.35 * z); c.lineWidth = Math.max(0.45, 1.5 * (1 - z * 1.15)); c.beginPath(); c.arc(x - q * 0.03, y - q * 0.02 - d * 0.30, q - d, a0, a1); c.stroke(); } d += Math.max(1.7, q * (0.050 + 0.035 * z)); }
      c.restore(); c.strokeStyle = ink(0.95); c.lineWidth = 1.3; c.beginPath(); c.arc(x, y, q, -0.12, Math.PI + 0.12); c.stroke(); x += q * (1.05 + 0.4 * r());
    }
  }
}
const note = {
  files: { rock1: '/note/rock1.webp?v=dda85606', rock2: '/note/rock2.webp?v=5600959f', rock3: '/note/rock3.webp?v=56976311', anvil: '/note/anvil.webp?v=a76ff8e5' },
  places(W, H) { const s = clamp(Math.min(H * 0.37, W * 0.285), 40, 118); let n = clamp(Math.round(W / (s * 1.34)), 3, 9); if (n % 2 === 0) n--; const gap = (W - s) / (n - 1), G = H - 9; return Array.from({ length: n }, (_, i) => { const mid = i === (n - 1) / 2; return { x: s / 2 + gap * i, y: G - s * (mid ? 0.86 : 0.84), s, G, anvil: mid, k: ['rock1', 'rock3', 'rock2'][i % 3] }; }); },
  base(c, g) {
    const G = g.H - 9; engravedClouds(c, g.W, g.H * 0.46, 7); c.strokeStyle = `rgb(${INK})`; c.lineWidth = 1.3; c.beginPath(); c.moveTo(0, G); c.lineTo(g.W, G); c.stroke();
    const r = rng(3); c.lineWidth = 0.7; for (let i = 0; i < g.W / 3; i++) { const x = r() * g.W, l = 3 + r() * 13, y = G + 2 + r() * 6; c.strokeStyle = `rgba(${INK},${0.35 + 0.4 * r()})`; c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y); c.stroke(); }
  },
  from: (T, r, g) => ({ x: clamp(T.x + (r() - 0.5) * g.W * 0.42, 8, g.W - 8), y: g.H * (0.13 + 0.12 * r()) }),
  target(c, T, g, q, big) {
    const jolt = q < 0.3 ? Math.sin(q * 70) * 1.8 * (1 - q / 0.3) : 0, im = g.pics[T.anvil ? 'anvil' : T.k]; if (!im) return; c.save(); c.translate(T.x + jolt, T.G);
    if (T.anvil) { const w = T.s * 1.22, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, h = (w * ih * 0.475) / iw; c.drawImage(fitted(g, im, w, h, [0, ih * 0.525, iw, ih * 0.475]), -w / 2, -h + 4, w, h); } else c.drawImage(fitted(g, im, T.s, T.s), -T.s / 2, -T.s * 0.965, T.s, T.s);
    c.restore();
    if (q < 0.75) { const a = (1 - q / 0.75) * 0.95; rays(c, T.x, T.y, T.s * 0.20, T.s * ((big ? 0.62 : 0.46) + 0.36 * q), 18, RED, a, Math.max(1, T.s * 0.018)); if (big) rays(c, T.x, T.y, T.s * 0.7, T.s * (0.86 + 0.4 * q), 26, RED, a * 0.7, 1); }
  },
  bolt(c, b, k, g) {
    const z = clamp(g.H / 230, 0.7, 1.5), w = (b.big ? 9.5 : 7) * z, n = 7, one = (P, fill) => {
      line(c, [...P.side(-1), ...P.side(1).reverse()]); c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = `rgba(${INK},.62)`; c.lineWidth = 0.7; for (const f of [0.30, 0.55, 0.78]) { line(c, P.side(f)); c.stroke(); } line(c, [...P.side(-1), ...P.side(1).reverse()]); c.closePath(); c.strokeStyle = `rgb(${INK})`; c.lineWidth = 1.4; c.lineJoin = 'miter'; c.miterLimit = 6; c.stroke(); };
    c.save(); c.globalAlpha = k; const P = zigzag(b.a, b.b, b.seed, n, w), fill = b.big ? '#d8583c' : '#fcfef7', r = rng(b.seed + 1);
    for (const s of [-1, 1]) { const p = P.mid[s < 0 ? 3 : 5], l = g.H * (0.14 + 0.08 * r()); one(zigzag(p, { x: p.x + s * l * 0.95, y: p.y + l * 0.9 }, b.seed + 9 + s, 5, w * 0.46), fill); }
    one(P, fill); c.restore();
  },
  longer: 0.10, chips: 9, chip(c, p) { c.beginPath(); p.v.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = p.shade < 0.55 ? PAPER : `rgb(${INK})`; c.fill(); c.strokeStyle = `rgb(${INK})`; c.lineWidth = 0.7; c.stroke(); },
};

// ── The Vault ────────────────────────────────────────────────────────────────────────
const brass = (c, y0, y1) => { const g = c.createLinearGradient(0, y0, 0, y1); for (const [q, v] of [[0, '#7a531c'], [0.22, '#ffe9b4'], [0.45, '#c8964a'], [0.8, '#6d4617'], [1, '#2a1906']]) g.addColorStop(q, v); return g; };
const ball = (c, x, y, r, tones = ['#fff6d8', '#e3b75f', '#8a5f20', '#2a1906']) => { const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.08, x, y, r); tones.forEach((v, i) => g.addColorStop(i / (tones.length - 1), v)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const vault = {
  files: { box: '/vault/box.webp?v=023ace66', open: '/vault/drawer.webp?v=c856bc05' },
  shape(W, H) { const rows = H > 160 ? 2 : 1, s = clamp((H * 0.56) / rows, 32, 82), cols = Math.max(4, Math.round(W / (s + 3))), w = W / cols, u = clamp(H / 230, 0.62, 1.5), n = clamp(Math.round(W / 118), 3, 9); return { rows, cols, w, h: Math.min(s, w) * 0.97, u, balls: Array.from({ length: n }, (_, i) => ({ x: (W * (i + 0.5)) / n, y: 41 * u, r: 6.6 * u })) }; },
  places(W, H) { const S = this.shape(W, H), out = []; for (let r = 0; r < S.rows; r++) for (let i = 0; i < S.cols; i++) out.push({ x: S.w * (i + 0.5), cy: H - (S.rows - r - 0.5) * (S.h + 2) - 2, s: S.w - 2, h: S.h, y: H - (S.rows - r - 0.5) * (S.h + 2) - 2 - S.h * 0.22 }); return out; },
  base(c, g) {
    const S = this.shape(g.W, g.H), top = g.H - S.rows * (S.h + 2) - 7, u = S.u; c.fillStyle = 'rgba(3,9,7,.82)'; c.fillRect(0, top, g.W, g.H - top); c.fillStyle = brass(c, top - 1, top + 4); c.fillRect(0, top - 1, g.W, 4.4);
    for (const T of g.targets) if (g.pics.box) { c.drawImage(fitted(g, g.pics.box, T.s, T.h), T.x - T.s / 2, T.cy - T.h / 2, T.s, T.h); }
    const dark = c.createLinearGradient(0, top, 0, g.H); dark.addColorStop(0, 'rgba(2,10,8,.10)'); dark.addColorStop(1, 'rgba(2,10,8,.46)'); c.fillStyle = dark; c.fillRect(0, top + 4, g.W, g.H - top - 4);
    // the rail, and what hangs from it: porcelain, and a ball for the arcs to leave from
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, 13.5 * u, g.W, 3); c.fillStyle = brass(c, 5 * u, 13.5 * u); c.fillRect(0, 5 * u, g.W, 8.5 * u);
    for (const B of S.balls) { c.fillStyle = brass(c, 3 * u, 15.5 * u); c.fillRect(B.x - 6 * u, 3 * u, 12 * u, 12.5 * u); for (let i = 0; i < 4; i++) { const y = (18 + i * 4.6) * u, w = (15 - i * 1.7) * u, q = c.createLinearGradient(B.x - w / 2, 0, B.x + w / 2, 0); for (const [z, v] of [[0, '#04130d'], [0.28, '#6fd3a4'], [0.45, '#1f6f4c'], [1, '#03100b']]) q.addColorStop(z, v); c.fillStyle = q; c.beginPath(); c.ellipse(B.x, y, w / 2, 2.7 * u, 0, 0, TAU); c.fill(); } ball(c, B.x, B.y, B.r); }
  },
  from(T, r, g) { const S = this.shape(g.W, g.H), near = [...S.balls].sort((a, b) => Math.abs(a.x - T.x) - Math.abs(b.x - T.x)), B = near[r() < 0.68 ? 0 : 1] || near[0]; return { x: B.x, y: B.y + B.r * 0.7 }; },
  target(c, T, g, q, big) {
    if (q >= 1) return; const out = ease(q / 0.13) * (1 - ease((q - 0.74) / 0.26)), im = g.pics.open; c.save(); c.translate(T.x, T.cy);
    c.globalCompositeOperation = 'lighter'; glow(c, 0, 0, T.s * (0.9 + 0.3 * out), big ? '255,206,112' : '110,245,175', (0.75 - 0.35 * q) * Math.max(out, 1 - q * 6)); c.globalCompositeOperation = 'source-over';
    if (im && out > 0.02) { const k = 0.86 + 0.42 * out, w = T.s * k, h = (w * (im.naturalHeight || im.height)) / (im.naturalWidth || im.width); c.globalAlpha = Math.min(1, out * 3); c.shadowColor = 'rgba(0,0,0,.75)'; c.shadowBlur = 9 * g.D; c.shadowOffsetY = 3 * g.D; c.drawImage(fitted(g, im, T.s * 1.28, (T.s * 1.28 * h) / w), -w / 2, -h * 0.52, w, h); c.shadowColor = 'transparent'; }
    if (q < 0.16) { c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(210,255,232,${0.6 * (1 - q / 0.16)})`; c.fillRect(-T.s / 2, -T.h / 2, T.s, T.h); } c.restore();
  },
  bolt(c, b, k, g) { light(c, b.a, b.b, b.seed + b.beat * 31, k, (b.big ? 1.05 : 0.72) * clamp(g.H / 230, 0.7, 1.4), b.big ? GOLD : SPARK, 2, 0.26); },
  chips: 5, more: 10, chip(c, p) { const w = 6.4, h = w * (0.16 + 0.36 * Math.abs(Math.cos(p.turn * 3))); c.fillStyle = '#e7f1dd'; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = '#3d9a68'; c.fillRect(-w / 2 + 0.4, -h / 2 + 0.35, w - 0.8, Math.max(0.2, h - 0.7)); c.fillStyle = '#d9f3e0'; c.beginPath(); c.ellipse(0, 0, 1, Math.min(1, h * 0.32), 0, 0, TAU); c.fill(); },
};

// ── High Roller ──────────────────────────────────────────────────────────────────────
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]), CREAM = '#f6ecd0';
const roll = {
  files: { wheel: '/roll/wheel.webp?v=27709eb7' }, font: "700 20px 'Josefin Sans'",
  shape(W, H) { const cols = W > 262 ? 12 : W > 200 ? 9 : 6, w = Math.min(W / (cols + 1.02), 58), h = clamp(H * 0.158, 19, 46), x = (W - w * (cols + 1)) / 2; const y = H - 3 * h - 4, u = clamp(H / 230, 0.7, 1.4), free = y - 16 * u; return { cols, w, h, x, y, u, wheel: free > 118 ? { x: W / 2, y: 16 * u + free / 2, r: Math.min(free / 2 - 9, W * 0.40, 190) } : null }; },
  places(W, H) { const S = this.shape(W, H), out = [{ x: S.x + S.w / 2, y: S.y + S.h * 1.5, n: 0, tall: 1 }]; for (let i = 0; i < S.cols; i++) for (let r = 0; r < 3; r++) out.push({ x: S.x + S.w * (i + 1.5), y: S.y + S.h * (r + 0.5), n: 3 * i + 3 - r, col: i }); return out; },
  oval(c, x, y, w, h, n, k = 1) { const tall = n === 0 ? 1.6 : 1; c.fillStyle = n === 0 ? '#0d7a4a' : REDS.has(n) ? '#b3202a' : '#14110d'; c.beginPath(); c.ellipse(x, y, w * 0.41 * k, h * 0.39 * k * tall, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(246,236,208,.55)'; c.lineWidth = 0.8 * k; c.stroke(); c.fillStyle = CREAM; c.font = `700 ${Math.min(h * 0.50, w * 0.52) * k}px 'Josefin Sans',sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), x, y + h * 0.055 * k); },
  base(c, g) {
    const S = this.shape(g.W, g.H), R = S.x + S.w * (S.cols + 1); c.fillStyle = 'rgba(0,14,8,.42)'; c.fillRect(S.x, S.y, R - S.x, S.h * 3); c.strokeStyle = CREAM; c.lineWidth = 1.5; c.beginPath(); c.moveTo(S.x + S.w, S.y); c.lineTo(S.x + S.w * 0.35, S.y); c.quadraticCurveTo(S.x, S.y + S.h * 1.5, S.x + S.w * 0.35, S.y + S.h * 3); c.lineTo(S.x + S.w, S.y + S.h * 3); c.stroke(); c.strokeRect(S.x + S.w, S.y, S.w * S.cols, S.h * 3);
    c.lineWidth = 0.9; c.strokeStyle = 'rgba(246,236,208,.72)'; c.beginPath(); for (let i = 1; i < S.cols; i++) { c.moveTo(S.x + S.w * (i + 1), S.y); c.lineTo(S.x + S.w * (i + 1), S.y + S.h * 3); } for (const r of [1, 2]) { c.moveTo(S.x + S.w, S.y + S.h * r); c.lineTo(R, S.y + S.h * r); } c.stroke();
    for (const T of g.targets) this.oval(c, T.x, T.y, S.w, S.h, T.n);
    // the sign above it: a strip of brass, its lamps out
    const u = clamp(g.H / 230, 0.7, 1.4); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, 14 * u, g.W, 3); c.fillStyle = brass(c, 2 * u, 14 * u); c.fillRect(0, 2 * u, g.W, 12 * u);
  },
  over(c, g, t, live) { const u = clamp(g.H / 230, 0.7, 1.4), O = this.shape(g.W, g.H).wheel, im = g.pics.wheel; if (O && im) { const S = fitted(g, im, O.r * 2, O.r * 2); c.save(); c.translate(O.x, O.y); c.save(); c.shadowColor = 'rgba(0,0,0,.65)'; c.shadowBlur = 16 * g.D; c.shadowOffsetY = 5 * g.D; c.fillStyle = '#1a0c06'; c.beginPath(); c.arc(0, 0, O.r * 0.97, 0, TAU); c.fill(); c.restore(); c.rotate(live ? t * 0.22 : 0.3); c.drawImage(S, -O.r, -O.r, O.r * 2, O.r * 2); c.restore(); c.fillStyle = 'rgba(2,20,12,.30)'; c.beginPath(); c.arc(O.x, O.y, O.r * 0.985, 0, TAU); c.fill(); }
    const n = Math.round(g.W / (15 * u)), at = live ? Math.floor(t * 5) : 0; for (let i = 0; i < n; i++) { const x = (g.W * (i + 0.5)) / n, on = (i + at) % 3 === 0 ? 1 : 0.28; ball(c, x, 8 * u, 3 * u, on === 1 ? ['#ffffff', '#ffe9a8', '#f0a83a'] : ['#c99a52', '#7a531c', '#3a240a']); if (on === 1) { c.save(); c.globalCompositeOperation = 'lighter'; glow(c, x, 8 * u, 10 * u, '255,200,100', 0.55); c.restore(); } } },
  from: (T, r, g) => ({ x: clamp(T.x + (r() - 0.5) * g.W * 0.5, 6, g.W - 6), y: 14 * clamp(g.H / 230, 0.7, 1.4) }),
  target(c, T, g, q, big) {
    if (q >= 1) return; const S = this.shape(g.W, g.H), up = ease(q / 0.12) * (1 - ease((q - 0.62) / 0.38)), w = S.w, h = T.tall ? S.h * 3 : S.h; c.save();
    if (big && !T.tall) { c.fillStyle = `rgba(255,206,110,${0.34 * (1 - q)})`; c.fillRect(T.x - w / 2, S.y, w, S.h * 3); }
    c.fillStyle = `rgba(255,214,120,${0.62 * (1 - q)})`; c.fillRect(T.x - w / 2, T.y - h / 2, w, h); c.strokeStyle = `rgba(255,240,196,${1 - q})`; c.lineWidth = 2; c.strokeRect(T.x - w / 2, T.y - h / 2, w, h);
    const k = 1 + (big ? 0.95 : 0.52) * up, y = T.y - S.h * (big ? 0.5 : 0.22) * up; c.globalCompositeOperation = 'lighter'; glow(c, T.x, y, S.w * (1.1 + 0.5 * up), '255,196,90', 0.75 * up); rays(c, T.x, y, S.w * 0.62 * k, S.w * (0.82 + 0.25 * q) * k, 20, '255,224,150', up * 0.9, 1.4); c.globalCompositeOperation = 'source-over';
    if (up > 0.02) { c.fillStyle = '#f3cf86'; c.beginPath(); c.ellipse(T.x, y, S.w * 0.47 * k, S.h * 0.46 * k * (T.tall ? 1.55 : 1), 0, 0, TAU); c.fill(); this.oval(c, T.x, y, S.w, S.h, T.n, k); } c.restore();
  },
  bolt(c, b, k, g) { light(c, b.a, b.b, b.seed + b.beat * 31, k, (b.big ? 1.15 : 0.80) * clamp(g.H / 230, 0.7, 1.4), GOLD, 2, 0.28); },
  chips: 3, more: 11, chip(c, p) { const f = 0.22 + 0.78 * Math.abs(Math.cos(p.turn * 3)); c.scale(1, f); c.fillStyle = p.shade < 0.33 ? '#b3202a' : p.shade < 0.66 ? '#0f7a4c' : '#1a1c1a'; c.beginPath(); c.arc(0, 0, 3.3, 0, TAU); c.fill(); c.strokeStyle = '#fbf4e0'; c.lineWidth = 1.1; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(0, 0, 2.8, i * 1.571, i * 1.571 + 0.6); c.stroke(); } },
};

// ── Jade Temple ──────────────────────────────────────────────────────────────────────
const JADE = { far: '60,235,150', mid: '170,255,214', core: '244,255,250' };
const jade = {
  files: { sky: '/steam/storm-valley.webp?v=f45431cc', temple: '/jade/temple.webp?v=f73c0cee', seal1: '/jade/seal1.webp?v=56e73409', seal2: '/jade/seal2.webp?v=f97fc1cd', seal3: '/jade/seal3.webp?v=91f940da', seal4: '/jade/seal4.webp?v=2570ccfc', seal5: '/jade/seal5.webp?v=ce4a9744' },
  places(W, H) {
    const hT = Math.min(H * 0.74, W * 0.58), wide = W > 460, s = clamp(Math.min(H * 0.265, W * (wide ? 0.105 : 0.168)), 34, 96), at = wide ? [0.07, 0.18, 0.29, 0.71, 0.82, 0.93] : [0.115, 0.29, 0.71, 0.885];
    return [{ x: W / 2, y: H - 6 - hT + 3, temple: true, h: hT, w: hT * 1.182, G: H - 5 }, ...at.map((q, i) => ({ x: W * q, y: H - 5 - s * 0.93, s, G: H - 5, k: 'seal' + ((i % 5) + 1) }))];
  },
  base(c, g) {
    const cl = cloudy(g, g.H * 0.62, '#2f7a5a', 0.95); if (cl) c.drawImage(cl, 0, 0, g.W, g.H * 0.62); const T = g.targets[0];
    const haze = c.createRadialGradient(T.x, T.G - T.h * 0.55, 0, T.x, T.G - T.h * 0.55, T.h); haze.addColorStop(0, 'rgba(60,190,130,.24)'); haze.addColorStop(1, 'rgba(60,190,130,0)'); c.fillStyle = haze; c.fillRect(0, 0, g.W, g.H);
    if (g.pics.temple) c.drawImage(fitted(g, g.pics.temple, T.w, T.h), T.x - T.w / 2, T.G - T.h, T.w, T.h);
    const low = c.createLinearGradient(0, g.H - 30, 0, g.H); low.addColorStop(0, 'rgba(1,8,5,0)'); low.addColorStop(1, 'rgba(1,8,5,.75)'); c.fillStyle = low; c.fillRect(0, g.H - 30, g.W, 30);
  },
  from: (T, r, g) => ({ x: clamp(T.x + (r() - 0.5) * g.W * 0.36, 6, g.W - 6), y: g.H * (0.01 + 0.07 * r()) }),
  target(c, T, g, q, big) {
    const a = q < 1 ? 1 - ease(q) : 0;
    if (T.temple) {
      if (a <= 0) return; const door = [T.x + T.w * 0.0, T.G - T.h * 0.268, T.h * 0.125]; c.save(); c.globalCompositeOperation = 'lighter'; glow(c, door[0], door[1], door[2] * 2.6, JADE.far, 0.85 * a); glow(c, door[0], door[1], door[2] * 1.1, JADE.core, 0.6 * a); glow(c, T.x, T.y + 4, T.h * 0.30, JADE.far, 0.8 * a);
      // it runs down the stairs to the door
      const y = T.y + (T.h * 0.60) * clamp(q / 0.3), l = c.createLinearGradient(0, T.y, 0, y); l.addColorStop(0, `rgba(${JADE.far},0)`); l.addColorStop(0.8, `rgba(${JADE.mid},${0.24 * a})`); l.addColorStop(1, `rgba(${JADE.mid},0)`); c.fillStyle = l; for (const k of [0.012, 0.026, 0.040, 0.054]) c.fillRect(T.x - T.w * k, T.y, T.w * k * 2, y - T.y); c.restore(); return;
    }
    const im = g.pics[T.k]; if (!im) return; const S = fitted(g, im, T.s, T.s), y = T.G - T.s; c.save(); c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 7 * g.D; c.shadowOffsetY = 2 * g.D; c.drawImage(S, T.x - T.s / 2, y, T.s, T.s); c.shadowColor = 'transparent';
    if (a > 0) { c.globalCompositeOperation = 'lighter'; glow(c, T.x, y + T.s / 2, T.s * (0.95 + (big ? 0.4 : 0)), JADE.far, 0.62 * a); c.globalAlpha = a; c.drawImage(S, T.x - T.s / 2, y, T.s, T.s); c.globalAlpha = a * 0.28; c.drawImage(S, T.x - T.s / 2, y, T.s, T.s); } c.restore();
  },
  bolt(c, b, k, g) { light(c, b.a, b.b, b.seed + b.beat * 31, k, (b.big ? 1.15 : 0.78) * clamp(g.H / 230, 0.7, 1.4), JADE, b.big ? 4 : 2, 0.30); },
  chips: 6, more: 7, chip(c, p) { c.beginPath(); p.v.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = p.shade < 0.5 ? '#6fe3a8' : p.shade < 0.8 ? '#1f8f60' : '#f3d690'; c.fill(); },
};

// ── Steampunk ────────────────────────────────────────────────────────────────────────
const steam = {
  files: { sky: '/steam/storm-valley.webp?v=f45431cc', big: IS_CASH ? '/steam/coil-cash.webp?v=25216aaf' : '/steam/coil.webp?v=e7cfcd8f', small: IS_CASH ? '/steam/coil2-cash.webp?v=07375d75' : '/steam/coil2.webp?v=90c585d7' },
  places(W, H) { const hb = H * 0.62, hs = H * 0.49; let n = clamp(Math.round(W / (hs * 0.78)), 3, 11); if (n % 2 === 0) n--; const G = H - 10, step = W / n; return Array.from({ length: n }, (_, i) => { const mid = i === (n - 1) / 2, h = mid ? hb : hs; return { x: step * (i + 0.5), h, w: h * (mid ? 201 / 325 : 163 / 303), G, big: mid, y: G - h * (mid ? 0.955 : 0.965), i }; }); },
  base(c, g) {
    const cl = cloudy(g, g.H * 0.60, IS_CASH ? '#4a8a74' : '#86705a', IS_CASH ? 0.92 : 0.8); if (cl) c.drawImage(cl, 0, 0, g.W, g.H * 0.60);
    for (const T of g.targets) { const im = g.pics[T.big ? 'big' : 'small']; c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.ellipse(T.x, T.G, T.w * 0.56, 3.4, 0, 0, TAU); c.fill(); if (im) c.drawImage(fitted(g, im, T.w, T.h), T.x - T.w / 2, T.G - T.h, T.w, T.h); }
    const G = g.H - 10; c.fillStyle = brass(c, G, G + 9); c.globalAlpha = 0.9; c.fillRect(0, G, g.W, 9); c.globalAlpha = 1; for (let x = 9; x < g.W; x += 24) ball(c, x, G + 4.6, 1.9);
  },
  from: (T, r, g) => ({ x: clamp(T.x + (r() - 0.5) * g.W * 0.36, 6, g.W - 6), y: g.H * (0.01 + 0.08 * r()) }),
  target(c, T, g, q, big, seed, live) {
    if (q >= 1) return; const a = 1 - ease(q), y = T.y + T.h * (T.big ? 0.06 : 0.07); c.save(); c.globalCompositeOperation = 'lighter'; glow(c, T.x, y, T.h * (T.big ? 0.52 : 0.40), SPARK.far, 0.85 * a); glow(c, T.x, y, T.h * 0.14, SPARK.core, 0.9 * a); glow(c, T.x, T.G - T.h * 0.42, T.h * 0.30, SPARK.far, 0.32 * a); c.restore();
    // and on to the next
    if (live && q > 0.06 && q < 0.34) for (const d of [-1, 1]) { const N = g.targets[T.i + d]; if (N && (big || (seed + d) % 3)) light(c, { x: T.x + d * T.w * (T.big ? 0.34 : 0.18), y }, { x: N.x - d * N.w * (N.big ? 0.40 : 0.16), y: N.y + N.h * 0.07 }, seed * 3 + d + Math.floor(q * 18) * 7, (1 - q / 0.34) * 0.9, 0.52, SPARK, 1, 0.34); }
  },
  bolt(c, b, k, g) { light(c, b.a, b.b, b.seed + b.beat * 31, k, (b.big ? 1.2 : 0.80) * clamp(g.H / 230, 0.7, 1.4), SPARK, b.big ? 4 : 2, 0.30); },
  chips: 5, more: 8, chip(c, p) { c.fillStyle = `rgba(${p.shade < 0.5 ? SPARK.mid : SPARK.core},1)`; c.beginPath(); c.arc(0, 0, 0.8 + p.shade * 0.8, 0, TAU); c.fill(); },
};

// ── the storm itself ─────────────────────────────────────────────────────────────────
const LOOKS = { 'cash-note': note, 'cash-vault': vault, 'cash-roll': roll, 'cash-jade': jade, 'cash-steam': steam, steampunk: steam };
const themeId = () => (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme')) || '';
export const ownStrikes = () => !!LOOKS[themeId()];
export function createStrikes(id = themeId()) {
  const L = LOOKS[id]; if (!L) return null; let g = null, had = -1, t = 0, next = 0.25, count = 0, chips = []; const bolts = [], hits = new Map(), chance = rng((Date.now() % 9973) + 1);
  const pics = () => { let n = 0; const all = {}; for (const [k, f] of Object.entries(L.files)) { all[k] = pic(f); if (all[k]) n++; } return [all, n]; };
  if (L.font && typeof document !== 'undefined' && document.fonts) document.fonts.load(L.font).then(() => { g = null; }).catch(() => {});
  // where everything stands, and the parts that never move in one picture; again for another size, and while its paintings come in
  function lay(W, H, D) {
    const [all, n] = pics(); if (g && g.W === W && g.H === H && g.D === D && had === n) return; had = n;
    g = { W, H, D, pics: all, kept: new Map(), targets: L.places(W, H) }; const cv = canvasOf(W * D, H * D), c = cv.getContext('2d'); c.scale(D, D); c.imageSmoothingQuality = 'high'; L.base(c, g); g.base = cv;
  }
  function fire(i, big, at = t) {
    const T = g.targets[i], seed = ++count * 7 + 3, r = rng(seed); bolts.push({ i, a: L.from(T, r, g), b: { x: T.x, y: T.y }, t0: at, lasts: (big ? 0.50 : 0.30) + (L.longer || 0), big, seed }); hits.set(i, { t0: at + 0.05, big, seed });
    for (let k = 0, n = L.chips + (big ? L.more || L.chips : 0); k < n; k++) { const a = -Math.PI / 2 + (r() - 0.5) * 2.3, v = 45 + 85 * r(), m = 3 + Math.floor(r() * 3), q = 1.5 + 2.1 * r(); chips.push({ x: T.x, y: T.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, t0: at + 0.05, life: 0.55 + 0.45 * r(), rot: r() * TAU, spin: (r() - 0.5) * 12, shade: r(), v: Array.from({ length: m }, (_, j) => [Math.cos((j / m) * TAU + r()) * q, Math.sin((j / m) * TAU + r()) * q]) }); }
  }
  function choose() { const free = g.targets.map((_, i) => i).filter((i) => !hits.has(i) || t - hits.get(i).t0 > LASTS * 0.8); return free.length ? free[Math.floor(chance() * free.length)] : -1; }
  function draw(c, live) {
    c.drawImage(g.base, 0, 0, g.W, g.H); if (L.over) L.over(c, g, t, live);
    // what stands there; what was struck last lies over the rest
    const order = g.targets.map((T, i) => [T, hits.get(i)]).sort((a, b) => (a[1] ? a[1].t0 : -1) - (b[1] ? b[1].t0 : -1)); for (const [T, h] of order) { const q = h ? (t - h.t0) / LASTS : 1; c.save(); L.target(c, T, g, q < 0 ? 1 : q, !!(h && h.big), h ? h.seed : 0, live); c.restore(); }
    for (const b of bolts) { const q = (t - b.t0) / b.lasts; if (q < 0 || q > 1) continue; b.beat = live ? Math.floor((t - b.t0) / 0.07) : 0; L.bolt(c, b, q < 0.62 ? 1 : 1 - (q - 0.62) / 0.38, g); }
    for (const p of chips) { const a = t - p.t0, q = a / p.life; if (q <= 0 || q >= 1) continue; c.save(); c.globalAlpha = Math.min(1, (1 - q) * 2.2); c.translate(p.x + p.vx * a, p.y + p.vy * a + 150 * a * a); p.turn = p.rot + p.spin * a; c.rotate(p.turn); L.chip(c, p); c.restore(); }
  }
  return {
    // one frame, dt seconds on, with the pool at ths terahash
    step(c, W, H, D, dt, ths) {
      lay(W, H, D); t += dt; const rate = 0.95 + 2.1 * (1 - Math.exp(-Math.max(0, ths || 0) / 110));
      while (t >= next) { const i = choose(); if (i >= 0) fire(i, chance() < 0.05 + (ths >= 30 ? 0.015 : 0)); next = t + clamp(-Math.log(1 - chance()) / rate, 0.16, 2.6); }
      while (bolts.length && t - bolts[0].t0 > 1) bolts.shift(); chips = chips.filter((p) => t - p.t0 < p.life); draw(c, true);
    },
    // Performance Mode's one picture: three strikes, one of them golden, just as they land
    pose(c, W, H, D) { lay(W, H, D); t = 100; bolts.length = 0; chips = []; hits.clear(); count = 0; const n = g.targets.length, mid = Math.floor(n / 2); for (const [i, big, ago] of [[0, false, 0.16], [mid, true, 0.12], [n - 1, false, 0.14], [Math.max(1, mid - 3), false, 0.5]]) if (i < n) fire(i, big, t - ago); draw(c, false); },
    look: () => ({ targets: g ? g.targets.length : 0, bolts: bolts.length, chips: chips.length, hits: hits.size, fired: count, t }),
  };
}
