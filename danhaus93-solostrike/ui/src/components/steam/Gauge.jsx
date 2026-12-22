// The Steampunk theme's pressure gauge, from Gavin's painted sheet: a blank dial and a
// needle; the scale, its numbers and what the needle says are the app's own.
import React from 'react';
import { calm } from './calm.js';

const SPAN = 264, INK = '#43301b';                     // degrees from the first mark to the last; the scale's brown ink
const at = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; };
const deg = (v) => -SPAN / 2 + SPAN * Math.max(0, Math.min(1, v));

// v: where the needle stands, 0..1. marks: [[0..1, text], ...]. fine: small ticks between two marks.
// warm: [from, to] a red stretch of the scale. good: [from, to] a green one. big, small: what is written on the dial.
export default function Gauge({ v = 0, marks = [], fine = 4, warm = null, good = null, big = '', small = '', label = '', size = 200, cash = false }) {
  const arc = (a, b, r) => { const [x0, y0] = at(deg(a), r), [x1, y1] = at(deg(b), r); return `M${x0} ${y0}A${r} ${r} 0 ${(b - a) * SPAN > 180 ? 1 : 0} 1 ${x1} ${y1}`; };
  const ticks = [];
  marks.forEach(([m], i) => { ticks.push([m, 1]); const n = marks[i + 1]; if (n) for (let k = 1; k <= fine; k++) ticks.push([m + (n[0] - m) * k / (fine + 1), 0]); });
  return (
    <div className="ls-gauge" role="img" aria-label={label || `${big} ${small}`.trim()} style={{ position: 'relative', width: size, height: size, maxWidth: '100%', margin: '0 auto', backgroundImage: `url(${cash ? '/steam/gauge-cash.webp?v=4e2d90f7' : '/steam/gauge.webp?v=33c233e1'})`, backgroundSize: '100% 100%' }}>
      {/* the dial's middle is at 50.9%, 51.2% of the picture; on this drawing it is (100, 100) and the glass ends at 73 */}
      <svg viewBox="0 0 200 200" aria-hidden="true" style={{ position: 'absolute', left: '.9%', top: '1.2%', width: '100%', height: '100%', overflow: 'visible' }}>
        {warm && <path d={arc(warm[0], warm[1], 58)} fill="none" stroke="#B5301C" strokeWidth="5" opacity=".78"/>}
        {good && <path d={arc(good[0], good[1], 58)} fill="none" stroke="#4E8A45" strokeWidth="5" opacity=".78"/>}
        <path d={arc(0, 1, 61)} fill="none" stroke={INK} strokeWidth="1"/>
        {ticks.map(([m, main], i) => { const [x0, y0] = at(deg(m), 61), [x1, y1] = at(deg(m), main ? 52.5 : 57); return <path key={i} d={`M${x0} ${y0}L${x1} ${y1}`} stroke={INK} strokeWidth={main ? 1.7 : .8}/>; })}
        {marks.map(([m, t], i) => { const [x, y] = at(deg(m), 43.5); return <text key={i} x={x} y={y + 2.9} textAnchor="middle" fontFamily="var(--fd)" fontWeight="600" fontSize="8.6" fill={INK}>{t}</text>; })}
        <text x="100" y="147" textAnchor="middle" fontFamily="var(--fd)" fontWeight="700" fontSize={String(big).length > 7 ? 13 : 16} fill="#2b1c0e">{big}</text>
        {small && <text x="100" y="156" textAnchor="middle" fontFamily="var(--fd)" fontWeight="600" letterSpacing=".4" fontSize={Math.min(6.4, 118 / Math.max(1, [...String(small)].length)).toFixed(2)} fill={INK}>{small}</text>}
        <g className={calm() ? undefined : 'ls-needle'} style={{ transformOrigin: '100px 100px', transform: `rotate(${deg(v)}deg)` }}>
          <g className={calm() ? undefined : 'ls-needle-live'} style={{ transformOrigin: '100px 100px' }}>
            <image href="/steam/needle.webp?v=3a510c39" x={100 - 36 * .185} y={100 - 291.7 * .185} width={72 * .185} height={330 * .185} style={{ filter: 'drop-shadow(1px 2px 1.5px rgba(40,20,5,.5))' }}/>
          </g>
        </g>
      </svg>
    </div>
  );
}

// the next retarget's change: zero in the middle, easier to the left, harder to the right
export function RetargetGauge({ change = 0, size, tt = (x) => x }) {
  const top = [4, 10, 20, 50, 100].find((x) => Math.abs(change) <= x * .97) || 300;
  return <Gauge v={.5 + change / top / 2} marks={[[0, `−${top}`], [.25, `−${top / 2}`], [.5, '0'], [.75, `+${top / 2}`], [1, `+${top}`]]} good={[0, .5]} warm={[.5, 1]} big={`${change >= 0 ? '+' : ''}${change.toFixed(2)}%`} small={tt('estimated change')} size={size}/>;
}
