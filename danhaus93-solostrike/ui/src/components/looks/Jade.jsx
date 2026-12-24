// Jade Temple: the hashrate in gold on tiles of jade, beside a fire that burns as high as it
// stands against its peak; Closest Strike an amulet broken in two, whose halves close as the
// best share nears a block; the blocks as carved tiles on a vine. Painted by Gemini for Gavin.
import React, { useEffect, useId, useRef } from 'react';
import { fmtNum } from '../cards/num.js';
import { calm } from '../steam/calm.js';
import { cut } from './Roll.jsx';

// how wide a tile and the point's place are, and how large their figures, for so many tiles
const TILE = { 3: [60, 20, 56], 4: [45, 17, 47], 5: [37, 15, 40.5] };

export function JadeHero({ text, unit, level = 1, note = '', up = true }) {
  const id = useId().replace(/:/g, ''), chars = text.split(''), n = chars.filter((c) => c !== '.').length, [DW, PW, size] = TILE[Math.max(3, Math.min(5, n))];
  const wide = chars.reduce((w, c) => w + (c === '.' ? PW : DW), 0), k = Math.min(1.06, 208 / wide); let x = 0, place = n;
  // a figure that is new is carved in light, and cools to gold
  const last = useRef(text), old = last.current; useEffect(() => { last.current = text; });
  const digits = (s) => s.split('').filter((c) => c !== '.').reverse(), before = digits(old), still = calm(), l = Math.max(0, Math.min(1, level)), fire = 34 + 52 * l;
  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox="0 0 343 138" width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label={`${text} ${unit}${note ? `, ${note}` : ''}`}>
        <defs>
          <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff3c8"/><stop offset=".42" stopColor="#f0c870"/><stop offset=".56" stopColor="#c8903a"/><stop offset="1" stopColor="#f3d690"/></linearGradient>
          <radialGradient id={`${id}r`} cx=".5" cy=".46" r=".62"><stop offset="0" stopColor="#0f3b2a"/><stop offset="1" stopColor="#030806"/></radialGradient>
          <radialGradient id={`${id}p`}><stop offset=".25" stopColor="#b6ffd8" stopOpacity=".95"/><stop offset="1" stopColor="#3dd98a" stopOpacity="0"/></radialGradient>
          <radialGradient id={`${id}f`}><stop offset="0" stopColor="#7dffb9" stopOpacity=".62"/><stop offset=".4" stopColor="#3ddf92" stopOpacity=".22"/><stop offset="1" stopColor="#3ddf92" stopOpacity="0"/></radialGradient>
          <linearGradient id={`${id}e`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f6dc9a"/><stop offset=".5" stopColor="#9a6c2c"/><stop offset="1" stopColor="#e0b566"/></linearGradient>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d8ffe9" stopOpacity=".22"/><stop offset=".3" stopColor="#d8ffe9" stopOpacity="0"/><stop offset="1" stopColor="#000" stopOpacity=".42"/></linearGradient>
          <clipPath id={`${id}c`}><rect x="0" y="0" width={DW - 3} height="59" rx="3.4"/></clipPath>
        </defs>
        <ellipse cx="136" cy="135" rx="133" ry="4" fill="#000" opacity=".5"/>
        <rect x="26" y="24" width="220" height="86" fill={`url(#${id}r)`}/>
        <g transform={`translate(${136 - wide * k / 2} 30) scale(${k} 1)`}>
          {chars.map((c, i) => {
            const at = x, w = c === '.' ? PW : DW; x += w; if (c === '.') return <g key="point"><circle cx={at + w / 2} cy="47" r="11" fill={`url(#${id}p)`}/><circle cx={at + w / 2} cy="47" r="5.1" fill="#fbe7ae" stroke="#7a531c" strokeWidth="1.2"/></g>;
            place -= 1; const fresh = !still && before[place] !== undefined && before[place] !== c;
            return (
              <g key={`t${place}`} transform={`translate(${at + 1.5} 0)`}>
                <rect x="1.4" y="2.6" width={DW - 3} height="59" rx="3.4" fill="#000" opacity=".6"/>
                <g clipPath={`url(#${id}c)`}><image href="/jade/plaque.webp?v=6ee14640" x={-6 - (place * 23) % 40} y={-14 - (place * 17) % 24} width="104" height="104"/><rect width={DW - 3} height="59" fill={`url(#${id}s)`}/></g>
                <rect x=".7" y=".7" width={DW - 4.4} height="57.6" rx="3" fill="none" stroke={`url(#${id}e)`} strokeWidth="1.5"/><rect x="3.3" y="3.3" width={DW - 9.6} height="52.4" rx="1.6" fill="none" stroke="#04150d" strokeOpacity=".7" strokeWidth=".8"/>
                <text x={(DW - 3) / 2 + 1.1} y={29.5 + size * .355 + 1.5} textAnchor="middle" fontFamily="Cinzel" fontWeight="700" fontSize={size} fill="#02100a" stroke="#02100a" strokeWidth="2.6" strokeLinejoin="round" opacity=".85">{c}</text>
                <text key={c} className={fresh ? 'lkj-new' : undefined} x={(DW - 3) / 2} y={29.5 + size * .355} textAnchor="middle" fontFamily="Cinzel" fontWeight="700" fontSize={size} fill={`url(#${id}g)`}>{c}</text>
              </g>
            );
          })}
        </g>
        <text x={note ? 104 : 136} y="104.6" textAnchor="middle" fontFamily="Cinzel" fontWeight="700" fontSize="12.4" letterSpacing="1.4" fill="#f0cd84">{unit}</text>
        {note && <text x="166" y="104" textAnchor="middle" fontFamily="JetBrains Mono" fontWeight="700" fontSize="10.4" fill={up ? '#7dffb9' : '#ff8d86'}>{note}</text>}
        <image href="/jade/window.webp?v=be013256" width="272" height="134.3"/>
        <ellipse cx="311" cy="134" rx="24" ry="4" fill="#000" opacity=".55"/><image href="/jade/bowl.webp?v=3864884f" x="279" y="82" width="64" height="53"/>
        <circle cx="311" cy={90 - fire * .4} r={34 + 30 * l} fill={`url(#${id}f)`} opacity={.55 + .45 * l}/>
      </svg>
      <i className={`lkj-fire${still ? ' still' : ''}`} aria-hidden="true" style={{ left: `${(311 - fire / 3) / 3.43}%`, top: `${(94 - fire) / 1.38}%`, width: `${(fire / 1.5) / 3.43}%`, height: `${fire / 1.38}%` }}/>
    </div>
  );
}

