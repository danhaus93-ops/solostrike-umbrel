// What the header's ZMQ badge and the system-health panel say about block
// notifications. ZMQ is how Bitcoin Core tells LoneStrike about a new block
// the moment it has one; without it the API still learns of blocks from its
// 15 s getblockchaininfo poll, a little later.
//
// ZMQ is judged against the node's best block from that poll, not against
// the clock: an hour without a block on the network is not a ZMQ problem, but
// a block the node has and ZMQ never reported is.
//
//   off      no ZMQ endpoint is configured
//   error    the ZMQ socket failed (startZmq retries every 10 s)
//   waiting  connected, and no new block has reached the node since then
//   live     ZMQ has reported a block and nothing newer is overdue
//   missed   the node has had a newer block for over MISSED_GRACE_MS that
//            ZMQ never reported
//
// Bitcoin Core publishes hashblock with the hash's bytes reversed into
// display order (zmqpublishnotifier.cpp), so the frame's hex is the same
// string getblockchaininfo returns as bestblockhash.

const MISSED_GRACE_MS = 90 * 1000;

// Called with each poll's bestblockhash. The first tip the app sees is the one
// it started on, so only later changes carry a seenAt.
function noteNodeTip(state, hash, height, now = Date.now()) {
  if (!hash) return;
  const prev = state.zmqTip;
  if (!prev) state.zmqTip = { hash, height, seenAt: null };
  else if (prev.hash !== hash) state.zmqTip = { hash, height, seenAt: now };
}

function zmqStatus(zmq, tip, now = Date.now()) {
  const z = zmq || {};
  if (z.error) return { status: 'error' };
  if (!z.enabled) return { status: 'off' };
  const overdue = tip && tip.hash && tip.seenAt && tip.hash !== z.lastBlockHash
    && (!z.connectedAt || tip.seenAt >= z.connectedAt)
    && now - tip.seenAt > MISSED_GRACE_MS;
  if (overdue) return { status: 'missed', missedHeight: tip.height == null ? null : tip.height };
  return { status: z.lastBlockHeardAt ? 'live' : 'waiting' };
}

// state.zmq as /api/state sends it: the raw fields plus status (and
// missedHeight when a block was missed).
function withZmqStatus(zmq, tip, now = Date.now()) {
  if (!zmq) return zmq;
  return { ...zmq, ...zmqStatus(zmq, tip, now) };
}

module.exports = { MISSED_GRACE_MS, noteNodeTip, zmqStatus, withZmqStatus };
