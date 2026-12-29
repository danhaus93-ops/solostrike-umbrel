'use strict';
// Is a found block still on the chain? (3.9.62)
//
// Now and then two miners find a block at the same moment. A node takes the one that reaches it first, so ours is in its chain at
// once, and yet the network may go on from the other one: then ours is out again and pays nothing. LoneStrike went on counting it
// as found. Six blocks later it is settled, so each found block is asked for once then: is it still in the chain?
// (LoneStrike Cash's engine asks for its own: cash/blocks.js.)
const { issueText } = require('./block-watcher');

const DEEP = 6, OLD = 2000, DAY = 86400000, MAX_ISSUES = 50;

function createChainCheck({ state, rpc, fireHooks = () => {}, savePersist = () => {}, now = Date.now }) {
  let busy = false;
  return async function look() {
    if (busy) return;
    busy = true;
    try {
      const open = (state.blocks || []).filter((b) => b && b.hash && b.height > 0 && !b.settled);
      if (!open.length) return;
      const tip = Number(await rpc('getblockcount'));      // of the chain it has checked itself: a node that catches up waits
      let changed = false;
      for (const b of open.slice(0, 20)) {
        if (!(tip - b.height >= DEEP) || tip - b.height > OLD) continue;
        // by its own hash: a height that was noted wrongly long ago is no reason to call a block lost
        const own = await rpc('getblockheader', [b.hash, true]).catch(() => null);
        if (!own) continue;                                // this node doesn't know it, so it can't tell
        if (own.confirmations >= DEEP) { b.settled = true; changed = true; continue; }
        if (own.confirmations !== -1 || !(tip - own.height >= DEEP)) continue;
        const there = await rpc('getblockhash', [own.height]);
        if (!/^[0-9a-f]{64}$/i.test(String(there)) || there.toLowerCase() === String(b.hash).toLowerCase()) continue;
        changed = true;
        const at = b.ts || b.timestamp || now();
        const issue = { id: `orphaned:${b.hash}`, ts: at, ack: now() - at > DAY, kind: 'orphaned', height: b.height, hash: b.hash,
          reason: null, finder: b.finder || null, protocol: b.protocol || null, shareDiff: b.shareDiff || null };
        Object.assign(issue, issueText(issue));
        console.warn(`[chain-check] ⚠ ${issue.title}: ${issue.message}`);
        state.blocks = state.blocks.filter((x) => x !== b);
        state.blockIssues = [issue, ...(state.blockIssues || []).filter((i) => i && i.id !== issue.id)].slice(0, MAX_ISSUES);
        if (!issue.ack) { try { fireHooks('block_rejected', { issue }); } catch {} }
      }
      if (changed) savePersist({ blocks: state.blocks, blockIssues: state.blockIssues });
    } catch (e) {
      // no node, or a busy one: the next look asks again
      console.warn('[chain-check] could not ask the node:', e && e.message);
    } finally {
      busy = false;
    }
  };
}

module.exports = { createChainCheck };
