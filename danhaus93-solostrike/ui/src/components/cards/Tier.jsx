// How rare a near strike is, beside its number: Gavin's painted stones in the Steampunk
// theme (a pebble to a ruby, near-strikes.js), and in every other, five bars that fill up
// in the colour of its word.
import React from 'react';
import { isSteam } from '../steam/calm.js';

const LEVEL = ['NORMAL', 'GOOD', 'RARE', 'EPIC', 'LEGENDARY'];
export default function Tier({ t, size = 24, ...rest }) {
  if (isSteam()) return <img src={t.stone} data-stone={t.label} alt="" draggable={false} width={size} height={size} style={{ flex: 'none', filter: t.glow ? `drop-shadow(0 0 5px ${t.color})` : 'drop-shadow(0 1px 2px rgba(0,0,0,.5))' }} {...rest}/>;
  const n = LEVEL.indexOf(t.label) + 1;
  return (
    <svg data-tier={t.label} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ flex: 'none', filter: t.glow ? `drop-shadow(0 0 4px ${t.color})` : undefined }} {...rest}>
      {LEVEL.map((l, i) => <rect key={l} x={1.4 + i * 4.4} y={16.5 - i * 2.9} width="3.3" height={4 + i * 2.9} rx="1" style={{ fill: i < n ? t.color : 'rgba(var(--amber-rgb),.2)' }}/>)}
    </svg>
  );
}
