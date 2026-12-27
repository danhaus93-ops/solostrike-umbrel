// The Luckiest Striker race (3.9.51): the order this week, from what every pool on Pulse says of its
// own week (api/src/week-luck.js). Kept apart from the card (components/cards/RaceCard.jsx) so the
// tests can run it.
import { themeBadge } from './themeBadge.js';
import { ltr } from './components/cards/num.js';

const DAY = 86400e3, WEEK = 7 * DAY, MONDAY = Date.UTC(1970, 0, 5);
export const RACERS = 3;                                  // fewer is no race
export const handle = (pubkey) => `striker-${String(pubkey || '????').slice(0, 4)}`;
// what a pool is called to everybody: the name it reserved, else its short key
export const poolName = (p) => (p && p.aliasState === 'verified' && p.alias ? p.alias : handle(p && (p.pubkey || p.id)));

// The number a calendar gives that week (ISO 8601); w: weeks since the first Monday of 1970
export function calendarWeek(w) {
  const monday = MONDAY + w * WEEK, y = new Date(monday + 3 * DAY).getUTCFullYear(), jan4 = Date.UTC(y, 0, 4), first = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY;
  return Math.round((monday - first) / WEEK) + 1;
}
export const fmtLuck = (l) => (!(l >= 0) ? '—' : ltr(`${l >= 100 ? Math.round(l).toLocaleString('en-US') : l >= 10 ? l.toFixed(0) : l.toFixed(1)}×`));

// → { list, own, racing, ends, last }. own: this pool's own week, wherever it stands (null: it has none yet)
export function race(ns, mine, ownTheme) {
  const peers = Array.isArray(ns && ns.peers) ? ns.peers : [], row = (p, week) => ({ key: p.pubkey || 'you', own: !!p.isOwn, name: p.isOwn ? null : poolName(p), rf: p.rf || null, loc: p.loc || null, coin: (themeBadge(p, ownTheme) || {}).coin, hashrate: p.hashrate || 0, luck: week.luck, best: week.best, h: week.h, in: !!week.in });
  const me = mine && mine.luck > 0 ? mine : null, rows = peers.filter((p) => p && !p.filtered && !p.isOwn && p.week && p.week.luck > 0).map((p) => row(p, p.week));
  const own = peers.find((p) => p && p.isOwn); if (me && ns && ns.enabled) rows.push(row({ ...(own || {}), pubkey: (own && own.pubkey) || 'you', isOwn: true }, me));
  const list = rows.filter((r) => r.in).sort((a, b) => b.luck - a.luck || (a.key < b.key ? -1 : 1)), last = ns && ns.race && ns.race.last;
  return { list, own: me, inIt: list.some((r) => r.own), racing: list.length >= RACERS, ends: (ns && ns.race && ns.race.ends) || (mine && mine.ends) || null, last: last && Array.isArray(last.top) && last.top[0] && last.top[0].luck > 0 ? { ...last, winner: last.top[0] } : null };
}
// the time that is left: ['5d 13h'] in the app's short way
export function left(ends, now = Date.now()) {
  const m = Math.max(0, Math.floor((ends - now) / 60e3)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
}
// is that pool last week's winner?
export const wonLast = (ns, p) => { const l = ns && ns.race && ns.race.last, w = l && Array.isArray(l.top) && l.top[0]; return !!w && !!p && (p.isOwn ? w.id === 'you' : w.id === p.pubkey); };
