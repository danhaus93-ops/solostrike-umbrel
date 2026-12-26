// Listens to the pool and lets it be heard (3.9.51, sounds.js, sound-box.js). It shows nothing. App draws it
// in the dashboard and on the wall alike.
import { useEffect, useRef, useState } from 'react';
import { createEar, heard, loadSounds, setOf } from '../sounds.js';
import { sound, tapped } from '../sound-box.js';
import { IS_CASH } from '../coin.js';

const TAPS = ['pointerup', 'touchend', 'click', 'keydown'];      // what the browsers take for one
export default function Sounds({ state, connected, party = null }) {
  const [set, put] = useState(loadSounds), ear = useRef(null), late = useRef([]), now = useRef(set); now.current = set;
  useEffect(() => { const again = () => put(loadSounds()); window.addEventListener('ls-sounds', again); window.addEventListener('storage', again); return () => { window.removeEventListener('ls-sounds', again); window.removeEventListener('storage', again); }; }, []);
  useEffect(() => { if (!set.on) return undefined; for (const k of TAPS) document.addEventListener(k, tapped, true); return () => { for (const k of TAPS) document.removeEventListener(k, tapped, true); }; }, [set.on]);
  const letHear = (kind) => { const s = now.current; if (heard(kind, s)) sound(kind, setOf(document.documentElement.getAttribute('data-theme'), IS_CASH), { vol: s.vol, soft: kind === 'hit' }); };
  useEffect(() => {
    if (!set.on) { ear.current = null; return; }
    if (!ear.current) ear.current = createEar();
    for (const [kind, after] of ear.current(state, { connected })) { if (!after) letHear(kind); else { const t = setTimeout(() => { late.current = late.current.filter((x) => x !== t); letHear(kind); }, after); late.current.push(t); } }
  }, [state, connected, set.on]);
  useEffect(() => () => late.current.forEach(clearTimeout), []);
  useEffect(() => { if (party) letHear('block'); }, [party]);
  return null;
}
