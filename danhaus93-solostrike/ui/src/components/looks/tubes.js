// The Vault's pneumatic tubes (decks.js): from every pool's safe a glass tube goes up, over
// and into your bank. Gavin: "Maybe have the central pool a bank? and the pools/vaults tube
// into it?" They stand as still as the safes do; a share sends a capsule of cash through one.
//
// The first circle's go into the roof of the bank. On a big network the bank stands on a tower
// of deposit boxes, and the floors below send theirs into its wall.
import { PORT } from './bank.js';
import { SIZE, tallOf } from './safe.js';

const RUN = 1.34, BEND = 0.16, WIDE = 0.056;                                  // how high they run over the first circle; how they bend; their radius
export const OVER = RUN + WIDE + 0.03;

// corners [r, h] in the upright plane through the tower's axis, with round bends, as points
function bends(P, rad) {
  const out = [P[0]], way = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };
  for (let i = 1; i < P.length - 1; i++) {
    const a = way(P[i - 1], P[i]), b = way(P[i], P[i + 1]), q = Math.min(rad, a[2] * (i > 1 ? 0.5 : 0.96), b[2] * (i < P.length - 2 ? 0.5 : 0.96)), c = [P[i][0] - a[0] * q + b[0] * q, P[i][1] - a[1] * q + b[1] * q];
    for (let k = 0; k <= 7; k++) { const t = (k / 7) * (Math.PI / 2); out.push([c[0] - b[0] * q * Math.cos(t) + a[0] * q * Math.sin(t), c[1] - b[1] * q * Math.cos(t) + a[1] * q * Math.sin(t)]); }
  }
  out.push(P[P.length - 1]); return out;
}
// the tube of pool p on the screen: its points, how far along each is (deck units), and whether it ends in the wall
export function route(E, p, scale) {
  const h0 = p.y + tallOf(SIZE.other) * scale * E.near(E.at(p.x, p.z, p.y).z), up = E.tall; let P, wall = null;
  if (p.f === 1) P = [[p.r, h0], [p.r, p.y + RUN * scale], [PORT.r * scale, p.y + RUN * scale], [PORT.r * scale, p.y + PORT.h * scale]];
  else {
    const R = E.floors[p.f - 2].R, y = h0 + 0.24;
    if (y < p.y + up - 0.09) { P = [[p.r, h0], [p.r, y], [R, y]]; wall = [R, y]; }
    else { const Y = Math.max(y, p.y + up + 0.2); P = [[p.r, h0], [p.r, Y], [R - 0.1, Y], [R - 0.1, p.y + up]]; }
  }
  const pts = bends(P, BEND), ca = Math.cos(p.a), sa = Math.sin(p.a), out = []; let l = 0;
  pts.forEach((q, i) => { if (i) l += Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]); const s = E.at(ca * q[0], sa * q[0], q[1]); out.push([s.x, s.y, l]); });
  return { pts: out, long: l, w: 2 * WIDE * E.unit() * scale, wall, a: p.a };
}
// the part of it from s0 to s1 as a line
const part = (c, T, s0, s1) => {
  const P = T.pts; let on = false; c.beginPath();
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], d = b[2] - a[2] || 1e-6; if (b[2] < s0 || a[2] > s1) continue;
    const q0 = Math.max(0, (s0 - a[2]) / d), q1 = Math.min(1, (s1 - a[2]) / d);
    if (!on) { c.moveTo(a[0] + (b[0] - a[0]) * q0, a[1] + (b[1] - a[1]) * q0); on = true; }
    c.lineTo(a[0] + (b[0] - a[0]) * q1, a[1] + (b[1] - a[1]) * q1);
  }
};
const whereAt = (T, s) => { const P = T.pts; for (let i = 1; i < P.length; i++) if (s <= P[i][2] || i === P.length - 1) { const a = P[i - 1], b = P[i], q = Math.max(0, Math.min(1, (s - a[2]) / (b[2] - a[2] || 1e-6))); return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, Math.atan2(b[1] - a[1], b[0] - a[0])]; } return [P[0][0], P[0][1], 0]; };
const ring = (c, T, s, len, k) => { for (const [v, w, o] of [['#2a1a06', 1.62, 0], ['#a87a30', 1.4, 0], ['#fbe6ae', 0.34, -0.3]]) { part(c, T, s - len / 2 - (o ? 0 : 0.006), s + len / 2 + (o ? 0 : 0.006)); c.save(); if (o) c.translate(o * T.w * k, o * T.w * k); c.strokeStyle = v; c.lineWidth = T.w * w * k; c.stroke(); c.restore(); } };

