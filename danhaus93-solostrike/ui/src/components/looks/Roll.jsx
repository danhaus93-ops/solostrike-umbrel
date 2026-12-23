// High Roller: the hashrate on the reels of a slot machine, whose lever goes down when it
// changes; Closest Strike on a roulette wheel, whose green pocket comes round to the ball as
// the best share nears a block; the blocks as playing cards. Painted by Gemini for Gavin.
import React, { useEffect, useId, useRef, useState } from 'react';
import { fmtNum } from '../cards/num.js';
import { calm } from '../steam/calm.js';
import { Wheel } from './Vault.jsx';
export const cut = (s, n) => { const t = [...String(s || '')]; return t.length > n ? `${t.slice(0, n - 1).join('')}…` : t.join(''); };

// how wide a reel and the point's strip are, and how large their figures, for so many reels
const REEL = { 3: [62, 21, 60], 4: [46, 18, 52], 5: [37, 16, 43.5] }, BULBS = [39.9, 64.1, 87.9, 112.2, 136, 160, 184.3, 208.5, 232.6];

export function RollHero({ text, unit, level = 1, note = '', up = true }) {
  const id = useId().replace(/:/g, ''), chars = text.split(''), n = chars.filter((c) => c !== '.').length, [DW, PW, size] = REEL[Math.max(3, Math.min(5, n))], cells = [...Array(Math.max(0, 3 - n)).fill(''), ...chars];
  const wide = cells.reduce((w, c) => w + (c === '.' ? PW : DW), 0), k = 210 / wide; let x = 0, place = cells.filter((c) => c !== '.').length;
  // the lever: down when the figure changes, but not all the time
  const [pull, setPull] = useState(0), was = useRef(text), at = useRef(0);
  useEffect(() => { if (was.current === text) return; was.current = text; const t = Date.now(); if (calm() || t - at.current < 12e3) return; at.current = t; setPull((p) => p + 1); }, [text]);
  const lit = 9 * Math.max(0, Math.min(1, level));
  return (
    <svg viewBox="0 0 343 138" width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label={`${text} ${unit}${note ? `, ${note}` : ''}`}>
      <defs>
        <linearGradient id={`${id}d`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8d7f63"/><stop offset=".16" stopColor="#d9ccac"/><stop offset=".42" stopColor="#fbf4e0"/><stop offset=".58" stopColor="#f8f0da"/><stop offset=".86" stopColor="#cfc09c"/><stop offset="1" stopColor="#7d7055"/></linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#120b03" stopOpacity=".92"/><stop offset=".13" stopColor="#1c1206" stopOpacity=".46"/><stop offset=".3" stopColor="#1c1206" stopOpacity=".08"/><stop offset=".5" stopColor="#1c1206" stopOpacity="0"/><stop offset=".72" stopColor="#1c1206" stopOpacity=".08"/><stop offset=".88" stopColor="#1c1206" stopOpacity=".42"/><stop offset="1" stopColor="#120b03" stopOpacity=".9"/></linearGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".20"/><stop offset=".30" stopColor="#fff" stopOpacity=".05"/><stop offset=".32" stopColor="#fff" stopOpacity="0"/></linearGradient>
        <radialGradient id={`${id}b`} cx=".42" cy=".36"><stop offset="0" stopColor="#fffdf0"/><stop offset=".45" stopColor="#ffe09a"/><stop offset="1" stopColor="#c07f1e"/></radialGradient>
        <radialGradient id={`${id}h`}><stop offset="0" stopColor="#ffdf95" stopOpacity=".85"/><stop offset=".35" stopColor="#ffc766" stopOpacity=".32"/><stop offset="1" stopColor="#ffb84a" stopOpacity="0"/></radialGradient>
        <radialGradient id={`${id}p`} cx=".38" cy=".32"><stop offset="0" stopColor="#5fe3a0"/><stop offset=".55" stopColor="#0f8a52"/><stop offset="1" stopColor="#064a2b"/></radialGradient>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7a5520"/><stop offset=".3" stopColor="#f3d690"/><stop offset=".6" stopColor="#b98a3c"/><stop offset="1" stopColor="#4a3110"/></linearGradient>
        <clipPath id={`${id}w`}><rect x="28.6" y="31.2" width="214.2" height="69.6"/></clipPath>
      </defs>
      <ellipse cx="136" cy="135" rx="134" ry="4" fill="#000" opacity=".45"/>
      <rect x="28" y="30" width="216" height="72" fill="#0a0704"/>
      <g clipPath={`url(#${id}w)`}>
        <g transform={`translate(30.8 31) scale(${k} 1)`}>
          {cells.map((c, i) => {
            const at0 = x, w = c === '.' ? PW : DW; x += w; if (c === '.') return <g key="point"><rect x={at0 + .4} width={w - .8} height="70" fill={`url(#${id}d)`}/><rect x={at0 + .4} width={w - .8} height="70" fill={`url(#${id}s)`}/><circle cx={at0 + w / 2} cy="51.4" r={6.6 / Math.max(1, k)} fill={`url(#${id}p)`} stroke="#0a0704" strokeWidth="1.3"/></g>;
            place -= 1; const v = c === '' ? -1 : Number(c);
            return <g key={`w${place}`}><rect x={at0 + .9} width={w - 1.8} height="70" fill={`url(#${id}d)`}/>
              {v >= 0 && <g transform="translate(0 2)"><Wheel v={v} x={at0} w={w} size={size} ink="#17100a" face="Limelight" weight="400" low={.352}/></g>}
              <rect x={at0 + .9} width={w - 1.8} height="70" fill={`url(#${id}s)`}/></g>;
          })}
        </g>
        <rect x="28" y="31" width="216" height="70" fill={`url(#${id}g)`}/>
      </g>
      <image href="/roll/window.webp?v=6f10aec4" x="0" y="0" width="272" height="134"/>
      {BULBS.map((bx, i) => { const on = Math.max(0, Math.min(1, lit - i)); return on > 0 && <g key={i} opacity={.35 + .65 * on}><circle cx={bx} cy="18.4" r="13" fill={`url(#${id}h)`}/><circle cx={bx} cy="18.4" r="4.5" fill={`url(#${id}b)`}/></g>; })}
      {[0, 1, 7, 8].map((i) => <g key={i}><circle cx={BULBS[i]} cy="114.8" r="11" fill={`url(#${id}h)`} opacity=".7"/><circle cx={BULBS[i]} cy="114.8" r="4.3" fill={`url(#${id}b)`}/></g>)}
      <rect x="76" y="105.6" width="120" height="18.4" rx="2" fill={`url(#${id}m)`} stroke="#2a1c08" strokeWidth=".8"/><rect x="77.8" y="107.4" width="116.4" height="14.8" rx="1.2" fill="#0a100c"/>
      <text x={note ? 107 : 136} y="119.2" textAnchor="middle" fontFamily="Limelight" fontSize="13" letterSpacing=".6" fill="#f3d690">{unit}</text>
      {note && <text x="165" y="118.6" textAnchor="middle" fontFamily="JetBrains Mono" fontWeight="700" fontSize="10.4" fill={up ? '#6ff0b2' : '#ff8d86'}>{note}</text>}
      {/* the lever: its rod goes down toward you, the ball with it */}
      <path d="M264 109H300V119H264Z" fill={`url(#${id}m)`} stroke="#2a1c08" strokeWidth=".8"/><ellipse cx="308" cy="132.5" rx="25" ry="4" fill="#000" opacity=".5"/>
      <g key={pull} className={pull ? 'lkr-pull' : undefined}>
        <g className="rod"><svg x="290" y="34" width="36" height="86" viewBox="0 236 289 724" preserveAspectRatio="none"><image href="/roll/lever.webp?v=6c83693a" width="289" height="1167"/></svg></g>
        <g className="ball"><svg x="290" y="4" width="36" height="31" viewBox="0 0 289 250"><image href="/roll/lever.webp?v=6c83693a" width="289" height="1167"/></svg></g>
      </g>
      <svg x="290" y="118" width="36" height="16" viewBox="0 1030 289 130" preserveAspectRatio="none"><image href="/roll/lever.webp?v=6c83693a" width="289" height="1167"/></svg>
    </svg>
  );
}

const Ball = ({ x, y, r }) => <g><ellipse cx={x + r * .5} cy={y + r * .7} rx={r * 1.05} ry={r * .9} fill="#000" opacity=".5"/><circle cx={x} cy={y} r={r} fill="#eef0ea"/><circle cx={x} cy={y} r={r} fill="none" stroke="#5e625c" strokeWidth={r * .16}/><circle cx={x - r * .32} cy={y - r * .36} r={r * .36} fill="#fff"/></g>;
// the wheel: its wooden bowl stands still, what is in it turns
export function Roulette({ id, x = 0, y = 0, size, turn = 0, className, ball = true }) {
  const c = size / 2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <clipPath id={`${id}r`}><circle cx={c * .998} cy={c * .996} r={c * .672}/></clipPath>
      <image href="/roll/wheel.webp?v=27709eb7" width={size} height={size}/>
      <g className={className} style={{ transform: `rotate(${turn.toFixed(2)}deg)`, transformOrigin: `${c * .998}px ${c * .996}px`, transition: 'transform 1.8s cubic-bezier(.2,.8,.2,1)' }}><image href="/roll/wheel.webp?v=27709eb7" width={size} height={size} clipPath={`url(#${id}r)`}/></g>
      {ball && <Ball x={c * .998} y={c * .455} r={size * .034}/>}
    </g>
  );
}
export function RollStrike({ value, frac, label }) {
  const id = useId().replace(/:/g, ''), R = 74, C = 2 * Math.PI * R; void value;
  return (
    <svg viewBox="0 0 160 160" width="158" height="158" style={{ display: 'block' }} role="img" aria-label={label}>
      <circle cx="80" cy="81.5" r="78.6" fill="#000" opacity=".5"/><circle cx="80" cy="80" r={R} fill="none" stroke="#1a1207" strokeWidth="9"/><circle cx="80" cy="80" r={R} fill="none" stroke="#060a07" strokeWidth="6.4"/>
      <circle cx="80" cy="80" r={R} fill="none" stroke="#f3d690" strokeWidth="5" strokeDasharray={`${C * Math.max(.012, frac)} ${C}`} transform="rotate(-90 80 80)" style={{ filter: 'drop-shadow(0 0 4px rgba(255,214,130,.8))' }}/>
      <Roulette id={id} x={11.5} y={11.5} size={137} turn={180 * (1 - Math.max(0, Math.min(1, frac)))}/>
      <path d="M73.4 1.4H86.6L80 12.6Z" fill="#e3b75f" stroke="#2a1c08" strokeWidth=".9" strokeLinejoin="round"/>
    </svg>
  );
}