export function JadeStrike({ frac, label }) {
  const id = useId().replace(/:/g, ''), f = Math.max(0, Math.min(1, frac)), k = 118 / 408, gap = 9 + 14 * (1 - f), R = 74, C = 2 * Math.PI * R, slide = { transition: 'transform 1.8s cubic-bezier(.2,.8,.2,1)' };
  return (
    <svg viewBox="0 0 160 160" width="158" height="158" style={{ display: 'block' }} role="img" aria-label={label}>
      <defs><radialGradient id={`${id}l`}><stop offset="0" stopColor="#c9ffe2" stopOpacity=".95"/><stop offset=".3" stopColor="#54e8a2" stopOpacity=".55"/><stop offset="1" stopColor="#2fc47e" stopOpacity="0"/></radialGradient><radialGradient id={`${id}b`}><stop offset=".5" stopColor="#0a1c14"/><stop offset="1" stopColor="#040907"/></radialGradient></defs>
      <circle cx="80" cy="81.5" r="78.6" fill="#000" opacity=".5"/><circle cx="80" cy="80" r={R} fill={`url(#${id}b)`} stroke="#5a5040" strokeWidth="9"/><circle cx="80" cy="80" r={R} fill="none" stroke="#07110c" strokeWidth="6"/>
      <circle cx="80" cy="80" r={R} fill="none" stroke="#6ff0b2" strokeWidth="4.6" strokeDasharray={`${C * Math.max(.012, f)} ${C}`} transform="rotate(-90 80 80)" style={{ filter: 'drop-shadow(0 0 5px rgba(80,240,170,.85))' }}/>
      <ellipse cx="80" cy="80" rx={26 + 26 * f} ry="66" fill={`url(#${id}l)`} opacity={.55 + .45 * f}/>
      {[-1, 1].map((q) => <g key={q} style={{ ...slide, transform: `translateX(${(q * gap / 2).toFixed(2)}px)` }}><image href={q < 0 ? '/jade/half-left.webp?v=774d519a' : '/jade/half-right.webp?v=4051f503'} x={q < 0 ? 80 - 208 * k + 3.4 : 80 - 3.4} y={80 - 204 * k} width={208 * k} height={408 * k} style={{ filter: 'drop-shadow(0 2px 2px rgba(0,0,0,.7))' }}/></g>)}
    </svg>
  );
}

