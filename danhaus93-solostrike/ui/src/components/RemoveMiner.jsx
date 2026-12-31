// The button on an offline miner that takes it off the list (3.9.63). Gavin had given a Bitaxe a new name, and its old one stood
// on The Crew as a miner that is off: "How about a delete button on the offline miner after its offline?" Left alone, it goes 24
// hours after its last share, as before; and one that was taken off is back with its next share (api/src/removed.js).
import React, { useState } from 'react';
import { word } from '../words.js';
import { careWord } from './MinerCare.jsx';

// care: one that is just being started again is not in the way. name: what the dashboard calls it. big: in the miner's own
// window, in full words and with what happens otherwise. onGone: it was taken off
export default function RemoveMiner({ w, name, care = null, big = false, onGone, tt = word, style }) {
  const [busy, setBusy] = useState(false);
  if (!w || w.status !== 'offline' || /^(?:restarting|hashing again|power is off)/.test(careWord(care, w.name) || '')) return null;
  const go = async (e) => {
    e.stopPropagation();
    if (busy || !window.confirm(tt('Remove {name} from the list?\n\nIt comes back by itself with its next share.').replace('{name}', () => name || w.name))) return;
    setBusy(true);
    let ok = false;
    try {
      const r = await fetch(`/api/miners/remove/${encodeURIComponent(w.name)}`, { method: 'POST' });
      ok = r.ok || r.status === 409;      // 409: it mines again
    } catch (_) { /* no server */ }
    setBusy(false);
    if (!ok) window.alert(tt('Did not work. Try again.')); else if (onGone) onGone();
  };
  const button = <button type="button" data-remove={w.name} className={big ? 'ls-remove big' : 'ls-remove'} disabled={busy} onClick={go} style={style}>{tt(big ? 'Remove from the list' : 'REMOVE')}</button>;
  return !big ? button : (
    <div style={{ marginBottom: '1rem' }}>
      {button}
      <div style={{ fontFamily: 'var(--fm)', fontSize: '0.6rem', color: 'var(--text-2)', marginTop: 6, lineHeight: 1.5, textAlign: 'center' }}>{tt('Left alone, it goes 24 hours after its last share.')}</div>
    </div>
  );
}
