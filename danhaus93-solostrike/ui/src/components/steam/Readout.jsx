// The hashrate in the Steampunk theme (3.9.37): Edison bulbs with the figures for their
// wires, plugged into a bench, and the furnace that feeds them at its end. The bulb is
// Gavin's painting (its own wire taken out), the bench, the cloth-covered leads and the
// light are drawn. On the Firepower card, and smaller on the desktop's panel.
import React, { useId, useRef, useState, useEffect, useMemo } from 'react';
import { IS_CASH } from '../../coin.js';
import { calm } from './calm.js';
import { ART } from './Pieces.jsx';
import Furnace from './Furnace.jsx';

const WIRE = {   // each figure as one bent wire, on 20 x 34
  0: 'M10 3C4.8 3 3.6 10 3.6 17S4.8 31 10 31S16.4 24 16.4 17S15.2 3 10 3Z',
  1: 'M5.8 8.6L11 3V31',
  2: 'M4 9.4C4.4 5 7 3 10 3C13.6 3 16 5.6 16 9.6C16 15.5 7.6 21 4 31H16.6',
  3: 'M4.4 3H15.6L9.4 13.4C14 13.4 16.6 17 16.6 22C16.6 28 13.4 31 10 31C6.6 31 4.2 29 3.6 25',
  4: 'M13.2 31V3L3.4 22.6H17.2',
  5: 'M15.6 3H6L5 15C6.4 13.8 8 13.2 10 13.2C14 13.2 16.6 17 16.6 22C16.6 27.6 13.6 31 9.8 31C6.6 31 4.4 29.4 3.6 26',
  6: 'M14 3C8 8 3.5 15 3.5 22C3.5 28 6.5 31 10 31S16.5 28 16.5 22.4S13.5 14 10 14C6.8 14 4.4 16.4 3.7 20',
  7: 'M3.4 3H16.6L8 31',
  8: 'M10 3C6.8 3 4.8 5.6 4.8 9S6.8 15.2 10 15.2S15.2 12.6 15.2 9S13.2 3 10 3ZM10 15.2C6 15.2 3.6 18.4 3.6 23S6 31 10 31S16.4 27.6 16.4 23S14 15.2 10 15.2Z',
  9: 'M6 31C12 26 16.5 19 16.5 12C16.5 6 13.5 3 10 3S3.5 6 3.5 11.6S6.5 20 10 20C13.2 20 15.6 17.6 16.3 14',
};
const BULB = IS_CASH ? '/steam/edison-cash.webp?v=1dad39dd' : '/steam/edison.webp?v=8fd623fb';
const LIT = IS_CASH ? ['#0FB87A', '#3DF0A8', '#E3FFF2'] : ['#FF5A00', '#FF8F2E', '#FFE9CC'];
const WOOD = IS_CASH ? ['#4d7a68', '#234a3c', '#122a21', '#081611'] : ['#8a5a34', '#5a341c', '#381e0f', '#1c0e07'];
const BRASS = IS_CASH ? ['#9fe3c6', '#4a957a', '#06160f'] : ['#f0c07c', '#a87239', '#23140a'];
const LEAD = IS_CASH ? ['#2d6b57', '#8fd8b8'] : ['#8c4a22', '#e0a066'];
const INK = IS_CASH ? '#04211a' : '#2b1a08', EDGE = '#130b05';
// all sizes below are for a bench 306 wide and 121 high, bulbs and all
const HIGH = 121, TOP = 92, FIRE = 113, BW = 50.3, BH = 96.1, STEP = 48.4, DOT = 17;

