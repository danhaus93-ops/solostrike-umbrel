// Listens to the pool and lets it be heard (3.9.51, sounds.js, sound-box.js). App draws it in the dashboard and on the
// wall alike. It shows nothing but a note, until the first tap: before that no browser lets a page be heard, and each change
// of theme loads a new page (3.9.55). Gavin: "When swiping pages or changing themes it takes a minute to play again!"
import { useEffect, useRef, useState } from 'react';
import { createEar, heard, loadSounds, setOf } from '../sounds.js';
import { awake, sound, tapped } from '../sound-box.js';
import { onBeatSoon, onCardShare, rentalOnScreen, strength, struckWith } from '../share-beat.js';
import { IS_CASH } from '../coin.js';
import { blockOf } from './block/scene.js';

const TAPS = ['pointerup', 'touchend', 'click', 'keydown'];      // what the browsers take for one
export default function Sounds({ state, connected, party = null, tt = (x) => x }) {
  const [set, put] = useState(loadSounds), ear = useRef(null), late = useRef([]), now = useRef(set); now.current = set;
  useEffect(() => { const again = () => put(loadSounds()); window.addEventListener('ls-sounds', again); window.addEventListener('storage', again); return () => { window.removeEventListener('ls-sounds', again); window.removeEventListener('storage', again); }; }, []);
  useEffect(() => { if (!set.on) return undefined; for (const k of TAPS) document.addEventListener(k, tapped, true); return () => { for (const k of TAPS) document.removeEventListener(k, tapped, true); }; }, [set.on]);
  const letHear = (kind, more) => { const s = now.current; if (heard(kind, s)) sound(kind, setOf(document.documentElement.getAttribute('data-theme'), IS_CASH), { vol: s.vol, ...more }); };
  // 3.9.54: a share, at the very moment it strikes in The Hunt; the better it is, the louder
  const pool = useRef(state); pool.current = state;
  useEffect(() => {
    if (!set.on) return undefined;
    const card = (c, d, at) => { const good = strength({ d }, c.hashrate); letHear('hit', { at, how: c.sound, good, k: 0.36 + 0.5 * good }); }, off = onCardShare(({ d, at }) => { const c = rentalOnScreen(); if (c) card(c, d, at); });
    const stop = onBeatSoon((b) => {
      const s = pool.current || {}, hr = Number(s.hashrate && s.hashrate.current) || 0, hunt = struckWith(), c = rentalOnScreen(), own = c && b.rented.find((x) => x[0] === c.name);
      if (own) card(c, own[2], b.at); else if (!c || hunt) letHear('hit', { at: b.at, how: hunt, k: 0.36 + 0.5 * strength(b, hr) });
      if (b.best && ear.current && ear.current.best(b.d, hr)) letHear('best', { at: b.at + 60 });
    });
    return () => { stop(); off(); };
  }, [set.on]);
  useEffect(() => {
    if (!set.on) { ear.current = null; return; }
    if (!ear.current) ear.current = createEar();
    for (const [kind, after] of ear.current(state, { connected })) { if (!after) letHear(kind); else { const t = setTimeout(() => { late.current = late.current.filter((x) => x !== t); if (kind !== 'best' || (ear.current && ear.current.due())) letHear(kind); }, after); late.current.push(t); } }
  }, [state, connected, set.on]);
  useEffect(() => () => late.current.forEach(clearTimeout), []);
  useEffect(() => { if (party) letHear('block', { good: blockOf() ? 1 : 0 }); }, [party]);      // where the block breaks open on the screen, it is heard, too
  const [mute, setMute] = useState(false);
  useEffect(() => {
    if (!set.on) { setMute(false); return undefined; } const from = Date.now(); let id = 0;
    const look = () => { const past = Date.now() - from, off = !awake(); setMute(off && past > 900 && past < 14000); if (off && past < 14000) id = setTimeout(look, 250); }; look(); return () => clearTimeout(id);
  }, [set.on]);
  return mute ? <div className="ls-mute" role="status">🔈 {tt('Tap anywhere for sound')}</div> : null;
}
