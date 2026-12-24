// The Vault's rental card: a safe with five rings in its lock, one inside the other, and a
// notch in each. Each step turns the next ring until its notch stands at the top, and the
// bolt drops through it, a ring deeper; the last ring is the block. Beside it a lamp for
// every ring, lit once it is in line; every share turns the rings that are still loose and
// runs up the lamps as far as it came. A block lets the bolt fall home: the handle turns and
// the door swings open on the cash. Painted by Gemini for Gavin.
import { EASE, clamp, mix, rgba, rng } from '../../rental/draw.js';
import { LOCK_COUNT, circle, put, shine, stepScene, tag } from './steps.js';

const TAU = Math.PI * 2, FONT = "'Oswald','Josefin Sans',sans-serif", TXT = "'Josefin Sans',sans-serif";
// the safe's middle and half its width; its door in the picture, and where that hangs; the lock, its rings (outer and inner edge, as the painting has them), its knob; a notch, half
const CX = 31, E = 133, DOOR = [-114.4, -115.4, 113, 112.8], HANG = 116, LY = 4, LR = 88, RINGS = [[1, 0.795], [0.785, 0.61], [0.6, 0.45], [0.445, 0.305], [0.295, 0.146]].map(([a, b]) => [a * LR, b * LR]), HUB = 12.6, SLOT = 5.2;
const SWING = 1.3, DEEP = 2300, THICK = 26, LX = -137, LAMP = 18.5, lampY = (j) => 103 - 52.5 * j;
const MINT = [95, 240, 170], GOLD = [255, 214, 120], FLAT = ['#b78f4f', '#a9b0ad', '#2b2e2c', '#b78f4f', '#3a3833'], norm = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
const ringPath = (x, [a, b]) => { x.beginPath(); x.arc(0, 0, a, 0, TAU); x.arc(0, 0, b, 0, TAU, true); };

function ringArt(x, j, P) {
  const [a, b] = RINGS[j]; x.save(); ringPath(x, RINGS[j]); x.clip();
  if (P.rings) x.drawImage(P.rings, -LR * 1.003, -LR * 1.003, LR * 2.006, LR * 2.006); else { x.fillStyle = FLAT[j]; x.fillRect(-a, -a, a * 2, a * 2); }
  // the notch, cut right through
  x.globalCompositeOperation = 'destination-out'; x.fillRect(-SLOT, -a - 1, SLOT * 2, a - b + 2); x.globalCompositeOperation = 'source-over'; x.restore();
  for (const [r, c, l] of [[a - 0.4, 'rgba(255,240,200,.55)', 0.7], [b + 0.5, 'rgba(0,0,0,.6)', 1]]) { const e = Math.asin((SLOT + 0.2) / r); x.beginPath(); x.arc(0, 0, r, -Math.PI / 2 + e, -Math.PI / 2 + TAU - e); x.strokeStyle = c; x.lineWidth = l; x.stroke(); }
  x.strokeStyle = '#f6dc9a'; x.lineWidth = 0.9; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * SLOT, -Math.sqrt(a * a - SLOT * SLOT)); x.lineTo(s * SLOT, -Math.sqrt(b * b - SLOT * SLOT)); x.stroke(); }
}

