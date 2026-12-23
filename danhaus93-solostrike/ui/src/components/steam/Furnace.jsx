// The Steampunk theme's furnace: a fire behind the machine's round window. The more
// of its best hashrate the fleet gives, the higher it burns.
import React, { useEffect, useRef } from 'react';
import { IS_CASH } from '../../coin.js';
import { calm } from './calm.js';

const N = 96, TAU = Math.PI * 2;
const HEAT = (() => {   // heat 0..255 -> colour
  // copper burns green: LoneStrike Cash's fire
  const stop = IS_CASH ? [[0, 0, 0, 0, 0], [34, 0, 34, 22, 60], [80, 4, 98, 62, 170], [128, 12, 168, 104, 236], [178, 52, 224, 142, 255], [226, 142, 250, 190, 255], [255, 226, 255, 236, 255]]
    : [[0, 0, 0, 0, 0], [34, 52, 8, 2, 60], [80, 150, 28, 6, 170], [128, 226, 74, 12, 236], [178, 255, 138, 30, 255], [226, 255, 186, 66, 255], [255, 255, 220, 128, 255]];
  const lut = new Uint8ClampedArray(1024);
  for (let i = 0; i < 256; i++) { let k = 1; while (k < stop.length - 1 && stop[k][0] < i) k++; const a = stop[k - 1], b = stop[k], t = (i - a[0]) / (b[0] - a[0]); for (let c = 0; c < 4; c++) lut[i * 4 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * t; }
  return lut;
})();
// smooth noise that repeats every 64
const G = (() => { let s = 7; const a = new Float32Array(4096); for (let i = 0; i < 4096; i++) { s = (s * 16807) % 2147483647; a[i] = s / 2147483647; } return a; })();
const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), x0 = X & 63, x1 = (X + 1) & 63, y0 = (Y & 63) << 6, y1 = ((Y + 1) & 63) << 6; const p = G[y0 + x0], q = G[y0 + x1], r = G[y1 + x0], s = G[y1 + x1]; return p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b; };
const fbm = (x, y) => .55 * noise(x, y) + .29 * noise(x * 2.1 + 9, y * 2.1) + .16 * noise(x * 4.3 + 21, y * 4.3);

