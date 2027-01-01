// LoneStrike Cash's block-found celebration: the green block breaks open over the whole screen and bills come out of it
// (block/BlockBreaks.jsx, 3.9.55; until then the pickaxe knocked a hole into a plain green cube, and the bills shot out of that),
// under "BLOCK FOUND", with the block's height and solve difficulty. It stays up for screenshots until tapped
// (or a minute passes).
// In the Steampunk theme it happens in the painted machine hall instead: the B is struck
// on its green medal, and the pipes on both sides blow the bills up.
import React, { useEffect, useRef, useState } from 'react';
import BlockBreaks, { OPENS } from './block/BlockBreaks.jsx';
import SteamFound, { headSize, place } from './steam/SteamFound.jsx';
import { isSteam } from './steam/calm.js';
import { look as lookId } from './looks/look.js';
import { NoteBill } from './looks/Found.jsx';
import { JACKPOT, Jackpot, SUIT } from './looks/Roll.jsx';
import { fmtDiff } from '../utils.js';

// The Cash mark (the same path as /cash-mark.svg), drawn on each bill
const MARK_D = 'M945 1409H972Q1230 1409 1362.5 1319.5Q1495 1230 1495 1055Q1495 935 1428.5 852.5Q1362 770 1226 741Q1397 721 1486.5 633.5Q1576 546 1576 402Q1576 210 1432.0 105.0Q1288 0 1032 0H948V-240H750V0H626V-240H419V0H137V207H327V1216H137V1409H416V1639H619V1409H743V1639H945ZM1198 1015Q1198 1110 1137.5 1150.0Q1077 1190 958 1190H622V841H960Q1085 841 1141.5 884.5Q1198 928 1198 1015ZM1280 425Q1280 623 996 623H622V219H1007Q1149 219 1214.5 270.5Q1280 322 1280 425Z';

