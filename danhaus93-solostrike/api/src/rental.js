// Which workers are rented hashrate (bought on a marketplace such as Braiins
// Hashpower or NiceHash) rather than the user's own miners. The Strike Force
// card shows these, and the share watcher keeps their per-share history for
// its histogram. ui/src/rental.js applies the same rule in the dashboard;
// tests/api/test_rental.js checks that the two agree.
//
// - Stratum V1: shares that arrive on the high-difficulty rental port (4334,
//   anything above 4000). Owned miners use 3333/3334, so the port alone says
//   a rental is in.
// - Stratum V2: one port serves every miner, so a rental is told apart by its
//   worker name (".braiins", ".hashpower" or ".rental", the names miner
//   detection already labels "Braiins Rental") or by a hashrate of 1 PH/s or
//   more. That is Braiins Hashpower's smallest order, and above any single
//   home miner.

const RENTAL_PORT_MIN = 4000;
const RENTAL_NAME = /\.braiins|\.hashpower|\.rental/i;
const SV2_RENTAL_MIN_HASHRATE = 1e15; // H/s

function isRental({ port, protocol, name, hashrate } = {}) {
  if (port && port > RENTAL_PORT_MIN) return true;
  if (protocol !== 'sv2') return false;
  if (typeof name === 'string' && RENTAL_NAME.test(name)) return true;
  return typeof hashrate === 'number' && hashrate >= SV2_RENTAL_MIN_HASHRATE;
}

module.exports = { isRental, RENTAL_NAME, RENTAL_PORT_MIN, SV2_RENTAL_MIN_HASHRATE };