// how wide it may be, how high the card is that it is on, and on the computer's page how high it may be: a phone on its
// side has little room there, and the fewer the figures, the larger the bulbs. With "3.12" the plate with TH/s was under
// the frame (3.9.55; Gavin: "BCH steam punk theme is missing the firepower label in desktop mode!")
function useRoom() {
  const ref = useRef(null), [r, set] = useState([0, 0, 0]);
  useEffect(() => {
    const el = ref.current, card = el && (el.closest('.ss-card-chrome, .panel') || el); if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const box = el.closest('.fp'), chart = box && box.querySelector('.fp-chart');
    const read = () => set((o) => { const w = el.clientWidth, h = card.clientHeight, up = !box ? 0 : getComputedStyle(box).display === 'grid' ? box.clientHeight : box.clientHeight - 6 - (chart ? parseFloat(getComputedStyle(chart).minHeight) || 0 : 0); return o[0] === w && o[1] === h && o[2] === up ? o : [w, h, up]; });
    const ro = new ResizeObserver(read); ro.observe(el); if (card !== el) ro.observe(card); if (box) ro.observe(box); read(); return () => ro.disconnect();
  }, []);
  return [ref, r[0], r[1], r[2]];
}

const Lead = ({ d }) => (
  <g fill="none" strokeLinecap="round">
    <path d={d} stroke="#120a05" strokeWidth="3.4" opacity=".7"/><path d={d} stroke={LEAD[0]} strokeWidth="2.3"/><path d={d} stroke={LEAD[1]} strokeWidth="1.1" strokeDasharray=".9 1.5" opacity=".85"/>
  </g>
);

// "I think the decimal point needs to be more obvious" (Gavin, Dec 23): it was a spark on the
// lead. Now it is a round lamp of its own, on a post between the bulbs, its light where a
// point stands: at the foot of the figures, as bright as they are. X: the middle of its post
const POINT = 44.6;
const Point = ({ X, id, late }) => (
  <g data-point="">
    <path d={`M${X - 5.6} 93C${X - 5.2} 89.4 ${X - 2.6} 88.8 ${X - 2} 86.4H${X + 2}C${X + 2.6} 88.8 ${X + 5.2} 89.4 ${X + 5.6} 93Z`} fill={`url(#${id}p)`} stroke={EDGE} strokeWidth=".6"/>
    <rect x={X - 1.75} y="54" width="3.5" height="33" fill={`url(#${id}p)`} stroke={EDGE} strokeWidth=".5"/>
    <rect x={X - 3} y="72.6" width="6" height="4.8" rx="1" fill={`url(#${id}p)`} stroke={EDGE} strokeWidth=".5"/>
    <path d={`M${X - 5.2} 49.6H${X + 5.2}L${X + 3.4} 55.6H${X - 3.4}Z`} fill={`url(#${id}p)`} stroke={EDGE} strokeWidth=".6"/>
    <g className="ls-flick" style={late}>
      <circle cx={X} cy={POINT} r="17" fill={`url(#${id}h)`}/>
      <circle cx={X} cy={POINT} r="7.4" fill={LIT[0]} opacity=".9" filter={`url(#${id}f)`}/>
      <circle cx={X} cy={POINT} r="6.5" fill={`url(#${id}g)`}/>
    </g>
    <circle cx={X} cy={POINT} r="6.6" fill="none" stroke={LIT[2]} strokeOpacity=".35" strokeWidth=".6"/>
  </g>
);

