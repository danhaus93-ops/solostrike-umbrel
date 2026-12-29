'use strict';
// LoneStrike Cash's blocks, in the shared dashboard's shape.
//
// Cash's engine service (umbrel-bch-apps) finds and records our blocks: the
// chain scan for coinbases that pay the pool or SV2 address, asicseer's own
// solve files, the SV2 bridge's records, and each block's effort. It is the
// one writer of that record (pool/config/blocks.json); the shared API only
// reads it through cash/engine-bridge.js, so two processes never write it.

// One Cash block record -> the shared block shape.
function toSharedBlock(b) {
  const t = (Number(b.time) || 0) * 1000;
  return {
    hash: b.hash || null,
    height: b.height,
    timestamp: t, ts: t,
    miner: 'LoneStrike Cash', minerAlias: null,
    // 3.9.31: Cash 1.5.19's engine also names the miner that found an SV2 block
    finder: b.finder || (b.worker && b.worker !== 'SV2' ? b.worker : null),
    protocol: b.worker === 'SV2' || b.source === 'sv2-bridge' ? 'sv2' : 'sv1',
    difficulty: Number(b.netdiff) || null,
    reward: b.reward ? b.reward / 1e8 : null,
    rewardSource: b.reward ? 'coinbase' : null,
    verified: b.hash ? true : null,
    shareDiff: Number(b.solveDiff) || Number(b.best) || null,
    sharesThisRound: null,
    effortPct: b.effort != null ? Number(b.effort) : null,
    effortSource: b.effortSrc || null,
    external: !!b.external,
    state: b.state || null,
  };
}

// 3.9.62: a block of yours that another one beat to its height (the engine calls it orphaned) paid nothing. It was still counted
// under STRIKES and stood in Solo Strikes as found. Now it stands there as lost, as it does in LoneStrike, and everything that
// counts your blocks counts the others. ack: it is told quietly, without the red message on top.
function keptAndLost(list) {
  const kept = [], lost = [];
  for (const b of list) {
    if (b.state !== 'orphaned') { kept.push(toSharedBlock(b)); continue; }
    const s = toSharedBlock(b);
    lost.push({ id: `orphaned:${s.hash || s.height}`, ts: s.ts, ack: true, kind: 'orphaned', height: s.height, hash: s.hash, finder: s.finder,
      reason: '', title: `Block ${Number(s.height).toLocaleString('en-US')} lost the race`, message: '' });
  }
  return { kept, lost };
}

// New local blocks since the last look: what gets a celebration and a
// webhook. The first look after a start only remembers what's there, except
// a block from the last 90 seconds (an update moments after a solve).
function createBlockAnnouncer() {
  let seen = null;
  const key = (b) => b.hash || ('h' + b.height);
  return function newBlocks(list, nowS = Math.floor(Date.now() / 1000)) {
    if (seen === null) seen = new Set(list.filter((b) => nowS - (Number(b.time) || 0) >= 90).map(key));
    const out = [];
    for (const b of list) {
      const k = key(b);
      if (seen.has(k)) continue;
      seen.add(k);
      if (!b.external) out.push(b);   // paid us, found elsewhere: no party
    }
    return out;
  };
}

module.exports = { toSharedBlock, keptAndLost, createBlockAnnouncer };
