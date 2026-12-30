'use strict';
// Was a block found with LoneStrike? (3.9.63) Gavin, with block 983,934 under Recent Strikes, and "bch.ee Parasite Pool" beside
// it in his explorer: "looks like my BCH app didnt find block 983934!" Three of the four strikes he saw had been found on other
// pools. LoneStrike Cash knows a block that only paid its owner's address, found elsewhere, from one of its own; it told Pulse
// of both, and nobody looked.
//
// The pool signs each block it finds with its name, in the coinbase ("/LoneStrike Cash/", "LoneStrike on Umbrel/", before 3.1.3
// "SoloStrike"). So the node at hand is asked, once for each height. What it said is kept: a pruned node soon hasn't that block.
const SIGNED = /(?:lone|solo)strike/i;
const MOST = 300, WAITING = 100, YOUNG = 3 * 3600, MIN = 60e3;

// save: told what to keep, { height: the block's time in seconds, or 0 for one that somebody else found }
function createStrikeCheck({ rpc, saved = null, save = () => {}, now = Date.now, gap = 1000 }) {
  const known = new Map(), todo = new Map(), tries = new Map(), told = new Set(); let busy = false;
  if (saved && typeof saved === 'object') for (const [h, at] of Object.entries(saved)) if (Number(h) > 0 && Number.isFinite(at) && at >= 0) known.set(Number(h), { at, sure: true });

  async function look(h) {
    const hash = await rpc('getblockhash', [h]), b = await rpc('getblock', [hash, 1]), cb = await rpc('getrawtransaction', [b.tx[0], true, hash]);
    const hex = ((cb.vin || [])[0] || {}).coinbase; if (typeof hex !== 'string') throw new Error('no coinbase');
    const time = Number(b.time) || 1;
    // another block can still take the place of a young one
    return { at: SIGNED.test(Buffer.from(hex, 'hex').toString('latin1')) ? time : 0, sure: now() / 1000 - time > YOUNG };
  }

  async function next() {
    if (busy) return; busy = true;
    try {
      for (;;) {
        const due = [...todo].find(([, at]) => at <= now()); if (!due) break;
        const h = due[0], was = known.get(h); todo.delete(h);
        try {
          const is = await look(h); known.set(h, is); tries.delete(h);
          if (!is.sure) todo.set(h, now() + 10 * MIN);
          while (known.size > MOST) known.delete(Math.min(...known.keys()));
          if (is.sure) save(Object.fromEntries([...known].filter(([, v]) => v.sure).map(([k, v]) => [k, v.at])));
          if (!was || was.at !== is.at) for (const f of told) { try { f(); } catch { /* theirs */ } }
        } catch (e) {
          // 500: the node answered, and can't give it (pruned, or not there yet). Anything else: no answer
          const can = /\b500\b/.test(String(e && e.message)), n = (tries.get(h) || 0) + 1; tries.set(h, n);
          todo.set(h, now() + Math.min(MIN * 2 ** Math.min(n, 9), (can ? 360 : 10) * MIN));
          if (can && !was) { known.set(h, { at: null }); for (const f of told) { try { f(); } catch { /* theirs */ } } }
        }
        await new Promise((r) => setTimeout(r, gap));
      }
    } finally { busy = false; }
  }
  const timer = setInterval(next, 5000); if (timer.unref) timer.unref();

  return {
    // the block's time in seconds; 0: somebody else's; null: the node can't tell; undefined: not known yet, it is being asked
    of(height) {
      const h = Math.floor(Number(height)); if (!(h > 0)) return null;
      const k = known.get(h);
      if ((!k || (k.at == null || !k.sure)) && !todo.has(h) && todo.size < WAITING) { todo.set(h, now()); next(); }
      return k ? k.at : undefined;
    },
    // called when something new is known
    tell(f) { told.add(f); },
  };
}

module.exports = { createStrikeCheck };
