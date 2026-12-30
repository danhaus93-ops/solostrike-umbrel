'use strict';
// LoneStrike Cash's blocks, in the shared dashboard's shape.
//
// Cash's engine service (umbrel-bch-apps) finds and records our blocks: the
// chain scan for coinbases that pay the pool or SV2 address, asicseer's own
// solve files, the SV2 bridge's records, and each block's effort. It is the
// one writer of that record (pool/config/blocks.json); the shared API only
// reads it through cash/engine-bridge.js, so two processes never write it.

const { issueText } = require('../block-watcher');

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
// under STRIKES and stood in Solo Strikes as found. Now it is lost, as in LoneStrike: a message on top until you dismiss it, a
// webhook, and a line of its own in Solo Strikes; everything that counts your blocks counts the others.
// before: state.blockIssues, which knows what was dismissed. fresh: those to tell of now; one from days ago is only listed.
//
// 3.9.63: and a block that paid your address, but was found on another pool (the engine calls it external), is apart as well.
// It had no party and no trophy, and still counted under STRIKES, stood in Solo Strikes as yours, and went out to Pulse as
// your strike. signed: whether the block itself says LoneStrike (strike-check.js): then your other LoneStrike found it.
const DAY = 86400000;
function keptAndLost(list, before, now = Date.now(), signed = () => undefined) {
  const known = new Map((before || []).filter(Boolean).map((i) => [i.id, i])), kept = [], lost = [], fresh = [], elsewhere = [];
  for (const b of list) {
    const s = toSharedBlock(b);
    if (s.external) {
      if (b.state === 'orphaned') continue;      // nobody's by now
      const at = signed(s.height);
      if (at > 0) s.external = false; else if (at !== undefined) { elsewhere.push(s); continue; }      // (undefined: the node is being asked)
    }
    if (b.state !== 'orphaned') { kept.push(s); continue; }
    const id = `orphaned:${s.hash || s.height}`;
    let issue = known.get(id);
    if (!issue) {
      issue = { id, ts: s.ts, ack: now - s.ts > DAY, kind: 'orphaned', height: s.height, hash: s.hash,
        reason: null, finder: s.finder, protocol: s.protocol, shareDiff: s.shareDiff };
      Object.assign(issue, issueText(issue));
      if (!issue.ack) fresh.push(issue);
    }
    lost.push(issue);
  }
  return { kept, lost, fresh, elsewhere };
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
