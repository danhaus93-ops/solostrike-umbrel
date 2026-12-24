// Pulse's Strike Mesh in LoneStrike Cash's own two looks, on the deck that carries the
// Steampunk theme's coils (components/steam/CoilDeck.js: how the pools stand, how it turns
// under a finger, the floors it grows by). Gavin: "Should we change the mesh up like we did
// for steam punk to something fitting?" and "Maybe have the central pool a bank? and the
// pools/vaults tube into it?" So yours is a bank in the middle (bank.js), and
//
// in The Vault every other pool is a safe (safe.js) with a glass tube into the bank (tubes.js),
//   its miners are banker's lamps; a share lights one and sends a capsule of cash through;
// in Greenback every other pool is a stack of notes (stack.js), its miners are lanterns; a
//   share lights one and a note flies from the stack into the bank.
//
// It is a picture of who is mining, not of money moving: the card says so under it.
import { createDeck } from '../steam/CoilDeck.js';
import { rng, glow } from '../steam/spark.js';
import { SIZE, drawSafe, mouthLight, tallOf } from './safe.js';
import { BANK_H, FOOT, HOUSE_H, bankDrum, bankPorts, drawBank, drawHouse } from './bank.js';
import { OVER, drawCapsule, drawTube, route } from './tubes.js';
import { once as onceFor } from './solid.js';
import { STACK, drawNote, drawStack, layersOf, useGlyph } from './stack.js';
import { PRESS, createWorks } from './press.js';
import { CASINO, createCasino } from './casino.js';
import { DOOR, FRONT_JADE, ORB, RUINS, BIG as GREAT, createRuins } from './ruins.js';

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

