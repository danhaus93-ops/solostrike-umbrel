// Settings, Display: wall mode (3.9.51, WallMode.jsx)
import React, { useState } from 'react';
import { ADDRESS, EVERY, loadWall, saveWall } from '../wall.js';

const S = { padding: '0.75rem 0.8rem', background: 'var(--bg-raised)', border: '1px solid var(--border)', marginBottom: '0.9rem', fontFamily: 'var(--fm)', fontSize: '0.7rem', lineHeight: 1.55, color: 'var(--text-2)' };
export default function WallSection({ onStart, tt = (x) => x }) {
  const [set, put] = useState(loadWall), change = (p) => put(saveWall(p));
  return (
    <>
      <div style={{ fontFamily: 'var(--fd)', fontSize: '0.62rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--amber)', marginBottom: '0.5rem' }}>▸ {tt('Wall mode')}</div>
      <div style={S} data-wall-settings="">
        <div style={{ color: 'var(--text-1)' }}>{tt('An old tablet becomes the pool’s own screen: one big picture after the other, by itself.')}</div>
        <button type="button" data-wall-start="" onClick={onStart} style={{ width: '100%', margin: '0.7rem 0', padding: '0.65rem', background: 'var(--amber)', color: 'var(--on-hot, #000)', border: 'none', fontFamily: 'var(--fd)', fontWeight: 700, fontSize: '0.7rem', letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer' }}>{tt('Start wall mode')}</button>
        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '4px 0' }}>
          <span>{tt('Next picture after')}</span>
          <select value={set.every} onChange={(e) => change({ every: Number(e.target.value) })} data-wall-every="" style={{ background: 'var(--bg-deep)', color: 'var(--text-1)', border: '1px solid var(--border)', padding: '6px 8px', fontFamily: 'var(--fm)', fontSize: '0.72rem' }}>
            {EVERY.map((n) => <option key={n} value={n}>{tt('{n} seconds').replace('{n}', n)}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '4px 0', cursor: 'pointer' }}>
          <span>{tt('Dark at night, from 10 pm to 7 am')}</span>
          <input type="checkbox" checked={set.night} onChange={(e) => change({ night: e.target.checked })} data-wall-night="" style={{ width: 18, height: 18, accentColor: 'var(--amber)', flex: 'none' }}/>
        </label>
        <div style={{ marginTop: 6, fontSize: '0.64rem' }}>{tt('If the screen goes dark by itself, switch Auto-Lock off in the tablet’s own settings. To open it like this at once, add {x} to the address.').split('{x}').map((t, i) => <React.Fragment key={i}>{i > 0 && <b dir="ltr" style={{ color: 'var(--text-1)', display: 'inline-block' }}>{ADDRESS}</b>}{t}</React.Fragment>)}</div>
      </div>
    </>
  );
}
