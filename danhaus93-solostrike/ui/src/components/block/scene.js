// "Break the Block" (3.9.55): the rental card's picture in LoneStrike Cash's own green look, where the vault was, and in
// LoneStrike's color themes, where the drill was. Gavin, Dec 27: "Do we need a different rental card for classic BCH theme? We
// already have one for the Vault theme", and of this one: "replace the drill that we just made with this???"
//
// A block of crystal stands on its pedestal in a cavern of six-sided columns. Every share is a blow of a pickaxe at it, a
// harder one with a larger pickaxe (Gavin: "should pick axe change size with the share diff size?"), and its pieces fly. A new best drives the crack on, and light comes out of it; the lamps
// at the side count the steps, each ten times harder. A block found: it glows, and bursts, and what is in it comes out, bills
// in LoneStrike Cash and coins in LoneStrike. Then the next one comes down. His paintings: public/block, made by
// tools/block_art.py; they are green, and a theme's own color is put on them here.
import { EASE, clamp, mix, rgba, rng, rr } from '../rental/draw.js';
import { LAYER_COUNT, coinArt, depthOf, layerAt, layersDown, surfaceOf } from '../mine/scene.js';
import { circle, put, shine, stepScene, tag } from '../looks/rental/steps.js';
import { paintings } from '../rental/paintings.js';
import { drawBats, drawSpiders, haunted, hauntedPictures } from './halloween.js';

const TAU = Math.PI * 2, FONT = "'Chakra Petch',sans-serif";
// the parts, in the scene's units: the painting's pixels times U, the block's middle at 0 and its top at TOP; the pedestal
const U = 0.53, TOP = -122, MIDX = 359, CUBE = { w: 208.8, h: 203 }, OPEN = { w: 213.6, h: 202.4 }, STAND = { x: -150, y: -18.5, w: 300, h: 163.2, front: 65.5 * 0.7126, fh: 116.5 }, FLOOR = 124;
const P2 = (px, py) => [(px - MIDX) * U, TOP + (py - 51) * U], HEART = P2(285, 268);

// ── the crack: where its lines run on the painting, and between which marks of the way to a block each of them grows
const LINES = [
  [[285, 268], [297, 238], [283, 205], [300, 172], [293, 150], [318, 128], [312, 104], [332, 84], [327, 66]], [[285, 268], [274, 300], [290, 330], [281, 360], [297, 388], [291, 401]],
  [[285, 268], [318, 262], [342, 281], [367, 272], [398, 292], [430, 280], [462, 305], [500, 292], [546, 312]], [[285, 268], [255, 284], [232, 268], [205, 280], [186, 266], [170, 272]],
  [[300, 172], [330, 186], [352, 176], [372, 196], [402, 182], [425, 205], [452, 194]], [[342, 281], [352, 312], [340, 340], [362, 366], [356, 395], [371, 418]], [[430, 280], [440, 250], [428, 222], [450, 190], [444, 160]],
  [[232, 268], [222, 238], [236, 208], [218, 180], [232, 152]], [[318, 128], [352, 118], [388, 130], [430, 112], [470, 118]], [[462, 305], [470, 335], [455, 362], [474, 386]],
], GROW = [[0.02, 0.5], [0.06, 0.52], [0.16, 0.82], [0.12, 0.62], [0.44, 0.84], [0.48, 0.9], [0.64, 0.97], [0.36, 0.8], [0.58, 0.95], [0.78, 1]], WIDE = [1.25, 1.15, 1.1, 0.95, 0.8, 0.8, 0.75, 0.75, 0.75, 0.65];
const CRACK = LINES.map((l, n) => {      // jagged, the same every time
  const g = rng(77 + n * 13); let p = l.map((q) => P2(...q)); for (let k = 0; k < 2; k++) p = p.flatMap((a, i) => { const b = p[i + 1]; if (!b) return [a]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]), o = (g() - 0.5) * d * 0.34; return [a, [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / d) * o, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / d) * o]]; });
  return { p, w: p.map(() => 0.75 + 0.5 * g()), to: GROW[n], wide: WIDE[n] };
});
// short, thin ones that run off them: [line, how far along it that is (0 to 1), from, to]
const TWIGS = CRACK.flatMap((c, n) => { const g = rng(900 + n * 7), out = []; for (let i = 2; i < c.p.length - 1; i += 2 + Math.floor(g() * 3)) { const a = c.p[i - 1], b = c.p[i + 1], t = Math.atan2(b[1] - a[1], b[0] - a[0]) + (g() < 0.5 ? -1 : 1) * (0.55 + 0.7 * g()), l = (5 + 13 * g()) * c.wide, m = [c.p[i][0] + Math.cos(t) * l * 0.5 + (g() - 0.5) * 3, c.p[i][1] + Math.sin(t) * l * 0.5 + (g() - 0.5) * 3]; out.push([n, i / (c.p.length - 1), c.p[i], m, [c.p[i][0] + Math.cos(t + 0.25) * l, c.p[i][1] + Math.sin(t + 0.25) * l]]); } return out; });
// line c as far as q of it, as a sliver w wide that ends in a point
function sliver(x, c, q, w) {
  const n = (c.p.length - 1) * q, m = Math.floor(n), P = c.p.slice(0, m + 1); if (m < c.p.length - 1) { const a = c.p[m], b = c.p[m + 1], f = n - m; P.push([mix(a[0], b[0], f), mix(a[1], b[1], f)]); } if (P.length < 2) return false;
  const L = [], R = []; P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = (w / 2) * c.w[Math.min(i, c.w.length - 1)] * Math.pow(1 - i / (P.length - 1), 0.55); L.push([p[0] - ((b[1] - a[1]) / d) * k, p[1] + ((b[0] - a[0]) / d) * k]); R.push([p[0] + ((b[1] - a[1]) / d) * k, p[1] - ((b[0] - a[0]) / d) * k]); });
  x.beginPath(); for (const p of L) x.lineTo(p[0], p[1]); for (const p of R.reverse()) x.lineTo(p[0], p[1]); x.closePath(); return true;
}
// where the blows land, on both faces
const HITS = [[250, 226], [318, 312], [222, 306], [334, 214], [424, 262], [476, 226], [498, 312], [412, 338], [262, 176], [448, 172]].map((q) => P2(...q));
const hitOf = (r) => (r.best ? [HEART[0] + ((r.seed * 7) % 5) - 2, HEART[1] + ((r.seed * 3) % 5) - 2] : HITS[(r.seed * 7) % HITS.length]), LANDS = 0.16;

