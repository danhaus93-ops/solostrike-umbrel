// The Hunt's "The Strike" in LoneStrike Cash's own looks and in Steampunk (3.9.40). Gavin: "What
// about in hunt he lightening strike? Should it also match the overall theme of each?" The other
// themes have lightning alone (lightning-webgl.js); here it is made of what the theme is made of,
// and strikes something that belongs there:
//
//   Greenback     a storm an engraver cut, over a mining town, all in ink on paper
//   The Vault     a bank's tower and its city at night; what is struck lights up, from the roof down
//   High Roller   golden lightning on a palace of light bulbs and the street beside it
//   Jade Temple   a storm over the temple; carved seals light up, and the door between them
//   Steampunk     a town of gaslight and iron with a clock tower, whose hands race when it is struck
//
// 3.9.54: it strikes when a share lands, at that moment and only then (share-beat.js); one that is good enough is a
// golden one. (Until then it went by the hashrate: about once a second with a few miners, one in twenty golden.)
//
// A block of your own (3.9.41, found()): one great golden bolt into what stands in the middle, and
// from there the light runs outward until everything there is lit. It stays so for as long as the
// Hunt says, a day (huntFound.js), under a storm with more gold in it.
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

// ── a storm over a place: Greenback, The Vault, High Roller, Steampunk ───────────────
// Gavin, of the first ones, an anvil, sparks over deposit boxes and gold on a roulette table: "Im still not quite
// happy with the lightening strike [...] I do like the Jade lightening strike though." So these are what Jade Temple's
// is, a storm over a place: something tall in the middle, a street of lower things to both sides, as far as the card
// goes. A bolt goes into a mast, and the lights of that building come on from the roof down; they stay on for a while,
// so the more hashrate, the more of the city is lit. His paintings, with their lights and without: tools/city_art.py;
// Greenback's town is engraved, and what is struck there is its own negative for a while: tools/ink_city_art.py.
const brass = (c, y0, y1) => { const g = c.createLinearGradient(0, y0, 0, y1); for (const [q, v] of [[0, '#7a531c'], [0.22, '#ffe9b4'], [0.45, '#c8964a'], [0.8, '#6d4617'], [1, '#2a1906']]) g.addColorStop(q, v); return g; };
const ball = (c, x, y, r, tones = ['#fff6d8', '#e3b75f', '#8a5f20', '#2a1906']) => { const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.08, x, y, r); tones.forEach((v, i) => g.addColorStop(i / (tones.length - 1), v)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const city = (o) => ({
  files: o.ink ? o.files : { sky: '/steam/storm-valley.webp?v=f45431cc', ...o.files }, lasts: o.lasts, again: 0.9, inOrder: true, lit: !o.ink,
  places(W, H) {
    const G = H - (o.rail ? o.rail + 1 : 2), h = Math.min(H * (o.tall || 0.88), (W * o.wide) / o.tower[0]), w = h * o.tower[0], hs = Math.min(H * o.low, h * o.low * 1.12), ws = hs * o.street, half = w * o.hide, out = [], edges = [];
    for (let i = 0; i * ws < W / 2 + 8; i++) for (const x of [W / 2 + half + i * ws, W / 2 - half - (i + 1) * ws]) for (const [a, b, tx, ty, row = 1] of o.houses) { const at = x + tx * ws; if (x + b * ws > 0 && x + a * ws < W) (at > 13 && at < W - 13 ? out : edges).push({ x: at, y: G - hs + ty * hs, G, tile: x, a, b, row, w: ws, h: hs }); }
    out.sort((p, q) => p.x - q.x); out.push({ x: W / 2 + (o.tower[1] - 0.5) * w, y: G - h + o.tower[2] * h, G, tower: true, w, h, half }); out.edges = edges; return out;
  },
  base(c, g) {
    const { W, H } = g, T = g.targets[g.targets.length - 1]; if (o.heaven) o.heaven(c, g, T); else {
      const cl = cloudy(g, H * 0.72, o.sky, 0.95); if (cl) c.drawImage(cl, 0, 0, W, H * 0.72);
      const haze = c.createRadialGradient(W / 2, H, 0, W / 2, H, Math.max(W * 0.62, H)); haze.addColorStop(0, `rgba(${o.haze},.34)`); haze.addColorStop(1, `rgba(${o.haze},0)`); c.fillStyle = haze; c.fillRect(0, 0, W, H);
    }
    const im = g.pics.street, hs = Math.min(H * o.low, T.h * o.low * 1.12), ws = hs * o.street, G = T.G; if (im) { const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, S = fitted(g, im, ws, hs, [0, 0, iw, ih / (o.rows || 2)]); for (let i = 0; i * ws < W / 2 + 8; i++) for (const x of [W / 2 + T.half + i * ws, W / 2 - T.half - (i + 1) * ws]) c.drawImage(S, x, G - hs, ws + 0.5, hs); }
    if (o.ink) return; const it = g.pics.tower; if (it) { c.save(); c.shadowColor = 'rgba(0,3,2,.85)'; c.shadowBlur = 14 * g.D; c.drawImage(fitted(g, it, T.w, T.h, [0, 0, (it.naturalWidth || it.width) / 2, it.naturalHeight || it.height]), W / 2 - T.w / 2, T.G - T.h, T.w, T.h); c.restore(); }
    const low = c.createLinearGradient(0, H * 0.72, 0, H); low.addColorStop(0, 'rgba(0,4,3,0)'); low.addColorStop(1, 'rgba(0,4,3,.42)'); c.fillStyle = low; c.fillRect(0, H * 0.72, W, H * 0.28);
    if (o.rail) { c.fillStyle = brass(c, G, G + o.rail); c.globalAlpha = 0.9; c.fillRect(0, G, W, o.rail); c.globalAlpha = 1; for (let x = 9; x < W; x += 24) ball(c, x, G + o.rail / 2, 1.9); }
  },
  // out of the clouds over it; into the tall one, which reaches up to them, from the side
  from: (T, r, g) => { const s = r() < 0.5 ? -1 : 1, far = Math.min(g.W, 620); return { x: clamp(T.x + (T.tower ? s * far * (0.20 + 0.16 * r()) : (r() - 0.5) * Math.min(g.W * 0.34, 190)), 16, g.W - 16), y: g.H * (0.01 + 0.06 * r()) }; },
  target(c, T, g, q, big, seed, live, t, lit = -1, power = 1) {
    const im = g.pics[T.tower ? 'tower' : 'street'], iw = im ? im.naturalWidth || im.width : 0, ih = im ? im.naturalHeight || im.height : 0, part = ih / (o.rows || 2), x0 = T.tower ? g.W / 2 - T.w / 2 : T.tile, y0 = T.G - T.h;
    if (T.tower && im) c.drawImage(fitted(g, im, T.w, T.h, [0, 0, iw / 2, ih]), x0, y0, T.w, T.h);      // in front of the street, whatever is lit there
    const s = q * o.lasts, stays = lit >= 0, on = stays ? 1 : q >= 1 ? 0 : o.ink ? 1 : 1 - ease((q - 0.55) / 0.45), back = o.ink && !stays ? (T.G - T.y + 8) * ease((q - 0.66) / 0.34) : 0;      // engraved, it can't fade: it goes the way it came
    if (im && on > 0) {      // its lights, from the roof down
      const down = T.y - 6 + (T.G - T.y + 8) * Math.max(stays ? ease(lit / 0.55) : 0, q < 1 ? ease(s / 0.55) : 0), l = T.tower ? x0 : x0 + T.a * T.w, w = T.tower ? T.w : (T.b - T.a) * T.w, S = T.tower ? fitted(g, im, T.w, T.h, [iw / 2, 0, iw / 2, ih]) : fitted(g, im, T.w, T.h, [0, part * T.row, iw, part]);
      const top = back ? T.y - 6 + back : y0 - 2; c.save(); c.beginPath(); c.rect(l, top, w, Math.max(0, down - top)); c.clip(); c.globalAlpha = on * (live && q < 1 && s < 0.5 && !o.ink ? 0.72 + 0.28 * Math.sin(s * 90) : 1); c.drawImage(S, x0, y0, T.w, T.h); c.restore();
      if (o.flare) o.flare(c, T, g, s, big); else { c.save(); c.globalCompositeOperation = 'lighter'; const k = Math.exp(-s * 2.6), col = big ? GOLD : o.light; glow(c, T.x, T.y, g.H * (big ? 0.34 : 0.22), col.far, 0.8 * k); glow(c, T.x, T.y, g.H * 0.055, col.core, 0.9 * k); glow(c, l + w / 2, T.G - (T.G - T.y) * 0.36, (T.tower ? T.w * 0.75 : w) * 0.95, o.windows, 0.20 * on); c.restore(); }
    }
    if (T.tower && o.over) o.over(c, T, g, x0, y0, q < 1 ? s : 99, stays ? ease((lit - 0.12) / 0.3) : s > 0.12 ? on : 0, live, t, seed, power);
  },
  bolt(c, b, k, g) { if (o.bolt) { o.bolt(c, b, k, g); return; } const col = b.big ? GOLD : o.light; c.save(); c.globalCompositeOperation = 'source-atop'; glow(c, b.a.x, b.a.y, g.H * (b.big ? 0.62 : 0.46), col.mid, 0.34 * k); c.restore(); light(c, b.a, b.b, b.seed + b.beat * 31, k, (b.great ? 1.7 : b.big ? 1.2 : 0.80) * clamp(g.H / 230, 0.7, 1.4), col, b.great ? 6 : b.big ? 4 : 2, b.great ? 0.20 : 0.30); },
  longer: o.ink ? 0.12 : 0, chips: o.ink ? 7 : 5, more: 9, chip: o.chip, over: o.air, heart: (g) => g.targets.length - 1, prize: !!o.prize,
});
export const bill = (c, p) => { const w = 6.4, h = w * (0.16 + 0.36 * Math.abs(Math.cos(p.turn * 3))); c.fillStyle = '#e7f1dd'; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = '#3d9a68'; c.fillRect(-w / 2 + 0.4, -h / 2 + 0.35, w - 0.8, Math.max(0.2, h - 0.7)); c.fillStyle = '#d9f3e0'; c.beginPath(); c.ellipse(0, 0, 1, Math.min(1, h * 0.32), 0, 0, TAU); c.fill(); };
const counter = (c, p) => { const f = 0.22 + 0.78 * Math.abs(Math.cos(p.turn * 3)); c.scale(1, f); c.fillStyle = p.shade < 0.33 ? '#b3202a' : p.shade < 0.66 ? '#0f7a4c' : '#1a1c1a'; c.beginPath(); c.arc(0, 0, 3.3, 0, TAU); c.fill(); c.strokeStyle = '#fbf4e0'; c.lineWidth = 1.1; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(0, 0, 2.8, i * 1.571, i * 1.571 + 0.6); c.stroke(); } };

