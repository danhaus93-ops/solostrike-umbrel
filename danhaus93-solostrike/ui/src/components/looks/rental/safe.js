// The Vault's rental card: a safe with five rings in its lock, one inside the other, and a
// notch in each. Each step turns the next ring until its notch stands at the top, and the
// bolt drops through it, a ring deeper; the last ring is the block. Every share turns the
// rings that are still loose, and light runs up the lamps round them as far as it came. A
// block lets the bolt fall home: the door swings open on shelves of cash.
import { EASE, clamp, drawMark, mix, rgba, rng, rr } from '../../rental/draw.js';
import { LOCK_COUNT, circle, put, shine, stepScene, tag } from './steps.js';

const TAU = Math.PI * 2, FONT = "'Oswald','Josefin Sans',sans-serif", TXT = "'Josefin Sans',sans-serif", E = 148, X0 = -E, RINGS = [[112, 94.5], [92.5, 75.5], [73.5, 57], [55, 40.5], [38.5, 26]], HUB = 24, LAMPS = 127.5, SLOT = 6.4, SWING = 1.3, DEEP = 2300, THICK = 26, JAMB = 12;
const MINT = [95, 240, 170], GOLD = [255, 214, 120], METAL = ['steel', 'brass', 'black', 'steel', 'brass'], norm = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
const brassy = (x, x0, y0, x1, y1) => { const g = x.createLinearGradient(x0, y0, x1, y1); for (const [q, c] of [[0, '#fdeab6'], [0.28, '#c79a4b'], [0.5, '#f3d690'], [0.74, '#8a6326'], [1, '#d9b062']]) g.addColorStop(q, c); return g; };
const ringPath = (x, [a, b]) => { x.beginPath(); x.arc(0, 0, a, 0, TAU); x.arc(0, 0, b, 0, TAU, true); };

