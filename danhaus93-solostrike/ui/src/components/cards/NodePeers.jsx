// The room at the bottom of the Bitcoin Node card, where the Steampunk theme has its
// engine: your node in the middle and its peers around it, the ones it called near and the
// ones that called it farther out, with a block or a transaction on its way now and then.
import React, { useState } from 'react';
import { calm } from '../steam/calm.js';
import { IS_CASH } from '../../coin.js';
import { useBox, useOnScreen } from './box.js';

export default function NodePeers({ connected, peersIn = 0, peersOut = 0, sync, zmq, tt = (x) => x }) {
  const [ref, W, H] = useBox(), foot = 34, h = H - foot, flat = h < 150, show = W > 0 && h >= 62, [seen, setSeen] = useState(true), eye = useOnScreen(setSeen), still = calm() || !connected || !seen;
  const cx = W / 2, cy = h / 2, ry = h / 2 - 9, rx = Math.min(W / 2 - 10, ry * (flat ? 3.6 : 1.25)), dots = [], me = flat ? Math.min(20, h * 0.21) : Math.min(32, h * 0.137);
  const ring = (n, k, c, turn, q = k) => { for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI + turn; dots.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * q, c]); } };
  // LoneStrike Cash is all green: there the two kinds are of two colors (--peer-in is gold)
  // and of two shapes, those that called you as rings (Gavin: "too close to tell a difference")
  const IN = 'var(--peer-in, var(--cyan))', OUT = 'var(--peer-out, var(--amber))', open = (c) => IS_CASH && c === IN;
  ring(Math.min(28, peersIn), 1, IN, 0.14);
  ring(Math.min(14, peersOut), flat ? 0.58 : 0.64, OUT, flat ? 0.12 : 0, flat ? 0.76 : 0.64);
  const lamps = [[tt('Node'), connected ? 'var(--green)' : 'var(--red)'], [tt('Sync'), !connected ? 'var(--text-3)' : sync && sync.warn ? 'var(--amber)' : 'var(--green)'], ['ZMQ', { live: 'var(--green)', waiting: 'var(--amber)', off: 'var(--text-3)' }[zmq && zmq.status] || (zmq && zmq.status ? 'var(--red)' : 'var(--text-3)')]];
  return (
    <div ref={eye} style={{ flex: '1 1 0', minHeight: 0, direction: 'ltr' }}><div ref={ref} style={{ height: '100%', position: 'relative' }}>
      {show && <>
        <svg width={W} height={h} role="img" aria-label={`${peersOut + peersIn} ${tt('Peers')}`} data-peers={dots.length} style={{ display: 'block', overflow: 'visible', opacity: connected ? 1 : 0.35 }}>
          {dots.map(([x, y, c], n) => { const lit = connected && n % 5 === 1, d = `${2.2 + (n % 4) * 0.55}s`, off = `${-((n * 0.73) % 3)}s`, inward = n % 2 === 0; return (
            <g key={n}>
              <path d={`M${cx} ${cy}L${x} ${y}`} stroke={c} strokeWidth="1" opacity={lit ? 0.7 : 0.22}/>
              {lit && <circle cx={x} cy={y} r="10" fill={c} opacity=".16"/>}
              {open(c) ? <circle cx={x} cy={y} r={lit ? 5.2 : 4.1} fill="var(--peer-hole, var(--bg-surface))" stroke={c} strokeWidth="2.4"/> : <circle cx={x} cy={y} r={lit ? 5.4 : 4.2} fill={c}/>}
              {lit && !still && <circle r="2.5" fill="var(--spark, #fff)"><animate attributeName="cx" values={inward ? `${x};${cx}` : `${cx};${x}`} dur={d} begin={off} repeatCount="indefinite"/><animate attributeName="cy" values={inward ? `${y};${cy}` : `${cy};${y}`} dur={d} begin={off} repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.12;.85;1" dur={d} begin={off} repeatCount="indefinite"/></circle>}
            </g>); })}
          <circle cx={cx} cy={cy} r={me * 1.24} fill="none" stroke="var(--green)" opacity=".3"/>
          <circle cx={cx} cy={cy} r={me} fill="var(--bg-raised)" stroke={connected ? 'var(--green)' : 'var(--red)'} strokeWidth="2.2"/>
          <text x={cx} y={cy + (flat ? 3 : 4)} textAnchor="middle" fontFamily="var(--fd)" fontWeight="700" fontSize={flat ? me * 0.5 : Math.min(12, h * 0.052)} fill="var(--text-1)">{tt('YOU')}</text>
        </svg>
        <div style={{ height: foot, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 5, fontFamily: 'var(--fd)', fontSize: '.55rem', letterSpacing: '.05em', color: 'var(--text-2)' }}>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 16 }}>{[[peersOut, OUT, tt('{n} you called')], [peersIn, IN, tt('{n} called you')]].map(([n, c, t]) => <span key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}><i style={{ width: 9, height: 9, boxSizing: 'border-box', borderRadius: '50%', ...(open(c) ? { border: `2.4px solid ${c}` } : { background: c }) }}/>{t.replace('{n}', n)}</span>)}</div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 18 }}>{lamps.map(([t, c]) => <span key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap', textTransform: 'uppercase' }}><i style={{ width: 6, height: 6, borderRadius: '50%', background: c, boxShadow: `0 0 6px ${c}` }}/>{t}</span>)}</div>
        </div>
      </>}
    </div></div>
  );
}