// the four suits, drawn: as letters a phone would make pictures of them
export const SUIT = ['M50 88C46 74 38 70 24 70C12 70 4 60 4 49C4 38 13 30 24 31C28 31 31 32 33 34C28 28 27 22 28 16C31 5 41 0 50 0C59 0 69 5 72 16C73 22 72 28 67 34C69 32 72 31 76 31C87 30 96 38 96 49C96 60 88 70 76 70C62 70 54 74 50 88Z M50 60C51 82 56 94 66 100H34C44 94 49 82 50 60Z', 'M50 0C60 20 74 36 90 50C74 64 60 80 50 100C40 80 26 64 10 50C26 36 40 20 50 0Z', 'M50 0C60 22 96 36 96 62C96 76 85 84 74 82C64 81 58 76 55 70C56 84 60 94 68 100H32C40 94 44 84 45 70C42 76 36 81 26 82C15 84 4 76 4 62C4 36 40 22 50 0Z', 'M50 98C40 78 4 62 4 32C4 14 16 4 29 4C39 4 47 10 50 20C53 10 61 4 71 4C84 4 96 14 96 32C96 62 60 78 50 98Z'];
export function RollCard({ b, w, first }) {
  const s = SUIT[b.height % 4], ink = b.height % 2 ? '#a81f2b' : '#0c5a3a';
  const Corner = ({ t }) => <g transform={t}><path d={s} transform="translate(8 9) scale(.13)" fill={ink}/></g>;
  return (
    <svg viewBox="0 0 100 124" width={w} height={w * 1.24} style={{ display: 'block', overflow: 'visible', filter: first ? 'drop-shadow(0 0 8px rgba(255,214,130,.75))' : 'drop-shadow(0 3px 4px rgba(0,0,0,.55))' }} data-cube={b.height}>
      <rect x=".8" y=".8" width="98.4" height="122.4" rx="7" fill="#faf5e6" stroke={first ? '#e3b75f' : '#8f8468'} strokeWidth={first ? 2.4 : 1}/><rect x="4.6" y="4.6" width="90.8" height="114.8" rx="4.4" fill="none" stroke="#0c5a3a" strokeWidth=".7" opacity=".55"/>
      <Corner t=""/><Corner t="rotate(180 50 62)"/>
      <path d={s} transform="translate(37 20) scale(.26)" fill={ink}/>
      <text x="50" y="72.4" textAnchor="middle" fontFamily="Limelight" fontSize="18" fill="#17100a">{fmtNum(b.height)}</text>
      <path d="M22 81H78" stroke="#b98a3c" strokeWidth=".9"/>
      <text x="50" y="95" textAnchor="middle" fontFamily="Josefin Sans" fontWeight="700" fontSize="12.4" fill="#4b4231">{cut(b.pool, 12)}</text>
    </svg>
  );
}
// the next block, a chip that rolls along; x: how far it has come
export const RollNext = ({ w, label, x = 0 }) => (
  <div style={{ position: 'relative', width: w, height: w }}>
    <img src="/roll/chip.webp?v=99f2199b" alt="" draggable={false} style={{ width: w, height: w, display: 'block', transform: `rotate(${(x / (w / 2) * 57.3).toFixed(1)}deg)`, transition: 'inherit', filter: 'drop-shadow(0 2px 2px rgba(0,0,0,.6))' }}/>
    <svg viewBox="0 0 48 48" width={w} height={w} style={{ position: 'absolute', inset: 0 }}><text x="24" y="27.4" textAnchor="middle" fontFamily="Josefin Sans" fontWeight="700" fontSize={Math.min(10, 52 / Math.max(4, [...label].length))} fill="#17100a">{label}</text></svg>
  </div>
);
export function RollClock({ f, long }) {
  const R = 25.6, C = 2 * Math.PI * R;
  return (
    <svg viewBox="0 0 76 76" aria-hidden="true" style={{ flex: 'none', width: 'clamp(60px,17.4cqh,94px)', height: 'clamp(60px,17.4cqh,94px)', filter: 'drop-shadow(0 3px 4px rgba(0,0,0,.6))' }}>
      <image href="/roll/clock.webp?v=947262c6" width="76" height="76"/>
      <circle cx="38.2" cy="38" r={R} fill="none" stroke={long ? '#c8313a' : '#128a55'} strokeWidth="2.8" strokeDasharray={`${C * f} ${C}`} transform="rotate(-90 38.2 38)"/>
      <g transform={`rotate(${f * 360} 38.2 38)`}><image href="/roll/hand.webp?v=8fe23136" x="34.4" y="13.6" width="7.6" height="31.8" preserveAspectRatio="none"/></g>
    </svg>
  );
}
export const RollPrize = () => <img src="/roll/chips.webp?v=3f193fea" alt="" draggable={false} style={{ height: 46, flex: 'none', margin: '-6px 0', filter: 'drop-shadow(0 3px 4px rgba(0,0,0,.6))' }}/>;