const CSS = `
.lscc{position:fixed;inset:0;z-index:400;display:flex;align-items:center;justify-content:center;overflow:hidden;cursor:pointer;background:rgba(4,20,15,.88);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
.lscc .lscc-bills{position:absolute;inset:0;width:100%;height:100%;z-index:4;pointer-events:none}
.lscc-flash{position:absolute;inset:0;background:rgba(52,211,153,0);z-index:1}
.lscc-wrap{position:relative;z-index:2;text-align:center;pointer-events:none}
.lscc-dismiss{position:absolute;bottom:34px;left:0;right:0;text-align:center;font-size:11px;color:var(--text-2);z-index:5;letter-spacing:.1em;text-transform:uppercase;opacity:0;transition:opacity .6s;font-family:var(--fm)}
.lscc.struck .lscc-dismiss{opacity:.7;transition-delay:1.6s}
.lscc-kick{font-family:var(--fm);font-size:12px;letter-spacing:.4em;color:#34D399;text-transform:uppercase;opacity:0;animation:lscckick .5s .1s forwards}
@keyframes lscckick{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.lscc-head{font-family:var(--fm);font-size:min(13vw,64px);font-weight:800;letter-spacing:-.02em;line-height:1;margin:8px 0 0;background:linear-gradient(180deg,#eafff7,#34D399);-webkit-background-clip:text;background-clip:text;color:transparent;opacity:0;transform:scale(.7);text-shadow:0 0 60px rgba(52,211,153,.5)}
.lscc.struck .lscc-head{animation:lsccpop .55s cubic-bezier(.2,1.4,.35,1) forwards}
@keyframes lsccpop{to{opacity:1;transform:none}}
/* its size is that of one line (oneLine) */
.lscc-meta{font-family:var(--fm);font-size:var(--one,14px);color:var(--text-2);margin-top:12px;opacity:0;text-wrap:balance}
.lscc-meta b{color:var(--gold,#FCD34D)}
.lscc.struck .lscc-meta{animation:lsccfadem .5s .35s forwards}
@keyframes lsccfadem{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
/* the green look: the block fills the screen (BlockBreaks), the numbers on a plate below it */
.lscc.green{background:#03140f;-webkit-backdrop-filter:none;backdrop-filter:none}
.lscc.green .lscc-wrap{position:absolute;inset:0;z-index:3}
.lscc.green .lscc-meta{position:absolute;left:14px;right:14px;bottom:calc(env(safe-area-inset-bottom,0px) + 62px);margin:0 auto;width:fit-content;box-sizing:border-box;padding:10px 18px;border:1px solid rgba(52,211,153,.4);border-radius:8px;background:rgba(3,20,15,.86);color:#cfeede}
@media (max-height:479px){.lscc.green .lscc-meta{bottom:34px;padding:6px 14px;font-size:min(var(--one,12px),12px)}.lscc.green .lscc-dismiss{bottom:12px}}
/* Steampunk: the hall fills the screen, words above the machine, numbers on a plate below */
.lscc.steam{background:#07100d;-webkit-backdrop-filter:none;backdrop-filter:none}
.lscc.steam .lscc-wrap{position:absolute;inset:0;z-index:3}
.lscc.steam .lscc-kick{position:absolute;left:0;right:0;top:9%;color:#9FF0CF;text-shadow:0 1px 3px #000}
.lscc.steam .lscc-head{position:absolute;left:0;right:0;top:11.8%;margin:0;font-family:var(--fd);font-size:min(10.2vw,64px);font-weight:700;letter-spacing:.09em;text-shadow:none;background:linear-gradient(180deg,#F2FFF9 8%,#A8F5D5 46%,#2FB98A 54%,#9BEFCB 92%);-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 2px 0 #04140e) drop-shadow(0 0 16px rgba(52,211,153,.55))}
.lscc.steam .lscc-meta{position:absolute;left:14px;right:14px;bottom:70px;margin:0 auto;width:fit-content;box-sizing:border-box;padding:12px 18px}
@media (prefers-reduced-motion: reduce){.lscc *{animation-duration:.01s !important;animation-iteration-count:1 !important;transition:none !important}}
`;

function roundRect(ctx, x, y, w, h, r) {
  if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
  ctx.rect(x, y, w, h);   // older Safari: square corners
}

// 3.9.62: with the difficulty of a real block in it, the line with its height broke in two on a phone, from edge to edge. So its
// letters are as large as one line allows. words: what it says; rim: the plate around it and what is left free beside it, in pixels
export const oneLine = (words, rim, most) => `clamp(9.5px, calc((100vw - ${rim}px) / ${[...words].reduce((n, c) => n + (c.codePointAt(0) > 0x2e80 ? 1.02 : 0.612), 0).toFixed(2)}), ${most}px)`;

