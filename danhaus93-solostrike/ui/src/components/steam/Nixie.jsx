// The Steampunk theme's big numbers: glowing wire digits in glass tubes.
import React, { useId } from 'react';

const WIRE = {   // each digit as one bent wire, on 20 x 34
  0: 'M10 3C4.8 3 3.6 10 3.6 17S4.8 31 10 31S16.4 24 16.4 17S15.2 3 10 3Z',
  1: 'M10 3V31',
  2: 'M4 9.4C4.4 5 7 3 10 3C13.6 3 16 5.6 16 9.6C16 15.5 7.6 21 4 31H16.6',
  3: 'M4.4 3H15.6L9.4 13.4C14 13.4 16.6 17 16.6 22C16.6 28 13.4 31 10 31C6.6 31 4.2 29 3.6 25',
  4: 'M13.2 31V3L3.4 22.6H17.2',
  5: 'M15.6 3H6L5 15C6.4 13.8 8 13.2 10 13.2C14 13.2 16.6 17 16.6 22C16.6 27.6 13.6 31 9.8 31C6.6 31 4.4 29.4 3.6 26',
  6: 'M14 3C8 8 3.5 15 3.5 22C3.5 28 6.5 31 10 31S16.5 28 16.5 22.4S13.5 14 10 14C6.8 14 4.4 16.4 3.7 20',
  7: 'M3.4 3H16.6L8 31',
  8: 'M10 3C6.8 3 4.8 5.6 4.8 9S6.8 15.2 10 15.2S15.2 12.6 15.2 9S13.2 3 10 3ZM10 15.2C6 15.2 3.6 18.4 3.6 23S6 31 10 31S16.4 27.6 16.4 23S14 15.2 10 15.2Z',
  9: 'M6 31C12 26 16.5 19 16.5 12C16.5 6 13.5 3 10 3S3.5 6 3.5 11.6S6.5 20 10 20C13.2 20 15.6 17.6 16.3 14',
};
const TW = 32, TH = 60, GAP = 3, DOT = 11;

export default function Nixie({ text, height = 62, tone = 'btc' }) {
  const id = useId().replace(/:/g, '');
  const chars = String(text).split('');
  let x = 0;
  const at = chars.map((c) => { const p = x; x += (/\d/.test(c) ? TW : DOT) + GAP; return p; });
  const W = Math.max(1, x - GAP);
  const lit = tone === 'cash' ? ['#0FB87A', '#3DF0A8', '#E3FFF2'] : ['#FF5A00', '#FF8F2E', '#FFE9CC'];
  return (
    <svg className="ls-nixie" role="img" aria-label={String(text)} viewBox={`0 0 ${W} ${TH + 9}`} height={height} style={{ display: 'block', overflow: 'visible', maxWidth: '100%' }}>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5a4433" stopOpacity=".55"/><stop offset=".35" stopColor="#2a1b12" stopOpacity=".72"/><stop offset="1" stopColor="#120b07" stopOpacity=".92"/></linearGradient>
        <radialGradient id={`${id}h`} cx=".5" cy=".55" r=".62"><stop offset="0" stopColor={lit[1]} stopOpacity=".46"/><stop offset=".6" stopColor={lit[0]} stopOpacity=".15"/><stop offset="1" stopColor={lit[0]} stopOpacity="0"/></radialGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#3b2412"/><stop offset=".22" stopColor="#e6b06a"/><stop offset=".5" stopColor="#a06c35"/><stop offset=".8" stopColor="#6d4520"/><stop offset="1" stopColor="#23140a"/></linearGradient>
        <pattern id={`${id}m`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H4M0 0V4" stroke="#d8a978" strokeWidth=".35" opacity=".30"/></pattern>
        <filter id={`${id}f`} x="-60%" y="-40%" width="220%" height="180%"><feGaussianBlur stdDeviation="3.1"/></filter>
        <filter id={`${id}s`} x="-30%" y="-20%" width="160%" height="140%"><feGaussianBlur stdDeviation=".7"/></filter>
      </defs>
      {chars.map((c, i) => {
        if (!/\d/.test(c)) return (
          <g key={i} transform={`translate(${at[i] + DOT / 2} ${TH - 9})`}>
            <circle r="5" fill={lit[0]} opacity=".5" filter={`url(#${id}f)`}/><circle r="2.3" fill={lit[1]}/><circle r="1.2" fill={lit[2]}/>
          </g>);
        const glass = `M1 ${TH - 4}V17C1 6 7 1 ${TW / 2} 1S${TW - 1} 6 ${TW - 1} 17V${TH - 4}Z`;
        return (
          <g key={i} transform={`translate(${at[i]} 0)`}>
            <path d={glass} fill={`url(#${id}g)`}/>
            <path d={glass} fill={`url(#${id}m)`}/>
            <path d={glass} fill={`url(#${id}h)`}/>
            <g transform="translate(6 13)" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d={WIRE[8]} stroke="#c79a70" strokeWidth=".7" opacity=".16"/>
              <path d={WIRE[c]} stroke={lit[0]} strokeWidth="7" opacity=".85" filter={`url(#${id}f)`}/>
              <path d={WIRE[c]} stroke={lit[1]} strokeWidth="3.3" filter={`url(#${id}s)`}/>
              <path d={WIRE[c]} stroke={lit[2]} strokeWidth="1.35"/>
            </g>
            <path d={glass} fill="none" stroke="#ffe6c8" strokeOpacity=".34" strokeWidth=".9"/>
            <path d={`M4.4 ${TH - 12}V18C4.4 11 7 6.6 11 4.6`} fill="none" stroke="#fff" strokeOpacity=".42" strokeWidth="1.5" strokeLinecap="round"/>
            <rect x="-.5" y={TH - 5} width={TW + 1} height="8.5" rx="1.6" fill={`url(#${id}b)`} stroke="#160c06" strokeWidth=".6"/>
            <path d={`M2 ${TH - 1}H${TW - 2}`} stroke="#160c06" strokeOpacity=".6" strokeWidth=".8"/>
            {[7, 13, 19, 25].map((p) => <path key={p} d={`M${p} ${TH + 3.6}V${TH + 7.6}`} stroke="#c99a5e" strokeWidth="1"/>)}
          </g>);
      })}
    </svg>
  );
}
