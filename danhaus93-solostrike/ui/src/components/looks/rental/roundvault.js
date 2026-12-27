// The Vault's rental card: Crack the Vault, the way this look has it. A round door in steel and
// brass, as large as the card has room for, in a wall of dark marble. The lock in the middle of
// it has five rings, one inside the other, and a notch in each. Every step turns the next ring
// until its notch stands at the top, and the bolt drops through it, a ring deeper; the last ring
// is the block. Beside the door a lamp for every ring, lit once it is in line; each share turns
// the rings that are still loose and runs up the lamps as far as it came. The more rings are in
// line, the more light comes through the gap round the door. A block: the twelve bolts between
// the door and its frame are drawn in one after the other, and it swings out, thick as it is,
// from a room full of cash.
//
// Gavin, Dec 24: "Should the vault rental be called crack the vault? Also be more vault looking?
// Round not square?" Until then this was a square safe. The wall with its doorway, the door and the
// hinge are his paintings (Gemini; tools/vault_art.py), and so are the lock and the lamps (tools/rental_art.py);
// without them the scene is drawn.
import { EASE, clamp, mix, rgba, rng } from '../../rental/draw.js';
import { CRACK, LOCK_COUNT, circle, put, shine, stepScene, tag } from './steps.js';

const TAU = Math.PI * 2, FONT = "'Oswald','Josefin Sans',sans-serif", TXT = "'Josefin Sans',sans-serif", C = clamp;
// the middle of the door; its frame's outer and inner edge, the door, the lock; the hinge's axis, right of the middle
const CX = 31, E = 136, RI = 117, RD = 110, LR = 62, HANG = 118, K = LR / 88;
// where the doorway is in the painting: its middle and how wide its frame is, as parts of the picture; how much of its
// edges is marble and nothing else; and the painted hinge, a pixel of it in units, across and down
const DOORWAY = [0.4992, 0.5003, 0.8033], MARBLE = 0.088, HK = [0.179, 0.195];
// the rings (outer and inner edge, as the painting has them), the knob, half a notch, how wide the bolt is
const RINGS = [[1, 0.795], [0.785, 0.61], [0.6, 0.45], [0.445, 0.305], [0.295, 0.146]].map(([a, b]) => [a * LR, b * LR]), HUB = 12.6 * K, SLOT = 5.2 * K, ROD = 4.6 * K;
// how far the door swings, how far off it is seen from, and its steps from the front to the back: radius, from and to how deep
const SWING = 1.47, DEEP = 2300, THICK = [[RD, 0, 10], [RD - 7, 10, 29], [RD - 14, 29, 43]], BOLTS = 12, boltAt = (i) => (i * TAU) / BOLTS;
const LX = -137, LAMP = 18.5, lampY = (j) => 103 - 52.5 * j;
const MINT = [95, 240, 170], GOLD = [255, 214, 120], FLAT = ['#a4a8a9', '#a98349', '#2b2e2c', '#b78f4f', '#3a3833'], norm = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
const ringPath = (x, [a, b]) => { x.beginPath(); x.arc(0, 0, a, 0, TAU); x.arc(0, 0, b, 0, TAU, true); };
// brushed metal seen from the front: light and dark in turns round the middle
const STEEL = [[0, '#c3ccc8'], [0.07, '#7b8783'], [0.17, '#57625e'], [0.27, '#a3aeaa'], [0.36, '#5b6662'], [0.48, '#dfe6e2'], [0.56, '#87928e'], [0.67, '#4b5652'], [0.78, '#97a29e'], [0.88, '#5f6a66'], [1, '#c3ccc8']];
const BRASS = [[0, '#e8cd8c'], [0.08, '#a67d3a'], [0.18, '#73531f'], [0.28, '#c9a259'], [0.37, '#7d5c26'], [0.48, '#fbe7ae'], [0.57, '#b48a45'], [0.68, '#644718'], [0.79, '#bd9550'], [0.89, '#7d5c26'], [1, '#e8cd8c']];
const DARK = [[0, '#4a5450'], [0.10, '#2a322f'], [0.24, '#39423f'], [0.36, '#232a27'], [0.48, '#5c6763'], [0.60, '#2f3734'], [0.74, '#222926'], [0.88, '#38413d'], [1, '#4a5450']];
const spun = (x, r, stops, mid) => { if (!x.createConicGradient) return mid; const g = x.createConicGradient(-2.5, 0, 0); for (const [q, c] of stops) g.addColorStop(q, c); return g; };
const band = (x, a, b, stops, mid) => { ringPath(x, [a, b]); x.fillStyle = spun(x, a, stops, mid); x.fill(); };
const brushed = (x, a, b, seed, k) => { const n = rng(seed); for (let r = b + 0.4; r < a - 0.3; r += 0.55) { const q = n(); circle(x, r); x.strokeStyle = q < 0.5 ? `rgba(0,0,0,${k * (0.5 - q) * 2})` : `rgba(255,255,255,${k * (q - 0.5) * 2})`; x.lineWidth = 0.5; x.stroke(); } };
const line = (x, r, c, w) => { circle(x, r); x.strokeStyle = c; x.lineWidth = w; x.stroke(); };
const ball = (x, px, py, r, c = ['#fff3c9', '#d6ad62', '#6c4d1c']) => { const g = x.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.1, px, py, r); g.addColorStop(0, c[0]); g.addColorStop(0.5, c[1]); g.addColorStop(1, c[2]); circle(x, r, px, py); x.fillStyle = g; x.fill(); };
// a rod lying across, light along its upper side: from l to r, h high round y
const rodFill = (x, y, h, c) => { const g = x.createLinearGradient(0, y - h / 2, 0, y + h / 2); for (const [q, k] of c) g.addColorStop(q, k); return g; };
const ROUND = [[0, '#1d2422'], [0.10, '#6d7874'], [0.30, '#f1f6f3'], [0.44, '#a5b1ac'], [0.62, '#59645f'], [0.86, '#2b3330'], [1, '#141a18']], GILT = [[0, '#3a270c'], [0.12, '#a57b35'], [0.32, '#fff0bd'], [0.48, '#c79d52'], [0.68, '#7d5a22'], [0.90, '#3d2a0e'], [1, '#221605']];

