// The Steampunk theme's found block: Gavin's painted machine hall, the B struck on its
// medal, steam, sparks and lamplight over it. LoneStrike Cash has the same hall in green
// copper. On a computer's wide screen the hall's walls go on to both sides.
import React, { useEffect, useRef } from 'react';
import { calm } from './calm.js';

const PW = 756, PH = 1344, MX = 376, MY = 673;               // the painting, and the middle of its medal
const TALL = { x: 0, y: 0, w: PW, h: PH }, WIDE = { x: -577.4, y: 134, w: 1911.5, h: 1075.2 };   // where each picture sits, in the painting's own measure
const BTC = { b: '/steam/b.webp?v=fe5a2bbd', tall: '/steam/found.webp?v=437fa34b', wide: '/steam/found-wide.webp?v=e05cd7be', puff: '226,214,200', glow: ['255,170,70', '255,120,24', '255,100,10'], flash: '255,226,180', spark: (f) => `rgba(255,${150 + 90 * f | 0},${60 + 90 * f | 0},${f})` };
const CASH = { b: '/steam/b-cash.webp?v=5c57a7e7', tall: '/steam/found-cash.webp?v=b786b8e4', wide: '/steam/found-cash-wide.webp?v=9c255c9c', puff: '204,226,216', glow: ['110,255,196', '40,220,150', '16,185,129'], flash: '205,255,232', spark: (f) => `rgba(${130 + 90 * f | 0},255,${190 + 40 * f | 0},${f})` };
// where a point of the painting falls on a screen of w by h
export function place(w, h, cy = .42) {
  const P = w > h * .9 ? WIDE : TALL, k = Math.max(w / P.w, h / P.h);
  const ox = Math.min(-P.x * k, Math.max(w - (P.x + P.w) * k, w / 2 - MX * k)), oy = Math.min(-P.y * k, Math.max(h - (P.y + P.h) * k, h * cy - MY * k));
  return { P, k, ox, oy, at: (x, y) => [ox + x * k, oy + y * k] };
}
const LAMPS = [[133, 458, 74], [633, 420, 74], [166, 320, 40], [119, 711, 40]];
const VENTS = [[190, 772, .5, -1], [560, 580, .5, -1], [150, 965, .7, -1], [640, 720, .5, -1], [560, 330, .8, -.8], [110, 610, .5, -1]];
const SPARKS = [[186, 905], [604, 880]];

// the title over it: 11 letters fill the width at `vw`; a longer one, in another language, gets smaller letters
export const headSize = (text, vw) => `min(${(vw * Math.min(1, 11 / Math.max(1, [...String(text)].length))).toFixed(2)}vw, 64px, 13vh)`;      // vh: a phone on its side, where it stood over the coin