function Bulbs({ chars, id, end }) {
  let x = 1; const at = chars.map((c) => { const p = x; x += c === '.' ? DOT : STEP; return p; });
  const on = chars.map((c, i) => [c, at[i]]).filter(([c]) => c !== '.'), last = on.length ? on[on.length - 1][1] + 42.9 : 0;
  return (
    <>
      {on.map(([c, X], i) => {
        const late = { animationDelay: `${-1.7 * i}s` };
        return (
          <g key={i} data-bulb={c}>
            <ellipse cx={X + 25.1} cy="34" rx="29" ry="35" fill={`url(#${id}h)`} className="ls-flick" style={late}/>
            <image href={BULB} x={X} y="0" width={BW} height={BH}/>
            <path d={`M${X + 20} 64L${X + 17.6} 52.6M${X + 30.2} 64L${X + 32.6} 52.6M${X + 25.1} 64V57.5`} stroke="#d9a878" strokeWidth=".8" opacity=".6" fill="none"/>
            <g className="ls-flick" style={late}>
              <g transform={`translate(${X + 14.2} 15) scale(1.09)`} fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path d={WIRE[c]} stroke={LIT[0]} strokeWidth="7.5" opacity=".9" filter={`url(#${id}d)`}/>
                <path d={WIRE[c]} stroke={LIT[1]} strokeWidth="3.4" filter={`url(#${id}e)`}/>
                <path d={WIRE[c]} stroke={LIT[2]} strokeWidth="1.45"/>
              </g>
            </g>
            <ellipse cx={X + 25.1} cy="66.5" rx="10.6" ry="2.5" fill={LIT[1]} opacity=".5" filter={`url(#${id}s)`}/>
          </g>
        );
      })}
      {on.slice(1).map(([, X], i) => {
        const p = on[i][1] + 42.9, q = X + 7.4, y = 85 + (q - p) * .12, m = (p + q) / 2;
        return q - p < 14 ? <Lead key={i} d={`M${p} 75C${p + 2} ${y} ${q - 2} ${y} ${q} 75`}/> : <Lead key={i} d={`M${p} 75C${p + 2} 83 ${m - 5} 83 ${m} 75C${m + 5} 83 ${q - 2} 83 ${q} 75`}/>;      // by way of the point's post
      })}
      {on.length > 0 && <Lead d={`M${last} 75C${last + 15} 92 ${end - 18} 88 ${end} 70`}/>}
      {chars.map((c, i) => c === '.' && <Point key={i} X={at[i] + (DOT + 42.9 + 7.4 - STEP) / 2} id={id} late={{ animationDelay: '-3.1s' }}/>)}
    </>
  );
}

