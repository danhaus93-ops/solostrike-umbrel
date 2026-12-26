// The trophy room (3.9.51): twelve milestones. The pool keeps which were reached and when
// (api/src/trophies.js); this has their names, the words on their plates, and how far it is to the
// next one. Kept apart from the card (components/cards/TrophyCard.jsx) so the tests can run it.
import { IS_CASH } from './coin.js';
import { fmtDiff, fmtNum, ltr } from './components/cards/num.js';
import { fmtHashes } from './year-review.js';

export const IDS = ['pick', 'bronze', 'silver', 'gold', 'grand', 'bolt', 'medal', 'lantern', 'shield', 'crown', 'target', 'block'];
const G = 1e9, DAY = 86400e3, GRAND = IS_CASH ? 500 * G : 1000 * G;
export const STEP = { bronze: G, silver: 10 * G, gold: 100 * G, grand: GRAND };
const D = { bronze: '1 G', silver: '10 G', gold: '100 G', grand: IS_CASH ? '500 G' : '1 T' };
const word = (x) => x;

// what it is for: the API says the same in its message (say-words.js, SHARED)
export function trophyName(id, tt = word) {
  if (D[id]) return tt('{d} share').replace('{d}', ltr(D[id]));
  return id === 'bolt' ? tt('{h} of work').replace('{h}', ltr('1 ZH'))
    : tt({ pick: 'First share', medal: '100 days', lantern: 'A full year', shield: 'Crew of five', crown: 'Luckiest Striker', target: 'First rental', block: 'Your block' }[id] || '');
}
// the word on its plate
export function plate(id, tt = word) {
  if (D[id]) return ltr(D[id]);
  if (id === 'medal' || id === 'lantern') return tt('{n} DAYS').replace('{n}', id === 'medal' ? 100 : 365);
  return id === 'bolt' ? ltr('1 ZH') : tt({ pick: '1st SHARE', shield: 'CREW', crown: 'LUCKY', target: 'RENTAL', block: 'BLOCK' }[id] || '');
}

// How far it is: { p: 0..1, text }. now: what the pool measures by ({ best, work, first, crew })
export function progress(id, now, tt = word, at = Date.now()) {
  const n = now || {}, of = (a, b, x, y) => ({ p: b > 0 ? Math.max(0, Math.min(1, a / b)) : 0, text: tt('{n} of {m}').replace('{n}', x).replace('{m}', y) });
  const days = n.first > 0 ? Math.max(0, Math.floor((at - n.first) / DAY)) : 0;
  if (STEP[id]) return of(n.best || 0, STEP[id], fmtDiff(n.best || 0), ltr(D[id]));
  switch (id) {
    case 'bolt': return of(n.work || 0, 1e21, ltr(fmtHashes(n.work || 0)), ltr('1 ZH'));
    case 'medal': return of(days, 100, fmtNum(days), '100');
    case 'lantern': return of(days, 365, fmtNum(days), '365');
    case 'shield': return of(n.crew || 0, 5, fmtNum(n.crew || 0), '5');
    case 'crown': return { p: 0, text: tt('win a week') };
    case 'block': return { p: 0, text: tt('the big one') };
    default: return { p: 0, text: tt('not yet') };
  }
}

// The shelf: every trophy in its place, with whether it was reached
export function shelf(state, tt = word, at = Date.now()) {
  const got = (state && state.got) || {}, now = state && state.now;
  return IDS.map((id) => {
    const g = got[id];
    return { id, name: trophyName(id, tt), plate: plate(id, tt), got: !!g, at: (g && g.at) || null, by: !!(g && g.by), early: !!(g && g.early), who: (g && g.who) || null, n: (g && g.n) || 1, ...(g ? null : progress(id, now, tt, at)) };
  });
}

// ── what this browser has seen: { id: n } ─────────────────────────────────────
const KEY = 'ls_trophies_seen_v1', NEW_FOR = 30 * DAY;
export function loadSeen() { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && typeof o === 'object' ? o : null; } catch (_) { return null; } }
const write = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (_) { /* full, or private */ } };
const counts = (state) => Object.fromEntries(Object.entries((state && state.got) || {}).map(([id, g]) => [id, (g && g.n) || 1]));
export const saveSeen = (state) => write(counts(state));
export const markSeen = (state, ids) => { const all = counts(state); write({ ...(loadSeen() || {}), ...Object.fromEntries(ids.filter((id) => all[id]).map((id) => [id, all[id]])) }); };
// Those reached since this browser looked last, the newest first. A browser that never looked: what was reached before
// there was a trophy room says nothing, and the rest only while it is news
export function unseen(state, seen = loadSeen(), at = Date.now()) {
  return Object.entries((state && state.got) || {})
    .filter(([id, g]) => IDS.includes(id) && g && !g.early && g.at > 0 && at - g.at < NEW_FOR && (!seen || (seen[id] || 0) < (g.n || 1)))
    .sort((a, b) => b[1].at - a[1].at || IDS.indexOf(b[0]) - IDS.indexOf(a[0])).map(([id]) => id);
}