// the door's side is a drum lying down, seen from beside: how light it is goes by how far up or down
// its rim one looks (a, from -90 to 90 degrees)
const side = (a) => C(0.40 + 0.20 * Math.cos(a + 0.75) + 0.46 * Math.exp(-(((a + 0.60) / 0.17) ** 2)) - 0.22 * Math.exp(-(((a + 0.22) / 0.13) ** 2)) + 0.26 * Math.exp(-(((a - 0.18) / 0.10) ** 2)) - 0.16 * Math.exp(-(((a - 0.62) / 0.22) ** 2)) + 0.12 * Math.exp(-(((a - 1.02) / 0.10) ** 2)) - 0.12 * Math.max(0, a), 0, 1);
const tone = (lo, hi, q) => { const m = (i) => Math.round(lo[i] + (hi[i] - lo[i]) * q); return `rgb(${m(0)},${m(1)},${m(2)})`; };
const SIDE = Array.from({ length: 41 }, (_, i) => { const a = -Math.PI / 2 + (i / 40) * Math.PI, q = side(a); return [(Math.sin(a) + 1) / 2, { steel: tone([19, 20, 20], [236, 238, 236], q), brass: tone([40, 27, 12], [238, 205, 146], q), dim: tone([7, 10, 9], [120, 132, 126], q) }]; });

