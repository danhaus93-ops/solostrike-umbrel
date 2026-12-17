'use strict';
// Reading the mining engine's status files, whichever engine it is.
//
// ckpool (LoneStrike) writes pool/pool.status as three JSON lines: summary,
// hashrates, then shares and shares-per-second together. asicseer-pool
// (LoneStrike Cash) writes four: summary, hashrates, shares-per-second, then
// shares on a line of their own. Merging every line after the hashrates reads
// both the same way.
//
// Each engine also names a worker's lifetime best differently: ckpool calls it
// bestever, asicseer bestshare_alltime.

function parsePoolStatus(text) {
  const lines = String(text || '').trim().split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length < 3) return null;
  const summary = JSON.parse(lines[0]);
  const rates = JSON.parse(lines[1]);
  const shares = Object.assign({}, ...lines.slice(2).map((l) => JSON.parse(l)));
  return { summary, rates, shares };
}

function workerBestEver(w) {
  if (!w) return 0;
  return Number(w.bestever ?? w.bestshare_alltime) || 0;
}

module.exports = { parsePoolStatus, workerBestEver };
