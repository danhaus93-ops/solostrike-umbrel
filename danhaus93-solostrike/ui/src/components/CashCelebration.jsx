// LoneStrike Cash's block-found celebration, kept from Cash 1.4.x as approved
// on the preview canvas: the pickaxe swings down on the green cube, a hole
// cracks open in its top, and bills geyser out of it and tip over the rim,
// over "BLOCK FOUND" with the block's height, solve difficulty and protocol.
// It stays up for screenshots until tapped (or a minute passes).
// In the Steampunk theme it happens in the painted machine hall instead: the B is struck
// on its green medal, and the pipes on both sides blow the bills up.
import React, { useEffect, useRef, useState } from 'react';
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
.lscc-meta{font-family:var(--fm);font-size:14px;color:var(--text-2);margin-top:12px;opacity:0}
.lscc-meta b{color:var(--gold,#FCD34D)} .lscc-meta .lscc-proto{color:#34D399}
.lscc.struck .lscc-meta{animation:lsccfadem .5s .35s forwards}
@keyframes lsccfadem{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
/* a true 3D cube: no filter on any 3D ancestor, it flattens preserve-3d */
.lscc-scene{position:relative;height:220px;margin:2px auto 0}
.lscc-glow{position:absolute;left:50%;top:58%;width:230px;height:110px;transform:translate(-50%,-50%);background:radial-gradient(50% 50% at 50% 50%, rgba(16,185,129,.5), rgba(16,185,129,0) 70%);z-index:0}
.lscc-stage{position:absolute;inset:0;perspective:820px;z-index:1}
.lscc-cube{position:absolute;left:50%;top:56%;width:110px;height:110px;margin:-55px 0 0 -55px;transform-style:preserve-3d;transform:rotateX(-24deg) rotateY(-34deg)}
.lscc.struck .lscc-cube{animation:lsccjud .5s cubic-bezier(.3,1.6,.4,1) forwards, lsccsway 5s .5s ease-in-out infinite}
@keyframes lsccjud{0%{transform:rotateX(-24deg) rotateY(-34deg) scale(1)}18%{transform:rotateX(-16deg) rotateY(-28deg) scale(.93,1.06) translateY(5px)}45%{transform:rotateX(-27deg) rotateY(-38deg) scale(1.04,.96)}100%{transform:rotateX(-24deg) rotateY(-34deg) scale(1)}}
@keyframes lsccsway{0%,100%{transform:rotateX(-24deg) rotateY(-34deg)}50%{transform:rotateX(-24deg) rotateY(-24deg)}}
.lscc-face{position:absolute;width:110px;height:110px;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 2px rgba(180,255,230,.22)}
.lscc-top{background:linear-gradient(135deg,#5ff0c0,#2bd39a);transform:rotateX(90deg) translateZ(55px)}
.lscc-front{background:linear-gradient(160deg,#18b083,#0c7a5c);transform:translateZ(55px)}
.lscc-right{background:linear-gradient(160deg,#0c7a5c,#064635);transform:rotateY(90deg) translateZ(55px)}
.lscc-back{background:#0a6a50;transform:rotateY(180deg) translateZ(55px)}
.lscc-left{background:#086048;transform:rotateY(-90deg) translateZ(55px)}
.lscc-bot{background:#053528;transform:rotateX(-90deg) translateZ(55px)}
.lscc-plate{width:58px;height:58px;border-radius:13px;background:#052018;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 1.5px rgba(52,211,153,.35), 0 2px 8px rgba(0,25,15,.5)}
.lscc-hole{position:absolute;inset:0;opacity:0;transform:scale(.3);transform-origin:52% 46%}
.lscc.struck .lscc-hole{opacity:1;transform:scale(1);transition:opacity .1s, transform .28s cubic-bezier(.2,1.5,.4,1)}
.lscc-pick{position:absolute;left:50%;top:50%;font-size:86px;z-index:3;transform-origin:85% 85%;opacity:0;line-height:1}
.lscc .lscc-pick{animation:lsccswing .6s cubic-bezier(.55,0,.9,.35) forwards}
@keyframes lsccswing{0%{opacity:0;transform:translate(96px,-230px) rotate(112deg)}22%{opacity:1}100%{opacity:1;transform:translate(-2px,-138px) rotate(-18deg)}}
.lscc.struck .lscc-pick{animation:lsccrec .8s .02s ease-out forwards}
@keyframes lsccrec{0%{opacity:1;transform:translate(-2px,-138px) rotate(-18deg)}30%{transform:translate(30px,-176px) rotate(40deg)}100%{opacity:0;transform:translate(86px,-224px) rotate(96deg)}}
/* Steampunk: the hall fills the screen, words above the machine, numbers on a plate below */
.lscc.steam{background:#07100d;-webkit-backdrop-filter:none;backdrop-filter:none}
.lscc.steam .lscc-wrap{position:absolute;inset:0;z-index:3}
.lscc.steam .lscc-kick{position:absolute;left:0;right:0;top:9%;color:#9FF0CF;text-shadow:0 1px 3px #000}
.lscc.steam .lscc-head{position:absolute;left:0;right:0;top:11.8%;margin:0;font-family:var(--fd);font-size:min(10.2vw,64px);font-weight:700;letter-spacing:.09em;text-shadow:none;background:linear-gradient(180deg,#F2FFF9 8%,#A8F5D5 46%,#2FB98A 54%,#9BEFCB 92%);-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 2px 0 #04140e) drop-shadow(0 0 16px rgba(52,211,153,.55))}
.lscc.steam .lscc-meta{position:absolute;left:0;right:0;bottom:70px;margin:0 auto;width:max-content;max-width:calc(100vw - 28px);box-sizing:border-box;padding:12px 18px}
@media (prefers-reduced-motion: reduce){.lscc *{animation-duration:.01s !important;animation-iteration-count:1 !important;transition:none !important}}
`;

function roundRect(ctx, x, y, w, h, r) {
  if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
  ctx.rect(x, y, w, h);   // older Safari: square corners
}

export default function CashCelebration({ block, onDismiss, tt = (x) => x }) {
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const flashRef = useRef(null);
  const cubeTopRef = useRef(null);
  const [struck, setStruck] = useState(false);
  const [steam] = useState(isSteam), [look] = useState(lookId);

  const sv2 = block && (block.protocol === 'sv2' || block.worker === 'SV2');
  const proto = sv2 ? 'SV2' : 'SV1';
  const solve = block ? (Number(block.shareDiff) || Number(block.solveDiff) || 0) : 0;

  useEffect(() => {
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
        [hx, hy] = side ? at(178, 905) : at(606, 885); lean = side ? 0.2 : -0.2; return;
      }
      const tf = cubeTopRef.current; if (!tf) return;
      const r = tf.getBoundingClientRect();
      hx = r.left + r.width * 0.52; hy = r.top + r.height * 0.42;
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
    const spill = (n) => {
      for (let i = 0; i < n; i++) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        bills.push(bill(hx + dir * (10 + Math.random() * 10), hy + 2, dir * (0.6 + Math.random() * 1.4), -(0.5 + Math.random() * 1.2)));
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
      else if (storm) { emit += dt; if (emit > 34) { emit = 0; locate(); geyser(4, 12, 0.5); if (!steam && Math.random() < 0.5) spill(1); } }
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
      if (steam) { geyser(36, 15, 0.55); locate(); geyser(36, 15, 0.55); } else { geyser(70, 15, 0.55); spill(6); }
      storm = true;
      timers.push(setTimeout(() => { storm = false; }, 2300));
    };

    size();
    window.addEventListener('resize', size);
    raf = requestAnimationFrame(frame);
    timers.push(setTimeout(impact, reduce ? 60 : look === 'roll' ? 1650 : steam || look ? 900 : 620));      // when the third reel stops, or the door gives way
    timers.push(setTimeout(() => onDismiss && onDismiss(), 60000));   // stays up for screenshots; closes on unattended screens
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
      timers.forEach(clearTimeout);
    };
  }, [onDismiss, steam, look]);

  return (
    <div ref={rootRef} className={'lscc' + (steam ? ' steam' : '') + (look ? ` look ${look}` : '') + (struck ? ' struck' : '')} onClick={() => onDismiss && onDismiss()}
      role="dialog" aria-label={tt('Block found')}>
      <style>{CSS}</style>
      {steam && <SteamFound cash/>}
      {look && look !== 'note' && <div className="lscc-hall"><i/></div>}
      {look === 'roll' && <div className="lscc-jack"><Jackpot style={{ width: '100%', height: '100%' }} spin={(i, w, h) => <g className={`lkr-reel r${i}`}>{[0, 1, 2, 3, 4, 5, 6, 7, 8].map((q) => { const y = h / 2 + q * w * 1.12; return q % 4 === 0 && q < 8 ? <image key={q} href="/cash-glyph.png" x={w * .06} y={y - w * .44} width={w * .88} height={w * .88}/> : <path key={q} d={SUIT[(q + i) % 4]} transform={`translate(${w * .2} ${y - w * .3}) scale(${w * .006})`} fill={(q + i) % 2 ? '#a81f2b' : '#0c5a3a'}/>; })}</g>}/></div>}
      {look === 'jade' && <div className="lscc-gate"><img src="/jade/treasure.webp?v=c8a0f675" alt=""/><div><i className="l"/><i className="r"/></div></div>}
      {look === 'note' && <><i className="lscc-ros a"/><i className="lscc-ros b"/><div className="lscc-print"><NoteBill block={block}/></div></>}
      <canvas ref={canvasRef} className="lscc-bills"/>
      <div ref={flashRef} className="lscc-flash"/>
      <div className="lscc-wrap">
        <div className="lscc-kick">{sv2 ? 'Stratum V2' : 'Stratum V1'} · {tt('solo')}</div>
        <div className="lscc-head" style={{ fontSize: headSize(tt('BLOCK FOUND'), steam || look ? 10.2 : 13) }}>{tt('BLOCK FOUND')}</div>
        {!steam && !look && <div className="lscc-scene">
          <div className="lscc-glow"/>
          <div className="lscc-stage"><div className="lscc-cube">
            <div ref={cubeTopRef} className="lscc-face lscc-top">
              <div className="lscc-hole"><svg viewBox="0 0 110 110" aria-hidden="true">
                <path d="M52 44 L26 30 M60 40 L84 22 M44 54 L18 62 M66 54 L92 60 M50 60 L38 88 M62 58 L76 84" stroke="rgba(6,40,28,.85)" strokeWidth="2.2" fill="none" strokeLinecap="round"/>
                <polygon points="53,32 66,36 72,46 68,58 56,64 44,60 38,50 42,38" fill="none" stroke="rgba(252,211,77,.85)" strokeWidth="4" opacity=".7"/>
                <polygon points="53,32 66,36 72,46 68,58 56,64 44,60 38,50 42,38" fill="#041f18"/>
                <polygon points="55,38 64,41 67,48 63,55 55,58 47,55 44,48 48,41" fill="#020f0b"/>
              </svg></div>
            </div>
            <div className="lscc-face lscc-front"><span className="lscc-plate"><img src="/cash-mark.svg" alt="" draggable={false} style={{ width:'72%', height:'72%', objectFit:'contain', display:'block' }}/></span></div>
            <div className="lscc-face lscc-right"/>
            <div className="lscc-face lscc-back"/>
            <div className="lscc-face lscc-left"/>
            <div className="lscc-face lscc-bot"/>
          </div></div>
          <div className="lscc-pick" aria-hidden="true">{'\u26CF\uFE0F'}</div>
        </div>}
        <div className="lscc-meta">
          {tt('height')} <b>{block && block.height != null ? Number(block.height).toLocaleString() : '—'}</b>
          {'\u00a0\u00b7\u00a0 '}{tt('solve diff')} <b>{solve ? fmtDiff(solve) : '—'}</b>
          {'\u00a0\u00b7\u00a0 '}<span className="lscc-proto">{proto}</span>
        </div>
      </div>
      <div className="lscc-dismiss">{tt('tap anywhere to close · stays up for screenshots')}</div>
    </div>
  );
}