// words cut into the stone: a dark rim round each letter, and the stone a little in shadow behind them
const CARVED = { stroke: '#04140c', strokeWidth: 3.2, strokeLinejoin: 'round', strokeOpacity: .82, paintOrder: 'stroke' };
const Shade = ({ id, cy, rx, ry, o = .8 }) => <><defs><radialGradient id={id}><stop offset="0" stopColor="#03120b" stopOpacity={o}/><stop offset=".55" stopColor="#03120b" stopOpacity={o * .72}/><stop offset="1" stopColor="#03120b" stopOpacity="0"/></radialGradient></defs><ellipse cx="50" cy={cy} rx={rx} ry={ry} fill={`url(#${id})`}/></>;
export function JadeTile({ b, w, first }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 100 100" width={w} height={w} style={{ display: 'block', overflow: 'visible', filter: first ? 'drop-shadow(0 0 9px rgba(90,245,175,.8))' : 'drop-shadow(0 3px 4px rgba(0,0,0,.6))' }} data-cube={b.height}>
      <image href="/jade/tile.webp?v=23152db0" width="100" height="99.6"/>{first && <rect x="4" y="4" width="92" height="92" fill="#7dffb9" opacity=".12"/>}
      <Shade id={id} cy={52} rx={46} ry={27}/>
      <text x="50" y="52.4" textAnchor="middle" fontFamily="Cinzel" fontWeight="700" fontSize="16.4" fill="#ffe7ad" {...CARVED}>{fmtNum(b.height)}</text>
      <text x="50" y="65" textAnchor="middle" fontFamily="Philosopher" fontWeight="700" fontSize="11.4" fill="#d6f7e3" {...CARVED}>{cut(b.pool, 12)}</text>
    </svg>
  );
}
// what the tiles hang on
export const JadeVine = ({ w, top }) => (
  <svg viewBox="0 0 34 14" aria-hidden="true" style={{ position: 'absolute', left: -w - 5, width: w + 8, top: top - 7, height: 14, overflow: 'visible', zIndex: -1 }} preserveAspectRatio="none">
    <path d="M0 7C7 1 11 13 17 7S27 1 34 7" fill="none" stroke="#1b130a" strokeWidth="4"/><path d="M0 7C7 1 11 13 17 7S27 1 34 7" fill="none" stroke="#c99b4a" strokeWidth="2.2"/><path d="M12 9C10 2 17 0 20 1C20 6 17 9 12 9Z" fill="#3f9a5e" stroke="#123a22" strokeWidth=".8"/>
  </svg>
);
// the next block: still a rough cube
export function JadeNext({ w, label }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 100 100" width={w} height={w} style={{ display: 'block', overflow: 'visible', filter: 'drop-shadow(0 2px 2px rgba(0,0,0,.7))' }}>
      <image href="/jade/rock1.webp?v=735b22a8" width="100" height="100"/><Shade id={id} cy={51} rx={50} ry={26} o={.9}/>
      <text x="50" y="57.6" textAnchor="middle" fontFamily="Philosopher" fontWeight="700" fontSize={Math.min(24, 118 / Math.max(4, [...label].length))} fill="#ffe7ad" {...CARVED} strokeWidth="4.6">{label}</text>
    </svg>
  );
}

// the hourglass runs for the ten minutes a block usually takes: its sand is below when they are over
const UP = 'M133 163C118 195 116 235 128 262C150 310 215 350 244 395L250 415H264L270 395C299 350 365 310 387 262C398 235 396 195 380 163Z', DOWN = 'M250 415C246 440 200 480 165 530C135 575 112 610 122 645C128 670 140 685 150 692H365C375 685 386 670 392 645C400 610 380 575 350 530C315 480 268 440 264 415Z';
export function JadeClock({ f, long }) {
  const id = useId().replace(/:/g, ''), on = f < 1, top = 415 - 205 * Math.cbrt(Math.max(0, 1 - f)), low = 692 - 118 * Math.pow(f, .62), sand = long ? '#e0705c' : '#63d99a', dark = long ? '#8e3428' : '#1f7a4c';
  return (
    <svg viewBox="0 0 513 835" aria-hidden="true" style={{ flex: 'none', height: 'clamp(66px,18cqh,98px)', width: 'auto', aspectRatio: '513 / 835', filter: 'drop-shadow(0 3px 4px rgba(0,0,0,.6))' }}>
      <defs><clipPath id={`${id}u`}><path d={UP}/></clipPath><clipPath id={`${id}d`}><path d={DOWN}/></clipPath><linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={dark}/><stop offset=".45" stopColor={sand}/><stop offset="1" stopColor={dark}/></linearGradient></defs>
      {on && <g clipPath={`url(#${id}u)`}><rect x="110" y={top} width="290" height={420 - top} fill={`url(#${id}s)`}/><ellipse cx="257" cy={top} rx={Math.max(10, 134 * Math.cbrt(Math.max(0, 1 - f)))} ry={14 * Math.cbrt(Math.max(0, 1 - f))} fill={sand} style={{ filter: 'brightness(1.25)' }}/></g>}
      {on && <rect x="254" y="404" width="6" height={low - 404} fill={sand}/>}
      <g clipPath={`url(#${id}d)`}><path d={`M100 700V${low + 46}Q190 ${low + 40} 257 ${low - 8}Q324 ${low + 40} 414 ${low + 46}V700Z`} fill={`url(#${id}s)`}/></g>
      <image href="/jade/glass.webp?v=bfa699b7" width="513" height="835"/>
    </svg>
  );
}
export const JadePrize = () => <img src="/jade/cube.webp?v=806af0e3" alt="" draggable={false} style={{ width: 45, flex: 'none', margin: '-5px 0', filter: 'drop-shadow(0 3px 4px rgba(0,0,0,.6)) drop-shadow(0 0 8px rgba(90,245,175,.35))' }}/>;
