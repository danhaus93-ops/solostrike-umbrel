// The pool's state as it comes in (hooks/usePool.js), without empty entries in its lists (3.9.53). The API has never sent
// one, but a card that draws a list falls over an empty entry in it, and for one among the miners the whole page did: if it
// ever comes to that, the rest should still show.
const LISTS = ['workers', 'blocks', 'netBlocks', 'topFinders', 'soloSeen', 'rentals', 'blockIssues', 'outages'];
const INSIDE = [['networkStats', ['peers', 'benchmarks', 'hashrateHistory']], ['snapshots', ['closestCalls', 'bestTrend', 'daily', 'blockEffort']], ['hashrate', ['history', 'week']], ['shares', ['spsHistory', 'bestHistory']], ['pool', ['workersHistory']]];
const full = (l) => (Array.isArray(l) && l.some((x) => x == null) ? l.filter((x) => x != null) : l);
export function tidy(s) {
  if (!s || typeof s !== 'object') return s;
  for (const k of LISTS) if (Array.isArray(s[k])) s[k] = full(s[k]);
  if (Array.isArray(s.rentals) && s.rentals.some((r) => !r.vault)) s.rentals = s.rentals.filter((r) => r.vault);      // (its card is drawn from that)
  if (Array.isArray(s.workers)) for (const w of s.workers) if (Array.isArray(w.statusHistory)) w.statusHistory = full(w.statusHistory);
  if (Array.isArray(s.rentals)) for (const r of s.rentals) { if (Array.isArray(r.tries)) r.tries = full(r.tries); if (Array.isArray(r.blocks)) r.blocks = full(r.blocks); if (Array.isArray(r.vault.top)) r.vault.top = full(r.vault.top); }
  for (const [of, keys] of INSIDE) if (s[of] && typeof s[of] === 'object') for (const k of keys) if (Array.isArray(s[of][k])) s[of][k] = full(s[of][k]);
  const got = s.trophies && s.trophies.got; if (got && typeof got === 'object') for (const k of Object.keys(got)) if (!got[k]) delete got[k];
  return s;
}
