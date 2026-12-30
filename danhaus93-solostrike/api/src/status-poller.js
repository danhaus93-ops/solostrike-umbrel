const { parsePoolStatus, workerBestEver } = require('./pool-status');
const fs = require('fs-extra');
const path = require('path');
const { transformState } = require('./state-transform');
const { detectMinerBest, workerHealth } = require('./miner-detect');
const { getMetaForWorker } = require('./ua-tailer');
const { poolBestSinceReset } = require('./snapshots');
const { plain } = require('./speed');

function parseHashrate(s) {
  if (!s) return 0;
  const str = String(s);
  const num = parseFloat(str);
  if (isNaN(num)) return 0;
  // iter27c bug 4: defensive case-insensitive suffix match. ckpool emits
  // uppercase in practice but a future format change would silently turn
  // "1.2t" into 1.2 (off by 1e12). Normalize before checking.
  const last = str.charAt(str.length - 1).toUpperCase();
  if (last === 'E') return num * 1e18;
  if (last === 'P') return num * 1e15;
  if (last === 'T') return num * 1e12;
  if (last === 'G') return num * 1e9;
  if (last === 'M') return num * 1e6;
  if (last === 'K') return num * 1e3;
  return num;
}

function applyMinerDetection(wk, workername) {
  const meta = getMetaForWorker(workername);
  const ua = meta?.userAgent || null;
  const result = detectMinerBest(workername, ua);
  wk.minerType   = result.type;
  wk.minerIcon   = result.icon || '▪';
  wk.minerVendor = result.vendor;
  wk.minerSource = result.source;
  wk.userAgent   = ua;
  wk.ip          = meta?.ip || null;
}

function computeAverage(history, windowMs, of = (p) => p.hr) {
  if (!Array.isArray(history) || !history.length) return 0;
  const now = Date.now();
  const cutoff = now - windowMs;
  let sum = 0, count = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const p = history[i];
    if (!p || p.ts < cutoff) break;
    sum += (of(p) || 0);
    count++;
  }
  return count > 0 ? sum / count : 0;
}

