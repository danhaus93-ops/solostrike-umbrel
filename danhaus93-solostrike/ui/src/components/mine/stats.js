// The numbers on LoneStrike's "Strike Gold" card (3.9.32): the rental cards' own
// (rental/numbers.js), how many rock layers the best share got through, and the
// chances said the way they read at Bitcoin's difficulty: "1 in 656".
import { layersDown, LAYER_COUNT } from './scene.js';
import { rentalStats, pct } from '../rental/numbers.js';

export * from '../rental/numbers.js';

// 1 in how many: "2,538", "15.8K", "1.7M"; null when a percentage says it better
export function short1in(p) {
  if (!(p > 0)) return null;
  const n = 1 / p;
  if (n < 19.5) return null;                                   // over 5%
  for (const [m, u] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M']]) if (n >= m * 0.9995) return (n / m).toFixed(n / m >= 99.95 ? 0 : 1) + u;
  if (n >= 9999.5) return (n / 1e3).toFixed(n >= 99950 ? 0 : 1) + 'K';
  return Math.round(n).toLocaleString('en-US');
}

export function mineStats(o) {
  const s = rentalStats({ ...o, years: 500 }), best = ((o.rental.vault && o.rental.vault.top) || [])[0];
  const odds = (p) => ({ oneIn: short1in(p), pct: p > 0 ? pct(p) : '–' });
  // the last layer is the last one: the gold under it is a block's
  return { ...s, layers: Math.min(layersDown(best, o.net > 0 ? o.net : 0), LAYER_COUNT), chances: [odds(s.soFar), odds(s.inHour), odds(s.inDay)] };
}
