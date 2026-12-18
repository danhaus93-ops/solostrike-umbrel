// The Holidays theme's painted art: sprite sheets in public/holiday/, laid
// out in holiday-sheets.js. A sheet starts loading the first time something
// asks for it. Until it has loaded, or if it can't, every paint function
// below draws nothing and returns false, and the caller draws its own drawn
// version instead (holiday-decor.js, holiday-art.js).
import { SHEETS } from './holiday-sheets.js';

const TAU = Math.PI * 2;
const loaded = {};

function sheet(name) {
  if (typeof Image !== 'function' || !SHEETS[name]) return null;
  let sp = loaded[name];
  if (!sp) {
    const img = new Image();
    sp = loaded[name] = { img, ready: false };
    img.decoding = 'async';
    img.onload = () => { sp.ready = img.naturalWidth > 0; };
    img.src = `/holiday/${name}.webp?v=${SHEETS[name].v}`;
  }
  return sp.ready ? sp : null;
}

// Start loading a scene's sheets as soon as it opens
export function preload(names) {
  for (const n of names) sheet(n);
}

// cell r of a sheet with its top left at (x, y), k times its size
function cell(ctx, sp, r, x, y, k) {
  ctx.drawImage(sp.img, r[0], r[1], r[2], r[3], x, y, r[2] * k, r[3] * k);
}

// Piece i of a sheet, scaled so its `by` side is `size`, placed with the
// point (ax, ay) of it (fractions of its width and height) on the origin
function piece(ctx, name, i, size, ax = 0.5, ay = 0.5) {
  const sp = sheet(name);
  if (!sp) return false;
  const m = SHEETS[name];
  const r = m.r[((i % m.r.length) + m.r.length) % m.r.length];
  const k = size / m.n;
  cell(ctx, sp, r, -r[2] * k * ax, -r[3] * k * ay, k);
  return true;
}

const pickOf = (name, seed) => Math.floor((((seed % 1) + 1) % 1) * SHEETS[name].r.length);

// ── falling and piling pieces ─────────────────────────────────────────────
// s is the size the drawn version uses; seed (0..1) picks which picture

export function paintFlake(ctx, s, seed) {
  return piece(ctx, 'flakes', pickOf('flakes', seed), s * 1.2);
}

// turn: the leaf tumbling, 1 face on, 0 edge on, -1 its back
export function paintLeaf(ctx, s, seed, turn = 1) {
  if (!sheet('leaves')) return false;
  ctx.save();
  ctx.scale(Math.max(0.14, Math.abs(turn)) * (turn < 0 ? -1 : 1), 1);
  piece(ctx, 'leaves', pickOf('leaves', seed), s * 1.15);
  ctx.restore();
  return true;
}

// upright, like the drawn egg (the pictures lie on their side)
export function paintEgg(ctx, s, seed) {
  if (!sheet('eggs')) return false;
  ctx.save();
  ctx.rotate(-Math.PI / 2);
  piece(ctx, 'eggs', pickOf('eggs', seed), s);
  ctx.restore();
  return true;
}

// ── props ────────────────────────────────────────────────────────────────

// Christmas bulb i, hanging from the origin, h tall with its socket
export function paintBulb(ctx, i, h) {
  return piece(ctx, 'bulbs', i, h, 0.5, 0);
}

// jack-o'-lantern i standing on the origin, w wide
export function paintPumpkin(ctx, i, w) {
  return piece(ctx, 'pumpkins', i, w, 0.5, 1);
}

// flower i standing on the origin, h tall, swaying from its stem's foot
export function paintFlower(ctx, i, h, sway) {
  if (!sheet('flowers')) return false;
  ctx.save();
  ctx.rotate(sway);
  piece(ctx, 'flowers', i, h, 0.5, 1);
  ctx.restore();
  return true;
}

// a bat w wide, wings up while flap > 0 and down after
export function paintBat(ctx, w, flap) {
  return piece(ctx, 'bat', flap > 0 ? 0 : 1, w);
}

// the spider hanging by its thread from the origin, w wide
export function paintSpider(ctx, w) {
  return piece(ctx, 'spider', 0, w, 0.5, 0.08);
}

// ── visitors: (ctx, s, t) like the drawn ones, facing right ──────────────

function shadow(ctx, rx) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 0.5, rx, Math.max(1.2, rx * 0.09), 0, 0, TAU);
  ctx.fill();
}

