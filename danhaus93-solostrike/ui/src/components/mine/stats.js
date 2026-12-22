// The numbers on LoneStrike's "Strike Gold" card (3.9.32): the rental cards' own
// (rental/numbers.js), and how many rock layers the best share got through.
import { layersDown, LAYER_COUNT } from './scene.js';
import { rentalStats } from '../rental/numbers.js';

export * from '../rental/numbers.js';

export function mineStats(o) {
  const s = rentalStats({ ...o, years: 500 }), best = ((o.rental.vault && o.rental.vault.top) || [])[0];
  // the last layer is the last one: the gold under it is a block's
  return { ...s, layers: Math.min(layersDown(best, o.net > 0 ? o.net : 0), LAYER_COUNT) };
}