function ringArt(x, j, P) {
  const [a, b] = RINGS[j]; x.save(); ringPath(x, RINGS[j]); x.clip();
  if (P.rings) x.drawImage(P.rings, -LR * 1.003, -LR * 1.003, LR * 2.006, LR * 2.006); else { x.fillStyle = FLAT[j]; x.fillRect(-a, -a, a * 2, a * 2); }
  // the notch, cut right through
  x.globalCompositeOperation = 'destination-out'; x.fillRect(-SLOT, -a - 1, SLOT * 2, a - b + 2); x.globalCompositeOperation = 'source-over'; x.restore();
  for (const [r, c, l] of [[a - 0.4, 'rgba(255,240,200,.55)', 0.7], [b + 0.5, 'rgba(0,0,0,.6)', 1]]) { const e = Math.asin((SLOT + 0.2) / r); x.beginPath(); x.arc(0, 0, r, -Math.PI / 2 + e, -Math.PI / 2 + TAU - e); x.strokeStyle = c; x.lineWidth = l; x.stroke(); }
  x.strokeStyle = '#f6dc9a'; x.lineWidth = 0.9; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * SLOT, -Math.sqrt(a * a - SLOT * SLOT)); x.lineTo(s * SLOT, -Math.sqrt(b * b - SLOT * SLOT)); x.stroke(); }
}
// the door as it was cast, without the lock: thick steel with brass bolts, a brass step, dark steel
function doorArt(x, P) {
  if (P.door) { x.drawImage(P.door, -RD, -RD, RD * 2, RD * 2); return; }
  band(x, RD, 0.001, STEEL, '#87928e'); brushed(x, RD - 2, RD - 18, 3, 0.20); line(x, RD - 0.6, 'rgba(255,255,255,.55)', 1.1); line(x, RD - 2, 'rgba(0,0,0,.45)', 0.7); line(x, RD - 2.9, 'rgba(255,255,255,.22)', 0.7); line(x, RD - 16.6, 'rgba(0,0,0,.35)', 0.8);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, r = RD - 9.5; x.save(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 5; x.shadowOffsetY = 2; ball(x, Math.cos(a) * r, Math.sin(a) * r, 4); x.restore(); }
  band(x, RD - 18, RD - 27, BRASS, '#b48a45'); line(x, RD - 18, 'rgba(0,0,0,.6)', 1.1); line(x, RD - 19, 'rgba(255,243,200,.6)', 0.6); line(x, RD - 22.5, 'rgba(70,45,10,.65)', 0.8); line(x, RD - 27, 'rgba(0,0,0,.65)', 1.2);
  band(x, RD - 27, 0.001, DARK, '#2f3734'); brushed(x, RD - 28, 40, 5, 0.12);
}
// the hinge: the column stands on the frame; its two arms are bolted to the door
const arms = (x, P) => {
  if (P.arms) { x.save(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 9; x.shadowOffsetY = 4; x.drawImage(P.arms, HANG - 275 * HK[0], -236 * HK[1], 232 * HK[0], 472 * HK[1]); x.restore(); return; }
  for (const s of [-1, 1]) {
    const y = s * 25; x.save(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 7; x.shadowOffsetY = 3; x.beginPath(); x.moveTo(HANG, y - 6); x.lineTo(HANG - 20, y - 7); x.arc(HANG - 29, y, 9.5, -Math.PI * 0.42, -Math.PI * 1.58, true); x.lineTo(HANG - 20, y + 7); x.lineTo(HANG, y + 6); x.closePath(); x.fillStyle = rodFill(x, y, 20, [[0, '#dbe3df'], [0.18, '#a3aeaa'], [0.52, '#5d6965'], [0.86, '#333c39'], [1, '#1a201e']]); x.fill(); x.restore();
    x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 0.7; x.stroke(); ball(x, HANG - 29, y, 4.2); ball(x, HANG - 13, y, 2.6);
  }
};
const column = (x, P) => {
  if (P.column) { x.drawImage(P.column, HANG - 59 * HK[0], -236 * HK[1], 118 * HK[0], 472 * HK[1]); return; }
  const g = (c, w) => { const f = x.createLinearGradient(HANG - w, 0, HANG + w, 0); for (const [q, k] of c) f.addColorStop(q, k); return f; }, box = (w, t, h, c, r) => { x.beginPath(); if (x.roundRect) x.roundRect(HANG - w, t, w * 2, h, r); else x.rect(HANG - w, t, w * 2, h); x.fillStyle = g(c, w); x.fill(); };
  box(7, -48, 96, ROUND, 1); for (const t of [-54, 43]) { box(8.6, t, 11, GILT, 2.5); } for (const y of [-25, 25]) box(8, y - 8, 16, ROUND, 1.5); for (const y of [-34.4, -17, 15.4, 32.8]) box(8.2, y, 1.7, GILT, 0.5);
};

const roundvault = {
  size: [330, 289], turn: 0.6, from: [CX - 26, 0], lands: () => 0.1, spot: (r) => [(r.seed % 2 ? 1 : -1) * (20 + ((r.seed * 29) % 36)), -16 - ((r.seed * 17) % 24)],
  words: { font: FONT, under: TXT, weight: 500, size: 0.98, big: '#fff3cf', small: '#8ff0bd', patch: [3, 10, 7], glow: 'rgba(255,205,110,.85)', at: [CX * 0.4, 2] },
  paint(v, P, T) {
    const R = T.R, shadow = (x, b, y) => { x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = b * R; x.shadowOffsetY = y * R; };
    // the wall, as wide as the card, with the doorway in it and the room behind; darker behind the heading and towards its edges
    const wall = T.layer(v.x0 - 2, v.y0 - 2, v.x1 + 2, v.y1 + 2, (x) => {
      const l = v.x0 - 2, t = v.y0 - 2, w = v.x1 - v.x0 + 4, h = v.y1 - v.y0 + 4, im = P.wall;
      if (im) {
        // its edges are marble alone: turned over and over they go on as far as the card does, and the brass lines with them
        const k = (E * 2) / (im.width * DOORWAY[2]), across = (at, size, lo, hi) => { const m = size * MARBLE, out = [[0, size, at, 1]]; for (let i = 0; at - i * m * k > lo && i < 40; i++) out.push([0, m, at - (i + 1) * m * k, i % 2 ? 1 : -1]); for (let i = 0; at + size * k + i * m * k < hi && i < 40; i++) out.push([size - m, m, at + size * k + i * m * k, i % 2 ? 1 : -1]); return out; };
        for (const [sx, sw, dx, fx] of across(CX - im.width * DOORWAY[0] * k, im.width, l, l + w)) for (const [sy, sh, dy, fy] of across(-im.height * DOORWAY[1] * k, im.height, t, t + h)) { x.save(); x.translate(fx > 0 ? dx : dx + sw * k, fy > 0 ? dy : dy + sh * k); x.scale(fx, fy); x.drawImage(im, sx, sy, sw, sh, -0.25, -0.25, sw * k + 0.5, sh * k + 0.5); x.restore(); }
      }
      else {
        x.fillStyle = '#0b1512'; x.fillRect(l, t, w, h); const n = rng(9); for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const a = CX + i * 84 - 42, b = j * 78 - 39; x.fillStyle = `rgba(${26 + n() * 14},${52 + n() * 18},${43 + n() * 14},.55)`; x.fillRect(a + 0.6, b + 0.6, 82.8, 76.8); }
        x.strokeStyle = 'rgba(214,172,96,.34)'; x.lineWidth = 0.9; for (let i = -4; i <= 5; i++) { x.beginPath(); x.moveTo(CX + i * 84 - 42, t); x.lineTo(CX + i * 84 - 42, t + h); x.moveTo(l, i * 78 - 39); x.lineTo(l + w, i * 78 - 39); x.stroke(); }
        x.save(); x.translate(CX, 0); x.save(); circle(x, RI + 1); x.clip(); if (P.inside) x.drawImage(P.inside, -RI * 1.06, -RI * 1.06, RI * 2.12, RI * 2.12); else { x.fillStyle = '#4b3a18'; x.fillRect(-RI, -RI, RI * 2, RI * 2); x.fillStyle = '#2f9a63'; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) x.fillRect(-RI + 12 + i * 44, -RI * 0.75 + j * 40, 38, 26); }
        const g = x.createRadialGradient(0, 0, RI * 0.62, 0, 0, RI); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.75)'); x.fillStyle = g; x.fillRect(-RI, -RI, RI * 2, RI * 2); x.restore();
        x.save(); shadow(x, 12, 5); band(x, E, RI, STEEL, '#87928e'); x.restore(); line(x, E - 0.6, 'rgba(255,240,200,.8)', 1.2); line(x, RI + 0.8, 'rgba(0,0,0,.7)', 1.6); brushed(x, E - 4, RI + 2, 8, 0.16); band(x, E - 1.4, E - 4, BRASS, '#b48a45'); x.restore();
      }
      const up = x.createLinearGradient(0, v.y0, 0, -E + 18); up.addColorStop(0, 'rgba(3,10,8,.86)'); up.addColorStop(0.6, 'rgba(3,10,8,.52)'); up.addColorStop(1, 'rgba(3,10,8,0)'); x.fillStyle = up; x.fillRect(l, t, w, -E + 18 - t);
      const g = x.createRadialGradient(CX, 0, E, CX, 0, E * 1.75); g.addColorStop(0, 'rgba(0,6,4,0)'); g.addColorStop(1, 'rgba(0,6,4,.78)'); x.fillStyle = g; x.fillRect(l, t, w, h);
      // and it ends softly under the door, where the card's own plate goes on
      const end = x.createLinearGradient(0, Math.min(E + 4, v.y1 - 24), 0, v.y1); end.addColorStop(0, 'rgba(0,0,0,0)'); end.addColorStop(1, '#000'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = end; x.fillRect(l, Math.min(E + 4, v.y1 - 24), w, h); x.globalCompositeOperation = 'source-over';
    });
    const door = T.layer(-RD - 14, -RD - 11, RD + 14, RD + 17, (x) => { x.save(); shadow(x, 10, 4); circle(x, RD - 0.5); x.fillStyle = '#050807'; x.fill(); x.restore(); doorArt(x, P); });
    const bed = T.disc(LR + 9, (x) => { shadow(x, 6, 3); circle(x, LR + 1.4); x.fillStyle = '#060a08'; x.fill(); });
    const rings = RINGS.map((r, j) => T.disc(r[0] + 1, (x) => ringArt(x, j, P)));
    // how the light lies on them: it stays where it is while they turn
    const sheen = T.disc(LR + 1, (x) => { circle(x, LR); if (x.createConicGradient) { const g = x.createConicGradient(-2.3, 0, 0); for (const [q, c] of [[0, 'rgba(255,255,255,.26)'], [0.09, 'rgba(255,255,255,0)'], [0.25, 'rgba(0,0,0,.30)'], [0.42, 'rgba(255,255,255,.02)'], [0.5, 'rgba(255,255,255,.17)'], [0.58, 'rgba(255,255,255,.02)'], [0.77, 'rgba(0,0,0,.34)'], [0.92, 'rgba(255,255,255,.02)'], [1, 'rgba(255,255,255,.26)']]) g.addColorStop(q, c); x.fillStyle = g; x.fill(); } });
    // the bolt of the lock: its housing on the door, and the rod that comes out of it, as long as it has to be
    const im = P.latch, HT = -RD + 3.5, latch = T.layer(-19, HT - 3, 19, HT + 34, (x) => { shadow(x, 3, 2); if (im) x.drawImage(im, 0, 0, 300, 267, -15.5, HT, 31, 27.6); else { x.fillStyle = '#b78f4f'; x.fillRect(-13, HT, 26, 25); } });
    const rod = T.layer(-9, -92, 9, 3, (x) => { x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 3 * R; x.shadowOffsetX = R; if (im) { x.drawImage(im, 110, 290, 81, 90, -ROD, -92, ROD * 2, 88.4); x.drawImage(im, 110, 380, 81, 37, -ROD, -3.8, ROD * 2, 3.8); } else { x.fillStyle = '#d9b062'; x.fillRect(-ROD, -92, ROD * 2, 92); } });
    const handle = T.layer(-44, -34, 44, 50, (x) => { shadow(x, 5, 3); if (P.handle) { const k = (17 * K) / 93.7; x.drawImage(P.handle, -210 * k, -140 * k, 420 * k, 383 * k); } else { circle(x, 17 * K); x.fillStyle = '#b78f4f'; x.fill(); } });
    // one of the twelve bolts, lying to the right, and the brass it slides into
    const bolt = T.layer(RD - 16, -7, RI + 9, 7, (x) => { if (P.rod) x.drawImage(P.rod, RD - 15, -5, RI - RD + 18, 10); else { x.fillStyle = rodFill(x, 0, 9.6, ROUND); x.fillRect(RD - 15, -4.8, RI - RD + 18, 9.6); } }), keep = T.layer(RI - 3, -9, E + 1, 9, (x) => { shadow(x, 2, 1); x.beginPath(); if (x.roundRect) x.roundRect(RI - 1, -7.4, E - RI - 3.6, 14.8, 1.6); else x.rect(RI - 1, -7.4, E - RI - 3.6, 14.8); x.fillStyle = rodFill(x, 0, 14.8, GILT); x.fill(); });
    const into = T.layer(RI - 4, -6, RI + 1, 6, (x) => { const g = x.createLinearGradient(RI - 4, 0, RI + 0.4, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.8)'); x.fillStyle = g; x.fillRect(RI - 4, -5, 5, 10); });      // where a bolt goes into the frame
    const hinge = T.layer(HANG - 13, -60, HANG + 14, 62, (x) => { shadow(x, 5, 3); column(x, P); });
    // the lamps on their pipe, from the foot up; dark until their ring is in line
    const reach = (y) => CX - Math.sqrt(E * E - y * y), pipe = T.layer(LX - LAMP - 6, -E, CX, E, (x) => {
      const run = (l, t, w, h) => { const g = w > h ? x.createLinearGradient(0, t, 0, t + h) : x.createLinearGradient(l, 0, l + w, 0); for (const [q, c] of [[0, '#33240f'], [0.3, '#cfa869'], [0.55, '#8f6a37'], [1, '#231808']]) g.addColorStop(q, c); x.fillStyle = g; x.fillRect(l, t, w, h); };
      shadow(x, 3, 2); run(LX - 2.4, lampY(4), 4.8, lampY(0) - lampY(4) + 28); for (const j of [0, 2, 4]) run(LX, lampY(j) - 2.4, reach(lampY(j)) - LX + 3, 4.8);
    });
    const lamp = T.disc(LAMP + 5, (x) => { x.save(); shadow(x, 4, 2.4); if (P.light) x.drawImage(P.light, -LAMP, -LAMP, LAMP * 2, LAMP * 2); else { circle(x, LAMP); x.fillStyle = '#b78f4f'; x.fill(); } x.restore(); circle(x, LAMP * 0.59); x.fillStyle = 'rgba(4,12,9,.62)'; x.fill(); }, 1.2);
    const glow = (c) => T.disc(LAMP * 2, (x) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, LAMP * 2); g.addColorStop(0, rgba(c, 0.5)); g.addColorStop(0.32, rgba(c, 0.34)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fillRect(-LAMP * 2, -LAMP * 2, LAMP * 4, LAMP * 4); const h = x.createRadialGradient(-2, -2, 0, 0, 0, LAMP * 0.59); h.addColorStop(0, 'rgba(255,255,255,.98)'); h.addColorStop(0.45, rgba(c.map((n) => Math.round(n + (255 - n) * 0.45)), 0.96)); h.addColorStop(1, rgba(c, 0.88)); circle(x, LAMP * 0.59); x.fillStyle = h; x.fill(); });
    // light through the gap round the door, and out of it
    const slit = (c) => T.disc(E + 22, (x) => { const g = x.createRadialGradient(0, 0, RD - 9, 0, 0, E + 21), q = (r) => (r - RD + 9) / (E + 30 - RD); g.addColorStop(0, rgba(c, 0)); g.addColorStop(q(RD), rgba(c, 0.85)); g.addColorStop(q((RD + RI) / 2), rgba(c.map((n) => Math.round(n + (255 - n) * 0.6)), 1)); g.addColorStop(q(RI), rgba(c, 0.8)); g.addColorStop(q(RI + 8), rgba(c, 0.26)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fillRect(-E - 22, -E - 22, E * 2 + 44, E * 2 + 44); }, 0.7);
    const leaf = document.createElement('canvas'); leaf.width = leaf.height = Math.ceil(E * 2 * R);
    return { wall, door, bed, rings, sheen, latch, rod, handle, bolt, keep, into, hinge, pipe, lamp, mint: glow(MINT), gold: glow(GOLD), slits: [slit(MINT), slit(GOLD)], leaf, trolley: P.trolley || null, cash: P.cash || null, R, P };
  },
  draw(x, S, A) {
    const { t, blk, open } = S; put(x, A.wall); put(x, A.pipe);
    // a lamp for every ring: lit once it is in line, filling up on the way there; a share lights them in passing, as far as it came
    let next = 0; while (next < LOCK_COUNT && S.step(next) > 0.5) next++;
    for (let j = 0; j < LOCK_COUNT; j++) {
      x.save(); x.translate(LX, lampY(j)); put(x, A.lamp); let on = S.step(j), gold = 0;
      for (const r of S.runs) { const most = C(r.f * LOCK_COUNT - j, 0, 1), q = r.age - 0.09 * j; if (most <= 0 || q < 0) continue; const e = most * Math.exp(-q / (r.best ? 0.5 : 0.22)); on = Math.max(on, e); if (r.best) gold = Math.max(gold, e); } if (blk > 0.4) { on = 1; gold = S.calm ? 1 : 0.5 + 0.5 * Math.sin(t * 8 - j * 1.3); }
      const some = j === next && blk < 0 ? S.part(j) * 0.94 : 0; if (some > 0.02 && on < 0.95) { x.save(); circle(x, LAMP * 0.58); x.clip(); x.fillStyle = rgba(MINT, 0.62); const h = LAMP * 1.16; x.fillRect(-LAMP, h / 2 - h * some, LAMP * 2, h * some); x.fillStyle = 'rgba(225,255,240,.8)'; x.fillRect(-LAMP, h / 2 - h * some, LAMP * 2, 0.9); x.restore(); }
      for (const [L, a] of [[A.mint, on * (1 - gold)], [A.gold, on * gold]]) if (a > 0.02) { x.globalAlpha = Math.min(1, a); put(x, L); } x.restore();
      if (S.view.labels && S.net > 0) { const lit = S.step(j) > 0.5, last = j === LOCK_COUNT - 1; tag(x, S.diff(j), LX, lampY(j) + LAMP + 7, { font: TXT, size: Math.max(10, 9.4 * S.px), pad: 4, least: 34, r: 2, fill: '#0b110e', line: lit ? 'rgba(110,255,180,.9)' : last ? 'rgba(236,199,126,.95)' : 'rgba(226,204,164,.45)', ink: lit ? '#b9ffd9' : last ? '#f6dc9a' : '#cfdcd4' }); if (last) { x.font = `700 ${Math.max(8.6, 8.2 * S.px)}px ${TXT}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#f6dc9a'; x.fillText(S.text.block, LX, lampY(j) - LAMP - 3.4, 56); } }
    }
    x.save(); x.translate(CX, 0);
    // the room behind the door: dark while it is shut
    if (open < 1) { circle(x, RI + 0.6); x.fillStyle = `rgba(2,6,5,${1 - open})`; x.fill(); }
    if (open > 0) shine(x, -16, -20, 150, GOLD, (0.13 + 0.03 * Math.sin(t * 5)) * open);
    // the gap: the more rings in line, the more light in it; gold once the last one is
    const back = blk >= 0 ? (i) => { const o = C((blk - CRACK.unlock - 0.045 * i) / 0.13, 0, 1), s = C((blk - CRACK.closed - 0.05 - 0.035 * i) / 0.13, 0, 1); return S.calm ? 1 : EASE.io(o) * (1 - EASE.io(s)); } : () => 0;
    { const done = blk > CRACK.unlock ? C((blk - CRACK.unlock) / 0.5, 0, 1) * (blk > CRACK.shut ? C((CRACK.closed + 0.5 - blk) / 1.2, 0, 1) : 1) : 0; let lit = 0; for (let j = 0; j < LOCK_COUNT; j++) lit += S.step(j); let come = 0; for (const r of S.runs) come = Math.max(come, r.f * Math.exp(-r.age * 3));
      const m = C(0.10 * lit + 0.45 * come, 0, 1) * (1 - done) * (S.calm ? 1 : 0.93 + 0.07 * Math.sin(t * 2.3)); x.save(); x.globalCompositeOperation = 'lighter'; if (m > 0.01) { x.globalAlpha = m; put(x, A.slits[0]); } if (done > 0.01 && open < 1) { x.globalAlpha = done * (0.86 - 0.5 * open); put(x, A.slits[1]); } x.restore(); }
    for (let i = 0; i < BOLTS; i++) { const o = back(i); x.save(); x.rotate(boltAt(i)); if (o < 0.99) { x.save(); x.beginPath(); x.rect(0, -8, A.P.wall ? RI + 0.4 : E, 16); x.clip(); x.translate(-12.5 * o, 0); put(x, A.bolt); x.translate(12.5 * o, 0); if (A.P.wall && o < 0.4) put(x, A.into); x.restore(); } if (!A.P.wall) put(x, A.keep); x.restore(); }      // the painted frame has holes for them
    if (open <= 0.001) { put(x, A.door); front(x, S, A); }
    else ajar(x, S, A);
    put(x, A.hinge);
    if (S.text.vault && S.view.labels) tag(x, `${S.text.vault} ${S.won + 1}`, 0, 125.4, { font: TXT, size: 9, pad: 7, fill: '#0b0f0d', line: '#d9b062', ink: '#f6dc9a' });
    x.restore();
    // vaults opened before: their cash, on its trolley in front of it
    const n = Math.ceil(S.pile - 1e-6); if (n > 0) {
      const late = n === 1 ? 1 - C(S.pile, 0, 1) : 0, w = 62, h = A.trolley ? (w * A.trolley.height) / A.trolley.width : 24, l = CX + E - w + 4 + 90 * EASE.io(late), b = E + 6;
      x.save(); x.fillStyle = 'rgba(0,4,3,.6)'; x.beginPath(); x.ellipse(l + w / 2, b - 1, w * 0.46, 3.4, 0, 0, TAU); x.fill(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 6 * A.R; if (A.trolley) x.drawImage(A.trolley, l, b - h, w, h); else if (A.cash) x.drawImage(A.cash, l + 13, b - 22, 36, 22.3); x.restore();
      if (n > 1) tag(x, `×${n}`, l + w * 0.56, b - h - 5, { font: TXT, size: Math.max(9.4, 9 * S.px), pad: 4, fill: '#0b0f0d', line: '#d9b062', ink: '#f6dc9a' });
    }
  },
};
// what is on the door: the lock, its bolt, the handle, the arms of the hinge
function front(x, S, A) {
  const { blk } = S; let next = 0; while (next < LOCK_COUNT && S.step(next) > 0.5) next++; arms(x, A.P); put(x, A.bed);
  // the light behind the rings, the rings, the bolt in their notches
  const seed = rng(7 + S.won * 13); for (let j = 0; j < LOCK_COUNT; j++) {
    const o = EASE.io(S.step(j)), dir = j % 2 ? -1 : 1, a0 = 0.9 + seed() * 4.4, free = norm(a0 + S.spin * dir * (0.55 + 0.13 * j)), a = free * (1 - o) * (j === next ? 1 - 0.72 * S.part(j) : 1), [ro, ri] = RINGS[j];
    if (o > 0.02) { x.fillStyle = `rgba(90,255,170,${0.85 * o})`; x.fillRect(-SLOT, -ro, SLOT * 2, ro - ri); shine(x, 0, -(ro + ri) / 2, 19, MINT, 0.6 * o); }
    x.save(); x.rotate(a); put(x, A.rings[j]); x.restore(); if (o > 0 && o < 1) { x.save(); x.globalAlpha = Math.sin(Math.PI * o) * 0.45; ringPath(x, RINGS[j]); x.fillStyle = '#eafff4'; x.fill(); x.restore(); }
  }
  put(x, A.sheen);
  let tip = -LR + 3; for (let j = 0; j < LOCK_COUNT; j++) { const o = C((S.step(j) - 0.55) / 0.45, 0, 1); if (o > 0) tip = mix(tip, -(j === LOCK_COUNT - 1 ? HUB : RINGS[j][1] - 0.5), EASE.drop(o)); } if (blk < 0) for (const r of S.runs) { const q = r.age / 0.34; if (q < 1) tip += Math.sin(q * Math.PI) * 4 * r.f; }
  x.save(); x.beginPath(); x.rect(-10, -RD + 16, 20, 120); x.clip(); x.drawImage(A.rod.c, A.rod.x0, A.rod.y0 + tip, A.rod.w, A.rod.h); x.restore();
  // the handle: it gives a little on every share, and turns once the bolt is home
  let give = 0; for (const r of S.runs) { const q = r.age / 0.5; if (q < 1) give += Math.sin(q * Math.PI * 2) * (1 - q) * 0.16 * (0.4 + r.f); } if (blk >= 0) give = blk < 5 ? 2.094 * EASE.io((blk - 0.42) / 0.7) : blk > 9.6 ? 2.094 * (1 - EASE.io((blk - 9.95) / 0.6)) : 2.094;
  x.save(); x.rotate(S.calm ? 0 : give); put(x, A.handle); x.restore(); if (blk > 0.3) shine(x, 0, 0, 56, MINT, 0.6 * C(1.6 - blk * 0.25, 0, 1)); put(x, A.latch);
}
// the door on its way out: hung on the right, its front a strip at a time, and all of its thickness
function ajar(x, S, A) {
  const th = SWING * S.open, c = Math.cos(th), s = Math.sin(th), d = A.leaf, y = d.getContext('2d'), R = A.R, N = 64;
  // where a point of it is seen: across and down from its middle, and how deep
  const pt = (px, v, k = 0) => { const a = HANG - px, Z = a * s - k * c, q = DEEP / (DEEP - Z); return [(HANG - a * c - k * s) * q, v * q, q]; }, rim = (r, a, k) => pt(-r * Math.cos(a), r * Math.sin(a), k);
  y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, d.width, d.height); y.setTransform(R, 0, 0, R, E * R, E * R); y.save(); circle(y, RD); y.clip(); put(y, A.door); y.restore(); front(y, S, A);
  // its shadow in the doorway
  { const e = rim(THICK[2][0], 0, THICK[2][2])[0]; x.save(); circle(x, RI); x.clip(); const sh = x.createLinearGradient(e + 6, 0, e - 58 * s, 0); sh.addColorStop(0, `rgba(0,0,0,${0.85 * s})`); sh.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = sh; x.fillRect(e - 58 * s, -RI, 300, RI * 2); x.restore(); }
  // its side, from the back to the front: turned steel in three steps, brass at their edges
  const drum = (r, k0, k1, kind) => {
    const h = rim(r, Math.PI / 2, (k0 + k1) / 2)[1], g = x.createLinearGradient(0, -h, 0, h); for (const [q, f] of SIDE) g.addColorStop(q, f[kind]);
    x.beginPath(); for (const [k, way] of [[k0, 1], [k1, -1]]) for (let i = 0; i <= 40; i++) { const p = rim(r, way * (-Math.PI / 2 + (i / 40) * Math.PI), k); x.lineTo(p[0], p[1]); } x.closePath(); x.fillStyle = g; x.fill();
  };
  for (let i = THICK.length - 1; i >= 0; i--) {
    const [r, k0, k1] = THICK[i]; drum(r, k0, k1, 'steel'); drum(r, k1 - 1.8, k1, 'brass'); if (i) { drum(r, k0, k0 + 2.6, 'dim'); } else drum(r, 0, 1.4, 'steel');
    // the bolts in the second step, drawn in: a brass ring, and the end of the bolt in it
    if (i === 1) for (let b = 0; b < BOLTS; b++) { const a = norm(Math.PI - boltAt(b)); if (Math.abs(a) > 1.45) continue; const m = Math.cos(a), k = (k0 + k1) / 2 + 0.4, p = rim(r + 0.4, a, k), h = rim(r + 2.4, a, k), w = 7 * s * p[2], v = 7 * m * p[2]; x.beginPath(); x.ellipse(p[0], p[1], w, v, 0, 0, TAU); x.fillStyle = '#a98349'; x.fill(); x.lineWidth = 0.7; x.strokeStyle = 'rgba(245,218,166,.75)'; x.stroke(); x.beginPath(); x.ellipse(p[0], p[1], w * 0.76, v * 0.76, 0, 0, TAU); x.fillStyle = '#0b0f0e'; x.fill(); const g = x.createRadialGradient(h[0] - w * 0.2, h[1] - v * 0.25, 0.2, h[0], h[1], Math.max(w, v) * 0.66); g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#c6d1cc'); g.addColorStop(1, '#4b5652'); x.beginPath(); x.ellipse(h[0], h[1], w * 0.62, v * 0.62, 0, 0, TAU); x.fillStyle = g; x.fill(); }
  }
  // the front, turned away from the light
  const L = -RD - 2, W = HANG - L; for (let i = 0; i < N; i++) { const p0 = L + (i / N) * W, p1 = p0 + W / N, a = pt(p0, 0), b = pt(p1, 0), q = pt((p0 + p1) / 2, 0)[2]; if (b[0] - a[0] > 0.002) { const more = 0.6, k = (b[0] - a[0]) / (p1 - p0); x.drawImage(d, (p0 - more + E) * R, 0, (W / N + more * 2) * R, d.height, a[0] - more * k, -E * q, b[0] - a[0] + more * 2 * k, E * 2 * q); } }
  x.beginPath(); for (let i = 0; i <= 60; i++) { const p = rim(RD, (i / 60) * TAU, 0); if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); } x.closePath(); x.fillStyle = `rgba(2,8,5,${0.55 * s})`; x.fill();
}
export const createRoundVault = stepScene(roundvault);
export const roundVaultPictures = { wall: '/vault/doorway.webp?v=bd982d9b', door: '/vault/door.webp?v=d11335cf', column: '/vault/column.webp?v=c44c0eb3', arms: '/vault/arms.webp?v=2b9e3a08', rod: '/vault/rod.webp?v=df4b0ffc', rings: '/vault/lock.webp?v=bb91b65a', latch: '/vault/latch.webp?v=97a8dff8', handle: '/vault/handle.webp?v=44b7d9a0', light: '/vault/light.webp?v=aeb17464', trolley: '/vault/trolley.webp?v=1b055abc' };