// ── Greenback: an engraver's storm over a mining town ────────────────────────────────
// a dark sky, as they are cut: fine lines side by side, heavy at the top and thinner towards the ground. The
// lightning is where there is no ink
const INK = '18,58,43', RED = '165,52,31', PAPER = '#eff4e6';
const note = city({
  ink: true, wide: 0.47, lasts: 1.9, files: { tower: '/note/headframe.webp?v=b3865e80', street: '/note/town.webp?v=2285430e', clouds: '/note/clouds.webp?v=a991d898' }, tower: [0.6194, 0.5481, 0.0124], street: 3.2006, rows: 3, low: 0.36, hide: 0.44,
  houses: [[0, 0.0417, 0.0182, 0.2688, 1], [0.0147, 0.3561, 0.2385, 0.0940, 2], [0.3196, 0.5793, 0.3960, 0.0301, 1], [0.4947, 0.7591, 0.6251, 0.2613, 2], [0.6886, 1, 0.8978, 0.2726, 1]],
  heaven(c, g) {
    const { W, H } = g, u = clamp(H / 300, 0.8, 1.4), low = H * 0.90; c.fillStyle = `rgb(${INK})`; for (let y = 1; y < low; y += 2.5 * u) { const q = y / low; c.fillRect(0, y, W, u * (0.26 + 1.25 * (1 - q) ** 1.9)); }
    const im = g.pics.clouds; if (im) { const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, h = Math.max(clamp(H * 0.42, 60, 230), W < 520 ? (W * 1.12 * ih) / iw : 0), w = (h * iw) / ih, S = fitted(g, im, w, h); for (let i = 0, x = (W - w) / 2 - Math.ceil(Math.max(0, (W - w) / 2) / (w * 0.84)) * w * 0.84; x < W; i++, x += w * 0.84) { c.save(); if (Math.round((x - (W - w) / 2) / (w * 0.84)) % 2) { c.translate(x + w, 0); c.scale(-1, 1); } else c.translate(x, 0); c.drawImage(S, 0, -h * 0.07, w, h); c.restore(); } }
    c.fillStyle = `rgb(${INK})`; c.fillRect(0, H - 2.4, W, 1.6);
  },
  flare(c, T, g, s, big) { const k = clamp(1 - s / 0.9); if (k <= 0) return; const r = g.H * (big ? 0.075 : 0.05); rays(c, T.x, T.y, r * 0.9, r * (2.0 + 1.6 * (1 - k)), big ? 24 : 16, RED, k, Math.max(1.1, r * 0.09)); },
  bolt(c, b, k, g) {
    const z = clamp(g.H / 230, 0.7, 1.4) * (b.great ? 2.0 : b.big ? 1.35 : 1), pts = jag(b.a, b.b, b.seed + b.beat * 31, 0.30, 0), r = rng(b.seed + 5), far = Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y), all = [[pts, 1]];
    for (let i = 0; i < (b.big ? 5 : 3); i++) { const p = pts[Math.floor(pts.length * (0.15 + 0.6 * r()))], d = Math.atan2(b.b.y - b.a.y, b.b.x - b.a.x) + (r() < 0.5 ? -1 : 1) * (0.4 + 0.7 * r()), l = far * (0.16 + 0.26 * r()); all.push([jag(p, { x: p.x + Math.cos(d) * l, y: p.y + Math.sin(d) * l }, b.seed + 11 + i, 0.40, 0), 0.5]); }
    // the ink gives way round it, then the bolt, bare paper with an edge of ink
    c.save(); c.lineJoin = c.lineCap = 'round'; for (const [w, a] of [[26, 0.16], [15, 0.24], [8.5, 0.40]]) for (const [P, f] of all) { c.strokeStyle = `rgba(239,244,230,${a * k})`; c.lineWidth = w * z * (0.4 + 0.6 * f); line(c, P); c.stroke(); }
    c.globalAlpha = k; for (const [col, w] of [[`rgb(${INK})`, 4.4], [b.big ? '#e2664a' : '#fdfff8', 2.7]]) for (const [P, f] of all) { c.strokeStyle = col; c.lineWidth = w * z * f + (col[0] === '#' ? 0 : 0.5); line(c, P); c.stroke(); } c.restore();
  },
  chip(c, p) { c.beginPath(); p.v.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = p.shade < 0.55 ? PAPER : `rgb(${INK})`; c.fill(); c.strokeStyle = `rgb(${INK})`; c.lineWidth = 0.7; c.stroke(); },
});