export default function CashCelebration({ block, onDismiss, tt = (x) => x }) {
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const flashRef = useRef(null);
  const [struck, setStruck] = useState(false);
  const [steam] = useState(isSteam), [look] = useState(lookId), green = !steam && !look;

  const sv2 = block && (block.protocol === 'sv2' || block.worker === 'SV2');
  const solve = block ? (Number(block.shareDiff) || Number(block.solveDiff) || 0) : 0;
  const high = block && block.height != null ? Number(block.height).toLocaleString() : '—', hard = solve ? fmtDiff(solve) : '—';

  useEffect(() => {
    if (green) { const a = setTimeout(() => setStruck(true), OPENS * 1000), b = setTimeout(() => onDismiss && onDismiss(), 60000); return () => { clearTimeout(a); clearTimeout(b); }; }
    const cv = canvasRef.current;
    const ctx = cv && cv.getContext('2d');
    if (!ctx) return undefined;
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mark = typeof window.Path2D === 'function' ? new window.Path2D(MARK_D) : null;
    let bills = [], raf = 0, last = 0, emit = 0, storm = false, hx = 0, hy = 0, lean = 0;
    const timers = [];

    const size = () => {
      const dpr = window.devicePixelRatio || 1;
      cv.width = window.innerWidth * dpr; cv.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    let side = 0;
    // The Vault and Jade Temple: they come out of the open door, toward you
    const door = look === 'vault' || look === 'jade';
    const out = (n) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 3 + Math.random() * 24; bills.push({ ...bill(hx, hy, 0, 0), z: 1, vz: 0.010 + Math.random() * 0.012, X: Math.cos(a) * r, Y: Math.sin(a) * r, w0: 13 + Math.random() * 5 }); } };
    // Greenback: they rain down
    const rain = (n) => { for (let i = 0; i < n; i++) bills.push(bill(Math.random() * window.innerWidth, -20 - Math.random() * 120, (Math.random() - 0.5) * 1.4, 0.4 + Math.random())); };
    // High Roller: out of the machine's tray, and over its edge
    const pour = (n, power = 1) => { const w = window.innerWidth < 600 ? 46 : 80; for (let i = 0; i < n; i++) { const q = (Math.random() - 0.5) * 2; bills.push({ ...bill(hx + q * w, hy, q * 4.2 + (Math.random() - 0.5) * 2.4, -(3.5 + Math.random() * 9.5) * power), grow: 0.10 + Math.random() * 0.22 }); } };
    const locate = () => {
      if (door) { hx = window.innerWidth / 2; hy = window.innerHeight * 0.43; return; }
      if (look === 'roll') { const el = rootRef.current && rootRef.current.querySelector('.lscc-jack'), r = el && el.getBoundingClientRect(); if (r) { hx = r.left + (r.width * JACKPOT.tray[0]) / JACKPOT.w; hy = r.top + (r.height * JACKPOT.tray[1]) / JACKPOT.h; } return; }
      if (look) return;
      if (steam) {   // one pipe, then the other, each leaning a little toward the middle
        const { at } = place(window.innerWidth, window.innerHeight); side = 1 - side;
        [hx, hy] = side ? at(178, 905) : at(606, 885); lean = side ? 0.2 : -0.2;
      }
    };
    const bill = (x, y, vx, vy) => ({ x, y, vx, vy, w: 34 + Math.random() * 10, h: 16 + Math.random() * 4,
      flip: Math.random() * 6, vflip: (Math.random() - 0.5) * 0.28, spin: Math.random() * 6, vspin: (Math.random() - 0.5) * 0.12,
      sway: Math.random() * 6, life: 1 });
    const geyser = (n, power, spread) => {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + lean + (Math.random() - 0.5) * spread;
        const sp = power * (0.55 + Math.random() * 0.8);
        bills.push(bill(hx + (Math.random() - 0.5) * 16, hy, Math.cos(a) * sp, Math.sin(a) * sp));
      }
    };
    const drawMark = (s, color) => {
      if (!mark) return;
      const sc = s / 1879;
      ctx.save(); ctx.scale(sc, -sc); ctx.translate(-856, -700); ctx.fillStyle = color; ctx.fill(mark); ctx.restore();
    };
    const drawBill = (b) => {
      const cat = Math.abs(Math.cos(b.flip)); const h = b.h * (0.25 + 0.75 * cat); const sh = look === 'note' ? 0.84 + 0.16 * cat : 0.55 + 0.45 * cat;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.spin); ctx.globalAlpha = Math.max(0, Math.min(1, b.life));
      const g = ctx.createLinearGradient(-b.w / 2, 0, b.w / 2, 0);
      const tone = look === 'note' ? [[196, 212, 186], [238, 245, 228]] : look ? [[92, 134, 98], [170, 206, 168]] : [[16, 120, 90], [52, 211, 153]], rgb = (c) => `rgba(${(c[0] * sh) | 0},${(c[1] * sh) | 0},${(c[2] * sh) | 0},1)`;
      const edge = rgb(tone[0]);
      g.addColorStop(0, edge); g.addColorStop(0.5, rgb(tone[1])); g.addColorStop(1, edge);
      ctx.fillStyle = g; ctx.beginPath(); roundRect(ctx, -b.w / 2, -h / 2, b.w, h, 2.5); ctx.fill();
      const m = b.w / 40; ctx.strokeStyle = look ? `rgba(18,58,43,${0.85 * cat})` : `rgba(230,255,245,${0.55 * cat})`; ctx.lineWidth = look ? 0.9 * m : 1;
      ctx.beginPath(); roundRect(ctx, -b.w / 2 + 3 * m, -h / 2 + 2 * m, b.w - 6 * m, Math.max(1, h - 4 * m), 2); ctx.stroke();
      if (cat > 0.35) {
        ctx.globalAlpha = Math.max(0, b.life) * (cat - 0.2); ctx.fillStyle = 'rgba(6,30,20,.9)';
        ctx.beginPath(); ctx.ellipse(0, 0, h * 0.34, h * 0.34, 0, 0, 7); ctx.fill();
        drawMark(h * 0.52, look ? '#e6f0dc' : '#34D399');
      }
      ctx.restore();
    };
    const frame = (ts) => {
      if (!last) last = ts;
      const dt = Math.min(34, ts - last); last = ts;
      ctx.clearRect(0, 0, cv.width, cv.height);
      const H = window.innerHeight, k = dt / 16;
      for (const b of bills) {
        if (b.z) {
          b.z -= b.vz * k * (0.35 + b.z); if (b.z < 0.05) { b.life = 0; continue; }
          const s = 1 / b.z; b.x = hx + b.X * s; b.y = hy + b.Y * s; b.w = b.w0 * Math.pow(s, 0.9); b.h = b.w * 0.47; b.flip += b.vflip * 0.4 * k; b.spin += b.vspin * 0.4 * k; if (b.w > 260) b.life -= 0.08 * k; drawBill(b); continue;
        }
        if (look === 'note') { b.sway += 0.05 * k; b.vy = Math.min(2.6, b.vy + 0.012 * k); b.x += (b.vx + Math.sin(b.sway) * 1.3) * k; b.y += b.vy * k; b.flip += b.vflip * 0.5 * k; b.spin += b.vspin * 0.5 * k; if (b.y > H + 30) b.life = 0; drawBill(b); continue; }
        b.vx *= Math.pow(0.97, k); b.vy += 0.13 * k; b.vy *= Math.pow(0.985, k); b.sway += 0.06 * k;
        b.x += (b.vx + Math.sin(b.sway) * 1.1) * k; b.y += b.vy * k; b.flip += b.vflip * k; b.spin += b.vspin * k;
        if (b.grow) { b.w += b.grow * k; b.h = b.w * 0.47; }
        if (b.y > H + 30) b.life -= 0.04 * k;
        drawBill(b);
      }
      bills = bills.filter((b) => b.life > 0 && b.y < H + 60);
      if (storm && look) { emit += dt; if (emit > (look === 'note' ? 130 : 60)) { emit = 0; if (door) out(2); else if (look === 'roll') { locate(); pour(2, 0.8); } else rain(1); } }
      else if (storm) { emit += dt; if (emit > 34) { emit = 0; locate(); geyser(4, 12, 0.5); } }
      raf = requestAnimationFrame(frame);
    };
    const impact = () => {
      setStruck(true);
      const fl = flashRef.current;
      if (fl) {
        fl.style.transition = 'none'; fl.style.background = look === 'roll' ? 'rgba(255,214,130,.5)' : 'rgba(52,211,153,.55)';
        requestAnimationFrame(() => { fl.style.transition = 'background .45s'; fl.style.background = look === 'roll' ? 'rgba(255,214,130,0)' : 'rgba(52,211,153,0)'; });
      }
      locate();
      if (look) { if (door) out(reduce ? 14 : 34); else if (look === 'roll') pour(reduce ? 16 : 54); else rain(reduce ? 8 : 16); if (!reduce) storm = true; return; }
      if (reduce) { geyser(18, 9, 0.5); return; }   // a short burst, no storm
      geyser(36, 15, 0.55); locate(); geyser(36, 15, 0.55);
      storm = true;
      timers.push(setTimeout(() => { storm = false; }, 2300));
    };

    size();
    window.addEventListener('resize', size);
    raf = requestAnimationFrame(frame);
    timers.push(setTimeout(impact, reduce ? 60 : look === 'roll' ? 1650 : 900));      // when the third reel stops, or the door gives way
    timers.push(setTimeout(() => onDismiss && onDismiss(), 60000));   // stays up for screenshots; closes on unattended screens
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
      timers.forEach(clearTimeout);
    };
  }, [onDismiss, steam, look, green]);

  return (
    <div ref={rootRef} className={'lscc' + (steam ? ' steam' : '') + (green ? ' green' : '') + (look ? ` look ${look}` : '') + (struck ? ' struck' : '')} onClick={() => onDismiss && onDismiss()}
      role="dialog" aria-label={tt('Block found')}>
      <style>{CSS}</style>
      {steam && <SteamFound cash/>}
      {look && look !== 'note' && <div className="lscc-hall"><i/></div>}
      {look === 'roll' && <div className="lscc-jack"><Jackpot style={{ width: '100%', height: '100%' }} spin={(i, w, h) => <g className={`lkr-reel r${i}`}>{[0, 1, 2, 3, 4, 5, 6, 7, 8].map((q) => { const y = h / 2 + q * w * 1.12; return q % 4 === 0 && q < 8 ? <image key={q} href="/cash-glyph.png" x={w * .06} y={y - w * .44} width={w * .88} height={w * .88}/> : <path key={q} d={SUIT[(q + i) % 4]} transform={`translate(${w * .2} ${y - w * .3}) scale(${w * .006})`} fill={(q + i) % 2 ? '#a81f2b' : '#0c5a3a'}/>; })}</g>}/></div>}
      {look === 'jade' && <div className="lscc-gate"><img src="/jade/treasure.webp?v=c8a0f675" alt=""/><div><i className="l"/><i className="r"/></div></div>}
      {look === 'note' && <><i className="lscc-ros a"/><i className="lscc-ros b"/><div className="lscc-print"><NoteBill block={block}/></div></>}
      {green ? <BlockBreaks over={`${sv2 ? 'Stratum V2' : 'Stratum V1'} · ${tt('solo')}`} head={tt('BLOCK FOUND')} pay={Number(block && block.reward) > 0 ? `+${Number(block.reward).toFixed(2)} BCH` : ''} foot={104}/> : <><canvas ref={canvasRef} className="lscc-bills"/>
      <div ref={flashRef} className="lscc-flash"/></>}
      <div className="lscc-wrap">
        {!green && <><div className="lscc-kick">{sv2 ? 'Stratum V2' : 'Stratum V1'} · {tt('solo')}</div>
        <div className="lscc-head" style={{ fontSize: headSize(tt('BLOCK FOUND'), steam || look ? 10.2 : 13) }}>{tt('BLOCK FOUND')}</div></>}
        <div className="lscc-meta" style={{ '--one': oneLine(`${tt('height')} ${high} \u00b7 ${tt('solve diff')} ${hard}`, green ? 68 : 96, look ? 12.4 : 14) }}>
          {tt('height')} <b>{high}</b>{'\u00a0\u00b7 '}{tt('solve diff')} <b style={{ whiteSpace: 'nowrap' }}>{hard}</b>
        </div>
      </div>
      <div className="lscc-dismiss">{tt('tap anywhere to close · stays up for screenshots')}</div>
    </div>
  );
}