// ── a theme's color on a green painting: five colors for five lightnesses. The cavern takes less of it (stone: how much at least), the pedestal little, and gold none
const AT = [0, 0.2, 0.42, 0.68, 1], SPLIT = 256, had = new Map();
export function colored(im, C, stone = 0) {
  if (!im || !C.ramp) return im; const id = `${im.src}|${C.id}|${stone}`; if (had.has(id)) return had.get(id);
  const c = document.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
  let d; try { d = x.getImageData(0, 0, c.width, c.height); } catch (_) { return im; }
  const lut = new Uint8ClampedArray(SPLIT * 3); for (let i = 0; i < SPLIT; i++) { const v = i / (SPLIT - 1); let k = 1; while (k < 4 && AT[k] < v) k++; const f = (v - AT[k - 1]) / (AT[k] - AT[k - 1]); for (let j = 0; j < 3; j++) lut[i * 3 + j] = mix(C.ramp[k - 1][j], C.ramp[k][j], f); }
  const q = d.data, up = stone ? 1.35 : 1.5; for (let i = 0; i < q.length; i += 4) {
    if (!q[i + 3]) continue; const r = q[i], g = q[i + 1], b = q[i + 2], l = r * 0.3 + g * 0.59 + b * 0.11, hi = r > g ? (r > b ? r : b) : g > b ? g : b, lo = r < g ? (r < b ? r : b) : g < b ? g : b, k = Math.min(SPLIT - 1, (l * up) | 0) * 3;
    if (stone) { const w = Math.min(1, stone + (stone * 2.6 * (hi - lo)) / (hi || 1)), y = l * 0.7; q[i] = (r * 0.3 + y) * (1 - w) + lut[k] * w; q[i + 1] = (g * 0.3 + y) * (1 - w) + lut[k + 1] * w; q[i + 2] = (b * 0.3 + y) * (1 - w) + lut[k + 2] * w; }
    else { const w = r > g * 0.82 ? Math.max(0, 1 - (r - b) / 51) : 1; q[i] = r * (1 - w) + lut[k] * w; q[i + 1] = g * (1 - w) + lut[k + 1] * w; q[i + 2] = b * (1 - w) + lut[k + 2] * w; }
  }
  x.putImageData(d, 0, 0); if (had.size > 12) had.clear(); had.set(id, c); return c;
}

