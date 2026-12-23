// Lightning for the Steampunk Pulse: the coils' (CoilDeck.js) and the globe's (OldGlobe.js).
import { IS_CASH } from '../../coin.js';

export const SPARK = IS_CASH ? { far: '40,235,160', mid: '150,255,214', core: '240,255,250' } : { far: '76,120,255', mid: '165,200,255', core: '246,250,255' };

// the same numbers for the same seed: a bolt keeps its shape for a blink
export const rng = (seed) => {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

// a jagged line from a to b: wild, how far it strays, up, how high it bows (fractions of its length)
export function jag(a, b, seed, wild, up) {
  const r = rng(seed), dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  let at = [[0, 0], [1, 0]], d = wild * len;
  for (let k = 0; k < 5; k++, d *= 0.54) {
    const next = [];
    for (let i = 0; i < at.length - 1; i++) next.push(at[i], [(at[i][0] + at[i + 1][0]) / 2, (at[i][1] + at[i + 1][1]) / 2 + (r() - 0.5) * d]);
    next.push(at[at.length - 1]);
    at = next;
  }
  return at.map(([t, off]) => ({ x: a.x + dx * t - (dy / len) * off, y: a.y + dy * t + (dx / len) * off - Math.sin(Math.PI * t) * up * len }));
}

// a bolt along the points: k, how bright; w, how wide
export function strike(ctx, pts, k, w = 1) {
  if (pts.length < 2) return;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const [c, a, lw] of [[SPARK.far, 0.16, 11], [SPARK.far, 0.34, 5.5], [SPARK.mid, 0.85, 2.3], [SPARK.core, 0.98, 1.05]]) {
    ctx.strokeStyle = `rgba(${c},${a * k})`; ctx.lineWidth = lw * w;
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
  }
}

export function glow(ctx, x, y, r, rgb, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.4, `rgba(${rgb},${a * 0.36})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
