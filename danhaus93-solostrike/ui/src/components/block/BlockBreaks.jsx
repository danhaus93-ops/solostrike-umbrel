// Your own block, found: it breaks open over the whole screen, and what is in it comes out, coins in LoneStrike and bills in
// LoneStrike Cash (3.9.55). Gavin, of the lightning that was there: "do we really want the lightening strike celebration when a
// block is hit???" It is the rental card's own block (scene.js), in this theme's color; App.jsx's
// BlockFoundModal and CashCelebration.jsx put it behind their words. It stays open, and goes on, until they are closed.
import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../rental/useRentalScene.js';
import { CRACK } from '../vault/scene.js';
import { headSize } from '../steam/SteamFound.jsx';
import { blockOf } from './scene.js';

const WAIT = 0.5;                                       // the block stands there whole for this long, in seconds: then it is struck
export const OPENS = WAIT + CRACK.open;                 // and then it is open (the sound knows it, too: sound-box.js, block)
const CSS = `
.bb{position:absolute;inset:0;overflow:hidden}
.bb canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.bb-words{position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top,0px) + clamp(52px,7.5%,72px));padding:0 14px;text-align:center;pointer-events:none;z-index:2}
.bb-words > *{opacity:0;animation:bbpop .55s cubic-bezier(.2,1.4,.35,1) ${OPENS + 0.15}s forwards}
.bb-head{font-family:var(--fd);font-weight:800;letter-spacing:.03em;line-height:1.02;color:var(--bb1);background:linear-gradient(180deg,#fff 12%,var(--bb1) 58%,var(--bb2));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 2px 3px rgba(0,0,0,.85)) drop-shadow(0 0 18px var(--bb3))}
.bb-over{font-family:var(--fm);font-size:12px;letter-spacing:.32em;text-transform:uppercase;color:var(--bb1);margin-bottom:.7em;text-shadow:0 1px 3px #000;animation-delay:.1s !important}
.bb-pay{margin-top:.35em;font-family:var(--fm);font-weight:700;font-size:clamp(15px,min(4.8vw,3.4vh),26px);color:#FFD977;text-shadow:0 1px 3px #000,0 0 12px rgba(0,0,0,.9);animation-delay:${OPENS + 0.4}s !important}
@media (max-height:479px){.bb-words{top:8px}.bb-over{display:none}}
@keyframes bbpop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.bb-words > *{animation:none;opacity:1}}
`;

export default function BlockBreaks({ over = '', head, pay = '', foot = 0, dress = true, onOpen = null }) {
  const room = useRef(null), canvas = useRef(null), calm = useReducedMotion(), [B] = useState(() => blockOf()), told = useRef(onOpen); told.current = onOpen;
  useEffect(() => {
    const el = room.current, cv = canvas.current, x = cv && cv.getContext('2d'); if (!B || !x) return undefined;
    const V = B.create({ calm, party: true }); let raf = 0, gone = false, last = 0, from = 0, open = false; V.setLook({ dress }); V.load({});
    const fit = () => {
      const W = el.clientWidth, H = el.clientHeight; if (!(W > 0) || !(H > 0)) return; const dpr = Math.min(window.devicePixelRatio || 1, Math.max(1, Math.sqrt(2.6e6 / (W * H)))), low = H < 420;
      V.resize({ w: W, h: H, dpr, box: { l: 0, t: low ? H * 0.12 : Math.min(H * 0.2, 170), r: W, b: H - foot - (low ? 2 : 10), labels: false } }); const w = Math.round(W * dpr), h = Math.round(H * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; V.frame(x, performance.now() / 1000); }
    };
    const frame = (ms) => {
      raf = requestAnimationFrame(frame); if (document.hidden || ms - last < 15) return; last = ms; const t = ms / 1000; if (!from) return void V.frame(x, t);
      if (t >= from && !V.state(t).celebrating) V.block(t, ''); if (!open && t >= from + (calm ? 0 : CRACK.open)) { open = true; if (told.current) told.current(); } V.frame(x, t);
    };
    // the pictures are here already if the rental's card is; if they don't come, it is the same block in plain shapes
    fit(); const late = setTimeout(() => { from = from || performance.now() / 1000; }, 1500); B.load().then((art) => { if (gone) return; V.setArt(art); from = from || performance.now() / 1000 + (calm ? 0 : WAIT); });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => requestAnimationFrame(() => { if (!gone) fit(); })) : null; if (ro) ro.observe(el); raf = requestAnimationFrame(frame);
    return () => { gone = true; cancelAnimationFrame(raf); clearTimeout(late); if (ro) ro.disconnect(); };
  }, [B, calm, dress, foot]);
  if (!B) return null; const rgb = (c, a) => (a ? `rgba(${c.join(',')},${a})` : `rgb(${c.join(',')})`);
  return (
    <div ref={room} className="bb" style={{ background: rgb(B.dark), '--bb1': rgb(B.light), '--bb2': rgb(B.lamp), '--bb3': rgb(B.lamp, 0.6) }}>
      <style>{CSS}</style>
      <canvas ref={canvas} aria-hidden="true"/>
      <div className="bb-words">{over && <div className="bb-over">{over}</div>}<div className="bb-head" style={{ fontSize: headSize(head, 12) }}>{head}</div>{pay && <div className="bb-pay">{pay}</div>}</div>
    </div>
  );
}
