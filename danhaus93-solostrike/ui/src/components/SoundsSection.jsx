// Settings, Display: the sounds (3.9.51, sounds.js). A tap on each lets you hear it, on or off
import React, { useState } from 'react';
import { KINDS, loadSounds, quiet, saveSounds, setOf } from '../sounds.js';
import { ready, sound } from '../sound-box.js';
import { IS_CASH } from '../coin.js';

const NAMES = { hit: 'A share lands', best: 'New best share', back: 'A miner is back', lost: 'A miner dropped out', pulse: 'A Striker finds a block', block: 'Your own block' };
const SETS = { btc: 'rock and thunder', steam: 'brass and steam', cash: 'coins and a till' };
const IPHONE = /iPhone|iPod|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);      // an iPad says it is a Mac
const BOX = { padding: '0.75rem 0.8rem', background: 'var(--bg-raised)', border: '1px solid var(--border)', marginBottom: '0.9rem', fontFamily: 'var(--fm)', fontSize: '0.7rem', lineHeight: 1.55, color: 'var(--text-2)' };
const ROW = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }, TICK = { width: 18, height: 18, accentColor: 'var(--amber)', flex: 'none' };
export default function SoundsSection({ tt = (x) => x }) {
  const [s, put] = useState(loadSounds), change = (p) => put(saveSounds(p)), set = setOf(document.documentElement.getAttribute('data-theme'), IS_CASH);
  const tryIt = (kind, vol = s.vol) => { ready(); sound(kind, set, { vol }); };
  return (
    <>
      <div style={{ fontFamily: 'var(--fd)', fontSize: '0.62rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--amber)', marginBottom: '0.5rem' }}>▸ {tt('Sounds')}</div>
      <div style={BOX} data-sounds="">
        <div style={ROW}>
          <span style={{ color: 'var(--text-1)' }}>{tt('Each look has a set of its own. This one: {set}.').replace('{set}', tt(SETS[set]))}</span>
          <button type="button" role="switch" aria-checked={s.on} aria-label={tt('Sounds')} data-sounds-on="" onClick={() => { const on = !s.on; change({ on }); if (on) tryIt('back'); }}
            style={{ width: 46, height: 26, borderRadius: 13, background: s.on ? 'var(--amber)' : 'var(--bg-deep)', border: '1px solid var(--border)', position: 'relative', cursor: 'pointer', flexShrink: 0 }}>
            <i style={{ position: 'absolute', top: 2, left: s.on ? 22 : 2, width: 20, height: 20, borderRadius: '50%', background: s.on ? 'var(--on-hot, #000)' : 'var(--text-2)', transition: 'left 0.2s' }}/>
          </button>
        </div>
        <div style={{ margin: '10px 0 6px', borderTop: '1px solid var(--border)' }}>
          {KINDS.map((k) => (
            <div key={k} style={{ ...ROW, borderBottom: '1px solid var(--border)' }}>
              <button type="button" data-hear={k} onClick={() => tryIt(k)} style={{ all: 'unset', flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 9, padding: '9px 0', cursor: 'pointer', color: 'var(--text-1)' }}>
                <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" style={{ flex: 'none' }}><path d="M4 9.5v5h3.2L12 18.6V5.4L7.2 9.5ZM15 9a4.3 4.3 0 0 1 0 6M17.4 6.4a8 8 0 0 1 0 11.2" fill="none" stroke="var(--amber)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>{tt(NAMES[k])}
              </button>
              <input type="checkbox" checked={s[k]} disabled={!s.on} aria-label={tt(NAMES[k])} data-sound={k} onChange={(e) => change({ [k]: e.target.checked })} style={{ ...TICK, opacity: s.on ? 1 : 0.4 }}/>
            </div>
          ))}
        </div>
        <label style={{ ...ROW, padding: '6px 0' }}>
          <span>{tt('Sound volume')}</span>
          <input type="range" min="5" max="100" step="5" value={s.vol} data-volume="" onChange={(e) => change({ vol: Number(e.target.value) })} onPointerUp={() => tryIt('back')} onKeyUp={() => tryIt('back')} style={{ flex: 1, maxWidth: 220, accentColor: 'var(--amber)' }}/>
        </label>
        <label style={{ ...ROW, padding: '4px 0', cursor: 'pointer' }}>
          <span>{tt('Quiet at night, from 10 pm to 7 am. Your own block is still heard.')}{quiet(s) && <b data-quiet="" style={{ display: 'block', color: 'var(--amber)' }}>{tt('Quiet until 7 am')}</b>}</span>
          <input type="checkbox" checked={s.night} data-sounds-night="" onChange={(e) => change({ night: e.target.checked })} style={TICK}/>
        </label>
        <div style={{ marginTop: 6, fontSize: '0.64rem' }}>{tt('Heard while this page is open. After it has loaded, tap it once: no browser lets a page be heard before that.')}{IPHONE && ` ${tt('An iPhone on silent keeps them quiet, too.')}`}</div>
      </div>
    </>
  );
}
