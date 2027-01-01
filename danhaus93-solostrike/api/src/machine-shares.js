'use strict';
// The shares of an Antminer that has a page of its own (machine.js), kept as they land (3.9.74). LoneStrike reads them out of ckpool's
// files, six hours back. The Bitcoin Cash engine deletes its files two minutes after the last share, and its Stratum V2 pool writes
// into a log of its own: on Gavin's page there, a third of the 45 TH/s would have arrived, or nothing. So LoneStrike Cash keeps them
// here, for such a miner only. An update of the app begins anew; the page says how far back they go.
const HOUR = 3600, MOST = 40000;
function createMachineShares({ wants = () => true, hours = 6, now = Date.now } = {}) {
  const of = new Map();      // name → { since, good: [[second, its number or null, difficulty]], bad: [[second, why]] }, the oldest first
  const at = (name) => { let m = of.get(name); if (!m) { if (!wants(name)) return null; m = { since: now() / 1000, good: [], bad: [] }; of.set(name, m); } return m; };
  const trim = (l) => { const old = now() / 1000 - hours * HOUR; let k = 0; while (k < l.length && (l[k][0] < old || l.length - k > MOST)) k++; if (k) l.splice(0, k); return l; };
  return {
    // ms: when it landed. nonce: the number it was found with, null where the pool doesn't tell it
    good(name, ms, nonce, diff) { const m = name && diff > 0 && at(name); if (m) { m.good.push([ms / 1000, Number.isInteger(nonce) ? nonce >>> 0 : null, diff]); if (m.good.length % 200 === 0) trim(m.good); } },
    bad(name, ms, why) { const m = name && at(name); if (m) { m.bad.push([ms / 1000, String(why || '').slice(0, 60)]); if (m.bad.length % 200 === 0) trim(m.bad); } },
    // → { good, bad, hours }: whole hours they go back, one at least
    get(name) { const m = of.get(name); return m ? { good: trim(m.good), bad: trim(m.bad), hours: Math.min(hours, Math.max(1, Math.round((now() / 1000 - m.since) / HOUR))) } : { good: [], bad: [], hours: 1 }; },
    renamed(from, to) { const m = of.get(from); if (m && !of.has(to)) { of.set(to, m); of.delete(from); } },
  };
}
module.exports = { createMachineShares };