function ringArt(x, j, P) {
  const [a, b] = RINGS[j], w = a - b, m = (a + b) / 2; x.save(); ringPath(x, RINGS[j]); x.clip();
  const lock = P.lock; if (lock) { const k = (112 * 2) / (lock.naturalWidth * (P.lockSpan || 0.98)); x.drawImage(lock, (-lock.naturalWidth * k) / 2, (-lock.naturalHeight * k) / 2, lock.naturalWidth * k, lock.naturalHeight * k); }
  else {
    const T = P[METAL[j] === 'black' ? 'plate' : METAL[j]]; x.fillStyle = { steel: '#9fb0a8', brass: '#c79a4b', black: '#17201c' }[METAL[j]]; x.fillRect(-a, -a, a * 2, a * 2);
    // metal turned on a lathe: its grain runs round
    if (T) for (let i = 0; i < 40; i++) { x.save(); x.rotate((i / 40) * TAU); x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, a + 1, -0.085, 0.085); x.closePath(); x.clip(); x.globalAlpha = 0.8; x.drawImage(T, (i * 13) % 60, 0, 40, T.naturalHeight, b - 2, -a * 0.09, w + 4, a * 0.18); x.restore(); }
    const cut = METAL[j] === 'black' ? '#d9b062' : METAL[j] === 'brass' ? 'rgba(66,42,8,.85)' : 'rgba(18,30,24,.85)'; x.strokeStyle = cut; x.fillStyle = cut; x.lineWidth = 1.1;
    if (j === 0) for (let i = 0; i < 100; i++) { const q = (i / 100) * TAU, l = i % 10 === 0 ? 0.62 : i % 5 === 0 ? 0.42 : 0.26; x.beginPath(); x.moveTo(Math.cos(q) * (a - 1.6), Math.sin(q) * (a - 1.6)); x.lineTo(Math.cos(q) * (a - 1.6 - w * l), Math.sin(q) * (a - 1.6 - w * l)); x.stroke(); }
    if (j === 1) for (let i = 0; i < 36; i++) { x.save(); x.rotate((i / 36) * TAU); x.beginPath(); x.moveTo(b + 3, -5); x.lineTo(a - 3, 0); x.lineTo(b + 3, 5); x.stroke(); x.restore(); }
    if (j === 2) for (let i = 0; i < 24; i++) { x.save(); x.rotate((i / 24) * TAU); x.beginPath(); x.moveTo(b + 3, -2.4); x.lineTo(a - 2.6, -6.4); x.arc(0, 0, a - 2.6, -0.088, 0.088); x.lineTo(b + 3, 2.4); x.closePath(); if (i % 2) x.fill(); else x.stroke(); x.restore(); }
    if (j === 3) for (let i = 0; i < 30; i++) { const q = (i / 30) * TAU; circle(x, i % 5 ? 1.3 : 2.4, Math.cos(q) * m, Math.sin(q) * m); x.fill(); }
    if (j === 4) for (let i = 0; i < 48; i++) { x.save(); x.rotate((i / 48) * TAU); x.beginPath(); x.moveTo(b + 2, 0); x.lineTo(a - 2, 0); x.stroke(); x.restore(); }
  }
  // the notch, cut right through
  x.globalCompositeOperation = 'destination-out'; x.fillRect(-SLOT, -a - 1, SLOT * 2, w + 2); x.globalCompositeOperation = 'source-over'; x.restore();
  for (const [r, c, l] of [[a - 0.5, 'rgba(255,246,214,.75)', 0.9], [b + 0.5, 'rgba(0,0,0,.6)', 1.1]]) { const e = Math.asin((SLOT + 0.2) / r); x.beginPath(); x.arc(0, 0, r, -Math.PI / 2 + e, -Math.PI / 2 + TAU - e); x.strokeStyle = c; x.lineWidth = l; x.stroke(); }
  x.strokeStyle = '#f6dc9a'; x.lineWidth = 1; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * SLOT, -Math.sqrt(a * a - SLOT * SLOT)); x.lineTo(s * SLOT, -Math.sqrt(b * b - SLOT * SLOT)); x.stroke(); }
}

