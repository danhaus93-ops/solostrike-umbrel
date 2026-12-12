// The header's ZMQ badge: what it says, in which colour, for each state.
// 3.8.9: the API works out the state (api/src/zmq-status.js), judging ZMQ
// against Bitcoin Core's best block rather than the clock:
//   live     ZMQ reported a block and nothing newer is overdue
//   waiting  connected, no new block since the app started
//   missed   the node has a newer block that ZMQ never reported
//   error    the ZMQ connection failed and is retrying
//   off      ZMQ isn't set up
export function zmqBadge(z, now = Date.now()) {
  const status = z.status || (z.error ? 'error' : !z.enabled ? 'off' : z.lastBlockHeardAt ? 'live' : 'waiting');
  const at = z.endpoint ? `\n${z.endpoint}` : '';
  const ago = z.lastBlockHeardAt ? `, ${Math.max(0, Math.floor((now - z.lastBlockHeardAt) / 60000))}m ago` : '';
  switch (status) {
    case 'live':
      return { color: 'var(--green)', text: 'ZMQ', title: `ZMQ live: Bitcoin Core reported its latest block over ZMQ${ago}.${at}` };
    case 'waiting':
      return { color: 'var(--amber)', text: 'ZMQ WAITING', title: `ZMQ connected. Waiting for the first new block since the app started; normal after a restart or update.${at}` };
    case 'missed':
      return { color: 'var(--red)', text: 'ZMQ MISSED', title: `Bitcoin Core has block ${z.missedHeight ?? ''} but ZMQ never reported it. The pool still learns of blocks by polling. Check that the node publishes hashblock${z.endpoint ? ' on ' + z.endpoint : ''}.` };
    case 'error':
      return { color: 'var(--red)', text: 'ZMQ ERROR', title: `Can't use Bitcoin Core's ZMQ${z.error ? ': ' + z.error : ''}. Retrying every 10 s; the pool polls for blocks meanwhile.${at}` };
    default:
      return { color: 'var(--text-3)', text: 'ZMQ OFF', title: 'ZMQ isn\'t set up, so the pool learns of new blocks by polling Bitcoin Core (a little slower).' };
  }
}
