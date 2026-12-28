// v3.9.15: the username a miner needs on LoneStrike Cash.
//
// Cash's pool (asicseer-pool in solo mode) only takes a miner whose username
// starts with a BCH address, and it pays a found block to that address: a
// username without one is turned away, so the miner never shows up. LoneStrike
// (BTC) wants a Bitcoin address there in the same way; this is Cash's part.

import { ownName } from './workerName.js';

// An address on its own: CashAddr (with or without its prefix), bech32 or
// base58. A username like this has no worker name to keep.
const CASHADDR_OR_BECH32 = /^(?:(?:bitcoincash|bchtest|bchreg):)?[qp][02-9ac-hj-np-z]{40,}$|^(?:bc1|tb1|bcrt1)[02-9ac-hj-np-z]{25,}$/i;
const BASE58 = /^[13mn2][1-9A-HJ-NP-Za-km-z]{25,34}$/;
const addressAlone = (s) => CASHADDR_OR_BECH32.test(s) || BASE58.test(s);

// The worker name in a username: what follows the first dot (or underscore
// after an address), or the whole name when it has none and isn't an address.
export function workerPart(username) {
  const own = ownName(String(username || '').trim()).trim();
  return addressAlone(own) ? '' : own;
}

// The payout address, a dot, then the worker name from the miner's current
// username, else from its name in The Crew, else "worker".
export function cashMinerUser(payoutAddress, currentUser, minerName) {
  const worker = workerPart(currentUser) || workerPart(minerName) || 'worker';
  return `${String(payoutAddress || '').trim()}.${worker}`;
}
