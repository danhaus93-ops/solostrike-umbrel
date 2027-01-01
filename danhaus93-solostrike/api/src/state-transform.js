// state-transform.js — formats internal state for the public API surface.
// v1.9.0: enriches each worker with `poolAlignment` AND `live` from the
// miner-poller cache. Both are null when polling is disabled or no result
// yet exists.

const { getAlignmentForWorker, getLiveForWorker } = require('./miner-poller');
const { detectFromAsicModel, kinOf, saysItIs } = require('./miner-detect');
const { withZmqStatus } = require('./zmq-status');
const { oddsFor, steadyHashrate } = require('./odds');
const { paysOther } = require('./validators');
const { troubleOf, farBehind } = require('./trouble');

// v1.12.x: when a worker's live telemetry includes the real chip ID
// (ESP-Miner ASICModel), upgrade its detected model — the physical chip is
// authoritative and overrides any earlier workername/UA guess.
function applyAsicModelUpgrade(w, live) {
  if (!live || !live.asicModel) return w;
  const kin = live.modelGuessed ? kinOf(w.name, w.userAgent, live.advanced && live.advanced.hostname) : null;
  if (kin) return { ...w, minerType: kin.type, minerIcon: kin.icon || w.minerIcon, minerVendor: kin.vendor, live: { ...live, model: kin.type } };
  const says = live.modelGuessed ? null : saysItIs(live.model, live.asicCount);
  if (says) return { ...w, minerType: says.type, minerIcon: says.icon || w.minerIcon, minerVendor: says.vendor, minerSource: 'its page' };
  // The chip upgrade is authoritative, but a 2× BM1370 GekkoAxe is electrically a
  // NerdQaxe++ — so fold every gekko signal (friendly model label, the already-
  // detected type, the worker name, the UA) into the hint. Without this, a worker
  // tagged ".gekko" or a gekko UA would get clobbered back to NerdQaxe++ here.
  const hint = [live.model, w.minerType, w.name, w.userAgent].filter(Boolean).join(' ');
  const det = detectFromAsicModel(live.asicModel, live.asicCount, hint, live.boardVersion);
  if (!det.type) return w;
  return { ...w, minerType: det.type, minerIcon: det.icon || w.minerIcon, minerVendor: det.vendor, minerSource: 'asic-model' };
}

// 3.9.45: from the difficulty and a steady hashrate of yours, not from the network's estimated hashrate (odds.js)
function computeOdds(state) {
  return oddsFor(steadyHashrate(state.hashrate), state.network?.difficulty);
}

// Hot Streak: how far this round is, how many blocks your work finds on average, and how that compares with what it found.
// 3.9.47: from the work the pool has counted, which it keeps over a restart. Until then it was the hashrate added up since
// the API had started, so after every update the gauge stood at 0.000000015% over a bar that said 0.043%.
function computeLuck(state) {
  const netDiff = state.network?.difficulty || 0;
  const found   = (state.blocks || []).length;
  if (!(netDiff > 0)) return { progress: 0, blocksExpected: 0, blocksFound: found, luck: null };
  const round  = Math.max(0, (state.shares?.accepted || 0) - (state._sharesAtLastBlock || 0)) / netDiff;
  const before = (state.snapshots?.blockEffort || []).filter((e) => e && Number.isFinite(e.effortPct));
  const blocksExpected = before.reduce((sum, e) => sum + e.effortPct / 100, 0) + round;
  // blocks from before the pool noted the work behind them are in `found`, but say nothing about luck
  const luck = before.length && blocksExpected >= 0.01 ? (before.length / blocksExpected) * 100 : null;
  return { progress: round * 100, blocksExpected, blocksFound: found, luck };
}

function computeTopFinders(state) {
  const blocks = state.netBlocks || [];
  if (!blocks.length) return [];
  const counts = new Map();
  for (const b of blocks) {
    const name = b.pool || 'Unknown';
    const prev = counts.get(name) || { name, count: 0, isSolo: b.isSolo };
    prev.count += 1;
    counts.set(name, prev);
  }
  return Array.from(counts.values()).sort((a, b) => b.count - a.count).slice(0, 5);
}

