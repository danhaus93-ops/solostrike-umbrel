// Which workers are rented hashrate (bought on a marketplace such as Braiins
// Hashpower or NiceHash) rather than the user's own miners. The Strike Force
// card shows an online one, and App.jsx pins that card to the front while one
// is hashing. api/src/rental.js applies the same rule to keep a rental's
// per-share history; tests/api/test_rental.js checks that the two agree.
//
// - Stratum V1: shares that arrive on the high-difficulty rental port (4334,
//   anything above 4000). Owned miners use 3333/3334, and NiceHash often
//   sends an empty user-agent, so the port alone says a rental is in.
// - Stratum V2: one port serves every miner, so a rental is told apart by its
//   worker name (".braiins", ".hashpower" or ".rental", the names miner
//   detection labels "Braiins Rental") or by a hashrate of 1 PH/s or more.
//   That is Braiins Hashpower's smallest order, and above any single home
//   miner.

export const RENTAL_PORT_MIN = 4000;
export const RENTAL_NAME = /\.braiins|\.hashpower|\.rental/i;
export const SV2_RENTAL_MIN_HASHRATE = 1e15; // H/s

export function isRentalWorker(w) {
  if (!w || w.status === 'offline') return false;
  const se = w.shareEvents || {};
  if (se.port && se.port > RENTAL_PORT_MIN) return true;
  if (se.protocol !== 'sv2') return false;
  if (typeof w.name === 'string' && RENTAL_NAME.test(w.name)) return true;
  return typeof w.hashrate === 'number' && w.hashrate >= SV2_RENTAL_MIN_HASHRATE;
}