// the pickaxe, on a sheet of its own: the painting, or a plain one of the same size until that is here (3.9.71). Until
// then it was the one part that had no plain shape: without its picture, shares struck with nothing
function pickaxe(im) {
  const c = document.createElement('canvas'); c.width = 412; c.height = 480; const x = c.getContext('2d'); if (!x) return im; if (im) { x.drawImage(im, 0, 0, 412, 480); return c; }
  const part = (p, a, b, l, r) => { const g = x.createLinearGradient(l, 0, r, 0); g.addColorStop(0, a); g.addColorStop(0.5, b); g.addColorStop(1, a); x.beginPath(); p(); x.closePath(); x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(16,12,8,.85)'; x.lineWidth = 6; x.stroke(); }; x.lineJoin = 'round';
  part(() => { x.moveTo(184, 120); x.lineTo(232, 120); x.lineTo(238, 462); x.quadraticCurveTo(206, 480, 176, 462); }, '#6f451a', '#b97a35', 176, 238);
  part(() => { x.moveTo(6, 74); x.quadraticCurveTo(90, 16, 206, 14); x.quadraticCurveTo(322, 16, 406, 74); x.quadraticCurveTo(306, 52, 244, 66); x.lineTo(168, 66); x.quadraticCurveTo(106, 52, 6, 74); }, '#8b939b', '#e4e9ee', 6, 406);
  part(() => { x.rect(176, 8, 62, 124); }, '#7d858d', '#d3d9df', 176, 238); return c;
}

// ── the painter. C: { id, ramp, light: what comes out of the crack, dark, coins }
const blockLook = (C) => {
  const five = !C.coins, count = five ? 5 : LAYER_COUNT, LIGHT = C.light, EDGE = LIGHT.map((a) => Math.round(mix(a, 255, 0.35))), lampY = (j) => (five ? 10 - j * 34.5 : 27 - j * 26), side = (v) => Math.max(v.l + 13, -176);
  return {
    size: [300, 290], turn: 0.45, from: HEART, hit: LANDS, lands: () => LANDS, spot: (r) => { const [a, b] = hitOf(r); return [a, b - 6]; }, tall: C.coins ? 1 : 0.5, brief: 7.2, alive: haunted(C.id) ? (o) => o.dress !== false : false, bill: C.coins ? coinArt : undefined,
    scale: five ? undefined : { count, most: count, at: layerAt, opened: layersDown, near: depthOf, part: (f, j, net) => (net > 0 ? f * Math.log10(net / surfaceOf(net)) - j : 0) },
    words: { font: FONT, under: FONT, weight: 700, size: 0.82, big: '#ffffff', small: C.coins ? '#ffd977' : rgba(LIGHT, 1), patch: C.dark, solid: 0.66, glow: rgba(LIGHT, 0.95), at: [0, -14] },
    paint(v, P, T) {
      const { layer } = T, cave = { id: `${C.id} cave`, ramp: C.cave || C.ramp }, cavern = colored(P.cavern, cave, 0.42);
      // the cavern: its light falls on the block, and its columns go on in the mirror where the card is wider. The numbers lie
      // below the picture or beside it, on its own dark
      const ground = layer(v.x0 - 2, v.y0 - 2, v.x1 + 2, v.y1 + 2, (x) => {
        const w = v.x1 - v.x0 + 4, h = v.y1 - v.y0 + 4, all = (f) => { x.fillStyle = f; x.fillRect(v.x0 - 2, v.y0 - 2, w, h); }, dark = (g, stops) => { for (const [q, a] of stops) g.addColorStop(q, rgba(C.dark, a)); all(g); }, px = 1 / v.s; all(rgba(C.dark, 1));
        if (cavern) {
          const W = cavern.naturalWidth || cavern.width, H = cavern.naturalHeight || cavern.height, up = 0.785, room = 2 * Math.max(-v.x0, v.hug ? v.r : v.x1), k = Math.max(room / W, (FLOOR - v.y0 + 4) / (H * up)), cw = W * k, y = FLOOR - H * up * k, end = y + H * k;
          for (let n = Math.floor((v.x0 + cw / 2) / cw); n * cw - cw / 2 < v.x1; n++) { x.save(); x.translate(n * cw, y); if (n % 2) x.scale(-1, 1); x.drawImage(cavern, -cw / 2 - 0.5, 0, cw + 1, H * k); x.restore(); }
          if (end < v.y1) dark(x.createLinearGradient(0, end - 90 * k * 2, 0, end - 1), [[0, 0], [1, 1]]);
        }
        x.save(); x.globalCompositeOperation = 'lighter'; for (const [a, b, m] of [[-58, 96, 0.075], [-26, 60, 0.07], [18, 78, 0.06]]) { const f = x.createLinearGradient(0, v.y0, 0, 60); f.addColorStop(0, rgba(LIGHT, m * 1.5)); f.addColorStop(1, rgba(LIGHT, 0)); x.fillStyle = f; x.beginPath(); x.moveTo(a * 0.4 - 16, v.y0); x.lineTo(a * 0.4 + 18, v.y0); x.lineTo(a * 0.6 + b, 60); x.lineTo(a * 0.6 - b, 60); x.closePath(); x.fill(); } x.restore();
        const g = x.createRadialGradient(0, -20, 60, 0, -20, 230); g.addColorStop(0, rgba(LIGHT, 0.16)); g.addColorStop(1, rgba(LIGHT, 0)); all(g);
        dark(x.createLinearGradient(0, v.y0, 0, v.t + 26 * px), [[0, 0.78], [0.5, 0.5], [1, 0]]);
        if ((v.y1 - v.b) * v.s > 46) dark(x.createLinearGradient(0, v.b - 34 * px, 0, v.b + 16 * px), [[0, 0], [0.6, 0.66], [1, 0.84]]);
        if (v.hug) dark(x.createLinearGradient(v.r - 44 * px, 0, v.r + 16 * px, 0), [[0, 0], [0.7, 0.72], [1, 0.88]]);
      }, 1);
      const pic = (im, w, h, stone = 0, k = 1) => { const c = colored(im, stone ? cave : C, stone); return c ? layer(0, 0, w, h, (x) => x.drawImage(c, 0, 0, w, h), k) : null; };
      // without a picture: the same block in plain shapes
      const plain = layer(0, 0, CUBE.w, CUBE.h, (x) => { const q = (p, c) => { x.beginPath(); p.forEach((a) => x.lineTo(...a)); x.closePath(); x.fillStyle = c; x.fill(); }, R = C.ramp || GREEN; q([[104, 1], [207, 32], [111, 71], [2, 32]], rgba(R[3], 1)); q([[2, 32], [111, 71], [111, 201], [4, 163]], rgba(R[2], 1)); q([[111, 71], [207, 32], [205, 163], [111, 201]], rgba(R[1], 1)); });
      const plainOpen = layer(0, 0, OPEN.w, OPEN.h, (x) => { x.drawImage(plain.c, 0, 0, OPEN.w, OPEN.h); x.beginPath(); for (const p of [[70, 22], [98, 60], [92, 120], [66, 172], [48, 120], [52, 62]]) x.lineTo(...p); x.closePath(); x.fillStyle = C.coins ? '#e8a92c' : '#7d9a6a'; x.fill(); });
      const plainStand = layer(0, 0, STAND.w, STAND.h, (x) => { x.beginPath(); x.ellipse(150, 86, 148, 74, 0, 0, TAU); x.fillStyle = '#4b4a46'; x.fill(); x.beginPath(); x.ellipse(150, 56, 118, 36, 0, 0, TAU); x.fillStyle = '#35332f'; x.fill(); });
      const shadow = layer(-118, -2, 118, 74, (x) => { x.translate(0, 34); x.scale(1, 0.32); const g = x.createRadialGradient(0, 0, 40, 0, 0, 114); g.addColorStop(0, 'rgba(0,0,0,.82)'); g.addColorStop(0.7, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; circle(x, 114); x.fill(); }, 0.5);
      const chunk = colored(P.chunks, C); const bits = chunk ? Array.from({ length: 8 }, (_, i) => layer(0, 0, 26, 26, (x) => x.drawImage(chunk, i * 128, 0, 128, 128, 0, 0, 26, 26), 1.2)) : null;
      return { cave: ground, bat: haunted(C.id) ? P.bat : null, spider: haunted(C.id) ? P.spider : null, cube: pic(P.cube, CUBE.w, CUBE.h) || plain, open: pic(C.coins ? P.coins : P.bills, OPEN.w, OPEN.h) || plainOpen, stand: pic(P.stand, STAND.w, STAND.h, 0.2) || plainStand, front: pic(P.front, STAND.w, STAND.fh, 0.2), pick: pickaxe(P.pick), shadow, bits };
    },
    draw(x, S, A) {
      const { t, blk, open } = S, v = S.view, on = S.look.dress !== false; put(x, A.cave); if (on) { drawSpiders(x, A.spider, t, v); drawBats(x, A.bat, t, false); }
      x.drawImage(A.stand.c, STAND.x, STAND.y, STAND.w, STAND.h); put(x, A.shadow);
      // how it shakes: with each blow, and before it bursts
      let sx = 0, sy = 0, lit = 0; for (const r of S.runs) { const a = r.age - LANDS; if (a < 0) continue; const e = Math.exp(-a * 9) * (0.5 + 2.6 * r.f); sx += Math.sin(a * 80 + r.seed) * e; sy += Math.abs(Math.sin(a * 60)) * e * 0.4; lit = Math.max(lit, (0.25 + 0.75 * r.f) * Math.exp(-a * (r.best ? 1.6 : 4))); }
      if (S.calm) sx = sy = 0;
      const pressure = blk > 0.2 && open <= 0 && blk < 2 ? clamp((blk - 0.2) / 0.95, 0, 1) : 0; if (pressure) { sx += Math.sin(t * 91) * 1.7 * pressure; sy += Math.sin(t * 77) * 1.1 * pressure; }
      const back = blk > 8.7 ? clamp(1 - open, 0, 1) : 0, gone = back > 0 ? clamp(back * 2.6, 0, 1) : 0, fresh = back > 0 ? clamp((back - 0.42) / 0.58, 0, 1) : 0;      // the broken one goes, the next one comes down
      if (open > 0 && gone < 1) {      // broken open
        const w = clamp(open * 7, 0, 1); x.save(); x.globalAlpha = 1 - gone; x.translate(sx, sy + gone * 9); x.drawImage(A.open.c, -OPEN.w / 2, TOP, OPEN.w, OPEN.h); shine(x, HEART[0] + 6, HEART[1], 74, C.coins ? [255, 206, 96] : LIGHT, 0.55 * w * (1 - gone)); x.restore();
      }
      if (open <= 0 || fresh > 0) {
        const down = fresh > 0 ? EASE.drop(fresh) : 1, f = fresh > 0 ? 0 : S.f, hot = clamp(lit + pressure * 1.4, 0, 1.6); x.save(); x.translate(sx, sy - (1 - down) * 210); if (fresh > 0) x.globalAlpha = clamp(fresh * 4, 0, 1); x.drawImage(A.cube.c, -CUBE.w / 2, TOP, CUBE.w, CUBE.h);
        // the light in it, more with each step; the crack, dark at its edges, and what shines through
        for (const [q, r, k] of [[HEART, 62, 1], [P2(470, 292), 46, 0.75]]) shine(x, q[0], q[1], r * (1 + 0.25 * hot), LIGHT, k * (0.10 + 0.34 * f + 0.45 * hot));
        if (f > 0.012) { const K = crack(A, f, v); x.drawImage(K.c, K.x0, K.y0, K.w, K.h); if (hot > 0.02) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = Math.min(0.75, 0.6 * hot); x.drawImage(K.c, K.x0, K.y0, K.w, K.h); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; } shine(x, HEART[0], HEART[1], 18 + 26 * f + 22 * hot, LIGHT, 0.34 + 0.5 * hot); }
        if (pressure > 0.15) { x.globalCompositeOperation = 'lighter'; for (let i = 0; i < 11; i++) { const a = i * 0.571 + Math.sin(t * 1.7 + i) * 0.07, l = (90 + ((i * 47) % 80)) * pressure, b = 0.035 + 0.02 * (i % 3), g = x.createRadialGradient(HEART[0], HEART[1], 6, HEART[0], HEART[1], l); g.addColorStop(0, rgba(LIGHT, 0.55 * pressure)); g.addColorStop(1, rgba(LIGHT, 0)); x.fillStyle = g; x.beginPath(); x.moveTo(HEART[0], HEART[1]); x.lineTo(HEART[0] + Math.cos(a - b) * l, HEART[1] + Math.sin(a - b) * l); x.lineTo(HEART[0] + Math.cos(a + b) * l, HEART[1] + Math.sin(a + b) * l); x.closePath(); x.fill(); } x.globalCompositeOperation = 'source-over'; }
        x.restore(); if (fresh > 0.9 && !S.still) { const q = (1 - fresh) * 10; shine(x, 0, 62, 120, LIGHT, 0.4 * q); }
      }
      // what of the pedestal stands before it
      if (A.front) x.drawImage(A.front.c, STAND.x, STAND.y + STAND.front, STAND.w, STAND.fh);
      if (on) drawBats(x, A.bat, t, true);
      if (S.still || (S.calm && open > 0)) return lamps(x, S, A);
      // the moment it bursts, and its pieces
      if (open > 0 && blk < 2.2) shine(x, HEART[0] + 10, HEART[1], 210, LIGHT, 0.9 * Math.exp(-(blk - 1.15) * 4.2));
      if (open > 0 && blk < 4 && A.bits) for (let i = 0; i < 26; i++) { const g = rng(400 + i * 17), a = g() * TAU, vx = Math.cos(a) * (70 + 190 * g()), vy = -40 - 210 * g(), age = blk - 1.15, px = HEART[0] + 20 + Math.cos(a) * 40 + vx * age, py = HEART[1] + Math.sin(a) * 50 + vy * age + 300 * age * age, s = 8 + 22 * g(); if (py > FLOOR + 30 + 30 * g()) continue; x.save(); x.translate(px, py); x.rotate(a + age * (g() - 0.5) * 13); x.drawImage(A.bits[i % 8].c, -s / 2, -s / 2, s, s); x.restore(); }
      // the blows
      for (const r of S.runs) {
        const [hx, hy] = hitOf(r), a = r.age - LANDS, big = 58 + 100 * Math.pow(Math.min(1, r.f), 0.7), way = hx < 0 ? -1 : 1;
        if (a > 0) {
          const g = rng(r.seed * 31 + 5), n = 3 + Math.round(11 * r.f), k = Math.exp(-a * 7); if (a < 0.5) { shine(x, hx, hy, (20 + 58 * r.f) * (0.7 + a * 1.6), r.best ? [255, 255, 255] : LIGHT, 0.95 * k); x.save(); x.translate(hx, hy); x.strokeStyle = `rgba(255,255,255,${0.9 * k})`; x.lineCap = 'round'; for (let i = 0; i < 7; i++) { const b = i * 0.9 + g() * 0.6, l = (7 + 17 * r.f + 8 * g()) * clamp(a * 16, 0, 1); x.lineWidth = 0.7 + r.f; x.beginPath(); x.moveTo(Math.cos(b) * 2, Math.sin(b) * 2); x.lineTo(Math.cos(b) * l, Math.sin(b) * l); x.stroke(); } x.restore(); }
          if (A.bits && a < 1.4) for (let i = 0; i < n; i++) { const b = -Math.PI / 2 + (g() - 0.5) * 2.5 + way * 0.35, sp = 46 + 95 * g() * (0.7 + r.f), px = hx + (g() - 0.5) * 12 + Math.cos(b) * sp * (a + 0.03), py = hy + (g() - 0.5) * 9 + Math.sin(b) * sp * (a + 0.03) + 170 * a * a, s = 4 + 6 * g() + 7 * r.f * g(), turn = (g() - 0.5) * 14, end = FLOOR - 8 + 26 * g(); if (py > end) continue; x.save(); x.globalAlpha = clamp((1.4 - a) * 3, 0, 1); x.translate(px, py); x.rotate(turn * a); x.drawImage(A.bits[(i + r.seed) % 8].c, -s / 2, -s / 2, s, s); x.restore(); }
        }
        // the pickaxe is there, strikes and is gone again, all with its share
        if (A.pick && r.age < 0.52) {
          // round the hand at its other end: raised behind, its point down into the block, stuck there for a moment, and gone
          const W = A.pick.naturalWidth || A.pick.width, H = A.pick.naturalHeight || A.pick.height, q = clamp(r.age / LANDS, 0, 1), k = big / H, base = -0.22 + ((r.seed * 5) % 7) * 0.05, back = a < 0 ? 1.15 * (1 - q * q * q) : 0.05 * Math.sin(clamp(a / 0.12, 0, 1) * Math.PI) + 0.16 * EASE.io((a - 0.14) / 0.22);
          const alpha = a < 0 ? clamp(q * 4, 0, 1) : clamp((0.36 - a) / 0.16, 0, 1), tipX = -0.487 * W * k, tipY = -0.325 * H * k, hand = 0.47 * H * k; if (alpha <= 0) continue;
          x.save(); x.globalAlpha = alpha; x.translate(hx, hy); x.scale(way, 1); x.rotate(base); x.translate(-tipX, -tipY + hand); x.rotate(back); x.translate(0, -hand); x.drawImage(A.pick, (-W * k) / 2, (-H * k) / 2, W * k, H * k); x.restore();
        }
      }
      lamps(x, S, A);
    },
  };

  // the crack as far as f, on a sheet of its own: drawn again only while it grows. The stone gapes, its edge catches the light,
  // and what is inside shines through, most round the heart; at its ends it is only dark
  function crack(A, f, v) {
    const key = Math.round(f * 500); if (A.gap && A.gap.key === key) return A.gap; const q = Math.min(v.dpr * v.s, 3), x0 = -CUBE.w / 2 - 14, y0 = TOP - 12, w = CUBE.w + 28, h = CUBE.h + 24, c = A.gap ? A.gap.c : document.createElement('canvas'); if (!A.gap) { c.width = Math.ceil(w * q); c.height = Math.ceil(h * q); }
    const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.setTransform(q, 0, 0, q, -x0 * q, -y0 * q); x.lineJoin = x.lineCap = 'round';
    const on = CRACK.map((k) => clamp((f - k.to[0]) / (k.to[1] - k.to[0]), 0, 1)), wide = 2.6 + 5 * f, all = (m, more, cut = 1) => CRACK.forEach((k, i) => { if (on[i] > 0 && sliver(x, k, on[i] * cut, wide * k.wide * m + more)) x.fill(); }), twigs = (lw, style) => { x.strokeStyle = style; x.lineWidth = lw; x.beginPath(); for (const [n, at, a, m, b] of TWIGS) if (on[n] > at + 0.06) { x.moveTo(a[0], a[1]); x.lineTo(m[0], m[1]); x.lineTo(b[0], b[1]); } x.stroke(); };
    const R = 46 + 128 * f, from = (stops) => { const g = x.createRadialGradient(HEART[0], HEART[1], 0, HEART[0], HEART[1], R); for (const [o, r, a] of stops) g.addColorStop(o, rgba(r, a)); return g; };
    x.save(); x.translate(1, 1.2); x.fillStyle = rgba(EDGE, 0.5); all(1.5, 1.7); twigs(1.7, rgba(EDGE, 0.34)); x.restore();
    x.fillStyle = rgba(C.dark, 0.95); all(1.5, 1.5); twigs(1.35, rgba(C.dark, 0.85));
    x.save(); x.shadowColor = rgba(LIGHT, 0.95); x.shadowBlur = 9 * q; x.fillStyle = from([[0, LIGHT, 1], [0.6, LIGHT, 0.85], [1, LIGHT, 0]]); all(0.95, 0, 0.93); x.shadowBlur = 20 * q; all(0.7, 0, 0.8); x.restore();
    twigs(0.55, from([[0, LIGHT, 0.95], [0.7, LIGHT, 0.4], [1, LIGHT, 0]])); x.fillStyle = from([[0, [255, 255, 255], 1], [0.34, [255, 255, 255], 0.9], [0.8, [255, 255, 255], 0]]); all(0.42, 0, 0.8);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(A.cube.c, -CUBE.w / 2, TOP, CUBE.w, CUBE.h); x.globalCompositeOperation = 'source-over';      // no further than the stone goes
    return (A.gap = { key, c, x0, y0, w: c.width / q, h: c.height / q });
  }
  // the steps at the side, from the floor up: a lamp for each, the last one a block's own; and those broken before
  function lamps(x, S, A) {
    const v = S.view, px = side(v), rad = count > 5 ? 7.4 : 9.4, hex = (r) => { x.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * TAU) / 6; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); }, fade = v.r - v.l < 285 ? 0 : 1; if (!fade) return;
    const over = S.blk > 0 && S.blk < 9.5; for (let j = 0; j < count; j++) {
      const y = lampY(j), last = five && j === count - 1, o = clamp(S.step(j), 0, 1), next = j === 0 || S.step(j - 1) > 0.5, warm = o > 0 ? 0 : next ? S.part(j) : 0, col = last ? [255, 214, 120] : C.lamp || LIGHT; x.save(); x.translate(px, y);
      hex(rad + 2.4); x.fillStyle = 'rgba(4,8,8,.72)'; x.fill(); hex(rad + 1.1); x.fillStyle = last ? '#8a6a2c' : '#4d5552'; x.fill(); hex(rad); x.fillStyle = rgba(C.dark, 1); x.fill();
      if (warm > 0.03) { hex(rad * 0.92); x.fillStyle = rgba(col, 0.34 * warm); x.fill(); } if (o > 0) { shine(x, 0, 0, rad * 3.1, col, 0.7 * o); hex(rad * 0.92); x.fillStyle = rgba(col, 0.95 * o); x.fill(); hex(rad * 0.5); x.fillStyle = `rgba(255,255,255,${0.62 * o})`; x.fill(); }
      x.restore(); if (v.labels && S.net > 0) { x.save(); const size = Math.max(8.4, 8.2 * S.px), word = last ? `${S.text.block} ${S.diff(j)}` : S.diff(j).replace('.0 ', ' '); x.font = `700 ${size}px ${FONT}`; const w = x.measureText(word).width + 8; tag(x, word, px + rad + 5 + w / 2, y, { font: FONT, size, pad: 4, fill: 'rgba(3,8,8,.74)', line: o > 0.5 ? rgba(col, 0.85) : last ? 'rgba(255,214,120,.8)' : 'rgba(210,225,220,.26)', ink: o > 0.5 ? '#ffffff' : last ? '#ffd98a' : '#c9d6d0' }); x.restore(); }
    }
    if (!five && v.labels && S.net > 0) { const size = Math.max(9, 8.8 * S.px); tag(x, `${S.text.block} ${S.need()}`, 0, Math.min(v.b - 9, STAND.y + STAND.h + 3), { font: FONT, size, pad: 7, fill: 'rgba(6,6,8,.86)', line: 'rgba(255,206,96,.9)', ink: '#ffdf9a' }); }
    const n = Math.ceil(S.pile - 1e-6); if (n > 0 && A.bits && !over) { const X = Math.min(v.r - 13, 164), Y = lampY(count - 1); for (let i = 0; i < Math.min(n, 3); i++) x.drawImage(A.bits[[0, 1, 3][i]].c, X - 12 - i * 15, Y - 12 + (i % 2) * 5, 24, 24); if (n > 1) tag(x, `×${n}`, X - 2, Y + 17, { font: FONT, size: Math.max(9, 8.6 * S.px) }); }
  }
};