// text, unit: '244', 'TH/s'. level: how high the fire burns, 0..1. note: a word on the bench (the trend).
// wide: as large as its width lets it be (LoneStrike Cash shows the whole card smaller, to fit);
// size: at most this large, whatever the card (the desktop's panel)
export default function Readout({ text, unit, level = 1, note = '', noteColor, wide = false, size = 0 }) {
  const id = useId().replace(/:/g, ''), [ref, W, card, up] = useRoom(), still = useMemo(() => calm(), []);
  const chars = String(text).replace(/[^\d.]/g, '').split(''), need = Math.max(306, chars.reduce((n, c) => n + (c === '.' ? DOT : STEP), 4) + FIRE + 8);
  const k = wide ? W / need * Math.max(.62, Math.min(1, (card || 534) / 534)) : size ? Math.min(W / need, size, up > 0 ? Math.max(0.34, up / HIGH) : 9) : Math.max(.56, Math.min(W / need, ((card || 534) - 210) / 310, 1.34));
  const small = k < 0.72;                                // the unit stays large enough to read
  const L = W / k || 306, view = { viewBox: `0 0 ${L} ${HIGH}`, width: W, height: HIGH * k, style: { position: 'absolute', left: 0, top: 0, overflow: 'visible', display: 'block' } };
  return (
    <div ref={ref} className="ls-read" data-still={still ? '' : undefined} role="img" aria-label={`${text} ${unit}${note ? `, ${note}` : ''}`} style={{ position: 'relative', height: HIGH * (W ? k : 1), direction: 'ltr' }}>
      {W > 0 && (
        <>
          <svg aria-hidden="true" {...view}>
            <defs>
              <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={WOOD[1]}/><stop offset=".5" stopColor={WOOD[2]}/><stop offset="1" stopColor={WOOD[3]}/></linearGradient>
              <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={BRASS[0]}/><stop offset=".4" stopColor={BRASS[1]}/><stop offset="1" stopColor={BRASS[2]}/></linearGradient>
            </defs>
            <rect x="0" y={TOP + 25} width={L} height="6" fill="#000" opacity=".5" rx="3"/>
            <path d={`M5 ${TOP}H${L - 5}L${L} ${TOP + 7}H0Z`} fill={WOOD[0]}/><path d={`M5 ${TOP}H${L - 5}L${L} ${TOP + 7}H0Z`} fill="#000" opacity=".18"/>
            <rect x="0" y={TOP + 7} width={L} height="20" fill={`url(#${id}w)`}/>
            {[10, 13.2, 16.6, 20.5].map((q, i) => <path key={q} d={`M0 ${TOP + q + 1}C${L * .3} ${TOP + q - .8 + i * .3} ${L * .6} ${TOP + q + 2.2 - i * .5} ${L} ${TOP + q + .4}`} stroke={WOOD[0]} strokeOpacity=".26" strokeWidth=".7" fill="none"/>)}
            <rect x="0" y={TOP + 6} width={L} height="2" fill={`url(#${id}b)`}/><rect x="0" y={TOP + 25} width={L} height="2.6" fill={`url(#${id}b)`}/>
            {[0, L - 13].map((q) => (
              <g key={q}><rect x={q} y={TOP + 6} width="13" height="21.6" fill={`url(#${id}b)`} stroke={EDGE} strokeWidth=".7"/><circle cx={q + 6.5} cy={TOP + 17} r="2.6" fill={BRASS[0]} stroke={EDGE} strokeWidth=".6"/><path d={`M${q + 4.8} ${TOP + 18.2}L${q + 8.2} ${TOP + 15.8}`} stroke={EDGE} strokeWidth=".8"/></g>
            ))}
          </svg>
          <div style={{ position: 'absolute', right: 0, top: 0, width: FIRE * k, height: FIRE * k }}>
            <i aria-hidden="true" className="ls-flick" style={{ position: 'absolute', inset: '-26%', background: `radial-gradient(closest-side, ${IS_CASH ? 'rgba(40,220,150,.34)' : 'rgba(255,120,30,.36)'} 40%, transparent)` }}/>
            <Furnace level={level} glow={false}/>
          </div>
          <svg aria-hidden="true" {...view}>
            <defs>
              <linearGradient id={`${id}p`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={BRASS[2]}/><stop offset=".3" stopColor={BRASS[0]}/><stop offset=".6" stopColor={BRASS[1]}/><stop offset="1" stopColor={BRASS[2]}/></linearGradient>
              <radialGradient id={`${id}g`}><stop offset="0" stopColor="#fff"/><stop offset=".52" stopColor={LIT[2]}/><stop offset=".8" stopColor={LIT[1]}/><stop offset="1" stopColor={LIT[0]}/></radialGradient>
              <radialGradient id={`${id}h`}><stop offset="0" stopColor={LIT[1]} stopOpacity=".55"/><stop offset=".5" stopColor={LIT[0]} stopOpacity=".22"/><stop offset="1" stopColor={LIT[0]} stopOpacity="0"/></radialGradient>
              <filter id={`${id}f`} x="-60%" y="-40%" width="220%" height="180%"><feGaussianBlur stdDeviation="3.1"/></filter>
              <filter id={`${id}s`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation=".9"/></filter>
              {/* the figures' own: a room as wide for each, or a 1, a line without a width, has no glow at all */}
              <filter id={`${id}d`} filterUnits="userSpaceOnUse" x="-10" y="-11" width="40" height="56"><feGaussianBlur stdDeviation="3.1"/></filter>
              <filter id={`${id}e`} filterUnits="userSpaceOnUse" x="-4" y="-5" width="28" height="44"><feGaussianBlur stdDeviation=".9"/></filter>
            </defs>
            <Bulbs chars={chars} id={id} end={L - FIRE + 3}/>
            <image href={ART.plate} x="17" y={TOP + (small ? 6.4 : 7.6)} width={small ? 84 : 66} height={small ? 20.4 : 17.4} preserveAspectRatio="none"/>
            <text x={small ? 59 : 50} y={TOP + (small ? 21.3 : 19.9)} textAnchor="middle" fontSize={small ? 13.6 : 10.4} fontWeight="700" letterSpacing=".07em" fontFamily="var(--fd)" fill={INK}>{unit}</text>
            {note && <text x={small ? 110 : 92} y={TOP + 20.2} fontSize="11" fontWeight="700" letterSpacing=".04em" fontFamily="var(--fd)" fill={noteColor}>{note}</text>}
          </svg>
        </>
      )}
    </div>
  );
}
