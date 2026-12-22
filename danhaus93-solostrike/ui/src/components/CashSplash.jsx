// LoneStrike Cash's loading screen: the pickaxe strikes the green block and
// bills pour out of it, the way Cash's block celebration pours them. Built from
// the design approved on the preview canvas (cash-loading-screen): the same
// cube, swing and bill physics, laid out on a 390 x 420 stage centred in the
// window. The bills' flights are worked out here, once, from a fixed seed,
// instead of shipping a stylesheet with every keyframe written out.
import React, { useMemo } from 'react';

const LOOP = 2.6;      // seconds per strike
const IMPACT = 0.24;   // where in the loop the head lands
const GEYSER = 24;     // bills thrown up out of the hole
const SPILL = 10;      // bills tipping over the rim
const FRAMES = 112;    // each bill's flight, in 60 fps frames

function rng(seed) {   // mulberry32: the same bills on every load
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const f2 = (n) => (Math.round(n * 100) / 100).toFixed(2);
const deg = (r) => Math.round(r * 180 / Math.PI);
const tf = ([x, y, spin, flip]) => `translate(${f1(x)}px,${f1(y)}px) rotate(${deg(spin)}deg) rotateX(${deg(flip)}deg)`;

// One bill's keyframes and its still frame, as Cash's celebration throws them
// (celGeyser) or tips them over the rim (celSpill)
function billCss(i, spill, rand) {
  let vx, vy;
  if (spill) {
    const d = rand() < 0.5 ? -1 : 1;
    vx = d * (0.6 + rand() * 1.6);
    vy = -(0.6 + rand() * 1.4);
  } else {
    const a = -Math.PI / 2 + (rand() - 0.5) * 1.25;
    const sp = 6.9 * (0.55 + rand() * 0.8);
    vx = Math.cos(a) * sp;
    vy = Math.sin(a) * sp;
  }
  let flip = rand() * 6; const vflip = (rand() - 0.5) * 0.28;
  let spin = rand() * 6; const vspin = (rand() - 0.5) * 0.12;
  let sway = rand() * 6;
  let x = 0, y = 0;
  const pts = [];
  for (let f = 0; f <= FRAMES; f++) {
    if (f) {
      vx *= 0.97; vy += 0.13; vy *= 0.985; sway += 0.06;
      x += vx + Math.sin(sway) * 1.1; y += vy; flip += vflip; spin += vspin;
    }
    pts.push([x, y, spin, flip]);
  }
  const launch = IMPACT + 0.004 + rand() * 0.05;   // a ragged burst, not one frame
  const span = FRAMES / 60 / LOOP;
  const stops = [];
  for (let k = 0; k <= FRAMES; k += 6) {
    const pct = launch + span * k / FRAMES;
    if (pct > 0.985) break;
    const op = k < FRAMES * 0.8 ? 1 : Math.max(0, 1 - (k - FRAMES * 0.8) / (FRAMES * 0.2));
    stops.push([pct, pts[k], op]);
  }
  const kf = [`0%,${f2(launch * 100 - 0.05)}%{opacity:0;transform:translate(0,0) rotate(0deg) rotateX(70deg)}`];
  for (const [pct, p, op] of stops) kf.push(`${f2(pct * 100)}%{opacity:${f2(op)};transform:${tf(p)}}`);
  const last = stops[stops.length - 1];
  kf.push(`${f2(Math.min(99.9, last[0] * 100 + 0.4))}%,100%{opacity:0;transform:${tf(last[1])}}`);
  const mid = stops[Math.floor(stops.length / 3)][1];   // the still frame: a third of the way through
  return `@keyframes lscb${i}{${kf.join('')}}\n.lscb${i}{transform:${tf(mid)};animation:lscb${i} ${LOOP}s linear infinite}`;
}

export function cashSplashCss() {
  const rand = rng(11);
  const bills = [];
  for (let i = 0; i < GEYSER + SPILL; i++) bills.push(billCss(i, i >= GEYSER, rand));
  const I = IMPACT * 100;
  return `
.lsc-splash{position:fixed;inset:0;overflow:hidden;background:radial-gradient(60% 34% at 50% 43%, rgba(16,185,129,.20), rgba(16,185,129,0) 70%), linear-gradient(180deg,#04140f 0%,#062019 55%,#03110d 100%);font-family:var(--fm)}
.lsc-hex{position:absolute;inset:0;background-image:url(/cash-hex.svg);background-size:45px 78px;opacity:.9;-webkit-mask-image:radial-gradient(70% 55% at 50% 45%, #000 35%, transparent 100%);mask-image:radial-gradient(70% 55% at 50% 45%, #000 35%, transparent 100%)}
.lsc-flash{position:absolute;inset:0;background:radial-gradient(45% 30% at 50% 42%, rgba(52,211,153,.55), rgba(52,211,153,0) 70%);opacity:0;animation:lscflash ${LOOP}s linear infinite}
@keyframes lscflash{0%,${(I - 0.5).toFixed(1)}%{opacity:0}${I.toFixed(1)}%{opacity:1}${(I + 12).toFixed(1)}%,100%{opacity:0}}
.lsc-stage{position:absolute;left:50%;top:50%;width:390px;height:420px;margin:-172px 0 0 -195px;perspective:820px}
.lsc-cube{position:absolute;left:140px;top:67px;width:110px;height:110px;transform-style:preserve-3d;transform:rotateX(-24deg) rotateY(-34deg);animation:lscjolt ${LOOP}s linear infinite}
@keyframes lscjolt{0%,${(I - 0.3).toFixed(1)}%{transform:rotateX(-24deg) rotateY(-34deg) scale(1)}${(I + 2).toFixed(1)}%{transform:rotateX(-16deg) rotateY(-28deg) scale(.93,1.06) translateY(5px)}${(I + 7).toFixed(1)}%{transform:rotateX(-27deg) rotateY(-38deg) scale(1.04,.96)}${(I + 16).toFixed(1)}%{transform:rotateX(-24deg) rotateY(-34deg) scale(1)}62%{transform:rotateX(-24deg) rotateY(-26deg) scale(1)}100%{transform:rotateX(-24deg) rotateY(-34deg) scale(1)}}
.lsc-face{position:absolute;left:0;top:0;width:110px;height:110px;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 2px rgba(180,255,230,.22)}
.lsc-top{background:linear-gradient(135deg,rgba(140,255,215,.34),rgba(60,220,160,.12)),url(/ore/face3.webp?v=924c4ecd) 0 0/100% 100% #2bd39a;transform:rotateX(90deg) translateZ(55px)}
.lsc-front{background:linear-gradient(160deg,rgba(24,176,131,.10),rgba(4,40,28,.22)),url(/ore/face1.webp?v=4a032659) 0 0/100% 100% #0c7a5c;transform:translateZ(55px)}
.lsc-right{background:linear-gradient(160deg,rgba(2,26,19,.42),rgba(2,20,14,.66)),url(/ore/face2.webp?v=5705cd0b) 0 0/100% 100% #064635;transform:rotateY(90deg) translateZ(55px)}
.lsc-back{background:#0a6a50;transform:rotateY(180deg) translateZ(55px)}
.lsc-left{background:linear-gradient(160deg,rgba(2,26,19,.42),rgba(2,20,14,.66)),url(/ore/face3.webp?v=924c4ecd) 0 0/100% 100% #086048;transform:rotateY(-90deg) translateZ(55px)}
.lsc-bot{background:#053528;transform:rotateX(-90deg) translateZ(55px)}
.lsc-plate{width:58px;height:58px;border-radius:13px;background:#052018;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 1.5px rgba(52,211,153,.35), 0 2px 8px rgba(0,25,15,.5)}
.lsc-mark{height:42px;width:auto;display:block}
.lsc-hole{position:absolute;left:0;top:0;width:110px;height:110px;transform-origin:52% 46%;animation:lschole ${LOOP}s linear infinite}
@keyframes lschole{0%,${(I - 0.3).toFixed(1)}%{opacity:0;transform:scale(.3)}${(I + 3).toFixed(1)}%{opacity:1;transform:scale(1.08)}${(I + 8).toFixed(1)}%{opacity:1;transform:scale(1)}86%{opacity:1;transform:scale(1)}97%,100%{opacity:0;transform:scale(.9)}}
.lsc-pick{position:absolute;right:86px;top:36px;height:118px;width:auto;transform-origin:100% 100%;transform:rotate(-18deg);animation:lscpick ${LOOP}s linear infinite;filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))}
@keyframes lscpick{0%{transform:rotate(26deg);animation-timing-function:ease-in}${(I - 12).toFixed(1)}%{transform:rotate(30deg);animation-timing-function:cubic-bezier(.55,0,.9,.35)}${I.toFixed(1)}%{transform:rotate(-18deg);animation-timing-function:ease-out}${(I + 6).toFixed(1)}%{transform:rotate(-12deg)}${(I + 12).toFixed(1)}%{transform:rotate(-15deg);animation-timing-function:ease-in-out}100%{transform:rotate(26deg)}}
.lsc-bills{position:absolute;left:178px;top:57.5px;width:38px;height:19px;perspective:300px}
.lsc-bill{position:absolute;left:0;top:0;width:38px;height:19px;display:block}
${bills.join('\n')}
.lsc-word{position:absolute;left:0;right:0;top:340px;text-align:center;font-size:21px;font-weight:800;letter-spacing:.32em;padding-left:.32em;background:linear-gradient(180deg,#ECFDF5 0%,#6EE7B7 45%,#10B981 100%);-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:0 0 22px rgba(52,211,153,.25)}
.lsc-sub{position:absolute;left:0;right:0;top:382px;text-align:center;font-size:11px;letter-spacing:.24em;text-transform:uppercase;color:#86C9AE}
.lsc-dots::after{content:'';animation:lscdots 1.6s steps(4,end) infinite}
@keyframes lscdots{0%{content:''}25%{content:'.'}50%{content:'..'}75%,100%{content:'...'}}
@media (prefers-reduced-motion: reduce){.lsc-flash,.lsc-cube,.lsc-hole,.lsc-pick,.lsc-bill,.lsc-dots::after{animation:none !important}.lsc-dots::after{content:'\\2026'}}
`;
}

// The cracks and the hole the strike opens in the top face
const HOLE_SVG = (
  <svg className="lsc-hole" viewBox="0 0 110 110" aria-hidden="true">
    <path d="M52 44 L26 30 M60 40 L84 22 M44 54 L18 62 M66 54 L92 60 M50 60 L38 88 M62 58 L76 84" stroke="rgba(6,40,28,.85)" strokeWidth="2.2" fill="none" strokeLinecap="round"/>
    <polygon points="53,32 66,36 72,46 68,58 56,64 44,60 38,50 42,38" fill="none" stroke="rgba(252,211,77,.85)" strokeWidth="4" opacity=".7"/>
    <polygon points="53,32 66,36 72,46 68,58 56,64 44,60 38,50 42,38" fill="#041f18"/>
    <polygon points="55,38 64,41 67,48 63,55 55,58 47,55 44,48 48,41" fill="#020f0b"/>
  </svg>
);

export default function CashSplash({ label = 'Connecting to pool' }) {
  const css = useMemo(() => cashSplashCss(), []);
  const bills = useMemo(() => Array.from({ length: GEYSER + SPILL }, (_, i) => (
    <img key={i} className={`lsc-bill lscb${i}`} src="/cash-bill.png" alt="" draggable={false}/>
  )), []);
  return (
    <div className="lsc-splash" role="status" aria-label={label}>
      <style>{css}</style>
      <div className="lsc-hex"/>
      <div className="lsc-flash"/>
      <div className="lsc-stage">
        <div className="lsc-cube">
          <div className="lsc-face lsc-top">{HOLE_SVG}</div>
          <div className="lsc-face lsc-front"><span className="lsc-plate"><img className="lsc-mark" src="/cash-mark.svg" alt="" draggable={false}/></span></div>
          <div className="lsc-face lsc-right"/>
          <div className="lsc-face lsc-back"/>
          <div className="lsc-face lsc-left"/>
          <div className="lsc-face lsc-bot"/>
        </div>
        <div className="lsc-bills">{bills}</div>
        <img className="lsc-pick" src="/splash-pickaxe.png" alt="" draggable={false}/>
        <div className="lsc-word">LONESTRIKE CASH</div>
        <div className="lsc-sub"><span className="lsc-dots">{label}</span></div>
      </div>
    </div>
  );
}
