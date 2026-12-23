// The Steampunk theme's globe for Pulse's Solo Strike Map (3.9.37): an old printed map
// on a sphere, in Gavin's painted brass stand. The sphere is the same WebGL one
// (globe-webgl.js), with this map on it; the stand, the pools' lamps, the lightning
// between them and the one airship are drawn over it (App.jsx, drawGlobe).
import { IS_CASH } from '../../coin.js';
import { calm } from './calm.js';
import { SPARK, rng, strike, glow } from './spark.js';

const ART = IS_CASH ? { stand: '/steam/stand-cash.webp?v=c0968807', airship: '/steam/airship-cash.webp?v=e3d7ea2d', rose: '/steam/rose-cash.webp?v=b735124a' }
  : { stand: '/steam/stand.webp?v=f3e285fa', airship: '/steam/airship.webp?v=ef46613d', rose: '/steam/rose.webp?v=5398dcff' };
// the stand's picture, and the opening of its ring in it
const STAND = { w: 724, h: 872, x: 361.6, y: 362.5, r: 307, out: 360 };
const INK = IS_CASH ? {
  sea: [176, 196, 170], stain: '74,108,78', deep: '30,74,60', land: [84, 142, 108], land2: '52,104,92', land3: '142,152,86', edge: '#123c2c', line: '24,62,48', ice: [214, 224, 204],
  bead: ['#eafff4', '#3fd09a', '#0c5a40'], mine: ['#fffbe0', '#ffd24a', '#a86a00'], ring: '255,214,90', body: ['#d9fbea', '#3c9c78', '#0c3326'],
} : {
  sea: [214, 190, 146], stain: '128,84,40', deep: '96,60,30', land: [176, 114, 62], land2: '150,64,40', land3: '142,122,60', edge: '#3b1f0d', line: '78,46,22', ice: [232, 216, 184],
  bead: ['#ffe9dc', '#d8301c', '#5a0c04'], mine: ['#fffbe6', '#ffc43c', '#a45a00'], ring: '255,140,30', body: ['#ffe9c4', '#b07a3a', '#3a220e'],
};
const loaded = {};
const picture = (k, then) => {
  if (!loaded[k]) { const im = new Image(); im.decoding = 'async'; loaded[k] = im; im.src = ART[k]; }
  const im = loaded[k];
  if (im.complete && im.naturalWidth > 0) return im;
  if (then) im.addEventListener('load', then, { once: true });
  return null;
};
export const wakeGlobe = () => Object.keys(ART).forEach((k) => picture(k));

// Where the globe is on a W x H card: in the ring of the stand, as big as both fit
export function globePlace(W, H) {
  const k = Math.min((W * 0.985) / STAND.w, (H * 0.985) / STAND.h), x = (W - STAND.w * k) / 2, y = (H - STAND.h * k) / 2;
  return { k, x, y, cx: x + STAND.x * k, cy: y + STAND.y * k, r: STAND.r * k * 0.975, inner: STAND.r * k, out: STAND.out * k };
}

