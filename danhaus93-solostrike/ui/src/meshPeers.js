// The pools the live Pulse mesh draws, yours first.
//
// The mesh renderer (constellation-cube.js) treats pool 0 as yours: it draws
// pool 0 as the gold cube with your miners around it, and Find Me flies to
// it. The census sends its pools sorted by hashrate, so before 3.8.6 the gold
// cube was whichever pool had the most hashrate, showing that pool's miners.
// Your pool now moves to the front. When the census has no entry for you
// (private mode, or before your first broadcast comes back) but has other
// pools, a stand-in with your live miner count takes the gold spot, as the
// flat mesh already does. With no pools at all the list stays empty.
//
// ownWorkers is the count the census itself publishes for you: your miners
// that aren't offline.
export function meshPeers(peers, ownWorkers) {
  const list = Array.isArray(peers) ? peers.filter((p) => p && !p.filtered) : [];
  const i = list.findIndex((p) => p.isOwn);
  if (i > 0) {
    list.unshift(list.splice(i, 1)[0]);
  } else if (i < 0 && list.length > 0) {
    list.unshift({ isOwn: true, pubkey: null, workers: Math.max(0, ownWorkers | 0), standIn: true });
  }
  return list;
}

// Your miners that aren't offline, from the pool state's worker list.
export function onlineWorkerCount(workers) {
  return Array.isArray(workers) ? workers.filter((w) => w && w.status !== 'offline').length : 0;
}