// glow: its light on what is behind it, as far as its own square goes
export default function Furnace({ level = 1, glow = true }) {
  const ref = useRef(null); const lvl = useRef(level); lvl.current = level;
  useEffect(() => {
    const cv = ref.current; const g = cv.getContext('2d'); const small = document.createElement('canvas'); small.width = small.height = N; const sg = small.getContext('2d'); const px = sg.createImageData(N, N);
    let raf = 0, last = 0, t = 0, seen = true; const sparks = []; const ring = new Image(); ring.src = IS_CASH ? '/steam/ring-cash.webp?v=4106d386' : '/steam/ring.webp?v=45cf95d1'; const lamp = IS_CASH ? '40,210,140' : '255,120,30';
    const flames = () => {
      const L = .55 + .75 * Math.max(0, Math.min(1, lvl.current));
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x / N, v = 1 - y / N; const w = .5 * (noise(u * 3 + 40, v * 2.4 - t * 1.1) - .5) * (v + .15);
        const n = fbm((u + w) * 5.2, v * 2.7 - t * 2.1); let f = n * 1.62 + .30 - v * 1.52 / L - Math.abs(u - .5) * v * .9; f = f < 0 ? 0 : f > 1 ? 1 : f; f = f * f * (3 - 2 * f);
        const q = (f * 255 | 0) * 4, o = (y * N + x) * 4; px.data[o] = HEAT[q]; px.data[o + 1] = HEAT[q + 1]; px.data[o + 2] = HEAT[q + 2]; px.data[o + 3] = HEAT[q + 3];
      }
      sg.putImageData(px, 0, 0);
    };
    const paint = () => {
      const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1); if (!w || !h) return; if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); } g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); if (h < 62) return;   // too low for a fire
      const R = Math.min(w, h) / 2, cx = w / 2, cy = h / 2, r = R * .505; flames();
      const flick = .84 + .10 * noise(t * 5, 3) + .10 * noise(t * 11, 8) - .06;
      const amb = g.createRadialGradient(cx, cy, r * .6, cx, cy, R * 1.25); amb.addColorStop(0, `rgba(${lamp},${.42 * flick})`); amb.addColorStop(1, `rgba(${lamp},0)`); g.fillStyle = amb; if (glow) g.fillRect(0, 0, w, h);
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.clip(); const back = g.createRadialGradient(cx, cy + r * .7, 0, cx, cy + r * .2, r * 1.2); back.addColorStop(0, IS_CASH ? '#0a5a3c' : '#7a2a08'); back.addColorStop(.6, IS_CASH ? '#052418' : '#2c0d04'); back.addColorStop(1, IS_CASH ? '#020c08' : '#0d0403'); g.fillStyle = back; g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = 'lighter'; g.drawImage(small, cx - r, cy - r, 2 * r, 2 * r);
      if (Math.random() < .3) sparks.push({ x: cx + (Math.random() - .5) * r, y: cy + r * .6, vx: (Math.random() - .5) * r * .5, vy: -r * (.9 + Math.random()), l: 1 });
      for (let i = sparks.length - 1; i >= 0; i--) { const p = sparks[i]; p.l -= .035; if (p.l <= 0) { sparks.splice(i, 1); continue; } p.x += p.vx * .05; p.y += p.vy * .05; g.fillStyle = IS_CASH ? `rgba(${120 * p.l + 60 | 0},255,190,${p.l})` : `rgba(255,${190 * p.l + 50 | 0},90,${p.l})`; g.beginPath(); g.arc(p.x, p.y, Math.max(.6, r * .014 * p.l + .4), 0, TAU); g.fill(); }
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = 'rgba(14,6,3,.94)'; g.lineCap = 'round'; g.lineWidth = r * .06; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(cx + k * r * .34, cy + r * .58); g.lineTo(cx + k * r * .34, cy + r); g.stroke(); } g.lineWidth = r * .075; g.beginPath(); g.moveTo(cx - r, cy + r * .6); g.lineTo(cx + r, cy + r * .6); g.stroke();
      const vg = g.createRadialGradient(cx, cy, r * .66, cx, cy, r); vg.addColorStop(0, 'rgba(20,10,0,0)'); vg.addColorStop(1, IS_CASH ? 'rgba(2,24,16,.86)' : 'rgba(34,7,2,.86)'); g.fillStyle = vg; g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      const gl = g.createLinearGradient(cx - r, cy - r, cx + r * .2, cy + r * .1); gl.addColorStop(0, 'rgba(255,240,220,.20)'); gl.addColorStop(.55, 'rgba(255,240,220,.03)'); gl.addColorStop(.56, 'rgba(255,240,220,0)'); g.fillStyle = gl; g.beginPath(); g.ellipse(cx, cy - r * .34, r * .82, r * .56, 0, 0, TAU); g.fill(); g.restore();
      if (ring.complete && ring.naturalWidth) { g.drawImage(ring, cx - R, cy - R, 2 * R, 2 * R); g.save(); g.globalCompositeOperation = 'overlay'; const lit = g.createRadialGradient(cx, cy, r, cx, cy, R); lit.addColorStop(0, `rgba(${IS_CASH ? '70,235,160' : '255,140,40'},${.8 * flick})`); lit.addColorStop(1, `rgba(${lamp},0)`); g.fillStyle = lit; g.beginPath(); g.arc(cx, cy, R * .96, 0, TAU); g.moveTo(cx + r, cy); g.arc(cx, cy, r, 0, TAU, true); g.fill('evenodd'); g.restore(); }
    };
    const loop = (now) => { raf = requestAnimationFrame(loop); if (!seen || now - last < 45) return; last = now; t += .05; paint(); };
    // another card in view: the fire rests
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; }) : null; if (io) io.observe(cv);
    t = 3; ring.onload = paint; paint(); if (!calm()) raf = requestAnimationFrame(loop);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(paint) : null; if (ro) ro.observe(cv);
    return () => { cancelAnimationFrame(raf); if (io) io.disconnect(); if (ro) ro.disconnect(); };
  }, []);
  return <canvas ref={ref} className="ls-furnace" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}/>;
}
