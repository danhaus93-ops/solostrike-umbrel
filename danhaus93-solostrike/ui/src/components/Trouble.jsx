// The line at the top when something keeps the miners from mining (3.9.71): the Bitcoin node doesn't answer or isn't ready
// yet, or the pool itself has stopped (api/src/trouble.js). And, as before, that the node is still catching up; that one ran
// out of a phone's screen, so "Mined blocks may be stale" couldn't be read there, and a computer didn't show it at all.
import React, { useEffect, useRef } from 'react';
import { fmtDurationMs, fmtNum } from '../utils.js';
import { TROUBLE } from '../trouble.js';

export default function Trouble({ state, tt = (x) => x }) {
  const { trouble, sync } = state || {}, [says, then] = (trouble && TROUBLE[trouble.what]) || [], shown = !!(says || (sync && sync.warn)), ref = useRef(null);
  // the alerts that come up at the top (a miner offline, a hot one) stand under it: when the node goes, the miners go with it
  useEffect(() => {
    const el = ref.current, root = document.documentElement.style; if (!shown || !el) return undefined;
    const set = () => root.setProperty('--ls-trouble-room', `calc(${Math.ceil(el.getBoundingClientRect().bottom)}px - env(safe-area-inset-top))`); set();
    // (in the next frame: set while the sizes are told, it moves others that are watched, and Safari calls that an error)
    let next = 0; const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { cancelAnimationFrame(next); next = requestAnimationFrame(set); }); if (ro) { ro.observe(el); if (el.parentElement) ro.observe(el.parentElement); }
    return () => { cancelAnimationFrame(next); if (ro) ro.disconnect(); root.removeProperty('--ls-trouble-room'); };
  }, [shown]);
  if (!shown) return null;
  const behind = Math.max(0, (sync?.headers || 0) - (sync?.blocks || 0));
  const bits = says ? [trouble.sec >= 60 ? fmtDurationMs(trouble.sec * 1000) : ''] : [tt('{p}% verified').replace('{p}', ((sync.progress || 0) * 100).toFixed(2)), behind > 0 ? tt('{n} blocks behind').replace('{n}', fmtNum(behind)) : ''];
  return (
    <div className="ls-trouble" ref={ref} data-trouble={says ? trouble.what : 'syncing'} role="status">
      <b>⚠ {tt(says || 'Bitcoin Core syncing')}</b>
      {bits.filter(Boolean).map((x) => <span key={x} className="n">{x}</span>)}
      <span className="then">{tt(then || 'Mined blocks may be stale')}</span>
    </div>
  );
}