// ── The Vault: a bank's tower, in a city of the twenties ─────────────────────────────
const vault = city({
  files: { tower: '/vault/tower.webp?v=972cbe5a', street: '/vault/street.webp?v=5d4be226' }, tower: [0.4772, 0.5, 0.0029], street: 1.8104, low: 0.50, hide: 0.40,
  houses: [[0, 0.1664, 0.0832, 0.0052], [0.1664, 0.3343, 0.2511, 0.2494], [0.3343, 0.5022, 0.4189, 0.0364], [0.5022, 0.6686, 0.5854, 0.2909], [0.6686, 0.8321, 0.7504, 0.0286], [0.8321, 1, 0.9154, 0.2831]],
  wide: 0.60, lasts: 3.4, sky: '#3f6f60', haze: '70,150,122', light: SPARK, windows: '255,206,122', chip: bill,
});

// ── High Roller: a palace of light bulbs ─────────────────────────────────────────────
const roll = city({
  files: { tower: '/roll/tower.webp?v=8823c1d7', street: '/roll/street.webp?v=10f3c571' }, tower: [0.7975, 0.5009, 0.0028], street: 2.0654, low: 0.44, hide: 0.47,
  houses: [[0, 0.2247, 0.1131, 0.0062], [0.2247, 0.4163, 0.3198, 0.3302], [0.4163, 0.6214, 0.5173, 0.2461], [0.6214, 0.7994, 0.7089, 0.1153], [0.7994, 1, 0.8974, 0.3551]],
  wide: 0.50, lasts: 2.8, sky: '#4a7258', haze: '210,170,92', light: GOLD, windows: '255,200,104', chip: counter,
  // the wheel on the roof goes round, and faster when the palace is struck
  over(c, T, g, x0, y0, s, on, live, t) {
    const im = g.pics.tower; if (!im) return; const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, x = x0 + 0.5009 * T.w, y = y0 + 0.3258 * T.h, r = 0.1238 * T.h; if (live) { const dt = clamp(t - (g.wheelAt === undefined ? t : g.wheelAt), 0, 0.2); g.wheelAt = t; g.wheel = (g.wheel || 0) + dt * (0.35 + 7 * Math.exp(-s * 1.1)); }
    for (const [half, a] of [[0, 1], [iw / 2, on]]) if (a > 0.01) { c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip(); c.globalAlpha = a; c.translate(x, y); c.rotate(g.wheel || 0); c.drawImage(fitted(g, im, T.w, T.h, [half, 0, iw / 2, ih]), x0 - x, y0 - y, T.w, T.h); c.restore(); }
  },
});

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
  heart: () => 0,
  target(c, T, g, q, big, seed, live, t, lit = -1) {
    const a = Math.max(q < 1 ? 1 - ease(q) : 0, lit < 0 ? 0 : ease(lit / 0.7) * (live ? 0.80 + 0.14 * Math.sin(t * 1.1 + T.x * 0.05) : 0.86));
    if (T.temple) {
      if (a <= 0) return; const door = [T.x + T.w * 0.0, T.G - T.h * 0.268, T.h * 0.125]; c.save(); c.globalCompositeOperation = 'lighter'; glow(c, door[0], door[1], door[2] * 2.6, JADE.far, 0.85 * a); glow(c, door[0], door[1], door[2] * 1.1, JADE.core, 0.6 * a); glow(c, T.x, T.y + 4, T.h * 0.30, JADE.far, 0.8 * a);
      // it runs down the stairs to the door
      const y = T.y + (T.h * 0.60) * Math.max(q < 1 ? clamp(q / 0.3) : 0, lit < 0 ? 0 : clamp(lit / 1.0)), l = c.createLinearGradient(0, T.y, 0, y); l.addColorStop(0, `rgba(${JADE.far},0)`); l.addColorStop(0.8, `rgba(${JADE.mid},${0.24 * a})`); l.addColorStop(1, `rgba(${JADE.mid},0)`); c.fillStyle = l; for (const k of [0.012, 0.026, 0.040, 0.054]) c.fillRect(T.x - T.w * k, T.y, T.w * k * 2, y - T.y); c.restore(); return;
    }
    const im = g.pics[T.k]; if (!im) return; const S = fitted(g, im, T.s, T.s), y = T.G - T.s; c.save(); c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 7 * g.D; c.shadowOffsetY = 2 * g.D; c.drawImage(S, T.x - T.s / 2, y, T.s, T.s); c.shadowColor = 'transparent';
    if (a > 0) { c.globalCompositeOperation = 'lighter'; glow(c, T.x, y + T.s / 2, T.s * (0.95 + (big ? 0.4 : 0)), JADE.far, 0.62 * a); c.globalAlpha = a; c.drawImage(S, T.x - T.s / 2, y, T.s, T.s); c.globalAlpha = a * 0.28; c.drawImage(S, T.x - T.s / 2, y, T.s, T.s); } c.restore();
  },
  bolt(c, b, k, g) { light(c, b.a, b.b, b.seed + b.beat * 31, k, (b.great ? 1.7 : b.big ? 1.15 : 0.78) * clamp(g.H / 230, 0.7, 1.4), b.great ? GOLD : JADE, b.great ? 7 : b.big ? 4 : 2, 0.30); },
  chips: 6, more: 7, chip(c, p) { c.beginPath(); p.v.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = p.shade < 0.5 ? '#6fe3a8' : p.shade < 0.8 ? '#1f8f60' : '#f3d690'; c.fill(); },
};