export default function SteamFound({ cash = false, cy = .42 }) {
  const ref = useRef(null);
  useEffect(() => {
    const C = cash ? CASH : BTC; const cv = ref.current, g = cv.getContext('2d'); const im = new Image(), b = new Image(); let shown = null; b.src = C.b;
    const pick = () => { const wide = cv.clientWidth > cv.clientHeight * .9; if (wide === shown || !cv.clientWidth) return; shown = wide; im.src = wide ? C.wide : C.tall; }; pick();
    const puff = document.createElement('canvas'); puff.width = puff.height = 128; { const q = puff.getContext('2d'); const r = q.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, `rgba(${C.puff},.55)`); r.addColorStop(.5, `rgba(${C.puff},.2)`); r.addColorStop(1, `rgba(${C.puff},0)`); q.fillStyle = r; q.fillRect(0, 0, 128, 128); }
    let raf = 0, seed = 11; const t0 = performance.now(); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const steam = [], sparks = []; let struck = false; const still = calm();
    const draw = (now) => {
      pick(); const ready = im.complete && im.naturalWidth && b.naturalWidth; raf = still && ready ? 0 : requestAnimationFrame(draw); const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1); if (!w || !im.complete || !im.naturalWidth) return;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      const t = still ? 3 : (now - t0) / 1000; const { P, k, ox, oy } = place(w, h, cy);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.drawImage(im, ox + P.x * k, oy + P.y * k, P.w * k, P.h * k); g.setTransform(dpr * k, 0, 0, dpr * k, ox * dpr, oy * dpr);
      g.globalCompositeOperation = 'lighter';
      LAMPS.forEach(([x, y, r], i) => { const f = .30 + .07 * Math.sin(t * 3.1 + i * 2) + .05 * Math.sin(t * 7.7 + i); const q = g.createRadialGradient(x, y, 0, x, y, r * 1.7); q.addColorStop(0, `rgba(255,190,96,${f})`); q.addColorStop(1, 'rgba(255,150,50,0)'); g.fillStyle = q; g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4); });
      // the strike: the coin comes down at 0.9 s
      const s = Math.min(1, Math.max(0, (t - .55) / .35)); const hit = Math.max(0, 1 - Math.abs(t - .93) / .5); if (t > .9 && !struck) { struck = true; for (let i = 0; i < 90; i++) { const an = rnd() * Math.PI * 2, v = 160 + rnd() * 460; sparks.push({ x: MX + Math.cos(an) * 120, y: MY + Math.sin(an) * 120, vx: Math.cos(an) * v, vy: Math.sin(an) * v - 90, l: .5 + rnd() * .9, t: 0 }); } }
      const gl = (.34 + .10 * Math.sin(t * 2.2)) * s + hit * .8; const q = g.createRadialGradient(MX, MY, 0, MX, MY, 250); q.addColorStop(0, `rgba(${C.glow[0]},${gl})`); q.addColorStop(.5, `rgba(${C.glow[1]},${gl * .42})`); q.addColorStop(1, `rgba(${C.glow[2]},0)`); g.fillStyle = q; g.fillRect(MX - 260, MY - 260, 520, 520); g.globalCompositeOperation = 'source-over';
      if (s > 0 && b.naturalWidth) { const z = 1 + (1 - s) * (1 - s) * 1.7; const D = 268 * z; g.globalAlpha = Math.min(1, s * 1.6); g.drawImage(b, MX - D / 2, MY - D / 2, D, D); g.globalAlpha = 1; }
      // steam
      if (rnd() < .34) { const [x, y, a, dy] = VENTS[(rnd() * VENTS.length) | 0]; steam.push({ x: x + rnd() * 14 - 7, y, r: 14 + rnd() * 12, a: a * (.6 + rnd() * .4), vx: (rnd() - .5) * 20, vy: dy * (22 + rnd() * 26), t: 0, l: 3 + rnd() * 2.4 }); }
      for (let i = steam.length - 1; i >= 0; i--) { const p = steam[i]; p.t += .0167; if (p.t > p.l) { steam.splice(i, 1); continue; } p.x += p.vx * .0167; p.y += p.vy * .0167; const e = p.t / p.l, r = p.r * (1 + e * 3.4); g.globalAlpha = p.a * Math.sin(Math.PI * Math.min(1, e * 1.05)) * .55; g.drawImage(puff, p.x - r, p.y - r, 2 * r, 2 * r); } g.globalAlpha = 1;
      // sparks
      if (rnd() < .5) { const [x, y] = SPARKS[rnd() < .5 ? 0 : 1]; const an = -Math.PI / 2 + (rnd() - .5) * 1.9, v = 120 + rnd() * 210; sparks.push({ x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, l: .5 + rnd() * .7, t: 0 }); }
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; for (let i = sparks.length - 1; i >= 0; i--) { const p = sparks[i]; p.t += .0167; if (p.t > p.l) { sparks.splice(i, 1); continue; } p.vy += 420 * .0167; const x = p.x, y = p.y; p.x += p.vx * .0167; p.y += p.vy * .0167; const f = 1 - p.t / p.l; g.strokeStyle = C.spark(f); g.lineWidth = 2.1 * f + .5; g.beginPath(); g.moveTo(x, y); g.lineTo(p.x + p.vx * .012, p.y + p.vy * .012); g.stroke(); } g.globalCompositeOperation = 'source-over';
      if (hit > .02) { g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = `rgba(${C.flash},${hit * hit * .42})`; g.fillRect(0, 0, w, h); }
    };
    raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf);
  }, [cash, cy]);
  return <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}/>;
}
