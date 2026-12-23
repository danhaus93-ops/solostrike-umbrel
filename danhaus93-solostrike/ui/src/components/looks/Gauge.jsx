// The gauges of LoneStrike Cash's own looks (cards/kit.jsx, AnyGauge), with the same scale,
// colors and words as the dial of every other theme. The Vault: black enamel in a stepped rim
// of brass, after Gavin's painted one, a pointer running round it. Greenback: a seal of
// lathe-work with a scale cut into it, its pointer in the second ink. High Roller: a poker
// chip, a roulette ball on its rim. Jade Temple: a carved ring, a light running round it.
import React, { useId } from 'react';
import { look } from './look.js';

const A0 = 135, SPAN = 270, rad = (v) => (A0 + SPAN * Math.max(0, Math.min(1, v))) * Math.PI / 180, at = (v, r) => [100 + r * Math.cos(rad(v)), 100 + r * Math.sin(rad(v))];
const arc = (a, b, r) => { const [x0, y0] = at(a, r), [x1, y1] = at(b, r); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${(b - a) * SPAN > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
const ticks = (r0, r1, n, every) => { let d = ''; for (let i = 0; i <= n; i++) if (every ? i % every === 0 : true) { const [x0, y0] = at(i / n, r0), [x1, y1] = at(i / n, r1); d += `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`; } return d; };
const FINE = ticks(77, 72.5, 40), LONG = ticks(77, 69, 40, 10), FINE2 = ticks(74.4, 71, 40), LONG2 = ticks(74.4, 68, 40, 10);

// rim: what lies under it all; ink: the scale, fine and long; arc: its radius, what is still
// dark of it, whether it shines; over: glass; pointer: on the right, it is turned to its place
const SKIN = {
  note: {
    rim: () => <><circle cx="100" cy="100" r="94" fill="#e9f0de"/><image href="/note/seal.svg?v=fbd64878" x="4.4" y="4.4" width="191.2" height="191.2"/>
      <circle cx="100" cy="100" r="80" fill="#edf3e4" stroke="#123a2b" strokeWidth="1.4"/><circle cx="100" cy="100" r="77.6" fill="none" stroke="#123a2b" strokeWidth=".6"/></>,
    ink: ['#123a2b', .8, '#123a2b', 1.8], arc: [72, 5.5, 'rgba(18,58,43,.20)', false], figure: ["'Abril Fatface', var(--fd)", 400], marks: 700,
    pointer: () => <path d="M166 100L186 93.4V106.6Z" fill="#a5341f" stroke="#edf3e4" strokeWidth="1.6" strokeLinejoin="round" paintOrder="stroke"/>,
  },
  vault: {
    rim: (id) => <>
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fbe6ae"/><stop offset=".3" stopColor="#c79a4b"/><stop offset=".5" stopColor="#f0d08a"/><stop offset=".72" stopColor="#8a6326"/><stop offset="1" stopColor="#5b3d10"/></linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6d4a18"/><stop offset=".45" stopColor="#c79a4b"/><stop offset="1" stopColor="#fbe6ae"/></linearGradient>
        <radialGradient id={`${id}f`} cx=".42" cy=".34" r=".8"><stop offset="0" stopColor="#24332c"/><stop offset=".55" stopColor="#0d1512"/><stop offset="1" stopColor="#030605"/></radialGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop offset=".08" stopColor="#fff" stopOpacity=".17"/><stop offset=".36" stopColor="#fff" stopOpacity=".03"/><stop offset=".38" stopColor="#fff" stopOpacity="0"/></linearGradient>
      </defs>
      <circle cx="101" cy="102.4" r="93.4" fill="#000" opacity=".55"/>
      <circle cx="100" cy="100" r="93" fill={`url(#${id}a)`} stroke="#1c1204" strokeWidth="1"/><circle cx="100" cy="100" r="88.4" fill={`url(#${id}b)`} stroke="#3b2609" strokeWidth=".8"/><circle cx="100" cy="100" r="85" fill={`url(#${id}a)`} stroke="#3b2609" strokeWidth=".8"/><circle cx="100" cy="100" r="81" fill={`url(#${id}b)`} stroke="#1c1204" strokeWidth=".8"/>
      <circle cx="100" cy="100" r="78.4" fill={`url(#${id}f)`} stroke="#0a0602" strokeWidth="1.2"/></>,
    ink: ['rgba(243,214,144,.5)', .9, '#f3d690', 1.8], arc: [70.5, 5, 'rgba(120,240,180,.14)', true], figure: ['var(--fd)', 700], marks: 400,
    over: (id) => <circle cx="100" cy="100" r="78" fill={`url(#${id}g)`}/>,
    pointer: (id) => <path d="M163 100L184 93V107Z" fill={`url(#${id}a)`} stroke="#1c1204" strokeWidth="1.2" strokeLinejoin="round"/>,
  },
  roll: {
    rim: (id) => <>
      <defs><radialGradient id={`${id}f`} cx=".44" cy=".38" r=".66"><stop offset="0" stopColor="#fffaec"/><stop offset=".72" stopColor="#f3e9cf"/><stop offset="1" stopColor="#d9caa4"/></radialGradient><radialGradient id={`${id}i`}><stop offset=".9" stopColor="#2a1c08" stopOpacity="0"/><stop offset="1" stopColor="#2a1c08" stopOpacity=".55"/></radialGradient></defs>
      <circle cx="101" cy="102.6" r="93.6" fill="#000" opacity=".5"/><circle cx="100" cy="100" r="78" fill={`url(#${id}f)`}/><circle cx="100" cy="100" r="77" fill={`url(#${id}i)`}/>
      <image href="/roll/gauge.webp?v=f6b41949" x="4.6" y="4.6" width="190.8" height="190.8"/></>,
    ink: ['rgba(60,44,18,.6)', .8, '#3b2a10', 1.7], arc: [69.4, 5.2, 'rgba(60,44,18,.16)', false], figure: ['Limelight, var(--fd)', 400], marks: 600, cls: 'lk-cream',
    pointer: () => <><ellipse cx="187.4" cy="101.6" rx="6" ry="5.6" fill="#000" opacity=".5"/><circle cx="186" cy="100" r="5.7" fill="#eef0ea" stroke="#50544e" strokeWidth=".9"/><circle cx="184.4" cy="98.2" r="2" fill="#fff"/></>,
  },
  jade: {
    rim: (id) => <>
      <defs><radialGradient id={`${id}f`} cx=".46" cy=".4" r=".7"><stop offset="0" stopColor="#1c4a35"/><stop offset=".6" stopColor="#0e2a1e"/><stop offset="1" stopColor="#050f0a"/></radialGradient><radialGradient id={`${id}l`}><stop offset="0" stopColor="#fbfff4"/><stop offset=".22" stopColor="#c9ffe2"/><stop offset=".5" stopColor="#5cf0ab" stopOpacity=".55"/><stop offset="1" stopColor="#3dd98a" stopOpacity="0"/></radialGradient></defs>
      <circle cx="101" cy="102.6" r="93.6" fill="#000" opacity=".55"/><circle cx="100" cy="100" r="78" fill={`url(#${id}f)`}/><image href="/jade/plaque.webp?v=6ee14640" x="22" y="22" width="156" height="156" opacity=".16" clipPath="circle(76px at 78px 78px)"/>
      <image href="/jade/gauge.webp?v=02ffca62" x="4.6" y="4.6" width="190.8" height="190.8"/></>,
    ink: ['rgba(243,214,144,.45)', .8, '#e6c37c', 1.7], arc: [69.4, 5, 'rgba(120,240,180,.13)', true], figure: ['Cinzel, var(--fd)', 700], marks: 400,
    pointer: (id) => <circle cx="186" cy="100" r="15" fill={`url(#${id}l)`}/>,
  },
};

export default function LookGauge({ v = 0, zero = 0, tone = 'var(--amber)', marks = [], big = '', small = '', label = '', size = 200 }) {
  const id = useId().replace(/:/g, ''), kind = look(), S = SKIN[kind] || SKIN.vault, x = Math.max(0, Math.min(1, v)), lo = Math.min(x, zero), hi = Math.max(x, zero, lo + 0.004), n = [...String(big).replace(/[\u2066\u2069]/g, '')].length, turn = A0 + SPAN * x;
  const [r, w, dark, shines] = S.arc, inner = r < 70, [f, fw, l, lw] = S.ink;
  return (
    <svg className={`lc-dial${S.cls ? ` ${S.cls}` : ''}`} viewBox="4 4 192 192" role="img" aria-label={label || `${big} ${small}`.trim()} style={{ width: size, height: size, maxWidth: '100%' }} data-look-gauge={kind}>
      {S.rim(id)}
      <path d={inner ? FINE2 : FINE} stroke={f} strokeWidth={fw}/><path d={inner ? LONG2 : LONG} stroke={l} strokeWidth={lw}/>
      <path d={arc(0, 1, r)} fill="none" stroke={dark} strokeWidth={w}/><path d={arc(lo, hi, r)} fill="none" stroke={tone} strokeWidth={w} style={shines ? { filter: `drop-shadow(0 0 4px ${tone})` } : undefined}/>
      {marks.map(([m, t], i) => { const [tx, ty] = at(m, 58); return <text key={i} x={tx} y={ty + 3.6} textAnchor="middle" fontFamily="var(--fd)" fontSize="9.6" fontWeight={S.marks} fill="var(--dim)">{t}</text>; })}
      <text x="100" y={small ? 106 : 111} textAnchor="middle" fontFamily={S.figure[0]} fontWeight={S.figure[1]} fontSize={n > 7 ? 21 : n > 5 ? 26 : 30} fill="var(--text-1)">{big}</text>
      {small && <text x="100" y="123" textAnchor="middle" fontFamily="var(--fd)" fontSize={Math.min(9.6, 150 / Math.max(1, [...String(small)].length)).toFixed(2)} letterSpacing=".3" fill="var(--text-2)">{small}</text>}
      {S.over && S.over(id)}
      <g style={{ transform: `rotate(${turn}deg)`, transformOrigin: '100px 100px', transition: 'transform .9s cubic-bezier(.3,1.2,.5,1)' }}>{S.pointer(id)}</g>
    </svg>
  );
}