// ── Steampunk: a town of gaslight and iron ───────────────────────────────────────────
// It was a row of Tesla coils. Gavin: "It looks cool however seems redundant with the pulse mesh?" There a coil
// stands for a pool; here his town stands in the storm (his painting: tools/city_art.py). Its clock tells the time
// where you are. A golden bolt always goes into the tower, and whenever it is struck, the hands race, the wheels
// under them turn faster, and both settle again on the right time.
const FACE = [0.4961, 0.3771], WHEELS = [[0.4961, 0.5450, 0.0300, 1], [0.4297, 0.5964, 0.0240, -1.25], [0.5854, 0.6271, 0.0166, 1.8]], STACKS = [[0.0484, 0.4051], [0.1414, 0.4051]], SMOKE = IS_CASH ? '150,186,170' : '186,172,156';
const steam = city({
  files: { tower: '/steam/clock.webp?v=d17dad7b', street: '/steam/town.webp?v=a1513e04' }, tower: [0.2743, 0.4948, 0.0029], street: 2.4398, tall: 0.83, low: 0.55, hide: 0.40, rail: 9, prize: true,
  houses: [[0, 0.1746, 0.0930, 0.2917], [0.1746, 0.3140, 0.2770, 0.3796], [0.3140, 0.4886, 0.3994, 0.1690], [0.4886, 0.6774, 0.5787, 0.2917], [0.6774, 0.8321, 0.7514, 0.3310], [0.8321, 1, 0.9061, 0.0023]],
  wide: 0.60, lasts: 3.2, sky: IS_CASH ? '#4a8a74' : '#86705a', haze: IS_CASH ? '84,168,130' : '196,136,78', light: SPARK, windows: '255,186,92',
  chip(c, p) { c.fillStyle = `rgba(${p.shade < 0.5 ? SPARK.mid : SPARK.core},1)`; c.beginPath(); c.arc(0, 0, 0.8 + p.shade * 0.8, 0, TAU); c.fill(); },
  // smoke out of the foundry's stacks, with the wind
  air(c, g, t, live) {
    const seen = new Set(), S = g.puff || (g.puff = (() => { const cv = canvasOf(48, 48), q = cv.getContext('2d'), v = q.createRadialGradient(24, 24, 0, 24, 24, 24); v.addColorStop(0, `rgba(${SMOKE},.50)`); v.addColorStop(0.45, `rgba(${SMOKE},.27)`); v.addColorStop(1, `rgba(${SMOKE},0)`); q.fillStyle = v; q.fillRect(0, 0, 48, 48); return cv; })());
    c.save(); for (const T of g.targets) { if (T.tower || seen.has(T.tile)) continue; seen.add(T.tile); for (const [sx, sy] of STACKS) { const x = T.tile + sx * T.w, y = T.G - T.h + sy * T.h; if (x < -30 || x > g.W + 10) continue; for (let i = 0; i < 9; i++) { const q = ((live ? t * 0.13 : 0.4) + i / 9 + sx * 3) % 1, r = T.h * (0.036 + 0.15 * q); c.globalAlpha = 0.74 * Math.min(1, q * 9) * (1 - q) ** 1.25; c.drawImage(S, x + T.h * 0.36 * q ** 1.5 + Math.sin(q * 9 + i) * T.h * 0.012 - r, y - T.h * 0.40 * q - r, r * 2, r * 2); } } } c.restore();
  },
  over(c, T, g, x0, y0, s, on, live, t, seed, power = 1) {
    const im = g.pics.tower; if (!im) return; const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, dt = live ? clamp(t - (g.clockAt === undefined ? t : g.clockAt), 0, 0.2) : 0; g.clockAt = t;
    if (live && seed && s < 1 && g.struckBy !== seed) { g.struckBy = seed; g.race = (g.race || 0) + power; } g.race = (g.race || 0) * Math.exp(-dt * 1.7); g.wheels = (g.wheels || 0) + dt * (0.22 + 4.5 * g.race);
    for (const [wx, wy, wr, way] of WHEELS) { const x = x0 + wx * T.w, y = y0 + wy * T.h, r = wr * T.h; for (const [half, a] of [[0, 1], [iw / 2, on]]) if (a > 0.01) { c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip(); c.globalAlpha = a; c.translate(x, y); c.rotate(g.wheels * way); c.drawImage(fitted(g, im, T.w, T.h, [half, 0, iw / 2, ih]), x0 - x, y0 - y, T.w, T.h); c.restore(); } }
    const x = x0 + FACE[0] * T.w, y = y0 + FACE[1] * T.h, d = new Date(), m = d.getMinutes() + (live ? d.getSeconds() / 60 : 0), u = T.h / 200;
    c.save(); if (on > 0) { c.globalCompositeOperation = 'lighter'; glow(c, x, y, T.h * 0.20, '255,206,128', 0.55 * on); glow(c, x, y, T.h * 0.055, '255,240,206', 0.45 * on); c.globalCompositeOperation = 'source-over'; }
    c.strokeStyle = '#1d0e05'; c.lineCap = 'round'; for (const [turn, l, w] of [[(d.getHours() % 12 + m / 60) / 12 - g.race, 0.0235, 1.9], [m / 60 - 4 * g.race, 0.0365, 1.25]]) { const a = turn * TAU - Math.PI / 2; c.lineWidth = w * u; c.beginPath(); c.moveTo(x - Math.cos(a) * T.h * 0.006, y - Math.sin(a) * T.h * 0.006); c.lineTo(x + Math.cos(a) * T.h * l, y + Math.sin(a) * T.h * l); c.stroke(); }
    c.fillStyle = '#1d0e05'; c.beginPath(); c.arc(x, y, 1.5 * u, 0, TAU); c.fill(); c.restore();
  },
});

