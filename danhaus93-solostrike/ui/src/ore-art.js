// The block the pickaxe strikes in the Steampunk theme (3.9.34), painted by Gavin: rock whose veins glow orange on
// LoneStrike (gold until Gavin had it otherwise: Bitcoin is no metal), emerald on LoneStrike Cash. Small ones on the Hunt card, one large
// one in the celebration of a found block, which breaks it up. Until its picture has
// come these draw nothing and say so, and the plain block is drawn as before.
import { IS_CASH } from './coin.js';

const FILES = IS_CASH
  ? ['/ore/green1.webp?v=834aeceb', '/ore/green2.webp?v=54354a35', '/ore/green3.webp?v=98ad1cf0']
  : ['/ore/ember1.webp?v=b953bc3c', '/ore/ember2.webp?v=3d898ac8', '/ore/ember3.webp?v=49ae43dd'];
export const ORE = FILES;            // the same blocks, for the carts of the Bitcoin Network card (cards/art.jsx)
export const ORE_GLOW = IS_CASH ? '62, 224, 146' : '255, 132, 40';
// what flies off it: more rock than ore
export const oreChip = (shade) => (IS_CASH
  ? (shade < 0.34 ? '#4b525a' : shade < 0.62 ? '#33383e' : shade < 0.86 ? '#2FD489' : '#A7FBE0')
  : (shade < 0.34 ? '#4a423c' : shade < 0.62 ? '#2e2823' : shade < 0.86 ? '#FF7A1F' : '#FFC27A'));