// the jackpot machine: three signs on its reels, its bulbs alight; blank: still waiting
// where its reels, its bulbs and its tray are in the painting (873 x 1328)
export const JACKPOT = { w: 873, h: 1328, reels: [[226, 541, 118, 206], [377, 541, 118, 206], [527, 541, 118, 206]], tray: [437, 1160] };
export function Jackpot({ blank = false, lit = true, className, style, spin = null }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox={`0 0 ${JACKPOT.w} ${JACKPOT.h}`} className={className} style={{ display: 'block', overflow: 'visible', ...style }}>
      <defs><radialGradient id={`${id}h`}><stop offset="0" stopColor="#ffe3a0" stopOpacity=".75"/><stop offset="1" stopColor="#ffc35a" stopOpacity="0"/></radialGradient><linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#120b03" stopOpacity=".7"/><stop offset=".25" stopColor="#120b03" stopOpacity="0"/><stop offset=".78" stopColor="#120b03" stopOpacity="0"/><stop offset="1" stopColor="#120b03" stopOpacity=".7"/></linearGradient></defs>
      {lit && <ellipse cx="437" cy="250" rx="520" ry="400" fill={`url(#${id}h)`}/>}
      <image href="/roll/jackpot.webp?v=06e2aaf1" width={JACKPOT.w} height={JACKPOT.h} style={lit ? undefined : { filter: 'brightness(.62) saturate(.8)' }}/>
      {JACKPOT.reels.map(([x, y, w, h], i) => <svg key={i} x={x} y={y} width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        {spin ? spin(i, w, h) : !blank && <image href="/cash-glyph.png" x={w * .06} y={h / 2 - w * .44} width={w * .88} height={w * .88}/>}
        <rect width={w} height={h} fill={`url(#${id}s)`}/></svg>)}
    </svg>
  );
}