// ── the map ──────────────────────────────────────────────────────────────
const noise = (seed) => {
  const h = (x, y) => { let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const v = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b); return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t; };
  return (x, y) => v(x, y) * 0.53 + v(x * 2, y * 2) * 0.27 + v(x * 4, y * 4) * 0.13 + v(x * 8, y * 8) * 0.07;
};
// blots of one colour, where the noise is high; wraps round the globe
function blots(W, H, seed, size, rgb, from, much) {
  const cv = document.createElement('canvas'), w = 512, h = 256; cv.width = w; cv.height = h;
  const c = cv.getContext('2d'), im = c.createImageData(w, h), n = noise(seed), [r, g, b] = rgb.split(',').map(Number);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = x / w, a = n(x / size, y / size) * (1 - s) + n((x - w) / size + 512, y / size) * s;     // the two edges meet
    const i = (y * w + x) * 4; im.data[i] = r; im.data[i + 1] = g; im.data[i + 2] = b; im.data[i + 3] = 255 * much * Math.max(0, Math.min(1, (a - from) / (0.86 - from)));
  }
  c.putImageData(im, 0, 0);
  return cv;
}
// rings: the coasts, [lon, lat] in degrees. again: called when the compass roses' picture is there
export function oldMap(rings, again = null, W = 2048, H = W / 2) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), X = (lon) => ((lon + 180) / 360) * W, Y = (lat) => ((90 - lat) / 180) * H, rgb = (a) => `rgb(${a.join()})`;
  // the coasts, cut where they cross the map's edge
  const land = new Path2D();
  let south = false, north = false;
  for (const ring of rings) {
    if (ring.length < 3) continue;
    let sub = [], last = null;
    const done = () => { if (sub.length > 2) { sub.forEach(([a, b], i) => (i ? land.lineTo(X(a), Y(b)) : land.moveTo(X(a), Y(b)))); land.closePath(); } sub = []; };
    for (const p of ring) { if (p[1] <= -85) south = true; if (p[1] >= 85) north = true; if (last != null && Math.abs(p[0] - last) > 180) done(); sub.push(p); last = p[0]; }
    done();
  }
  // the sea: paper, its stains, and the engraver's shading along every coast
  c.fillStyle = rgb(INK.sea); c.fillRect(0, 0, W, H);
  c.drawImage(blots(W, H, 3, 74, INK.stain, 0.42, 0.5), 0, 0, W, H);
  c.drawImage(blots(W, H, 9, 19, INK.stain, 0.6, 0.38), 0, 0, W, H);
  c.lineJoin = 'round';
  for (const [w, a] of [[46, 0.07], [30, 0.09], [18, 0.12], [9, 0.18]]) { c.strokeStyle = `rgba(${INK.deep},${a})`; c.lineWidth = w; c.stroke(land); }
  // compass roses with their rhumb lines, in the open sea
  const im = picture('rose', again), roses = [[-128, -34, 27], [82, -34, 21], [-36, 27, 15]];
  for (const [lon, lat, deg] of roses) {
    const x = X(lon), y = Y(lat), sx = 1 / Math.cos((lat * Math.PI) / 180), R = (deg / 180) * H;
    c.save(); c.translate(x, y); c.scale(sx, 1);
    c.strokeStyle = `rgba(${INK.line},.26)`; c.lineWidth = 1;
    for (let k = 0; k < 32; k++) { const a = (k * Math.PI) / 16; c.beginPath(); c.moveTo(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5); c.lineTo(Math.cos(a) * R * (k % 4 ? 1.5 : 2.5), Math.sin(a) * R * (k % 4 ? 1.5 : 2.5)); c.stroke(); }
    if (im) { c.globalAlpha = 0.9; c.drawImage(im, -R / 2, -R / 2, R, R); c.globalAlpha = 1; }
    c.restore();
  }
  // the net of lines: every 15 degrees; the tropics and the polar circles dashed; the equator a scale
  c.strokeStyle = `rgba(${INK.line},.3)`; c.lineWidth = 1.1; c.beginPath();
  for (let l = -180; l < 180; l += 15) { c.moveTo(X(l), Y(80)); c.lineTo(X(l), Y(-80)); }
  for (let l = -75; l <= 75; l += 15) if (l) { c.moveTo(0, Y(l)); c.lineTo(W, Y(l)); }
  c.stroke();
  c.setLineDash([9, 7]); c.strokeStyle = `rgba(${INK.line},.42)`; c.beginPath(); for (const l of [66.5, 23.4, -23.4, -66.5]) { c.moveTo(0, Y(l)); c.lineTo(W, Y(l)); } c.stroke(); c.setLineDash([]);
  // the land: three inks, darker along its edges
  c.fillStyle = rgb(INK.land); c.fill(land);
  const cap = Math.floor(H * 0.05); if (south) c.fillRect(0, H - cap, W, cap); if (north) c.fillRect(0, 0, W, cap);
  c.save(); c.clip(land);
  c.drawImage(blots(W, H, 21, 88, INK.land2, 0.44, 0.72), 0, 0, W, H);
  c.drawImage(blots(W, H, 34, 70, INK.land3, 0.46, 0.8), 0, 0, W, H);
  c.drawImage(blots(W, H, 5, 11, '30,16,6', 0.52, 0.34), 0, 0, W, H);
  for (const [w, a] of [[26, 0.1], [14, 0.16], [6, 0.24]]) { c.strokeStyle = `rgba(${INK.deep},${a})`; c.lineWidth = w; c.stroke(land); }
  c.strokeStyle = `rgba(${INK.line},.22)`; c.lineWidth = 1; c.beginPath(); for (let l = -180; l < 180; l += 15) { c.moveTo(X(l), Y(80)); c.lineTo(X(l), Y(-80)); } for (let l = -75; l <= 75; l += 15) { c.moveTo(0, Y(l)); c.lineTo(W, Y(l)); } c.stroke();
  c.restore();
  c.strokeStyle = INK.edge; c.lineWidth = 2; c.stroke(land);
  // the ice at both ends
  for (const [y0, y1] of [[0, Y(68)], [H, Y(-68)]]) { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, `rgba(${INK.ice.join()},.92)`); g.addColorStop(1, `rgba(${INK.ice.join()},0)`); c.fillStyle = g; c.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); }
  const e = Y(0); c.fillStyle = `rgba(${INK.line},.75)`; c.fillRect(0, e - 4, W, 1.4); c.fillRect(0, e + 3, W, 1.4); for (let l = -180; l < 180; l += 10) c.fillRect(X(l), e - 3, (5 / 360) * W, 6);
  return cv;
}

