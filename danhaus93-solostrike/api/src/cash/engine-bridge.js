'use strict';
// LoneStrike Cash: what only Cash has keeps running in Cash's own engine
// service (the 1.4.x dashboard server, in umbrel-bch-apps): the SV2 pool's
// accounting (hashrate from the pool's own work counters, rounds, resets that
// survive restarts), block finding with each block's effort, and the fleet-wide
// reset after a block. It stays the one owner of those records; this bridge
// reads its /api/status every few seconds and folds it into the shared state:
//
//   - SV2 workers, with their own hashrate windows, counters and best
//   - the SV2 part of the pool hashrate
//   - the round's work since our last block (SV1 + SV2), for effort
//   - every block it has recorded, with effort, for the dashboard to show
//
// Reading /api/status also runs Cash's merge (block detection, round reset),
// which in 1.4.x only ran while someone had the page open.

const { toSharedBlock } = require('./blocks');

const SUFFIX = { E: 1e18, P: 1e15, T: 1e12, G: 1e9, M: 1e6, K: 1e3, k: 1e3 };
function parseRate(s) {           // "6.21 TH/s" -> 6.21e12
  const m = String(s || '').trim().match(/^([0-9.]+)\s*([EPTGMKk]?)/);
  return m ? (parseFloat(m[1]) || 0) * (SUFFIX[m[2]] || 1) : 0;
}

// An SV2 miner's IP as the engine reports it (Cash 1.5.6+: from the SV2 pool's
// "downstream address" line). Only a LAN, Tailscale or link-local address is a
// miner page the dashboard may open or the miner poller may read.
function minerIp(ip) {
  const s = String(ip || '').trim();
  const v4 = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (v4.slice(1).some((o) => Number(o) > 255)) return null;
    if (a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)) return s;
    if (a === 100 && b >= 64 && b <= 127) return s;              // Tailscale / CGNAT
    return null;
  }
  if (/^(f[cd][0-9a-f]{2}|fe80):[0-9a-f:]*$/i.test(s) && s.length <= 45) return s;
  return null;
}