// a two-frame walker, standing on the origin, h tall, `rate` steps a second
function walker(ctx, name, h, t, rate, shadowW) {
  const sp = sheet(name);
  if (!sp) return false;
  const m = SHEETS[name], step = t * rate, r = m.r[Math.floor(step) % 2], k = h / m.n;
  shadow(ctx, r[2] * k * shadowW);
  cell(ctx, sp, r, -r[2] * k / 2, -r[3] * k - Math.abs(Math.sin(step * Math.PI)) * h * 0.012, k);
  return true;
}

export function paintTurkey(ctx, s, t) {
  return walker(ctx, 'turkey', s * 1.12, t, 3.4, 0.34);
}

export function paintLeprechaun(ctx, s, t) {
  return walker(ctx, 'leprechaun', s * 1.08, t, 2.8, 0.3);
}

// the witch on her broom, centred on the origin, her cape flapping
export function paintWitch(ctx, s, t) {
  const sp = sheet('witch');
  if (!sp) return false;
  const m = SHEETS.witch, r = m.r[Math.floor(t * 3) % 2], k = (s * 1.25) / m.n;
  cell(ctx, sp, r, -r[2] * k / 2, -r[3] * k / 2, k);
  return true;
}

// a trail of twinkling stardust behind the sleigh, ending at (x, y)
function stardust(ctx, x, y, s, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 12; i++) {
    const px = x - i * s * 0.11, py = y + Math.sin(t * 5 + i * 0.9) * s * 0.04 + i * s * 0.012;
    const a = (1 - i / 12) * (0.5 + 0.5 * Math.sin(t * 9 + i * 2.3));
    const r = s * (0.025 + (i % 3) * 0.012);
    ctx.globalAlpha = a * 0.7;
    ctx.fillStyle = 'rgba(255,214,90,0.55)';
    ctx.beginPath();
    ctx.arc(px, py, r * 1.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FFF6D8';
    ctx.beginPath();
    ctx.moveTo(px - r * 2.6, py);
    ctx.lineTo(px, py - r * 0.5);
    ctx.lineTo(px + r * 2.6, py);
    ctx.lineTo(px, py + r * 0.5);
    ctx.closePath();
    ctx.moveTo(px, py - r * 2.6);
    ctx.lineTo(px + r * 0.5, py);
    ctx.lineTo(px, py + r * 2.6);
    ctx.lineTo(px - r * 0.5, py);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Santa's sleigh centred on the origin, the team of four galloping ahead of
// it (to +x), each a little higher than the one behind, on traces from the
// reins to their harness
export function paintSleigh(ctx, s, t) {
  const sl = sheet('sleigh'), rd = sheet('reindeer');
  if (!sl || !rd) return false;
  const S = SHEETS.sleigh, R = SHEETS.reindeer;
  const ks = (s * 1.3) / S.n, kr = (s * 0.98) / R.n;
  const sw = S.r[0][2] * ks, sh = S.r[0][3] * ks;
  const sx = -sw / 2, sy = -sh / 2;
  const reins = S.reins.map(([x, y]) => [sx + x * ks, sy + y * ks]);
  const step = R.r[0][2] * kr * 0.8;
  const team = [0, 1, 2, 3].map((i) => {
    const g = t * 7 + (i % 2);
    const x = reins[0][0] + s * 0.06 + i * step;
    const y = reins[0][1] - R.hitch[1] * kr - i * s * 0.1 + Math.sin(g * Math.PI) * s * 0.02;
    return { f: Math.floor(g) % 2, x, y, hx: x + R.hitch[0] * kr, hy: y + R.hitch[1] * kr };
  });
  stardust(ctx, sx + sw * 0.08, sy + sh * 0.7, s, t);
  ctx.lineCap = 'round';
  for (const [w, color] of [[Math.max(1.4, s * 0.034), '#3C2412'], [Math.max(0.7, s * 0.016), '#B27A3E']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    reins.forEach(([x, y], j) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (const r of team) ctx.lineTo(r.hx, r.hy + (j ? 1.5 : -0.5));
      ctx.stroke();
    });
  }
  for (let i = team.length - 1; i >= 0; i--) cell(ctx, rd, R.r[team[i].f], team[i].x, team[i].y, kr);
  cell(ctx, sl, S.r[Math.floor(t * 1.7) % 2], sx, sy, ks);
  return true;
}
