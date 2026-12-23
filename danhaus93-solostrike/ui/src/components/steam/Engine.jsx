// The Steampunk theme's steam engine on the node's card, from Gavin's painted sheet:
// it runs while the node answers, slower while it still syncs, and stands when the
// node is gone. Its three lamps are the node, its sync and ZMQ.
import React, { useEffect, useRef } from 'react';
import { calm } from './calm.js';
import { MOUTH, vapour, veil } from './vapour.js';

const TAU = Math.PI * 2;
// where everything is on the sheet (tools: scan/steam/engine.py): the standing part on top, the moving ones below it
const W = 798, H = 612, TOP = 86, SIDE = 6;
const AXLE = [588.7, 373.7], CRANK = 49.9, SLIDE = 376.7, ROD = 235.2, GLAND = 270;
const WHEEL = { x: 0, y: 618, s: 288, k: .93 }, BAR = { x: 298, y: 618, w: 296, h: 60, px: 30, py: 30 }, PISTON = { x: 298, y: 688, w: 155, h: 33, px: 145.8, py: 16.3 };
const LAMPS = [[396, 104.5], [513.9, 104.5], [630, 104.5]], LENS = 37;
const LIGHT = { green: ['120,255,140', '#3FBF5A'], amber: ['255,190,90', '#E8932A'], red: ['255,96,76', '#D8371F'] };