// ── The Vault ────────────────────────────────────────────────────────────────────────
const VAULT = pictures({ cap: '/vault/capsule.webp?v=33ea3b08', lamp: '/vault/lamp.webp?v=9ea982f5', box: '/vault/box.webp?v=023ace66', dial: '/vault/dial.webp?v=f11d54c8', wheel: '/vault/wheel.webp?v=783103e6', round: '/vault/round.webp?v=de0fa0f5' });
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
const footRing = onceFor((k) => {
  const cv = canvasOf(240 * k, 240 * k), c = cv.getContext('2d'); c.scale(k, k); c.translate(120, 120);
  const g = c.createRadialGradient(0, 8, 50, 0, 8, 118); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(0.7, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 8, 118, 0, TAU); c.fill();
  const b = c.createLinearGradient(-90, -90, 90, 90); b.addColorStop(0, '#fbe6ae'); b.addColorStop(0.45, '#a87a30'); b.addColorStop(0.7, '#e9c67a'); b.addColorStop(1, '#6d4a18');
  c.beginPath(); c.arc(0, 0, 88, 0, TAU); c.fillStyle = '#0c1512'; c.fill(); const w = k > 1 ? 0.6 : 1; c.lineWidth = 11 * w; c.strokeStyle = '#1a1003'; c.stroke(); c.lineWidth = 8 * w; c.strokeStyle = b; c.stroke();
  return cv;
});
// a banker's lamp out, and as the point of light it is from afar
const lampOut = () => { const im = VAULT.pic('lamp'); return im ? darkLamp() : null; };
const darkLamp = once(() => { const im = VAULT.pic('lamp'), cv = canvasOf(im.naturalWidth, im.naturalHeight), c = cv.getContext('2d'); c.drawImage(im, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(3,12,8,.5)'; c.fillRect(0, 0, cv.width, cv.height); return cv; });
const farLight = (rgb) => once(() => { const cv = canvasOf(24, 24), c = cv.getContext('2d'), g = c.createRadialGradient(12, 12, 0, 12, 12, 12); g.addColorStop(0, 'rgba(250,255,246,.95)'); g.addColorStop(0.24, `rgba(${rgb},.85)`); g.addColorStop(0.52, `rgba(${rgb},.24)`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(0, 0, 24, 24); return cv; });
const lampDot = farLight(LIGHT);
// how large a safe is drawn: a little smaller when there are many
const PITCH = 0.55, FEW = 1, MANY = 0.88, FLAT = Math.cos(PITCH), scaleOf = (E) => (E.floors.length > 1 ? MANY : FEW);
const tall = (S) => [tallOf(S) * FEW * FLAT, tallOf(S) * MANY * FLAT];

// your bank's front looks at you, a little turned; the first circle's tubes come in from these sides
const FRONT = Math.PI / 2 - 0.3, AROUND = { pitch: PITCH, wide: 0.9, hub: { first: 1.18, half: 0.5, door: 0.2, side: 0.28 } }, tapsOf = (E) => E.pools.filter((p) => !p.own && p.f === 1).map((p) => p.a);

const BANK = {
  ready: VAULT.ready, over: [OVER, OVER * MANY], ...AROUND,
  // how much room one takes on the screen, from its foot to its top
  tower: {
    own: { w: FOOT.w, h: BANK_H, foot: 1, top: 0 }, other: { w: SIZE.other.w * 1.25, h: tallOf(SIZE.other), foot: 1, top: 0 }, high: { own: [BANK_H * FLAT, BANK_H * MANY * FLAT], other: tall(SIZE.other) },
    // the others' safes are of green and black enamel, their doors outward
    draw(E, p, B, t, lit) {
      const k = scaleOf(E);
      if (p.own) { drawBank(E, p, k, FRONT, lit, VAULT.pic); bankPorts(E, p, k, FRONT, tapsOf(E), false); } else drawSafe(E, p, SIZE.other, k, 1 + (p.i % 2), p.a, lit, VAULT.pic, glow, LIGHT);
    },
    light(E, p, B, lit) { mouthLight(E, p, SIZE.other, scaleOf(E), lit, glow, LIGHT); },
  },
  // the tubes hang above everything that stands: those from behind come before the bank's
  // drum, those from this side after all else
  more(E, p, z, q) {
    const k = scaleOf(E);
    if (p.own) q.push([2e-4, () => { bankDrum(E, p, k, FRONT, E.lit, LIGHT); bankPorts(E, p, k, FRONT, tapsOf(E), true); }]);
    else q.push([p.f === 1 && z < 0 ? 1e-4 + z * 1e-6 : 1e6 + z, () => drawTube(E, p, k)]);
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
        glow(c, gx, gy + h * 0.06, h * (0.5 + 0.26 * e), LIGHT, 0.6 * e); glow(c, gx, gy + h * 0.1, h * 0.28, '255,252,226', 0.85 * e);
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
  // what lies on a floor under the pools ps: their rings, the light of a landing, the light that runs from a lamp to its safe
  under(E, ps, t, runs) {
    const c = E.ctx, u = E.unit();
    for (const p of ps) {
      E.flat(p.x, p.z, p.y, 0, () => { const R = (p.own ? 0.8 : 0.4) * u * scaleOf(E), k = R / 88; c.drawImage(E.sized(footRing(p.own ? 4 : 1), 240 * k * E.D), -120 * k, -120 * k, 240 * k, 240 * k); });
    }
    c.globalCompositeOperation = 'lighter';
    for (const r of runs) { const q = (t - r.t) / 190, p = E.pools[r.i]; if (q < 0 || q >= 1 || !ps.includes(p)) continue; const a = E.at(r.b.x, r.b.z, r.b.y), b = E.at(p.x, p.z, p.y); glow(c, a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q, 0.12 * u, LIGHT, 0.95); }
    c.globalCompositeOperation = 'source-over';
  },
  // the capsule in its tube
  strike: {
    lands: 0.9,
    long: (E, p) => 520 + 560 * route(E, p, scaleOf(E)).long,
    draw(E, b, q, p) { if (!E.quiet) drawCapsule(E, p, scaleOf(E), (1 - Math.cos(Math.PI * E.clamp(q / 0.9, 0, 1))) / 2, VAULT.pic('cap'), glow, LIGHT); },
  },
};

// ── Greenback ────────────────────────────────────────────────────────────────────────
const NOTE = pictures({ lantern: '/note/lantern.webp?v=329ae5ab', glyph: '/cash-glyph.png' });
const INK = '18,58,43', DEEP = '#154a36', PAPER = '#eef4e5';

// lathe-work on a canvas: k waves of n petals between the radii r0 and r1
const lathe = (c, r0, r1, n, k, harm = 0) => {
  const m = Math.max(120, n * 12);
  for (let j = 0; j < k; j++) { c.beginPath(); for (let i = 0; i <= m; i++) { const t = (i / m) * TAU, p = (TAU * j) / k, w = (Math.cos(n * t + p) + harm * Math.cos(2 * n * t + 2 * p)) / (1 + harm), r = (r0 + r1) / 2 + ((r1 - r0) / 2) * w; if (i) c.lineTo(r * Math.cos(t), r * Math.sin(t)); else c.moveTo(r, 0); } c.stroke(); }
};
// the great seal they all stand on, from straight above: a note's green, its lathe-work in white
const seal = once(() => {
  const S = 1280, R = S / 2 - 3, cv = canvasOf(S, S), c = cv.getContext('2d'); c.translate(S / 2, S / 2);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, '#1d6148'); g.addColorStop(1, DEEP); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
  c.fillStyle = PAPER; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.arc(0, 0, R * 0.93, 0, TAU, true); c.fill(); c.strokeStyle = `rgb(${INK})`; c.lineWidth = 2; lathe(c, R * 0.942, R * 0.99, 90, 4); c.lineWidth = 5; c.beginPath(); c.arc(0, 0, R * 0.997, 0, TAU); c.stroke();
  const pale = (a, w) => { c.strokeStyle = `rgba(226,240,220,${a})`; c.lineWidth = w; };
  pale(0.85, 3); for (const q of [0.912, 0.36, 0.345]) { c.beginPath(); c.arc(0, 0, R * q, 0, TAU); c.stroke(); }
  pale(0.34, 1.5); lathe(c, R * 0.66, R * 0.895, 36, 8); pale(0.2, 1.3); lathe(c, R * 0.37, R * 0.68, 24, 9, 0.25); pale(0.42, 1.4); lathe(c, R * 0.05, R * 0.335, 14, 9);
  return cv;
});
const inkDot = once(() => { const cv = canvasOf(20, 20), c = cv.getContext('2d'); c.fillStyle = PAPER; c.beginPath(); c.arc(10, 10, 6.6, 0, TAU); c.fill(); c.strokeStyle = `rgb(${INK})`; c.lineWidth = 2.4; c.stroke(); return cv; });
// rays of ink round something that lights up, as an engraver draws light
const rays = (c, x, y, r0, r1, n, rgb, a, turn = 0, w = 1) => { c.strokeStyle = `rgba(${rgb},${a})`; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < n; i++) { const t = turn + (i * TAU) / n, k = i % 2 ? 0.72 : 1; c.moveTo(x + Math.cos(t) * r0, y + Math.sin(t) * r0); c.lineTo(x + Math.cos(t) * (r0 + (r1 - r0) * k), y + Math.sin(t) * (r0 + (r1 - r0) * k)); } c.stroke(); };
// a bay of the bank's lower floors, 220 x 420: a half column, a tall round-headed window; k: how deep in shade
const bay = onceFor((k) => {
  const w = 220, h = 420, cv = canvasOf(w, h), c = cv.getContext('2d'), ink = `rgb(${INK})`; c.fillStyle = PAPER; c.fillRect(0, 0, w, h); c.strokeStyle = ink; c.lineWidth = 1.4; c.globalAlpha = 0.5; c.beginPath(); for (let y = 30; y < h; y += 26) { c.moveTo(0, y); c.lineTo(w, y); } c.stroke(); c.globalAlpha = 1;
  // the window
  const x = 140, r = 44, y0 = 104, y1 = 362, arch = (q) => { c.beginPath(); c.moveTo(x - r - q, y1 + (q ? 0 : 0)); c.lineTo(x - r - q, y0); c.arc(x, y0, r + q, Math.PI, 0); c.lineTo(x + r + q, y1); c.closePath(); };
  arch(15); c.fillStyle = PAPER; c.fill(); c.lineWidth = 3; c.stroke(); arch(8); c.lineWidth = 1.4; c.stroke(); for (let i = 1; i < 8; i++) { const a = Math.PI + (i * Math.PI) / 8; c.beginPath(); c.moveTo(x + Math.cos(a) * (r + 8), y0 + Math.sin(a) * (r + 8)); c.lineTo(x + Math.cos(a) * (r + 15), y0 + Math.sin(a) * (r + 15)); c.stroke(); }
  arch(0); c.fillStyle = DEEP; c.fill(); c.lineWidth = 3; c.stroke(); c.save(); c.clip(); c.strokeStyle = 'rgba(238,244,229,.34)'; c.lineWidth = 1.4; c.beginPath(); for (let y = 54; y < y1; y += 6) { c.moveTo(x - r, y); c.lineTo(x + r, y); } c.stroke(); c.strokeStyle = PAPER; c.lineWidth = 4.4; c.beginPath(); c.moveTo(x, y0 - r); c.lineTo(x, y1); for (let y = y0; y < y1; y += 64) { c.moveTo(x - r, y); c.lineTo(x + r, y); } c.stroke(); c.restore();
  c.fillStyle = PAPER; c.strokeStyle = ink; c.lineWidth = 3; c.fillRect(x - 66, y1, 132, 14); c.strokeRect(x - 66, y1, 132, 14);
  // the column before the wall
  const X = 30, W = 40; c.fillStyle = PAPER; c.fillRect(X - 27, 0, 54, h); c.strokeRect(X - W / 2, 26, W, h - 50); c.lineWidth = 1.5; c.beginPath(); for (const q of [-0.28, -0.06, 0.14, 0.27, 0.36, 0.43]) { c.moveTo(X + W * q, 28); c.lineTo(X + W * q, h - 26); } c.stroke(); c.lineWidth = 3; for (const [a, b, q] of [[27, 2, 11], [24, 13, 13], [24, h - 27, 11], [27, h - 15, 13]]) { c.fillStyle = PAPER; c.fillRect(X - a, b, 2 * a, q); c.strokeRect(X - a, b, 2 * a, q); }
  if (k) { c.strokeStyle = `rgba(${INK},.72)`; c.lineWidth = 1.7; c.beginPath(); for (let y = 3; y < h; y += [0, 15, 9.5, 6][k]) { c.moveTo(0, y); c.lineTo(w, y); } c.stroke(); }
  return cv;
});
const GOLD = '255,224,138', highOf = (p) => layersOf(p.n) * STACK.h;

const HOUSE = {
  ready: () => NOTE.ready() + useGlyph(NOTE.pic('glyph')), over: [1.52, 1.52 * MANY], ...AROUND,
  tower: {
    own: { w: FOOT.w, h: HOUSE_H, foot: 1, top: 0 }, other: { w: STACK.w * 1.2, h: STACK.h * 5, foot: 1, top: 0 }, high: { own: [HOUSE_H * FLAT, HOUSE_H * MANY * FLAT], other: [STACK.h * 5 * FLAT, STACK.h * 5 * MANY * FLAT] },
    draw(E, p, B, t, lit) { const k = scaleOf(E), g = useGlyph(NOTE.pic('glyph')); if (p.own) drawHouse(E, p, k, FRONT, lit); else drawStack(E, p, k, p.a + Math.PI / 2 + (p.i % 3 - 1) * 0.25, layersOf(p.n), g); },
    light() {},
  },
  miner: {
    high: { own: 0.36, other: 0.29 },
    draw(E, p, b, t, on) {
      const c = E.ctx, u = E.unit(), f = E.at(b.x, b.z, b.y), h = b.h * u * E.near(f.z) * (0.4 + 0.6 * E.cs.up), im = NOTE.pic('lantern'), w = im ? (h * im.naturalWidth) / im.naturalHeight : h * 0.6, gx = f.x, gy = f.y - h * 0.4;
      if (E.away(gx - h, gy - h, 2 * h, 2.4 * h)) return;
      if (on > 0) rays(c, gx, gy, Math.max(3, h * 0.44), Math.max(5.5, h * (0.66 + 0.24 * (1 - on))), 16, GOLD, 0.95 * on, 0, Math.max(0.8, h * 0.034));
      if (im && h > 7) { c.drawImage(E.sized(im, h * E.D), f.x - w / 2, f.y - h * 0.97, w, h); if (on > 0) { c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = `rgba(255,205,92,${0.9 * on})`; c.beginPath(); c.ellipse(f.x, f.y - h * 0.40, h * 0.105, h * 0.13, 0, 0, TAU); c.fill(); c.restore(); } }
      else { const q = Math.max(1.4, h * 0.3); c.drawImage(inkDot(), gx - q, gy - q, 2 * q, 2 * q); if (on > 0) { c.fillStyle = `rgba(${GOLD},${on})`; c.beginPath(); c.arc(gx, gy, q * 0.8, 0, TAU); c.fill(); } }
    },
  },
  floor(E, F, last) {
    const c = E.ctx, u = E.unit(), o = E.at(0, 0, F.y), R = F.R * u, T = last ? Math.max(6, 0.15 * u) : E.tall * u * E.cs.h, r = R * 0.995, p = E.cs.p;
    if (E.away(o.x - R * 1.2, o.y - R * 1.2 * p, R * 2.4, R * 2.4 * p + T * 2)) return;
    // its shadow, in strokes
    if (last) { c.strokeStyle = `rgba(${INK},.5)`; c.lineWidth = Math.max(0.6, u * 0.008); c.beginPath(); for (let i = 0; i < 9; i++) { const y = o.y + T + R * p * (0.72 + i * 0.045), q = 1 - ((y - o.y - T) / (R * p * 1.12)) ** 2; if (q <= 0) continue; const w = R * Math.sqrt(q) * 1.04; c.moveTo(o.x - w, y); c.lineTo(o.x + w, y); } c.stroke(); }
    const path = (y0, y1) => { c.beginPath(); c.ellipse(o.x, o.y + y1, r, r * p, 0, 0, Math.PI); c.lineTo(o.x - r, o.y + y0); c.ellipse(o.x, o.y + y0, r, r * p, 0, Math.PI, 0, true); c.closePath(); };
    path(0, T); c.fillStyle = PAPER; c.fill(); c.strokeStyle = `rgb(${INK})`;
    if (last) {
      // its rim, milled like a coin's: strokes that crowd towards the sides are its shade
      const m = Math.min(260, Math.max(60, Math.round((R * TAU) / 4.2))); c.lineWidth = Math.max(0.6, u * 0.012); c.beginPath(); for (let k = 0; k < m; k++) { const a = E.yaw + (k * TAU) / m, z = Math.sin(a); if (z < 0.02) continue; const x = o.x + Math.cos(a) * r, y = o.y + z * r * p; c.moveTo(x, y); c.lineTo(x, y + T); } c.stroke();
    } else {
      // the floors of the bank below: a rotunda of columns and tall windows, under a cornice
      const e = Math.min(T * 0.12, 0.12 * u), h0 = e * 1.5, h1 = T - e * 0.8, m = Math.max(10, Math.round((F.R * TAU * u) / ((h1 - h0) * (220 / 420))));
      for (let k = 0; k < m; k++) {
        const a = E.yaw + ((k + 0.5) * TAU) / m, z = Math.sin(a), w = (TAU / m) * r * z; if (z < 0.05 || w < 0.8) continue;
        const x = o.x + Math.cos(a) * r, y = o.y + z * r * p; if (E.away(x - w, y, 2 * w, T)) continue;
        c.drawImage(E.sized(bay(w > 5 ? Math.min(3, Math.floor((1 - z) * 4.2)) : 0), (h1 - h0) * E.D), x - w * 0.505, y + h0, w * 1.01, h1 - h0);
      }
      c.lineWidth = Math.max(0.8, u * 0.014); for (const y of [e * 0.6, h0, h1, T]) { c.beginPath(); c.ellipse(o.x, o.y + y, r, r * p, 0, 0, Math.PI); c.stroke(); }
    }
    c.lineWidth = Math.max(0.9, u * 0.016); c.beginPath(); c.ellipse(o.x, o.y + T, r, r * p, 0, 0, Math.PI); c.stroke(); c.beginPath(); c.moveTo(o.x - r, o.y); c.lineTo(o.x - r, o.y + T); c.moveTo(o.x + r, o.y); c.lineTo(o.x + r, o.y + T); c.stroke();
    E.flat(0, 0, F.y, 0, () => { c.drawImage(E.sized(seal(), R * 2 * E.D), -R, -R, 2 * R, 2 * R); });
  },
  under(E, ps, t, runs) {
    const c = E.ctx, u = E.unit(), k = scaleOf(E);
    // a shadow, so that they stand on it
    for (const p of ps) E.flat(p.x, p.z, p.y, 0, () => { const R = (p.own ? 0.8 : 0.44) * u * k, g = c.createRadialGradient(0, 0, R * 0.5, 0, 0, R); g.addColorStop(0, 'rgba(4,26,17,.75)'); g.addColorStop(1, 'rgba(4,26,17,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill(); });
    for (const r of runs) { const q = (t - r.t) / 190, p = E.pools[r.i]; if (q < 0 || q >= 1 || !ps.includes(p)) continue; const a = E.at(r.b.x, r.b.z, r.b.y), b = E.at(p.x, p.z, p.y); c.fillStyle = `rgb(${GOLD})`; c.beginPath(); c.arc(a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q, Math.max(1.6, 0.03 * u), 0, TAU); c.fill(); }
  },
  // a note flies from a stack into the bank
  strike: {
    lands: 0.9,
    long: (E, p) => 1150 + 240 * p.r,
    draw(E, b, q, p) {
      if (E.quiet) return;
      const c = E.ctx, u = E.clamp(E.unit() * scaleOf(E), 26, 190), a = E.at(p.x, p.z, p.y + highOf(p) * scaleOf(E)), z = E.at(0, 0, E.floors[0].y + HOUSE_H * scaleOf(E)), s = (1 - Math.cos(Math.PI * E.clamp(q / 0.92, 0, 1))) / 2, up = 0.55 * u + Math.hypot(z.x - a.x, z.y - a.y) * 0.2;
      // up from the stack, over, and down into the lantern on the dome
      const X = (v) => { const r = 1 - v; return r * r * r * a.x + 3 * r * r * v * (a.x + (z.x - a.x) * 0.1) + 3 * r * v * v * (z.x - (z.x - a.x) * 0.12) + v * v * v * z.x; }, Y = (v) => { const r = 1 - v; return r * r * r * a.y + 3 * r * r * v * (a.y - up) + 3 * r * v * v * (z.y - up) + v * v * v * z.y; };
      if (s >= 1) return;
      const small = 1 - 0.75 * E.clamp((s - 0.86) / 0.14, 0, 1), w = 0.46 * u * small, show = E.clamp(s / 0.04, 0, 1);
      c.save(); c.globalAlpha = show; drawNote(E, X(s), Y(s), w, 0.42 * Math.sin(s * 8 + b.seed) + 0.1, s * 8.5 + b.seed, useGlyph(NOTE.pic('glyph'))); c.restore();
    },
  },
};

// the money printer (press.js), drawn by the graphics chip; without one, the bank in ink above
const printer = () => {
  let W = createWorks(() => useGlyph(NOTE.pic('glyph'))); if (!W) return null;
  return {
    ...AROUND, ready: () => NOTE.ready() + useGlyph(NOTE.pic('glyph')), over: [PRESS.over, PRESS.over * MANY], close: () => W && W.destroy(),
    tower: { own: { ...PRESS.own, foot: 1, top: 0 }, other: { ...PRESS.other, foot: 1, top: 0 }, high: { own: [PRESS.own.h * FLAT, PRESS.own.h * MANY * FLAT], other: [PRESS.other.h * FLAT, PRESS.other.h * MANY * FLAT] } },
    miner: { high: { own: 0.225, other: 0.19 } },
    whole(E, t, bolts) {
      if (W && W.lost()) { W.destroy(); W = createWorks(() => useGlyph(NOTE.pic('glyph'))); } if (!W) return;
      const c = E.ctx, u = E.unit(), last = E.floors[E.floors.length - 1], o = E.at(0, 0, last.y), R = last.R * u;
      // the shadow it throws on the card
      c.save(); c.translate(o.x, o.y + 0.26 * u); c.scale(1, E.cs.p); const g = c.createRadialGradient(0, 0, R * 0.72, 0, 0, R * 1.12); g.addColorStop(0, 'rgba(8,38,26,.55)'); g.addColorStop(1, 'rgba(8,38,26,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * 1.12, 0, TAU); c.fill(); c.restore();
      const busy = bolts.map((b) => ({ p: E.pools[b.from], q: (t - b.t) / b.long })).filter((b) => b.p && b.q >= 0 && b.q < 1);
      c.drawImage(W.draw(E, t, busy, scaleOf(E)), 0, 0, E.W, E.H);
      // and what is lit shines
      c.globalCompositeOperation = 'lighter'; for (const b of busy) if (b.q > 0.07 && b.q < 0.3 && u > 14) { const f = E.at(b.p.x, b.p.z, b.p.y + 0.36 * scaleOf(E)), k = b.q < 0.11 ? (b.q - 0.07) / 0.04 : 1 - (b.q - 0.11) / 0.19; glow(c, f.x, f.y, 0.34 * u, '255,226,140', 0.75 * k); }
      if (u > 7.5 && !E.quiet) for (const p of E.pools) for (const b of p.bulbs) { const on = E.clamp(1 - (t - b.lit) / 1100, 0, 1); if (on <= 0) continue; const f = E.at(b.x, b.z, b.y + b.h * 0.34); glow(c, f.x, f.y, b.h * u * 1.15, '96,255,176', 0.5 * on * on); } c.globalCompositeOperation = 'source-over';
    },
    strike: { lands: 0.86, long: (E, p) => 1500 + 260 * Math.min(2, p.f), draw() {} },
  };
};

// ── High Roller ──────────────────────────────────────────────────────────────────────
const ROLL = pictures({ slot: '/roll/slot.webp?v=b612b7c6', jack: '/roll/jackpot.webp?v=06e2aaf1', glyph: '/cash-glyph.png' });
const rollReady = () => ROLL.ready() + useGlyph(ROLL.pic('glyph'));
// the casino (casino.js), drawn by the graphics chip, and what shines in it
const casino = () => {
  let W = createCasino(ROLL.pic, rollReady); if (!W) return null; const WARM = '255,214,140', MINT = '150,255,205';
  return {
    ...AROUND, hub: { first: 1.38, half: 0.48, door: 0.3, side: 0.30 }, ready: rollReady, over: [CASINO.own.h, CASINO.own.h * MANY], lead: 260, close: () => W && W.destroy(),
    tower: { own: { ...CASINO.own, foot: 1, top: 0 }, other: { ...CASINO.other, foot: 1, top: 0 }, high: { own: [CASINO.own.h * FLAT, CASINO.own.h * MANY * FLAT], other: [CASINO.other.h * FLAT, CASINO.other.h * MANY * FLAT] } },
    miner: { high: { own: 0.13, other: 0.12 } },
    whole(E, t, bolts) {
      if (W && W.lost()) { W.destroy(); W = createCasino(ROLL.pic, rollReady); } if (!W) return;
      const c = E.ctx, u = E.unit(), k = scaleOf(E), last = E.floors[E.floors.length - 1], o = E.at(0, 0, last.y), R = last.R * u;
      c.save(); c.translate(o.x, o.y + 0.26 * u); c.scale(1, E.cs.p); const g = c.createRadialGradient(0, 0, R * 0.72, 0, 0, R * 1.14); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * 1.14, 0, TAU); c.fill(); c.restore();
      const busy = bolts.map((b) => ({ p: E.pools[b.from], q: (t - b.t) / b.long, b })).filter((b) => b.p && b.q >= 0 && b.q < 1);
      c.drawImage(W.draw(E, t, busy, k), 0, 0, E.W, E.H);
      if (E.quiet) return;
      c.globalCompositeOperation = 'lighter';
      for (const p of E.pools) { const lit = p.own ? E.lit : p.glow; if (lit < 0.03 || u < 9) continue; const z = p.own ? k * CASINO.big : k, f = E.at(p.x, p.z, p.y + CASINO.sign[p.own ? 'own' : 'other'] * z); glow(c, f.x, f.y, (p.own ? 0.78 : 0.42) * u * k, WARM, (p.own ? 0.62 : 0.55) * lit); }
      const boxes = E.pools.map((p) => E.box(p));
      for (const b of busy) { const w = W.runner(E, b.p, b.q, k); if (!w) continue; const f = E.at(w[0], w[1], b.p.y + 0.02); if (boxes.some((B) => B.z > f.z + 0.1 && f.x > B.x && f.x < B.x + B.w && f.y > B.y && f.y < B.y + B.h)) continue; glow(c, f.x, f.y, 0.22 * u, MINT, 0.7); glow(c, f.x, f.y, 0.07 * u, '255,255,240', 0.8); }
      c.globalCompositeOperation = 'source-over';
    },
    strike: { lands: 0.84, long: (E, p) => 2150 + 220 * Math.min(3, p.f), draw() {} },
  };
};

// ── Jade Temple ──────────────────────────────────────────────────────────────────────
const JADE = pictures({ temple: '/jade/temple.webp?v=f73c0cee', shrine: '/jade/shrine.webp?v=6d8da2d0', door: '/jade/door.webp?v=f7801874' });
// a flame of green fire, in twelve pictures: its foot is in the middle of the lower edge
const FLAMES = 12, flames = onceFor((i) => {
  const W = 96, H = 144, cv = canvasOf(W, H), c = cv.getContext('2d'), a = (i / FLAMES) * TAU; c.translate(W / 2, H - 6); c.globalCompositeOperation = 'lighter';
  const tongue = (w, h, lean, cols) => { const g = c.createRadialGradient(0, -h * 0.22, 0, 0, -h * 0.34, h * 0.78); cols.forEach(([q, v]) => g.addColorStop(q, v)); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-w * 1.25, -h * 0.05, -w * 0.95, -h * 0.46, -w * 0.28 + lean * 0.5, -h * 0.66); c.quadraticCurveTo(lean * 0.6, -h * 0.82, lean, -h); c.quadraticCurveTo(w * 0.32 + lean, -h * 0.72, w * 0.62, -h * 0.5); c.bezierCurveTo(w * 1.15, -h * 0.3, w * 1.1, -h * 0.03, 0, 0); c.fill(); };
  c.filter = 'blur(3px)'; tongue(27, 118 + 9 * Math.sin(a), 9 * Math.sin(a + 1), [[0, 'rgba(150,255,200,.95)'], [0.45, 'rgba(38,214,134,.75)'], [1, 'rgba(6,110,66,0)']]);
  c.filter = 'blur(1.4px)'; c.save(); c.translate(7 * Math.sin(a * 2 + 2), 0); tongue(14, 76 + 13 * Math.sin(a * 2 + 0.6), -7 * Math.cos(a), [[0, 'rgba(255,255,236,.98)'], [0.5, 'rgba(190,255,206,.85)'], [1, 'rgba(70,235,150,0)']]); c.restore();
  c.filter = 'none'; return cv;
});
// a shaft of light, soft at its sides, brightest at its foot
const beam = once(() => { const cv = canvasOf(96, 192), c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 96, 0); for (const [q, v] of [[0, 0], [0.22, 0.05], [0.38, 0.34], [0.5, 1], [0.62, 0.34], [0.78, 0.05], [1, 0]]) g.addColorStop(q, `rgba(150,255,212,${v})`); c.fillStyle = g; c.fillRect(0, 0, 96, 192); c.globalCompositeOperation = 'destination-in'; const f = c.createLinearGradient(0, 0, 0, 192); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(0.55, 'rgba(0,0,0,.3)'); f.addColorStop(0.96, 'rgba(0,0,0,.95)'); f.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = f; c.fillRect(0, 0, 96, 192); return cv; });
const ruins = () => {
  let W = createRuins(JADE.pic, JADE.ready); if (!W) return null; const GLOW = '96,255,186', SUN = '255,226,150';
  return {
    ...AROUND, hub: { first: 1.56, half: 0.62, door: 0.30, side: 0.36 }, wide: 0.92, apart: 0.53, ready: JADE.ready, over: [RUINS.own.h + 0.1, (RUINS.own.h + 0.1) * MANY], close: () => W && W.destroy(),
    tower: { own: { ...RUINS.own, foot: 1, top: 0 }, other: { ...RUINS.other, foot: 1, top: 0 }, high: { own: [RUINS.own.h * FLAT, RUINS.own.h * MANY * FLAT], other: [RUINS.other.h * FLAT, RUINS.other.h * MANY * FLAT] } },
    miner: { high: { own: 0.24, other: 0.22 } },
    whole(E, t, bolts) {
      if (W && W.lost()) { W.destroy(); W = createRuins(JADE.pic, JADE.ready); } if (!W) return;
      const c = E.ctx, u = E.unit(), k = scaleOf(E), last = E.floors[E.floors.length - 1], o = E.at(0, 0, last.y), R = last.R * u, lit = E.lit;
      c.save(); c.translate(o.x, o.y + 0.3 * u); c.scale(1, E.cs.p); const g = c.createRadialGradient(0, 0, R * 0.72, 0, 0, R * 1.14); g.addColorStop(0, 'rgba(0,0,0,.66)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * 1.14, 0, TAU); c.fill(); c.restore();
      const busy = bolts.map((b) => ({ p: E.pools[b.from], q: (t - b.t) / b.long, b })).filter((b) => b.p && b.q >= 0 && b.q < 1);
      c.drawImage(W.draw(E, t, busy, k), 0, 0, E.W, E.H); c.globalCompositeOperation = 'lighter';
      // what stands in front of a point hides its light
      const B = E.pools.map((p) => ({ ...E.box(p), own: p.own })), hid = (x, y, z, me) => B.some((b, i) => i !== me && b.z > z + 0.12 && y > b.y && y < b.foot.y && Math.abs(x - b.foot.x) < b.w * 0.5 * (1 - (b.own ? 0.78 : 0.5) * ((b.foot.y - y) / b.h)));
      // the fires
      if (u > 7.5) for (const p of E.pools) for (const b of p.bulbs) {
        const f = E.at(b.x, b.z, b.y + 0.092 * k * 1.15); if (p.f > 1 && f.z < 0) continue; const since = t - b.lit, on = E.quiet ? 0 : E.clamp(Math.min(since / 90, 1 - since / 1100), 0, 1), h = (0.155 + 0.20 * on * on) * u * k; if (h < 2 || E.away(f.x - h, f.y - 1.4 * h, 2 * h, 2 * h) || hid(f.x, f.y - 0.062 * u * k, f.z, -1)) continue;   // hidden or not by where it burns, not by how high: a flare behind a shrine would show for a moment
        const i = E.quiet ? 3 : Math.floor(t / 70 + b.tone * 40) % FLAMES, im = flames(i), w = (h * im.width) / im.height; c.drawImage(im, f.x - w / 2, f.y - h, w, h); if (h > 7) glow(c, f.x, f.y - h * 0.36, h * (0.9 + 0.8 * on), GLOW, 0.20 + 0.5 * on);
      }
      if (u > 9) for (const p of E.pools) if (!p.own && p.glow > 0.03) { for (let q = 0; q < 4; q++) { const a = p.a + (q * Math.PI) / 2, x = Math.cos(a), z = Math.sin(a), s = x * E.cs.s + z * E.cs.c; if (s < 0.12) continue; const f = E.at(p.x + x * ORB[2] * k, p.z + z * ORB[2] * k, p.y + ORB[0] * k); if ((p.f > 1 && f.z < 0) || hid(f.x, f.y, f.z, p.i)) continue; glow(c, f.x, f.y, 0.36 * u * k, GLOW, 0.72 * p.glow * s); glow(c, f.x, f.y, 0.15 * u * k, '236,255,244', 0.55 * p.glow * s); } }
      for (const b of busy) { const w = E.quiet ? null : W.runner(E, b.p, b.q, k); if (!w) continue; const f = E.at(w[0], w[1], b.p.y + 0.02); if (!hid(f.x, f.y, f.z, -1)) { glow(c, f.x, f.y, 0.22 * u, GLOW, 0.6); glow(c, f.x, f.y, 0.06 * u, '240,255,246', 0.8); } }
      // the temple wakes: light at its doors, and up into the air
      if (lit > 0.03) {
        const q0 = E.pools[0], K = k * GREAT; for (let q = 0; q < 4; q++) { const a = FRONT_JADE + (q * Math.PI) / 2, x = Math.cos(a), z = Math.sin(a), s = x * E.cs.s + z * E.cs.c; if (s < 0.15) continue; const f = E.at(q0.x + x * DOOR[1] * K, q0.z + z * DOOR[1] * K, q0.y + DOOR[0] * K); if (!hid(f.x, f.y, f.z, 0)) glow(c, f.x, f.y, 0.40 * u * K, SUN, 0.62 * lit * s); }
        const f = E.at(q0.x, q0.z, q0.y + RUINS.own.h * k * 0.94), hh = 1.5 * u * k, ww = 0.5 * u * k; c.globalAlpha = Math.min(1, 0.85 * lit); c.drawImage(beam(), f.x - ww / 2, f.y - hh, ww, hh); c.globalAlpha = 1; glow(c, f.x, f.y, 0.34 * u * k, GLOW, 0.7 * lit);
      }
      // fireflies
      if (!E.quiet) for (let i = 0; i < 13; i++) { const r = rng(i * 71 + 5), a = r() * TAU + t / (9000 + 9000 * r()), q = E.rim * (0.5 + 0.55 * r()), f = E.at(Math.cos(a) * q, Math.sin(a * 1.3 + i) * q, E.floors[0].y + 0.25 + 0.75 * r() + 0.12 * Math.sin(t / 900 + i)), v = Math.max(0, Math.sin(t / (700 + 600 * r()) + i * 2)); if (v > 0.05) { glow(c, f.x, f.y, Math.max(2.4, 0.05 * u), '214,255,150', 0.65 * v); } }
      c.globalCompositeOperation = 'source-over';
    },
    strike: { lands: 0.70, long: (E, p) => 1900 + 260 * Math.min(3, p.f), draw() {} },
  };
};
export const createRuinDeck = (canvas) => createDeck(canvas, ruins() || BANK);
export const whenRuinPainted = JADE.wait;

export const createBankDeck = (canvas) => createDeck(canvas, BANK);
export const createCasinoDeck = (canvas) => createDeck(canvas, casino() || BANK);
export const whenCasinoPainted = ROLL.wait;
export const createHouseDeck = (canvas) => createDeck(canvas, printer() || HOUSE);
export const createInkDeck = (canvas) => createDeck(canvas, HOUSE);
export const whenBankPainted = VAULT.wait;
export const whenHousePainted = NOTE.wait;
