// Pulse's Strike Mesh in LoneStrike Cash's own two looks, on the deck that carries the
// Steampunk theme's coils (components/steam/CoilDeck.js: how the pools stand, how it turns
// under a finger, the floors it grows by). Gavin: "Should we change the mesh up like we did
// for steam punk to something fitting?"
//
// Greenback: every pool is an engraved mine tower on a great seal of lathe-work, rails run
//   between them, its miners are lanterns; a share lights one and sends a banknote flying.
// The Vault: every pool is a bank safe (safe.js) on a marble floor, its miners are banker's
//   lamps; a share lights one and shoots a capsule of cash through a glass tube.
import { createDeck } from '../steam/CoilDeck.js';
import { rng, glow } from '../steam/spark.js';
import { SIZE, drawSafe, tallOf } from './safe.js';

const TAU = Math.PI * 2;
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

// ── pictures ─────────────────────────────────────────────────────────────────────────
function pictures(FILES) {
  const got = {};
  const pic = (k) => {
    if (!got[k]) { const im = new Image(); im.decoding = 'async'; im.src = FILES[k]; got[k] = im; }
    const im = got[k]; return im.complete && im.naturalWidth > 0 ? im : null;
  };
  // drawn again when they are there; returns how to stop waiting
  const wait = (fn) => { const w = Object.keys(FILES).filter((k) => !pic(k)).map((k) => got[k]); w.forEach((im) => im.addEventListener('load', fn)); return () => w.forEach((im) => im.removeEventListener('load', fn)); };
  return { pic, wait, ready: () => Object.keys(FILES).filter(pic).length };
}
// a drawing that is made once, when it is first needed
const once = (make) => { let v = null; return () => v || (v = make()); };

// the point and the direction at s on the pipe or the flight from one top to another
const curve = (P) => (s) => {
  const r = 1 - s, a = r * r * r, b = 3 * r * r * s, c = 3 * r * s * s, d = s * s * s, k = (q) => a * P[0][q] + b * P[1][q] + c * P[2][q] + d * P[3][q], m = (q) => 3 * r * r * (P[1][q] - P[0][q]) + 6 * r * s * (P[2][q] - P[1][q]) + 3 * s * s * (P[3][q] - P[2][q]);
  return [k(0), k(1), Math.atan2(m(1), m(0))];
};
const line = (c, f, s0, s1, n = 30) => { c.beginPath(); for (let i = 0; i <= n; i++) { const [x, y] = f(s0 + ((s1 - s0) * i) / n); if (i) c.lineTo(x, y); else c.moveTo(x, y); } };

// ── The Vault ────────────────────────────────────────────────────────────────────────
const VAULT = pictures({ cap: '/vault/capsule.webp', lamp: '/vault/lamp.webp', box: '/vault/box.webp', dial: '/vault/dial.webp', wheel: '/vault/wheel.webp' });
const BRASS = [[0, '#241704'], [0.18, '#7d5a22'], [0.4, '#f3d690'], [0.58, '#b98a3c'], [0.82, '#6d4a18'], [1, '#1c1204']];
const LIGHT = '190,255,206';

