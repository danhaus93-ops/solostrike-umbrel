// What keeps the miners from mining, for the top of the screen (3.9.71). Until then MINING stood there in green while the
// Bitcoin node had been gone for an hour, or the pool itself had stopped; only the node's own card said OFFLINE.

// one look that failed is no trouble yet: a node can be busy for some seconds, and after an update both take a moment
const NODE_AFTER = 90e3, POOL_AFTER = 90e3;

// -> null or { what: 'node' (doesn't answer) | 'starting' (says it isn't ready yet) | 'pool' (the engine has stopped), sec }
function troubleOf(state, now = Date.now()) {
  if (!state || !state.payoutAddress) return null;                // the pool only starts with one
  const gone = state.nodeFailingSince;
  if (gone && now - gone > NODE_AFTER) return { what: state.nodeStarting ? 'starting' : 'node', sec: Math.round((now - gone) / 1000) };
  const pool = state.pool || {};
  if (pool.stale && now - (state.startedAt || now) > POOL_AFTER) return { what: 'pool', sec: Number(pool.statusAgeSec) || 0 };
  return null;
}

// A node that still has far to go tells how hard its old blocks were: two miners had a chance of 80% this year, and the
// difficulty was about to fall by 75%. Until it has nearly caught up, the difficulty is not known.
const FAR = 288;                                                  // blocks: two days
const farBehind = (sync) => !!sync && ((Number(sync.headers) || 0) - (Number(sync.blocks) || 0) > FAR || (Number(sync.progress) > 0 && Number(sync.progress) < 0.99));

module.exports = { troubleOf, farBehind };
