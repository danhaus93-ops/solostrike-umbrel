// The five steps of LoneStrike Cash's rental card, each 10x harder than the one before it and the last of them a
// block, and how a block plays out: what all its pictures have in common (looks/rental/steps.js), and LoneStrike's Break
// the Block takes the timing from here, too. No React in here. Until 3.9.54 the green look's own Crack the Vault was here.
import { clamp } from '../rental/draw.js';

export const LOCK_COUNT = 5;

// How near a share came to a block, on the ring: 0 at a 100,000th of the
// block's difficulty (or less), 1 at a block. A lock every tenfold.
export function nearBlock(sd, net) {
  if (!(sd > 0) || !(net > 0)) return 0;
  return clamp(1 + Math.log10(sd / net) / LOCK_COUNT, 0, 1);
}
// How many locks a share of this difficulty opens
export function locksOpened(sd, net) {
  if (!(sd > 0) || !(net > 0)) return 0;
  let n = 0;
  for (let j = 0; j < LOCK_COUNT; j++) if (sd >= net / Math.pow(10, LOCK_COUNT - 1 - j)) n++;
  return n;
}
// The difficulty that opens lock j (0 is the first, at the bottom)
export const lockAt = (j, net) => net / Math.pow(10, LOCK_COUNT - 1 - j);

// How a block plays out, in seconds after it lands
export const CRACK = { unlock: 0.5, open: 1.15, bills: 2.05, title: 3.0, shut: 8.8, closed: 9.95, end: 11.9 };
