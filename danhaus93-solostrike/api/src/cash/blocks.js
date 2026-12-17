'use strict';
// LoneStrike Cash: finding our blocks. Ported from Cash 1.4.82's dashboard
// (server.js), keeping every fix that went into it; only the wiring changed.
//
// Engine-agnostic: the chain itself is scanned for blocks whose coinbase pays
// the payout address (pool or SV2), and two local records are merged in:
// asicseer-pool's own solve files (logdir/pool/blocks/<height>.<state>) and the
// SV2 bridge's sv2_blocks.jsonl, which it appends the moment the node accepts a
// block. A block that paid us without any local evidence (a remote pool mining
// to the same address) is kept as "external": it paid us, we didn't find it.
//
// Same store as Cash 1.4.x (pool/config/blocks.json), so an update keeps every
// block already found.

const fs = require('fs');
const path = require('path');

function createCashBlocks({ rpc, poolLogDir, poolDir, sv2Dir, getAddress, getSv2Address, log = console.log }) {
  const BLOCKS_FILE = path.join(poolDir, 'config', 'blocks.json');
  const SV2_BLOCKS_FILE = path.join(sv2Dir, 'sv2_blocks.jsonl');
  const SV1_DECL_FILE = path.join(sv2Dir, 'solve_declarations.json');

  let blockState = { lastScanned: 0, blocks: [] };
  try {
    const j = JSON.parse(fs.readFileSync(BLOCKS_FILE, 'utf8'));
    if (j && Array.isArray(j.blocks)) blockState = { lastScanned: Number(j.lastScanned) || 0, ...j };
  } catch (_) {}

  function saveBlocks() {
    try {
      fs.mkdirSync(path.dirname(BLOCKS_FILE), { recursive: true });
      const tmp = BLOCKS_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(blockState));
      fs.renameSync(tmp, BLOCKS_FILE);
    } catch (_) {}
  }

  const shortName = (wn) => { wn = String(wn || ''); const p = wn.split('.'); return p.slice(1).join('.') || wn; };
  const addrKey = (a) => String(a || '').toLowerCase().replace(/^(bitcoincash|bchtest|bchreg):/, '');

  // A stored payout address and the one the node prints in a coinbase can be
  // the same destination in two spellings (legacy 1QJr... vs cashaddr): ask
  // the node for its canonical form so the scan matches both.
  async function addrKeysFor(stored) {
    const keys = new Set();
    const k = addrKey(stored);
    if (k) keys.add(k);
    if (stored) {
      try {
        const v = await rpc('validateaddress', [stored]);
        if (v && v.isvalid && v.address) keys.add(addrKey(v.address));
      } catch (_) { /* node not ready: the raw key still applies */ }
    }
    return keys;
  }

  async function coinbasePaysUs(hash, mine) {
    const blk = await rpc('getblock', [hash, 1]);
    const cbTxid = blk.tx && blk.tx[0];
    if (!cbTxid) return null;
    const tx = await rpc('getrawtransaction', [cbTxid, true, hash]);
    let reward = 0, ours = false;
    for (const v of (tx.vout || [])) {
      reward += Math.round((Number(v.value) || 0) * 1e8);
      const spk = v.scriptPubKey || {};
      const addrs = spk.addresses || (spk.address ? [spk.address] : []);
      if (addrs.some((a) => mine.has(addrKey(a)))) ours = true;
    }
    return ours ? { time: blk.time, height: blk.height, netdiff: Number(blk.difficulty) || 0, reward } : null;
  }

  // asicseer writes a JSON file per solved block with the winning share's
  // difficulty ("solution_difficulty") and who solved it.
  function readBlockFile(height) {
    for (const ext of ['confirmed', 'unconfirmed', 'orphaned']) {
      try { return JSON.parse(fs.readFileSync(path.join(poolLogDir, 'pool', 'blocks', height + '.' + ext), 'utf8')); } catch (_) {}
    }
    return null;
  }
  function solveDiffFromBlocks(height) {
    const j = readBlockFile(height);
    const sd = j ? Number(j.solution_difficulty) : 0;
    return sd > 0 ? Math.round(sd) : 0;
  }
  function solveWorkerFromBlocks(height) {
    const j = readBlockFile(height);
    const w = j && (j.solvedby || j.workername || j.worker || j.username);
    return w ? shortName(String(w)) : null;
  }
  const logFiles = () => [path.join(poolLogDir, 'pool.log'), path.join(poolLogDir, 'pool', 'pool.log'), path.join(poolDir, 'pool.log')];
  function solveDiffFromLog(height) {
    for (const f of logFiles()) {
      let lines;
      try { lines = fs.readFileSync(f, 'utf8').split('\n'); } catch (_) { continue; }
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].indexOf('Solved block ' + height) === -1) continue;
        for (let j = Math.max(0, i - 5); j <= Math.min(lines.length - 1, i + 3); j++) {
          const m = lines[j].match(/diff\s+([0-9]+(?:\.[0-9]+)?)/i);
          if (m) return Math.round(parseFloat(m[1]));
        }
      }
    }
    return 0;
  }
  function solveWorkerFromLog(height) {
    const re = new RegExp('Solved block ' + height + ' by (\\S+)');
    for (const f of logFiles()) {
      let lines; try { lines = fs.readFileSync(f, 'utf8').split('\n'); } catch (_) { continue; }
      for (let i = lines.length - 1; i >= 0; i--) { const m = lines[i].match(re); if (m) return shortName(m[1]); }
    }
    return null;
  }
  // The SV2 pool logs "Block Found!!! <hash>" with no difficulty; the solving
  // share is the latest "valid share ... share_work" before it on the same channel.
  function sv2SolveDiffFromLog(hash) {
    if (!hash) return 0;
    const files = [path.join(sv2Dir, 'pool_sv2.log'), path.join(poolDir, 'pool_sv2.log'), path.join(poolLogDir, 'pool_sv2.log')];
    const shortH = hash.replace(/^0+/, '');
    for (const f of files) {
      let lines;
      try { lines = fs.readFileSync(f, 'utf8').split('\n'); } catch (_) { continue; }
      for (let i = 0; i < lines.length; i++) {
        const fl = lines[i];
        if (fl.indexOf('Block Found') === -1) continue;
        if (fl.indexOf(hash) === -1 && (!shortH || fl.indexOf(shortH) === -1)) continue;
        const chM = fl.match(/channel_id[:=\s]+(\d+)/i);
        let anyWork = 0;
        for (let j = i; j >= Math.max(0, i - 40); j--) {
          if (lines[j].indexOf('valid share') === -1) continue;
          const wM = lines[j].match(/share_work[:=\s]+([0-9]+(?:\.[0-9]+)?)/i);
          if (!wM) continue;
          const work = Math.round(parseFloat(wM[1]));
          if (!anyWork) anyWork = work;
          if (chM) {
            const cM = lines[j].match(/channel_id[:=\s]+(\d+)/i);
            if (cM && cM[1] === chM[1]) return work;
          } else {
            return work;
          }
        }
        if (anyWork) return anyWork;
      }
    }
    return 0;
  }

  function sv2Records() {
    let raw; try { raw = fs.readFileSync(SV2_BLOCKS_FILE, 'utf8'); } catch (_) { return []; }
    const out = [];
    for (const l of raw.split('\n')) {
      if (!l.trim()) continue;
      try { const j = JSON.parse(l); if (j && j.height) out.push(j); } catch (_) {}
    }
    return out;
  }

  // Blocks straight from asicseer's own solve files: written only when THIS
  // pool solves, so they count even when the block paid a different address.
  function healFromBlockFiles() {
    const dir = path.join(poolLogDir, 'pool', 'blocks');
    let files = [];
    try { files = fs.readdirSync(dir); } catch (_) { return 0; }
    let added = 0;
    for (const f of files) {
      const m = f.match(/^(\d+)\.(confirmed|unconfirmed|orphaned)$/);
      if (!m) continue;
      const h = Number(m[1]);
      if (!Number.isFinite(h)) continue;
      let j;
      try { j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (_) { continue; }
      const sd = Number(j.solution_difficulty) || null;
      const worker = j.solvedby ? shortName(String(j.solvedby)) : null;
      const existing = blockState.blocks.find((b) => b.height === h);
      if (existing) {
        if (!existing.worker && worker) existing.worker = worker;
        if (!existing.solveDiff && sd) existing.solveDiff = sd;
        if (sd && sd > (existing.best || 0)) existing.best = sd;
        if (!existing.hash && j.hash) existing.hash = j.hash;
        existing.state = m[2];
        continue;
      }
      blockState.blocks.push({
        height: h,
        hash: j.hash || null,
        // the file's time may be in ms: in seconds here, always
        time: (() => { let t = Number(j.time) || 0; if (t > 1e12) t = Math.floor(t / 1000); return t || Math.floor(Date.now() / 1000); })(),
        best: sd || 0, solveDiff: sd, netdiff: Number(j.network_difficulty) || null,
        worker, state: m[2], healed: true,
      });
      added++;
      log(`[cash] BLOCK from pool file: height ${h} (${m[2]})${worker ? ' by ' + worker : ''}`);
    }
    return added;
  }

  // The bridge's record is the most authoritative "we found a block" there is:
  // upsert from it, never just decorate.
  function mergeSv2FoundBlocks() {
    let added = 0;
    for (const rec of sv2Records()) {
      if (!(rec.height > 0)) continue;
      const b = blockState.blocks.find((x) => (rec.hash && x.hash === rec.hash) || x.height === rec.height);
      if (b) {
        if (!b.worker) b.worker = 'SV2';
        if (!b.hash && rec.hash) b.hash = rec.hash;
        continue;
      }
      const sd = sv2SolveDiffFromLog(rec.hash) || solveDiffFromBlocks(rec.height);
      blockState.blocks.push({
        height: rec.height, hash: rec.hash || null, time: Number(rec.time) || Math.floor(Date.now() / 1000),
        best: sd || 0, solveDiff: sd || null, netdiff: null, worker: 'SV2',
        state: (rec.result === 'accepted' || rec.result === 'duplicate') ? 'confirmed' : String(rec.result || 'submitted'),
        healed: true, source: 'sv2-bridge',
      });
      added++;
      log(`[cash] BLOCK from SV2 bridge record: height ${rec.height}`);
    }
    return added;
  }

  // asicseer declares the true round effort when it solves:
  //   "Block solved after 47520286401 shares at 11.1% effort"
  // Captured into a durable store within seconds, since its status ticker
  // scrolls the log past it in about an hour.
  let sv1Decls = (() => { try { return JSON.parse(fs.readFileSync(SV1_DECL_FILE, 'utf8')) || []; } catch (_) { return []; } })();
  const DECL_RE = /\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})[^\]]*\] Block solved after (\d+) shares at ([0-9.]+)% effort/g;
  function tail(f, max = 262144) {
    try {
      const st = fs.statSync(f);
      const fd = fs.openSync(f, 'r');
      const sz = Math.min(st.size, max);
      const buf = Buffer.alloc(sz);
      fs.readSync(fd, buf, 0, sz, st.size - sz);
      fs.closeSync(fd);
      return buf.toString('utf8');
    } catch (_) { return null; }
  }
  function sv1DeclScan() {
    let added = false;
    for (const f of [path.join(poolLogDir, 'pool', 'pool.log'), path.join(poolLogDir, 'pool.log')]) {
      const txt = tail(f);
      if (txt == null) continue;
      let m;
      DECL_RE.lastIndex = 0;
      while ((m = DECL_RE.exec(txt))) {
        const ts = Date.parse(m[1].replace(' ', 'T') + 'Z') / 1000;
        if (!sv1Decls.some((d) => d.ts === ts)) { sv1Decls.push({ ts, shares: Number(m[2]) || 0, pct: parseFloat(m[3]) }); added = true; }
      }
    }
    if (added) {
      sv1Decls.sort((a, b) => a.ts - b.ts);
      if (sv1Decls.length > 500) sv1Decls = sv1Decls.slice(-500);
      try { fs.mkdirSync(path.dirname(SV1_DECL_FILE), { recursive: true }); fs.writeFileSync(SV1_DECL_FILE, JSON.stringify(sv1Decls)); } catch (_) {}
    }
    return added;
  }
  function sv1SolveEffort(blockTime) {
    let bt = Number(blockTime) || 0;
    if (bt > 1e12) bt = Math.floor(bt / 1000);
    if (!(bt > 0)) bt = Math.floor(Date.now() / 1000);
    let best = null, bestDt = Infinity;
    for (const d of sv1Decls) {
      const dt = Math.abs(d.ts - bt);
      if (dt < bestDt) { bestDt = dt; best = d.pct; }
    }
    return best != null && bestDt < 900 ? best : null;
  }

  let scanning = false;
  async function scanBlocks() {
    if (scanning) return 0;
    scanning = true;
    let found = 0;
    try {
      const mineKeys = await addrKeysFor(getAddress());
      for (const k of await addrKeysFor(getSv2Address())) mineKeys.add(k);
      if (!mineKeys.size) return 0;
      const tip = await rpc('getblockcount', []);
      let chainInfo = null;
      try { chainInfo = await rpc('getblockchaininfo', []); } catch (_) {}
      // while the node is still catching up, its tip is history: hold the backfill
      const nodeSyncing = !!(chainInfo && chainInfo.initialblockdownload);
      if (!blockState.lastScanned && !nodeSyncing) blockState.lastScanned = Math.max(0, tip - 200);
      let h = !blockState.lastScanned && nodeSyncing ? tip + 1 : blockState.lastScanned + 1;
      // a pruned node has none of the blocks below pruneheight
      const pruneFrom = chainInfo && chainInfo.pruned ? Number(chainInfo.pruneheight) : 0;
      if (pruneFrom > h && h <= tip) { h = pruneFrom; blockState.lastScanned = h - 1; }
      let budget = 50;
      while (h <= tip && budget-- > 0) {
        const hash = await rpc('getblockhash', [h]);
        let hit;
        try { hit = await coinbasePaysUs(hash, mineKeys); }
        catch (e) {
          if (/pruned/i.test(String((e && e.message) || e))) { blockState.lastScanned = h; h++; continue; }
          throw e;
        }
        if (hit && !blockState.blocks.some((b) => b.hash === hash)) {
          const solveDiff = solveDiffFromBlocks(h) || sv2SolveDiffFromLog(hash) || solveDiffFromLog(h);
          // paying our address proves it paid us, not that we found it
          const localEvidence = solveDiff || sv1Decls.some((d) => Math.abs(d.ts - (hit.time || 0)) < 900);
          const existing = blockState.blocks.find((b) => b.height === h);
          if (existing) {
            if (!existing.hash) existing.hash = hash;
            if (!existing.reward) existing.reward = hit.reward;
          } else {
            blockState.blocks.push({ height: h, hash, time: hit.time, best: solveDiff || 0, solveDiff: solveDiff || null,
              netdiff: hit.netdiff || null, worker: solveWorkerFromBlocks(h) || solveWorkerFromLog(h) || null,
              reward: hit.reward, ...(localEvidence ? {} : { external: true }) });
            found++;
            log(`[cash] BLOCK ${localEvidence ? 'FOUND' : 'PAID (external solve)'} at height ${h} (${hash})`);
          }
        }
        blockState.lastScanned = h; h++;
      }
      // fill what's still missing on older entries
      for (const b of blockState.blocks) {
        if (!b.solveDiff && !b.recheck) {
          const sd = solveDiffFromBlocks(b.height) || solveDiffFromLog(b.height);
          if (sd) { b.solveDiff = sd; if (sd > (b.best || 0)) b.best = sd; }
          b.recheck = true;
        }
        if (!b.worker) { const w = solveWorkerFromBlocks(b.height) || solveWorkerFromLog(b.height); if (w) b.worker = w; }
        if (!b.external && b.effort == null) { const e = sv1SolveEffort(b.time); if (e != null) { b.effort = e; b.effortSrc = 'pool'; } }
      }
      found += mergeSv2FoundBlocks();
      found += healFromBlockFiles();
      saveBlocks();
    } catch (_) { /* node not ready: next pass */ }
    finally { scanning = false; }
    return found;
  }

  // Between chain scans: the local records land the moment a block is solved.
  function quickMerge() {
    const n = mergeSv2FoundBlocks() + healFromBlockFiles();
    if (n) saveBlocks();
    return n;
  }

  return {
    scanBlocks, quickMerge, sv1DeclScan, sv1SolveEffort,
    blocks: () => blockState.blocks,
    _state: () => blockState,
    _helpers: { addrKey, shortName, solveDiffFromBlocks, solveWorkerFromBlocks, sv2SolveDiffFromLog },
  };
}

// The shared dashboard's block record, from a Cash one.
function toSharedBlock(b) {
  const t = (Number(b.time) || 0) * 1000;
  return {
    hash: b.hash || null,
    height: b.height,
    timestamp: t, ts: t,
    miner: 'LoneStrike Cash', minerAlias: null,
    finder: b.worker && b.worker !== 'SV2' ? b.worker : null,
    protocol: b.worker === 'SV2' || b.source === 'sv2-bridge' ? 'sv2' : 'sv1',
    difficulty: b.netdiff || null,
    reward: b.reward ? b.reward / 1e8 : null,
    rewardSource: b.reward ? 'coinbase' : null,
    verified: b.hash ? true : null,
    shareDiff: b.solveDiff || null,
    sharesThisRound: null,
    effortPct: b.effort != null ? b.effort : null,
    effortSource: b.effortSrc || null,
    external: !!b.external,
    state: b.state || null,
  };
}

module.exports = { createCashBlocks, toSharedBlock };
