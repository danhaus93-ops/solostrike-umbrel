// The trophies' pictures (3.9.51), painted for Gavin in two sets: brass, copper and walnut for the
// Steampunk looks, and gold on black for every other. That one's glass, ribbon and cushion are cyan
// in the picture, and turned into the look's own colour here (its --trophy-glass or --btc-orange),
// once for each look: the gold, the silver and the light in the glass stay as they were painted.
import { IS_CASH } from './coin.js';
import { isSteam } from './components/steam/calm.js';

// address, and in the painting's own size: width, height, and how far from its left edge the middle of its foot is
const ART = {
  'm-pick': ['/trophies/m-pick.webp?v=503284a2', 188.75, 229.25, 85.75], 'm-bronze': ['/trophies/m-bronze.webp?v=53b13f32', 173.25, 218, 86.375], 'm-silver': ['/trophies/m-silver.webp?v=0f170f22', 173, 224, 86.625],
  'm-gold': ['/trophies/m-gold.webp?v=5f32adb6', 188.25, 237, 94], 'm-grand': ['/trophies/m-grand.webp?v=92d934da', 190, 253.25, 94.875], 'm-bolt': ['/trophies/m-bolt.webp?v=71cfd860', 113.75, 246.75, 56.625],
  'm-medal': ['/trophies/m-medal.webp?v=d4b9fba5', 119.75, 253, 59.75], 'm-lantern': ['/trophies/m-lantern.webp?v=e60b568b', 119.25, 253, 59.25], 'm-shield': ['/trophies/m-shield.webp?v=6206e7c9', 142.75, 233, 71.125],
  'm-crown': ['/trophies/m-crown.webp?v=3303bc69', 210.25, 204.75, 105], 'm-target': ['/trophies/m-target.webp?v=b3e2c41f', 183, 237.5, 81.625], 'm-block': ['/trophies/m-block.webp?v=2518ee5b', 176, 227.75, 87.875],
  'm-crown-alone': ['/trophies/m-crown-alone.webp?v=87f28c94', 154.5, 108, 77.25],
  's-pick': ['/trophies/s-pick.webp?v=eca3c7dd', 188.5, 229, 85.75], 's-bronze': ['/trophies/s-bronze.webp?v=b5f5e095', 172.25, 217.75, 85.875], 's-silver': ['/trophies/s-silver.webp?v=dddc8e00', 175, 221.5, 86.625],
  's-gold': ['/trophies/s-gold.webp?v=8c584ac6', 188, 237.25, 93.5], 's-grand': ['/trophies/s-grand.webp?v=af6704c2', 189.75, 254.25, 94.5], 's-bolt': ['/trophies/s-bolt.webp?v=9df065cb', 113.25, 246.25, 56.375],
  's-medal': ['/trophies/s-medal.webp?v=134ef66f', 119.25, 253, 59.375], 's-lantern': ['/trophies/s-lantern.webp?v=948ec108', 119, 252.75, 59.125], 's-shield': ['/trophies/s-shield.webp?v=8a801d7f', 142.25, 232.5, 70.75],
  's-crown': ['/trophies/s-crown.webp?v=55943f29', 210.25, 205, 104.875], 's-target': ['/trophies/s-target.webp?v=b16d8ee4', 182.25, 236.75, 81], 's-block': ['/trophies/s-block.webp?v=5a373c2b', 176.25, 227, 87.875], 's-block-cash': ['/trophies/s-block-cash.webp?v=02dd7f05', 176.25, 227, 87.875],
  's-crown-alone': ['/trophies/s-crown-alone.webp?v=c0889372', 154.5, 108.5, 77.25],
};
const GLASS = ['grand', 'medal', 'lantern', 'crown', 'target', 'block', 'crown-alone'];
export const CELL = [232, 268], FOOT = 260;      // the box one stands in, and where its foot is
// the Steampunk set is shown as it was painted. Only its block, whose glass is Bitcoin's orange, has a green one for
// LoneStrike Cash (Gavin, 3.9.52: "Why is the block trophy not a green color for steam punk theme?")
export const trophyArt = (id) => { const steam = isSteam(), [url, w, h, cx] = ART[`${steam ? 's' : 'm'}-${id}${steam && IS_CASH && id === 'block' ? '-cash' : ''}`]; return { url, w, h, cx, glass: !steam && GLASS.includes(id) }; };

// ── the glass in another colour ───────────────────────────────────────────────
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const GAM = Uint8ClampedArray.from({ length: 4097 }, (_, i) => { const l = i / 4096; return Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055)); });
const out = (l) => GAM[Math.max(0, Math.min(4096, Math.round(l * 4096)))];
const smooth = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function oklab(r, g, b) {
  const R = LIN[r], G = LIN[g], B = LIN[b], l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
// d: the bytes of a picture (r, g, b, a …), changed in place; to: the colour its cyan becomes, [r, g, b]
export function tint(d, to) {
  const [, ta, tb] = oklab(...to), C = Math.hypot(ta, tb), H = Math.atan2(tb, ta), deg = ((H * 180) / Math.PI + 360) % 360;
  const kc = C < 0.035 ? 0.12 : Math.min(1.9, C * (deg > 110 && deg < 200 ? 8.4 : 10.4)), ca = Math.cos(H) * kc, cb = Math.sin(H) * kc;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2]; if (!d[i + 3] || (r >= g && r >= b)) continue;
    const [L, A, B] = oklab(r, g, b), c = Math.hypot(A, B); if (c < 0.01) continue;
    let off = (Math.atan2(B, A) * 180) / Math.PI - 212; off = ((off + 540) % 360) - 180;
    const w = smooth(off, -96, -62) * (1 - smooth(off, 38, 70)) * smooth(c, 0.01, 0.03); if (!w) continue;
    const L2 = L + (L * 0.93 - 0.01 - L) * w, A2 = A + (c * ca - A) * w, B2 = B + (c * cb - B) * w;
    const l = (L2 + 0.3963377774 * A2 + 0.2158037573 * B2) ** 3, m = (L2 - 0.1055613458 * A2 - 0.0638541728 * B2) ** 3, s = (L2 - 0.0894841775 * A2 - 1.291485548 * B2) ** 3;
    d[i] = out(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s); d[i + 1] = out(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s); d[i + 2] = out(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  }
  return d;
}

// ── loading ───────────────────────────────────────────────────────────────────
export function glassColour() {
  const css = getComputedStyle(document.documentElement), s = (css.getPropertyValue('--trophy-glass') || css.getPropertyValue('--btc-orange') || '#F7931A').trim();
  const m = /^#([0-9a-f]{6})$/i.exec(s), n = m ? parseInt(m[1], 16) : 0xf7931a; return [n >> 16, (n >> 8) & 255, n & 255];
}
const kept = new Map();
const load = (url) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
// → { url, img, w, h, cx }: the picture ready to be shown (url) or drawn (img)
export function trophyPicture(id) {
  const a = trophyArt(id), to = a.glass ? glassColour() : null, key = `${a.url} ${to || ''}`;
  if (!kept.has(key)) {
    kept.set(key, (async () => {
      const img = await load(a.url); if (!to) return { ...a, img };
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const p = g.getImageData(0, 0, c.width, c.height); tint(p.data, to); g.putImageData(p, 0, 0);
      const blob = await new Promise((r) => c.toBlob(r)); return { ...a, url: blob ? URL.createObjectURL(blob) : a.url, img: c };
    })().catch(() => { kept.delete(key); return null; }));      // no network: asked again the next time
  }
  return kept.get(key);
}