// ── over the sphere ──────────────────────────────────────────────────────
// how the light falls on it, its stand, and the pins it turns on (tilt: the axis')
export function drawStand(c, P, tilt) {
  const { cx, cy, r, inner } = P, im = picture('stand');
  const g = c.createRadialGradient(cx, cy, r * 0.62, cx, cy, r * 1.02); g.addColorStop(0, 'rgba(20,9,2,0)'); g.addColorStop(0.8, 'rgba(20,9,2,.24)'); g.addColorStop(1, 'rgba(12,5,1,.66)');
  c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r * 1.01, 0, Math.PI * 2); c.fill();
  const s = c.createRadialGradient(cx - r * 0.42, cy - r * 0.5, 0, cx - r * 0.42, cy - r * 0.5, r * 0.62); s.addColorStop(0, 'rgba(255,246,224,.3)'); s.addColorStop(1, 'rgba(255,246,224,0)');
  c.fillStyle = s; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(8,4,1,.85)'; c.lineWidth = inner - r + 1.5; c.beginPath(); c.arc(cx, cy, (inner + r) / 2, 0, Math.PI * 2); c.stroke();
  if (im) c.drawImage(im, P.x, P.y, STAND.w * P.k, STAND.h * P.k);
  for (const up of [1, -1]) {
    const x = cx - Math.sin(tilt) * inner * up, y = cy - Math.cos(tilt) * inner * up, q = Math.max(3.2, r * 0.036);
    c.save(); c.translate(x, y); c.rotate(-tilt);
    const b = c.createLinearGradient(-q, 0, q, 0); INK.body.forEach((v, i) => b.addColorStop([0.3, 0.6, 1][i], v)); b.addColorStop(0, INK.body[2]);
    c.fillStyle = b; c.strokeStyle = 'rgba(20,9,2,.8)'; c.lineWidth = 0.8; c.beginPath(); c.rect(-q * 0.6, -q * 1.1, q * 1.2, q * 2.2); c.fill(); c.stroke(); c.beginPath(); c.ellipse(0, 0, q, q * 0.62, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.restore();
  }
}
// a pool's lamp: a glass bead in a brass seat. lit: 0..1, it has just struck; t: seconds
export function drawLamp(c, x, y, P, { own = false, lit = 0, t = 0, small = false } = {}) {
  const q = Math.max(own ? 4.4 : small ? 2 : 3, P.r * (own ? 0.036 : small ? 0.015 : 0.024)), still = calm();
  if (own) for (let i = 0; i < 3; i++) { const p = still ? (i + 1) / 4 : (t / 2.5 + i / 3) % 1; c.lineWidth = 2.8; c.strokeStyle = `rgba(40,16,2,${0.4 * (1 - p)})`; c.beginPath(); c.arc(x, y, q * (1.5 + p * 3.1), 0, Math.PI * 2); c.stroke(); c.lineWidth = 1.5; c.strokeStyle = `rgba(${INK.ring},${0.95 * (1 - p)})`; c.stroke(); }
  c.fillStyle = 'rgba(20,8,0,.5)'; c.beginPath(); c.ellipse(x + q * 0.3, y + q * 0.5, q * 1.7, q * 1.45, 0, 0, Math.PI * 2); c.fill();
  const b = c.createRadialGradient(x - q * 0.5, y - q * 0.6, 0, x, y, q * 1.5); INK.body.forEach((v, i) => b.addColorStop([0, 0.5, 1][i], v)); c.fillStyle = b; c.beginPath(); c.arc(x, y, q * 1.45, 0, Math.PI * 2); c.fill();
  const g = c.createRadialGradient(x - q * 0.35, y - q * 0.4, 0, x, y, q * 1.05); (own ? INK.mine : INK.bead).forEach((v, i) => g.addColorStop([0, 0.42, 1][i], v)); c.fillStyle = g; c.beginPath(); c.arc(x, y, q, 0, Math.PI * 2); c.fill();
  if (lit > 0) { glow(c, x, y, q * (3 + 3 * lit), SPARK.far, 0.7 * lit); glow(c, x, y, q * 1.7, '255,255,250', lit); }
}
// lightning from one pool to another, over the curve of the globe. put(v): a point in space on the screen, [x, y, z]
export function drawBolt(c, a, b, put, P, k, seed) {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), w = Math.acos(dot), n = Math.max(7, Math.round(w * 22));
  if (w < 0.02 || w > 3.05) return;
  const r = rng(seed), runs = [[]];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s1 = Math.sin((1 - t) * w) / Math.sin(w), s2 = Math.sin(t * w) / Math.sin(w), h = 1 + Math.sin(Math.PI * t) * Math.min(0.24, 0.05 + w * 0.09), j = i && i < n ? 0.046 : 0;
    const v = [0, 1, 2].map((m) => (a[m] * s1 + b[m] * s2) * h + (r() - 0.5) * j), [x, y, z] = put(v), d = Math.hypot(x - P.cx, y - P.cy);
    if (z < 0 && d < P.r) { if (runs[runs.length - 1].length) runs.push([]); } else if (d < P.inner) runs[runs.length - 1].push({ x, y });        // behind the globe it is hidden
  }
  const width = Math.max(0.55, P.r / 190);
  for (const pts of runs) if (pts.length > 1) { c.lineJoin = c.lineCap = 'round'; c.strokeStyle = `rgba(16,14,60,${0.34 * k})`; c.lineWidth = 6 * width; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke(); strike(c, pts, k, width * 1.1); }
}
// the airship: once round the globe in a little over a minute, slowly; behind it, it is hidden
export function drawAirship(c, P, t, front) {
  const im = picture('airship');
  if (!im) return;
  const a = calm() ? 1.15 : (t * Math.PI * 2) / 76, z = Math.sin(a), x = Math.cos(a);
  if (z >= 0 !== front) return;
  const k = 1 + 0.16 * z, w = P.r * 0.6 * k, h = w * (im.naturalHeight / im.naturalWidth), turn = Math.max(0.16, Math.min(1, Math.abs(z) * 1.9)) * (z >= 0 ? 1 : -1);
  const px = P.cx + x * P.out * 0.9, py = P.cy - P.r * (0.2 - 0.3 * x) + (calm() ? 0 : Math.sin(t * 0.9) * P.r * 0.012);
  c.save();
  if (front) { c.save(); c.beginPath(); c.arc(P.cx, P.cy, P.r, 0, Math.PI * 2); c.clip(); c.fillStyle = 'rgba(20,8,0,.26)'; c.beginPath(); c.ellipse(px - P.r * 0.07 * z, py + P.r * 0.34 * z, w * 0.4 * Math.abs(turn), h * 0.16, 0, 0, Math.PI * 2); c.fill(); c.restore(); }
  c.translate(px, py); c.scale(turn, 1); c.rotate(calm() ? 0 : Math.sin(t * 0.7) * 0.018 + 0.06);
  c.drawImage(im, -w / 2, -h / 2, w, h);
  c.restore();
}
