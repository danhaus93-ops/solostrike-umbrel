// Greenback: the hashrate as the figure of a banknote, on lathe-work, beside the miner's
// portrait; and Closest Strike as a seal in a laurel wreath
import React, { useId } from 'react';
const INK = '#123a2b', PAPER = '#eff4e6', RED = '#a5341f';
const WORDS = { 'H/s': 'HASHES PER SECOND', 'KH/s': 'KILOHASH PER SECOND', 'MH/s': 'MEGAHASH PER SECOND', 'GH/s': 'GIGAHASH PER SECOND', 'TH/s': 'TERAHASH PER SECOND', 'PH/s': 'PETAHASH PER SECOND', 'EH/s': 'EXAHASH PER SECOND' };

export function NoteHero({ text, unit, note = '', up = true, lang = 'en' }) {
  const words = lang === 'en' && WORDS[unit];      // elsewhere the unit itself, which every language knows
  const id = useId().replace(/:/g, ''), size = text.length > 5 ? 50 : text.length > 4 ? 59 : text.length > 3 ? 68 : 76, num = { x: 115.5, y: 65 + size * .345, textAnchor: 'middle', fontFamily: 'Abril Fatface', fontSize: size, letterSpacing: 1.5 };
  return (
    <svg viewBox="0 0 343 142" width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label={`${text} ${unit}${note ? `, ${note}` : ''}`}>
      <defs>
        <pattern id={`${id}h`} width="6" height="2.3" patternUnits="userSpaceOnUse"><rect width="6" height=".95" fill={INK}/></pattern>
        <pattern id={`${id}o`} width="6" height="2.6" patternUnits="userSpaceOnUse"><rect width="6" height=".8" fill={INK} opacity=".55"/></pattern>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1"><stop offset=".42" stopColor="#fff" stopOpacity="0"/><stop offset="1" stopColor="#fff" stopOpacity=".85"/></linearGradient>
        <mask id={`${id}m`}><rect x="0" y={65 - size * .36} width="234" height={size * .72} fill={`url(#${id}f)`}/></mask>
        <clipPath id={`${id}c`}><ellipse cx="290" cy="65" rx="38.6" ry="47"/></clipPath>
      </defs>
      <image href="/note/medal.svg?v=8623683f" x="-1" y="7" width="233" height="116.5"/>
      <text {...num} x={num.x + 2.6} y={num.y + 3} fill="#071d14" stroke="#071d14" strokeWidth="7" strokeLinejoin="round">{text}</text>
      <text {...num} fill={PAPER} stroke={INK} strokeWidth="6.5" strokeLinejoin="round" paintOrder="stroke">{text}</text>
      <g mask={`url(#${id}m)`}><text {...num} fill={`url(#${id}h)`}>{text}</text></g>
      <g>
        <rect x="32" y="118" width="170" height="19" rx="1.5" fill={PAPER} stroke={INK} strokeWidth="1.3"/><rect x="34.2" y="120.2" width="165.6" height="14.6" fill="none" stroke={INK} strokeWidth=".5"/>
        <text x="117" y="131.2" textAnchor="middle" fontFamily="Old Standard TT" fontWeight="700" fontSize={words ? 9.4 : 13} letterSpacing={words ? 1.05 : 2.2} dy={words ? 0 : 1.2} fill={INK}>{words || unit}</text>
      </g>
      <g clipPath={`url(#${id}c)`}><rect x="248" y="14" width="86" height="102" fill="#c9d8bf"/><rect x="248" y="14" width="86" height="102" fill={`url(#${id}o)`}/><image href="/note/miner.webp?v=ef9f486a" x="228" y="21" width="118" height="107"/></g>
      <image href="/note/oval.svg?v=b418d14c" x="235" y="0" width="108.3" height="130"/>
      {note && <text x="289" y="140" textAnchor="middle" fontFamily="Courier Prime" fontWeight="700" fontSize="10.5" fill={up ? '#1f6b46' : RED}>{note}</text>}
    </svg>
  );
}

export function NoteSeal({ value, frac, pct }) {
  const n = 72, on = Math.round(frac * n);
  return (
    <svg viewBox="0 0 160 160" width="158" height="158" style={{ display: 'block' }} role="img" aria-label={pct}>
      <image href="/note/seal.svg?v=fbd64878" x="7" y="7" width="146" height="146" opacity=".8"/>
      {Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * Math.PI - Math.PI / 2, a = 73.5, b = i % 6 ? 77 : 79; return <path key={i} d={`M${80 + a * Math.cos(t)} ${80 + a * Math.sin(t)}L${80 + b * Math.cos(t)} ${80 + b * Math.sin(t)}`} stroke={i < on ? RED : INK} strokeOpacity={i < on ? 1 : .45} strokeWidth={i < on ? 2.6 : 1}/>; })}
      <circle cx="80" cy="80" r="44" fill="#e3ebd9"/>
      <image href="/note/wreath.webp?v=b6bdb92e" x="24" y="22" width="112" height="110.3"/>
      <text x="80" y="83" textAnchor="middle" fontFamily="Abril Fatface" fontSize={String(value).length > 5 ? 17 : 21} fill={INK}>{value}</text>
      <text x="80" y="96" textAnchor="middle" fontFamily="Courier Prime" fontWeight="700" fontSize="8.4" fill={RED}>{pct}</text>
    </svg>
  );
}
