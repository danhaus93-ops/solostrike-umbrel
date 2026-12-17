'use strict';
// LoneStrike Cash: the latest Bitcoin Cash blocks and who mined each one, read
// from the node itself. LoneStrike gets the same list from mempool.space,
// which has no Bitcoin Cash. The pool names come from pools-v2.json, the list
// the Bitcoin Cash Explorer app uses, which knows LoneStrike Cash's own
// "/LoneStrike Cash/" coinbase tag.
//
// Each new block costs three node calls (its hash, its header and its
// coinbase); blocks already read are kept, so a poll only pays for new ones.

const POOLS = require('./pools-v2.json');

// The coinbase's text: the printable runs in its scriptSig, where pools put
// their tags ("/ViaBTC/", "/LoneStrike Cash/").
function coinbaseText(hex) {
  if (typeof hex !== 'string' || !/^[0-9a-fA-F]*$/.test(hex)) return '';
  let out = '';
  for (let i = 0; i + 1 < hex.length; i += 2) {
    const c = parseInt(hex.slice(i, i + 2), 16);
    out += c >= 0x20 && c < 0x7f ? String.fromCharCode(c) : ' ';
  }
  return out;
}

const norm = (a) => String(a || '').toLowerCase().replace(/^bitcoincash:/, '');

// Which pool mined a block: a tag in its coinbase text first, then a payout
// address the list knows. pools-v2.json lists some addresses in the legacy
// format the node no longer prints, so those only ever match by tag.
function poolFor(coinbaseHex, payoutAddresses = []) {
  const text = coinbaseText(coinbaseHex);
  for (const p of POOLS) {
    if ((p.tags || []).some((t) => t && text.includes(t))) return p.name;
  }
  const outs = new Set(payoutAddresses.map(norm));
  for (const p of POOLS) {
    if ((p.addresses || []).some((a) => outs.has(norm(a)))) return p.name;
  }
  return 'unknown';
}

const isSoloPool = (name) => /solo|lonestrike/i.test(String(name || ''));

function createNetBlocks({ rpc, count = 15 }) {
  const byHash = new Map();   // hash -> formatted block, kept while in the window

  async function read(hash) {
    if (byHash.has(hash)) return byHash.get(hash);
    const hdr = await rpc('getblock', [hash, 1]);
    const cbTxid = Array.isArray(hdr.tx) ? hdr.tx[0] : null;
    let pool = 'unknown', reward = 0;
    if (cbTxid) {
      // with the block hash, the node finds the coinbase without a tx index
      const cb = await rpc('getrawtransaction', [cbTxid, true, hash]);
      const vin = (cb.vin || [])[0] || {};
      const addrs = [];
      for (const o of cb.vout || []) {
        reward += Math.round((Number(o.value) || 0) * 1e8);
        const spk = o.scriptPubKey || {};
        for (const a of spk.addresses || (spk.address ? [spk.address] : [])) addrs.push(a);
      }
      pool = poolFor(vin.coinbase, addrs);
    }
    const b = {
      id: hdr.hash, height: hdr.height, timestamp: hdr.time, pool, isSolo: isSoloPool(pool),
      tx_count: hdr.nTx || (Array.isArray(hdr.tx) ? hdr.tx.length : 0), size: hdr.size || 0, reward,
    };
    byHash.set(hash, b);
    return b;
  }

  // The latest `count` blocks, newest first, and the pools that found most of them.
  async function poll() {
    const tip = await rpc('getblockcount');
    const out = [];
    for (let h = tip; h > tip - count && h >= 0; h--) {
      const hash = await rpc('getblockhash', [h]);
      out.push(await read(hash));
    }
    const keep = new Set(out.map((b) => b.id));
    for (const k of byHash.keys()) if (!keep.has(k)) byHash.delete(k);
    const counts = new Map();
    for (const b of out) counts.set(b.pool, (counts.get(b.pool) || 0) + 1);
    const topFinders = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([name, n]) => ({ name, count: n, isSolo: isSoloPool(name) }));
    return { netBlocks: out, topFinders };
  }

  return { poll };
}

module.exports = { createNetBlocks, poolFor, coinbaseText, isSoloPool };