function computeBlockReward(state) {
  // iter27c bug 1+3: pollBitcoind() in server.js already writes the correct
  // reward to state.blockReward using getblocktemplate's coinbasevalue. We
  // were previously *overwriting* that with state.mempool.totalFeesBtc, which
  // is never populated → fees always rendered as 0.0000.
  //
  // Fix: prefer the values already on state.blockReward (whichever key shape
  // they came in as), fall back to state.mempool.totalFeesBtc if those are
  // missing, fall back to 0 last. Output both `base/fees` and
  // `subsidyBtc/feesBtc` keys so existing UI consumers (which destructure
  // both shapes defensively) keep working.
  const br = state.blockReward || {};
  const subsidyBtc = br.base ?? br.subsidyBtc ?? 3.125;
  const feesBtc    = br.fees ?? br.feesBtc ?? state.mempool?.totalFeesBtc ?? 0;
  const totalBtc   = br.totalBtc ?? (subsidyBtc + feesBtc);
  return {
    base: subsidyBtc,
    subsidyBtc,
    fees: feesBtc,
    feesBtc,
    totalBtc,
    totalSats: Math.round(totalBtc * 1e8),
  };
}

// v1.11.31: transformState accepts options. opts.compact=true strips
// the 90-day snapshots blob to keep WS broadcast payloads small (was
// ~134KB → now ~5-10KB). The HTTP /api/state endpoint always returns
// the full payload including snapshots, so the client gets them once
// on initial load and preserves them via merge logic in usePool.js
// across subsequent WS updates.
// v1.11.37: shares-flowing alignment proof. The URL-based fallback added in
// v1.11.31 doesn't work for Docker installs because os.networkInterfaces()
// inside the API container returns container bridge IPs (172.x.x.x), not
// the Umbrel host's LAN IP. When a miner reports redacted User credentials,
// the only way to "verify" alignment from inside the container is via the
// strongest possible signal: the miner is actively submitting shares that
// ckpool is accepting. If we see the worker name in shareCounters with a
// recent lastShareAt, the miner IS pointed at our pool — no IP match
// needed. Self-evident proof: they couldn't be in our share log if they
// weren't sending shares to us.
// 3.9.64: and one whose username is not the payout address, but that has sent a share since it was asked, is here, too.
function enhanceAlignmentWithShares(alignment, shareCounters, workerName) {
  if (!alignment) return alignment;
  if (alignment.status === 'misaligned' && alignment.lastCheckedAt) {
    const c = shareCounters && shareCounters[workerName];
    return c && c.lastShareAt > alignment.lastCheckedAt ? { ...alignment, status: 'aligned', matchedBy: 'shares-flowing' } : alignment;
  }
  if (alignment.status !== 'unverifiable' || alignment.error !== 'no_user_data') {
    return alignment;
  }
  const counter = shareCounters && shareCounters[workerName];
  if (!counter || !counter.lastShareAt) return alignment;
  const ageMs = Date.now() - counter.lastShareAt;
  // 5-minute freshness window. Shares older than this aren't strong
  // enough proof — the miner may have moved to a different pool.
  if (ageMs > 5 * 60 * 1000) return alignment;
  return {
    ...alignment,
    status: 'aligned',
    matchedBy: 'shares-flowing',
    lastShareAgo: Math.round(ageMs / 1000),
  };
}

const { yearSummary, reviewYear, poolBestSinceReset, poolBestBy } = require('./snapshots');

