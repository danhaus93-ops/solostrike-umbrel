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

const pics = [];
let asked = false;
function load() {
  if (asked || typeof Image === 'undefined') return;
  asked = true;
  FILES.forEach((src, i) => { const im = new Image(); im.decoding = 'async'; im.onload = () => { pics[i] = im; }; im.src = src; });
}
const which = (seed) => Math.floor((((seed % 1) + 1) % 1) * FILES.length);

// each at the sizes it is shown in, made smaller by halves: a 300-pixel picture
// drawn 20 pixels wide in one go flickers
const sized = new Map();
function scaled(i, px) {
  const key = i + ':' + px;
  if (sized.has(key)) return sized.get(key);
  let from = pics[i], w = from.naturalWidth || from.width;
  if (px >= w) return from;
  while (w / 2 > px) { w = Math.round(w / 2); const c = document.createElement('canvas'); c.width = c.height = w; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(from, 0, 0, w, w); from = c; }
  const c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(from, 0, 0, px, px);
  if (sized.size > 60) sized.clear();
  sized.set(key, c);
  return c;
}

// 3.9.35: for the Steampunk theme only (Gavin). Every other look has its plain block,
// so nothing is painted and no picture is fetched
const shown = () => typeof document !== 'undefined' && /steam/.test(document.documentElement.getAttribute('data-theme') || '');

// A block round the origin, s across; false until its picture is there
export function paintOre(ctx, s, seed = 0) {
  if (!shown()) return false;
  load();
  const i = which(seed);
  if (!pics[i] || !(s > 0)) return false;
  const k = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  ctx.drawImage(scaled(i, Math.max(12, Math.ceil((s * k) / 6) * 6)), -s / 2, -s / 2, s, s);
  return true;
}

// A piece of a block s across, broken off round u, v (0..1): what the polygon of
// verts, round the origin, shows of the painting
export function paintOrePiece(ctx, verts, s, seed, u, v) {
  const im = pics[which(seed)];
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