// LoneStrike Cash's own looks have their own things under the pickaxe, painted for them: in
// Greenback blocks of rock and a pickaxe an engraver cut, all in ink; in The Vault three
// strongboxes, with banknotes flying out of them; in High Roller dice, which break into chips;
// in Jade Temple raw jade, gold in rock and a polished cube
const INK = '18,58,43', PAPER = '#eff4e6';
const flake = (ctx, sh) => { ctx.beginPath(); sh.verts.forEach((v, n) => (n ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y))); ctx.closePath(); };
const note = {
  files: ['/note/rock1.webp?v=dda85606', '/note/rock2.webp?v=5600959f', '/note/rock3.webp?v=56976311'], pick: '/note/pick.webp?v=a6196c72', crack: INK, across: 3.7,
  halo(ctx, x, y, r, a, hit) { if (hit > 0 && hit < 0.75) burst(ctx, x, y, r * 0.62, r * (0.8 + hit * 0.7), 22, '165,52,31', a * 2.6 * (1 - hit / 0.75), Math.max(0.9, r * 0.022)); },
  chip(ctx, sh) { flake(ctx, sh); ctx.fillStyle = sh.shade < 0.5 ? PAPER : `rgb(${INK})`; ctx.fill(); ctx.strokeStyle = `rgb(${INK})`; ctx.lineWidth = 0.55; ctx.stroke(); },
};
const vault = {
  files: ['/vault/strong1.webp?v=7e677323', '/vault/strong2.webp?v=92cfea61', '/vault/strong3.webp?v=233925f1'], crack: '226,255,214', across: 3.8,
  halo(ctx, x, y, r, a, hit) { const g = ctx.createRadialGradient(x, y, 0, x, y, r * (1 + hit * 0.25)), k = a * (0.7 + 2.2 * (hit > 0 ? 1 - hit : 0)); g.addColorStop(0, `rgba(170,255,205,${Math.min(0.95, k)})`); g.addColorStop(0.45, `rgba(90,240,165,${Math.min(0.6, k * 0.42)})`); g.addColorStop(1, 'rgba(60,220,140,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, Math.PI * 2); ctx.fill(); },
  chip(ctx, sh) {
    if (sh.shade > 0.72) { flake(ctx, sh); ctx.fillStyle = sh.shade > 0.86 ? '#e3b75f' : '#8d9a93'; ctx.fill(); return; }
    // a banknote, turning over as it falls
    const w = 5.2, h = w * (0.16 + 0.36 * Math.abs(Math.cos(sh.rot * 3 + sh.spin))); ctx.fillStyle = '#e7f1dd'; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.fillStyle = '#3d9a68'; ctx.fillRect(-w / 2 + 0.35, -h / 2 + 0.3, w - 0.7, Math.max(0.2, h - 0.6)); ctx.fillStyle = '#d9f3e0'; ctx.beginPath(); ctx.ellipse(0, 0, 0.8, Math.min(0.8, h * 0.32), 0, 0, Math.PI * 2); ctx.fill();
  },
};
const shine = (inner, outer) => (ctx, x, y, r, a, hit) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r * (1 + hit * 0.25)), k = a * (0.7 + 2.2 * (hit > 0 ? 1 - hit : 0)); g.addColorStop(0, `rgba(${inner},${Math.min(0.95, k)})`); g.addColorStop(0.45, `rgba(${outer},${Math.min(0.6, k * 0.42)})`); g.addColorStop(1, `rgba(${outer},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, Math.PI * 2); ctx.fill(); };
const roll = {
  files: ['/roll/die1.webp?v=c9df909b', '/roll/die2.webp?v=4dc02deb', '/roll/die3.webp?v=dc6ab1a0'], pick: '/roll/pick.webp?v=8c729a88', crack: '255,240,190', across: 3.9, halo: shine('255,240,196', '255,206,120'),
  chip(ctx, sh) {
    if (sh.shade > 0.7) { flake(ctx, sh); ctx.fillStyle = sh.shade > 0.86 ? '#ffe9b0' : '#d9a441'; ctx.fill(); return; }
    // a chip, turning over as it falls
    const r = 2.9, f = 0.22 + 0.78 * Math.abs(Math.cos(sh.rot * 3 + sh.spin)); ctx.save(); ctx.scale(1, f); ctx.fillStyle = sh.shade < 0.24 ? '#a81f2b' : sh.shade < 0.5 ? '#0f7a4c' : '#1a1c1a'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fbf4e0'; ctx.lineWidth = 1; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, r * 0.84, i * 1.571, i * 1.571 + 0.6); ctx.stroke(); } ctx.fillStyle = '#fbf4e0'; ctx.beginPath(); ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  },
};
const jade = {
  files: ['/jade/rock1.webp?v=735b22a8', '/jade/rock2.webp?v=a817c444', '/jade/rock3.webp?v=283a6e64'], pick: '/jade/pick.webp?v=381a5afb', crack: '190,255,214', across: 3.8, halo: shine('200,255,222', '84,232,160'),
  chip(ctx, sh) { flake(ctx, sh); ctx.fillStyle = sh.shade < 0.22 ? '#4a463e' : sh.shade < 0.44 ? '#2f2c27' : sh.shade < 0.70 ? '#1f8f60' : sh.shade < 0.9 ? '#6fe3a8' : '#f3d690'; ctx.fill(); if (sh.shade >= 0.44) { ctx.strokeStyle = 'rgba(224,255,236,.7)'; ctx.lineWidth = 0.4; ctx.stroke(); } },
};
const burst = (ctx, x, y, r0, r1, n, rgb, a, w) => { ctx.strokeStyle = `rgba(${rgb},${Math.min(1, a)})`; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); for (let i = 0; i < n; i++) { const t = (i * Math.PI * 2) / n, l = i % 2 ? 0.6 : 1; ctx.moveTo(x + Math.cos(t) * r0, y + Math.sin(t) * r0); ctx.lineTo(x + Math.cos(t) * (r0 + (r1 - r0) * l), y + Math.sin(t) * (r0 + (r1 - r0) * l)); } ctx.stroke(); };
const themeId = () => (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme')) || '';
// what this look strikes, if it has pieces of its own; steam: the painted rock
export const huntArt = () => ({ 'cash-note': note, 'cash-vault': vault, 'cash-roll': roll, 'cash-jade': jade }[themeId()] || null);

const got = {};
const picture = (src) => { if (!got[src] && typeof Image !== 'undefined') { const im = new Image(); im.decoding = 'async'; im.src = src; got[src] = im; } const im = got[src]; return im && im.complete && im.naturalWidth > 0 ? im : null; };
const files = () => { const a = huntArt(); return a ? a.files : FILES; };
const which = (seed) => { const n = files().length; return Math.floor((((seed % 1) + 1) % 1) * n); };

// each at the sizes it is shown in, made smaller by halves: a 300-pixel picture
// drawn 20 pixels wide in one go flickers
const sized = new Map();
function scaled(src, px) {
  const key = src + ':' + px;
  if (sized.has(key)) return sized.get(key);
  let from = got[src], w = from.naturalWidth || from.width;
  if (px >= w) return from;
  while (w / 2 > px) { w = Math.round(w / 2); const c = document.createElement('canvas'); c.width = c.height = w; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(from, 0, 0, w, w); from = c; }
  const c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(from, 0, 0, px, px);
  if (sized.size > 60) sized.clear();
  sized.set(key, c);
  return c;
}

// 3.9.35: for the Steampunk theme only (Gavin). Every other look has its plain block,
// so nothing is painted and no picture is fetched
const shown = () => /steam/.test(themeId()) || !!huntArt();

// A block round the origin, s across; false until its picture is there
export function paintOre(ctx, s, seed = 0) {
  if (!shown()) return false;
  const all = files(), src = all[which(seed)];
  all.forEach(picture);
  if (!picture(src) || !(s > 0)) return false;
  const k = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  ctx.drawImage(scaled(src, Math.max(12, Math.ceil((s * k) / 6) * 6)), -s / 2, -s / 2, s, s);
  return true;
}
// The look's own pickaxe, upright, or none
export const lookPick = () => { const a = huntArt(); return (a && a.pick) || null; };
// The look's own pickaxe round the origin, `size` high and held as the drawn one is; false if it has none
export function paintPick(ctx, size) {
  const a = huntArt(), im = a && a.pick && picture(a.pick);
  if (!im) return false;
  const h = size * 1.06, w = (h * im.naturalWidth) / im.naturalHeight;
  ctx.save(); ctx.rotate(-0.5); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
  return true;
}

// A piece of a block s across, broken off round u, v (0..1): what the polygon of
// verts, round the origin, shows of the painting
export function paintOrePiece(ctx, verts, s, seed, u, v) {
  const im = picture(files()[which(seed)]);
  if (!im) return false;
  const W = im.naturalWidth || im.width, k = W / s, r = Math.max(...verts.map((p) => Math.hypot(p.x, p.y))) + 1;
  const cx = Math.min(Math.max(u * W, r * k), W - r * k), cy = Math.min(Math.max(v * W, r * k), W - r * k);
  ctx.save();
  ctx.beginPath(); verts.forEach((p, n) => (n ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath();
  ctx.save(); ctx.clip(); ctx.drawImage(im, cx - r * k, cy - r * k, 2 * r * k, 2 * r * k, -r, -r, 2 * r, 2 * r); ctx.restore();
  ctx.strokeStyle = 'rgba(16,10,6,.8)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
  return true;
}
