// Listens to the pool and lets it be heard (3.9.51, sounds.js, sound-box.js). App draws it in the dashboard and on the
// wall alike. It shows nothing but a note at night, if they were told to keep quiet then: "what the fuck is going on with
// the sound on both apps?", at half past ten (3.9.56).
// Until its first tap no browser lets a page be heard, and a phone can take the sound away (a call, another app). A note
// said so in 3.9.55. Gavin: "Can we remove the tap anywhere for sound and still make the sound work without having to do
// that?" Any tap will do, and one comes by itself; until then there is a small crossed-out speaker beside the clock (Hushed)
import { useEffect, useRef, useState } from 'react';
import { createEar, heard, loadSounds, quiet, saveSounds, setOf } from '../sounds.js';
import { awake, ready, sound, tapped } from '../sound-box.js';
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
  // the night's note: when the page comes, when it comes back and when the night begins, for a quarter of a minute each
  // time. The speaker: for as long as nothing can be heard
  const [night, setNight] = useState(false);
  useEffect(() => {
    const root = document.documentElement; if (!set.on) return undefined; let from = 0, id = 0, gone = 0, still = quiet(set);
    const look = () => { const past = Date.now() - from, q = quiet(now.current), off = !q && !awake(); setNight(q && past > 900 && past < 14000); root.toggleAttribute('data-hushed', off && past > 900); clearTimeout(id); if (off || (q && past < 14000)) id = setTimeout(look, 300); };
    const again = () => { from = Date.now(); look(); };
    const seen = () => { if (document.visibilityState === 'hidden') gone = Date.now(); else if (gone && Date.now() - gone > 20e3) { gone = 0; again(); } else look(); }, clock = setInterval(() => { const q = quiet(now.current); if (q !== still) again(); still = q; }, 30e3);
    window.addEventListener('ls-mute', look); document.addEventListener('visibilitychange', seen); again();
    return () => { clearTimeout(id); clearInterval(clock); window.removeEventListener('ls-mute', look); document.removeEventListener('visibilitychange', seen); setNight(false); root.removeAttribute('data-hushed'); };
  }, [set.on, set.night]);
  const loud = () => { const s = saveSounds({ night: false }); ready(); sound('back', setOf(document.documentElement.getAttribute('data-theme'), IS_CASH), { vol: s.vol }); };
  return night ? <div className="ls-mute" role="status">🔈 {tt('Quiet until 7 am')}<button type="button" data-loud="" onClick={loud}>{tt('Turn on')}</button></div> : null;
}
// beside the clock, where nothing can be heard until the next tap
export const Hushed = ({ tt = (x) => x }) => <svg className="ls-hushed" role="img" aria-label={tt('Tap anywhere for sound')} viewBox="3 4 19 16"><title>{tt('Tap anywhere for sound')}</title><path d="M4 9.5v5h3.2L12 18.6V5.4L7.2 9.5ZM15.6 9.4l5.2 5.2M20.8 9.4l-5.2 5.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>;