function transformState(state, opts) {
  const compact = opts && opts.compact === true;
  // 3.9.71: from a node that is still far behind, the difficulty (and all that follows from it) isn't the network's
  if (farBehind(state.sync)) state = { ...state, network: { ...state.network, difficulty: 0, hashrate: 0, hashrateWeek: 0, hashrateDay: 0 }, retarget: null, difficulty24h: null };
  // v1.10.1 SECURITY: explicitly strip sensitive fields before returning. The
  // /api/state endpoint is on Umbrel's app_proxy auth whitelist (no session
  // required), so anything we return here is reachable by anyone who can
  // reach the Umbrel host (LAN, Tailscale, exposed reverse proxy). The
  // payout address is PII and the webhooks list contains URLs that may
  // include bearer tokens. Both belong on the authenticated /api/config
  // endpoint instead.
  const {
    _avgState, _workerLastStatus, workers, shareCounters,
    payoutAddress,    // PII — exposed via /api/config (auth required) instead
    webhooks,         // URLs may contain Discord/Slack/ntfy webhook tokens
    // v1.11.32 FIX: snapshots was previously NOT destructured, so the
    // earlier ...(compact ? {} : { snapshots }) conditional was a no-op
    // (snapshots was still in ...rest). Now properly extracted so we can
    // omit it from compact broadcasts.
    snapshots: stateSnapshots,
    // v1.11.32: networkStats.peers can be 100-500 entries worldwide,
    // ~150 bytes each. Extract networkStats so we can rebuild it in
    // compact mode with peers omitted.
    networkStats: stateNetworkStats,
    // v1.11.32: state.blocks can hold up to 1000 mined blocks. Compact
    // broadcasts ship only the latest 20; full history available on
    // /api/state initial load. Client merge preserves the rest.
    blocks: stateBlocks,
    // v1.11.33 FIX: state.hashrate.history holds 1440 entries (24h @ 1min)
    // and state.hashrate.week holds up to 10080 entries (7d @ 1min).
    hashrate: stateHashrate,
    // v1.11.34 FIX (RUNTIME-VERIFIED): production /api/state diagnostic
    // showed actual bloat was elsewhere than I'd been targeting:
    //   shares          = 46KB (rejectReasons dict grows unbounded)
    //   sharelogCursors = 21KB (server-only bookkeeping, UI never reads)
    //   workers         = 57KB (statusHistory at 3.7KB × N workers)
    shares: stateShares,
    pool: statePool,
    sharelogCursors: _stateSharelogCursors,  // dropped entirely from output
    zmqTip: _stateZmqTip,                     // bookkeeping for zmq.status below
    outages: stateOutages, _outagesAt,        // 3.9.37: when each miner was off
    ...rest
  } = state;
  // netBlocks fallback (v1.5.7+) — when mempool.space is unreachable or privateMode,
  // synthesize netBlocks[0] from the locally-fetched latestBlock (from Bitcoin Core RPC)
  let netBlocks = Array.isArray(state.netBlocks) ? state.netBlocks : [];
  if (!netBlocks.length && state.latestBlock) {
    const lb = state.latestBlock;
    netBlocks = [{
      height: lb.height,
      timestamp: Math.floor((lb.timestamp || Date.now()) / 1000),
      pool: lb.miner || 'unknown',
      id: lb.hash,
      tx_count: null,
      reward: lb.reward != null ? Math.round(lb.reward * 1e8) : undefined,
      isSolo: /solostrike/i.test(lb.miner || ''),
    }];
  }
  // ── best-diff display source ───────────────────────────────────────────────
  // All best-diff displays (leaderboard, Best Difficulty card, Pool Best, worker
  // hero, ★ chips) read `bestshare`. We override it with SoloStrike's
  // best-since-reset (share-watcher) so a best-diff reset clears them all
  // consistently and they don't refill from ckpool. ckpool's cumulative best is
  // preserved as `bestshareLifetime` for the small lifetime readout.
  const _wBestReset = (n) => (((shareCounters || {})[n] || {}).bestSinceReset) || 0;
  const _poolBestReset = poolBestSinceReset(state);

  return {
    ...rest,
    // the header's ZMQ badge: off / error / waiting / live / missed (zmq-status.js)
    zmq: withZmqStatus(state.zmq, _stateZmqTip),
    // best-diff: show resettable since-reset value; keep ckpool lifetime aside
    bestshare: _poolBestReset,
    bestshareBy: poolBestBy(state),
    // (Cash's engine forgets its SV2 miners' best at a reset and after a block; the Pulse record has it)
    bestshareLifetime: Math.max(rest.bestshare || 0, state.cashEngine ? Number((state.bestDiffPulse || {}).d) || 0 : 0),
    pool: statePool ? (compact ? (() => {
      const { workersHistory, ...rest_p } = statePool;
      return { ...rest_p, workersHistoryTail: Array.isArray(workersHistory) ? workersHistory.slice(-10) : [] };
    })() : statePool) : undefined,
    // v1.10.1 SECURITY: expose only `hasAddress: boolean` (not the address
    // itself). UI's onboarding-detection check (`if (!poolState.payoutAddress)`)
    // is updated to use this boolean. Components needing the actual address
    // (StratumPanel for the copy-username feature) read it from /api/config
    // instead.
    hasAddress: !!payoutAddress,
    // v1.11.34: in compact mode strip per-worker statusHistory (3.7KB
    // each × 13 workers = 48KB!) and ship just the last 2 entries as
    // statusHistoryTail. Client appends them to its existing array
    // (deduped by ts). UptimeSparkline stays live, payload tiny.
    // shareEvents stays in compact (small, 267 bytes, drives striker
    // animations).
    workers: Object.values(workers || {}).map(w => {
      // v1.11.37: shares-flowing alignment fallback applied to both paths
      const rawAlignment = getAlignmentForWorker(w.name);
      const alignment = enhanceAlignmentWithShares(rawAlignment, shareCounters, w.name);
      const pays = paysOther(w.name, payoutAddress);    // 3.9.61: a block of this one pays another address
      if (compact) {
        const { statusHistory, ...wRest } = w;
        const live = getLiveForWorker(w.name);
        return applyAsicModelUpgrade({
          ...wRest,
          bestshare:     _wBestReset(w.name),
          bestshareLifetime: w.bestshare || 0,
          shareEvents:   (shareCounters || {})[w.name] || null,
          poolAlignment: alignment,
          pays,
          live,
          statusHistoryTail: Array.isArray(statusHistory) ? statusHistory.slice(-10) : [],
        }, live);
      }
      const live = getLiveForWorker(w.name);
      return applyAsicModelUpgrade({
        ...w,
        bestshare:     _wBestReset(w.name),
        bestshareLifetime: w.bestshare || 0,
        shareEvents:   (shareCounters || {})[w.name] || null,
        poolAlignment: alignment,
        pays,
        live,
      }, live);
    }),
    // 3.9.37: seven days of it is up to 13 KB, so a broadcast has it only for a
    // while after it changed; the page keeps what it has
    ...(!compact || Date.now() - (_outagesAt || 0) < 60e3 ? { outages: stateOutages || [] } : {}),
    // v3.6.4: window start for all resettable best-share displays, so the UI
    // can label session bests honestly ("since <date>") next to lifetime.
    shareStatsStartedAt:  state.shareStatsStartedAt || 0,
    odds:                 computeOdds(state),
    luck:                 computeLuck(state),
    retarget:             state.retarget  || null,
    netBlocks,
    latestBlock:          state.latestBlock || null,
    nodeInfo:             state.nodeInfo  || null,
    sync:                 state.sync      || null,
    trouble:              troubleOf(state),          // 3.9.71: what keeps the miners from mining, for the top of the screen
    privateMode:          state.privateMode || false,
    tempOverrides:        state.tempOverrides || {}, // v3.1.1: per-miner thresholds
    tempLimits:           state.tempLimits || null,  // 3.9.51: everybody's; null = the dashboard's own
    careSettings:         state.careSettings || null, // 3.9.51: whether a miner that hangs is started again
    care:                 state.care || null,        // 3.9.51: which are being looked after, and what was done
    trophies:             state.trophies || null,    // 3.9.51: the milestones reached (trophies.js)
    weekLuck:             state.weekLuck || null,    // 3.9.51: this pool's luck of the week (week-luck.js)
    minerModels:          state.minerModels || {},   // 3.9.34: the model picked for a miner
    minerPhotos:          state.minerPhotos || {},   // 3.9.52: the photo its owner took of it
    lang:                 state.lang || null,        // 3.9.46: what the pool itself writes in; null = never told
    currencies:           state.currencies || [],    // 3.9.47: the ones it reads a price in (prices.js)
    home:                 state.home || null,        // 3.9.51: { zone, currency }, for the weekly report; null = never told
    localMempoolReachable: state.localMempoolReachable || false,
    topFinders:           computeTopFinders(state),
    blockReward:          computeBlockReward(state),
    // v1.11.32: heavy fields ride only on /api/state (full), not WS broadcasts.
    // Client merge logic in usePool.js preserves last-known values.
    ...(compact ? {
      // Compact broadcast: ship only the latest 20 blocks (UI shows ~5 max
      // in the "latest blocks" strip; full history loads via /api/state).
      blocks: Array.isArray(stateBlocks) ? stateBlocks.slice(0, 20) : [],
      // Compact broadcast: networkStats WITHOUT full peers array but WITH
      // peerHeartbeats (pubkey → lastSeenAgoSec). Full peers (loc, hashrate,
      // etc) are preserved client-side from initial /api/state. The
      // heartbeat update is essential for the peer share-synthesis effect
      // in App.jsx — it triggers a new Poisson schedule whenever a peer's
      // lastSeenAgoSec resets to a smaller value (= they just rebroadcast).
      // Without this, peer firing animations stop after 4 minutes.
      // Cost: ~10 bytes × 20 active peers = 200 bytes vs 75KB for full peers.
      networkStats: stateNetworkStats
        ? (() => {
            // 3.9.51: the whole list now and then, when it has changed (status-poller.js). A page left open
            // showed the pools of the moment it was opened: new ones never came, and none of the numbers moved
            if (opts.peers) return stateNetworkStats;
            const { peers, ...rest_ns } = stateNetworkStats;
            const peerHeartbeats = Array.isArray(peers)
              ? peers
                  .filter(p => p && p.pubkey && Number.isFinite(p.lastSeenAgoSec))
                  .map(p => [p.pubkey, p.lastSeenAgoSec | 0])
              : [];
            return { ...rest_ns, peerHeartbeats };
          })()
        : undefined,
      // v1.11.33: hashrate without full history/week arrays. Charts need
      // those arrays to render, so we ship just the LAST N entries from
      // each as historyTail/weekTail. Client appends new points to its
      // existing arrays (deduped by ts). Chart stays live, payload tiny.
      // v1.11.38: tail size is now 10 (was 2). Reason: WS broadcasts every
      // 3s, samples written every 60s. A 5-minute disconnect window misses
      // 5 samples — a tail of 2 only catches 2, losing 3. Tail of 10
      // covers ≥10 minutes of disconnect transparently. Cost: ~150 bytes
      // extra per broadcast (10 entries × ~15 bytes vs 2 × 15). Trivial.
      // The new "full state on connect" welcome message (above) is the
      // primary defense; this is the secondary safety net.
      hashrate: stateHashrate ? {
        current:     stateHashrate.current     || 0,
        steady:      steadyHashrate(stateHashrate),
        averages:    stateHashrate.averages    || {},
        historyTail: Array.isArray(stateHashrate.history) ? stateHashrate.history.slice(-10) : [],
        weekTail:    Array.isArray(stateHashrate.week)    ? stateHashrate.week.slice(-10)    : [],
      } : undefined,
      // v1.11.34: shares.rejectReasons grows unbounded — accumulates every
      // unique rejection string ckpool ever emits. Production showed 46KB.
      // Cap to TOP 20 most-frequent reasons (covers >99% of rejects). Full
      // dictionary available via /api/state.
      //
      // v1.11.36: shares.spsHistory holds 1440 entries (24h @ 1min sampling)
      // at ~32 bytes each = ~46KB. This was the REAL culprit hiding in
      // state.shares all along — v1.11.34's rejectReasons cap was correct
      // but targeted the wrong field. Same fix as hashrate: ship last N
      // entries as spsHistoryTail, client appends to its existing array.
      // StrikeVelocityChart consumes shares.spsHistory.
      // v1.11.38: tail size is 10 (was 2), matching hashrate tails — covers
      // ≥10 minute disconnects without dropping samples.
      shares: stateShares ? (() => {
        // v1.12.0: bestHistory (Best Share Trend) gets the same tail treatment
        // as spsHistory — 1440 entries @ 1min would bloat every broadcast.
        const { rejectReasons, spsHistory, bestHistory, ...rest_s } = stateShares;
        const top = rejectReasons
          ? Object.entries(rejectReasons).sort((a,b)=>b[1]-a[1]).slice(0,20)
          : [];
        return {
          ...rest_s,
          rejectReasons: Object.fromEntries(top),
          spsHistoryTail: Array.isArray(spsHistory) ? spsHistory.slice(-10) : [],
          bestHistoryTail: Array.isArray(bestHistory) ? bestHistory.slice(-10) : [],
        };
      })() : undefined,
      // snapshots omitted in compact mode, but for the two short lists in it that a page
      // shows live, for a minute after they changed (card-records.js)
      ...(opts.strikes && stateSnapshots ? { snapshots: { closestCalls: stateSnapshots.closestCalls || [], blockEffort: stateSnapshots.blockEffort || [] } } : {}),
      // sharelogCursors omitted entirely (server-only bookkeeping)
    } : {
      blocks: stateBlocks || [],
      networkStats: stateNetworkStats || undefined,
      // steady: what the odds are worked out from, for the forecast that simulates another one
      hashrate: stateHashrate ? { ...stateHashrate, steady: steadyHashrate(stateHashrate) } : undefined,
      shares: stateShares || undefined,
      // 3.9.23: without the daily snapshots (400 days of them now; the
      // dashboard reads them only as this year-in-review summary)
      snapshots: stateSnapshots ? { ...stateSnapshots, daily: undefined } : { closestCalls: [], lastRollupDate: null },
      yearReview: (() => {
        const y = reviewYear();
        return y ? yearSummary(stateSnapshots, stateBlocks, y, state.bestshare, Date.now(), statePool && statePool.sinceStart, state.bestDiffPulse) : null;
      })(),
      // sharelogCursors still omitted from /api/state — UI never reads it
    }),
  };
}

module.exports = { transformState, computeBlockReward, applyAsicModelUpgrade };
