// What the cards of 3.9.37 share: the card itself (it fills its slot, styles/cards.css),
// its parts, and a dial for the themes that have no painted gauge.
import React, { useEffect, useState } from 'react';
import '../../styles/cards.css';
import { IS_CASH } from '../../coin.js';
import { card } from './shell.js';
import { calm, isSteam } from '../steam/calm.js';
import Gauge from '../steam/Gauge.jsx';
import LookGauge from '../looks/Gauge.jsx';
import { look } from '../looks/look.js';
import { tones } from '../looks/tones.js';
import { ltr } from './num.js';
import { useMore, useOnScreen } from './box.js';
import { saveCsv } from '../../download.js';
import FitLine from '../FitLine.jsx';
export { useBox } from './box.js';

export function Card({ id, title, right, onClick, children, label }) {
  const ref = useOnScreen(), one = right && (typeof right !== 'object' || (right.props.className || '').includes('lc-hr'));      // a heading of one line, whatever stands beside it
  return (
    <div ref={ref} style={{ ...card, ...(onClick ? { cursor: 'pointer' } : null) }} className={`fade-in ss-card-chrome lc${calm() ? ' lc-still' : ''}`} data-lc={id} onClick={onClick} aria-label={label}>
      <div className="lc-in">
        <div className={`lc-h${one ? ' fit' : ''}`}>{one ? <FitLine least={0.7}>▸ {title}</FitLine> : <span>▸ {title}</span>}{right != null && right !== false && (typeof right === 'object' ? right : <span className="lc-hr">{right}</span>)}</div>
        {children}
      </div>
    </div>
  );
}

// "⬇ CSV": a file the API makes (download.js)
export const Csv = ({ of, style, children }) => (
  <button type="button" data-csv={of} onClick={(e) => { e.stopPropagation(); saveCsv(of).catch(() => {}); }}
    style={{ background: 'none', border: 0, borderRadius: 0, boxShadow: 'none', font: 'inherit', letterSpacing: 'inherit', textTransform: 'inherit', textShadow: 'inherit', color: 'var(--cyan)', cursor: 'pointer', whiteSpace: 'nowrap', ...style }}>{children}</button>
);

// a list that can be scrolled inside its card
export const List = ({ className = '', ...rest }) => <div ref={useMore()} className={`${className} lc-scroll`.trim()} {...rest}/>;

// a part of a card under its own small heading; grow: it takes the room that is left
export const Part = ({ title, right, grow = false, className = '', fill = false, children, ...rest }) => (
  <div className={`lc-sec${grow ? ' lc-grow' : ''} ${className}`} {...rest}>
    {title != null && <div className="lc-s"><span>{title}</span>{right != null && <small>{right}</small>}</div>}
    {fill ? <div className="lc-fill">{children}</div> : children}
  </div>
);
export const Stats = ({ of, className = '' }) => (
  <div className={`lc-stats ${className}`}>
    {of.filter(Boolean).map(([l, v, u, c]) => <div key={l}><FitLine className="lc-lab" least={0.7}>{l}</FitLine><b className={c ? `lc-${c}` : undefined}><bdi dir="ltr">{v}{u ? <i>{u}</i> : null}</bdi></b></div>)}
  </div>
);