// ── the storm itself ─────────────────────────────────────────────────────────────────
const LOOKS = { 'cash-note': note, 'cash-vault': vault, 'cash-roll': roll, 'cash-jade': jade, 'cash-steam': steam, steampunk: steam };
const themeId = () => (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme')) || '';
export const ownStrikes = () => !!LOOKS[themeId()];
export function createStrikes(id = themeId()) {
  const L = LOOKS[id]; if (!L) return null; let g = null, had = -1, t = 0, count = 0, chips = [], since = null, great = false; const bolts = [], hits = new Map(), chance = rng((Date.now() % 9973) + 1);
  const pics = () => { let n = 0; const all = {}; for (const [k, f] of Object.entries(L.files)) { all[k] = pic(f); if (all[k]) n++; } return [all, n]; };
  if (L.font && typeof document !== 'undefined' && document.fonts) document.fonts.load(L.font).then(() => { g = null; }).catch(() => {});
  // where everything stands, and the parts that never move in one picture; again for another size, and while its paintings come in
  function lay(W, H, D) {
    const [all, n] = pics(); if (g && g.W === W && g.H === H && g.D === D && had === n) return; had = n;
    g = { W, H, D, pics: all, kept: new Map(), targets: L.places(W, H) }; const cv = canvasOf(W * D, H * D), c = cv.getContext('2d'); c.scale(D, D); c.imageSmoothingQuality = 'high'; L.base(c, g); g.base = cv;
  }
  // found a block: how long ago the light reached this one, or -1
  const litFor = (T) => { if (since === null) return -1; const H = g.targets[L.heart(g)], far = T === H ? 0.05 : 0.30 + (1.1 * Math.abs(T.x - H.x)) / g.W; const ago = t - since - far; return ago < 0 ? -1 : ago; };
  function fire(i, big, at = t, one = false, f = 0) {
    const T = g.targets[i], seed = ++count * 7 + 3, r = rng(seed), arms = one && T.y < g.H * 0.25 ? [-1, 1].map((d) => ({ x: clamp(T.x + d * Math.min(g.W * 0.40, 300), 12, g.W - 12), y: g.H * 0.03 })) : [L.from(T, r, g)];
    for (const [k, a] of arms.entries()) bolts.push({ i, a, b: { x: T.x, y: T.y }, t0: at, lasts: (one ? 1.1 : big ? 0.50 : 0.32 + 0.22 * f) + (L.longer || 0), big, great: one, seed: seed + k * 97 }); hits.set(i, { t0: at + 0.05, big, seed, power: one ? 3 : 1 + f });
    for (let k = 0, n = Math.round((L.chips + (big ? L.more || L.chips : 0)) * (one ? 2 : 1 + 0.9 * f)); k < n; k++) { const a = -Math.PI / 2 + (r() - 0.5) * 2.3, v = 45 + 85 * r(), m = 3 + Math.floor(r() * 3), q = 1.5 + 2.1 * r(); chips.push({ x: T.x, y: T.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, t0: at + 0.05, life: 0.55 + 0.45 * r(), rot: r() * TAU, spin: (r() - 0.5) * 12, shade: r(), v: Array.from({ length: m }, (_, j) => [Math.cos((j / m) * TAU + r()) * q, Math.sin((j / m) * TAU + r()) * q]) }); }
  }
  const stay = L.lasts || LASTS, again = L.again || LASTS * 0.8;
  // one that wasn't struck just now; if they all were, the one that has waited longest: no share goes without
  function choose() { const all = g.targets.map((_, i) => i), free = all.filter((i) => !hits.has(i) || t - hits.get(i).t0 > again); return free.length ? free[Math.floor(chance() * free.length)] : all.reduce((a, b) => (hits.get(b).t0 < hits.get(a).t0 ? b : a)); }
  function draw(c, live) {
    c.drawImage(g.base, 0, 0, g.W, g.H); if (L.over) L.over(c, g, t, live);
    // what stands there; what was struck last lies over the rest
    const order = g.targets.map((T, i) => [T, hits.get(i)]); if (!L.inOrder) order.sort((a, b) => (a[1] ? a[1].t0 : -1) - (b[1] ? b[1].t0 : -1)); for (const [T, h] of order) { const q = h ? (t - h.t0) / stay : 1; c.save(); L.target(c, T, g, q < 0 ? 1 : q, !!(h && h.big), h ? h.seed : 0, live, t, litFor(T), h ? h.power : 1); c.restore(); }
    if (since !== null) for (const T of g.targets.edges || []) { c.save(); L.target(c, T, g, 1, false, 0, live, t, litFor(T)); c.restore(); }
    for (const b of bolts) { const q = (t - b.t0) / b.lasts; if (q < 0 || q > 1) continue; b.beat = live ? Math.floor((t - b.t0) / 0.07) : 0; L.bolt(c, b, q < 0.62 ? 1 : 1 - (q - 0.62) / 0.38, g); }
    for (const p of chips) { const a = t - p.t0, q = a / p.life; if (q <= 0 || q >= 1) continue; c.save(); c.globalAlpha = Math.min(1, (1 - q) * 2.2); c.translate(p.x + p.vx * a, p.y + p.vy * a + 150 * a * a); p.turn = p.rot + p.spin * a; c.rotate(p.turn); L.chip(c, p); c.restore(); }
  }
  return {
    // one frame, dt seconds on. shares: those that land now, each with its strength f. → where each struck
    step(c, W, H, D, dt, shares = []) {
      lay(W, H, D); t += Math.max(0, dt); if (great) { great = false; since = t; fire(L.heart(g), true, t, true); }
      const at = shares.map(({ f = 0, gold = false }) => { const i = gold && L.prize ? L.heart(g) : choose(); fire(i, gold || (since !== null && f > 0.2), t, false, f); return { x: g.targets[i].x, y: g.targets[i].y }; });
      while (bolts.length && t - bolts[0].t0 > 1) bolts.shift(); chips = chips.filter((p) => t - p.t0 < p.life); draw(c, true); return at;
    },
    // Performance Mode's one picture: three strikes, one of them golden, just as they land; in a city, with their lights on already
    pose(c, W, H, D) { lay(W, H, D); t = 100; if (since !== null || great) { since = 0; great = false; } bolts.length = 0; chips = []; hits.clear(); count = 0; const n = g.targets.length, mid = Math.floor(n / 2); for (const [i, big, ago] of L.prize ? [[n - 1, true, 0.12], [0, false, 0.16], [mid, false, 0.14], [Math.max(1, mid - 3), false, 0.5]] : [[0, false, 0.16], [mid, true, 0.12], [n - 1, false, 0.14], [Math.max(1, mid - 3), false, 0.5]]) if (i < n) fire(i, big, t - ago); if (L.lit) for (const h of hits.values()) h.t0 = t - 0.8; draw(c, false); },
    // a block of your own: on, everything lights up and stays lit; off, the storm is as it was
    found(on) { if (!on) { since = null; great = false; } else if (since === null) great = true; },
    look: () => ({ lit: g ? g.targets.filter((T) => litFor(T) >= 0).length : 0, golden: bolts.filter((b) => b.big).map((b) => b.i), targets: g ? g.targets.length : 0, bolts: bolts.length, chips: chips.length, hits: hits.size, fired: count, t }),
  };
}