// the bank's floor from straight above: black and green marble with a sunburst of brass laid into it
const bankFloor = once(() => {
  const S = 1280, R = S / 2 - 3, cv = canvasOf(S, S), c = cv.getContext('2d'), r = rng(41);
  c.translate(S / 2, S / 2); c.save(); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip();
  const wedge = (r0, r1, a0, a1) => { c.beginPath(); c.arc(0, 0, r1, a0, a1); c.arc(0, 0, r0, a1, a0, true); c.closePath(); };
  c.fillStyle = '#0a120f'; c.fillRect(-R, -R, S, S);
  const N = 24;
  for (let i = 0; i < N; i++) {
    const a = (i * TAU) / N, b = a + TAU / N;
    wedge(R * 0.335, R * 0.79, a, b); c.fillStyle = i % 2 ? '#0c1512' : '#183b2c'; c.fill();
    wedge(R * 0.8, R * 0.945, a, b); c.fillStyle = i % 2 ? '#143226' : '#0a1310'; c.fill();
  }
  c.beginPath(); c.arc(0, 0, R * 0.32, 0, TAU); c.fillStyle = '#122e23'; c.fill();
  // its veins
  c.lineJoin = 'round';
  for (let i = 0; i < 150; i++) {
    let x = (r() * 2 - 1) * R, y = (r() * 2 - 1) * R, d = r() * TAU; const n = 5 + Math.floor(r() * 14), pale = r() < 0.16;
    c.beginPath(); c.moveTo(x, y); for (let k = 0; k < n; k++) { d += (r() - 0.5) * 1.1; const l = 9 + r() * 26; x += Math.cos(d) * l; y += Math.sin(d) * l; c.lineTo(x, y); }
    c.strokeStyle = pale ? `rgba(214,236,222,${0.16 + 0.16 * r()})` : `rgba(140,190,164,${0.05 + 0.08 * r()})`; c.lineWidth = pale ? 0.8 + r() * 1.3 : 1.5 + r() * 5; c.stroke();
  }
  // the brass
  const sheen = () => { const g = c.createLinearGradient(-R, -R, R, R); for (const [q, v] of [[0, '#fbe6ae'], [0.22, '#c99a48'], [0.4, '#f2d48c'], [0.6, '#a87a30'], [0.78, '#eccb80'], [1, '#8a6326']]) g.addColorStop(q, v); return g; };
  const brass = sheen(), cut = 'rgba(0,0,0,.55)';
  const rays = (n, r0, r1, w0, w1, turn = 0) => { for (let i = 0; i < n; i++) { c.save(); c.rotate(turn + (i * TAU) / n); c.beginPath(); c.moveTo(r0, -w0); c.lineTo(r1, -w1); c.lineTo(r1, w1); c.lineTo(r0, w0); c.closePath(); c.fillStyle = brass; c.fill(); c.strokeStyle = cut; c.lineWidth = 1; c.stroke(); c.restore(); } };
  rays(N, R * 0.335, R * 0.79, 2.4, 2.4); rays(N, R * 0.8, R * 0.945, 2.2, 2.2);
  rays(N / 2, R * 0.34, R * 0.72, 9.5, 0.4, TAU / N / 2); rays(N / 2, R * 0.34, R * 0.6, 6, 0.4, (TAU / N) * 1.5);
  rays(16, R * 0.06, R * 0.31, 9, 0.3); rays(16, R * 0.06, R * 0.22, 6, 0.3, TAU / 32);
  // fans along the rim
  for (let i = 0; i < N; i++) { const a = ((i + 0.5) * TAU) / N; c.save(); c.rotate(a); c.translate(R * 0.803, 0); c.strokeStyle = brass; for (const q of [0.042, 0.075, 0.108]) { c.lineWidth = 3; c.beginPath(); c.arc(0, 0, R * q, -1.32, 1.32); c.stroke(); } c.restore(); }
  for (const [q, w] of [[0.325, 9], [0.795, 8], [0.055, 6]]) { c.beginPath(); c.arc(0, 0, R * q, 0, TAU); c.strokeStyle = cut; c.lineWidth = w + 2.4; c.stroke(); c.strokeStyle = brass; c.lineWidth = w; c.stroke(); }
  c.beginPath(); c.arc(0, 0, R * 0.05, 0, TAU); c.fillStyle = brass; c.fill();
  c.restore();
  c.beginPath(); c.arc(0, 0, R * 0.973, 0, TAU); c.strokeStyle = '#1a1003'; c.lineWidth = R * 0.056; c.stroke(); c.strokeStyle = brass; c.lineWidth = R * 0.049; c.stroke();
  c.beginPath(); c.arc(0, 0, R * 0.973, 0, TAU); c.strokeStyle = 'rgba(60,36,6,.55)'; c.lineWidth = 1.6; c.stroke();
  return cv;
});
// the brass ring a safe stands in, with its shadow
const footRing = once(() => {
  const cv = canvasOf(240, 240), c = cv.getContext('2d'); c.translate(120, 120);
  const g = c.createRadialGradient(0, 8, 50, 0, 8, 118); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(0.7, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 8, 118, 0, TAU); c.fill();
  const b = c.createLinearGradient(-90, -90, 90, 90); b.addColorStop(0, '#fbe6ae'); b.addColorStop(0.45, '#a87a30'); b.addColorStop(0.7, '#e9c67a'); b.addColorStop(1, '#6d4a18');
  c.beginPath(); c.arc(0, 0, 88, 0, TAU); c.fillStyle = '#0c1512'; c.fill(); c.lineWidth = 11; c.strokeStyle = '#1a1003'; c.stroke(); c.lineWidth = 8; c.strokeStyle = b; c.stroke();
  return cv;
});
// a banker's lamp out, and as the point of light it is from afar
const lampOut = () => { const im = VAULT.pic('lamp'); return im ? darkLamp() : null; };
const darkLamp = once(() => { const im = VAULT.pic('lamp'), cv = canvasOf(im.naturalWidth, im.naturalHeight), c = cv.getContext('2d'); c.drawImage(im, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(3,12,8,.5)'; c.fillRect(0, 0, cv.width, cv.height); return cv; });
const farLight = (rgb) => once(() => { const cv = canvasOf(24, 24), c = cv.getContext('2d'), g = c.createRadialGradient(12, 12, 0, 12, 12, 12); g.addColorStop(0, 'rgba(250,255,246,.95)'); g.addColorStop(0.24, `rgba(${rgb},.85)`); g.addColorStop(0.52, `rgba(${rgb},.24)`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(0, 0, 24, 24); return cv; });
const lampDot = farLight(LIGHT);
// how large a safe is drawn: a little smaller when there are many
const FEW = 1, MANY = 0.88, FLAT = Math.cos(0.43), scaleOf = (E) => (E.floors.length > 1 ? MANY : FEW);
const tall = (S) => [tallOf(S) * FEW * FLAT, tallOf(S) * MANY * FLAT];

const BANK = {
  ready: VAULT.ready,
  // how much room one takes on the screen, from its foot to the end of its pipe
  tower: {
    own: { w: SIZE.own.w * 1.25, h: tallOf(SIZE.own), foot: 1, top: 0 }, other: { w: SIZE.other.w * 1.25, h: tallOf(SIZE.other), foot: 1, top: 0 }, high: { own: tall(SIZE.own), other: tall(SIZE.other) },
    // yours of steel, a little turned; the others' of green and black enamel, their doors outward
    draw(E, p, B, t, hot) { drawSafe(E, p, p.own ? SIZE.own : SIZE.other, scaleOf(E), p.own ? 0 : 1 + (p.i % 2), p.own ? Math.PI / 2 - 0.42 : p.a, hot, VAULT.pic, glow, LIGHT); },
    hot(E, p, B, hot) { BANK.tower.draw(E, p, B, 0, hot); },
  },
  miner: {
    high: { own: 0.36, other: 0.27 },
    draw(E, p, b, t, on) {
      const c = E.ctx, f = E.at(b.x, b.z, b.y), h = b.h * E.unit() * E.near(f.z) * (0.4 + 0.6 * E.cs.up), w = h * (360 / 445), gx = f.x, gy = f.y - h * 0.8;
      if (E.away(gx - h, gy - h, 2 * h, 2.4 * h)) return;
      const im = VAULT.pic('lamp'), off = lampOut();
      if (h > 6 && im) {
        c.drawImage(E.sized(off, h * E.D), f.x - w / 2, f.y - h * 0.97, w, h);
        if (on > 0) { c.globalAlpha = Math.sqrt(on); c.drawImage(E.sized(im, h * E.D), f.x - w / 2, f.y - h * 0.97, w, h); c.globalAlpha = 1; }
      }
      const afar = h > 6 && im ? E.clamp((26 - h) / 20, 0, 1) : 1, q = Math.max(1.5, h * 0.5);
      if (afar > 0 && !on) { c.globalAlpha = afar; c.drawImage(lampDot(), gx - q, gy - q, 2 * q, 2 * q); c.globalAlpha = 1; }
      c.globalCompositeOperation = 'lighter';
      if (!E.resting && h > 9) glow(c, gx, gy + h * 0.05, h * 0.42, LIGHT, 0.16);
      if (on > 0) {
        const e = on * on;
        glow(c, gx, gy + h * 0.06, h * (0.62 + 0.4 * e), LIGHT, 0.75 * e); glow(c, gx, gy + h * 0.1, h * 0.3, '255,252,226', 0.9 * e);
        c.save(); c.translate(f.x, f.y - h * 0.04); c.scale(1, E.cs.p); glow(c, 0, 0, h * 1.15, '255,236,170', 0.42 * e); c.restore();
      }
      c.globalCompositeOperation = 'source-over';
    },
  },
  floor(E, F, last) {
    const c = E.ctx, u = E.unit(), o = E.at(0, 0, F.y), R = F.R * u, T = last ? Math.max(5, 0.13 * u) : E.tall * u * E.cs.h, r = R * 0.99, p = E.cs.p;
    if (E.away(o.x - R * 1.2, o.y - R * 1.2 * p, R * 2.4, R * 2.4 * p + T * 2)) return;
    c.save(); c.translate(o.x, o.y + T * (last ? 1.8 : 1)); c.scale(1, p); const sh = c.createRadialGradient(0, 0, R * 0.7, 0, 0, R * 1.14); sh.addColorStop(0, 'rgba(0,0,0,.7)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = sh; c.beginPath(); c.arc(0, 0, R * 1.14, 0, TAU); c.fill(); c.restore();
    const wall = (y0, y1, cols) => { const g = c.createLinearGradient(o.x - r, 0, o.x + r, 0); cols.forEach(([q, v]) => g.addColorStop(q, v)); c.fillStyle = g; c.beginPath(); c.ellipse(o.x, o.y + y1, r, r * p, 0, 0, Math.PI); c.lineTo(o.x - r, o.y + y0); c.ellipse(o.x, o.y + y0, r, r * p, 0, Math.PI, 0, true); c.closePath(); c.fill(); };
    wall(0, T, BRASS);
    if (last) wall(T * 0.42, T * 0.8, [[0, '#050a08'], [0.4, '#33463d'], [1, '#050a08']]);
    else {
      // a wall of deposit boxes between two bands of brass
      const b = Math.max(2, 0.07 * u), h = T - 2 * b; wall(b, T - b, [[0, '#0b110e'], [0.25, '#59655f'], [0.42, '#8f9c95'], [0.62, '#4d5953'], [1, '#080d0b']]);
      const rows = Math.max(1, Math.round(h / (0.3 * u))), bh = h / rows, m = Math.max(12, Math.round((F.R * TAU * u) / bh)), im = VAULT.pic('box'), small = im && E.sized(im, bh * E.D);
      for (let k = 0; k < m; k++) {
        const a = E.yaw + ((k + 0.5) * TAU) / m, z = Math.sin(a), w = ((TAU / m) * r * z); if (z < 0.06 || w < 1) continue;
        const x = o.x + Math.cos(a) * r, y = o.y + b + z * r * p;
        if (E.away(x - w, y, 2 * w, h)) continue;
        for (let q = 0; q < rows; q++) { if (small && w > 3) c.drawImage(small, x - w * 0.47, y + q * bh + bh * 0.04, w * 0.94, bh * 0.92); else { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x - w * 0.5, y + q * bh, 1, bh); } }
        c.fillStyle = `rgba(2,8,5,${(0.62 * (1 - z) + 0.12).toFixed(2)})`; c.fillRect(x - w * 0.52, y, w * 1.04, h);
      }
      for (const [y, w] of [[b * 0.5, b], [T - b * 0.5, b]]) { c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = w + 1.5; c.beginPath(); c.ellipse(o.x, o.y + y, r, r * p, 0, 0.02, Math.PI - 0.02); c.stroke(); const g = c.createLinearGradient(o.x - r, 0, o.x + r, 0); BRASS.forEach(([q, v]) => g.addColorStop(q, v)); c.strokeStyle = g; c.lineWidth = w; c.stroke(); }
    }
    E.flat(0, 0, F.y, 0, () => { const im = E.sized(bankFloor(), R * 2 * E.D); c.drawImage(im, -R, -R, 2 * R, 2 * R); });
    // it is polished: the light of the hall lies on it
    c.save(); c.translate(o.x, o.y); c.scale(1, p); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip(); const g = c.createRadialGradient(-R * 0.25, -R * 0.55, 0, -R * 0.25, -R * 0.55, R * 1.05); g.addColorStop(0, 'rgba(225,255,238,.20)'); g.addColorStop(0.5, 'rgba(225,255,238,.05)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); c.fillStyle = g; c.fillRect(-R, -R, 2 * R, 2 * R); c.restore();
  },
  // a brass pipe along the floor: from your safe to the first circle's, from the wall above to the others'
  way(E, p) {
    const c = E.ctx, u = E.unit(), f = E.at(p.x, p.z, p.y), w = Math.max(1.1, 0.062 * u), s = (p.f === 1 ? 0.5 : E.floors[p.f - 2].R - 0.02) * u, t = (p.r - 0.32) * u;
    if (t <= s || E.away(f.x - 1.2 * u, f.y - 1.2 * u, 2.4 * u, 2.4 * u)) return;
    E.flat(0, 0, p.y, p.a, () => {
      for (const [v, lw, dy] of [['rgba(0,0,0,.55)', w * 1.5, w * 0.55], ['#2a1c08', w * 1.25, 0], ['#a87a30', w * 0.92, 0], ['#f6dc9a', w * 0.26, -w * 0.18]]) { c.strokeStyle = v; c.lineWidth = lw; c.beginPath(); c.moveTo(s, dy); c.lineTo(t, dy); c.stroke(); }
      if (u > 26) for (const q of [s + w * 0.9, (s + t) / 2, t - w * 0.9]) { c.fillStyle = '#2a1c08'; c.fillRect(q - w * 0.62, -w * 0.95, w * 1.24, w * 1.9); c.fillStyle = '#d9b266'; c.fillRect(q - w * 0.45, -w * 0.8, w * 0.9, w * 1.6); }
    });
  },
  // what lies on a floor under the pools ps: their rings, the light of a landing, the light that runs from a lamp to its safe
  under(E, ps, t, runs) {
    const c = E.ctx, u = E.unit(), ring = footRing();
    for (const p of ps) {
      E.flat(p.x, p.z, p.y, 0, () => { const R = (p.own ? 0.62 : 0.4) * u * scaleOf(E), k = R / 88; c.drawImage(E.sized(ring, 240 * k * E.D), -120 * k, -120 * k, 240 * k, 240 * k); });
    }
    c.globalCompositeOperation = 'lighter';
    for (const p of ps) { const hot = E.resting ? 0 : E.clamp(1 - (t - p.hot) / 420, 0, 1); if (hot > 0) { const f = E.at(p.x, p.z, p.y); c.save(); c.translate(f.x, f.y); c.scale(1, E.cs.p); glow(c, 0, 0, 1.1 * u, LIGHT, 0.26 * hot); c.restore(); } }
    for (const r of runs) { const q = (t - r.t) / 190, p = E.pools[r.i]; if (q < 0 || q >= 1 || !ps.includes(p)) continue; const a = E.at(r.b.x, r.b.z, r.b.y), b = E.at(p.x, p.z, p.y); glow(c, a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q, 0.12 * u, LIGHT, 0.95); }
    c.globalCompositeOperation = 'source-over';
  },
  // the capsule: a glass tube rises from the pipe of one safe and comes down on the other's
  strike: {
    long: 1150, lands: 0.8,
    draw(E, b, q, A, B) {
      const c = E.ctx, u = E.clamp(E.unit(), 26, 170), from = A.top, to = B ? B.top : { x: from.x + Math.cos(b.a) * 0.7 * u, y: from.y - 1.7 * u }, d = Math.hypot(to.x - from.x, to.y - from.y), up = Math.min(from.y - 6, 0.42 * u + d * 0.42), w = 0.13 * u;
      const f = curve([[from.x, from.y], [from.x, from.y - up], [to.x, to.y - (B ? up : 0)], [to.x, to.y]]), grown = E.ease(E.clamp(q / 0.2, 0, 1)), gone = q > 0.84 ? 1 - (q - 0.84) / 0.16 : 1, s = E.ease(E.clamp((q - 0.12) / 0.7, 0, 1));
      if (d < 4) return;
      c.save(); c.globalAlpha = gone; c.lineCap = 'butt'; c.lineJoin = 'round';
      line(c, f, 0, grown, 40);
      for (const [v, lw] of [['rgba(4,14,9,.42)', w * 1.32], ['rgba(196,255,224,.50)', w * 1.12], ['rgba(16,42,31,.80)', w * 0.86], ['rgba(170,255,210,.16)', w * 0.86]]) { c.strokeStyle = v; c.lineWidth = lw; c.stroke(); }
      // the shine along the glass
      c.beginPath(); for (let i = 0; i <= 40; i++) { const [x, y, a] = f((grown * i) / 40), o = -w * 0.24 * (Math.cos(a) >= 0 ? 1 : -1), X = x - Math.sin(a) * o, Y = y + Math.cos(a) * o; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); } c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = w * 0.12; c.stroke();
      const collar = (at) => { const [x, y, a] = f(at); c.save(); c.translate(x, y); c.rotate(a); const g = c.createLinearGradient(0, -w * 0.8, 0, w * 0.8); g.addColorStop(0, '#6d4a18'); g.addColorStop(0.35, '#f6dc9a'); g.addColorStop(1, '#4a300c'); c.fillStyle = g; c.strokeStyle = '#1c1204'; c.lineWidth = Math.max(0.5, w * 0.06); c.beginPath(); c.rect(-w * 0.26, -w * 0.78, w * 0.52, w * 1.56); c.fill(); c.stroke(); c.restore(); };
      collar(0.02); if (grown > 0.5) collar(0.5); if (grown > 0.99) collar(0.98);
      if (s > 0 && s < 1) {
        const l = 0.36 * u, h = 0.15 * u, [x, y, a] = f(s), im = VAULT.pic('cap');
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 5; i++) { const s0 = Math.max(0, s - 0.034 * (i + 1)), s1 = Math.max(0, s - 0.034 * i); if (s1 <= s0) break; line(c, f, s0, s1, 4); c.strokeStyle = `rgba(${LIGHT},${0.5 * (1 - i / 5)})`; c.lineWidth = w * (0.8 - i * 0.1); c.stroke(); }
        glow(c, x, y, 0.3 * u, LIGHT, 0.55); c.globalCompositeOperation = 'source-over';
        c.save(); c.translate(x, y); c.rotate(a);
        if (im) c.drawImage(E.sized(im, h * 1.35 * E.D), -l / 2, -(l * im.naturalHeight) / im.naturalWidth / 2, l, (l * im.naturalHeight) / im.naturalWidth);
        else { c.fillStyle = '#7fbf8e'; c.fillRect(-l * 0.36, -h * 0.4, l * 0.72, h * 0.8); c.fillStyle = '#e3b75f'; c.fillRect(-l / 2, -h / 2, l * 0.18, h); c.fillRect(l * 0.32, -h / 2, l * 0.18, h); }
        c.restore();
      }
      c.restore();
    },
  },
};

// ── Greenback ────────────────────────────────────────────────────────────────────────
const NOTE = pictures({ tower: '/note/tower.webp', tower2: '/note/tower2.webp', lantern: '/note/lantern.webp', bill: '/cash-bill.png' });
const INK = '18,58,43', RED = '165,52,31', PAPER = '#e9f0de';

// lathe-work on a canvas: k waves of n petals between the radii r0 and r1
const lathe = (c, r0, r1, n, k, harm = 0) => {
  const m = Math.max(120, n * 12);
  for (let j = 0; j < k; j++) { c.beginPath(); for (let i = 0; i <= m; i++) { const t = (i / m) * TAU, p = (TAU * j) / k, w = (Math.cos(n * t + p) + harm * Math.cos(2 * n * t + 2 * p)) / (1 + harm), r = (r0 + r1) / 2 + ((r1 - r0) / 2) * w; if (i) c.lineTo(r * Math.cos(t), r * Math.sin(t)); else c.moveTo(r, 0); } c.stroke(); }
};
// the great seal the towers stand on, from straight above
const seal = once(() => {
  const S = 1280, R = S / 2 - 3, cv = canvasOf(S, S), c = cv.getContext('2d'); c.translate(S / 2, S / 2);
  c.fillStyle = PAPER; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
  c.fillStyle = `rgb(${INK})`; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.arc(0, 0, R * 0.872, 0, TAU, true); c.fill();
  c.strokeStyle = 'rgba(226,235,216,.92)'; c.lineWidth = 2.1; lathe(c, R * 0.884, R * 0.985, 72, 5);
  const ink = (a, w) => { c.strokeStyle = `rgba(${INK},${a})`; c.lineWidth = w; };
  ink(1, 3); for (const q of [0.862, 0.852, 0.335, 0.322]) { c.beginPath(); c.arc(0, 0, R * q, 0, TAU); c.stroke(); }
  ink(0.44, 1.35); lathe(c, R * 0.63, R * 0.845, 36, 9); ink(0.33, 1.25); lathe(c, R * 0.34, R * 0.66, 24, 11, 0.25); ink(0.5, 1.3); lathe(c, R * 0.06, R * 0.31, 14, 10);
  return cv;
});
const inkDot = once(() => { const cv = canvasOf(20, 20), c = cv.getContext('2d'); c.fillStyle = `rgb(${INK})`; c.beginPath(); c.arc(10, 10, 6.4, 0, TAU); c.fill(); c.strokeStyle = PAPER; c.lineWidth = 2; c.stroke(); return cv; });
// rays of ink round something that lights up, as an engraver draws light
const rays = (c, x, y, r0, r1, n, rgb, a, turn = 0, w = 1) => { c.strokeStyle = `rgba(${rgb},${a})`; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < n; i++) { const t = turn + (i * TAU) / n, k = i % 2 ? 0.72 : 1; c.moveTo(x + Math.cos(t) * r0, y + Math.sin(t) * r0); c.lineTo(x + Math.cos(t) * (r0 + (r1 - r0) * k), y + Math.sin(t) * (r0 + (r1 - r0) * k)); } c.stroke(); };
const derrick = (c, B) => { c.strokeStyle = `rgb(${INK})`; c.lineWidth = Math.max(1, B.w * 0.03); const x = B.foot.x, y = B.foot.y, t = B.y + B.h * 0.2, w = B.w * 0.36; c.beginPath(); for (const s of [-1, 1]) { c.moveTo(x + s * w, y); c.lineTo(x + s * w * 0.3, t); } for (let i = 0; i < 4; i++) { const q = i / 4, a = w * (1 - 0.7 * q), b = w * (1 - 0.7 * (q + 0.25)), y0 = y + (t - y) * q, y1 = y + (t - y) * (q + 0.25); c.moveTo(x - a, y0); c.lineTo(x + b, y1); c.moveTo(x + a, y0); c.lineTo(x - b, y1); } c.stroke(); c.beginPath(); c.arc(x, t, B.w * 0.18, 0, TAU); c.fillStyle = PAPER; c.fill(); c.stroke(); };

const MINE = {
  ready: NOTE.ready,
  tower: {
    own: { w: 620, h: 734, foot: 0.846, top: 0.135 }, other: { w: 480, h: 595, foot: 0.838, top: 0.15 }, high: { own: [1.62, 1.42], other: [1.06, 0.96] },
    draw(E, p, B, t, hot) {
      const c = E.ctx, im = NOTE.pic(p.own ? 'tower' : 'tower2');
      if (hot > 0) MINE.tower.hot(E, p, B, hot);
      if (im) c.drawImage(E.sized(im, B.h * E.D), B.x, B.y, B.w, B.h); else derrick(c, B);
    },
    hot(E, p, B, hot) { const u = E.unit(); rays(E.ctx, B.top.x, B.top.y, B.w * 0.3, B.w * (0.44 + 0.34 * (1 - hot)), 28, RED, 0.85 * hot, p.i, Math.max(0.8, u * 0.013)); },
  },
  miner: {
    high: { own: 0.36, other: 0.28 },
    draw(E, p, b, t, on) {
      const c = E.ctx, u = E.unit(), f = E.at(b.x, b.z, b.y), h = b.h * u * E.near(f.z) * (0.4 + 0.6 * E.cs.up), im = NOTE.pic('lantern'), w = im ? (h * im.naturalWidth) / im.naturalHeight : h * 0.6, gx = f.x, gy = f.y - h * 0.4;
      if (E.away(gx - h, gy - h, 2 * h, 2.4 * h)) return;
      if (on > 0) { const e = on; c.globalAlpha = e; c.fillStyle = 'rgba(255,214,120,.75)'; c.beginPath(); c.arc(gx, gy, Math.max(2.4, h * 0.42), 0, TAU); c.fill(); c.globalAlpha = 1; rays(c, gx, gy, Math.max(3, h * 0.48), Math.max(5.5, h * (0.72 + 0.3 * (1 - on))), 18, RED, 0.9 * e, 0, Math.max(0.7, h * 0.03)); }
      if (im && h > 7) c.drawImage(E.sized(im, h * E.D), f.x - w / 2, f.y - h * 0.97, w, h);
      else { const q = Math.max(1.3, h * 0.3); c.drawImage(inkDot(), gx - q, gy - q, 2 * q, 2 * q); if (on > 0) { c.fillStyle = `rgba(${RED},${on})`; c.beginPath(); c.arc(gx, gy, q * 0.8, 0, TAU); c.fill(); } }
    },
  },
  floor(E, F, last) {
    const c = E.ctx, u = E.unit(), o = E.at(0, 0, F.y), R = F.R * u, T = last ? Math.max(6, 0.15 * u) : E.tall * u * E.cs.h, r = R * 0.995, p = E.cs.p;
    if (E.away(o.x - R * 1.2, o.y - R * 1.2 * p, R * 2.4, R * 2.4 * p + T * 2)) return;
    // its shadow, in strokes
    if (last) { c.strokeStyle = `rgba(${INK},.5)`; c.lineWidth = Math.max(0.6, u * 0.008); c.beginPath(); for (let i = 0; i < 9; i++) { const y = o.y + T + R * p * (0.72 + i * 0.045), q = 1 - ((y - o.y - T) / (R * p * 1.12)) ** 2; if (q <= 0) continue; const w = R * Math.sqrt(q) * 1.04; c.moveTo(o.x - w, y); c.lineTo(o.x + w, y); } c.stroke(); }
    // its rim, milled like a coin's: strokes that crowd towards the sides are its shade
    const path = (y0, y1) => { c.beginPath(); c.ellipse(o.x, o.y + y1, r, r * p, 0, 0, Math.PI); c.lineTo(o.x - r, o.y + y0); c.ellipse(o.x, o.y + y0, r, r * p, 0, Math.PI, 0, true); c.closePath(); };
    path(0, T); c.fillStyle = PAPER; c.fill();
    const m = Math.min(260, Math.max(60, Math.round((R * TAU) / (last ? 4.2 : 5.4)))), e = last ? 0 : Math.min(T * 0.1, 0.09 * u); c.strokeStyle = `rgba(${INK},.86)`; c.lineWidth = Math.max(0.6, u * 0.011); c.beginPath();
    for (let k = 0; k < m; k++) { const a = E.yaw + (k * TAU) / m, z = Math.sin(a); if (z < 0.02) continue; const x = o.x + Math.cos(a) * r, y = o.y + z * r * p; c.moveTo(x, y + e * 1.7); c.lineTo(x, y + T - e * 1.7); } c.stroke();
    c.lineWidth = Math.max(0.9, u * 0.016); c.strokeStyle = `rgb(${INK})`; for (const y of last ? [T] : [e, e * 1.7, T - e * 1.7, T - e, T]) { c.beginPath(); c.ellipse(o.x, o.y + y, r, r * p, 0, 0, Math.PI); c.stroke(); }
    c.beginPath(); c.moveTo(o.x - r, o.y); c.lineTo(o.x - r, o.y + T); c.moveTo(o.x + r, o.y); c.lineTo(o.x + r, o.y + T); c.stroke();
    E.flat(0, 0, F.y, 0, () => { c.drawImage(E.sized(seal(), R * 2 * E.D), -R, -R, 2 * R, 2 * R); });
  },
  // rails: from your mine to the first circle's, from the wall above to the others'
  way(E, p) {
    const c = E.ctx, u = E.unit(), f = E.at(p.x, p.z, p.y), g = 0.05 * u, s = (p.f === 1 ? 0.44 : E.floors[p.f - 2].R - 0.02) * u, t = (p.r - 0.3) * u;
    if (t <= s || E.away(f.x - 1.2 * u, f.y - 1.2 * u, 2.4 * u, 2.4 * u)) return;
    E.flat(0, 0, p.y, p.a, () => {
      c.fillStyle = PAPER; c.fillRect(s, -g * 1.75, t - s, g * 3.5);
      c.strokeStyle = `rgba(${INK},.92)`; c.lineCap = 'butt';
      if (u > 16) { c.lineWidth = Math.max(0.8, 0.026 * u); c.beginPath(); for (let x = s + g * 0.6; x < t; x += 0.085 * u) { c.moveTo(x, -g * 1.6); c.lineTo(x, g * 1.6); } c.stroke(); }
      for (const [v, w] of [[PAPER, 0.034 * u], [`rgb(${INK})`, 0.018 * u]]) { c.strokeStyle = v; c.lineWidth = Math.max(0.6, w); c.beginPath(); for (const y of [-g, g]) { c.moveTo(s, y); c.lineTo(t, y); } c.stroke(); }
    });
  },
  under(E, ps, t, runs) {
    const c = E.ctx, u = E.unit();
    for (const p of ps) E.flat(p.x, p.z, p.y, 0, () => {
      const R = (p.own ? 0.52 : 0.38) * u; c.fillStyle = PAPER; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill(); c.strokeStyle = `rgb(${INK})`; c.lineWidth = Math.max(0.8, 0.02 * u); c.stroke(); c.lineWidth = Math.max(0.5, 0.009 * u); c.beginPath(); c.arc(0, 0, R * 0.9, 0, TAU); c.stroke();
      if (u > 22) { c.strokeStyle = `rgba(${INK},.55)`; c.beginPath(); const n = p.own ? 60 : 44; for (let i = 0; i < n; i++) { const a = (i * TAU) / n; c.moveTo(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9); c.lineTo(Math.cos(a) * R, Math.sin(a) * R); } c.stroke(); }
    });
    for (const r of runs) { const q = (t - r.t) / 190, p = E.pools[r.i]; if (q < 0 || q >= 1 || !ps.includes(p)) continue; const a = E.at(r.b.x, r.b.z, r.b.y), b = E.at(p.x, p.z, p.y); c.fillStyle = `rgb(${RED})`; c.beginPath(); c.arc(a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q, Math.max(1.6, 0.034 * u), 0, TAU); c.fill(); }
  },
  // a banknote flies from one mine to another, with a dotted line behind it
  strike: {
    long: 1350, lands: 0.92,
    draw(E, b, q, A, B, t) {
      const c = E.ctx, u = E.clamp(E.unit(), 28, 170), from = A.top, to = B ? B.top : { x: from.x + Math.cos(b.a) * 1.1 * u, y: from.y - 1.4 * u }, d = Math.hypot(to.x - from.x, to.y - from.y), up = Math.min(from.y, 0.3 * u + d * 0.34), f = curve([[from.x, from.y], [from.x + (to.x - from.x) * 0.2, from.y - up], [to.x - (to.x - from.x) * 0.2, to.y - (B ? up : 0)], [to.x, to.y]]);
      const s = E.ease(E.clamp(q / 0.92, 0, 1)), fade = q > 0.92 ? 1 - (q - 0.92) / 0.08 : 1, n = Math.max(6, Math.round(d / (0.1 * u)));
      if (d < 4) return;
      c.fillStyle = `rgba(${INK},${0.75 * fade})`; for (let i = 1; i <= n * s; i++) { const [x, y] = f(i / n); c.beginPath(); c.arc(x, y, Math.max(0.7, 0.012 * u), 0, TAU); c.fill(); }
      if (s >= 1 && B) return;
      // it turns over as it goes
      const [x, y, a] = f(s), im = NOTE.pic('bill'), w = 0.52 * u, h = w * 0.5, flip = Math.cos(s * 9 + b.seed), lean = Math.sin(s * 7 + b.seed) * 0.34, k = 0.35 + 0.65 * Math.abs(flip);
      c.save(); c.globalAlpha = B ? 1 : 1 - E.clamp((s - 0.7) / 0.3, 0, 1); c.translate(x, y); c.rotate((Math.cos(a) < 0 ? a + Math.PI : a) * 0.5 + lean); c.transform(1, 0, 0.18 * flip, k, 0, 0);
      if (im) { c.fillStyle = PAPER; c.fillRect(-w * 0.49, -h * 0.47, w * 0.98, h * 0.94); c.drawImage(E.sized(im, h * E.D), -w / 2, -h / 2, w, h); }
      else { c.fillStyle = '#7fbf8e'; c.fillRect(-w / 2, -h / 2, w, h); }
      c.strokeStyle = `rgb(${INK})`; c.lineWidth = Math.max(0.7, 0.012 * u); c.strokeRect(-w / 2, -h / 2, w, h); c.restore();
    },
  },
};

export const createBankDeck = (canvas) => createDeck(canvas, BANK);
export const createMineDeck = (canvas) => createDeck(canvas, MINE);
export const whenBankPainted = VAULT.wait;
export const whenMinePainted = NOTE.wait;
