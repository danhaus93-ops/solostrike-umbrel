'use strict';
// Does somebody else take a miner's shares? (3.9.64)
//
// A miner that sends nothing here may hang, or its owner has pointed it at another pool for a while. Its list of pools and
// its username don't tell the two apart: solo miners use the same payout address everywhere. But it counts the shares that
// were accepted, by whatever pool, and on one that hangs that number stands still. So once a minute, when it is read:
//   n    the number, and at: when that was
//   odd  how often in a row it has gone up while no share came in here, and from: when that began
// Twice is enough to know. Once is not: this pool's own log can be a moment behind.
function countShares(c, n, now, last) {
  if (!Number.isFinite(n)) return c || null;
  if (!c || !Number.isFinite(c.at) || last == null) return { n, at: now, odd: 0, from: now };      // null: nobody knows when the last one came in here
  const up = n > c.n || (n < c.n && n > 0), seen = last > (c.odd ? c.from : c.at);
  if (seen) return { n, at: now, odd: 0, from: now };
  return up ? { n, at: now, odd: (c.odd || 0) + 1, from: c.odd ? c.from : c.at } : { ...c, n, at: now };
}
const takenElsewhere = (c) => !!(c && c.odd >= 2);

module.exports = { countShares, takenElsewhere };
