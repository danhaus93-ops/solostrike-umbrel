// The network's blocks in the two looks: deposit boxes and an armored truck in The Vault,
// engraved cubes on a chain in Greenback
import React, { useId } from 'react';
import { fmtNum } from '../cards/num.js';
const INK = '#123a2b';
const cut = (s, n) => { const t = String(s || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

export const VaultBox = ({ b, w, first }) => (
  <svg viewBox="0 0 423 409" width={w} height={w * 0.967} style={{ display: 'block', overflow: 'visible', filter: first ? 'drop-shadow(0 0 9px rgba(80,240,170,.75))' : 'drop-shadow(0 4px 5px rgba(0,0,0,.6))' }} data-cube={b.height}>
    <image href="/vault/box.webp?v=023ace66" width="423" height="409"/>
    <image href="/vault/brass.webp?v=e5e64337" x="66" y="78" width="282" height="88" preserveAspectRatio="none"/><rect x="66" y="78" width="282" height="88" rx="5" fill="none" stroke="#2a1c08" strokeWidth="5"/>
    <text x="207" y="143" textAnchor="middle" fontFamily="Josefin Sans" fontWeight="700" fontSize="66" fill="#241703">{fmtNum(b.height)}</text>
    <text x="207" y="322" textAnchor="middle" fontFamily="Josefin Sans" fontWeight="700" fontSize="47" fill="#0b1310" stroke="#eef6f1" strokeOpacity=".45" strokeWidth="2.4" paintOrder="stroke">{cut(b.pool, 12)}</text>
  </svg>
);
export const VaultTruck = ({ w, label }) => (
  <svg viewBox="0 0 496 258" width={w} height={w * 0.52} style={{ display: 'block', overflow: 'visible', filter: 'drop-shadow(0 3px 3px rgba(0,0,0,.7))' }}>
    <image href="/vault/truck.webp?v=da6ca127" width="496" height="258"/>
    <text x="118" y="112" textAnchor="middle" fontFamily="Josefin Sans" fontWeight="700" fontSize="54" letterSpacing="3" fill="#eafff4">{label}</text>
    <circle cx="467" cy="142" r="30" fill="#ffeeb0" opacity=".35"/><circle cx="467" cy="142" r="11" fill="#fff6d2"/>
  </svg>
);
export function VaultClock({ f, text, unit, long }) {
  const id = useId().replace(/:/g, ''), R = 29.2, C = 2 * Math.PI * R;
  return (
    <svg viewBox="0 0 76 76" aria-hidden="true" style={{ flex: 'none', width: 'clamp(58px,17cqh,92px)', height: 'clamp(58px,17cqh,92px)' }}>
      <defs><linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f9e3a8"/><stop offset=".45" stopColor="#bd8f42"/><stop offset="1" stopColor="#5f4014"/></linearGradient><radialGradient id={`${id}f`} cx=".42" cy=".36"><stop offset="0" stopColor="#fffef8"/><stop offset="1" stopColor="#d8d9cc"/></radialGradient></defs>
      <circle cx="38" cy="38" r="37" fill={`url(#${id}b)`}/><circle cx="38" cy="38" r="33" fill="#22180a"/><circle cx="38" cy="38" r="32" fill={`url(#${id}f)`}/>
      <circle cx="38" cy="38" r={R} fill="none" stroke={long ? '#d2453d' : '#1c9a63'} strokeWidth="3.4" strokeDasharray={`${C * f} ${C}`} transform="rotate(-90 38 38)"/>
      {Array.from({ length: 10 }, (_, i) => <path key={i} d="M38 12.4V16" stroke="#2a2a22" strokeWidth={i % 5 ? 1 : 2} transform={`rotate(${i * 36} 38 38)`}/>)}
      <g transform={`rotate(${f * 360} 38 38)`}><image href="/vault/hand.webp?v=5def6d4f" x="32.4" y="11" width="11.2" height="31.4" preserveAspectRatio="none"/></g>
    </svg>
  );
}
export const VaultPrize = () => <img src="/vault/drawer.webp?v=c856bc05" alt="" draggable={false} style={{ width: 48, height: 45, flex: 'none', margin: '-6px 0', filter: 'drop-shadow(0 3px 4px rgba(0,0,0,.7))' }}/>;

export function NoteCube({ b, w, first }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 100 90" width={w} height={w * 0.9} style={{ display: 'block', overflow: 'visible' }} data-cube={b.height}>
      <defs>
        <pattern id={`${id}r`} width="1.9" height="4" patternUnits="userSpaceOnUse"><rect width="1.05" height="4" fill={INK}/></pattern>
        <pattern id={`${id}t`} width="4" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-46)"><rect width="4" height=".55" fill={INK}/></pattern>
        <pattern id={`${id}f`} width="4" height="2.2" patternUnits="userSpaceOnUse"><rect width="4" height=".5" fill={first ? '#dfe8d4' : INK} opacity=".42"/></pattern>
      </defs>
      <path d="M1.5 19L18 2H98.5L82 19Z" fill="#f3f8ec"/><path d="M1.5 19L18 2H98.5L82 19Z" fill={`url(#${id}t)`} stroke={INK} strokeWidth="1.3" strokeLinejoin="round"/>
      <path d="M82 19L98.5 2V71L82 88.5Z" fill="#dbe6d1"/><path d="M82 19L98.5 2V71L82 88.5Z" fill={`url(#${id}r)`} stroke={INK} strokeWidth="1.3" strokeLinejoin="round"/>
      <rect x="1.5" y="19" width="80.5" height="69.5" fill={first ? INK : '#f0f5e8'}/><rect x="1.5" y="19" width="80.5" height="69.5" fill={`url(#${id}f)`} stroke={INK} strokeWidth="1.5"/>
      <rect x="6" y="37" width="71.5" height="34" fill={first ? INK : '#f0f5e8'}/><rect x="5" y="22.5" width="73.5" height="62.5" fill="none" stroke={first ? '#dfe8d4' : INK} strokeWidth=".6"/>
      <text x="41.7" y="54" textAnchor="middle" fontFamily="Abril Fatface" fontSize="17.4" fill={first ? '#f3f8ec' : INK}>{fmtNum(b.height)}</text>
      <text x="41.7" y="67" textAnchor="middle" fontFamily="Old Standard TT" fontWeight="700" fontSize="10.6" fill={first ? '#cfe0c8' : '#33614b'}>{cut(b.pool, 12)}</text>
    </svg>
  );
}
export const NoteLink = ({ w, top }) => (
  <svg viewBox="0 0 34 12" aria-hidden="true" style={{ position: 'absolute', left: -w - 4, width: w + 6, top: top - 5, height: 11, overflow: 'visible', zIndex: -1 }}>
    {[2, 12, 22].map((x, i) => (i === 1 ? <rect key={x} x={x} y="4.4" width="11" height="3.2" rx="1.6" fill="#e9f0e0" stroke={INK} strokeWidth="1.3"/> : <rect key={x} x={x} y="1.6" width="11" height="8.8" rx="4.4" fill="none" stroke={INK} strokeWidth="2"/>))}
  </svg>
);
export const NoteGlass = () => <img src="/note/glass.webp?v=f870ed48" alt="" draggable={false} style={{ flex: 'none', height: 'clamp(62px,17cqh,94px)', width: 'auto' }}/>;
export const NotePrize = () => <img src="/note/door.webp?v=eda932c2" alt="" draggable={false} style={{ width: 50, height: 43.7, flex: 'none', margin: '-5px 0' }}/>;
