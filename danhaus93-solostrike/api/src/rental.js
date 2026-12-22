// Which workers are rented hashrate (bought on a marketplace such as Braiins
// Hashpower or NiceHash) rather than the user's own miners. The Strike Force
// card shows these, and the share watcher keeps their per-share history for
// its histogram. ui/src/rental.js applies the same rule in the dashboard;
// tests/api/test_rental.js checks that the two agree.
//
// 3.9.32: a rental can come in on any port, V1 or V2. It is one if
// - its worker name has a rental tag (".braiins", ".nicehash", ".rental",
//   ".hashpower" or ".mrr"), or its software says NiceHash. The engine starts
//   these at the rental port's difficulty wherever they connect, by the same
//   tags (lonestrike-ckpool: rental-difficulty.patch); or
// - it mines at 1 PH/s or more, which is Braiins Hashpower's smallest order,
//   and above any single home miner; or
// - it comes in on the high-difficulty rental port (4334, anything above 4000):
//   the way every V1 rental did until 3.9.31, and pools saved on a marketplace
//   still do. Owned miners use 3333/3334, and NiceHash often sends no name of
//   its own, so there the port alone says so.

const RENTAL_PORT_MIN = 4000;
const RENTAL_NAME = /\.braiins|\.hashpower|\.nicehash|\.rental|\.mrr/i;
const RENTAL_MIN_HASHRATE = 1e15; // H/s

function isRental({ port, name, hashrate, agent } = {}) {
  if (port && port > RENTAL_PORT_MIN) return true;
  if (typeof name === 'string' && RENTAL_NAME.test(name)) return true;
  if (typeof agent === 'string' && /nicehash/i.test(agent)) return true;
  return typeof hashrate === 'number' && hashrate >= RENTAL_MIN_HASHRATE;
}

module.exports = { isRental, RENTAL_NAME, RENTAL_PORT_MIN, RENTAL_MIN_HASHRATE };
