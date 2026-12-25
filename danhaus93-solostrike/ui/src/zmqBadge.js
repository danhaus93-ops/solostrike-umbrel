// The header's ZMQ badge: what it says, in which colour, for each state.
// 3.8.9: the API works out the state (api/src/zmq-status.js), judging ZMQ
// against Bitcoin Core's best block rather than the clock:
//   live     ZMQ reported a block and nothing newer is overdue
//   waiting  connected, no new block since the app started
//   missed   the node has a newer block that ZMQ never reported
//   error    the ZMQ connection failed and is retrying
//   off      ZMQ isn't set up
import { word } from './words.js';

export function zmqBadge(z, now = Date.now()) {
  const status = z.status || (z.error ? 'error' : !z.enabled ? 'off' : z.lastBlockHeardAt ? 'live' : 'waiting');
  const at = z.endpoint ? `\n${z.endpoint}` : '';
  switch (status) {
    case 'live':
      return { color: 'var(--green)', text: 'ZMQ', title: (z.lastBlockHeardAt ? word('ZMQ works: Bitcoin Core reported its latest block over it, {t} ago.', { t: `${Math.max(0, Math.floor((now - z.lastBlockHeardAt) / 60000))}m` }) : word('ZMQ works: Bitcoin Core reported its latest block over it.')) + at };
    case 'waiting':
      return { color: 'var(--amber)', text: word('ZMQ WAITING'), title: word('ZMQ is connected and waits for the first new block since the app started. That is normal after a restart or an update.') + at };
    case 'missed':
      return { color: 'var(--red)', text: word('ZMQ MISSED'), title: word('Bitcoin Core has block {n}, but ZMQ never reported it. The pool still finds new blocks by asking. Check that your node sends hashblock over ZMQ.', { n: z.missedHeight ?? '' }) + at };
    case 'error':
      return { color: 'var(--red)', text: word('ZMQ ERROR'), title: word('Bitcoin Core’s ZMQ does not work. LoneStrike tries again every 10 s and asks for new blocks meanwhile.') + (z.error ? ` (${z.error})` : '') + at };
    default:
      return { color: 'var(--text-3)', text: word('ZMQ OFF'), title: word('ZMQ isn’t set up, so the pool asks Bitcoin Core for new blocks every moment (a little slower).') };
  }
}
