// The numbers on LoneStrike Cash's "Crack the Vault" card (3.9.31): the rental
// cards' own (rental/numbers.js), and how many locks the best try has opened.
import { locksOpened, LOCK_COUNT } from './scene.js';
import { rentalStats } from '../rental/numbers.js';

export * from '../rental/numbers.js';

export function vaultStats(o) {
  const s = rentalStats(o), best = ((o.rental.vault && o.rental.vault.top) || [])[0];
  return { ...s, cracked: s.found, locks: Math.min(locksOpened(best, o.net > 0 ? o.net : 0), LOCK_COUNT - 1) };   // the last one opens on a block, not on a share
}