// where the theme's own colour (--amber) is on the wheel, 0..360
function themeHue() {
  try {
    const [r, g, b] = getComputedStyle(document.documentElement).getPropertyValue('--amber-rgb').split(',').map(Number), hi = Math.max(r, g, b), d = hi - Math.min(r, g, b);
    if (d > 0) return ((hi === r ? ((g - b) / d) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
  } catch (_) { /* no page */ }
  return 38;
}
// is the theme's own colour a red? Then a red warning is lost among its things
export const redTheme = () => { const h = themeHue(); return h < 18 || h > 335; };
const HUES = [[196, '#58c4ea'], [96, '#8fd158'], [272, '#b98fe0'], [44, '#edc355'], [340, '#ec7a9c']];
// Five colours for a list of names: the theme's own first, then the three of these that lie
// farthest from it on the wheel (its green may be its amber, in LoneStrike Cash it is)
export function fiveTones() {
  const own = tones(); if (own) return own;                  // LoneStrike Cash's looks have theirs
  const h = themeHue(), far = (x) => Math.min(Math.abs(x - h), 360 - Math.abs(x - h));
  const keep = [...HUES].sort((a, b) => far(b[0]) - far(a[0])).slice(0, 3);
  return ['var(--amber)', ...HUES.filter((x) => keep.includes(x)).map((x) => x[1]), 'var(--dim)'];
}

// the time, again every `ms` (a card that counts seconds or minutes)
export function useTick(ms) {
  const [now, set] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) set(Date.now()); }, ms); return () => clearInterval(t); }, [ms]);
  return now;
}

const A0 = 135, SPAN = 270, at = (v, r) => { const a = (A0 + SPAN * Math.max(0, Math.min(1, v))) * Math.PI / 180; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; };
const arc = (a, b, r) => { const [x0, y0] = at(a, r), [x1, y1] = at(b, r); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${(b - a) * SPAN > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
// A dial in the theme's own colours. v 0..1; zero: where it starts from (the middle for a
// change either way); tone: a colour, or by which side of zero it is on
export function Dial({ v = 0, zero = 0, marks = [], tone = 'var(--amber)', big = '', small = '', label = '', size = 200 }) {
  const x = Math.max(0, Math.min(1, v)), lo = Math.min(x, zero), hi = Math.max(x, zero, lo + 0.004), [px, py] = at(x, 84);
  const n = [...String(big).replace(/[\u2066\u2069]/g, '')].length;
  return (
    <svg className="lc-dial" viewBox="4 4 192 176" role="img" aria-label={label || `${big} ${small}`.trim()} style={{ width: size, height: `calc(${typeof size === 'number' ? `${size}px` : size} * .917)`, maxWidth: '100%' }}>
      <circle cx="100" cy="100" r="93" style={{ fill: 'var(--well)' }}/>
      <path d={arc(0, 1, 84)} fill="none" stroke="rgba(var(--amber-rgb),.17)" strokeWidth="13" strokeLinecap="round"/>
      <path d={arc(lo, hi, 84)} fill="none" stroke={tone} strokeWidth="13" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 6px color-mix(in srgb, ${tone} 60%, transparent))` }}/>
      <circle cx={px} cy={py} r="5.6" fill="#fff"/>
      {marks.map(([m, t], i) => { const [tx, ty] = at(m, 64); return <text key={i} x={tx} y={ty + 3.8} textAnchor="middle" fontFamily="var(--fd)" fontSize="10.5" fill="var(--dim)">{t}</text>; })}
      <text x="100" y="109" textAnchor="middle" fontFamily="var(--fd)" fontWeight="700" fontSize={n > 7 ? 25 : n > 5 ? 30 : 34} fill="var(--text-1)">{big}</text>
      {small && <text x="100" y="127" textAnchor="middle" fontFamily="var(--fd)" fontSize={Math.min(10.8, 176 / Math.max(1, [...String(small)].length)).toFixed(2)} letterSpacing=".4" fill="var(--text-2)">{small}</text>}
    </svg>
  );
}
// the painted gauge in the Steampunk theme, LoneStrike Cash's looks' own, the dial in every other
export function AnyGauge({ v, zero = 0, tone, marks: M, warm = null, good = null, big: B, small, label, size }) {
  const big = ltr(B), marks = M.map(([m, t]) => [m, ltr(t)]);
  if (look()) return <LookGauge v={v} zero={zero} tone={tone} marks={marks} big={big} small={small} label={label} size={size}/>;
  return isSteam()
    ? <Gauge cash={IS_CASH} v={v} marks={marks} warm={warm} good={good} big={big} small={small} label={label} size={size}/>
    : <Dial v={v} zero={zero} tone={tone} marks={marks} big={big} small={small} label={label} size={size}/>;
}