// onIp(key, ip): called with each SV2 miner's IP, for the miner poller
// onRental(key, totals, boot): called with each SV2 rental's totals since the
// engine's start (Cash 1.5.19+ sends them), for rentals.js
function createEngineBridge({ url, key = '', timeoutMs = 4000, fetchImpl = (...a) => fetch(...a), onIp = null, onRental = null } = {}) {
  let snap = null, at = 0, lastError = null, okSince = 0;
  const names = new Map();   // shared worker key -> the engine's name for that SV2 worker
  // 3.9.19: the SV2 pool's accepted shares, poll by poll: [time, shares since
  // the poll before], an hour of them, and each SV2 worker's last count
  const shareLog = [], lastAccepted = new Map();

  async function poll() {
    try {
      const r = await fetchImpl(url.replace(/\/$/, '') + '/api/status', { signal: AbortSignal.timeout(timeoutMs) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!j || typeof j !== 'object') throw new Error('no status');
      snap = j; at = Date.now(); lastError = null;
      if (!okSince) okSince = at;
      countShares(j, at);
    } catch (e) {
      lastError = (e && e.message) || String(e);
      okSince = 0;
    }
    return snap;
  }

  // Shares the SV2 pool accepted since the last poll, from each SV2 worker's
  // count: a worker seen for the first time adds nothing yet, and a count that
  // went down (a reset, the engine restarting) starts that worker over
  function countShares(j, now) {
    let n = 0;
    const seen = new Set();
    for (const w of Array.isArray(j.workerList) ? j.workerList : []) {
      if (!w || w.proto !== 'SV2' || !w.name) continue;
      const acc = Number(w.accepted) || 0, prev = lastAccepted.get(w.name);
      seen.add(w.name);
      if (prev != null && acc > prev) n += acc - prev;
      lastAccepted.set(w.name, acc);
    }
    for (const k of [...lastAccepted.keys()]) if (!seen.has(k)) lastAccepted.delete(k);
    shareLog.push([now, n]);
    while (shareLog.length && now - shareLog[0][0] > 3600000) shareLog.shift();
  }
  // The SV2 pool's shares a second over the last minute, 5 and 15 minutes and
  // hour, as asicseer-pool's SPS1m.. are for its own (V1) shares: the Strike
  // Velocity card adds them up. A window counts only the time it has seen.
  function sv2Sps(now = Date.now()) {
    const out = { sps1m: 0, sps5m: 0, sps15m: 0, sps1h: 0 };
    if (!fresh() || shareLog.length < 2) return out;
    for (const [k, span] of [['sps1m', 60000], ['sps5m', 300000], ['sps15m', 900000], ['sps1h', 3600000]]) {
      let n = 0, from = now;
      for (let i = shareLog.length - 1; i > 0 && now - shareLog[i - 1][0] <= span; i--) { n += shareLog[i][1]; from = shareLog[i - 1][0]; }
      out[k] = now > from ? n / ((now - from) / 1000) : 0;
    }
    return out;
  }

  const fresh = () => snap && Date.now() - at < 60000;
  const sv2Rows = () => (fresh() && Array.isArray(snap.workerList) ? snap.workerList.filter((w) => w && w.proto === 'SV2') : []);

  // The SV2 pool's share of every hashrate window the dashboard shows.
  function sv2Hashrate() {
    const out = { hr1m: 0, hr5m: 0, hr1h: 0, hr1d: 0 };
    for (const w of sv2Rows()) {
      const hs = w.hs || {};
      const now = parseRate(w.hashrate);
      out.hr1m += Number(hs['1m']) || now;
      out.hr5m += Number(hs['5m']) || now;
      out.hr1h += Number(hs['1h']) || 0;
      out.hr1d += Number(hs['1d']) || 0;
    }
    return out;
  }

  // The SV2 pool's totals, with the worker that has the best share under the name
  // the shared state (and an alias) knows it by
  const sv2Totals = (t, addr) => (t && t.bestBy && t.bestBy.name
    ? { ...t, bestBy: { ...t.bestBy, key: addr ? `${addr}.${t.bestBy.name}` : t.bestBy.name } } : t || null);

  // Fold the latest snapshot into the shared state. Called right after each
  // status poll, so the engine's SV1 numbers are already in place.
  function apply(state, { address } = {}) {
    if (!fresh()) return false;
    const addr = String(address || '').trim();
    if (!state.workers) state.workers = {};
    if (!state.shareCounters) state.shareCounters = {};
    const keep = new Set();
    const nowMs = Date.now();
    for (const r of sv2Rows()) {
      const short = String(r.name || '').trim();
      if (!short) continue;
      let key = addr ? `${addr}.${short}` : short;
      // a miner on SV1 under the same name: keep both rows apart
      if (state.workers[key] && state.workers[key].protocol !== 'sv2') key += ' (SV2)';
      keep.add(key);
      names.set(key, short);
      const hs = r.hs || {};
      const lastMs = (Number(r.last) || 0) * 1000;
      // 3.9.19: a worker new to the shared state gets back its uptime
      // sparkline from before a restart (server.js keeps SV2 workers' apart)
      const saved = state.sv2StatusHistory && state.sv2StatusHistory[key];
      if (saved) delete state.sv2StatusHistory[key];
      const prev = state.workers[key] || { statusHistory: Array.isArray(saved) ? saved.slice(-96) : [], minerIcon: '▪', minerSource: 'unknown' };
      const online = lastMs > 0 && nowMs - lastMs < 120000 && !r.idle;
      // 3.9.21: the pool's last share counts SV2 ones (the diagnostics' pool
      // check and the device API read it; with SV2 miners only it said "No
      // shares yet" and the diagnostics DEGRADED while they mined). Never ahead
      // of now: a miner's clock can be off.
      if (lastMs > 0) {
        state.shares = state.shares || {};
        const t = Math.min(lastMs, nowMs);
        if (!(state.shares.lastShareAt >= t)) state.shares.lastShareAt = t;
      }
      // the miner's own address: the Miner IP link, and its telemetry
      const ip = minerIp(r.ip) || prev.ip || null;
      if (ip && typeof onIp === 'function') { try { onIp(key, ip); } catch (_) {} }
      if (r.rental && typeof onRental === 'function') { try { onRental(key, r.rental, snap.boot || 0); } catch (_) {} }
      state.workers[key] = Object.assign(prev, {
        name: key, protocol: 'sv2',
        hashrate: Number(hs['1m']) || parseRate(r.hashrate),
        hashrate5m: Number(hs['5m']) || parseRate(r.hashrate),
        hashrate1h: Number(hs['1h']) || 0,
        hashrate24h: Number(hs['1d']) || 0,
        hashrate7d: Number(hs['1d']) || 0,
        sharesCount: Number(r.accepted) || 0,
        rejectedCount: Number(r.rejected) || 0,
        // 3.9.19: the Crew's accepted-work bar reads these (it sat empty on SV2):
        // the SV2 pool counts shares, so its counts stand in for work
        shares: Number(r.accepted) || 0,
        rejected: Number(r.rejected) || 0,
        bestshare: Number(r.best) || 0,
        bestever: Math.max(Number(prev.bestever) || 0, Number(r.rawBest ?? r.best) || 0),
        lastSeen: lastMs || prev.lastSeen || 0,
        status: online ? 'online' : 'offline',
        health: online ? 'green' : 'red',
        connections: Number(r.conns) || 1,
        ip,
      });
      // 3.9.19: the Crew's 24 h uptime sparkline, one sample every 15 minutes,
      // as the status poller keeps for SV1 workers (it was always empty on SV2)
      const sh = Array.isArray(prev.statusHistory) ? prev.statusHistory : (prev.statusHistory = []);
      const lastSample = sh[sh.length - 1];
      if (!lastSample || nowMs - lastSample.ts >= 15 * 60 * 1000 - 60000) {
        sh.push({ ts: nowMs, status: online ? 'online' : 'offline' });
        if (sh.length > 96) sh.splice(0, sh.length - 96);
      }
      // the crew card's SV2 tag and counters read these
      const c = state.shareCounters[key] || {};
      state.shareCounters[key] = Object.assign(c, {
        protocol: 'sv2', accepted: Number(r.accepted) || 0, rejected: Number(r.rejected) || 0,
        rejectReasons: r.rejectReasons || c.rejectReasons || {}, bestSdiff: Number(r.best) || 0,
        bestSinceReset: Number(r.best) || 0,
        lastShareAt: lastMs || c.lastShareAt || 0, firstSeen: (Number(r.firstSeen) || 0) * 1000 || c.firstSeen || nowMs,
        stale: c.stale || 0,
      });
    }
    // SV2 workers the engine no longer lists
    for (const [k, w] of Object.entries(state.workers)) {
      if (w && w.protocol === 'sv2' && !keep.has(k)) { delete state.workers[k]; delete state.shareCounters[k]; names.delete(k); }
    }
    // Effort: the round since our last block, SV1 and SV2 together (asicseer
    // restarts its own count at every solve; the engine service tracks the rest)
    if (Number.isFinite(Number(snap.roundShares))) {
      state.shares = state.shares || {};
      state.shares.accepted = Number(snap.roundShares) || 0;
      state._sharesAtLastBlock = 0;
    }
    state.cashEngine = {
      ok: true, at, sv2: sv2Totals(snap.sv2, addr), diff: snap.diff || null, logShares: !!snap.logShares,
      workers: Number(snap.workers) || 0, users: Number(snap.users) || 0,
    };
    return true;
  }

  // Every block the engine has recorded, newest first, in the shared shape.
  function blocks() {
    if (!fresh() || !Array.isArray(snap.blockList)) return null;
    return snap.blockList.slice().sort((a, b) => b.height - a.height);
  }

  function health() { return { ok: !!fresh(), at, error: lastError, okSince }; }

  // The engine's name for an SV2 worker in the shared state, or null for SV1.
  const nameFor = (k) => names.get(k) || null;

  // Settings and resets go to the engine with the app password, as Cash's own
  // page sent them (it refuses any change without it); reads are open there.
  async function request(method, p, body) {
    const headers = { accept: 'application/json, text/plain' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (key) headers['x-api-key'] = key;
    const r = await fetchImpl(url.replace(/\/$/, '') + p, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs),
    });
    const type = r.headers.get('content-type') || '';
    const data = type.includes('json') ? await r.json().catch(() => null) : await r.text();
    return { status: r.status, ok: r.ok, type, data, disposition: r.headers.get('content-disposition') || '' };
  }

  return { poll, apply, blocks, sv2Hashrate, sv2Sps, health, nameFor, request, toSharedBlock, _snap: () => snap };
}

module.exports = { createEngineBridge, parseRate, minerIp };