const safe = {
  size: [312, 304], turn: 0.6, from: [0, 0],
  words: { font: FONT, under: TXT, weight: 500, size: 0.98, big: '#fff3cf', small: '#8ff0bd', patch: [3, 10, 7], glow: 'rgba(255,205,110,.85)', at: [0, 2] },
  paint(v, P, T) {
    const R = T.R;
    const door = T.layer(-E - 2, -E - 2, E + 2, E + 2, (x) => {
      rr(x, -E, -E, E * 2, E * 2, 7); x.save(); x.clip();
      if (P.front) x.drawImage(P.front, -E, -E, E * 2, E * 2);
      else {
        x.fillStyle = '#111916'; x.fillRect(-E, -E, E * 2, E * 2); if (P.plate) x.drawImage(P.plate, -E, -E, E * 2, E * 2); const g = x.createLinearGradient(-E, -E, E, E); g.addColorStop(0, 'rgba(190,230,210,.16)'); g.addColorStop(0.4, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); x.fillStyle = g; x.fillRect(-E, -E, E * 2, E * 2);
        for (const [q, w, r] of [[2.4, 4, 6], [9, 1.2, 3], [13, 2.4, 2]]) { rr(x, -E + q, -E + q, (E - q) * 2, (E - q) * 2, r); x.strokeStyle = brassy(x, -E, -E, E, E); x.lineWidth = w; x.stroke(); }
        // fans in its corners
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.save(); x.translate(a * (E - 13), b * (E - 13)); x.scale(-a, -b); for (const [r, c] of [[34, '#1a1206'], [33, null], [22, '#2a1c08'], [21, null]]) { x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, r, 0, Math.PI / 2); x.closePath(); x.fillStyle = c || brassy(x, 0, 0, r, r); x.fill(); } x.strokeStyle = 'rgba(58,36,6,.8)'; x.lineWidth = 0.9; for (let i = 1; i < 8; i++) { const q = (i / 8) * (Math.PI / 2); x.beginPath(); x.moveTo(Math.cos(q) * 6, Math.sin(q) * 6); x.lineTo(Math.cos(q) * 33, Math.sin(q) * 33); x.stroke(); } x.restore(); }
      }
      x.restore();
      // the round bed of the lock, lamps round it, the guide the bolt comes out of
      circle(x, 121.5); x.fillStyle = brassy(x, -122, -122, 122, 122); x.fill(); circle(x, 117.5); x.fillStyle = '#1c1206'; x.fill(); circle(x, 116); const h = x.createRadialGradient(0, -20, 10, 0, 0, 116); h.addColorStop(0, '#0d1512'); h.addColorStop(1, '#020403'); x.fillStyle = h; x.fill();
      circle(x, LAMPS); x.strokeStyle = 'rgba(0,0,0,.72)'; x.lineWidth = 7.6; x.stroke();
      for (let i = 0; i < 52; i++) { const a = lampAt(i); circle(x, 2.1, Math.cos(a) * LAMPS, Math.sin(a) * LAMPS); x.fillStyle = '#22332b'; x.fill(); x.strokeStyle = 'rgba(200,170,110,.5)'; x.lineWidth = 0.5; x.stroke(); }
      rr(x, -15, -E + 5, 30, 32, 3); x.fillStyle = brassy(x, -15, 0, 15, 0); x.fill(); x.strokeStyle = '#2a1c08'; x.lineWidth = 1; x.stroke(); x.fillStyle = '#060a08'; x.fillRect(-SLOT - 0.6, -E + 5, SLOT * 2 + 1.2, 34); for (const [a, b] of [[-11, -E + 10], [11, -E + 10], [-11, -E + 32], [11, -E + 32]]) { circle(x, 1.5, a, b); x.fillStyle = '#fff2c8'; x.fill(); x.strokeStyle = '#3a2406'; x.lineWidth = 0.5; x.stroke(); }
    });
    const rings = RINGS.map((r, j) => T.disc(r[0] + 1, (x) => ringArt(x, j, P)));
    // how the light lies on them: it stays where it is while they turn
    const sheen = T.disc(113, (x) => { for (const r of RINGS) { ringPath(x, r); if (x.createConicGradient) { const g = x.createConicGradient(-2.3, 0, 0); for (const [q, c] of [[0, 'rgba(255,255,255,.50)'], [0.09, 'rgba(255,255,255,0)'], [0.25, 'rgba(0,0,0,.42)'], [0.42, 'rgba(255,255,255,.05)'], [0.5, 'rgba(255,255,255,.34)'], [0.58, 'rgba(255,255,255,.03)'], [0.77, 'rgba(0,0,0,.46)'], [0.92, 'rgba(255,255,255,.04)'], [1, 'rgba(255,255,255,.50)']]) g.addColorStop(q, c); x.fillStyle = g; } else { const g = x.createLinearGradient(-90, -90, 90, 90); g.addColorStop(0, 'rgba(255,255,255,.36)'); g.addColorStop(0.5, 'rgba(0,0,0,.2)'); g.addColorStop(1, 'rgba(255,255,255,.12)'); x.fillStyle = g; } x.fill(); } });
    const knob = T.disc(HUB + 3, (x) => { x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 5 * R; x.shadowOffsetY = 2 * R; circle(x, HUB); x.fillStyle = brassy(x, -HUB, -HUB, HUB, HUB); x.fill(); x.shadowColor = 'transparent'; for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; x.beginPath(); x.moveTo(Math.cos(a) * (HUB - 0.5), Math.sin(a) * (HUB - 0.5)); x.lineTo(Math.cos(a) * (HUB - 3.6), Math.sin(a) * (HUB - 3.6)); x.strokeStyle = 'rgba(58,36,6,.75)'; x.lineWidth = 1.2; x.stroke(); } circle(x, HUB - 5); x.fillStyle = '#0b2019'; x.fill(); x.strokeStyle = '#f6dc9a'; x.lineWidth = 0.9; x.stroke(); });
    const mark = T.disc(20, (x) => { x.shadowColor = 'rgba(80,240,160,.95)'; x.shadowBlur = 7 * R; x.save(); x.scale(24, 24); x.fillStyle = '#7ff5bf'; drawMark(x); x.restore(); });
    const bolt = T.layer(-9, -130, 9, 3, (x) => { x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 3 * R; x.shadowOffsetX = 1 * R; if (P.bolt) { const w = 11.6, h = (w * P.bolt.naturalHeight) / P.bolt.naturalWidth; x.drawImage(P.bolt, -w / 2, -h, w, h); x.shadowColor = 'transparent'; x.fillStyle = brassy(x, -4.4, 0, 4.4, 0); x.fillRect(-4.4, -130, 8.8, 131 - h); } else { x.beginPath(); x.moveTo(-4.8, -130); x.lineTo(4.8, -130); x.lineTo(4.8, -6); x.lineTo(2.6, 0); x.lineTo(-2.6, 0); x.lineTo(-4.8, -6); x.closePath(); const g = x.createLinearGradient(-4.8, 0, 4.8, 0); for (const [q, c] of [[0, '#6a4614'], [0.3, '#fff0c0'], [0.5, '#e0b25c'], [1, '#5a3a10']]) g.addColorStop(q, c); x.fillStyle = g; x.fill(); x.shadowColor = 'transparent'; x.strokeStyle = 'rgba(42,26,4,.9)'; x.lineWidth = 0.7; x.stroke(); for (let y = -120; y < -10; y += 9) { x.fillStyle = 'rgba(58,36,6,.55)'; x.fillRect(-4.8, y, 9.6, 1.1); } } });
    const inside = T.layer(-E - 2, -E - 2, E + 2, E + 2, (x) => {
      const Q = E - JAMB; rr(x, -E, -E, E * 2, E * 2, 7); x.save(); x.clip(); x.fillStyle = '#4b5852'; x.fillRect(-E, -E, E * 2, E * 2);
      // its four sides, each in the light it gets
      for (const [n, sh] of [[0, 'rgba(0,0,0,.50)'], [1, 'rgba(0,0,0,.22)'], [2, 'rgba(255,255,255,.10)'], [3, 'rgba(0,0,0,.34)']]) { x.save(); x.rotate((n * Math.PI) / 2); x.beginPath(); x.moveTo(-E, -E); x.lineTo(E, -E); x.lineTo(Q, -Q); x.lineTo(-Q, -Q); x.closePath(); x.clip(); if (P.steel) x.drawImage(P.steel, 0, 0, P.steel.naturalWidth, P.steel.naturalHeight * 0.3, -E, -E, E * 2, JAMB); x.fillStyle = sh; x.fillRect(-E, -E, E * 2, JAMB); x.restore(); }
      x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 0.8; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.beginPath(); x.moveTo(u * E, v * E); x.lineTo(u * Q, v * Q); x.stroke(); } x.restore();
      rr(x, -E + 1.6, -E + 1.6, E * 2 - 3.2, E * 2 - 3.2, 6); x.strokeStyle = brassy(x, -E, -E, E, E); x.lineWidth = 3; x.stroke();
      x.save(); rr(x, -Q, -Q, Q * 2, Q * 2, 3); x.clip(); x.fillStyle = '#0d1410'; x.fillRect(-Q, -Q, Q * 2, Q * 2); const im = P.shelves || P.inside; if (im) x.drawImage(im, -Q, -Q, Q * 2, Q * 2);
      for (const [a, b, c, d] of [[-Q, 0, -Q + 34, 0], [Q, 0, Q - 34, 0], [0, -Q, 0, -Q + 34], [0, Q, 0, Q - 26]]) { const g = x.createLinearGradient(a, b, c, d); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(-Q, -Q, Q * 2, Q * 2); } x.restore();
      rr(x, -Q, -Q, Q * 2, Q * 2, 3); x.strokeStyle = '#e0bd72'; x.lineWidth = 1.2; x.stroke();
    });
    const lamp = (c) => T.layer(-9, -9, 9, 9, (x) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, 9); g.addColorStop(0, rgba(c, 0.75)); g.addColorStop(0.4, rgba(c, 0.26)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fillRect(-9, -9, 18, 18); circle(x, 2.3); x.fillStyle = rgba(c, 1); x.fill(); circle(x, 1.1, -0.5, -0.5); x.fillStyle = 'rgba(255,255,255,.9)'; x.fill(); }, 1.3);
    const leaf = document.createElement('canvas'); leaf.width = leaf.height = Math.ceil((E + 2) * 2 * R);
    return { door, rings, sheen, knob, mark, bolt, inside, mint: lamp(MINT), gold: lamp(GOLD), leaf, bell: P.bell || null, cash: P.cash || null, R };
  },
  draw(x, S, A) {
    const { t, blk, open } = S;
    if (open <= 0.001) { front(x, S, A); }
    else {
      x.save(); const z = 1 - 0.105 * open; x.scale(z, z);       // a step back from it, for the door to have room
      put(x, A.inside); shine(x, 0, 0, 170, GOLD, 0.30 * open + 0.06 * Math.sin(t * 5) * open);
      const d = A.leaf, y = d.getContext('2d'), R = A.R, th = SWING * open, c = Math.cos(th), s = Math.sin(th), N = 60, w = E * 2 + 4; y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, d.width, d.height); y.setTransform(R, 0, 0, R, (E + 2) * R, (E + 2) * R); front(y, S, A);
      const pt = (u, v, k = 0) => { const X = X0 - 2 + u * c + k * s, Z = u * s - k * c, q = DEEP / (DEEP - Z); return [X * q, v * q]; };
      // its shadow in the safe; its thick edge, turned steel, and the ends of the bolts
      const [a, b, e, f] = [pt(w, -E, 0), pt(w, -E, THICK), pt(w, E, THICK), pt(w, E, 0)], W = b[0] - a[0];
      x.save(); x.beginPath(); x.rect(-E, -E, E * 2, E * 2); x.clip(); const sh = x.createLinearGradient(b[0], 0, b[0] + 46 * s, 0); sh.addColorStop(0, `rgba(0,0,0,${0.75 * s})`); sh.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = sh; x.fillRect(b[0] - 1, -E, 48 * s + 1, E * 2); x.restore();
      if (W > 0.5) {
        const face = () => { x.beginPath(); for (const p of [a, b, e, f]) x.lineTo(p[0], p[1]); x.closePath(); }, g = x.createLinearGradient(a[0], 0, b[0], 0);
        for (const [q, k] of [[0, '#6b4a18'], [0.05, '#f7dfa0'], [0.11, '#c79a4b'], [0.13, '#1a211e'], [0.17, '#8c9b94'], [0.34, '#dbe6e0'], [0.47, '#8b9a92'], [0.485, '#1c2421'], [0.505, '#a9b8b0'], [0.7, '#77857e'], [0.86, '#46524c'], [0.93, '#d9b062'], [1, '#2a1c08']]) g.addColorStop(q, k);
        face(); x.fillStyle = g; x.fill(); x.save(); face(); x.clip(); const v = x.createLinearGradient(0, a[1], 0, f[1]); v.addColorStop(0, 'rgba(0,0,0,.42)'); v.addColorStop(0.22, 'rgba(0,0,0,0)'); v.addColorStop(0.72, 'rgba(0,0,0,.05)'); v.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = v; x.fillRect(a[0], a[1], W, f[1] - a[1]); x.restore();
        const r = 8.2, sq = Math.max(0.08, Math.min(1, W / THICK)); for (const h of [-104, -35, 35, 104]) {
          const p = pt(w, h, THICK * 0.5), q = pt(w + 8, h, THICK * 0.5); x.save(); x.translate(p[0], p[1]); x.scale(sq, 1); circle(x, r + 2.6); x.fillStyle = '#0c110f'; x.fill(); circle(x, r + 1.4); x.strokeStyle = '#d9b062'; x.lineWidth = 1.2; x.stroke(); x.restore();
          x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.lineCap = 'butt'; x.lineWidth = r * 1.96; x.strokeStyle = '#59655f'; x.stroke();
          x.save(); x.translate(q[0], q[1]); x.scale(sq, 1); const m = x.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r); m.addColorStop(0, '#ffffff'); m.addColorStop(0.35, '#ccd8d1'); m.addColorStop(0.8, '#73817a'); m.addColorStop(1, '#2d3733'); circle(x, r); x.fillStyle = m; x.fill(); x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = 0.7; x.stroke(); circle(x, r * 0.55); x.strokeStyle = 'rgba(20,28,24,.4)'; x.stroke(); x.restore();
        }
      }
      for (let i = 0; i < N; i++) { const u0 = (i / N) * w, u1 = u0 + w / N, p = pt(u0, -E - 2), q = pt(u1, -E - 2), m = pt((u0 + u1) / 2, -E - 2); if (q[0] > p[0]) x.drawImage(d, (i / N) * d.width, 0, d.width / N + 1, d.height, p[0], m[1], q[0] - p[0] + 0.7, -m[1] * 2); }
      const p = pt(0, -E - 2), q = pt(w, -E - 2); x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.lineTo(q[0], -q[1]); x.lineTo(p[0], -p[1]); x.closePath(); x.fillStyle = `rgba(2,8,5,${0.55 * s})`; x.fill(); x.restore();
    }
    // safes opened before: a bundle for each
    const n = Math.ceil(S.pile - 1e-6); if (n > 0 && A.cash) { const bx = -E + 4, by = E - 8; for (let i = 0; i < Math.min(n, 3); i++) { const late = i === n - 1 ? 1 - clamp(S.pile - (n - 1), 0, 1) : 0; x.save(); x.globalAlpha = 1 - late; x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 5 * A.R; x.drawImage(A.cash, bx + [0, 34, 17][i], by - [21, 21, 38][i] - late * 50, 36, 22.3); x.restore(); } if (n > 3) tag(x, `×${n}`, bx + 84, by - 9, { font: TXT, size: 11 }); }
  },
};
const lampAt = (i) => -Math.PI / 2 + ((i + 0.5) / 52) * TAU;
// the door as it is seen from the front
function front(x, S, A) {
  const { t, blk } = S; put(x, A.door); let next = 0; while (next < LOCK_COUNT && S.step(next) > 0.5) next++;
  // the lamps, up both sides from the foot
  for (let i = 0; i < 26; i++) { const p = (i + 0.5) / 26; let b = p < S.f ? 0.85 : 0, g = b && p + 1 / 26 >= S.f ? 1 : 0; for (const r of S.runs) { if (p > r.f) continue; const q = r.age - (0.14 + 0.36 * r.f) * (p / r.f); if (q < 0) continue; const e = Math.exp(-q / (r.best ? 0.55 : 0.2)); b = Math.max(b, e); if (r.best) g = Math.max(g, e); } if (blk > 0.4) { b = 1; g = S.calm ? 1 : 0.5 + 0.5 * Math.sin(t * 9 - p * 14); } if (b < 0.04) continue; for (const k of [25 - i, 26 + i]) { const a = lampAt(k), px = Math.cos(a) * LAMPS, py = Math.sin(a) * LAMPS; for (const [L, v] of [[A.mint, b * (1 - g)], [A.gold, b * g]]) if (v > 0.03) { x.globalAlpha = Math.min(1, v); x.drawImage(L.c, px - 9, py - 9, 18, 18); } } } x.globalAlpha = 1;
  // the light in the channel, the rings, the bolt in their notches
  const deep = (j) => (j < 0 ? 0 : S.step(j)), seed = rng(7 + S.won * 13);
  for (let j = 0; j < LOCK_COUNT; j++) {
    const o = EASE.io(deep(j)), dir = j % 2 ? -1 : 1, a0 = (0.9 + seed() * 4.4), free = norm(a0 + S.spin * dir * (0.55 + 0.13 * j)), a = free * (1 - o) * (j === next ? 1 - 0.72 * S.part(j) : 1), [ro, ri] = RINGS[j];
    if (o > 0.02) { x.fillStyle = `rgba(90,255,170,${0.85 * o})`; x.fillRect(-SLOT, -ro, SLOT * 2, ro - ri); shine(x, 0, -(ro + ri) / 2, 22, MINT, 0.6 * o); }
    x.save(); x.rotate(a); put(x, A.rings[j]); x.restore(); if (o > 0 && o < 1) { x.save(); x.globalAlpha = Math.sin(Math.PI * o) * 0.5; ringPath(x, RINGS[j]); x.fillStyle = '#eafff4'; x.fill(); x.restore(); }
  }
  put(x, A.sheen);
  let tip = -114; for (let j = 0; j < LOCK_COUNT; j++) { const o = clamp((S.step(j) - 0.55) / 0.45, 0, 1); if (o > 0) tip = mix(tip, -(j === LOCK_COUNT - 1 ? HUB + 0.5 : RINGS[j][1] - 0.5), EASE.drop(o)); } if (blk < 0) for (const r of S.runs) { const q = r.age / 0.34; if (q < 1) tip += Math.sin(q * Math.PI) * 5 * r.f; }
  x.save(); x.beginPath(); x.rect(-10, -E + 5, 20, E + 20); x.clip(); x.drawImage(A.bolt.c, A.bolt.x0, A.bolt.y0 + tip, A.bolt.w, A.bolt.h); x.restore();
  put(x, A.knob); x.save(); x.rotate(S.calm ? 0 : S.spin * 0.02); put(x, A.mark); x.restore(); if (blk > 0.3) shine(x, 0, 0, 60, MINT, 0.7 * clamp(1.6 - blk * 0.25, 0, 1));
  if (S.view.labels && S.net > 0) for (let j = 0; j < LOCK_COUNT; j++) { const on = S.step(j) > 0.5, last = j === LOCK_COUNT - 1; tag(x, S.diff(j), 0, (RINGS[j][0] + RINGS[j][1]) / 2 + (last ? 1.6 : 0), { font: TXT, size: Math.max(9.2, 8.8 * S.px), pad: 3.4, least: 26, r: 2, fill: 'rgba(3,10,7,.92)', line: on ? 'rgba(110,255,180,.9)' : last ? 'rgba(236,199,126,.95)' : 'rgba(226,204,164,.42)', ink: on ? '#b9ffd9' : last ? '#f6dc9a' : '#cfdcd4' }); }
  if (S.text.vault && S.view.labels) tag(x, `${S.text.vault} ${S.won + 1}`, 0, E - 7.5, { font: TXT, size: 9, pad: 7, fill: '#0b0f0d', line: '#d9b062', ink: '#f6dc9a' });
}
export const createSafe = stepScene(safe);
export const safePictures = { plate: '/vault/plate.webp?v=edf86052', steel: '/vault/steel.webp?v=0a3bd614', brass: '/vault/brass.webp?v=e5e64337', inside: '/vault/inside.webp?v=7285145a', cash: '/vault/cash.webp?v=a7539c0b' };
