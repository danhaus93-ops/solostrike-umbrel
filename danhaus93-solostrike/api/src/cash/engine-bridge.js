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

// The counts of a share-watcher counter, and the pool's own they add up to. The SV2 pool's words for a refused share,
// in ckpool's, which the pages know (and know in every language); a late one isn't the miner's fault
const TOTALS = { accepted: 'acceptedCount', rejected: 'rejectedCount', stale: 'stale', sdiffSum: 'acceptedSdiffSum' };
// (its SV2 pool says 'invalid-share' where a share's time doesn't fit its job: 3.9.74)
const REASONS = { 'stale-share': 'Stale', 'invalid-job-id': 'Invalid JobID', 'difficulty-too-low': 'Above target', 'duplicate-share': 'Duplicate', 'invalid-share': 'Ntime out of range',
  'invalid-non-rollable-version-bit': 'Invalid version mask', 'version-rolling-not-allowed': 'Invalid version mask' }, LATE = /stale|invalid.?job.?id|old.?job|expired/i;
const NAMELESS = /(?:^|\.)sv2-\d+\.\d+(?: \(SV2\))?$/;      // what the engine calls a connection it has no name for

// onIp(key, ip): called with each SV2 miner's IP, for the miner poller
// onRental(key, totals, boot): called with each SV2 rental's totals since the
// engine's start (Cash 1.5.19+ sends them), for rentals.js
// onShare(key, at): called when an SV2 miner has sent a newer share than it had
// onLast(key, second): when each one's latest share came in, by the engine
// onCount(n, from, to): how many shares there were since the look before
// port: the SV2 pool's, which the miners' counts name as those of the V1 log name theirs
function createEngineBridge({ url, key = '', timeoutMs = 4000, fetchImpl = (...a) => fetch(...a), onIp = null, onRental = null, onShare = null, onLast = null, onCount = null, port = null } = {}) {
  let snap = null, at = 0, lastError = null, okSince = 0;
  const names = new Map();   // shared worker key -> the engine's name for that SV2 worker
  // 3.9.19: the SV2 pool's accepted shares, poll by poll: [time, shares since
  // the poll before], an hour of them, and each SV2 worker's last count
  const shareLog = [], lastAccepted = new Map();
  // a miner that sent a share in the last two minutes is on
  const isOn = (r, now = Date.now()) => { const last = (Number(r.last) || 0) * 1000; return last > 0 && now - last < 120000 && !r.idle; };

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
    if (n > 0 && shareLog.length && typeof onCount === 'function') { try { onCount(n, shareLog[shareLog.length - 1][0], now); } catch (_) {} }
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

  // 3.9.54: what the V1 pool's own status leaves out of the pool's. Its count of miners (Umbrel's tile said 0 workers)
  // and its best share had none of them
  const left = new Set();      // the engine's names of those that went over to the V1 pool, which it still lists
  function sv2Crew() {
    const rows = sv2Rows().filter((r) => !left.has(String(r.name || '').trim())), on = rows.filter((r) => isOn(r)).length;
    return { workers: on, idle: rows.length - on, users: on ? 1 : 0, best: fresh() && snap.sv2 ? Number(snap.sv2.best) || 0 : 0, ...(fresh() && Number.isFinite(Number(snap.roundShares)) ? { round: Number(snap.roundShares) } : null) };
  }

  // 3.9.54: what is new in an SV2 worker's counts goes into its own counter and into the pool's, as share-watcher.js does
  // with the V1 pool's log. The pool's count had only those: with miners on Stratum V2 alone no share was ever heard
  // landing (the sounds listen to it), and the Share windows said 0. `eng`, kept with the counter, is what the engine
  // said at the last look; `said` has the same by the engine's name, for a row that goes over to another key. A count
  // that fell takes nothing away: the miner connected again, or the counts were reset. The work, which the engine
  // doesn't send, is the miner's hashrate of the last minute for the seconds since that look.
  const said = new Map(); let workedAt = 0;
  const plus = (o, k, n) => { o[k] = Math.max(0, (Number(o[k]) || 0) + n); };
  function countUp(state, short, c, r, secs) {
    const t = r.rental && Number(r.rental.a) >= 0 ? r.rental : null, s = state.shares;      // a rental's connections come and go: its totals only grow
    const is = { a: Number(t ? t.a : r.accepted) || 0, r: Number(t ? t.r : r.rejected) || 0, why: { ...(r.rejectReasons || {}) } };
    // one the engine knew before the pool's count began has shares from before it, too: they aren't in it
    const since = t ? Number(t.t0) || 0 : (Number(r.firstSeen) || 0) * 1000, isNew = since >= (Number(state.shareStatsStartedAt) || 0) - 60000;
    const was = said.get(short) || c.eng || (isNew ? { a: 0, r: 0 } : is), n = { accepted: Math.max(0, is.a - was.a), rejected: 0, stale: 0, sdiffSum: Math.max(0, ((Number((r.hs || {})['1m']) || 0) * secs) / 2 ** 32) };
    let bad = Math.max(0, is.r - was.r); if (!s.rejectReasons) s.rejectReasons = {}; if (bad > 0) c.lastRejectAt = Date.now();
    // 3.9.74: the engine reads a refused share in its pool's log at once, and asks the pool for the reasons only every ten seconds.
    // So most were counted without one, and it was never added: Gavin's S19 XP had 15 refused shares and a reason for 2 of them,
    // under "Having too many rejects on the app!" Those counted already get theirs when it comes
    let mute = Math.max(0, (Number(c.rejected) || 0) - Object.entries(c.rejectReasons).reduce((sum, [why, v]) => sum + (LATE.test(why) ? 0 : Number(v) || 0), 0));
    for (const [code, v] of Object.entries(is.why)) {
      const more = Math.max(0, (Number(v) || 0) - (Number((was.why || {})[code]) || 0)), m = Math.min(bad, more), before = Math.min(mute, more - m), why = REASONS[code] || code, late = LATE.test(why); if (!(m + before > 0)) continue;
      bad -= m; mute -= before; n[late ? 'stale' : 'rejected'] += m; if (late) { n.rejected -= before; n.stale += before; }
      plus(c.rejectReasons, why, m + before); plus(s.rejectReasons, why, m + before); c.lastRejectReason = why;
    }
    n.rejected += bad;                                                                      // those the engine gives no reason for (yet)
    for (const [k, total] of Object.entries(TOTALS)) { plus(c, k, n[k]); plus(s, total, n[k]); }
    c.eng = is; said.set(short, is);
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
    if (!state.shares) state.shares = {};
    const keep = new Set(), here = new Set();
    const nowMs = Date.now();
    // the seconds since the last look at the engine, once for each look (a longer gap isn't what the last minute was)
    const secs = workedAt && at > workedAt && at - workedAt <= 60000 ? (at - workedAt) / 1000 : 0; workedAt = at;
    for (const r of sv2Rows()) {
      const short = String(r.name || '').trim();
      if (!short) continue;
      let key = addr ? `${addr}.${short}` : short;
      const hs = r.hs || {};
      const lastMs = (Number(r.last) || 0) * 1000;
      // A miner on SV1 under the same name: two miners have two rows. One that went over to the other pool has one,
      // with its nickname, its picture and its last 24 hours (3.9.54): the one pool had no share from it since it is
      // with the other
      const v1 = state.workers[key];
      left.delete(short);
      if (v1 && v1.protocol !== 'sv2' && !((v1.lastSeen || Infinity) <= (Number(r.firstSeen) || 0) * 1000)) {
        if (lastMs <= (v1.fromSv2 || 0)) { left.add(short); continue; }
        key += ' (SV2)';
      }
      keep.add(key); here.add(short);
      names.set(key, short);
      if (state.removed && state.removed.has(key, Math.min(lastMs, nowMs))) { delete state.workers[key]; continue; }      // 3.9.63: taken off the list by hand
      // 3.9.19: a worker new to the shared state gets back its uptime
      // sparkline from before a restart (server.js keeps SV2 workers' apart)
      const saved = state.sv2StatusHistory && state.sv2StatusHistory[key];
      if (saved) delete state.sv2StatusHistory[key];
      const prev = state.workers[key] || { statusHistory: [], minerIcon: '▪', minerSource: 'unknown' }, listed = prev.protocol === 'sv2';
      if (Array.isArray(saved)) prev.statusHistory = saved.slice(-96);
      const online = isOn(r, nowMs);
      // 3.9.21: the pool's last share counts SV2 ones (the diagnostics' pool
      // check and the device API read it; with SV2 miners only it said "No
      // shares yet" and the diagnostics DEGRADED while they mined). Never ahead
      // of now: a miner's clock can be off.
      if (lastMs > 0) {
        const t = Math.min(lastMs, nowMs);
        if (!(state.shares.lastShareAt >= t)) state.shares.lastShareAt = t;
      }
      // the miner's own address: the Miner IP link, and its telemetry
      const ip = minerIp(r.ip) || prev.ip || null;
      if (ip && typeof onIp === 'function') { try { onIp(key, ip); } catch (_) {} }
      if (r.rental && typeof onRental === 'function') { try { onRental(key, r.rental, snap.boot || 0); } catch (_) {} }
      if (lastMs > 0 && typeof onLast === 'function') { try { onLast(key, Number(r.last)); } catch (_) {} }
      if (lastMs > (prev.lastSeen || 0) && typeof onShare === 'function') { try { onShare(key, Math.min(lastMs, nowMs)); } catch (_) {} }
      state.workers[key] = Object.assign(prev, {
        name: key, protocol: 'sv2',
        hashrate1m: Number(hs['1m']) || parseRate(r.hashrate), hashrate: prev.protocol === 'sv2' && Number.isFinite(prev.hashrate) ? prev.hashrate : Number(hs['1m']) || parseRate(r.hashrate),      // the one shown is speed.js's (3.9.55)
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
      const c = state.shareCounters[key] || {}, best = Number(r.best) || 0, was = Number(c.bestSinceReset) || 0, top = snap.sv2 && snap.sv2.bestBy;
      // 3.9.60: when its best came in: as it was seen to rise, or as the engine has it, for the best of all. One that it had
      // before (it was away, or the app was) has no time: Near Strikes said "just now" of those
      const bestAt = best === was ? c.bestAt || null : top && top.name === short && top.ts > 0 && Number(snap.sv2.best) === best ? top.ts * 1000 : listed && best > was && lastMs ? Math.min(lastMs, nowMs) : null;
      state.shareCounters[key] = Object.assign(c, {
        protocol: 'sv2', bestSdiff: best, bestSinceReset: best, bestAt,
        lastShareAt: lastMs || c.lastShareAt || 0, lastOkAt: Math.min(lastMs, nowMs) || c.lastOkAt || 0, firstSeen: (Number(r.firstSeen) || 0) * 1000 || c.firstSeen || nowMs,
        accepted: c.accepted || 0, rejected: c.rejected || 0, stale: c.stale || 0, rejectReasons: c.rejectReasons || {}, ...(port ? { port } : null),
      });
      // (a new connection has no name for the first seconds: it is counted once it has one, or goes without for a minute)
      if (!NAMELESS.test(short) || nowMs - (Number(r.firstSeen) || 0) * 1000 > 60000) countUp(state, short, c, r, secs);
    }
    // SV2 workers the engine no longer lists
    for (const [k, w] of Object.entries(state.workers)) {
      if (w && w.protocol === 'sv2' && !keep.has(k)) { delete state.workers[k]; names.delete(k); }
    }
    // Their shares stay counted, for 30 days, as those of a V1 miner that left (share-watcher.js). Their best is the
    // engine's to say: it forgets it after a block. One without a name has another counter each time it connects:
    // that isn't kept
    for (const [k, c] of Object.entries(state.shareCounters)) {
      if (!c || c.protocol !== 'sv2' || keep.has(k)) continue;
      if (NAMELESS.test(k)) delete state.shareCounters[k]; else { c.bestSdiff = 0; c.bestSinceReset = 0; }
    }
    if (said.size > here.size) for (const n of said.keys()) if (!here.has(n)) said.delete(n);
    // Effort: the round since our last block, SV1 and SV2 together (asicseer
    // restarts its own count at every solve; the engine service tracks the rest)
    if (Number.isFinite(Number(snap.roundShares))) {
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

  return { poll, apply, blocks, sv2Hashrate, sv2Sps, sv2Crew, health, nameFor, request, toSharedBlock, _snap: () => snap };
}

module.exports = { createEngineBridge, parseRate, minerIp };