// v1.12.0: parse a ckpool runtime/uptime field. ckpool's pool.status summary
// line carries "runtime" as integer seconds since the pool process started.
function parseRuntimeSeconds(summary) {
  const r = summary && (summary.runtime ?? summary.Runtime ?? summary.uptime);
  const n = Number(r);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

// opts.extraHashrate: hashrate the engine's own files don't see (LoneStrike
// Cash's SV2 pool), added to every pool window: { hr1m, hr5m, hr1h, hr1d }; and
// since 3.9.19 its shares a second, added to the engine's own SPS (the Strike
// Velocity card): { sps1m, sps5m, sps15m, sps1h }; and since 3.9.54 its miners
// and its best share: { workers, idle, users, best }. null: they aren't known (yet).
// opts.speed: how fast each miner and the pool are now, set when a look is complete (speed.js, 3.9.55).
function startStatusPoller(state, broadcast, logDir, onPoll, opts = {}) {
  const more = typeof opts.extraHashrate === 'function', born = Date.now(); let heard = !more;
  const extra = () => { try { const x = more ? opts.extraHashrate() : null; if (x) heard = true; return x || {}; } catch (_) { return {}; } };
  const speed = typeof opts.speed === 'function' ? opts.speed : plain;
  const poolStatus = path.join(logDir, 'pool/pool.status');
  const usersDir   = path.join(logDir, 'users');
  const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000;

  const HISTORY_INTERVAL_MS = 60 * 1000;
  const HISTORY_MAX_POINTS  = 1440;       // 24h at 1min
  const WEEK_MAX_POINTS     = 10080;      // 7d at 1min
  const WEEK_INTERVAL_MS    = 60 * 1000;
  let lastHistoryPush = 0;
  let lastWeekPush = 0;

  // v1.12.0: best-share-over-time ring buffer. ckpool only ever exposes the
  // CURRENT pool bestshare; to chart "are we getting closer to a block over
  // time" we sample it ourselves. Same 60s throttle + 1440-point (24h) cap
  // as spsHistory. Persistence across restarts is layered on by snapshots.js;
  // this in-memory buffer feeds the live Best Share — Trend chart.
  const BEST_INTERVAL_MS = 60 * 1000;
  let lastBestPush = 0;
  const WORKERS_INTERVAL_MS = 60 * 1000;
  let lastWorkersPush = 0;

  // 3.9.50: what the engine has added up itself since its first miner, over every
  // restart and found block: an address's work (its accepted difficulty), its best
  // share ever and when it first logged in, from its file in users/. A file that is
  // being written keeps what it said last. The Year in Review is told by the sum
  // (snapshots.js, yearSummary) where the daily snapshots begin too late.
  const kept = new Map();
  function keep(file, u) {
    const t = Number(u.authorised) * 1000, before = kept.get(file) || { work: 0, best: 0, since: 0 };
    kept.set(file, {
      work: Math.max(before.work, Number(u.shares) || 0),
      best: Math.max(before.best, workerBestEver(u), Number(u.bestshare) || 0),
      since: t > Date.UTC(2020, 0, 1) && t <= Date.now() ? t : before.since,
    });
  }
  function addUp() {
    const all = [...kept.values()], times = all.map((k) => k.since).filter(Boolean);
    return { work: all.reduce((n, k) => n + k.work, 0), best: all.reduce((m, k) => Math.max(m, k.best), 0), since: times.length ? Math.min(...times) : 0 };
  }

  // v1.11.8: decouple poll cadence from broadcast cadence.
  // Poll ckpool's status files every 2s for fresh internal state, but
  // throttle WebSocket broadcasts to a minimum 3s interval so we don't
  // hammer connected clients. Net effect: dashboard updates ~1.7× faster
  // than the previous 5s cadence with only 1.7× the prior WS bandwidth
  // (vs 2.5× if we broadcast on every poll). ckpool itself only refreshes
  // pool.status every UPDATE_INTERVAL (=20s in our docker-compose), so
  // polling faster than ckpool refreshes is cheap — file-cache reads only.
  const POLL_INTERVAL_MS          = 2000;
  const BROADCAST_MIN_INTERVAL_MS = 3000;
  let lastBroadcastAt = 0, sentPeers = null, sentPeersAt = 0;

  // 3.9.24: the engine (ckpool, or asicseer-pool on Cash) rewrites
  // pool.status and the users/ files every minute. Older than this, it isn't
  // running (stopped, or crashing as it starts), and what the files last said
  // is not today's hashrate: it is shown as 0 (and charted, and counted in the
  // day's average) until the engine writes them again. Before, a dead engine's
  // last hashrate stayed on the dashboard as if it were mining.
  const ENGINE_STALE_MS = 5 * 60 * 1000;
  let wasStale = false;

  if (!Array.isArray(state.hashrate.week)) state.hashrate.week = [];
  if (!state.hashrate.averages) state.hashrate.averages = {};
  // v1.12.0: ensure the new pool-internals containers exist so transformState
  // and the UI never read undefined.
  if (!state.pool) state.pool = {};
  if (!Array.isArray(state.shares.bestHistory)) state.shares.bestHistory = [];
  if (!Array.isArray(state.pool.workersHistory)) state.pool.workersHistory = [];

  function cleanupStaleWorkers() {
    const now = Date.now();
    // v1.11.1 BUG FIX: workers dropped by ckpool (socket disconnect, miner
    // powered off, network drop) disappear from the user files entirely, so
    // the file-scan loop above never touches them again. Previously this meant
    // they kept whatever status they had last — typically 'online' — until
    // the 24h delete threshold hit. The offline-warning banner relies on
    // status transitioning online → offline, so the banner never fired for
    // these workers. Fix: age any worker offline whose lastSeen is older
    // than the same 120s threshold used for live workers above (line 215).
    const OFFLINE_THRESHOLD_MS = 120 * 1000;
    for (const key of Object.keys(state.workers)) {
      const w = state.workers[key];
      if (!w) continue;
      // Age-out: mark offline if we haven't seen a share in >120s
      if (w.lastSeen && (now - w.lastSeen) > OFFLINE_THRESHOLD_MS && w.status !== 'offline') {
        w.status = 'offline';
        w.health = workerHealth(w);
      }
      // Original cleanup: delete after 24h
      if (w.lastSeen && (now - w.lastSeen) > STALE_THRESHOLD_MS) {
        delete state.workers[key];
      }
    }
  }

  const best = (p) => (Number.isFinite(p.now) ? p.now : p.hr);
  function refreshAverages() {
    const shortHist = state.hashrate.history || [];
    const longHist  = state.hashrate.week    || [];
    state.hashrate.averages = {
      // 3.9.55: the short ones from what is known best of each minute. An hour's shares are as good, and it is what arrived
      hr1m:  computeAverage(shortHist,      60 * 1000, best),
      hr5m:  computeAverage(shortHist,  5 * 60 * 1000, best),
      hr15m: computeAverage(shortHist, 15 * 60 * 1000, best),
      hr1h:  computeAverage(shortHist, 60 * 60 * 1000),
      hr6h:  computeAverage(shortHist,  6 * 60 * 60 * 1000),
      hr24h: computeAverage(shortHist, 24 * 60 * 60 * 1000),
      hr7d:  computeAverage(longHist,   7 * 24 * 60 * 60 * 1000),
    };
  }

  async function poll() {
    try {
      let engineStale = false;
      if (await fs.pathExists(poolStatus)) {
        try {
          const age = Date.now() - (await fs.stat(poolStatus)).mtimeMs;
          engineStale = age > ENGINE_STALE_MS;
          state.pool.statusAgeSec = Math.max(0, Math.round(age / 1000));
        } catch (_) {}
        state.pool.stale = engineStale;
        if (engineStale !== wasStale) {
          wasStale = engineStale;
          console.warn(engineStale
            ? `[StatusPoller] the engine has not updated ${poolStatus} for ${state.pool.statusAgeSec}s: it is not running; its hashrate shows as 0 until it does`
            : '[StatusPoller] the engine is updating its status again');
        }
        const content = await fs.readFile(poolStatus, 'utf8');
        // ckpool writes 3 lines, asicseer-pool (Cash) 4: see pool-status.js
        const parsed = (() => { try { return parsePoolStatus(content); } catch (e) { return { error: e }; } })();
        if (parsed) {
          try {
            if (parsed.error) throw parsed.error;
            const { summary, shares } = parsed;
            // a stopped engine's last rates are not current ones
            const rates = engineStale ? {} : parsed.rates;
            const ex      = extra();
            const hr      = parseHashrate(rates.hashrate1m) + (ex.hr1m || 0);
            state.hashrate.measured = hr;      // what is shown comes when the miners have been read, too (speed, below)

            const now = Date.now();
            // 3.9.54: the charts wait for that, a minute at most: at each start of LoneStrike Cash they had a point
            // without its SV2 miners in it, a notch down to 0 if it has no others
            const whole = heard || now - born > 60000;

            if (whole && now - lastHistoryPush >= HISTORY_INTERVAL_MS) {
              const list = state.hashrate.history, known = !engineStale && state.hashrate.current > 0 && hr > 0;
              list.push({ ts: now, hr, ...(known ? { now: state.hashrate.current } : null) }); if (list.length > 20) delete list[list.length - 21].now;
              if (state.hashrate.history.length > HISTORY_MAX_POINTS) {
                state.hashrate.history.shift();
              }
              lastHistoryPush = now;
            }

            if (whole && now - lastWeekPush >= WEEK_INTERVAL_MS) {
              state.hashrate.week.push({ ts: now, hr });
              if (state.hashrate.week.length > WEEK_MAX_POINTS) {
                state.hashrate.week.shift();
              }
              lastWeekPush = now;
            }

            refreshAverages();

            // ── v1.12.0: ckpool NATIVE pool-level windows ──────────────────
            // Previously we computed our own averages from history and ignored
            // ckpool's own windowed rates. ckpool's "rates" line carries
            // authoritative hashrate1m/5m/15m/1hr/6hr/1d/7d; the "summary"
            // line carries Idle/Disconnected and runtime; the "shares" line
            // carries SPS1m/5m/15m/1h. Surface all of them under state.pool
            // for the Pool Internals page (Page 2). These are the pool's OWN
            // numbers, distinct from the history-derived averages above.
            state.pool.hashrateWindows = {
              hr1m:  parseHashrate(rates.hashrate1m)  + (ex.hr1m || 0),
              hr5m:  parseHashrate(rates.hashrate5m)  + (ex.hr5m || 0),
              hr15m: parseHashrate(rates.hashrate15m) + (ex.hr5m || 0),
              hr1h:  parseHashrate(rates.hashrate1hr) + (ex.hr1h || 0),
              hr6h:  parseHashrate(rates.hashrate6hr) + (ex.hr1h || 0),
              hr1d:  parseHashrate(rates.hashrate1d)  + (ex.hr1d || 0),
              hr7d:  parseHashrate(rates.hashrate7d)  + (ex.hr1d || 0),
            };
            // % of pool peak — the highest of the windows is the reference.
            {
              const w = state.pool.hashrateWindows;
              const peak = Math.max(w.hr1m, w.hr5m, w.hr15m, w.hr1h, w.hr6h, w.hr1d, w.hr7d, 1);
              state.pool.hashrateWindowPct = {
                hr1m:  +(w.hr1m  / peak * 100).toFixed(1),
                hr5m:  +(w.hr5m  / peak * 100).toFixed(1),
                hr15m: +(w.hr15m / peak * 100).toFixed(1),
                hr1h:  +(w.hr1h  / peak * 100).toFixed(1),
                hr6h:  +(w.hr6h  / peak * 100).toFixed(1),
                hr1d:  +(w.hr1d  / peak * 100).toFixed(1),
                hr7d:  +(w.hr7d  / peak * 100).toFixed(1),
              };
              state.pool.hashratePeak = peak;
            }
            // SPS windows — ckpool exposes all four; we previously kept only 1m.
            const sps = engineStale ? {} : shares;
            state.pool.spsWindows = {
              sps1m:  (sps.SPS1m  || 0) + (ex.sps1m || 0),
              sps5m:  (sps.SPS5m  || 0) + (ex.sps5m || 0),
              sps15m: (sps.SPS15m || 0) + (ex.sps15m || 0),
              sps1h:  (sps.SPS1h  || sps.SPS1hr || 0) + (ex.sps1h || 0),
            };
            // Connection states + runtime from the summary line.
            const conn = engineStale ? {} : summary;   // nothing is connected to a stopped engine
            state.pool.users        = Math.max(conn.Users || 0, ex.users || 0);      // both pools pay one address
            state.pool.workers      = (conn.Workers || 0) + (ex.workers || 0);
            state.pool.idle         = (conn.Idle || 0) + (ex.idle || 0);
            state.pool.disconnected = conn.Disconnected  || 0;
            state.pool.runtimeSec   = parseRuntimeSeconds(conn);
            state.pool.lastUpdate   = summary.lastupdate || summary.lastUpdate || Math.floor(now / 1000);
            state.pool.lastPolledAt = now;
            // v1.12.x: rolling workers+users history for the Page-2 trend.
            // {ts, workers, users}. One sample/min, 24h cap — mirrors bestHistory.
            (() => {
              if (!Array.isArray(state.pool.workersHistory)) state.pool.workersHistory = [];
              if (!whole || now - lastWorkersPush < WORKERS_INTERVAL_MS) return;
              state.pool.workersHistory.push({ ts: now, workers: state.pool.workers || 0, users: state.pool.users || 0 });
              if (state.pool.workersHistory.length > HISTORY_MAX_POINTS) {
                state.pool.workersHistory.splice(0, state.pool.workersHistory.length - HISTORY_MAX_POINTS);
              }
              lastWorkersPush = now;
            })();
            // ───────────────────────────────────────────────────────────────

// v1.5.11: share-watcher owns acceptedCount/rejectedCount/stale fields
            // (real share counts from sharelogs). Status-poller only sets the
            // work-weighted accepted/rejected from ckpool's pool.status.
            state.shares.accepted = Number.isFinite(ex.round) ? ex.round : shares.accepted || 0;      // 3.9.54: in Cash, both pools' round: for a moment every two seconds it was the V1 pool's own
            state.shares.rejected = shares.rejected || 0;
            // 3.9.19: plus what the engine's own files don't see (LoneStrike
            // Cash's SV2 pool, from the engine bridge): an SV2 miner's shares
            // left every bar at 0
            const sps1m = (sps.SPS1m || 0) + (ex.sps1m || 0);
            state.shares.sps1m    = sps1m;
            // iter28-fix-F: spsHistory ring buffer for Strike Velocity card.
            // Sample once per ~60s (poller fires every 5s, so we throttle).
            // Cap at 1440 points = 24h.
            (() => {
              if (!Array.isArray(state.shares.spsHistory)) state.shares.spsHistory = [];
              const sps = sps1m;
              const last = state.shares.spsHistory[state.shares.spsHistory.length - 1];
              if (!whole || (last && (now - last.ts) < 50000)) return;
              state.shares.spsHistory.push({ ts: now, sps });
              if (state.shares.spsHistory.length > 1440) {
                state.shares.spsHistory.splice(0, state.shares.spsHistory.length - 1440);
              }
            })();
            state.bestshare            = Math.max(shares.bestshare || 0, ex.best || 0);
            state.totalWorkers         = state.pool.workers;
            state.totalUsers           = state.pool.users;

            // ── v1.12.0: best-share-over-time ring buffer (Best Share Trend) ─
            // ckpool only ever gives the CURRENT bestshare; to chart it over
            // time we sample on the same 60s cadence. The value is a running
            // session maximum, so the series is monotonic non-decreasing —
            // that's intentional: the chart shows "closest we've ever come,
            // climbing over the round."
            (() => {
              if (!Array.isArray(state.shares.bestHistory)) state.shares.bestHistory = [];
              if (now - lastBestPush < BEST_INTERVAL_MS) return;
              // Sample SoloStrike's best-since-reset (max over share counters),
              // not ckpool's cumulative bestshare, so the Best Share Trend
              // resets cleanly and matches the rest of the best-diff displays.
              state.shares.bestHistory.push({ ts: now, best: poolBestSinceReset(state) });
              if (state.shares.bestHistory.length > 1440) {
                state.shares.bestHistory.splice(0, state.shares.bestHistory.length - 1440);
              }
              lastBestPush = now;
            })();
          } catch (e) {
            // v1.8.3-rev29: was silently swallowed. If ckpool's pool.status
            // becomes malformed (disk full mid-write, partial flush, etc.),
            // dashboard would keep showing stale stats with no warning.
            console.warn('[StatusPoller] pool.status parse failed:', e.message);
          }
        }
      }

      if (await fs.pathExists(usersDir)) {
        const userFiles = await fs.readdir(usersDir);
        for (const userFile of userFiles) {
          const fullPath = path.join(usersDir, userFile);
          try {
            const stat = await fs.stat(fullPath);
            if (!stat.isFile()) continue;
            const data = await fs.readFile(fullPath, 'utf8');
            const userData = JSON.parse(data);
            keep(userFile, userData);
            if (!Array.isArray(userData.worker)) continue;
            for (const w of userData.worker) {
              const key = w.workername;
              if (!key) continue;
              // 3.9.63: taken off the list by hand, and no share from it since (removed.js)
              if (state.removed) {
                const own = state.shareCounters && state.shareCounters[key], landed = (own && Number(own.lastOkAt)) || 0;
                if (state.removed.has(key, Math.max((Number(w.lastshare) || 0) * 1000, landed <= Date.now() ? landed : 0))) { delete state.workers[key]; continue; }
              }
              if (!state.workers[key]) {
                state.workers[key] = {
                  name: key,
                  hashrate: 0, shares: 0, rejected: 0,
                  sharesCount: 0, rejectedCount: 0,
                  lastSeen: Date.now(), diff: 0, status: 'online',
                  bestshare: 0,
                  // v1.12.0: lifetime best (bestever) tracked separately from
                  // session bestshare for the Fleet Comparison "Best Ever" col.
                  bestever: 0,
                  minerType: null, minerIcon: '▪', minerVendor: null,
                  minerSource: 'unknown', userAgent: null,
                  ip: null,
                  health: 'green',
                  // iter28-fix-B: 24h online/offline history for uptime sparkline.
                  // 96 samples × 15min cadence = 24h coverage.
                  statusHistory: [],
                };
                applyMinerDetection(state.workers[key], key);
              }
              const wk = state.workers[key];
              // 3.9.54, LoneStrike Cash: this can be the row of a miner on the SV2 pool (cash/engine-bridge.js), which the
              // V1 pool lists from earlier days: its old numbers aren't that miner's. They threw its row away every two
              // seconds, once they were a day old, and its last 24 hours with it. One whose last share is the V1 pool's
              // went over to V1: until now it was off, for the hour in which the engine still lists it on SV2
              if (wk.protocol === 'sv2') { if (!((w.lastshare || 0) * 1000 > (wk.lastSeen || 0))) continue; delete wk.protocol; wk.fromSv2 = w.lastshare * 1000; }
              const live = engineStale ? {} : w;
              wk.hashrate1m     = parseHashrate(live.hashrate1m);      // hashrate, which is shown: speed, below
              wk.hashrate5m     = parseHashrate(live.hashrate5m);
              wk.hashrate1h     = parseHashrate(live.hashrate1hr);
              wk.hashrate24h    = parseHashrate(live.hashrate1d);
              wk.hashrate7d     = parseHashrate(live.hashrate7d);
              wk.shares         = w.shares         ?? wk.shares ?? 0;
              wk.rejected       = w.rejected       ?? wk.rejected ?? 0;
              wk.sharesCount    = w.sharesCount    || w.shares_count   || 0;
              wk.rejectedCount  = w.rejectedCount  || w.rejected_count || 0;
              wk.bestshare      = w.bestshare      || 0;
              // v1.12.0: bestever — ckpool's per-worker lifetime best diff.
              // Fall back to tracking the running max of bestshare if ckpool
              // doesn't emit a separate bestever field on this build.
              wk.bestever       = Math.max(wk.bestever || 0, workerBestEver(w), wk.bestshare || 0);
              // 3.9.62: the pool's list of miners has no difficulty in it, so this stood at 0 for all of them, and a slow one got
              // no longer to send its next share than a fast one (miner-care.js, webhooks.js): its last share's, from the share log
              const own = state.shareCounters && state.shareCounters[key];
              wk.diff           = w.lastdiff       || w.diff || (own && Number(own.lastDiff)) || wk.diff || 0;
              wk.lastSeen       = (w.lastshare || Math.floor(Date.now()/1000)) * 1000;
              // 3.9.54: the pool writes this file once a minute, its share log at once. Gavin, "Last share 47s" before
              // him and a share every five seconds: "Should it restart every time a new share lands?"
              const landed = state.shareCounters && state.shareCounters[key] ? Number(state.shareCounters[key].lastOkAt) || 0 : 0;
              if (landed > wk.lastSeen && landed <= Date.now()) wk.lastSeen = landed;
              const age = Date.now() - wk.lastSeen;
              // v1.8.3-rev27: bumped from 60s (rev26) to 120s. 60s caused
              // mass false-flag flapping when 7+ workers had natural share
              // intervals creeping near the threshold (e.g. during quiet
              // luck stretches or right after a block change resets work).
              // 120s gives ~4-7x margin over typical 17-32s share intervals
              // while still catching real outages within 2 minutes. To test
              // detection, power off a miner for >2 minutes.
              wk.status = age < 120 * 1000 ? 'online' : 'offline';
              wk.health = workerHealth(wk);

              // iter28-fix-B: push to statusHistory ring buffer once per ~15 min.
              // Throttle so duplicate pushes within 14m are skipped (poller fires
              // every 5s so without throttle we'd get 180 samples per 15min slot).
              if (!Array.isArray(wk.statusHistory)) wk.statusHistory = [];
              const lastSample = wk.statusHistory[wk.statusHistory.length - 1];
              const FIFTEEN_MIN_MS = 15 * 60 * 1000;
              if (!lastSample || (Date.now() - lastSample.ts) >= (FIFTEEN_MIN_MS - 60000)) {
                wk.statusHistory.push({ ts: Date.now(), status: wk.status });
                if (wk.statusHistory.length > 96) {
                  wk.statusHistory.splice(0, wk.statusHistory.length - 96);
                }
              }

              // refresh miner detection + IP on every poll — cheap and keeps IP fresh
              const prevSource = wk.minerSource;
              applyMinerDetection(wk, key);
              if (wk.minerSource === 'user-agent' && prevSource !== 'user-agent') {
                console.log(`[StatusPoller] Upgraded ${key} to UA-based detection: ${wk.minerType}`);
              }
            }
          } catch (e) {}
        }
        state.pool.sinceStart = addUp();
      }

      cleanupStaleWorkers();
      // v3.7.10: worker webhooks (online/offline/best share) read the fresh workers
      if (typeof onPoll === 'function') onPoll(state);
      speed(state);
      // v1.11.8: throttle WS broadcasts to 3s minimum even though we poll
      // every 2s. Internal state stays fresh for HTTP /api/state callers
      // and for the next eligible broadcast cycle; this keeps perceived
      // dashboard latency low while only modestly increasing WS bandwidth
      // (~1.7× the prior 5s cadence vs the 2.5× full-rate would cost).
      const now = Date.now();
      if (now - lastBroadcastAt >= BROADCAST_MIN_INTERVAL_MS) {
        lastBroadcastAt = now;
        // 3.9.51: with Pulse's list of pools when that has changed, every half minute at most, and less often a long one
        const list = state.networkStats && state.networkStats.peers, peers = Array.isArray(list) && list !== sentPeers && now - sentPeersAt >= Math.max(30000, list.length * 600);
        if (peers) { sentPeers = list; sentPeersAt = now; }
        broadcast({ type: 'STATE_UPDATE', data: transformState(state, { compact: true, peers }) });
      }
    } catch (e) {
      console.error('[StatusPoller]', e.message);
    }
  }

  // v1.11.8: poll every 2s (was 5s) so internal state stays fresh for the
  // HTTP API and so the next eligible broadcast tick has up-to-date data.
  // Broadcasts are throttled to ≥3s intervals inside poll() — see above.
  setInterval(poll, POLL_INTERVAL_MS);
  poll();
  console.log(`[StatusPoller] Started (poll ${POLL_INTERVAL_MS}ms, broadcast ≥${BROADCAST_MIN_INTERVAL_MS}ms, keep ${HISTORY_MAX_POINTS}pts/24h + ${WEEK_MAX_POINTS}pts/7d)`);
}

module.exports = { startStatusPoller };