export function drawTube(E, p, scale) {
  const c = E.ctx, T = route(E, p, scale), w = T.w, a = T.pts[0], b = T.pts[T.pts.length - 1], x0 = Math.min(a[0], b[0]), y0 = Math.min(...T.pts.map((q) => q[1]));
  if (E.away(x0 - w, y0 - w, Math.abs(a[0] - b[0]) + 2 * w, Math.max(a[1], b[1]) - y0 + 2 * w)) return;
  c.save(); c.lineCap = 'butt'; c.lineJoin = 'round';
  if (T.wall) {
    // the brass mouth in the wall it goes into
    const s = E.at(Math.cos(p.a) * T.wall[0], Math.sin(p.a) * T.wall[0], T.wall[1]), cs = E.cs, u = E.unit() * scale, tx = -Math.sin(p.a), tz = Math.cos(p.a);
    c.save(); c.transform((tx * cs.c - tz * cs.s) * u, (tx * cs.s + tz * cs.c) * cs.p * u, 0, cs.h * u, s.x, s.y); for (const [r, v] of [[0.1, '#2a1a06'], [0.09, '#c79a4b'], [0.066, '#5a3c12'], [0.056, '#0a0f0c']]) { c.fillStyle = v; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); } c.restore();
  }
  part(c, T, 0, T.long);
  // glass: its edge catches the light, inside it is dark, and a shine runs along it
  for (const [v, k] of w > 3 ? [['rgba(2,10,6,.42)', 1.3], ['#b9e6cf', 1], ['#17392b', 0.74], ['rgba(120,214,168,.22)', 0.42]] : [['rgba(2,10,6,.42)', 1.5], ['#b9e6cf', 1.1], ['#1d4635', 0.55]]) { c.strokeStyle = v; c.lineWidth = Math.max(0.5, w * k); c.stroke(); }
  if (w > 3) { c.save(); c.translate(-w * 0.15, -w * 0.15); part(c, T, 0.02, T.long - 0.02); c.strokeStyle = 'rgba(255,255,255,.72)'; c.lineWidth = Math.max(0.6, w * 0.13); c.stroke(); c.restore(); }
  if (w > 2.4) { ring(c, T, 0.017, 0.05, 1); ring(c, T, T.long - 0.017, 0.05, 1); if (T.long > 1) for (const s of [0.36, 0.72]) ring(c, T, T.long * s, 0.032, 0.9); }
  c.restore();
}
// the capsule on its way, s: 0..1
export function drawCapsule(E, p, scale, s, im, glow, light) {
  const c = E.ctx, T = route(E, p, scale), w = T.w, h = w * 0.9, l = h * 2.05, d = s * T.long, [x, y, a] = whereAt(T, d);
  // on its way behind the tower it is out of sight
  if (p.f > 1) { const F = E.floors[p.f - 2], o = E.at(0, 0, F.y), R = F.R * E.unit(), q = (x - o.x) / R; if (E.at(p.x, p.z).z < 0 && Math.abs(q) < 1 && y > o.y - Math.sqrt(1 - q * q) * R * E.cs.p) return; }
  const show = Math.min(1, s / 0.05, (1 - s) / 0.05); if (show <= 0) return;
  c.save(); c.globalAlpha = show; c.lineCap = 'round';
  for (let i = 0; i < 4; i++) { part(c, T, Math.max(0, d - 0.1 * (i + 1)), Math.max(0, d - 0.1 * i)); c.strokeStyle = `rgba(${light},${0.5 - i * 0.12})`; c.lineWidth = w * (0.5 - i * 0.07); c.lineCap = 'butt'; c.stroke(); }
  c.globalCompositeOperation = 'lighter'; glow(c, x, y, w * 1.7, light, 0.4); c.globalCompositeOperation = 'source-over';
  c.save(); c.translate(x, y); c.rotate(a);
  if (im && w > 3) c.drawImage(E.sized(im, h * E.D), -l / 2, -h / 2, l, h);
  else { c.fillStyle = '#9be0b4'; c.fillRect(-l * 0.4, -h * 0.4, l * 0.8, h * 0.8); c.fillStyle = '#f3d690'; c.fillRect(-l / 2, -h / 2, l * 0.2, h); c.fillRect(l * 0.3, -h / 2, l * 0.2, h); }
  c.restore();
  // it runs inside the glass
  c.translate(-w * 0.15, -w * 0.15); part(c, T, Math.max(0, d - 0.17), Math.min(T.long, d + 0.17)); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = Math.max(0.6, w * 0.12); c.stroke();
  c.restore();
}