export default function Engine({ run = 1, lamps = [], cash = false }) {
  const ref = useRef(null), air = useRef(null); const now = useRef({}); now.current = { run, lamps };
  useEffect(() => {
    const cv = ref.current, g = cv.getContext('2d'), av = air.current, ag = av.getContext('2d'), steam = vapour(cash); const im = new Image(); im.src = cash ? '/steam/engine-cash.webp?v=ffb3d2bc' : '/steam/engine.webp?v=89abd8ec';
    // the rod's soft shadow, made once: a blurred shadow on every frame is slow on a phone
    const shade = document.createElement('canvas'); shade.width = BAR.w + 24; shade.height = BAR.h + 24;
    const bake = () => { const q = shade.getContext('2d'); for (let k = 0; k < 12; k++) { const r = k % 2 ? 4 : 8; q.globalAlpha = .13; q.drawImage(im, BAR.x, BAR.y, BAR.w, BAR.h, 12 + r * Math.cos(k * TAU / 12), 12 + r * Math.sin(k * TAU / 12), BAR.w, BAR.h); } q.globalAlpha = 1; q.globalCompositeOperation = 'source-in'; q.fillStyle = 'rgba(0,0,0,.62)'; q.fillRect(0, 0, shade.width, shade.height); };
    let raf = 0, last = 0, a = .6, v = 0, seen = true, room = 0, rows = 0; const still = calm();
    // the steam: behind the stack's rim, in front of the rows above, as far up as the title;
    // on the big screen in front of the frame and a little of the strip above. It is soft, so
    // its canvas needs no more than one dot a pixel
    const blow = (dt, w, k, ox, oy) => {
      if (rows <= 0) { const card = cv.closest('.ss-card-chrome'), t = card && card.firstElementChild; room = t ? Math.max(0, cv.getBoundingClientRect().top - t.getBoundingClientRect().bottom) : 130; rows = 40; } rows -= 1;
      const up = Math.round(Math.min(room, 640 * k)), low = Math.ceil(oy + (MOUTH[1] + 44) * k), ah = up + low;
      if (av.width !== Math.round(w) || av.height !== ah) { av.width = Math.round(w); av.height = ah; av.style.top = `${-up}px`; av.style.height = `${ah}px`; }
      steam.step(dt, v); ag.setTransform(1, 0, 0, 1, 0, 0); ag.clearRect(0, 0, av.width, ah); ag.translate(ox, up + oy); ag.scale(k, k); steam.draw(ag, -(up + oy) / k - MOUTH[1]);
      if (up > 40) veil(ag, av.width, ah, up);
    };
    const paint = (dt) => {
      const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1); if (!w || !h) return;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); if (h < 96 || !im.complete || !im.naturalWidth) return;   // too low for an engine
      const { run: go, lamps: L } = now.current; v += ((still ? 0 : go * 3.1) - v) * Math.min(1, dt * 1.4); a = (a + v * dt) % TAU;
      const k = Math.min(w / (W + 2 * SIDE), h / (H + TOP + 8)), ox = (w - W * k) / 2, oy = (h - (H + TOP) * k) / 2 + TOP * k; if (!still) blow(dt, w, k, ox, oy);
      g.translate(ox, oy); g.scale(k, k); g.imageSmoothingQuality = 'high';
      const pin = [AXLE[0] + CRANK * Math.cos(a), AXLE[1] + CRANK * Math.sin(a)], sx = pin[0] - Math.sqrt(ROD * ROD - (pin[1] - SLIDE) ** 2);
      g.drawImage(im, 0, 0, W, H, 0, 0, W, H);
      g.save(); g.beginPath(); g.rect(GLAND, SLIDE - 30, 400, 60); g.clip(); g.drawImage(im, PISTON.x, PISTON.y, PISTON.w, PISTON.h, sx - PISTON.px, SLIDE - PISTON.py, PISTON.w, PISTON.h); g.restore();
      // the wheel's shadow on the boiler, the wheel, then the rod in front of it
      const R = WHEEL.s * WHEEL.k / 2; g.save(); g.translate(AXLE[0] + 5, AXLE[1] + 8); g.strokeStyle = 'rgba(0,0,0,.30)'; g.lineWidth = 26; g.beginPath(); g.arc(0, 0, R - 16, 0, TAU); g.stroke(); g.restore();
      g.save(); g.translate(AXLE[0], AXLE[1]); g.rotate(a); g.drawImage(im, WHEEL.x, WHEEL.y, WHEEL.s, WHEEL.s, -R, -R, 2 * R, 2 * R); g.restore();
      const lean = Math.atan2(pin[1] - SLIDE, pin[0] - sx); g.save(); g.translate(sx, SLIDE + 6); g.rotate(lean); g.drawImage(shade, -BAR.px - 12, -BAR.py - 12); g.restore();
      g.save(); g.translate(sx, SLIDE); g.rotate(lean); g.drawImage(im, BAR.x, BAR.y, BAR.w, BAR.h, -BAR.px, -BAR.py, BAR.w, BAR.h); g.restore();
      LAMPS.forEach(([x, y], i) => {
        const c = LIGHT[L[i]]; if (!c) return; const f = still ? 1 : .92 + .08 * Math.sin(last / 240 + i * 2.1) * (L[i] === 'green' ? .5 : 1);
        g.save(); g.globalCompositeOperation = 'lighter'; const q = g.createRadialGradient(x, y, 0, x, y, LENS * 2.7); q.addColorStop(0, `rgba(${c[0]},${.55 * f})`); q.addColorStop(.34, `rgba(${c[0]},${.30 * f})`); q.addColorStop(1, `rgba(${c[0]},0)`); g.fillStyle = q; g.fillRect(x - LENS * 3, y - LENS * 3, LENS * 6, LENS * 6);
        g.beginPath(); g.arc(x, y, LENS, 0, TAU); g.clip(); const z = g.createRadialGradient(x, y + 4, 0, x, y, LENS); z.addColorStop(0, `rgba(${c[0]},${.95 * f})`); z.addColorStop(.55, c[1]); z.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = z; g.fillRect(x - LENS, y - LENS, 2 * LENS, 2 * LENS); g.restore();
      });
    };
    const loop = (t) => { raf = requestAnimationFrame(loop); if (!seen || t - last < 30) return; const dt = Math.min(.08, (t - last) / 1000); last = t; paint(dt); };
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; }) : null; if (io) io.observe(cv);   // another card in view: it rests
    im.onload = () => { bake(); paint(0); }; v = still ? 0 : now.current.run * 3.1; paint(0); if (!still) raf = requestAnimationFrame(loop);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => paint(0)) : null; if (ro) ro.observe(cv);
    cv._repaint = () => paint(0);
    return () => { cancelAnimationFrame(raf); if (io) io.disconnect(); if (ro) ro.disconnect(); };
  }, [cash]);
  useEffect(() => { if (calm() && ref.current && ref.current._repaint) ref.current._repaint(); }, [lamps.join()]);
  return (
    <>
      <canvas ref={air} className="ls-vapour" aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: 0, display: 'block', pointerEvents: 'none' }}/>
      <canvas ref={ref} className="ls-engine" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}/>
    </>
  );
}
