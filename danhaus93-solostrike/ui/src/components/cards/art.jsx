// The things on the cards that are drawn rather than written (3.9.37). In the Steampunk
// theme they are of brass and iron; in every other they take the theme's own colours.
import React from 'react';
import { fmtNum } from './num.js';
import { IS_CASH } from '../../coin.js';
import { ORE } from '../../ore-art.js';
import { isSteam } from '../steam/calm.js';
import { Bulb, Cabinet, Cart as PaintedCart, Plate } from '../steam/Pieces.jsx';
import { useBox } from './box.js';

const Name = ({ x, y, w, big, small, ink, sub }) => (
  <>
    <text x={x} y={y} textAnchor="middle" fontFamily="var(--fm)" fontWeight="700" fontSize={big} fill={ink}>{w.num}</text>
    <text x={x} y={y + 12.6} textAnchor="middle" fontFamily="var(--fd)" fontWeight="600" fontSize={small} fill={sub}>{w.pool}</text>
  </>
);
const fit = (name, max) => { const s = String(name || '').replace(/\s+pool$/i, (m) => (String(name).length > max ? '' : m)); return [...s].length > max ? `${[...s].slice(0, max - 1).join('')}…` : s; };

// a mine cart with a block of ore in it (steam/Pieces.jsx), on its rail
export const Cart = ({ b, w, first }) => <PaintedCart b={b} num={fmtNum(b.height)} name={fit(b.pool, 13)} w={w} first={first}/>;
const IRON = IS_CASH ? ['#1c3f33', '#2f6f58', '#86dcbc'] : ['#4a3218', '#8a6236', '#d9a766'];
export const Rail = ({ w, top }) => (
  <svg width={w} height="9" aria-hidden="true" style={{ position: 'absolute', left: 0, top, display: 'block' }}>
    {Array.from({ length: Math.ceil(w / 16) }, (_, i) => <path key={i} d={`M${i * 16 + 6} 3.5l-3 4.6`} stroke={IRON[0]} strokeWidth="3"/>)}
    <path d={`M0 2H${w}`} stroke={IRON[1]} strokeWidth="3"/><path d={`M0 1H${w}`} stroke={IRON[2]} strokeWidth="1" opacity=".7"/>
  </svg>
);

// a link of the chain: a cube in the theme's own colours. 100 x 90 on this drawing
const Faces = ({ hot }) => {
  const mix = (a, k, c) => `color-mix(in srgb, ${a} ${k}%, ${c})`;
  return (
    <>
      <path d="M4 20L20 4H96L80 20Z" style={{ fill: mix('var(--amber)', hot ? 92 : 62, 'var(--bg-raised)') }}/>
      <path d="M80 20L96 4V70L80 86Z" style={{ fill: mix('var(--amber-dim)', hot ? 80 : 56, '#000') }}/>
      <rect x="4" y="20" width="76" height="66" style={{ fill: mix('var(--amber)', hot ? 34 : 17, 'var(--bg-deep)') }}/>
      <path d="M4 20H80V86H4ZM4 20L20 4H96V70L80 86M80 20L96 4" fill="none" stroke="var(--amber)" strokeWidth="1.5" strokeLinejoin="round" opacity={hot ? 1 : 0.72}/>
    </>
  );
};
// the next block's, still empty
export const NextCart = ({ w, label }) => <PaintedCart num={label} w={w} empty/>;
export const NextCube = ({ w, label }) => (
  <svg viewBox="0 0 100 90" width={w} height={w * 0.9} style={{ display: 'block', overflow: 'visible' }}>
    <path d="M4 20H80V86H4ZM4 20L20 4H96V70L80 86M80 20L96 4" stroke="var(--amber)" strokeWidth="2.6" strokeDasharray="7 5" strokeLinejoin="round" style={{ fill: 'color-mix(in srgb, var(--amber) 12%, var(--bg-deep))' }}/>
    <text x="42" y={58} textAnchor="middle" fontFamily="var(--fd)" fontWeight="700" fontSize={[...label].length > 5 ? 15 : 19} fill="var(--amber)">{label}</text>
  </svg>
);
export const Cube = ({ b, w, first }) => (
  <svg viewBox="0 0 100 90" width={w} height={w * 0.9} style={{ display: 'block', overflow: 'visible', filter: first ? 'drop-shadow(0 0 9px rgba(var(--amber-rgb),.55))' : undefined }} data-cube={b.height}>
    <Faces hot={first}/>
    <Name x={42} y={51} w={{ num: fmtNum(b.height), pool: fit(b.pool, 12) }} big="13.4" small="10.4" ink="var(--text-1)" sub="var(--amber-hot)"/>
  </svg>
);