const GREEN = [[1, 10, 8], [10, 66, 48], [28, 128, 92], [92, 214, 150], [222, 255, 236]];
// five lightnesses of one color, from its shadows to its light
const of = (r, g, b) => { const c = [r, g, b], to = (q, f) => c.map((v) => Math.round(mix(v, q, f))); return [to(0, 0.93), to(0, 0.6), c, to(255, 0.46), to(255, 0.9)]; };
const dim = (r, g, b) => [r, g, b].map((v) => Math.round(v * 0.1 + 2));
const hol = (crystal, light, lamp, cave) => ({ ramp: of(...crystal), light, lamp, cave: of(...cave), dark: dim(...cave), coins: true });
// each theme's crystal, what shines out of it, its lamps, and the dark round it; a holiday's cavern has a color of its own
const THEMES = {
  cash: { ramp: null, light: [128, 255, 176], lamp: [84, 232, 150], dark: [3, 20, 15] },
  classic: { ramp: [[20, 9, 2], [112, 46, 4], [232, 118, 14], [255, 192, 96], [255, 242, 218]], light: [255, 214, 120], lamp: [255, 176, 64], dark: [22, 11, 3], coins: true },
  galaxy: { ramp: [[7, 4, 18], [48, 22, 98], [116, 66, 220], [182, 142, 255], [240, 230, 255]], light: [206, 160, 255], lamp: [172, 124, 255], dark: [10, 5, 24], coins: true },
  matrix: { ramp: [[1, 9, 4], [4, 58, 22], [14, 158, 52], [116, 246, 132], [224, 255, 224]], light: [130, 255, 130], lamp: [84, 255, 104], dark: [2, 14, 6], coins: true },
  synth: { ramp: [[15, 3, 24], [92, 14, 96], [222, 44, 176], [255, 134, 214], [255, 230, 250]], light: [110, 240, 255], lamp: [255, 92, 204], dark: [20, 4, 30], coins: true },
  arctic: { ramp: [[6, 14, 26], [26, 78, 118], [84, 164, 212], [170, 226, 250], [243, 253, 255]], light: [196, 244, 255], lamp: [134, 212, 255], dark: [6, 18, 32], coins: true },
  blood: { ramp: [[12, 2, 4], [82, 9, 14], [186, 26, 30], [250, 106, 88], [255, 220, 204]], light: [255, 150, 96], lamp: [255, 92, 72], dark: [20, 4, 6], coins: true },
  paper: { ramp: [[26, 14, 6], [98, 58, 22], [190, 124, 48], [238, 192, 110], [255, 242, 212]], light: [255, 224, 150], lamp: [255, 186, 88], dark: [28, 17, 8], coins: true },
  emerald: { ramp: [[1, 12, 9], [3, 62, 46], [16, 150, 108], [92, 232, 178], [218, 255, 240]], light: [140, 255, 206], lamp: [78, 240, 172], dark: [2, 18, 13], coins: true },
  sapphire: { ramp: [[3, 6, 26], [14, 38, 118], [40, 94, 230], [122, 172, 255], [228, 238, 255]], light: [150, 200, 255], lamp: [98, 156, 255], dark: [4, 9, 30], coins: true },
  newyear: hol([158, 168, 206], [255, 214, 92], [255, 212, 71], [84, 50, 140]), valentines: hol([228, 34, 82], [255, 172, 212], [255, 111, 181], [140, 20, 80]), stpatricks: hol([24, 168, 60], [255, 226, 92], [255, 215, 0], [18, 96, 46]),
  easter: hol([206, 126, 226], [255, 240, 150], [255, 158, 216], [92, 72, 152]), pizzaday: hol([222, 62, 40], [255, 212, 90], [255, 158, 44], [140, 80, 28]), memorial: hol([50, 88, 176], [226, 236, 255], [240, 70, 84], [34, 54, 108]),
  july4: hol([36, 76, 214], [255, 122, 122], [255, 76, 84], [30, 50, 140]), laborday: hol([240, 172, 10], [255, 240, 180], [255, 126, 20], [72, 92, 116]), halloween: hol([244, 116, 14], [174, 255, 72], [166, 255, 59], [90, 40, 148]),
  thanksgiving: hol([204, 74, 30], [255, 206, 96], [255, 159, 28], [126, 62, 26]), christmas: hol([214, 26, 34], [255, 226, 130], [92, 255, 141], [18, 104, 50]), lunarnewyear: hol([220, 28, 32], [255, 210, 92], [255, 200, 61], [128, 22, 26]),
  diwali: hol([246, 108, 22], [255, 222, 120], [255, 176, 32], [74, 44, 134]), muertos: hol([230, 52, 148], [255, 190, 70], [255, 158, 27], [88, 40, 114]), midautumn: hol([72, 88, 200], [255, 214, 110], [255, 201, 74], [46, 58, 134]),
  beach: hol([34, 172, 218], [255, 240, 150], [255, 210, 63], [22, 102, 158]), tropical: hol([246, 84, 156], [214, 255, 110], [182, 242, 58], [14, 110, 88]), fireflies: hol([116, 94, 224], [233, 255, 112], [233, 255, 112], [34, 58, 108]),
};
// the card's own colors with it (components/mine/MineCard.jsx): its lines and lettering in the light that comes out of the crack
function cardColors({ light, dark }) {
  const to = (q, f) => light.map((v, i) => Math.round(mix(v, q[i], f))), css = (c) => `rgb(${c.join(',')})`, W = [255, 255, 255];
  return { '--c1': light.join(','), '--dk': dark.map((v) => Math.round(v * 0.55)).join(','), '--ground': css(dark), '--ink': css(to(W, 0.82)), '--mut': css(to([186, 192, 200], 0.55)), '--a1': css(to(W, 0.12)), '--a2': css(to(W, 0.12)), '--cy': css(to(W, 0.12)) };
}
const theme = () => (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme')) || '';
const made = {};
// this theme's block, or null where there is another picture (Steampunk, and LoneStrike Cash's other looks): { create, load: its pictures, light, dark, lamp, css }
export function blockOf(id = theme()) { const C = Object.prototype.hasOwnProperty.call(THEMES, id) ? THEMES[id] : null; if (!C) return null; return made[id] || (made[id] = { id, create: stepScene(blockLook({ id, ...C })), load: paintings(blockPictures(!!C.coins, id)), light: C.light, dark: C.dark, lamp: C.lamp, coins: !!C.coins, css: cardColors(C) }); }
export const BLOCK_THEMES = Object.keys(THEMES);
export const blockPictures = (coins, id) => ({ ...hauntedPictures(id), cavern: '/block/cavern.webp?v=bcb8f5cf', cube: '/block/cube.webp?v=5a174da3', ...(coins ? { coins: '/block/coins.webp?v=bc86aaf1' } : { bills: '/block/bills.webp?v=6728c548' }), stand: '/block/stand.webp?v=2d95dd55', front: '/block/front.webp?v=15bb0bf8', chunks: '/block/chunks.webp?v=bb08a9b8', pick: '/block/pick.webp?v=6d65b8c7' });
export const BLOCK_WORDS = { title: 'Break the Block', steps: 'Cracks', each: '10× harder each', won: 'Broken', prize: 'Inside', open: 'Block broken', name: 'Block', fresh: 'A new block', tip: 'For this round, from the work done on it' };

// Where the block stands in the layout its card is in (components/vault/VaultCard.jsx, components/mine/MineCard.jsx): the cavern fills the card
export function placeBlock({ mode, W, H, top, bottom, right }) {
  const box = mode === 'wide' ? { l: 6, t: Math.max(H * 0.03, 4), r: right - 8, b: H * 0.97, hug: true } : mode === 'strip' ? { l: 4, t: 3, r: right - 6, b: H - 4, labels: false, hug: true }
    : mode === 'side' || mode === 'short' ? { l: 4, t: top, r: right + 2, b: bottom - 2, labels: false, hug: true } : { l: 5, t: top - 2, r: W - 5, b: bottom - 4 };
  return { w: W, h: H, fine: true, box };
}