const safe = {
  size: [330, 276], turn: 0.6, from: [CX - 24, 0],
  words: { font: FONT, under: TXT, weight: 500, size: 0.98, big: '#fff3cf', small: '#8ff0bd', patch: [3, 10, 7], glow: 'rgba(255,205,110,.85)', at: [CX * 0.4, 2] },
  paint(v, P, T) {
    const R = T.R, shadow = (x, b, y) => { x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = b * R; x.shadowOffsetY = y * R; }, whole = (im) => T.layer(-E - 8, -E - 3, E + 8, E + 11, (x) => { shadow(x, 7, 4); if (im) x.drawImage(im, -E, -E, E * 2, E * 2); else { x.fillStyle = '#121614'; x.fillRect(-E, -E, E * 2, E * 2); } });
    const box = whole(P.safe), open = whole(P.open);
    const bed = T.layer(-LR - 8, LY - LR - 8, LR + 8, LY + LR + 12, (x) => { x.translate(0, LY); shadow(x, 6, 3); circle(x, LR + 1.4); x.fillStyle = '#060a08'; x.fill(); });
    const rings = RINGS.map((r, j) => T.disc(r[0] + 1, (x) => ringArt(x, j, P)));
    // how the light lies on them: it stays where it is while they turn
    const sheen = T.disc(LR + 1, (x) => { circle(x, LR); if (x.createConicGradient) { const g = x.createConicGradient(-2.3, 0, 0); for (const [q, c] of [[0, 'rgba(255,255,255,.26)'], [0.09, 'rgba(255,255,255,0)'], [0.25, 'rgba(0,0,0,.30)'], [0.42, 'rgba(255,255,255,.02)'], [0.5, 'rgba(255,255,255,.17)'], [0.58, 'rgba(255,255,255,.02)'], [0.77, 'rgba(0,0,0,.34)'], [0.92, 'rgba(255,255,255,.02)'], [1, 'rgba(255,255,255,.26)']]) g.addColorStop(q, c); x.fillStyle = g; } else { const g = x.createLinearGradient(-70, -70, 70, 70); g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(0.5, 'rgba(0,0,0,.1)'); g.addColorStop(1, 'rgba(0,0,0,.3)'); x.fillStyle = g; } x.fill(); });
    // the bolt: its housing on the door, and the rod that comes out of it, as long as it has to be
    const im = P.latch, latch = T.layer(-19, DOOR[1] - 2, 19, DOOR[1] + 34, (x) => { shadow(x, 3, 2); if (im) x.drawImage(im, 0, 0, 300, 267, -17, DOOR[1] + 0.6, 34, 30.3); else { x.fillStyle = '#b78f4f'; x.fillRect(-14, DOOR[1] + 2, 28, 26); } });
    const rod = T.layer(-9, -104, 9, 3, (x) => { x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 3 * R; x.shadowOffsetX = R; if (im) { x.drawImage(im, 110, 290, 81, 90, -4.6, -104, 9.2, 100.4); x.drawImage(im, 110, 380, 81, 37, -4.6, -4.2, 9.2, 4.2); } else { x.fillStyle = '#d9b062'; x.fillRect(-4.6, -104, 9.2, 104); } });
    const handle = T.layer(-46, -34, 46, 52, (x) => { shadow(x, 5, 3); if (P.handle) { const k = 17 / 93.7; x.drawImage(P.handle, -210 * k, -140 * k, 420 * k, 383 * k); } else { circle(x, 17); x.fillStyle = '#b78f4f'; x.fill(); } });
    // the lamps on their pipe, from the foot up; dark until their ring is in line
    const pipe = T.layer(LX - LAMP - 6, -E, CX - E + 3, E, (x) => {
      const run = (l, t, w, h) => { const g = w > h ? x.createLinearGradient(0, t, 0, t + h) : x.createLinearGradient(l, 0, l + w, 0); for (const [q, c] of [[0, '#3c2a10'], [0.3, '#e3c078'], [0.55, '#a77d3b'], [1, '#2a1c08']]) g.addColorStop(q, c); x.fillStyle = g; x.fillRect(l, t, w, h); };
      run(LX - 2.4, lampY(4), 4.8, lampY(0) - lampY(4) + 28); for (const j of [0, 2, 4]) run(LX, lampY(j) - 2.4, CX - E - LX + 2, 4.8);
    });
    const lamp = T.disc(LAMP + 5, (x) => { x.save(); shadow(x, 4, 2.4); if (P.light) x.drawImage(P.light, -LAMP, -LAMP, LAMP * 2, LAMP * 2); else { circle(x, LAMP); x.fillStyle = '#b78f4f'; x.fill(); } x.restore(); circle(x, LAMP * 0.59); x.fillStyle = 'rgba(4,12,9,.62)'; x.fill(); }, 1.2);
    const glow = (c) => T.disc(LAMP * 2, (x) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, LAMP * 2); g.addColorStop(0, rgba(c, 0.5)); g.addColorStop(0.32, rgba(c, 0.34)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fillRect(-LAMP * 2, -LAMP * 2, LAMP * 4, LAMP * 4); const h = x.createRadialGradient(-2, -2, 0, 0, 0, LAMP * 0.59); h.addColorStop(0, 'rgba(255,255,255,.98)'); h.addColorStop(0.45, rgba(c.map((n) => mix(n, 255, 0.45)), 0.95)); h.addColorStop(1, rgba(c, 0.9)); circle(x, LAMP * 0.585); x.fillStyle = h; x.fill(); });
    const leaf = document.createElement('canvas'); leaf.width = leaf.height = Math.ceil(E * 2 * R);
    return { box, open, bed, rings, sheen, latch, rod, handle, pipe, lamp, mint: glow(MINT), gold: glow(GOLD), leaf, cash: P.cash || null, R };
  },
  draw(x, S, A) {
    const { t, blk, open } = S; put(x, A.pipe);
    // a lamp for every ring: lit once it is in line, filling up on the way there; a share lights them in passing, as far as it came
    let next = 0; while (next < LOCK_COUNT && S.step(next) > 0.5) next++;
    for (let j = 0; j < LOCK_COUNT; j++) {
      x.save(); x.translate(LX, lampY(j)); put(x, A.lamp); let on = S.step(j), gold = 0;
      for (const r of S.runs) { const most = clamp(r.f * LOCK_COUNT - j, 0, 1), q = r.age - 0.09 * j; if (most <= 0 || q < 0) continue; const e = most * Math.exp(-q / (r.best ? 0.5 : 0.22)); on = Math.max(on, e); if (r.best) gold = Math.max(gold, e); } if (blk > 0.4) { on = 1; gold = S.calm ? 1 : 0.5 + 0.5 * Math.sin(t * 8 - j * 1.3); }
      const some = j === next && blk < 0 ? S.part(j) * 0.94 : 0; if (some > 0.02 && on < 0.95) { x.save(); circle(x, LAMP * 0.58); x.clip(); x.fillStyle = rgba(MINT, 0.62); const h = LAMP * 1.16; x.fillRect(-LAMP, h / 2 - h * some, LAMP * 2, h * some); x.fillStyle = 'rgba(225,255,240,.8)'; x.fillRect(-LAMP, h / 2 - h * some, LAMP * 2, 0.9); x.restore(); }
      for (const [L, a] of [[A.mint, on * (1 - gold)], [A.gold, on * gold]]) if (a > 0.02) { x.globalAlpha = Math.min(1, a); put(x, L); } x.restore();
      if (S.view.labels && S.net > 0) { const lit = S.step(j) > 0.5, last = j === LOCK_COUNT - 1; tag(x, S.diff(j), LX, lampY(j) + LAMP + 7, { font: TXT, size: Math.max(10, 9.4 * S.px), pad: 4, least: 34, r: 2, fill: '#0b110e', line: lit ? 'rgba(110,255,180,.9)' : last ? 'rgba(236,199,126,.95)' : 'rgba(226,204,164,.45)', ink: lit ? '#b9ffd9' : last ? '#f6dc9a' : '#cfdcd4' }); if (last) { x.font = `700 ${Math.max(8.6, 8 * S.px)}px ${TXT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#f6dc9a'; x.fillText(S.text.block, LX, lampY(j) - LAMP - 5.5, 52); } }
    }
    x.save(); x.translate(CX, 0);
    if (open <= 0.001) front(x, S, A);
    else {
      put(x, A.open); shine(x, 0, -20, 150, GOLD, 0.26 * open + 0.05 * Math.sin(t * 5) * open);
      // the door, hung on the right: what is painted on it, a strip at a time
      const d = A.leaf, y = d.getContext('2d'), R = A.R, th = SWING * open, c = Math.cos(th), s = Math.sin(th), [l, , r] = DOOR, tp = DOOR[1], bt = DOOR[3], w = r - l, N = 60; y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, d.width, d.height); y.setTransform(R, 0, 0, R, E * R, E * R); front(y, S, A);
      const pt = (u, v, k = 0) => { const X = HANG - ((HANG - r + u) * c + k * s), Z = (HANG - r + u) * s - k * c, q = DEEP / (DEEP - Z); return [X * q, v * q]; };
      // its shadow in the safe; its thick edge, turned steel, and the ends of the bolts
      const [a, b, e, f] = [pt(w, tp, 0), pt(w, tp, THICK), pt(w, bt, THICK), pt(w, bt, 0)], W = a[0] - b[0];
      x.save(); x.beginPath(); x.rect(l + 7, tp + 7, w - 14, bt - tp - 14); x.clip(); const sh = x.createLinearGradient(b[0], 0, b[0] - 46 * s, 0); sh.addColorStop(0, `rgba(0,0,0,${0.75 * s})`); sh.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = sh; x.fillRect(b[0] - 48 * s, tp, 48 * s + 1, bt - tp); x.restore();
      if (W > 0.5) {
        const face = () => { x.beginPath(); for (const p of [a, b, e, f]) x.lineTo(p[0], p[1]); x.closePath(); }, g = x.createLinearGradient(a[0], 0, b[0], 0);
        for (const [q, k] of [[0, '#0b0e0d'], [0.06, '#3a423e'], [0.12, '#101513'], [0.17, '#8c9b94'], [0.34, '#dbe6e0'], [0.47, '#8b9a92'], [0.485, '#1c2421'], [0.505, '#a9b8b0'], [0.7, '#77857e'], [0.86, '#46524c'], [0.93, '#a98142'], [1, '#2a1c08']]) g.addColorStop(q, k);
        face(); x.fillStyle = g; x.fill(); x.save(); face(); x.clip(); const v = x.createLinearGradient(0, a[1], 0, f[1]); v.addColorStop(0, 'rgba(0,0,0,.42)'); v.addColorStop(0.22, 'rgba(0,0,0,0)'); v.addColorStop(0.72, 'rgba(0,0,0,.05)'); v.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = v; x.fillRect(b[0], a[1], W, f[1] - a[1]); x.restore();
        const rr = 7.6, sq = Math.max(0.08, Math.min(1, W / THICK)); for (const h of [-82, -27, 27, 82]) {
          const p = pt(w, h, THICK * 0.5), q = pt(w + 8, h, THICK * 0.5); x.save(); x.translate(p[0], p[1]); x.scale(sq, 1); circle(x, rr + 2.6); x.fillStyle = '#0c110f'; x.fill(); circle(x, rr + 1.4); x.strokeStyle = '#d9b062'; x.lineWidth = 1.2; x.stroke(); x.restore();
          x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.lineCap = 'butt'; x.lineWidth = rr * 1.96; x.strokeStyle = '#59655f'; x.stroke();
          x.save(); x.translate(q[0], q[1]); x.scale(sq, 1); const m = x.createRadialGradient(-rr * 0.35, -rr * 0.45, rr * 0.1, 0, 0, rr); m.addColorStop(0, '#ffffff'); m.addColorStop(0.35, '#ccd8d1'); m.addColorStop(0.8, '#73817a'); m.addColorStop(1, '#2d3733'); circle(x, rr); x.fillStyle = m; x.fill(); x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = 0.7; x.stroke(); circle(x, rr * 0.55); x.strokeStyle = 'rgba(20,28,24,.4)'; x.stroke(); x.restore();
        }
      }
      for (let i = 0; i < N; i++) { const u0 = (i / N) * w, u1 = u0 + w / N, p = pt(u0, tp), q = pt(u1, tp), m = pt((u0 + u1) / 2, tp), h = pt((u0 + u1) / 2, bt); if (p[0] > q[0]) x.drawImage(d, (r - u1 + E) * R, (tp + E) * R, (w / N) * R, (bt - tp) * R, q[0] - 0.35, m[1], p[0] - q[0] + 0.7, h[1] - m[1]); }
      const p = pt(0, tp), q = pt(w, tp); x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.lineTo(...pt(w, bt)); x.lineTo(...pt(0, bt)); x.closePath(); x.fillStyle = `rgba(2,8,5,${0.5 * s})`; x.fill();
    }
    if (S.text.vault && S.view.labels) tag(x, `${S.text.vault} ${S.won + 1}`, 0, E * 0.93, { font: TXT, size: 9, pad: 7, fill: '#0b0f0d', line: '#d9b062', ink: '#f6dc9a' });
    x.restore();
    // safes opened before: a bundle for each, in front of it
    const n = Math.ceil(S.pile - 1e-6); if (n > 0 && A.cash) { const bx = CX + E - 74, by = E + 1; for (let i = 0; i < Math.min(n, 3); i++) { const late = i === n - 1 ? 1 - clamp(S.pile - (n - 1), 0, 1) : 0; x.save(); x.globalAlpha = 1 - late; x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 5 * A.R; x.drawImage(A.cash, bx + [36, 1, 19][i], by - [22, 22, 39][i] - late * 50, 36, 22.3); x.restore(); } if (n > 3) tag(x, `×${n}`, bx + 37, by - 11, { font: TXT, size: 11 }); }
  },
};
// the safe as it is seen from the front
function front(x, S, A) {
  const { blk } = S; put(x, A.box); put(x, A.bed); let next = 0; while (next < LOCK_COUNT && S.step(next) > 0.5) next++;
  x.save(); x.translate(0, LY);
  // the light behind the rings, the rings, the bolt in their notches
  const seed = rng(7 + S.won * 13); for (let j = 0; j < LOCK_COUNT; j++) {
    const o = EASE.io(S.step(j)), dir = j % 2 ? -1 : 1, a0 = 0.9 + seed() * 4.4, free = norm(a0 + S.spin * dir * (0.55 + 0.13 * j)), a = free * (1 - o) * (j === next ? 1 - 0.72 * S.part(j) : 1), [ro, ri] = RINGS[j];
    if (o > 0.02) { x.fillStyle = `rgba(90,255,170,${0.85 * o})`; x.fillRect(-SLOT, -ro, SLOT * 2, ro - ri); shine(x, 0, -(ro + ri) / 2, 19, MINT, 0.6 * o); }
    x.save(); x.rotate(a); put(x, A.rings[j]); x.restore(); if (o > 0 && o < 1) { x.save(); x.globalAlpha = Math.sin(Math.PI * o) * 0.45; ringPath(x, RINGS[j]); x.fillStyle = '#eafff4'; x.fill(); x.restore(); }
  }
  put(x, A.sheen);
  let tip = -LR + 3; for (let j = 0; j < LOCK_COUNT; j++) { const o = clamp((S.step(j) - 0.55) / 0.45, 0, 1); if (o > 0) tip = mix(tip, -(j === LOCK_COUNT - 1 ? HUB : RINGS[j][1] - 0.5), EASE.drop(o)); } if (blk < 0) for (const r of S.runs) { const q = r.age / 0.34; if (q < 1) tip += Math.sin(q * Math.PI) * 4 * r.f; }
  x.save(); x.beginPath(); x.rect(-10, DOOR[1] - LY + 14, 20, 130); x.clip(); x.drawImage(A.rod.c, A.rod.x0, A.rod.y0 + tip, A.rod.w, A.rod.h); x.restore();
  // the handle: it gives a little on every share, and turns once the bolt is home
  let give = 0; for (const r of S.runs) { const q = r.age / 0.5; if (q < 1) give += Math.sin(q * Math.PI * 2) * (1 - q) * 0.16 * (0.4 + r.f); } if (blk >= 0) give = blk < 5 ? 2.094 * EASE.io((blk - 0.62) / 0.6) : blk > 9.6 ? 2.094 * (1 - EASE.io((blk - 9.95) / 0.6)) : 2.094;
  x.save(); x.rotate(S.calm ? 0 : give); put(x, A.handle); x.restore(); if (blk > 0.3) shine(x, 0, 0, 62, MINT, 0.6 * clamp(1.6 - blk * 0.25, 0, 1)); x.restore(); put(x, A.latch);
}
export const createSafe = stepScene(safe);
export const safePictures = { safe: '/vault/safe.webp?v=4146e173', open: '/vault/safe-open.webp?v=d23f82bd', rings: '/vault/rings.webp?v=a9927e6f', latch: '/vault/latch.webp?v=97a8dff8', handle: '/vault/handle.webp?v=44b7d9a0', light: '/vault/light.webp?v=aeb17464', cash: '/vault/cash.webp?v=a7539c0b' };
