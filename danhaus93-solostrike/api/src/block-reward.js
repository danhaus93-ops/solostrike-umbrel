'use strict';
// What the next block pays: what the engine wrote down for the job it has the miners on (3.9.58). Until then the dashboard
// asked the node for a whole block template every 15 seconds, only to add up its fees: 3 to 4 MB on mainnet, which the node
// puts together anew each time, with memory for it that it keeps, and once more for every LoneStrike on the machine. The
// engine asks for its own templates anyway, and leaves a .workinfo of each beside the share logs, with the reward near its end.
const fsp = require('fs').promises;
const path = require('path');

const BLOCK = /^[0-9a-f]{8}$/, TAIL = 8192, OLD = 10 * 60000;
const newest = async (dir, keep) => (await fsp.readdir(dir).catch(() => [])).filter(keep).sort().slice(-2).reverse();

// the reward in satoshis and the height of the engine's newest job; null if it left none in the last ten minutes
async function engineJob(dir, now = Date.now()) {
  for (const block of await newest(dir, (d) => BLOCK.test(d))) {
    for (const job of await newest(path.join(dir, block), (f) => f.endsWith('.workinfo'))) {
      const file = await fsp.open(path.join(dir, block, job)).catch(() => null);
      if (!file) continue;                       // cleaned away this moment
      try {
        const { size, mtimeMs } = await file.stat(), n = Math.min(size, TAIL), end = Buffer.alloc(n);
        if (now - mtimeMs > OLD) return null;
        await file.read(end, 0, n, size - n);
        const says = /"reward":(\d{1,16})[,}]/.exec(end.toString('latin1'));      // half written: the one before it
        if (says) return { sats: Number(says[1]), height: parseInt(block, 16) };
      } finally { await file.close(); }
    }
  }
  return null;
}

const subsidy = (height, chain) => { const n = Math.floor(height / (chain === 'regtest' ? 150 : 210000)); return n < 64 ? Math.floor(50e8 / 2 ** n) : 0; };
const split = (sats, base) => { const b = Math.min(sats, base); return { totalBtc: sats / 1e8, base: b / 1e8, fees: (sats - b) / 1e8 }; };
const fromTemplate = (t) => split(t.coinbasevalue, t.coinbasevalue - (t.transactions || []).reduce((s, x) => s + (x.fee || 0), 0));

// the engine's word; without it (stopped, or only just started) the node's, at most every ten minutes
function createReward(dir, askNode) {
  let told = null, at = -Infinity;
  return async (chain, now = Date.now()) => {
    const job = await engineJob(dir, now);
    if (job) return split(job.sats, subsidy(job.height, chain));
    if (now - at >= OLD) { told = fromTemplate(await askNode()); at = now; }     // no answer: again at the next look
    return told;
  };
}

// LoneStrike Cash also shows how full the next block is, which only a whole template tells: one at every new block and
// every minute (3.9.59), not every 15 seconds. Between them null: nothing new to show.
function createNextBlock(askNode, every = 60000) {
  let tip = null, at = -Infinity;
  return async (height, now = Date.now()) => {
    if (height === tip && now - at < every) return null;
    const t = await askNode(); tip = height; at = now; return t;       // no answer: again at the next look
  };
}

module.exports = { createNextBlock, createReward, engineJob, fromTemplate, subsidy };