// a step of the podium, `h` px high
export const Podium = ({ place, h, children }) => <div className={`lc-block p${place}`} style={{ height: h, flex: 'none' }}>{children}</div>;

export const Lamp = ({ color }) => (isSteam() ? <Bulb color={color}/> : <i className="lc-lamp" aria-hidden="true" style={{ '--l': color }}/>);

import { isNote, look } from '../looks/look.js';
import { LookTrophy } from '../looks/Found.jsx';
// what stands in the case: a block you found, or where the first one goes. The painted ore
// is the Steampunk theme's; every other has its cube
const GLYPH = IS_CASH ? '/cash-glyph.png' : '/btc-glyph.png';
// of: how many stand there, three at most (3.9.71: from the third on, the first and the last were cut by the case)
const HIGH = { 1: [62, 30], 2: [56, 28], 3: [39, 21] };
export function Trophy({ main, hot, r, i, of = 1 }) {
  const steam = isSteam(), high = HIGH[of][main ? 0 : 1];
  if (look()) return <LookTrophy r={r} main={main} i={i} of={of}/>;
  return (
    <div data-trophy={main ? 'main' : ''} data-ore={steam ? '' : undefined} style={{ position: 'relative', height: main ? `min(88cqh, ${high}cqw, 170px)` : `min(50cqh, ${high}cqw, 100px)`, aspectRatio: steam ? '1' : '100 / 90', alignSelf: 'flex-end', marginBottom: 4, animation: hot ? 'blockBoom .6s ease' : undefined }}>
      {steam ? <img src={ORE[main ? 1 : 0]} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.7))' }}/>
        : <svg viewBox="0 0 100 90" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', filter: 'drop-shadow(0 0 14px rgba(var(--amber-rgb),.6))' }}><Faces hot={main}/></svg>}
      <img src={GLYPH} alt="" draggable={false} style={{ position: 'absolute', ...(steam ? { left: '24%', top: '24%', width: '52%', height: '52%' } : { left: '18%', top: '34%', width: '48%', height: '50%' }), objectFit: 'contain', filter: 'drop-shadow(0 1px 3px rgba(0,0,0,.9))' }}/>
    </div>
  );
}
// the case itself: Gavin's cabinet in the Steampunk theme, a glass one in the theme's colours in every other
export function Case({ lit, n, plate, children }) {
  const [ref, W, H] = useBox(), steam = isSteam();
  if (!steam) return <div className={`lc-case lc-fill${lit ? ' lit' : ''}`} style={{ minHeight: 104 }} data-case={n}><div className="lc-slot">{children}</div>{!(lit && isNote()) && <div className="lc-plate"><b>{plate[0]}</b><span className="lc-cut" style={{ maxWidth: '100%' }}>{plate[1]}</span></div>}</div>;
  const k = Math.max(0.26, Math.min(0.5, W / 760, H / 640)), h = Math.max(27, 167 * k * 0.62);
  return (
    <div ref={ref} className="lc-fill" style={{ minHeight: 104 }} data-case={n}>
      {H > 0 && <Cabinet k={k} lit={lit} plate={<Plate h={h} style={{ maxWidth: '94%', padding: '0 2px' }}><b className="lc-cut" style={{ fontFamily: 'var(--fd)', fontSize: Math.min(11.5, h * 0.33), letterSpacing: '.05em', textTransform: 'uppercase', lineHeight: 1.2, maxWidth: '100%' }}>{plate[0]}</b><span className="lc-cut" style={{ fontFamily: 'var(--fm)', fontWeight: 600, fontSize: Math.min(9.5, h * 0.27), lineHeight: 1.2, maxWidth: '100%' }}>{plate[1]}</span></Plate>}><div className="lc-slot" style={{ height: '100%' }}>{children}</div></Cabinet>}
    </div>
  );
}
export const Ghost = () => (look() ? <LookTrophy/> : <div className="lc-ghost"><img src={GLYPH} alt="" draggable={false}/></div>);
