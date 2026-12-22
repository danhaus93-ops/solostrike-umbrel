// Which workers are rented hashrate (bought on a marketplace such as Braiins
// Hashpower or NiceHash) rather than the user's own miners. The Strike Force
// card shows an online one, and App.jsx pins that card to the front while one
// is hashing. api/src/rental.js applies the same rule to keep a rental's
// per-share history; tests/api/test_rental.js checks that the two agree.
//
// 3.9.32: a rental can come in on any port, V1 or V2. It is one if
// - its worker name has a rental tag (".braiins", ".nicehash", ".rental",
//   ".hashpower" or ".mrr"), or its software says NiceHash. The engine starts
//   these at the rental port's difficulty wherever they connect; or
// - it mines at 1 PH/s or more, which is Braiins Hashpower's smallest order,
//   and above any single home miner; or
// - it comes in on the high-difficulty rental port (4334, anything above 4000),
//   as every V1 rental did until 3.9.31. Owned miners use 3333/3334, and
//   NiceHash often sends an empty user-agent, so there the port alone says so.

export const RENTAL_PORT_MIN = 4000;
export const RENTAL_NAME = /\.braiins|\.hashpower|\.nicehash|\.rental|\.mrr/i;
export const RENTAL_MIN_HASHRATE = 1e15; // H/s

export function isRentalWorker(w) {
  if (!w || w.status === 'offline') return false;
  const se = w.shareEvents || {};
  if (se.port && se.port > RENTAL_PORT_MIN) return true;
  if (typeof w.name === 'string' && RENTAL_NAME.test(w.name)) return true;
  if (typeof w.userAgent === 'string' && /nicehash/i.test(w.userAgent)) return true;
  return typeof w.hashrate === 'number' && w.hashrate >= RENTAL_MIN_HASHRATE;
}
