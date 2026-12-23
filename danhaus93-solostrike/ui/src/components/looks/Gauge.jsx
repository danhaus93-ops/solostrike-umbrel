// The gauges of LoneStrike Cash's own two looks (cards/kit.jsx, AnyGauge), with the same scale,
// colors and words as the dial of every other theme. The Vault: black enamel in a stepped rim
// of brass, after Gavin's painted one, a pointer running round it. Greenback: a seal of
// lathe-work with a scale cut into it, its pointer in the second ink.
import React, { useId } from 'react';
import { isNote } from './look.js';

const A0 = 135, SPAN = 270, rad = (v) => (A0 + SPAN * Math.max(0, Math.min(1, v))) * Math.PI / 180, at = (v, r) => [100 + r * Math.cos(rad(v)), 100 + r * Math.sin(rad(v))];
const arc = (a, b, r) => { const [x0, y0] = at(a, r), [x1, y1] = at(b, r); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${(b - a) * SPAN > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
const ticks = (r0, r1, n, every) => { let d = ''; for (let i = 0; i <= n; i++) if (every ? i % every === 0 : true) { const [x0, y0] = at(i / n, r0), [x1, y1] = at(i / n, r1); d += `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`; } return d; };
const FINE = ticks(77, 72.5, 40), LONG = ticks(77, 69, 40, 10);

export default function LookGauge({ v = 0, zero = 0, tone = 'var(--amber)', marks = [], big = '', small = '', label = '', size = 200 }) {
  const id = useId().replace(/:/g, ''), note = isNote(), x = Math.max(0, Math.min(1, v)), lo = Math.min(x, zero), hi = Math.max(x, zero, lo + 0.004), n = [...String(big).replace(/[\u2066\u2069]/g, '')].length, turn = A0 + SPAN * x;
  const text = <>
    {marks.map(([m, t], i) => { const [tx, ty] = at(m, 59); return <text key={i} x={tx} y={ty + 3.6} textAnchor="middle" fontFamily="var(--fd)" fontSize="9.6" fontWeight={note ? 700 : 400} fill="var(--dim)">{t}</text>; })}
    <text x="100" y={small ? 106 : 111} textAnchor="middle" fontFamily={note ? "'Abril Fatface', var(--fd)" : 'var(--fd)'} fontWeight={note ? 400 : 700} fontSize={n > 7 ? 21 : n > 5 ? 26 : 30} fill="var(--text-1)">{big}</text>
    {small && <text x="100" y="123" textAnchor="middle" fontFamily="var(--fd)" fontSize={Math.min(9.6, 150 / Math.max(1, [...String(small)].length)).toFixed(2)} letterSpacing=".3" fill="var(--text-2)">{small}</text>}
  </>;
  const box = { className: 'lc-dial', viewBox: '4 4 192 192', role: 'img', 'aria-label': label || `${big} ${small}`.trim(), style: { width: size, height: size, maxWidth: '100%' }, 'data-look-gauge': note ? 'note' : 'vault' };
  if (note) return (
    <svg {...box}>
      <circle cx="100" cy="100" r="94" fill="#e9f0de"/><image href="/note/seal.svg?v=fbd64878" x="4.4" y="4.4" width="191.2" height="191.2"/>
      <circle cx="100" cy="100" r="80" fill="#edf3e4" stroke="#123a2b" strokeWidth="1.4"/><circle cx="100" cy="100" r="77.6" fill="none" stroke="#123a2b" strokeWidth=".6"/>
      <path d={FINE} stroke="#123a2b" strokeWidth=".8"/><path d={LONG} stroke="#123a2b" strokeWidth="1.8"/>
      <path d={arc(0, 1, 72)} fill="none" stroke="rgba(18,58,43,.20)" strokeWidth="5.5"/><path d={arc(lo, hi, 72)} fill="none" stroke={tone} strokeWidth="5.5"/>
      {text}
      <g style={{ transform: `rotate(${turn}deg)`, transformOrigin: '100px 100px', transition: 'transform .9s cubic-bezier(.3,1.2,.5,1)' }}><path d="M166 100L186 93.4V106.6Z" fill="#a5341f" stroke="#edf3e4" strokeWidth="1.6" strokeLinejoin="round" paintOrder="stroke"/></g>
    </svg>
  );
  return (
    <svg {...box}>
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fbe6ae"/><stop offset=".3" stopColor="#c79a4b"/><stop offset=".5" stopColor="#f0d08a"/><stop offset=".72" stopColor="#8a6326"/><stop offset="1" stopColor="#5b3d10"/></linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6d4a18"/><stop offset=".45" stopColor="#c79a4b"/><stop offset="1" stopColor="#fbe6ae"/></linearGradient>
        <radialGradient id={`${id}f`} cx=".42" cy=".34" r=".8"><stop offset="0" stopColor="#24332c"/><stop offset=".55" stopColor="#0d1512"/><stop offset="1" stopColor="#030605"/></radialGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop offset=".08" stopColor="#fff" stopOpacity=".17"/><stop offset=".36" stopColor="#fff" stopOpacity=".03"/><stop offset=".38" stopColor="#fff" stopOpacity="0"/></linearGradient>
      </defs>
      <circle cx="101" cy="102.4" r="93.4" fill="#000" opacity=".55"/>
      <circle cx="100" cy="100" r="93" fill={`url(#${id}a)`} stroke="#1c1204" strokeWidth="1"/><circle cx="100" cy="100" r="88.4" fill={`url(#${id}b)`} stroke="#3b2609" strokeWidth=".8"/><circle cx="100" cy="100" r="85" fill={`url(#${id}a)`} stroke="#3b2609" strokeWidth=".8"/><circle cx="100" cy="100" r="81" fill={`url(#${id}b)`} stroke="#1c1204" strokeWidth=".8"/>
      <circle cx="100" cy="100" r="78.4" fill={`url(#${id}f)`} stroke="#0a0602" strokeWidth="1.2"/>
      <path d={FINE} stroke="rgba(243,214,144,.5)" strokeWidth=".9"/><path d={LONG} stroke="#f3d690" strokeWidth="1.8"/>
      <path d={arc(0, 1, 70.5)} fill="none" stroke="rgba(120,240,180,.14)" strokeWidth="5"/><path d={arc(lo, hi, 70.5)} fill="none" stroke={tone} strokeWidth="5" style={{ filter: `drop-shadow(0 0 4px ${tone})` }}/>
      {text}
      <circle cx="100" cy="100" r="78" fill={`url(#${id}g)`}/>
      <g style={{ transform: `rotate(${turn}deg)`, transformOrigin: '100px 100px', transition: 'transform .9s cubic-bezier(.3,1.2,.5,1)' }}><path d="M163 100L184 93V107Z" fill={`url(#${id}a)`} stroke="#1c1204" strokeWidth="1.2" strokeLinejoin="round"/></g>
    </svg>
  );
}
