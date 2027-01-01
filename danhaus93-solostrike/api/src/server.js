// SoloStrike API server (v1.11.59 — privacy-aware)
const fs = require('fs-extra');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const http = require('http');
const WebSocket = require('ws');
const { keepRemarks, problemFacts, appOf } = require('./problem-report'), { createReports } = require('./reports'), reportMail = require('./report-mail');
const remarks = keepRemarks();      // 3.9.64: first of all, so a report knows what this server has warned of

// v1.11.x SAFETY: top-level error handlers. Without these, a single
// unhandled async error or uncaught exception silently kills the API
// process (Node's default behavior is exit-on-uncaught). The container
// would restart via Docker's restart policy, but the UI would show a
// connection blip until then. Now we:
//   - Log unhandled promise rejections (don't exit — these are often
//     false positives from libs and the process is usually still healthy)
//   - Log uncaught exceptions and exit cleanly (process state may be
//     corrupted; let Docker restart us fresh)
process.on('unhandledRejection', (reason, promise) => {
  console.error('[unhandledRejection]', reason && (reason.stack || reason.message || reason));
});
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err && (err.stack || err.message || err));
  // Give logs a moment to flush, then exit so Docker restarts us clean.
  setTimeout(() => process.exit(1), 100);
});

const { startStatusPoller }             = require('./status-poller');
const webhooks                          = require('./webhooks');
const { say, langOf }                   = require('./say');
const { createPrices, currencyOf, cleanCurrencies, addCurrency, MAIN: MAIN_CURRENCIES } = require('./prices');
const { startUaTailer, getAllMeta }     = require('./ua-tailer');
const { upsertMetaForWorker }           = require('./ua-tailer');
const { pollSv2Telemetry }              = require('./sv2-telemetry');
const { getSv2Pubkey }                  = require('./sv2-pubkey');
const { startMinerPoller, setEnabled: setMinerPollerEnabled,
        isEnabled: isMinerPollerEnabled, getAllAlignments, getAllLive,
        getAllRecords, getRecordForWorker, pollOne: pollOneMiner, getLiveForWorker } = require('./miner-poller');
const { createSpeed } = require('./speed');      // 3.9.55
const { buildDeviceSummary, createDeviceKeys } = require('./device-api');
const { transformState, computeBlockReward } = require('./state-transform');
const { createEngineName } = require('./engine-name');
const { createNextBlock, createReward, fromTemplate } = require('./block-reward');
const { createNetworkHashrate } = require('./odds');
const { forecast, WINDOW } = require('./retarget');
const { isValidPayoutAddress, isValidBchAddress, asSaved } = require('./validators');
const minerControl                      = require('./miner-control');
const { createTrophies, facts: trophyFacts } = require('./trophies');      // 3.9.51
const weekLuck = require('./week-luck');
const weekReport = require('./week-report');
const { createRemoved, createRenamed, carryOver, heirOf } = require('./removed');      // 3.9.63: offline miners taken off the list
const { createStrikeCheck } = require('./strike-check');      // 3.9.63: was a block found with LoneStrike?
const machine                           = require('./machine');      // 3.9.70: an Antminer's page, for a phone
const { createMinerCare, cleanCare, limitsOf, poolOf } = require('./miner-care');      // 3.9.51: restarts one that hangs, says when one is too hot
const { createSmartPlugs } = require('./plugs');      // 3.9.64: cuts its power where that is not enough
const { mergeMinerModels }              = require('./miner-models');
const { createMinerPhotos, mergeMinerPhotos, LARGEST: LARGEST_PHOTO } = require('./miner-photos');
const { createOutageLog, createStrikeWatch, noteSolo, createEpochs, cleanPrice, cleanWatts } = require('./card-records');
const {
  loadSnapshots,
  mergeSnapshots,
  captureDailySnapshot,
  refreshDailySnapshot,
  updateClosestCalls,
  syncBlockEffort,
  sampleBestTrend, poolBestSinceReset,
} = require('./snapshots');
const { writeJsonAtomic }               = require('./json-file');
const { initBestDiffTracker, getBestDiffTracker } = require('./best-diff');
const { startStratumHealthPoller, getStratumHealth } = require('./stratum-health');
const { startBlockWatcher, makeLookupBlock } = require('./block-watcher');
const { createChainCheck } = require('./chain-check');
const { startShareWatcher, findShareByDiff, landedAt } = require('./share-watcher');
const { createBeats, LAG: BEAT_LAG } = require('./share-beat');
const { createHuntShares, detailOf } = require('./hunt-shares');      // 3.9.55
const { noteNodeTip, zmqStatus } = require('./zmq-status');
const { startNetworkStats, ownCensusCounts } = require('./network-stats');
const { lsPlatform } = require('./platform');
const { COIN, isCash } = require('./coin');

const PORT          = parseInt(process.env.PORT, 10) || 3001;
const CKPOOL_LOG_DIR = process.env.CKPOOL_LOG_DIR || '/var/log/ckpool';
const CKPOOL_CONFIG_DIR = process.env.CKPOOL_CONFIG_DIR || '/etc/ckpool';
const CKPOOL_CONFIG_FILE = path.join(CKPOOL_CONFIG_DIR, 'ckpool.conf');
const CONFIG_DIR     = process.env.CONFIG_DIR || '/app/config';
const CONFIG_FILE    = path.join(CONFIG_DIR, 'config.json');
const PERSIST_FILE   = path.join(CONFIG_DIR, 'persist.json');
const HOOKS_FILE     = path.join(CONFIG_DIR, 'webhooks.json');
const MAX_HOOKS      = 16;
const MAX_WS_CLIENTS = 100;

// Bitcoin Core RPC (private mode uses ONLY this)
const RPC_HOST = process.env.BITCOIN_RPC_HOST || '10.21.21.8';
const RPC_PORT = parseInt(process.env.BITCOIN_RPC_PORT || '8332', 10);
const RPC_USER = process.env.BITCOIN_RPC_USER || 'umbrel';
const RPC_PASS = process.env.BITCOIN_RPC_PASS || '';

// Internal Mempool app (private mode allowed)
const INTERNAL_MEMPOOL = process.env.UMBREL_INTERNAL_MEMPOOL_URL || '';
const ZMQ_HASHBLOCK_URL = process.env.BITCOIN_ZMQ_HASHBLOCK || null;

// Status output URL (only used when private mode is OFF)
const { createOracle } = require('./utxoracle'); // v3.1.0: UTXOracle v8 port (private-mode price)

const PUBLIC_FEES_URL    = 'https://mempool.space/api/v1/fees/recommended';
const PUBLIC_BLOCKS_URL  = 'https://mempool.space/api/v1/blocks';

let networkStatsController = null;
let renamed = createRenamed(), strikeCheck = null;      // 3.9.63: both with what was kept of them, from main()

// ── State ──────────────────────────────────────────────────────────────────
const state = {
  status: 'starting',
  payoutAddress: null,
  coin: COIN.id,   // 'btc' or 'bch' (LoneStrike Cash), fixed per install
  engine: null,    // 3.9.57: { name, version } of the engine that runs (engine-name.js)
  poolName: 'SoloStrike',
  privateMode: false,
  tempOverrides: {}, // v3.1.1: per-miner temp alert thresholds { name: { amber, red } }
  minerModels: {},   // 3.9.34: the model picked for a miner { name: id } (miner-models.js)
  minerPhotos: {},   // 3.9.52: the photo its owner took of it { name: id } (miner-photos.js)
  lang: null,        // 3.9.46: the language a dashboard was set to, for what the pool writes itself (say.js)
  hashrate: { current: 0, history: [], week: [] },
  workers: Object.create(null),   // 3.9.66: by their names, which can be any: with nothing in it that has a name already
  network: { height: 0, difficulty: 0, hashrate: 0 },   // hashrate, and what it is over: odds.js
  blockReward: { totalBtc: 0, base: 0, fees: 0, subsidyBtc: 0, feesBtc: 0, totalSats: 0 },
  mempool: { totalFeesBtc: 0, feeRate: null, feeFast: null, feeMid: null, feeLow: null },
  prices: {},                    // what a coin is worth, by currency (prices.js)
  currencies: MAIN_CURRENCIES,   // 3.9.47: the ones the pool reads a price in; a dashboard with another one says so
  blocks: [],
  // v3.9.0: blocks found and lost (rejected, never submitted), newest first,
  // and while ckpool retries a block its node isn't answering, what it's doing
  blockIssues: [],
  blockSubmit: null,
  netBlocks: [],
  topFinders: [],
  closestCalls: [],
  bestshare: 0,
  shares: { acceptedCount: 0, rejectedCount: 0, stale: 0, rejectReasons: {}, sps1m: 0, spsHistory: [], acceptedSdiffSum: 0, lastShareAt: null },
  uptime: 0,
  startedAt: Date.now(),
  // v1.8.4: rolling error counter for the System Health card. Incremented
  // by the error-handler middleware (registered after all other middleware).
  // `lastHour` resets every 60min. `recent` keeps the last 10 errors with
  // {ts, msg, path} for the detailed-diagnostic modal.
  errorCount: { lastHour: 0, recent: [] },
  odds: { perBlock: 0, expectedDays: null, perDay: 0, perWeek: 0, perMonth: 0 },
  luck: { progress: 0, blocksExpected: 0, blocksFound: 0, luck: null },
  retarget: null,
  nodeInfo: null,
  zmq: null,
  sync: null,
  snapshots: { daily: [], closestCalls: [], lastRollupDate: null, blockEffort: [], bestTrend: [] },
  // v1.12.0: live block-effort ring (newest-first); snapshots persists it
  blockEffortHistory: [],
  // v1.12.0: round-share baseline for effort calc (set on each block solve)
  _sharesAtLastBlock: 0,
  shareCounters: Object.create(null),
  sharelogCursors: {},
  webhooks: [],
  shareStatsStartedAt: 0,
  version: '3.9.73',
  // Compose/manifest version — bump only when umbrel-app.yml or docker-compose.yml
  // change in ways that require Umbrel to re-read them. Soft updates leave this
  // untouched; hard updates bump this so the UI banner can prompt the user to
  // open Umbrel for the update.
  composeVersion: '1.8.5',
  // Update urgency — drives banner styling. 'normal' (amber), 'recommended' (cyan),
  // 'critical' (red). Set per release.
  urgency: 'normal',
  // Short release notes shown when user expands the update banner.
  // Keep concise — markdown-style bullets work fine, displayed as plain text.
  releaseNotes:
    "• Mobile carousel — swipe horizontally between cards, each fills the screen\n" +
    "• Tappable position dots at the bottom show which card you're on\n" +
    "• Stratum card auto-jumps to FIRST position for new users (until configured)\n" +
    "• Once Stratum is set up, it rotates to LAST and stays out of your daily view\n" +
    "• Desktop view unchanged — keeps the existing multi-column grid",
};

// LoneStrike Cash is released on its own: its compose file passes its version
const LS_VERSION = state.version;      // LoneStrike's own, also in LoneStrike Cash
if (isCash && /^\d+(\.\d+){1,3}$/.test(String(process.env.LS_APP_VERSION || '').trim())) {
  state.version = String(process.env.LS_APP_VERSION).trim();
}

let cfg = {};
let wsClients = 0;

function broadcast(msg) {
  const data = JSON.stringify(msg);
  // v1.11.x BACKPRESSURE: skip clients whose send buffer is over 1MB.
  // Without this, a slow mobile client (poor WiFi / backgrounded PWA) can
  // accumulate unsent frames in ws.bufferedAmount forever, growing the API
  // process's memory until the OS or Node OOMs. At ~5-50KB per state push
  // and 2-3 pushes/sec, 1MB is ~20-200 messages backlogged before we skip.
  // Normal clients sit at bufferedAmount = 0; this only kicks in when a
  // client is already in trouble. They'll catch up on the next broadcast
  // once their buffer drains, or get fresh state on reconnect.
  wss.clients.forEach(c => {
    if (c.readyState === WebSocket.OPEN && c.bufferedAmount < 1_000_000) {
      try { c.send(data); } catch {}
    }
  });
}

// 3.9.54: an open page is told of a share when it lands, so that "Last share" starts over with it: once a second at
// most, the forty miners heard last. (What a restart finds in the log from before is no news.)
let landed = new Map(), landedTimer = null, landedTold = 0;
function shareLanded(worker, at) {
  if (!worker || !(Date.now() - at < 120e3)) return;
  landed.delete(worker); landed.set(worker, at);
  if (landedTimer) return;
  landedTimer = setTimeout(() => {
    const w = [...landed].slice(-40); landed = new Map(); landedTimer = null; landedTold = Date.now();
    if (wss.clients.size) broadcast({ type: 'SHARES', data: { now: landedTold, lag: BEAT_LAG, w } });
  }, Math.max(100, landedTold + 1000 - Date.now()));
}
// and of the beat each one has: the moment its sound is heard, it strikes in The Hunt and "Last share" starts over
// 3.9.55: the latest are kept with their nonces and hashes, for LoneStrike's Nonce Field and Hash Ticker (LoneStrike Cash has neither)
const huntShares = isCash ? null : createHuntShares({ hashrate: () => state.hashrate && state.hashrate.current });
const beats = createBeats({ tell: (list) => { if (huntShares) huntShares.told(list); if (wss.clients.size) broadcast({ type: 'BEATS', data: list }); } });
const rentalOf = (k) => (k && rentals && rentals.is(k) ? k : '');      // for its own card
const newBest = (d) => { const was = poolBestSinceReset(state); return was > 0 && d > was; };

// ── Config loaders ────────────────────────────────────────────────────────
// 3.9.24: a saved file that can't be read is copied aside before anything is
// written over it, so whatever it held can still be recovered by hand.
async function keepUnreadable(file, err) {
  const copy = `${file}.unreadable-${Date.now()}`;
  try {
    await fs.copy(file, copy);
    console.error(`${path.basename(file)} could not be read (${err && err.message}); kept a copy as ${path.basename(copy)}`);
  } catch (e) { console.error(`${path.basename(file)} could not be read (${err && err.message})`); }
}
async function loadConfig() {
  try {
    if (await fs.pathExists(CONFIG_FILE)) return await fs.readJson(CONFIG_FILE);
  } catch (e) { await keepUnreadable(CONFIG_FILE, e); }
  return {};
}
// 3.9.43: a backup was loaded (/api/backup/import) and waits for the restart: from then on nothing
// this process knows is written over it. It was: every stop saves on its way out, and a timer each
// minute, so of a backup's history nothing was ever left after the restart it asks for.
let restored = false;
async function saveConfig() {
  if (restored) return;
  try {
    await writeJsonAtomic(CONFIG_FILE, cfg);
  } catch (e) { console.error('saveConfig failed:', e.message); }
}

// v1.11.56: write the user's payout address into ckpool.conf.
//
// Background: on a fresh install the init-permissions container generates
// ckpool.conf with a placeholder btcaddress (the user hasn't run the
// onboarding wizard yet when init runs). This function rewrites ckpool.conf
// with the real address once the user provides it, so the config's
// btcaddress matches reality.
//
// Note on payouts: ckpool runs in --btcsolo mode, where the payout address
// is taken from each miner's stratum USERNAME (e.g. "bc1q...workername"),
// NOT from this config field. So payouts already route correctly to the
// miner-supplied address regardless of what's here. The btcaddress field
// is the FALLBACK used only if a miner connects without a valid-address
// username — keeping it set to the user's real address means even that
// fallback pays the user, never the placeholder.
//
// Note on timing: ckpool reads its config only at process start, so a
// rewrite here takes effect on the next ckpool restart (app update/reboot).
// We intentionally do NOT try to restart ckpool from the api — that would
// require Docker socket access, which we avoid for security. The api has
// /etc/ckpool mounted read-write (see docker-compose) and runs as the same
// UID (1000) that owns the file, so the write itself always succeeds.
async function writeCkpoolConf() {
  if (isCash) {
    // LoneStrike Cash: asicseer-pool's container rebuilds its own config from
    // files it watches (cash/engine-config.js); the address is the only one
    // this API owns, and the pool restarts when it changes.
    try {
      if (cfg.payoutAddress && require('./cash/engine-config').writeAddress(cfg.payoutAddress)) {
        console.log(`[cash] payout address set to ${cfg.payoutAddress}; the pool restarts with it`);
      }
    } catch (e) { console.error('[cash] could not save the payout address for the pool:', e.message); }
    return;
  }
  try {
    if (!cfg.payoutAddress) return; // nothing to write yet
    // v3.8.0: start from the existing conf so keys this function does not
    // own (sv2url, sv2 key paths, future engine keys) survive the rewrite.
    let existing = {};
    try { existing = await fs.readJson(CKPOOL_CONFIG_FILE); } catch (_) {}
    const conf = {
      ...existing,
      btcd: [{
        url:  `${RPC_HOST}:${RPC_PORT}`,
        auth: RPC_USER,
        pass: RPC_PASS,
      }],
      btcaddress:      cfg.payoutAddress,
      btcsig:          process.env.POOL_SIGNATURE || 'LoneStrike on Umbrel/',
      blockpoll:       parseInt(process.env.BLOCKPOLL || '50', 10),
      update_interval: parseInt(process.env.UPDATE_INTERVAL || '20', 10),
      serverurl:       ['0.0.0.0:3333', '0.0.0.0:3334', '0.0.0.0:4334'],
      mindiff:         parseInt(process.env.MIN_DIFFICULTY || '1', 10),
      startdiff:       parseInt(process.env.START_DIFFICULTY || '10000', 10),
      maxdiff:         parseInt(process.env.MAX_DIFFICULTY || '0', 10),
      highdiff:        parseInt(process.env.HIGH_DIFFICULTY || '500000', 10),
      logdir:          '/var/log/ckpool',
      zmqblock:        ZMQ_HASHBLOCK_URL || '',
    };
    // 3.9.24: whole or not at all (ckpool reads it when it restarts), keeping
    // the file's 640 mode: it holds the node's RPC password
    await writeJsonAtomic(CKPOOL_CONFIG_FILE, conf);
    console.log(`[ckpool-conf] wrote ${CKPOOL_CONFIG_FILE} with btcaddress=${cfg.payoutAddress} (takes effect on next ckpool restart)`);
  } catch (e) {
    // Non-fatal: persist.json still has the address, payouts still work via
    // miner username. Log and continue so the wizard never errors out.
    console.error('[ckpool-conf] writeCkpoolConf failed:', e.message);
  }
}
// 3.9.24: what persist.json last held, read or written. If the file can't be
// read when a save merges into it, the save merges into this instead. Before,
// it merged into nothing, and the file kept only that one save's keys.
let _persistMirror = null;
let _persistKeptAside = false;
async function loadPersist() {
  try {
    if (await fs.pathExists(PERSIST_FILE)) {
      const p = await fs.readJson(PERSIST_FILE);
      if (p && typeof p === 'object') { _persistMirror = p; return p; }
    }
  } catch (e) { _persistKeptAside = true; await keepUnreadable(PERSIST_FILE, e); }
  return {};
}
// v1.8.3-rev29: serialize savePersist calls. Multiple async sources
// (block-watcher, share-watcher, network-stats, daily snapshot rollup at UTC
// midnight, periodic history save every 60s, hooks) all write to persist.json.
// The read-modify-write pattern below has no atomicity guarantees — without
// serialization, concurrent calls can clobber each other's changes (last-
// writer-wins). The chain ensures one-at-a-time execution; queued callers
// await the previous write naturally via the chain head.
let _persistChain = Promise.resolve();
async function savePersist(obj) {
  _persistChain = _persistChain.then(async () => {
    if (restored) return;
    try {
      let existing = _persistMirror || {};
      try {
        if (await fs.pathExists(PERSIST_FILE)) existing = await fs.readJson(PERSIST_FILE);
      } catch (e) {
        if (!_persistKeptAside) { _persistKeptAside = true; await keepUnreadable(PERSIST_FILE, e); }
      }
      const merged = { ...existing, ...(obj || {}) };
      // 3.9.24: whole or not at all (json-file.js). A full disk used to leave
      // it empty or cut off, and everything in it was lost.
      // 3.9.53: without line breaks and indents, which were two fifths of what went to the disk three times a minute
      await writeJsonAtomic(PERSIST_FILE, merged, { spaces: 0 });
      _persistMirror = merged;
    }
    catch (e) { console.error('savePersist failed:', e.message); }
  });
  return _persistChain;
}

function cfgPublic() {
  return {
    poolName: cfg.poolName || 'SoloStrike',
    privateMode: !!cfg.privateMode,
    privacy: { ...(cfg.privacy || {}) },
    tempOverrides: cfg.tempOverrides || {},
    tempLimits: cfg.tempLimits || null,
    careSettings: cleanCare(null, cfg.care),        // state.care is what is being done about a miner
    minerModels: cfg.minerModels || {},
    minerPhotos: cfg.minerPhotos || {},
    hasAddress: !!cfg.payoutAddress,
  };
}

// v1.10.1 SECURITY: cfgPrivate is the authenticated companion to cfgPublic.
// Returned ONLY by /api/config (which Umbrel's app_proxy gates behind a
// session token — see PROXY_AUTH_WHITELIST in docker-compose.yml: /api/config
// is NOT in that list, so it requires session). Includes the payout address
// so the StratumPanel can build the full stratum username for the user.
// Webhooks are returned via /api/webhooks (also session-gated).
function cfgPrivate() {
  return {
    ...cfgPublic(),
    payoutAddress: cfg.payoutAddress || null,
    // 3.9.74: where its SV2 pool pays, once it is on: two different ones are shown, and never changed unasked
    ...(isCash ? { sv2Address: require('./cash/engine-config').readSv2Address() || null } : null),
  };
}

// ── Webhooks ──────────────────────────────────────────────────────────────
async function loadHooks() {
  try {
    if (await fs.pathExists(HOOKS_FILE)) {
      const arr = await fs.readJson(HOOKS_FILE);
      if (Array.isArray(arr)) state.webhooks = arr.slice(0, MAX_HOOKS);
    }
  } catch (e) { console.error('loadHooks failed:', e.message); }
}
async function saveHooks() {
  if (restored) return;
  try {
    await writeJsonAtomic(HOOKS_FILE, state.webhooks || []);
  } catch (e) { console.error('saveHooks failed:', e.message); }
}

// v1.10.1 SECURITY: SSRF guard for webhook URLs.
// Returns true if the URL points at a private/loopback/link-local address
// or an unparseable host. Used to block default-deny webhooks aimed at
// internal services (Bitcoin RPC, Umbrel internal subnet 10.21.21.x,
// router admin pages, etc). Users can explicitly opt in per-webhook via
// the `allowInternal` flag if they're targeting their own self-hosted
// service like Home Assistant. Hostname literals (homeassistant.local,
// raspberrypi.local) are also treated as internal because mDNS resolves
// them only on the local network.
function isPrivateUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    const host = u.hostname.toLowerCase();
    if (host === 'localhost') return true;
    if (host === 'metadata.google.internal') return true;
    if (host.endsWith('.local')) return true;     // mDNS / Bonjour
    if (host.endsWith('.internal')) return true;  // common AWS / GCP internal TLD
    // IPv4 literal
    const m4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (m4) {
      const [, a, b] = m4.map(Number);
      if (a === 0)   return true;       // 0.0.0.0/8
      if (a === 10)  return true;       // 10.0.0.0/8
      if (a === 127) return true;       // loopback
      if (a === 169 && b === 254) return true;  // link-local
      if (a === 172 && b >= 16 && b <= 31) return true;  // 172.16.0.0/12
      if (a === 192 && b === 168) return true;  // 192.168.0.0/16
      if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT incl. Tailscale 100.64/10
      return false;
    }
    // IPv6 literal — block all loopback (::1) and ULA (fc00::/7) and link-local (fe80::/10)
    if (host.startsWith('[::1') || host === '::1') return true;
    if (host.startsWith('[fc') || host.startsWith('[fd')) return true;
    if (host.startsWith('[fe8') || host.startsWith('[fe9') || host.startsWith('[fea') || host.startsWith('[feb')) return true;
    return false;
  } catch {
    return true;  // unparseable → treat as private (default-deny)
  }
}
// v3.6.0: webhook deliveries are outbound — gated under lockdown (absolute,
// LAN included: 'nothing escapes' stays literally true) and by their toggle.
const hooksBlocked = () => !!(cfg.privateMode || (cfg.privacy && cfg.privacy.webhooks === false));
// v3.7.10: each delivery is shaped for its destination (webhooks.js): Discord
// and Slack rejected the raw JSON every hook got before.
async function fireHooks(eventName, payload) {
  if (hooksBlocked()) return;
  const hooks = (state.webhooks || []).filter(h => webhooks.wants(h, eventName));
  for (const h of hooks) {
    const r = await webhooks.deliver(h, eventName, { pool: cfg.poolName || 'SoloStrike', ...payload }, { version: state.version, lang: cfg.lang || 'en' });
    if (r.ok) console.log(`[webhook ${h.name}] ${eventName} -> ${r.status}`);
    else console.warn(`[webhook ${h.name}] ${eventName} failed: ${r.error}`);
  }
}

// ── RPC + fetch helpers ───────────────────────────────────────────────────
async function rpc(method, params = [], ms = 8000) { // v3.1.1: per-call timeout (oracle needs >8s for verbosity-2 blocks)
  const url = `http://${RPC_HOST}:${RPC_PORT}/`;
  const body = JSON.stringify({ jsonrpc: '1.0', id: 'solostrike', method, params });
  const auth = 'Basic ' + Buffer.from(`${RPC_USER}:${RPC_PASS}`).toString('base64');
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  let r;
  try {
    r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body,
      signal: c.signal,
    });
  } finally { clearTimeout(t); }
  if (!r.ok) {
    // (Bitcoin Core says why in a 500, too: -28 is "Loading block index…", which can take it half an hour)
    const why = await r.json().then((x) => x && x.error, () => null);
    throw Object.assign(new Error(`RPC ${method} ${r.status}`), { code: why ? why.code : undefined });
  }
  const j = await r.json();
  if (j.error) throw new Error(`RPC ${method} ${j.error.message}`);
  return j.result;
}

async function tryFetchJson(url, ms = 6000) {
  try {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), ms);
    const r = await fetch(url, { signal: c.signal });
    clearTimeout(t);
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

const networkHashrate = createNetworkHashrate(rpc);

const askTemplate = () => rpc('getblocktemplate', [{ rules: ['segwit'] }]);
const nextReward = createReward(CKPOOL_LOG_DIR, askTemplate);
const nextBlock = createNextBlock(askTemplate);

// ── Pollers ───────────────────────────────────────────────────────────────
async function pollBitcoind() {
  try {
    const [info, mining, mempool, networkInfo] = await Promise.all([
      rpc('getblockchaininfo'),
      rpc('getmininginfo'),
      rpc('getmempoolinfo'),
      rpc('getnetworkinfo').catch(()=>null),
    ]);
    state.network.height = info.blocks;
    state.network.difficulty = info.difficulty;
    Object.assign(state.network, await networkHashrate(info.bestblockhash, mining.networkhashps));
    // the node's best block, so a block ZMQ never reported shows as missed
    noteNodeTip(state, info.bestblockhash, info.blocks);

    // (it was away, or behind: the miners need a moment after that, see poolOf in miner-care.js)
    if (Date.now() - (state.nodeFailingSince || Infinity) > 90e3 || (state.sync && state.sync.warn)) state.nodeBackAt = Date.now();
    state.nodeFailingSince = null;
    state.nodeStarting = false;
    state.nodeInfo = {
      connected: true,
      subversion: networkInfo?.subversion || '',
      peers: networkInfo?.connections || 0,
      peersIn: networkInfo?.connections_in || 0,
      peersOut: networkInfo?.connections_out || 0,
      relayFee: networkInfo?.relayfee || 0,
      mempoolCount: mempool.size || 0,
      mempoolBytes: mempool.bytes || 0,
    };
    if (isCash) {
      // BCH has no fee market: the node's relay fee (1 sat/B) is the fee, and
      // the mempool is counted from the node itself, not mempool.space
      const satB = networkInfo && networkInfo.relayfee > 0 ? Math.max(1, Math.round(networkInfo.relayfee * 1e5)) : 1;
      state.mempool = { ...state.mempool, feeRate: satB, feeFast: satB, feeMid: null, feeLow: null,
                        count: mempool.size || 0, bytes: mempool.bytes || 0 };
    }

    const headers = info.headers || 0;
    const blocks = info.blocks || 0;
    const progress = info.verificationprogress || 0;
    const behind = headers - blocks;
    state.sync = {
      blocks,
      headers,
      progress,
      warn: progress < 0.999 || behind > 5,
    };

    try {
      // 3.9.58: from the engine's own job, not from a whole template of the node's (block-reward.js)
      if (!isCash) state.blockReward = await nextReward(info.chain) || state.blockReward;
      else {
        const tmpl = await nextBlock(blocks);
        // BCH has no fee market and no segwit weight: what says something is
        // how full the next block is against the node's current size limit
        // (adaptive since May 2024, so read it from the template).
        if (tmpl) {
          const txs = tmpl.transactions || [];
          state.blockReward = fromTemplate(tmpl);
          state.nextBlock = {
            txs: txs.length,
            bytes: txs.reduce((s, t) => s + (typeof t.data === 'string' ? t.data.length / 2 : 0), 0),
            limit: Number(tmpl.sizelimit) || null,
          };
        }
      }
    } catch (e) {
      // v1.8.3-rev29: was silently swallowed. getblocktemplate fails during
      // IBD or right after BTC restart — without logging, state.blockReward
      // would silently stop updating with no indication. Now warns once per
      // failure so log searches surface the issue.
      console.warn('[poll] getblocktemplate failed:', e.message);
    }

    // (the odds and the luck: state-transform.js, from the difficulty)
    if (isCash) {
      // BCH adjusts difficulty every block (ASERT), so there is no epoch to
      // count down to. Instead: how far it moved over the last day of blocks.
      state.retarget = null;
      try {
        if (blocks > 144 && state._diff24h?.height !== blocks) {
          const h = await rpc('getblockhash', [blocks - 144]);
          const then = await rpc('getblockheader', [h, true]);   // headers survive pruning
          if (then?.difficulty > 0 && info.difficulty > 0) {
            state._diff24h = { height: blocks, value: ((info.difficulty / then.difficulty) - 1) * 100 };
          }
        }
        state.difficulty24h = state._diff24h ? state._diff24h.value : null;
      } catch (_) {}
      return;
    }
    const retargetEpochStart = Math.floor(blocks / 2016) * 2016;
    try {
      const startBlockHash = await rpc('getblockhash', [retargetEpochStart]);
      // v3.1.2: getblockheader instead of getblock -- headers are never
      // pruned, so Retarget keeps working on pruned nodes deep into an
      // epoch (getblock throws once the epoch-start block ages past the
      // prune window, which silently killed this card). Header has both
      // fields we read (.time, .difficulty).
      const startBlock = await rpc('getblockheader', [startBlockHash, true]);

      // iter28-fix-C: cache previous epoch's actual difficulty change.
      // Compute from current epoch's difficulty vs previous epoch's
      // difficulty (block at retargetEpochStart - 2016). Cache by epoch
      // number so we only do the extra RPC once per epoch.
      const epochNum = Math.floor(retargetEpochStart / 2016);
      let prevDifficultyChange = state._cachedPrevEpochDelta?.epoch === epochNum ? state._cachedPrevEpochDelta.value : null;
      if (state._cachedPrevEpochDelta?.epoch !== epochNum && retargetEpochStart >= 2016) {
        try {
          const prevEpochStartHeight = retargetEpochStart - 2016;
          const prevHash = await rpc('getblockhash', [prevEpochStartHeight]);
          const prevBlk  = await rpc('getblockheader', [prevHash, true]); // v3.1.2: prune-safe
          // Difficulty at epoch boundary applies to the next 2016 blocks.
          // Current epoch's difficulty is on startBlock; previous epoch's
          // difficulty is on prevBlk. Percent change between the two.
          if (prevBlk?.difficulty && startBlock?.difficulty) {
            const delta = ((startBlock.difficulty / prevBlk.difficulty) - 1) * 100;
            prevDifficultyChange = delta;
            state._cachedPrevEpochDelta = { epoch: epochNum, value: delta };
          }
        } catch (e) {
          // Older block prune may make prev epoch unreachable; leave prevDifficultyChange null.
        }
      }

      // 3.9.54: as mempool.space works it out (retarget.js): in a period's first quarter with the blocks before it
      const from = blocks - WINDOW;
      if (blocks - retargetEpochStart < WINDOW && from > 0 && retargetFrom.height !== from) {
        try { retargetFrom = { height: from, time: (await rpc('getblockheader', [await rpc('getblockhash', [from]), true])).time }; } catch (_) {}
      }
      state.retarget = {
        ...forecast({ height: blocks, start: startBlock.time, before: retargetFrom.height === from ? retargetFrom.time : null, last: prevDifficultyChange, tip: info.time }),
        prevDifficultyChange,
        history: epochs.list(),
      };
      // 3.9.37: the changes before it (the Difficulty Retarget card), a few headers a poll
      try { state.retarget.history = await epochs.update(blocks); } catch (_) {}
    } catch (e) {}

  } catch (e) {
    console.warn('pollBitcoind failed:', e.message);
    if (state.nodeInfo) state.nodeInfo.connected = false;
    // v3.9.2: also when it hasn't answered once since the start (nodeInfo is
    // still empty then); the device API says so
    if (!state.nodeFailingSince) state.nodeFailingSince = Date.now();
    state.nodeStarting = e.code === -28;       // 3.9.71: it answers, but isn't ready yet (trouble.js)
  }
}

const epochs = createEpochs(rpc);
let retargetFrom = {};      // the block the forecast of the difficulty counts from, { height, time }

async function pollMempool() {
  // v3.6.0: fees toggle — same fallback path as lockdown (internal mempool or skip)
  if (cfg.privateMode || (cfg.privacy && cfg.privacy.fees === false)) {
    if (INTERNAL_MEMPOOL) {
      const fees = await tryFetchJson(`${INTERNAL_MEMPOOL}/api/v1/fees/recommended`);
      if (fees) {
        state.mempool.feeRate = fees.fastestFee || fees.halfHourFee || null;
        state.mempool.feeFast = fees.fastestFee || null;
        state.mempool.feeMid  = fees.halfHourFee || null;
        state.mempool.feeLow  = fees.hourFee || fees.economyFee || null;
        return;
      }
    }
    state.mempool.feeRate = null;
    state.mempool.feeFast = null;
    state.mempool.feeMid = null;
    state.mempool.feeLow = null;
    return;
  }
  const fees = await tryFetchJson(PUBLIC_FEES_URL);
  if (fees) {
    state.mempool.feeRate = fees.fastestFee || fees.halfHourFee || null;
    state.mempool.feeFast = fees.fastestFee || null;
    state.mempool.feeMid  = fees.halfHourFee || null;
    state.mempool.feeLow  = fees.hourFee || fees.economyFee || null;
  }
}

async function pollBlocks() {
  // v3.6.0: blocks toggle — The Ledger's feed
  if (cfg.privateMode || (cfg.privacy && cfg.privacy.blocks === false)) {
    if (INTERNAL_MEMPOOL) {
      const blocks = await tryFetchJson(`${INTERNAL_MEMPOOL}/api/v1/blocks`);
      if (Array.isArray(blocks)) state.netBlocks = blocks.slice(0, 30).map(formatNetBlock);
    }
    return;
  }
  const blocks = await tryFetchJson(PUBLIC_BLOCKS_URL);
  if (!Array.isArray(blocks)) return;
  state.netBlocks = blocks.slice(0, 30).map(formatNetBlock);

  const counts = new Map();
  for (const b of blocks) {
    const key = b.extras?.pool?.name || 'unknown';
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  state.topFinders = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count, isSolo: /solo/i.test(name) }));
}
function formatNetBlock(b) {
  return {
    id:        b.id,
    height:    b.height,
    timestamp: b.timestamp,
    pool:      b.extras?.pool?.name || 'unknown',
    isSolo:    /solo/i.test(b.extras?.pool?.name || ''),
    tx_count:  b.tx_count,
    weight:    b.weight || null,      // 3.9.62: how full it was, for Bitcoin Network
    reward:    b.extras?.reward || 0,
  };
}

// v3.1.0: UTXOracle -- in private mode, estimate BTC/USD from the local
// node's own chain data (zero outbound calls). Faithful port of Steve
// Jeffress's UTXOracle.py v8; produces the previous UTC day's consensus
// price (same integer anyone running UTXOracle.py gets). run() early-exits
// with ~3 cheap header RPCs when the price day hasn't rolled over, so the
// 30-minute cadence below only pays the full ~144-block read once per day.
const utxOracle = createOracle({ rpc, log: console.log, file: path.join(CONFIG_DIR, 'utxoracle.json') });

function maybeRunOracle() {
  // v3.6.0: oracle runs under lockdown OR when the external price is toggled off
  if (!cfg.privateMode && !(cfg.privacy && cfg.privacy.price === false)) return;
  if (!utxOracle.isRunning()) utxOracle.run().catch(() => {});
}

const prices = createPrices({ ticker: COIN.ticker, getJson: tryFetchJson });
const priceIsOff = () => !!cfg.privateMode || !!(cfg.privacy && cfg.privacy.price === false);
async function pollPrices() {
  // v3.6.0: price toggle — UTXOracle takes over, same as lockdown. It reads Bitcoin's chain, so LoneStrike Cash shows
  // no amounts then.
  if (priceIsOff()) {
    const est = isCash ? null : utxOracle.last();
    if (est && (Date.now() - est.at) < 48 * 60 * 60 * 1000) {
      state.prices = { USD: est.price, _oracle: { source: 'utxoracle-v8', priceDate: est.priceDate, blocks: est.blocks, at: est.at } };
    } else {
      state.prices = {};
    }
    return;
  }
  const now = await prices.read(cfg.currencies);
  if (priceIsOff()) return pollPrices();   // switched off while the answer was on its way
  state.prices = now;
}

// ── ZMQ client for instant block notifications ──────────────────────────────
function startZmq() {
  if (!ZMQ_HASHBLOCK_URL) {
    state.zmq = { enabled:false, lastBlockHeardAt:null, endpoint:null };
    return;
  }
  try {
    // v3.7.7: zeromq 6 (prebuilt for Alpine x64/arm64, no compiler in the
    // image) through its zeromq-5-style API, so this code is unchanged.
    const zmq = require('zeromq/v5-compat');
    const sock = zmq.socket('sub');
    sock.connect(ZMQ_HASHBLOCK_URL);
    sock.subscribe('hashblock');
    // frames: topic, the 32-byte hash (display order), sequence number
    sock.on('message', (topic, body) => {
      state.zmq.lastBlockHeardAt = Date.now();
      state.zmq.lastBlockHash = Buffer.isBuffer(body) && body.length === 32 ? body.toString('hex') : null;
      pollBitcoind();
      pollBlocks();
    });
    sock.on('error', (e) => {
      console.log('[ZMQ] socket error:', e.message);
      try { sock.close(); } catch {}
      state.zmq = { enabled:false, lastBlockHeardAt:null, lastBlockHash:null, connectedAt:null,
                    endpoint: ZMQ_HASHBLOCK_URL, error: e.message };
      setTimeout(startZmq, 10000);
    });
    state.zmq = { enabled:true, lastBlockHeardAt:null, lastBlockHash:null, connectedAt: Date.now(),
                  endpoint: ZMQ_HASHBLOCK_URL, error: null };
    console.log(`[ZMQ] connected to ${ZMQ_HASHBLOCK_URL}`);
  } catch (e) {
    state.zmq = { enabled:false, lastBlockHeardAt:null, lastBlockHash:null, connectedAt:null,
                  endpoint: ZMQ_HASHBLOCK_URL, error: `ZMQ library unavailable: ${e.message}` };
    console.log('[zmq] unavailable:', e.message);
  }
}

// ── HTTP/WS server ────────────────────────────────────────────────────────
const app = express();

// ── v3.3.0: server-side API authentication (TOFU key) ────────────────────────
// Umbrel's app_proxy authenticates BROWSERS, but any container on the shared
// umbrel_main_network could previously reach this API directly and read or
// mutate config (payout address, miner voltage/frequency, webhooks). Every
// sensitive route now requires the key below. Trust-on-first-use: the key is
// generated at first boot and handed out exactly once via /api/auth/claim —
// the first browser session claims it silently (no login UX), and it persists
// in that browser's localStorage. Additional devices paste it once (revealed
// in Settings on a claimed device, or `cat data/config/api-key` over SSH).
const API_KEY_FILE = path.join(CONFIG_DIR, 'api-key');
const API_KEY_CLAIM_FILE = path.join(CONFIG_DIR, 'api-key.claimed');
let apiKey = null;
try {
  if (fs.existsSync(API_KEY_FILE)) {
    apiKey = fs.readFileSync(API_KEY_FILE, 'utf8').trim();
  }
  if (!apiKey) {
    apiKey = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(API_KEY_FILE, apiKey + '\n', { mode: 0o600 });
    console.log('[auth] generated new API key at', API_KEY_FILE);
  }
} catch (e) {
  console.error('[auth] FATAL: cannot create/read API key:', e.message);
  process.exit(1);
}
const keyClaimed = () => fs.existsSync(API_KEY_CLAIM_FILE);
// v3.9.2: the device API's own key (device-api.js), apart from the API key:
// it opens GET /api/device and nothing else. None until made in Settings.
const deviceKeys = createDeviceKeys(path.join(CONFIG_DIR, 'api-device-key'));
const minerPhotos = createMinerPhotos(path.join(CONFIG_DIR, 'miner-photos'));   // 3.9.52
const timingSafeEq = (a, b) => {
  const ba = Buffer.from(String(a || '')), bb = Buffer.from(String(b || ''));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};
const requestKey = (req) => req.get('x-api-key') || (req.query ? req.query.key : null);
// Keyless allowlist — every entry is public-stats or infrastructural:
//   /api/health            Docker healthcheck (wget from inside the container)
//   /api/widget/four-stats umbreld fetches it directly for the home-screen tile
//   /api/auth/claim        the one-time bootstrap itself (off on Umbrel, below)
//   /api/auth/login        trades the app password for the key
//   /api/auth/mode         says which of the two pairing ways this install uses
const AUTH_EXEMPT = new Set(['/api/health', '/api/widget/four-stats', '/api/auth/claim', '/api/auth/login', '/api/auth/mode', '/api/ports',
  '/api/device']);   // v3.9.2: checks its own device key (below)

// v3.7.7: on Umbrel the first browser no longer claims the key by asking first.
// umbrelOS gives the app a per-install password (deterministicPassword in the
// manifest, passed here as APP_PASSWORD) and shows it to the owner when they open
// LoneStrike. Another app on umbrel_main_network can reach this API directly, so
// under TOFU it could win the claim before the owner's first visit and then
// drive miner control and webhooks. With APP_PASSWORD set, the key is only handed
// to whoever knows the app password, and /api/auth/claim is closed. Without it
// (no umbrelOS around), TOFU stays as it was.
const APP_PASSWORD = (process.env.APP_PASSWORD || '').trim();
const passwordMode = APP_PASSWORD.length >= 8;
if (passwordMode) console.log('[auth] app-password mode: /api/auth/claim closed, use /api/auth/login');
// No lockout on wrong passwords: the app password is 256 bits (HMAC-SHA256 of
// the Umbrel seed), so guessing is hopeless, and every browser request reaches
// this API from the same address (the ui container), so a lockout would let
// another app lock the owner out. Wrong answers just wait a second, and the
// log notes them at most once a minute.
const LOGIN_FAIL_DELAY_MS = 1000;
let lastLoginFailLog = 0;
app.use((req, res, next) => {
  if (!req.path.startsWith('/api/')) return next();   // /metrics + static: not ours
  if (AUTH_EXEMPT.has(req.path)) return next();
  if (timingSafeEq(requestKey(req), apiKey)) return next();
  return res.status(401).json({ error: 'unauthorized', hint: 'X-Api-Key required' });
});


// v1.11.x SAFETY: Trust X-Forwarded-* headers only when the immediate
// proxy is on loopback. The Umbrel app_proxy connects to the API container
// on the internal docker network (loopback from the API's perspective),
// so this resolves req.ip to the real client IP for rate-limiting purposes.
// Crucially, NOT 'true' — that would trust X-Forwarded-* from any source,
// allowing a malicious authenticated user to spoof their IP. With
// 'loopback', only loopback-originated proxy headers are honored.
app.set('trust proxy', 'loopback');

// v1.10.1 SECURITY: helmet adds defense-in-depth response headers.
// Carefully configured to NOT break Umbrel's webview (which iframes the
// app) and NOT break the React UI's heavy use of inline styles.
//   - frameguard: DISABLED (Umbrel webview iframes us; SAMEORIGIN would break it)
//   - contentSecurityPolicy: DISABLED (inline styles everywhere; Umbrel
//     handles CSP at the proxy level if needed)
//   - crossOriginEmbedderPolicy: DISABLED (would break WebGL canvases that
//     load CDN textures)
//   - hsts: DISABLED (UI is served over HTTP via Umbrel app_proxy; HSTS
//     would be a no-op today but could lock browsers into HTTPS-only if
//     Umbrel's proxy ever gets HTTPS, breaking direct LAN access. Leaving
//     it off is the safest choice for self-hosted apps.)
//
// What helmet DOES enable here that we want:
//   X-Content-Type-Options: nosniff       (no MIME sniffing)
//   X-DNS-Prefetch-Control: off           (no preemptive DNS)
//   Referrer-Policy: no-referrer          (don't leak app paths to webhooks)
//   X-Download-Options: noopen            (IE legacy, harmless)
//   X-Permitted-Cross-Domain-Policies: none
//   Origin-Agent-Cluster: ?1
app.use(helmet({
  frameguard: false,
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  hsts: false,
}));

app.use(cors());
// 3.9.52: not for a backup being loaded. This one came first and turned away every backup over 64 kB, so the larger
// limit that route has never counted: only a new install's small backup could be loaded
const smallJson = express.json({ limit: '64kb' });
const LARGER = new Set(['/api/backup/import', '/api/report/send']);
app.use((req, res, next) => (LARGER.has(req.path) ? next() : smallJson(req, res, next)));

function rateLimitFactory(maxPerMin = 60) {
  const buckets = new Map();
  // v1.11.x SAFETY: periodic cleanup so the buckets Map doesn't grow
  // unbounded over long uptimes. Each entry's `t` is the start of the
  // current 60s window; anything older than 5 min is stale. Runs every
  // 5 min — cheap (linear scan of small map). unref() so this timer
  // doesn't keep the process alive on shutdown.
  setInterval(() => {
    const cutoff = Date.now() - 5 * 60 * 1000;
    for (const [ip, b] of buckets) {
      if (b.t < cutoff) buckets.delete(ip);
    }
  }, 5 * 60 * 1000).unref();
  return (req, res, next) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    let b = buckets.get(ip);
    if (!b || (now - b.t) > 60000) { b = { c:0, t:now }; buckets.set(ip, b); }
    b.c++;
    if (b.c > maxPerMin) return res.status(429).json({ error: 'rate limited' });
    next();
  };
}
app.use(rateLimitFactory(120));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server, path: '/api/ws', maxPayload: 64 * 1024 });      // (a page only listens)

wss.on('connection', (ws, req) => {
  // 3.9.71: one frame that couldn't be read, from anybody and without the key, stopped this whole server (an 'error' that
  // nobody listens to does that in Node). It ends that one connection, which ws does by itself
  ws.on('error', () => {});
  // v3.3.0: the WebSocket bypasses Express middleware, so gate it here.
  try {
    const u = new URL(req.url, 'http://x');
    if (!timingSafeEq(u.searchParams.get('key'), apiKey)) { ws.close(4401, 'unauthorized'); return; }
  } catch (e) { ws.close(4401, 'unauthorized'); return; }

  if (wsClients >= MAX_WS_CLIENTS) {
    try { ws.close(); } catch {}
    return;
  }
  wsClients++;
  // v1.11.46 FIX: on-connection welcome message ships FULL transformState
  // (not compact). Reason: iOS aggressively backgrounds web/PWA tabs,
  // closing the WS every 6-7 minutes. Each reconnect previously got a
  // compact welcome with only 2-entry tails for spsHistory/hashrate.history/
  // statusHistory. Entries written by the server during the disconnect
  // window were silently lost — Strike Velocity chart bled samples over
  // time (debug showed 18 samples at 73min uptime, [hashrate-merge] gap
  // warning fired with 1142s gap). Closing+reopening the app "fixed" it
  // only because that triggered a fresh /api/state HTTP fetch on remount.
  //
  // Now: WS welcome = full state (~120KB once per reconnect), subsequent
  // setInterval broadcasts (every 3s) stay compact (~24KB). Net cost on
  // iOS: ~10 extra welcomes/hour × 100KB = ~1MB/hour, fully acceptable.
  // The client's existing merge logic already handles full-state arrivals
  // correctly (the conditional tail-merges are no-ops when full arrays
  // are present, so the outer { ...newData } spread sets them cleanly).
  try { ws.send(JSON.stringify({ type:'STATE_UPDATE', data: transformState(state) })); } catch {}
  try { ws.send(JSON.stringify({ type:'CONFIG', data: cfgPrivate() })); } catch {}
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('close', () => { wsClients--; });
});

// v3.8.0: heartbeat. A phone that sleeps or leaves WiFi never closes its
// socket, so we kept it open for 15-30 minutes, holding up to 1 MB of unsent
// state and one of the MAX_WS_CLIENTS slots. Ping every WS_HEARTBEAT_MS and
// drop a client that hasn't answered the previous ping. Browsers answer pings
// on their own, so a live dashboard never notices.
const WS_HEARTBEAT_MS = parseInt(process.env.WS_HEARTBEAT_MS, 10) || 30000; // env: tests only
const wsHeartbeat = setInterval(() => {
  wss.clients.forEach((c) => {
    if (c.isAlive === false) { try { c.terminate(); } catch {} return; }
    c.isAlive = false;
    try { c.ping(); } catch {}
  });
}, WS_HEARTBEAT_MS);
wss.on('close', () => clearInterval(wsHeartbeat));

// v3.8.0: an hourly memory line in the API log. A leak shows as heapUsed
// climbing hour after hour; V8 or allocator slack shows as rss rising alone.
const memLog = setInterval(() => {
  const m = process.memoryUsage();
  const mb = (b) => Math.round(b / 1048576);
  console.log(`[mem] rss ${mb(m.rss)} MB, heap ${mb(m.heapUsed)}/${mb(m.heapTotal)} MB, ` +
              `external ${mb(m.external)} MB, buffers ${mb(m.arrayBuffers)} MB, dashboards ${wsClients}`);
}, 3600 * 1000);
memLog.unref();

// v3.3.0 TOFU bootstrap: hands the key out exactly once. After the first
// successful claim this endpoint returns 403 forever (until the key files are
// deleted over SSH, which regenerates+unclaims on restart). The race window is
// first-boot-to-first-browser-visit — same trust model as Bitcoin Core's
// .cookie file. Claimed devices can reveal the key via GET /api/auth/key.
// ── v3.5.0: Backup & Migrate ────────────────────────────────────────────────
// Moves an install's identity + settings + history to new hardware, or to the
// official app-store package (different app id => different data dir => Umbrel
// treats it as a fresh install). Covers the three JSON files under CONFIG_DIR.
//
// EXCLUDED ON PURPOSE: api-key / api-key.claimed. Each install mints its own —
// carrying one across would hand the destination's credential to whoever holds
// the backup file. They live in separate files, so they're excluded by
// construction rather than by filtering.
//
// SECURITY: the blob contains the Pulse private key. Both routes sit under
// /api/, so the v3.3.0 auth middleware already gates them.
const BACKUP_SCHEMA = 1;

app.get('/api/backup/export', async (req, res) => {
  try {
    const readOrNull = async (f) => {
      try { if (await fs.pathExists(f)) return await fs.readJson(f); } catch (e) {}
      return null;
    };
    const blob = {
      schema: BACKUP_SCHEMA,
      exportedAt: new Date().toISOString(),
      appVersion: state.version,
      files: {
        config:   await readOrNull(CONFIG_FILE),
        persist:  await readOrNull(PERSIST_FILE),
        webhooks: await readOrNull(HOOKS_FILE),
        photos:   minerPhotos.all(),        // 3.9.52: of the owner's miners
      },
      warning: 'Contains your Pulse private key. Anyone with this file can sign Pulse events as you. Store it offline.',
    };
    res.setHeader('Content-Disposition', 'attachment; filename="lonestrike-backup.json"');
    return res.json(blob);
  } catch (e) {
    console.error('[backup] export failed:', e.message);
    return res.status(500).json({ error: 'export-failed' });
  }
});

// The global body limit is 64kb — deliberately tight, since every other route
// takes small payloads and a low ceiling is free DoS protection. A real backup
// blows past it (worker status history alone runs ~48kb, before spsHistory and
// snapshots), so this ONE route gets its own larger parser. Without it the
// feature would work on empty test installs and 413 for exactly the users with
// history worth migrating.
app.post('/api/backup/import', express.json({ limit: '18mb' }), async (req, res) => {
  try {
    const blob = req.body;
    if (!blob || typeof blob !== 'object') return res.status(400).json({ error: 'bad-blob' });
    if (blob.schema !== BACKUP_SCHEMA) return res.status(400).json({ error: 'schema-mismatch', expected: BACKUP_SCHEMA, got: blob.schema });
    const f = blob.files;
    if (!f || typeof f !== 'object') return res.status(400).json({ error: 'no-files' });
    if (!f.config && !f.persist) return res.status(400).json({ error: 'empty-backup' });
    // Sanity-check the identity if one is present: a malformed key would leave
    // Pulse unable to sign, and the failure would surface far from here.
    const pk = f.persist && f.persist.nostrPrivkey;
    if (pk != null && typeof pk !== 'string') return res.status(400).json({ error: 'bad-identity' });

    // how far this install has read its own logs stays its own: the backup's places are in others
    const persist = f.persist && { ...f.persist, sharelogCursors: { ...state.sharelogCursors }, blockWatch: state.blockWatch };
    const had = restored;
    restored = true;
    try {
      await _persistChain;             // a save under way first
      if (f.config)   await writeJsonAtomic(CONFIG_FILE,  f.config);
      if (persist)    await writeJsonAtomic(PERSIST_FILE, persist);
      if (f.webhooks) await writeJsonAtomic(HOOKS_FILE,   f.webhooks);
      if (f.photos)   { minerPhotos.keep({}); minerPhotos.load(f.photos); }      // those of this install go, as its settings do
    } catch (e) { restored = had; throw e; }
    console.log('[backup] imported (schema', blob.schema + ', from', (blob.appVersion || 'unknown') + ') — restart required');
    // Until that restart nothing is kept, a new setting neither. If nobody does it, this process ends
    // by itself, and Docker (restart: on-failure) starts it again on the backup.
    setTimeout(() => { console.log('[backup] restarting to load it'); process.exit(1); }, Number(process.env.LS_RESTORE_RESTART_MS) || 10 * 60e3).unref();
    return res.json({ ok: true, restartRequired: true });
  } catch (e) {
    console.error('[backup] import failed:', e.message);
    return res.status(500).json({ error: 'import-failed' });
  }
});

app.get('/api/auth/claim', (req, res) => {
  if (passwordMode) return res.status(403).json({ error: 'use-app-password' });
  if (keyClaimed()) return res.status(403).json({ error: 'already-claimed' });
  try { fs.writeFileSync(API_KEY_CLAIM_FILE, String(Date.now()), { mode: 0o600 }); }
  catch (e) { return res.status(500).json({ error: 'claim-persist-failed' }); }
  console.log('[auth] API key claimed by', req.ip);
  return res.json({ key: apiKey });
});
// Authenticated reveal — lets a claimed device show the key for pairing others.
app.get('/api/auth/key', (req, res) => res.json({ key: apiKey }));

app.get('/api/auth/mode', (req, res) => res.json({ mode: passwordMode ? 'password' : 'tofu', platform: LS_PLATFORM, coin: COIN.id }));

// v3.7.7: the app password (shown by umbrelOS) buys this browser the key.
app.post('/api/auth/login', (req, res) => {
  if (!passwordMode) return res.status(404).json({ error: 'no-app-password' });
  const ip = req.ip || 'unknown';
  const given = req.body && typeof req.body.password === 'string' ? req.body.password.trim() : '';
  if (!given || !timingSafeEq(given, APP_PASSWORD)) {
    if (Date.now() - lastLoginFailLog > 60000) { lastLoginFailLog = Date.now(); console.log('[auth] wrong app password from', ip); }
    return setTimeout(() => res.status(401).json({ error: 'wrong-password' }), LOGIN_FAIL_DELAY_MS);
  }
  try { if (!keyClaimed()) fs.writeFileSync(API_KEY_CLAIM_FILE, String(Date.now()), { mode: 0o600 }); } catch (e) {}
  console.log('[auth] device paired with the app password from', ip);
  return res.json({ key: apiKey });
});

// v3.6.5: host-side stratum ports, resolved from compose env. The official
// app-store package maps different host ports (32222-32225) than the community
// package (3333/3334/4333/4334); the UI displays whatever the env says so
// in-app connection instructions are always correct for the install. Keyless:
// these are connection instructions, not secrets.
// v3.9.4: which OS runs this install, so the dashboard names the right place
// for the password and updates. LS_PLATFORM=startos on StartOS; Umbrel sets
// nothing. v3.9.5: read in platform.js, which Pulse shares.
const LS_PLATFORM = lsPlatform();
const STRATUM_PORTS = isCash ? {
  // LoneStrike Cash has one V1 port and its SV2 pool's port: no hobby, TLS
  // or rental port.
  platform: LS_PLATFORM, coin: 'bch',
  main:     process.env.STRATUM_PORT          || '3335',
  sv2:      process.env.STRATUM_PORT_SV2      || '33333',
} : {
  platform: LS_PLATFORM, coin: 'btc',
  main:     process.env.STRATUM_PORT          || '3333',
  hobby:    process.env.STRATUM_PORT_HOBBY    || '3334',
  tls:      process.env.STRATUM_PORT_TLS      || '4333',
  nicehash: process.env.STRATUM_PORT_NICEHASH || '4334',
  sv2:      process.env.STRATUM_PORT_SV2      || '3336',
};
// v3.9.4: on StartOS the package passes the server's own LAN name (or IP) for
// miners to connect to. The dashboard uses it where Umbrel's default is
// umbrel.local. Only a plain host name or IP address gets through.
const STRATUM_HOST = String(process.env.STRATUM_HOST || '').trim();
if (/^[A-Za-z0-9.:\[\]-]{1,253}$/.test(STRATUM_HOST)) STRATUM_PORTS.host = STRATUM_HOST;
// 3.9.25: an install from the LoneStrike community app store says so
// (LS_STORE=community in that store's compose file), for the dashboard's news
// (news.js). The Umbrel App Store's compose file doesn't set it.
if (String(process.env.LS_STORE || '').trim().toLowerCase() === 'community') STRATUM_PORTS.store = 'community';
// v3.8.0: the SV2 authority pubkey for the connect string host:port/<pubkey>,
// derived from ckpool's key file (sv2-pubkey.js). Null until ckpool has made
// its keys, so the dashboard shows SV2 once the engine is ready.
app.get('/api/ports', (req, res) => {
  // Cash: its SV2 pool's own authority key, and only while SV2 is on (it is
  // on once it has a payout address, as in Cash 1.4.x)
  const pk = isCash ? require('./cash/engine-config').sv2PubkeyIfOn() : getSv2Pubkey(CKPOOL_CONFIG_DIR);
  res.json(pk ? { ...STRATUM_PORTS, sv2Pubkey: pk } : STRATUM_PORTS);
});
app.get('/api/health', (req, res) => res.json({ ok: true, ts: Date.now() }));

// v1.8.4: detailed system health endpoint for the System Health card.
// The existing /api/health (above) is a tiny ping kept for back-compat with
// any external monitoring. This endpoint aggregates 6 health signals:
//   containers, api, persistence, ckpool, zmq, disk
// Each returns { status: 'green'|'amber'|'red', value: '<display string>' }.
// Polled by the UI every 5s. Cheap to compute (one statSync, one execFileSync).
function healthNow() {
    const now = Date.now();
    const { execFileSync } = require('child_process');

    // ── containers ─────────────────────────────────────────────────────
    // From inside the API container we cannot enumerate sibling containers
    // without docker socket access (handoff Option B, deferred to v1.9).
    // For v1 we use signals we DO have:
    //   - api: alive (we're answering)
    //   - ckpool: alive if state.status === 'running' AND we've seen shares recently
    // The other 3 (ui, stunnel, app_proxy) we can't probe — show "verified" for
    // the 2 we can confirm, surface that limitation honestly in the value.
    const ckpoolHealthy = (state.status === 'running')
      && state.shares?.lastShareAt
      && (now - state.shares.lastShareAt) < 600000; // 10min

    // 3.9.21: Cash's pool is asicseer-pool; the check keeps its 'ckpool' key, the words follow the coin
    const poolName = isCash ? 'pool' : 'ckpool';
    const containers = ckpoolHealthy
      ? { status: 'green', value: `API + ${poolName} OK` }
      : (state.status === 'running'
          ? { status: 'amber', value: `API OK · ${poolName} quiet` }
          : { status: 'red',   value: `API up · status: ${state.status}` });

    // ── api ────────────────────────────────────────────────────────────
    const apiErrors = state.errorCount?.lastHour || 0;
    const api = {
      status: apiErrors === 0 ? 'green' : (apiErrors < 6 ? 'amber' : 'red'),
      value:  `Healthy · ${apiErrors} error${apiErrors === 1 ? '' : 's'}`,
    };

    // ── persistence ────────────────────────────────────────────────────
    const spsCount = (state.shares?.spsHistory || []).length;
    let persistMtimeAge = null;
    try {
      const stat = fs.statSync(PERSIST_FILE);
      persistMtimeAge = now - stat.mtimeMs;
    } catch {}
    const persistence = {
      status: spsCount === 0 ? 'red'
            : spsCount < 60   ? 'amber'
            : 'green',
      value:  spsCount === 0
            ? 'No samples'
            : `${spsCount} samples · ${(spsCount / 60).toFixed(1)}h`,
    };

    // ── ckpool ─────────────────────────────────────────────────────────
    const lastShareAge = state.shares?.lastShareAt
      ? (now - state.shares.lastShareAt)
      : Infinity;
    const fmtAge = (ms) => {
      if (ms < 60000)        return `${Math.floor(ms / 1000)}s ago`;
      if (ms < 3600000)      return `${Math.floor(ms / 60000)}m ago`;
      return `${Math.floor(ms / 3600000)}h ago`;
    };
    const ckpool = {
      status: lastShareAge < 120000  ? 'green'
            : lastShareAge < 600000  ? 'amber'
            : 'red',
      value:  lastShareAge === Infinity
            ? 'No shares yet'
            : `Share ${fmtAge(lastShareAge)}`,
    };

    // ── zmq ────────────────────────────────────────────────────────────
    // zmq-status.js: judged against the node's best block, not the clock
    const zs = zmqStatus(state.zmq, state.zmqTip, now);
    const zmqLastBlock = state.zmq?.lastBlockHeardAt || null;
    let zmq;
    if (zs.status === 'off') {
      zmq = { status: 'amber', value: 'Off · polling for blocks' };
    } else if (zs.status === 'error') {
      zmq = { status: 'red',   value: 'Error · retrying' };
    } else if (zs.status === 'waiting') {
      zmq = { status: 'amber', value: 'Waiting for the next block' };
    } else if (zs.status === 'missed') {
      zmq = { status: 'red',   value: zs.missedHeight != null ? `Missed block ${zs.missedHeight}` : 'Missed a block' };
    } else {
      zmq = { status: 'green', value: `Live · last block ${fmtAge(now - zmqLastBlock)}` };
    }

    // ── disk ───────────────────────────────────────────────────────────
    let diskFreePct = null;
    try {
      // v1.11.x SECURITY: use execFileSync (no shell) instead of execSync.
      // The previous shell-interpolated `df ${CONFIG_DIR}` was vulnerable
      // to injection if CONFIG_DIR ever contained shell metacharacters
      // (Docker compose sets it to /app/config, but defense-in-depth).
      // We also lose shell pipes/redirects, so parse df output in JS:
      // typical output is two lines, last line is the data row, 5th column
      // (index 4) is the "Use%" percentage.
      const raw = execFileSync('df', [CONFIG_DIR], {
        timeout: 1000,
        stdio: ['ignore', 'pipe', 'ignore'], // suppress stderr (replaces 2>/dev/null)
      }).toString();
      const lines = raw.trim().split('\n');
      if (lines.length >= 2) {
        const cols = lines[lines.length - 1].split(/\s+/);
        const usedPct = parseInt(cols[4], 10);
        if (Number.isFinite(usedPct)) diskFreePct = 100 - usedPct;
      }
    } catch {}
    const disk = diskFreePct === null
      ? { status: 'amber', value: 'Unknown' }
      : diskFreePct > 20
        ? { status: 'green', value: `${diskFreePct}% free` }
        : diskFreePct > 10
          ? { status: 'amber', value: `${diskFreePct}% free` }
          : { status: 'red',   value: `${diskFreePct}% free` };

    const checks = { containers, api, persistence, ckpool, zmq, disk };
    const reds   = Object.values(checks).filter(c => c.status === 'red').length;
    const ambers = Object.values(checks).filter(c => c.status === 'amber').length;
    const overall = reds > 0 ? 'red' : (ambers > 0 ? 'amber' : 'green');

    const mem = process.memoryUsage();
    return {
      overall,
      checks,
      details: {
        version: state.version,
        uptime: now - state.startedAt,
        persistMtimeAge,
        diskFreePct,
        memoryUsage: {
          rss: mem.rss,
          heapUsed: mem.heapUsed,
          heapTotal: mem.heapTotal,
        },
        recentErrors: (state.errorCount?.recent || []).slice(0, 10),
        wsClients,
        privateMode: !!state.privateMode,
        zmqEndpoint: state.zmq?.endpoint || null,
      },
    };
}
app.get('/api/health/detailed', (req, res) => {
  try {
    res.json(healthNow());
  } catch (e) {
    // Don't throw — the health endpoint must never fail loudly. UI shows
    // a degraded card if the structure is malformed.
    console.error('[health/detailed]', e && (e.stack || e.message));
    res.status(500).json({
      overall: 'red',
      checks: {},
      error: 'Internal server error',
    });
  }
});

// ── Report a problem (3.9.64) ────────────────────────────────────────────────
// What goes along is written here (problem-report.js) and shown on the page before anybody presses Send. What was shown
// is what goes: the page only says which of the last few it read
const factsShown = new Map(); let factsNo = 0, sentReports = null;
const thisApp = () => appOf({ cash: isCash, version: state.version, base: LS_VERSION, platform: LS_PLATFORM, store: STRATUM_PORTS.store, hookKind: webhooks.kindOf });
function factsFor(page) {
  let health = null; try { health = healthNow().checks; } catch { /* without it */ }
  return problemFacts({
    state: { ...state, zmq: { ...state.zmq, status: zmqStatus(state.zmq, state.zmqTip, Date.now()).status } }, workers: transformState(state, { compact: true }).workers, cfg, records: getAllRecords(), page: page && typeof page === 'object' ? page : {}, plugs: smartPlugs ? smartPlugs.list() : [], health, remarks: remarks(),
    secrets: [APP_PASSWORD, apiKey, STRATUM_HOST, cfg.pulseAlias], relays: networkStatsController ? { ...networkStatsController.securityStats().relays, all: networkStatsController.relays() } : null,
    app: thisApp(),
  });
}
const reportError = (req, res, e) => { console.error('[api error]', req.method, req.path, e && (e.stack || e.message)); res.status(500).json({ ok: false }); };
app.get('/api/report', (req, res) => res.json({ ok: true, sent: sentReports ? sentReports.list() : [] }));
app.post('/api/report', (req, res) => {
  try {
    const parts = factsFor(req.body), no = String(++factsNo); factsShown.set(no, parts); if (factsShown.size > 8) factsShown.delete(factsShown.keys().next().value);
    res.json({ ok: true, parts, no, sent: sentReports ? sentReports.list() : [] });
  } catch (e) { reportError(req, res, e); }
});
// { said, who, pictures, no: the facts that were shown, or page: what the page says of itself, or neither: without facts }
app.post('/api/report/send', express.json({ limit: '900kb' }), async (req, res) => {
  try {
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    if (!sentReports) return res.status(503).json({ ok: false, error: 'not-sent' });
    const r = await sentReports.send({ said: b.said, who: b.who, pictures: b.pictures, crash: b.crash === true, parts: factsShown.get(String(b.no)) || (b.page ? factsFor(b.page) : []) });
    res.status(r.ok ? 200 : { empty: 400, 'too-many': 429, busy: 409 }[r.error] || 502).json(r.ok ? { ...r, sent: sentReports.list() } : r);
  } catch (e) { reportError(req, res, e); }
});
app.get('/api/state',  (req, res) => res.json(transformState(state)));
app.get('/api/config', (req, res) => res.json(cfgPrivate()));
app.get('/api/hunt-shares', (req, res) => res.json(huntShares ? huntShares.all() : { now: Date.now(), names: [], shares: [] }));      // 3.9.55
// Where blocks pay from now on. In LoneStrike Cash for both of its pools (3.9.74, cash/engine-config.js sv2PaysToo)
async function paysNow(t) {
  cfg.payoutAddress = t;
  state.payoutAddress = t;
  await saveConfig();
  await writeCkpoolConf();
  if (isCash) sv2Follows(t);
}
function sv2Follows(t) {
  try {
    if (require('./cash/engine-config').sv2PaysToo(t)) console.log('[cash] the SV2 pool pays the same address now; it starts again with it');
  } catch (e) { console.error('[cash] could not save the payout address for the SV2 pool:', e.message); }
}
// Wizard alias for /api/config — accepts {payoutAddress} only
app.post('/api/setup', async (req, res) => {
  try {
    const { payoutAddress } = req.body || {};
    if (!payoutAddress) return res.status(400).json({ error: 'payoutAddress required' });
    const t = asSaved(String(payoutAddress).trim(), cfg.payoutAddress);
    if (!isValidPayoutAddress(t)) return res.status(400).json({ error: `Invalid ${COIN.ticker} address` });
    await paysNow(t);
    if (cfg.payoutAddress && (state.status === 'no_address' || state.status === 'starting')) state.status = 'running';
    res.json({ ok: true });
    broadcast({ type: 'CONFIG', data: cfgPrivate() });
  } catch (e) {
    console.error("[api error]", req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ error: "Internal server error" });
  }
});

app.post('/api/config', async (req, res) => {
  try {
    // v1.11.4: poolName removed from accepted fields — UI no longer exposes it.
    // Webhook payloads now hardcode 'SoloStrike' as the pool value (see line ~271).
    const { payoutAddress, privateMode, privacy } = req.body || {};
    // 3.9.37: what a kWh costs here (the Fleet Efficiency card); checked before anything is changed
    let kwhPrice;
    if (req.body && 'kwhPrice' in req.body) {
      kwhPrice = cleanPrice(req.body.kwhPrice);
      if (kwhPrice === undefined) return res.status(400).json({ error: 'The price must be a number' });
    }
    let rigWatts;      // 3.9.71: and what the rigs draw, where no miner says it
    if (req.body && 'rigWatts' in req.body) {
      rigWatts = cleanWatts(req.body.rigWatts);
      if (rigWatts === undefined) return res.status(400).json({ error: 'The watts must be a number' });
    }
    // 3.9.46: the language the dashboard was set to; what the pool writes itself goes by it (say.js)
    const lang = langOf(req.body && req.body.lang);
    // 3.9.47: the currency a dashboard shows amounts in; the pool reads its price from now on
    const currency = currencyOf(req.body && req.body.currency);
    const at = req.body && req.body.home, home = at && weekReport.zoneOf(at.zone) ? { zone: weekReport.zoneOf(at.zone), currency: currencyOf(at.currency) || 'USD' } : null;
    let addressChanged = false;
    let pricesNow = false;   // 3.9.47: read again at once, not at the next five minutes
    if (payoutAddress != null) {
      const t = asSaved(String(payoutAddress).trim(), cfg.payoutAddress);
      if (!isValidPayoutAddress(t)) return res.status(400).json({ error: `Invalid ${COIN.ticker} address` });
      if (t !== cfg.payoutAddress) addressChanged = true;
      cfg.payoutAddress = t;
      state.payoutAddress = t;
    }
    if (typeof privateMode === 'boolean') {
      const changed = !!cfg.privateMode !== privateMode;
      if (changed) pricesNow = true;
      cfg.privateMode = privateMode;
      state.privateMode = privateMode;
      // v3.4.0: apply immediately — tear down (or resume) Pulse relay
      // connections without waiting for an API restart.
      if (changed) {
        try { if (networkStatsController && networkStatsController.applyPrivacy) networkStatsController.applyPrivacy(); }
        catch (e) { console.warn('[config] applyPrivacy failed:', e.message); }
      }
    }
    // v3.6.0: per-service privacy toggles. Master privateMode always wins; these
    // only matter with the lockdown off. Unknown keys dropped, values coerced to
    // boolean, absent = enabled. Pulse flips also tear down / resume live relay
    // sockets via the same applyPrivacy path as the master toggle.
    if (privacy && typeof privacy === 'object') {
      const PRIVACY_KEYS = ['pulse', 'registry', 'fees', 'blocks', 'price', 'webhooks', 'mapData'];
      const prevPulseOn = !(cfg.privacy && cfg.privacy.pulse === false);
      if ('price' in privacy) pricesNow = true;
      cfg.privacy = cfg.privacy || {};
      for (const k of PRIVACY_KEYS) if (k in privacy) cfg.privacy[k] = !!privacy[k];
      state.privacy = { ...cfg.privacy };
      const nowPulseOn = !(cfg.privacy.pulse === false);
      if (prevPulseOn !== nowPulseOn) {
        try { if (networkStatsController && networkStatsController.applyPrivacy) networkStatsController.applyPrivacy(); }
        catch (e) { console.warn('[config] applyPrivacy (pulse toggle) failed:', e.message); }
      }
    }
    // v3.1.1: per-miner temp alert overrides. Merge semantics: { name: {amber,
    // red} } upserts, { name: null } clears. Values sanitized server-side so
    // every client agrees; capped to keep cfg bounded.
    const { tempOverrides } = req.body || {};
    if (tempOverrides && typeof tempOverrides === 'object' && !Array.isArray(tempOverrides)) {
      cfg.tempOverrides = cfg.tempOverrides || {};
      for (const [name, v] of Object.entries(tempOverrides)) {
        // the whole name, address and all: cut at 64 letters, a taproot address (62)
        // left no room for the worker's own name, and its alerts never applied (3.9.34)
        const key = String(name).slice(0, 160);
        if (v == null) { delete cfg.tempOverrides[key]; continue; }
        let amber = Math.round(Number(v.amber)), red = Math.round(Number(v.red));
        if (!Number.isFinite(amber) || !Number.isFinite(red)) continue;
        amber = Math.min(115, Math.max(40, amber));
        red   = Math.min(120, Math.max(amber + 1, red));
        if (Object.keys(cfg.tempOverrides).length >= 128 && !(key in cfg.tempOverrides)) continue;
        cfg.tempOverrides[key] = { amber, red };
      }
      state.tempOverrides = cfg.tempOverrides;
    }
    // 3.9.51: the limits for all miners (each browser had its own until then, and the alerts need
    // one), and whether a miner that hangs is started again (miner-care.js)
    if (req.body && req.body.tempLimits && typeof req.body.tempLimits === 'object') {
      const amber = Math.round(Number(req.body.tempLimits.amber)), red = Math.round(Number(req.body.tempLimits.red));
      if (Number.isFinite(amber) && Number.isFinite(red)) { const a = Math.min(115, Math.max(40, amber)); cfg.tempLimits = { amber: a, red: Math.min(120, Math.max(a + 1, red)) }; state.tempLimits = cfg.tempLimits; }
    }
    if (req.body && req.body.care && typeof req.body.care === 'object') { cfg.care = cleanCare(req.body.care, cfg.care); state.careSettings = cfg.care; }
    if (req.body && req.body.minerModels) {
      cfg.minerModels = mergeMinerModels(cfg.minerModels, req.body.minerModels);
      state.minerModels = cfg.minerModels;
    }
    if (req.body && req.body.minerPhotos) setMinerPhotos(req.body.minerPhotos);
    if (kwhPrice !== undefined) {
      if (kwhPrice === null) delete cfg.kwhPrice; else cfg.kwhPrice = kwhPrice;
      state.kwhPrice = kwhPrice;
    }
    if (rigWatts !== undefined) {
      if (rigWatts === null) delete cfg.rigWatts; else cfg.rigWatts = rigWatts;
      state.rigWatts = rigWatts;
    }
    if (lang) { cfg.lang = lang; state.lang = lang; }
    // 3.9.51: where its owner lives, for the weekly report: the time zone and the money of a dashboard
    if (home) { cfg.home = home; state.home = home; }
    if (currency && !state.currencies.includes(currency)) {
      cfg.currencies = addCurrency(cfg.currencies, currency);
      state.currencies = [...MAIN_CURRENCIES, ...cfg.currencies];
      pricesNow = true;
    }
    await saveConfig();
    if (pricesNow) pollPrices().catch(() => {});
    if (addressChanged) await writeCkpoolConf();
    // (everywhere: sent by the page that shows it when the two pools have two addresses, and saves this one for both)
    if (isCash && cfg.payoutAddress && payoutAddress != null && (addressChanged || (req.body && req.body.everywhere === true))) sv2Follows(cfg.payoutAddress);
    if (cfg.payoutAddress && (state.status === 'no_address' || state.status === 'starting')) state.status = 'running';
    res.json({ ok: true, ...cfgPublic() });
    broadcast({ type: 'CONFIG', data: cfgPrivate() });
  } catch (e) {
    console.error("[api error]", req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ error: "Internal server error" });
  }
});

// 3.9.52: a photo its owner took of a miner, in the dashboard (MinerPhoto.jsx makes it small and square). The
// picture itself is the body; ?miner= is the worker that shows it, ?cut=1 says it stands free of its background
function setMinerPhotos(patch) {
  cfg.minerPhotos = mergeMinerPhotos(cfg.minerPhotos, patch, minerPhotos.has);
  state.minerPhotos = cfg.minerPhotos;
  minerPhotos.keep(cfg.minerPhotos);
}
app.post('/api/miner-photos', express.raw({ type: ['image/webp', 'image/jpeg', 'image/png'], limit: LARGEST_PHOTO }), async (req, res) => {
  try {
    const miner = String(req.query.miner || '');
    if (!miner) return res.status(400).json({ error: 'no-miner' });
    const r = minerPhotos.add(req.body, req.query.cut === '1');
    if (r.error) return res.status(r.error === 'too-many' ? 409 : 400).json(r);
    setMinerPhotos({ [miner]: r.id });
    if (!Object.values(cfg.minerPhotos).includes(r.id)) return res.status(409).json({ error: 'too-many' });
    await saveConfig();
    res.json({ ok: true, id: r.id });
    broadcast({ type: 'CONFIG', data: cfgPrivate() });
  } catch (e) {
    console.error('[api error]', req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ error: 'Internal server error' });
  }
});
// named after what is in it, so a browser may keep it for good
app.get('/api/miner-photos/:id', (req, res) => {
  const p = minerPhotos.read(req.params.id);
  if (!p) return res.status(404).json({ error: 'not-found' });
  res.setHeader('Content-Type', p.type);
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.end(p.buf);
});

// CSV exports
// iter27c bug 5: proper RFC-4180 quoting. Worker names, miner subversion
// strings, and pool names can contain commas, quotes, or newlines. Wrap
// each field in "..." and double any embedded quotes.
function csvEscape(v) {
  if (v == null) return '';
  const s = String(v);
  // Always quote — keeps output uniform and safe against future special chars.
  return '"' + s.replace(/"/g, '""') + '"';
}
function rowsToCsv(rows) {
  return rows.map(r => r.map(csvEscape).join(',')).join('\n');
}
// 3.9.71: a time as a table shows it. The columns with the milliseconds stay as they were
const asUtc = (ms) => (Number(ms) > 0 && Number(ms) < 8e15 ? new Date(Number(ms)).toISOString().slice(0, 19).replace('T', ' ') : '');

app.get('/api/export/blocks.csv', (req, res) => {
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="solostrike-blocks.csv"');
  // v3.9.0: the block's own time field is `timestamp` (the ts column was empty)
  // 3.9.71: in LoneStrike Cash the reward is in BCH (the column said BTC)
  const rows = [['height','hash','timestamp',`reward_${COIN.ticker.toLowerCase()}`,'finder','protocol','time_utc']];
  (state.blocks || []).forEach(b => rows.push([b.height, b.hash || '', b.ts || b.timestamp || '', b.reward || '',
                                               b.finder || '', b.protocol || '', asUtc(b.ts || b.timestamp)]));
  res.send(rowsToCsv(rows));
});

app.get('/api/export/workers.csv', (req, res) => {
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="solostrike-workers.csv"');
  const wl = Object.values(state.workers || {});
  const rows = [['name','status','hashrate','accepted','rejected','best','last_seen','miner_type','last_seen_utc']];
  wl.forEach(w => rows.push([w.name, w.status, w.hashrate || 0, w.shares || 0, w.rejected || 0, ((state.shareCounters && state.shareCounters[w.name] && state.shareCounters[w.name].bestSinceReset) || 0), w.lastSeen || 0, w.minerType || '', asUtc(w.lastSeen)]));
  res.send(rowsToCsv(rows));
});

// Reset best difficulty. Body: { worker } resets one miner; omit/null resets
// all. Zeros SoloStrike's best-since-reset (which every best-diff display reads)
// and clears the derived stores (Near Strikes, Best Share Trend) so nothing
// refills from ckpool. ckpool's cumulative lifetime best is left untouched and
// stays available as the per-worker/pool lifetime readout.
// v3.9.2: the device API (device-api.js) for gadgets that can't log in to
// Umbrel. Umbrel's login lets this one path through (docker-compose.yml);
// the device key opens it, not the dashboard's API key.
app.get('/api/device', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!deviceKeys.get()) {
    return res.status(403).json({ error: 'device-api-off', hint: say('en', 'Turn it on in LoneStrike: Settings → Privacy → Device API.') });
  }
  const k = (req.query && typeof req.query.key === 'string' ? req.query.key : null) || req.get('x-device-key');
  if (!deviceKeys.matches(k)) {
    return res.status(401).json({ error: 'unauthorized', hint: 'Add ?key=<device key> (Settings → Privacy → Device API).' });
  }
  try {
    res.json(buildDeviceSummary(state, { getLive: getLiveForWorker, lang: langOf(req.query && req.query.lang) || cfg.lang || 'en' }));
  } catch (e) {
    console.error('[api error]', req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ error: 'Internal server error' });
  }
});

// The device key, from the dashboard (the API key guards these as usual).
app.get('/api/keys/device', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ enabled: !!deviceKeys.get(), key: deviceKeys.get() });
});
app.post('/api/keys/device', (req, res) => {
  try {
    const op = req.body && req.body.op;
    if (op === 'create') deviceKeys.create();
    else if (op === 'regenerate') deviceKeys.regenerate();
    else if (op === 'off') deviceKeys.off();
    else return res.status(400).json({ error: 'op must be create, regenerate or off' });
    console.log(`[device-api] ${op === 'off' ? 'turned off' : op === 'create' ? 'key created' : 'key replaced'}`);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, enabled: !!deviceKeys.get(), key: deviceKeys.get() });
  } catch (e) {
    console.error('[api error]', req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ error: 'Internal server error' });
  }
});

// v3.9.0: dismiss a lost-block alert (or all of them) on every device.
app.post('/api/block-issues/ack', (req, res) => {
  try {
    const body = req.body || {};
    const id = typeof body.id === 'string' ? body.id : null;
    if (!id && body.all !== true) return res.status(400).json({ error: 'id or all required' });
    let n = 0;
    for (const i of state.blockIssues || []) {
      if (i && !i.ack && (body.all === true || i.id === id)) { i.ack = true; i.ackAt = Date.now(); n++; }
    }
    if (id && !n && !(state.blockIssues || []).some(i => i && i.id === id)) {
      return res.status(404).json({ error: 'No such block issue' });
    }
    savePersist({ blockIssues: state.blockIssues });
    res.json({ ok: true, acked: n, open: (state.blockIssues || []).filter(i => i && !i.ack).length });
  } catch (e) {
    console.error("[api error]", req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ error: "Internal server error" });
  }
});

// LoneStrike Cash: SV2 workers' bests and counters are kept by Cash's engine
// service, so their resets happen there too. `kind` keeps a best reset from
// zeroing counts and the reverse, and keeps 'all' from restarting the pool
// (which the engine's own page did). Null when there is nothing to send.
async function cashEngineReset(scope, kind) {
  if (!cashBridge || !scope) return null;
  try { return (await cashBridge.request('POST', '/api/reset', { scope, kind })).ok; }
  catch (e) { console.warn('[cash] engine reset:', e.message); return false; }
}

app.post('/api/reset-best-diff', async (req, res) => {
  try {
    const worker = (req.body && typeof req.body.worker === 'string' && req.body.worker.trim())
      ? req.body.worker.trim() : null;
    if (worker) {
      if (state.shareCounters && state.shareCounters[worker]) {
        state.shareCounters[worker].bestSinceReset = 0;
      }
      // drop this worker from the Near Strikes leaderboard
      if (state.snapshots && Array.isArray(state.snapshots.closestCalls)) {
        state.snapshots.closestCalls = state.snapshots.closestCalls.filter(c => c.workerName !== worker);
      }
    } else {
      if (state.shareCounters) {
        for (const n of Object.keys(state.shareCounters)) {
          state.shareCounters[n].bestSinceReset = 0;
        }
      }
      // clear pool-wide derived stores so the trend + Near Strikes restart clean
      if (state.snapshots) { state.snapshots.closestCalls = []; state.snapshots.bestTrend = []; }
      if (state.shares && Array.isArray(state.shares.bestHistory)) state.shares.bestHistory = [];
      saveHashrateHistory();      // (it is kept there, and would be back after a restart)
      if (Array.isArray(state.closestCalls)) state.closestCalls = [];
      if (state.cashEngine && state.cashEngine.sv2) state.cashEngine.sv2.best = 0;   // until the engine says so itself
    }
    savePersist({
      shareCounters: state.shareCounters,
      snapshots: state.snapshots,
      closestCalls: state.closestCalls,
    });
    if (rentals) rentals.reset('best', worker);
    const engine = isCash ? await cashEngineReset(worker ? cashBridge && cashBridge.nameFor(worker) : 'all', 'best') : null;
    res.json({ ok: true, scope: worker || 'all', ...(engine == null ? {} : { engine }) });
  } catch (e) {
    console.error("[api error]", req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ error: "Internal server error" });
  }
});

app.post('/api/reset-share-stats', async (req, res) => {
  try {
    if (state.shareCounters) {
      for (const name of Object.keys(state.shareCounters)) {
        const c = state.shareCounters[name];
        c.accepted = 0; c.rejected = 0; c.stale = 0; c.bestSdiff = 0;
        c.sdiffSum = 0;
        c.rejectReasons = {}; c.lastRejectReason = null; c.lastRejectAt = null;
      }
    }
    state.shares.acceptedCount = 0;
    state.shares.rejectedCount = 0;
    state.shares.stale = 0;
    state.shares.rejectReasons = {};
    state.shares.acceptedSdiffSum = 0;
    state.shareStatsStartedAt = Date.now();
    // 3.9.24: with where the share logs have been read to. Saved without
    // them, a restart in the next minute went back to the last minute's
    // read positions and counted the shares from before the reset again.
    savePersist({
      shareCounters: state.shareCounters,
      sharelogCursors: state.sharelogCursors,
      shareStatsStartedAt: state.shareStatsStartedAt,
    });
    if (rentals) rentals.reset('stats');
    const engine = isCash ? await cashEngineReset('all', 'counts') : null;
    res.json({ ok: true, resetAt: state.shareStatsStartedAt, ...(engine == null ? {} : { engine }) });
  } catch (e) {
    console.error("[api error]", req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ error: "Internal server error" });
  }
});

// LoneStrike Cash's own settings: the difficulty range its pool hands out, and
// its SV2 pool (payout address, share rate, idle-worker timeout, extranonce),
// plus the SV2 log for support. Only in Cash; BTC answers 404.
if (isCash) {
  const engineCfg = require('./cash/engine-config');
  const engineDown = (res, e) => {
    console.warn('[cash] engine request:', e && e.message);
    res.status(502).json({ error: 'engine-unreachable' });
  };
  const engine = () => { if (!cashBridge) throw new Error('engine bridge not started'); return cashBridge; };
  const relay = (res, r) => (r.type.includes('json') ? res.status(r.status).json(r.data) : res.status(r.status).type(r.type || 'text/plain').send(r.data));

  app.get('/api/cash/diff', (req, res) => res.json({ ok: true, ...engineCfg.readDiff() }));
  app.post('/api/cash/diff', (req, res) => {
    const b = req.body || {};
    const bad = ['min', 'start', 'max'].find((k) => b[k] != null && !(Number.isInteger(Number(b[k])) && Number(b[k]) >= 0 && Number(b[k]) <= 1e15));
    if (bad) return res.status(400).json({ error: `${bad} must be a whole number` });
    try {
      // the pool restarts when the range changes (and only then)
      const d = engineCfg.writeDiff(b);
      res.json({ ok: true, ...d });
    } catch (e) {
      console.error('[cash] diff:', e.message);
      res.status(500).json({ error: 'could not save' });
    }
  });

  app.get('/api/cash/sv2', async (req, res) => {
    try { relay(res, await engine().request('GET', '/api/sv2')); } catch (e) { engineDown(res, e); }
  });
  app.post('/api/cash/sv2', async (req, res) => {
    const b = req.body || {};
    const out = { address: String(b.address == null ? '' : b.address).trim() };
    if (out.address && !isValidBchAddress(out.address)) return res.status(400).json({ error: 'Invalid BCH address' });
    if (b.sharesPerMinute != null && b.sharesPerMinute !== '') {
      const v = Number(b.sharesPerMinute);
      if (!(v >= 0.5 && v <= 600)) return res.status(400).json({ error: 'shares per minute must be from 0.5 to 600' });
      out.sharesPerMinute = v;
    }
    if (b.workerTtlMin != null && b.workerTtlMin !== '') {
      const v = Number(b.workerTtlMin);
      if (!(Number.isInteger(v) && v >= 5 && v <= 1440)) return res.status(400).json({ error: 'idle worker timeout must be a whole number of minutes from 5 to 1440' });
      out.workerTtlMin = v;
    }
    if (b.extranonce2Bytes != null && b.extranonce2Bytes !== '') {
      const v = Number(b.extranonce2Bytes);
      if (!(Number.isInteger(v) && v >= 4 && v <= 32)) return res.status(400).json({ error: 'extranonce2 bytes must be a whole number from 4 to 32' });
      out.extranonce2Bytes = v;
    }
    try {
      const was = engineCfg.readSv2Address(), r = await engine().request('POST', '/api/sv2', out);
      // 3.9.74: and the V1 pool, the Stratum card and the links for the miners have it, too
      if (out.address && r.status < 300 && r.data && r.data.ok && (b.everywhere === true || !was || asSaved(out.address, was) !== was)) {
        const t = asSaved(out.address, cfg.payoutAddress);
        if (t !== cfg.payoutAddress) { await paysNow(t); if (state.status === 'no_address' || state.status === 'starting') state.status = 'running'; }
      }
      relay(res, r); broadcast({ type: 'CONFIG', data: cfgPrivate() });
    } catch (e) { engineDown(res, e); }
  });
  // Redacted unless raw=1 (payout address, worker names and miner IPs)
  app.get('/api/cash/sv2/log', async (req, res) => {
    const q = new URLSearchParams();
    if (String(req.query.raw) === '1') q.set('raw', '1');
    if (req.query.tail) q.set('tail', String(parseInt(req.query.tail, 10) || 4000));
    try {
      const r = await engine().request('GET', '/api/sv2/log' + (q.toString() ? '?' + q : ''));
      if (r.disposition) res.set('Content-Disposition', r.disposition);
      relay(res, r);
    } catch (e) { engineDown(res, e); }
  });
}

app.get('/api/stratum-health', (req, res) => {
  res.json(getStratumHealth());
});

// Umbrel home-screen widget endpoint — returns the four-stats JSON shape
// Umbrel expects. Mounted on /api/widget/four-stats; declared in umbrel-app.yml.
// v1.7.9 — restored to the v1.5.3 reference shape (uses transformState,
// includes 'refresh' field, omits 'link' at top level).
app.get('/api/widget/four-stats', (req, res) => {
  const t = (text) => say(cfg.lang, text);
  const formatHashrate = (hps) => {
    if (!hps || hps < 0 || !Number.isFinite(hps)) return { text: '0', subtext: 'H/s' };
    const units = ['H/s', 'KH/s', 'MH/s', 'GH/s', 'TH/s', 'PH/s', 'EH/s'];
    let rate = hps, i = 0;
    while (rate >= 1000 && i < units.length - 1) { rate /= 1000; i++; }
    return { text: rate.toFixed(2), subtext: units[i] };
  };
  // v1.11.53: align with UI's fmtDiff() in utils.js — use SI prefixes (K/M/G/T/P),
  // 2 decimals, space before unit. Previous version used K/M/B/T with 1 decimal
  // and no space, which differed from the main dashboard ('5.22 G' vs '5.2B').
  // A tester flagged the inconsistency; matching the UI formatter for consistency.
  const formatCompact = (n) => {
    if (!n || n < 0 || !Number.isFinite(n)) return '0';
    if (n < 1000) return Math.round(n).toString();
    if (n < 1e6)  return (n / 1e3).toFixed(2) + ' K';
    if (n < 1e9)  return (n / 1e6).toFixed(2) + ' M';
    if (n < 1e12) return (n / 1e9).toFixed(2) + ' G';
    if (n < 1e15) return (n / 1e12).toFixed(2) + ' T';
    return (n / 1e15).toFixed(2) + ' P';
  };
  try {
    const s = transformState(state);
    const hr = formatHashrate(s.hashrate?.current || 0);
    res.json({
      type: 'four-stats',
      refresh: '10s',
      items: [
        { title: t('Pool Hashrate'), text: hr.text, subtext: hr.subtext },
        { title: t('Workers'),       text: (s.totalWorkers || 0).toString() },
        { title: t('Blocks Found'),  text: ((s.blocks || []).length).toString() },
        { title: t('Best Diff'),     text: formatCompact(s.bestshare || 0) },
      ],
    });
  } catch (err) {
    res.json({
      type: 'four-stats',
      refresh: '10s',
      items: [
        { title: t('Pool Hashrate'), text: '—', subtext: 'H/s' },
        { title: t('Workers'),       text: '—' },
        { title: t('Blocks Found'),  text: '—' },
        { title: t('Best Diff'),     text: '—' },
      ],
    });
  }
});

const hookTestAt = new Map();   // webhook id → last test (ms), to rate-limit the Test button
app.get('/api/webhooks', (req, res) => {
  res.json({ hooks: state.webhooks || [] });
});
app.post('/api/webhooks', async (req, res) => {
  try {
    const body = req.body || {};
    const op = body.op;
    if (op === 'add') {
      const { name, url, events, allowInternal } = body;
      // (3.9.71: one that is too long was cut off, and then led nowhere)
      if (typeof url !== 'string' || !/^https?:\/\//i.test(url) || url.length > 2000) return res.status(400).json({ error: 'Invalid URL' });
      if (!Array.isArray(events) || !events.length) return res.status(400).json({ error: 'No events selected' });
      if ((state.webhooks || []).length >= MAX_HOOKS) return res.status(400).json({ error: `Max ${MAX_HOOKS} webhooks` });
      // v1.10.1 SECURITY: default-deny webhooks targeting private/loopback IPs.
      // Users with legitimate self-hosted services (Home Assistant on LAN, etc)
      // can opt in by checking the "Allow internal/LAN URL" toggle in the UI,
      // which sets allowInternal:true. The opt-in is per-webhook, not global.
      if (isPrivateUrl(url) && !allowInternal) {
        return res.status(400).json({
          error: 'This URL points to a private/local address (LAN, loopback, or .local hostname). If you are intentionally targeting a self-hosted service like Home Assistant, enable the "Allow internal/LAN URL" toggle in the form.'
        });
      }
      const id = 'wh_' + Math.random().toString(36).slice(2, 10);
      state.webhooks = [...(state.webhooks || []), {
        id,
        name: String(name || 'Webhook').slice(0, 50),
        url,
        events: events.filter(e => webhooks.EVENTS.includes(e)),
        allowInternal: !!allowInternal,
      }];
      await saveHooks();
      return res.json({ ok: true, id });
    }
    // 3.9.51: what one is told of, changed; anything else about it stays
    if (op === 'events') {
      const h = (state.webhooks || []).find((x) => x.id === body.id), list = Array.isArray(body.events) ? webhooks.EVENTS.filter((e) => body.events.includes(e)) : [];
      if (!h) return res.status(404).json({ error: 'Webhook not found' });
      if (!list.length) return res.status(400).json({ error: 'No events selected' });
      state.webhooks = state.webhooks.map((x) => (x.id === h.id ? { ...x, events: list } : x));
      await saveHooks();
      return res.json({ ok: true });
    }
    if (op === 'remove') {
      const { id } = body;
      state.webhooks = (state.webhooks || []).filter(h => h.id !== id);
      await saveHooks();
      return res.json({ ok: true });
    }
    // v3.7.10: send a test message to one webhook and report what it answered.
    if (op === 'test') {
      const h = (state.webhooks || []).find(x => x.id === body.id);
      if (!h) return res.status(404).json({ ok: false, error: 'Webhook not found' });
      if (hooksBlocked()) return res.json({ ok: false, error: 'Webhooks are switched off in Settings → Privacy.' });
      const last = hookTestAt.get(h.id) || 0;
      if (Date.now() - last < 3000) return res.status(429).json({ ok: false, error: 'Wait a moment before testing again.' });
      hookTestAt.set(h.id, Date.now());
      const r = await webhooks.deliver(h, 'test', { pool: cfg.poolName || 'SoloStrike' }, { version: state.version, lang: cfg.lang || 'en' });
      if (!r.ok) console.warn(`[webhook ${h.name}] test failed: ${r.error}`);
      return res.json({ ok: r.ok, status: r.status, error: r.ok ? undefined : r.error });
    }
    // 3.9.51: the weekly report of the week so far, to one webhook
    if (op === 'week') {
      const h = (state.webhooks || []).find((x) => x.id === body.id);
      if (!h) return res.status(404).json({ ok: false, error: 'Webhook not found' });
      if (hooksBlocked()) return res.json({ ok: false, error: 'Webhooks are switched off in Settings → Privacy.' });
      if (Date.now() - (hookTestAt.get(h.id) || 0) < 3000) return res.status(429).json({ ok: false, error: 'Wait a moment before testing again.' });
      hookTestAt.set(h.id, Date.now());
      const report = reportOfTheWeek(state); if (!report) return res.json({ ok: false, error: 'Nothing was mined this week yet.' });
      const r = await webhooks.deliver(h, 'weekly', { pool: cfg.poolName || 'SoloStrike', report }, { version: state.version, lang: cfg.lang || 'en', timeoutMs: 15000 });
      if (!r.ok) console.warn(`[webhook ${h.name}] weekly failed: ${r.error}`);
      return res.json({ ok: r.ok, status: r.status, error: r.ok ? undefined : r.error });
    }
    return res.status(400).json({ error: 'Unknown op' });
  } catch (e) {
    console.error("[api error]", req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Miner pool-alignment polling (v1.9.0) ───────────────────────────────────
// Reads each authorised miner's local API to verify pool alignment + pull
// live telemetry (temps, fans, hardware errors). Read-only — no write
// commands ever sent. Default-on; disable with `"minerPolling": false` in
// config.json. All endpoints require Umbrel session.
app.get('/api/miners/alignments', (req, res) => {
  res.json({
    enabled:    isMinerPollerEnabled(),
    alignments: getAllAlignments(),
  });
});

app.get('/api/miners/live', (req, res) => {
  res.json({
    enabled: isMinerPollerEnabled(),
    live:    getAllLive(),
  });
});

// Combined endpoint — returns full per-worker records (alignment + live)
app.get('/api/miners/records', (req, res) => {
  res.json({
    enabled: isMinerPollerEnabled(),
    records: getAllRecords(),
  });
});

app.post('/api/miners/poll/:workerName', async (req, res) => {
  try {
    const result = await pollOneMiner(req.params.workerName);
    if (!result) return res.status(404).json({ error: 'worker not found or no IP' });
    res.json({ ok: true, record: result });
  } catch (e) {
    console.error("[api error]", req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ error: "Internal server error" });
  }
});

// v2.x: WRITE settings to a miner. Session-gated (NOT in PROXY_AUTH_WHITELIST).
// Resolves the LAN IP from ckpool-harvested worker metadata — never from the
// client — and the adapter (esp-miner | cgminer) from the latest poll record.
// All values are clamped server-side in miner-control.dispatch().
app.post('/api/miners/control/:workerName', async (req, res) => {
  try {
    const name = req.params.workerName;
    const w = state.workers && state.workers[name];
    const ip = w && w.ip;
    if (!ip) return res.status(404).json({ ok: false, error: 'no_ip', message: 'No LAN IP harvested for this worker yet — reconnect it on a plain (3333) port so ckpool logs its address.' });
    const recs = (typeof getAllRecords === 'function') ? getAllRecords() : {};
    const rec = recs[name] || null;
    const adapter = rec && rec.adapter ? rec.adapter : null; // 'esp-miner' | 'cgminer' | null
    // Device context for safe tuning: the per-device voltage envelope + whether
    // the miner exposed the AxeOS HTTP API (TNA-OS on Antminer/Avalon reports as
    // cgminer but IS HTTP-tunable). All sourced from the latest poll record.
    const live = (rec && rec.live) || {};
    const ctx = {
      model:        live.model || null,
      asicModel:    live.asicModel || null,
      coreVoltageMv: live.coreVoltageMv != null ? live.coreVoltageMv : null,
      minVoltageMv: live.minVoltageMv != null ? live.minVoltageMv : null,
      maxVoltageMv: live.maxVoltageMv != null ? live.maxVoltageMv : null,
      httpTunable:  !!live.httpTunable,
      sv2Port:      STRATUM_PORTS.sv2,
    };
    const body = req.body || {};
    const action = String(body.action || '');
    if (!['tuning', 'pool', 'restart', 'avalon'].includes(action)) {
      return res.status(400).json({ ok: false, error: 'bad_action' });
    }
    const result = await minerControl.dispatch(ip, adapter, action, body, ctx);
    if (!result.ok) return res.status(502).json(result);
    if (minerCare) minerCare.hands(name);      // 3.9.51: its owner is at it
    // 3.9.63: under another name from now on: the old one goes by itself
    if (action === 'pool' && result.applied) { renamed.note(name, result.applied.user); savePersist({ renamedMiners: renamed.save() }); }
    res.json(result);
  } catch (e) {
    console.error("[api error]", req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

// 3.9.70: an S19 XP with TNA-OS, for its page on a phone (machine.js): asked when somebody looks at it, never by itself. GET: all it
// says of itself; …/shares: which of its chips found the shares of the last six hours, and what came in; POST: what it is told
const hasPage = (rec) => !!(rec && (rec.phonePage || (rec.live && rec.live.phonePage)));
const machineOf = (name) => { const w = Object.prototype.hasOwnProperty.call(state.workers || {}, name) ? state.workers[name] : null, rec = getAllRecords()[name] || null; return { w, rec, ip: w && w.ip, tna: hasPage(rec) }; };
app.get('/api/miners/machine/:workerName', async (req, res) => {
  const name = req.params.workerName, { w, rec, ip, tna } = machineOf(name); if (!ip) return res.status(404).json({ ok: false, error: 'no_ip' }); if (!tna) return res.status(409).json({ ok: false, error: 'other' });
  try {
    const r = await machine.look(ip, name, { real: Number(w.hashrate1h) || Number(w.hashrate) || 0, best: Number(w.bestshare) || 0, ports: STRATUM_PORTS, coin: COIN.app, samples: rec.hrSamples || [], limit: (state.machineLimits || {})[name] || 0,
      found: (mhz) => { if ((state.machineLimits || {})[name] !== mhz) { state.machineLimits = { ...(state.machineLimits || {}), [name]: mhz }; savePersist({ machineLimits: state.machineLimits }).catch(() => {}); } } });
    res.status(r.ok ? 200 : 502).json(r);
  } catch (e) { console.error('[api error]', req.method, req.path, e && (e.stack || e.message)); res.status(500).json({ ok: false, error: 'odd' }); }
});
const foundShares = new Map();      // name → { at, found }: reading six hours of shares is work, and they don't change that fast
// 3.9.74: LoneStrike Cash keeps them itself, its engine has thrown them away by then (machine-shares.js)
const machineShares = require('./machine-shares').createMachineShares({ wants: (name) => hasPage(getAllRecords()[name]) });
app.get('/api/miners/machine/:workerName/shares', async (req, res) => {
  const name = req.params.workerName, { rec, tna } = machineOf(name); if (!tna) return res.status(409).json({ ok: false, error: 'other' });
  try {
    let all; if (isCash) all = machineShares.get(name); else {
      let had = foundShares.get(name);
      if (!had || Date.now() - had.at > 120000) { had = { at: Date.now(), found: machine.sharesOf(CKPOOL_LOG_DIR, name, 6) }; foundShares.set(name, had); if (foundShares.size > 20) foundShares.delete(foundShares.keys().next().value); }
      all = { ...(await had.found), hours: 6 };
    }
    const chip = String(req.query.chip || ''), many = Number(req.query.chips) || 0, told = all.good.filter((s) => s[1] !== null), by = (l) => machine.chipsFrom(l.map((s) => s[1]), chip, many), chips = by(told);
    // what was refused: since its program started, as it counts them itself, or of the last hours. Its SV2 pool only counts them
    const up = Number(req.query.up) || 0, whole = !(up > 0 && up < all.hours * 3600), why = isCash && !all.bad.length ? ((state.shareCounters || {})[name] || {}).rejectReasons : null;
    const refused = why ? { all: true, of: Object.entries(why).map(([w, n]) => ({ why: w, n, last: 0 })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n).slice(0, 6) } : { all: !whole, of: machine.refused(all.bad, whole ? 0 : Date.now() - up * 1000) };
    res.json({ ok: true, hours: all.hours, shares: all.good.length, chips, soon: !chips && told.length > 0 && told.length < many * 5, late: by(told.filter((s) => s[0] * 1000 > Date.now() - 7200e3)), last: machine.lastOf(told, chip, many), arrived: machine.arrived(all.good), hour: machine.hourOf(all.good), refused });
  } catch (e) { foundShares.delete(name); console.error('[api error]', req.method, req.path, e && (e.stack || e.message)); res.status(500).json({ ok: false, error: 'odd' }); }
});
// 3.9.74: its pools for the form, with their keys and names, so only when somebody opens it. New ones are set here at leisure, its
// mining has to start again for them (machine-pools.js); the page asks how it went
const poolJobs = machine.createPoolJobs((ip, v) => machine.setPools(ip, v)), ASKED_WRONG = ['bad_action', 'empty', 'order', 'none', 'host', 'port', 'key', 'user'];
app.get('/api/miners/machine/:workerName/pools', async (req, res) => {
  const name = req.params.workerName, { ip, tna } = machineOf(name), job = poolJobs.of(name); if (job && job.state === 'going') return res.json({ ok: true, pools: null, job });
  if (!ip) return res.status(404).json({ ok: false, error: 'no_ip' }); if (!tna) return res.status(409).json({ ok: false, error: 'other' });
  try { const r = await machine.poolsNow(ip); res.status(r.ok ? 200 : 502).json({ ...r, job }); } catch (e) { console.error('[api error]', req.method, req.path, e && (e.stack || e.message)); res.status(500).json({ ok: false, error: 'odd' }); }
});
app.post('/api/miners/machine/:workerName', async (req, res) => {
  const name = req.params.workerName, { ip, tna } = machineOf(name), b = req.body && typeof req.body === 'object' ? req.body : {}; if (!ip) return res.status(404).json({ ok: false, error: 'no_ip' }); if (!tna) return res.status(409).json({ ok: false, error: 'other' });
  try {
    let r; if (b.what === 'pools') {
      const job = poolJobs.start(name, ip, b); if (!job) return res.status(409).json({ ok: false, error: 'busy' }); job.done.then(() => pollOneMiner(name)).catch(() => {});
      r = await Promise.race([job.done, new Promise((done) => setTimeout(done, 4000, { ok: true, how: 'going' }))]);      // what was typed wrong is known at once
    } else r = await machine.tell(ip, String(b.what || ''), b);
    if (r.ok && b.what !== 'ping' && minerCare) minerCare.hands(name, b.what === 'off');
    if (r.ok) pollOneMiner(name).catch(() => {});
    res.status(r.ok ? 200 : ASKED_WRONG.includes(r.error) ? 400 : 502).json(r);
  } catch (e) { console.error('[api error]', req.method, req.path, e && (e.stack || e.message)); res.status(500).json({ ok: false, error: 'odd' }); }
});

// 3.9.66: the same miner under another name keeps its plug, its photo, its model and its limits
function goesOnAs(from, to) { machineShares.renamed(from, to); if (smartPlugs) smartPlugs.rename(from, to); if (minerCare) minerCare.renamed(from, to); if (carryOver(cfg, from, to)) saveConfig().catch((e) => console.warn('[config]', e.message)); }
// 3.9.63: an offline miner off the list, before its 24 hours are over (removed.js). It is back with its next share
app.post('/api/miners/remove/:workerName', async (req, res) => {
  try {
    const name = req.params.workerName, w = Object.prototype.hasOwnProperty.call(state.workers || {}, name) ? state.workers[name] : null;
    if (!w) return res.json({ ok: true });      // it has gone by itself
    if (w.status !== 'offline') return res.status(409).json({ ok: false, error: 'online' });
    const heir = heirOf(w, state.workers); if (heir) goesOnAs(name, heir);      // 3.9.66: renamed on its own page
    state.removed.add(name); delete state.workers[name];
    await savePersist({ removedMiners: state.removed.save() });
    broadcast({ type: 'STATE_UPDATE', data: transformState(state, { compact: true }) });
    res.json({ ok: true });
  } catch (e) {
    console.error("[api error]", req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

// ── Smart plugs (3.9.64, plugs/) ────────────────────────────────────────────
// What each of them is, which miners hang on it, and what it says of itself. A login goes in here and never comes out.
app.get('/api/plugs', (req, res) => res.json({ ok: true, plugs: smartPlugs ? smartPlugs.list(true) : [] }));
app.post('/api/plugs/:what', async (req, res) => {
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const does = { find: () => smartPlugs.find(String(b.brand || ''), b), add: () => smartPlugs.add(b), set: () => smartPlugs.change(b), remove: () => smartPlugs.remove(b.id), test: () => smartPlugs.test(b.id), cycle: () => smartPlugs.cycle(b.id) };
  if (!Object.prototype.hasOwnProperty.call(does, req.params.what)) return res.status(404).json({ ok: false, error: 'odd' });
  if (!smartPlugs) return res.status(503).json({ ok: false, error: 'odd' });
  try {
    const rest = req.params.what === 'cycle' ? new Set(Object.entries(getAllRecords()).filter(([, r]) => r && r.live && r.live.standby).map(([n]) => n)) : null;      // 3.9.67: who stands by stays so
    const out = await does[req.params.what]();
    if (out.ok && req.params.what === 'set') smartPlugs.note(getAllRecords());
    // its owner is at it: nothing is done to those miners for a while
    if (out.ok && minerCare) for (const m of req.params.what === 'cycle' ? out.miners || [] : req.params.what === 'set' && Array.isArray(b.miners) ? b.miners : []) if (state.workers[m]) minerCare.hands(m, !!rest && !rest.has(m));
    res.json(out);
  } catch (e) {
    console.error('[api error]', req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ ok: false, error: 'odd' });
  }
});

// ── SoloStrike Network ──────────────────────────────────────────────────────
app.get('/api/network-stats', (req, res) => {
  res.json(state.networkStats || { enabled: false, pools: 0, hashrate: 0, workers: 0, blocks: 0, versions: {} });
});

app.post('/api/network-stats/enable', (req, res) => {
  if (!networkStatsController) return res.status(503).json({ error: 'network-stats not initialized yet' });
  networkStatsController.enable();
  res.json({ ok: true, enabled: true });
});

// v2.x: alias registry. Session-gated (NOT in PROXY_AUTH_WHITELIST). The claim is
// signed server-side with the node's Nostr key, where the key already lives.
app.get('/api/alias/status', (req, res) => {
  if (!networkStatsController || typeof networkStatsController.getAliasStatus !== 'function') {
    return res.status(503).json({ error: 'network-stats not initialized yet' });
  }
  res.json(networkStatsController.getAliasStatus());
});

app.post('/api/alias/claim', async (req, res) => {
  try {
    if (!networkStatsController || typeof networkStatsController.submitAliasClaim !== 'function') {
      return res.status(503).json({ ok: false, error: 'network-stats not initialized yet' });
    }
    const name = req.body && req.body.name;
    if (!name || typeof name !== 'string') return res.status(400).json({ ok: false, error: 'missing_name' });
    const result = await networkStatsController.submitAliasClaim(name);
    res.status(result && result.ok ? 200 : 409).json(result);
  } catch (e) {
    console.error("[api error]", req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

app.post('/api/network-stats/disable', (req, res) => {
  if (!networkStatsController) return res.status(503).json({ error: 'network-stats not initialized yet' });
  networkStatsController.disable();
  res.json({ ok: true, enabled: false });
});

app.post('/api/network-stats/regenerate', (req, res) => {
  if (!networkStatsController) return res.status(503).json({ error: 'network-stats not initialized yet' });
  networkStatsController.regenerateIdentity();
  res.json({ ok: true, message: 'Identity regenerated. Restart the API container to apply.' });
});

// User pool location pin. Body: { lat, lon } — both numbers — or
// { lat: null, lon: null } to clear. Server always snaps to 5° grid before
// storing or broadcasting (privacy invariant: never finer than ~500km).
app.post('/api/network-stats/location', async (req, res) => {
  if (!networkStatsController) return res.status(503).json({ error: 'network-stats not initialized yet' });
  if (typeof networkStatsController.setPoolLocation !== 'function') {
    return res.status(501).json({ error: 'setPoolLocation not supported in this API version' });
  }
  const { lat, lon } = req.body || {};
  if (lat === null && lon === null) {
    networkStatsController.setPoolLocation(null);
    await saveConfig();
    return res.json({ ok: true, location: null });
  }
  const latNum = Number(lat), lonNum = Number(lon);
  if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) {
    return res.status(400).json({ error: 'lat and lon must be numbers' });
  }
  const ok = networkStatsController.setPoolLocation([latNum, lonNum]);
  if (!ok) return res.status(400).json({ error: 'Coordinates out of range (lat: -90..90, lon: -180..180)' });
  await saveConfig();
  res.json({ ok: true, location: cfg.poolLocation });
});

// Self-declared roster flag. Body: { code } — a region code ("US" / "US-TX")
// or null/'' to clear (fall back to the geo-guess from the pin). No
// coordinates involved; just the region code the user chose to display.
app.post('/api/network-stats/roster-flag', async (req, res) => {
  if (!networkStatsController) return res.status(503).json({ error: 'network-stats not initialized yet' });
  if (typeof networkStatsController.setRosterFlag !== 'function') {
    return res.status(501).json({ error: 'setRosterFlag not supported in this API version' });
  }
  const { code } = req.body || {};
  const ok = networkStatsController.setRosterFlag(code == null ? null : code);
  if (!ok) return res.status(400).json({ error: 'Invalid region code (expected "US" or "US-TX" form, or null to clear)' });
  await saveConfig();
  res.json({ ok: true, rosterFlag: cfg.rosterFlag });
});

// 3.9.47: which theme the dashboard wears, for this pool's coin in the Strikers list. Kept with
// Pulse off, too: it goes nowhere until Pulse is on.
app.post('/api/network-stats/theme', async (req, res) => {
  if (!networkStatsController) return res.status(503).json({ error: 'network-stats not initialized yet' });
  const before = cfg.pulseTheme;
  if (!networkStatsController.setTheme((req.body || {}).theme)) return res.status(400).json({ error: 'bad-theme' });
  if (cfg.pulseTheme !== before) await saveConfig();
  res.json({ ok: true, theme: cfg.pulseTheme });
});

// v1.7.1 — Backup the encrypted identity to plaintext on user demand (localhost-only).
app.post('/api/network-stats/export-backup', (req, res) => {
  if (!networkStatsController) return res.status(503).json({ error: 'network-stats not initialized yet' });
  if (typeof networkStatsController.exportBackup !== 'function') {
    return res.status(501).json({ error: 'exportBackup not supported in this API version' });
  }
  const ip = req.ip || req.connection?.remoteAddress || '';
  const isLocal = ip === '127.0.0.1' || ip === '::1' || ip.startsWith('::ffff:127.') || ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('172.');
  if (!isLocal) return res.status(403).json({ error: 'export-backup requires local access' });
  try {
    const backup = networkStatsController.exportBackup();
    res.json({ ok: true, ...backup });
  } catch (e) {
    console.error("[api error]", req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ error: "Internal server error" });
  }
});

// v1.7.3 — Async toggle Tor routing with reachability pre-flight + hot-swap.
// Returns { ok, mode, via, error } so UI can show specific feedback.
app.post('/api/network-stats/tor', async (req, res) => {
  if (!networkStatsController) return res.status(503).json({ error: 'network-stats not initialized yet' });
  if (typeof networkStatsController.setTorEnabled !== 'function') {
    return res.status(501).json({ error: 'tor toggle not supported in this API version' });
  }
  const enabled = !!(req.body && req.body.enabled);
  try {
    const result = await networkStatsController.setTorEnabled(enabled);
    if (!result.ok) {
      return res.json({
        ok: false,
        enabled: false,
        mode: result.mode,
        via: result.via,
        error: result.error,
      });
    }
    res.json({
      ok: true,
      enabled: result.mode === 'tor',
      mode: result.mode,
      via: result.via,
    });
  } catch (e) {
    console.error("[api error]", req.method, req.path, e && (e.stack || e.message));
    res.status(500).json({ error: "Internal server error" });
  }
});

// v1.7.1 — Security telemetry endpoint for diagnostics
app.get('/api/network-stats/security', (req, res) => {
  if (!networkStatsController) return res.status(503).json({ error: 'network-stats not initialized yet' });
  if (typeof networkStatsController.securityStats !== 'function') {
    return res.status(501).json({ error: 'security stats not supported in this API version' });
  }
  res.json(networkStatsController.securityStats());
});

app.get('/metrics', (req, res) => {
  const s = transformState(state);
  const lines = [];
  const add = (name, help, type, value) => {
    lines.push(`# HELP ${name} ${help}`);
    lines.push(`# TYPE ${name} ${type}`);
    lines.push(`${name} ${value}`);
  };
  add('solostrike_hashrate_hps', 'Pool hashrate in H/s', 'gauge', s.hashrate?.current || 0);
  add('solostrike_workers_total', 'Total registered workers', 'gauge', (s.workers || []).length);
  add('solostrike_workers_online', 'Currently mining workers', 'gauge', (s.workers || []).filter(w => w.status !== 'offline').length);
  add('solostrike_blocks_found', 'Total blocks found', 'counter', (s.blocks || []).length);
  add('solostrike_shares_accepted', 'Accepted shares (count)', 'counter', s.shares?.acceptedCount || 0);
  add('solostrike_shares_rejected', 'Rejected shares (count)', 'counter', s.shares?.rejectedCount || 0);
  add('solostrike_shares_stale',    'Stale shares (count)',    'counter', s.shares?.stale || 0);
  add('solostrike_best_share', 'Best share difficulty (all-time)', 'gauge', s.bestshare || 0);
  add('solostrike_network_hashrate', 'Bitcoin network hashrate over the last 1008 blocks, about a week (H/s)', 'gauge', s.network?.hashrate || 0);
  add('solostrike_network_hashrate_day', 'Bitcoin network hashrate over the last 144 blocks, about a day (H/s)', 'gauge', s.network?.hashrateDay || 0);
  add('solostrike_network_difficulty', 'Bitcoin network difficulty', 'gauge', s.network?.difficulty || 0);
  add('solostrike_block_height', 'Latest block height', 'gauge', s.network?.height || 0);
  add('solostrike_node_connected', 'Bitcoin Core RPC reachable (1/0)', 'gauge', s.nodeInfo?.connected ? 1 : 0);
  add('solostrike_node_peers', 'Bitcoin Core peer count', 'gauge', s.nodeInfo?.peers || 0);
  add('solostrike_uptime_seconds', 'API uptime (seconds)', 'counter', Math.floor((Date.now() - state.startedAt) / 1000));
  res.setHeader('Content-Type', 'text/plain');
  res.send(lines.join('\n') + '\n');
});

const strikesChanged = createStrikeWatch();   // 3.9.37: a new near strike shows on an open page (card-records.js)
setInterval(() => {
  const strikes = strikesChanged(state.snapshots);
  if (wss.clients.size === 0) return;
  // 3.9.51: put together once. It was made twice every five seconds, the first time only to see how large it is
  const data = transformState(state, { compact: true, strikes });
  if (!global.__ssLastSizeLog || Date.now() - global.__ssLastSizeLog > 60000) {      // v1.11.46: how large, once a minute
    console.log('[broadcast] STATE_UPDATE size:', JSON.stringify(data).length, 'bytes');
    global.__ssLastSizeLog = Date.now();
  }
  broadcast({ type: 'STATE_UPDATE', data });
}, 5000);

// ── Snapshots scheduler ────────────────────────────────────────────────────
// 3.9.24: today's daily snapshot is kept current every minute, under today's
// UTC date, from today's hashrate. Before, one snapshot was taken at UTC
// midnight: it was dated the new day although it held the day that had just
// ended, and a day the API wasn't running at midnight (an update in the
// evening, US time) had no snapshot at all.
function startSnapshotScheduler() {
  const ROLLUP_INTERVAL_MS = Math.min(60 * 1000, 2 * SETTLE_MS);

  const tick = () => {
    try {
      const now = Date.now();
      const dayStart = new Date(now); dayStart.setUTCHours(0, 0, 0, 0);
      refreshDailySnapshot(state.snapshots, captureDailySnapshot(state, { now, since: dayStart.getTime() }));
      state.snapshots.lastRollupDate = new Date(now).toISOString().slice(0, 10);
      updateClosestCalls(state.snapshots, state);
      // v1.12.0: persist block-effort history + best-share trend samples.
      syncBlockEffort(state.snapshots, state);
      sampleBestTrend(state.snapshots, state);
      savePersist({ snapshots: state.snapshots, closestCalls: state.closestCalls })
        .catch(e => console.error('[snapshots] persist failed:', e.message));
    } catch (e) { console.error('[snapshots] interval failed:', e.message); }
  };
  // the first one once the first polls are in
  setTimeout(tick, Math.min(5 * 1000, SETTLE_MS));
  setInterval(tick, ROLLUP_INTERVAL_MS);

  console.log(`[Snapshots] Scheduler started (today's snapshot kept current every ${ROLLUP_INTERVAL_MS/1000}s)`);
}

// ── Boot sequence ─────────────────────────────────────────────────────────
// LoneStrike Cash: Cash's engine service (umbrel-bch-apps) owns its SV2
// accounting and its block record; the bridge reads it every 5 seconds. New
// local blocks are announced the way LoneStrike's are.
let cashBridge = null;
// 3.9.51: this pool's luck of the week (week-luck.js), three times a minute
let countedAt = 0, trophiesAt = 0, trophiesSaved = 0;
const onPulse = () => !!cfg.networkStatsEnabled && !cfg.privateMode && !(cfg.privacy && cfg.privacy.pulse === false);
function countTheWeek(st) {
  const t = Date.now(); if (!myWeek || t - countedAt < Math.min(20e3, SETTLE_MS)) return; countedAt = t;
  if (isCash) myWeek.engine(st.cashEngine && st.cashEngine.sv2 && st.cashEngine.sv2.weeks);
  if (ownCensusCounts(st)) myWeek.on();
  const w = myWeek.get(), x = w.cur;
  if (onPulse()) champions.hear('you', { alias: cfg.pulseAlias || null, rf: cfg.rosterFlag || null }, w);
  st.weekLuck = { w: x.w, ends: weekLuck.weekStart(x.w + 1), luck: +weekLuck.luckOf(x).toFixed(2), best: x.b, h: x.h, in: weekLuck.enough(x, t) };
}
// 3.9.51: what was reached (trophies.js). Not before the engine's files, and in LoneStrike Cash its own engine, have
// been read: what was there all along would look new
const SETTLE_MS = Number(process.env.SETTLE_MS) || 45e3;      // after a start, before anything is said (a test's is shorter)
function lookAtTrophies(st) {
  const t = Date.now(); if (!trophies || t - trophiesAt < Math.min(20e3, SETTLE_MS) || t - state.startedAt < SETTLE_MS || (cashBridge && !cashBridge.health().ok)) return; trophiesAt = t;
  trophies.check(trophyFacts(st, { sv2: cashBridge ? cashBridge.sv2Hashrate().hr1m : 0, crowns: champions.won() }));
  st.trophies = trophies.view();
  if (trophies.changed !== trophiesSaved) { trophiesSaved = trophies.changed; savePersist({ trophies: trophies.save() }); }
}
function toldOfTrophies(list) {
  console.log('[trophies] new:', list.map((x) => x.id).join(', '));
  const tell = list.filter((x) => x.id !== 'block'), who = tell.length === 1 && tell[0].who;      // a block has its own message
  if (tell.length) fireHooks('trophy', { trophies: tell, workers: who ? [{ name: webhooks.shortWorker(who), worker: String(who).slice(0, 200) }] : [] }).catch(() => {});
}

// 3.9.51: the week in one message (week-report.js), on Sundays at 6 pm where its owner lives
let reports = null, reportsAt = 0;
function reportOfTheWeek(st, until = Date.now()) {
  const zone = (state.home && state.home.zone) || 'UTC', w = myWeek.get(), from = weekReport.monday(until - 1, zone), turned = weekLuck.weekStart(w.cur.w);
  const x = w.before && turned - from > until - Math.max(from, turned) ? w.before : w.cur;      // the race's week that most of this one lies in
  return weekReport.makeReport(st, { until, zone, luck: x, place: onPulse() ? champions.place(x.w) : null, powerOf: (m) => { const l = getLiveForWorker(m.name); return (l && l.powerW) || 0; },
    trophies: (st.trophies && st.trophies.got) || {}, care: minerCare ? minerCare.history() : [], price: cfg.kwhPrice, currency: state.home && state.home.currency });
}
function reportIfDue(st) {
  const t = Date.now(); if (!reports || t - reportsAt < Math.min(30e3, SETTLE_MS) || t - state.startedAt < SETTLE_MS) return; reportsAt = t;
  const due = reports.due(t, (state.home && state.home.zone) || 'UTC'); if (!due) return;
  savePersist({ weekReport: due.day });
  if (hooksBlocked() || !(state.webhooks || []).some((h) => webhooks.wants(h, 'weekly'))) return;
  const report = reportOfTheWeek(st, due.until); if (report) fireHooks('weekly', { report }).catch(() => {});
}

// The hashrate rentals mining now (state.rentals), for the dashboard's rental
// card (3.9.31). Kept in a file so an update doesn't start their count over.
let rentals = null;
let minerCare = null, careHistory = [];   // 3.9.51 (miner-care.js)
// 3.9.64: which plug is whose goes with the other settings; the logins are in a file of their own, readable by nobody
// else, and so in no backup (/api/backup/export takes the settings' file as it is)
let smartPlugs = null;
const PLUG_LOGINS_FILE = path.join(CONFIG_DIR, 'plug-logins.json');
async function startSmartPlugs() {
  let logins = {}; try { if (await fs.pathExists(PLUG_LOGINS_FILE)) logins = await fs.readJson(PLUG_LOGINS_FILE); } catch (e) { console.warn('[plugs] the logins could not be read:', e.message); }
  smartPlugs = createSmartPlugs({
    saved: cfg.plugs, logins,
    keep: async (list) => { if (list.length) cfg.plugs = list; else delete cfg.plugs; await saveConfig(); },
    keepLogins: async (v) => { if (restored) return; if (!(await fs.pathExists(PLUG_LOGINS_FILE))) await fs.writeFile(PLUG_LOGINS_FILE, '{}', { mode: 0o600 }); await writeJsonAtomic(PLUG_LOGINS_FILE, v); },
    ips: () => Object.values(state.workers || {}).map((w) => w && w.ip).filter(Boolean),
    miner: (name) => { const w = state.workers && state.workers[name]; return w ? { type: w.minerType || w.minerVendor || '', hashrate: Number(w.hashrate1h) || Number(w.hashrate5m) || 0 } : null; },
    tell: tellCare, locked: () => !!cfg.privateMode,
    log: (name, line) => console.log(`[plugs] ${name ? name + ' ' : ''}${line}`),
  });
  smartPlugs.resume();
  const round = () => { try { smartPlugs.note(getAllRecords()); smartPlugs.poll().catch(() => {}); } catch (e) { console.warn('[plugs]', e.message); } };
  setTimeout(round, 8000).unref(); setInterval(round, 60e3).unref();
}
// Told with the workers' names as people know them, like the other alerts
const tellCare = (event, p) => fireHooks(event, { ...p, workers: p.workers.map((w) => ({ ...w, name: webhooks.shortWorker(w.name), worker: String(w.name).slice(0, 200) })) });
let trophies = null, myWeek = null, champions = null;   // 3.9.51 (trophies.js, week-luck.js)
let outageLog = createOutageLog([]);      // 3.9.37: when each miner was off (card-records.js)
function startRentals() {
  rentals = require('./rentals').createRentals({ file: path.join(CONFIG_DIR, 'rentals.json'), highPort: isCash ? 0 : 4000 });
  rentals.load();
  setInterval(() => rentals.save(), 15000);
}
function startCashEngineBridge() {
  const { createEngineBridge } = require('./cash/engine-bridge');
  const { toSharedBlock, keptAndLost, createBlockAnnouncer } = require('./cash/blocks');
  // 3.9.54: each Stratum V2 share as it lands, from that pool's own log
  const sv2Shares = require('./cash/sv2-shares').createSv2Shares({ onShare: (at, d, name, { work, nonce }) => { beats.share(at, d, { best: newBest(d), who: rentalOf(name) }); if (name) { shareLanded(name, at); machineShares.good(name, at, nonce, work); } } });
  setInterval(sv2Shares.look, 500);
  cashBridge = createEngineBridge({
    url: process.env.CASH_ENGINE_URL || 'http://sslabs-solostrike-cash_dashboard_1:3000', key: APP_PASSWORD,
    // 3.9.16: an SV2 miner's IP (Cash 1.5.6+) goes to the miner poller, as an
    // SV1 miner's does from its shares, so its telemetry is read too
    onIp: (worker, ip) => upsertMetaForWorker(worker, { ip }),
    onRental: (worker, totals, boot) => rentals.fromEngine(worker, totals, boot),
    onShare: (worker, at) => shareLanded(worker, at),
    onLast: (worker, second) => sv2Shares.whose(worker, second),
    // if the log says nothing: as many beats as the engine counted, spread over the time since it was asked before
    onCount: (n, from, at) => sv2Shares.counted(from, () => beats.share(at, 0, { n, from })),
    port: Number(STRATUM_PORTS.sv2) || null,
  });
  const announce = createBlockAnnouncer();
  const tick = async () => {
    await cashBridge.poll();
    const list = cashBridge.blocks();
    if (!list) return;
    const { kept, lost, fresh, elsewhere } = keptAndLost(list, state.blockIssues, Date.now(), strikeCheck.of), same = lost.length === (state.blockIssues || []).length;
    state.blocks = kept; state.blockIssues = lost; state.blocksElsewhere = elsewhere;      // 3.9.63: paid you, found on another pool
    if (fresh.length || !same) savePersist({ blockIssues: lost });
    for (const issue of fresh) {
      console.warn(`[cash] ⚠ ${issue.title}: ${issue.message}`);
      try { fireHooks('block_rejected', { issue }); } catch {}
    }
    let reward = 0;
    try { reward = (computeBlockReward(state) || {}).totalBtc; } catch (_) {}
    rentals.blocks(list, reward);
    state.rentals = rentals.list(state);
    for (const b of announce(list)) {
      const block = toSharedBlock(b);
      console.log('[cash] 🎉 BLOCK FOUND:', block.height, block.hash || '(no hash)', 'by', block.finder || '(unknown)');
      try { broadcast({ type: 'BLOCK_FOUND', data: block }); } catch {}
      try { fireHooks('block_found', { block }); } catch {}
    }
  };
  tick().catch(() => {});
  setInterval(() => { tick().catch(() => {}); }, 5000);
}

// 3.9.24: the pool hashrate's last 7 days, a point a minute (the 24-hour chart
// is the last 1440 of them), in their own file: it's the biggest thing the API
// keeps, so it isn't written with persist.json three times a minute, only
// every 10 minutes and when the API stops. Before, every restart (each update)
// started the charts and averages over.
const HASHRATE_FILE = path.join(CONFIG_DIR, 'hashrate.json');
async function loadHashrateHistory() {
  try {
    if (!(await fs.pathExists(HASHRATE_FILE))) return;
    const j = await fs.readJson(HASHRATE_FILE);
    const now = Date.now();
    const week = (Array.isArray(j && j.week) ? j.week : [])
      .filter(p => p && Number.isFinite(p.ts) && Number.isFinite(p.hr) && p.hr >= 0 && now - p.ts < 7 * 24 * 3600e3 && p.ts <= now + 60e3)
      .sort((a, b) => a.ts - b.ts)
      .slice(-10080);
    state.hashrate.week = week;
    state.hashrate.history = week.filter(p => now - p.ts < 24 * 3600e3).slice(-1440);
    // 3.9.53: and the best share's and the miners' last 24 hours, a point a minute as well. Both charts
    // (Best Share Trend, Users + Workers History) still began again with every restart, so with every update
    const day = (l, n) => (Array.isArray(l) ? l : [])
      .filter((p) => Array.isArray(p) && p.length === n && p.every(Number.isFinite) && now - p[0] < 24 * 3600e3 && p[0] <= now + 60e3)
      .sort((a, b) => a[0] - b[0])
      .slice(-1440);
    state.shares.bestHistory = day(j.best, 2).map(([ts, best]) => ({ ts, best }));
    (state.pool = state.pool || {}).workersHistory = day(j.workers, 3).map(([ts, workers, users]) => ({ ts, workers, users }));
  } catch (e) { console.error('[hashrate] could not read the saved history:', e.message); }
}
async function saveHashrateHistory() {
  try {
    const week = (state.hashrate.week || []).map(p => ({ ts: p.ts, hr: p.hr }));
    const best = (state.shares.bestHistory || []).map((p) => [p.ts, p.best]), workers = ((state.pool || {}).workersHistory || []).map((p) => [p.ts, p.workers, p.users]);
    await writeJsonAtomic(HASHRATE_FILE, { savedAt: Date.now(), week, best, workers }, { spaces: 0 });
  } catch (e) { console.error('[hashrate] could not save the history:', e.message); }
}

async function main() {
  await fs.ensureDir(CONFIG_DIR);
  cfg = await loadConfig();
  const persist = await loadPersist();
  if (huntShares) huntShares.load(persist.huntShares);
  if (persist.closestCalls) state.closestCalls = persist.closestCalls;
  if (persist.blocks) state.blocks = persist.blocks;
  if (Array.isArray(persist.blockIssues)) state.blockIssues = persist.blockIssues;
  if (persist.snapshots && typeof persist.snapshots === 'object') {
    state.snapshots = persist.snapshots;
    // v1.12.0 upgrade-safe backfill: older persist files lack these arrays.
    for (const k of ['daily', 'closestCalls', 'blockEffort', 'bestTrend']) {
      if (!Array.isArray(state.snapshots[k])) state.snapshots[k] = [];
    }
  }
  // 3.9.24: the hashrate chart's 24 hours and 7 days, the Pulse Best Diff
  // record, Pulse's network peak and strike count, and where the block
  // watcher had read ckpool.log to: each kept across restarts, as they were
  // meant to be. Saved by saveHistoryBuffers below.
  await loadHashrateHistory();
  {
    const bd = persist.bestDiffPulse;
    if (bd && Number.isFinite(bd.d) && bd.d > 0 && Number.isFinite(bd.ts)) state.bestDiffPulse = { d: bd.d, ts: bd.ts, ...(typeof bd.who === 'string' && bd.who ? { who: bd.who.slice(0, 160) } : null) };
    if (Number.isFinite(persist.networkStatsPeakHashrate) && persist.networkStatsPeakHashrate > (cfg.networkStatsPeakHashrate || 0)) {
      cfg.networkStatsPeakHashrate = persist.networkStatsPeakHashrate;
      cfg.networkStatsPeakHashrateTs = persist.networkStatsPeakHashrateTs || 0;
    }
    if (Number.isFinite(persist.networkStatsTotalStrikesEver) && persist.networkStatsTotalStrikesEver > (cfg.networkStatsTotalStrikesEver || 0)) {
      cfg.networkStatsTotalStrikesEver = persist.networkStatsTotalStrikesEver;
    }
    if (Array.isArray(persist.networkStatsStrikesSeen)) {
      cfg.networkStatsStrikesSeen = [...new Set([...(cfg.networkStatsStrikesSeen || []), ...persist.networkStatsStrikesSeen])].slice(-256);
    }
    if (persist.blockWatch && typeof persist.blockWatch === 'object') state.blockWatch = persist.blockWatch;
  }
  if (persist.webhooks) state.webhooks = persist.webhooks;
  if (persist.nostrPrivkey) cfg.nostrPrivkey = persist.nostrPrivkey;
  // v3.6.3: restore the claimed alias (see saveIdentity for why it was lost)
  if (typeof persist.pulseAlias === 'string' && persist.pulseAlias) cfg.pulseAlias = persist.pulseAlias;
  if (persist.nostrInstallId) cfg.nostrInstallId = persist.nostrInstallId;
  if (typeof persist.networkStatsEnabled === 'boolean') cfg.networkStatsEnabled = persist.networkStatsEnabled;
  if (persist.pulseDeviceSalt) cfg.pulseDeviceSalt = persist.pulseDeviceSalt;
  if (typeof persist.pulseTorEnabled === 'boolean') cfg.pulseTorEnabled = persist.pulseTorEnabled;
  // v1.12.x: restore pulseFirstSeen so "Joined Nd ago" survives restarts
  if (persist.pulseRelays && typeof persist.pulseRelays === 'object') cfg.pulseRelays = persist.pulseRelays;      // 3.9.66: which relays work here, and the newest list
  if (Number.isFinite(persist.pulseFirstSeen) && persist.pulseFirstSeen > 0) {
    cfg.pulseFirstSeen = persist.pulseFirstSeen;
  }
  // iter28-fix: restore Strike Velocity ring buffer + per-worker uptime sparklines
  // from disk so 24h history survives restarts. Drop samples older than 24h on load.
  if (Array.isArray(persist.spsHistory)) {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    state.shares.spsHistory = persist.spsHistory.filter(p => p && p.ts > cutoff);
  }
  careHistory = Array.isArray(persist.careLog) ? persist.careLog : [];
  trophies = createTrophies({ cash: isCash, saved: persist.trophies, onNew: toldOfTrophies });
  if (persist.trophies) state.trophies = trophies.view();
  myWeek = weekLuck.createWeek({ saved: persist.weekLuck });
  champions = weekLuck.createChampions({ saved: persist.champions });
  reports = weekReport.createSchedule({ last: typeof persist.weekReport === 'string' ? persist.weekReport : null });
  outageLog = createOutageLog(persist.outages);
  state.outages = outageLog.list;
  state.soloSeen = Array.isArray(persist.soloSeen) ? persist.soloSeen.filter((b) => b && b.h > 0 && b.t > 0).slice(0, 12) : [];
  // 3.9.19: SV2 workers' sparklines wait for the Cash engine bridge to list them
  if (persist.sv2StatusHistory && typeof persist.sv2StatusHistory === 'object') {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    state.sv2StatusHistory = Object.create(null);
    for (const [name, hist] of Object.entries(persist.sv2StatusHistory)) {
      if (Array.isArray(hist)) state.sv2StatusHistory[name] = hist.filter(p => p && p.ts > cutoff);
    }
  }
  // 3.9.63: before any miner is put on the list
  Object.defineProperty(state, 'removed', { value: createRemoved(persist.removedMiners), writable: true });      // (not for the pages)
  renamed = createRenamed(persist.renamedMiners);
  if (persist.machineLimits && typeof persist.machineLimits === 'object') state.machineLimits = persist.machineLimits;
  strikeCheck = createStrikeCheck({ rpc, saved: persist.strikeCheck, save: (o) => savePersist({ strikeCheck: o }) });
  if (persist.workersStatusHistory && typeof persist.workersStatusHistory === 'object') {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    for (const [name, hist] of Object.entries(persist.workersStatusHistory)) {
      if (!Array.isArray(hist) || state.removed.has(name)) continue;
      const filtered = hist.filter(p => p && p.ts > cutoff);
      if (!state.workers[name]) {
        // Worker not yet rediscovered from ckpool; create a minimal stub so
        // the history isn't lost. Will be filled in on next status poll.
        state.workers[name] = {
          name, hashrate: 0, shares: 0, rejected: 0,
          sharesCount: 0, rejectedCount: 0,
          lastSeen: 0, diff: 0, status: 'offline',
          bestshare: 0,
          minerType: null, minerIcon: '▪', minerVendor: null,
          minerSource: 'unknown', userAgent: null,
          ip: null, health: 'green',
          statusHistory: filtered,
        };
      } else {
        state.workers[name].statusHistory = filtered;
      }
    }
  }
  if (isCash) {
    const ec = require('./cash/engine-config');
    // updated from Cash 1.4.x: the pool's address file already holds the payout address
    if (!cfg.payoutAddress) {
      const a = ec.readAddress();
      if (a) { cfg.payoutAddress = a; await saveConfig(); console.log('[cash] kept the payout address this install already had'); }
    }
    try { if (ec.ensureLogShares()) console.log('[cash] share logs on (the dashboard reads miners and near strikes from them)'); }
    catch (e) { console.warn('[cash] could not turn share logs on:', e.message); }
  }
  state.privateMode = !!cfg.privateMode;
  state.privacy = { ...(cfg.privacy || {}) };
  state.tempOverrides = cfg.tempOverrides || {};
  state.tempLimits = cfg.tempLimits || null;
  state.careSettings = cleanCare(null, cfg.care);
  state.minerModels = cfg.minerModels || {};
  state.minerPhotos = cfg.minerPhotos || {};
  minerPhotos.keep(cfg.minerPhotos);                  // what a loaded backup or a stop halfway left over
  state.kwhPrice = cfg.kwhPrice || null; state.rigWatts = cfg.rigWatts || null;
  state.lang = langOf(cfg.lang);
  state.home = cfg.home && weekReport.zoneOf(cfg.home.zone) ? cfg.home : null;
  cfg.currencies = cleanCurrencies(cfg.currencies);
  state.currencies = [...MAIN_CURRENCIES, ...cfg.currencies];
  state.payoutAddress = cfg.payoutAddress || null;

  // v1.11.58: sync ckpool.conf to the saved payout address on every boot.
  // Fixes the case where the address was saved (config.json) but ckpool.conf
  // still held the init placeholder — e.g. the address was set before a
  // restart, or re-submitted unchanged (which skipped the per-request write).
  // Idempotent and safe; takes effect in ckpool on its next restart. Payouts
  // already route via miner username regardless (--btcsolo).
  await writeCkpoolConf();

  // 3.9.24: the snapshots live in persist.json, loaded above. This used to load
  // snapshots.json too, which this server never writes, and put what it got
  // in their place: an empty set when the file isn't there. So each restart
  // dropped the daily history (the Year in Review), Near Strikes, block
  // effort and the best-share trend, and the next save wrote the empty set
  // over the saved one. A snapshots.json left by an early version now only
  // fills in what persist.json doesn't have.
  try {
    if (await fs.pathExists(path.join(CONFIG_DIR, 'snapshots.json'))) {
      state.snapshots = mergeSnapshots(state.snapshots, await loadSnapshots(CONFIG_DIR));
    }
  } catch (e) { console.error('snapshot load failed:', e.message); }

  // v3.8.x: bridge SV2 miners' real device IP + telemetry from the
  // translator monitoring API into worker-meta for the miner-poller.
  async function pollSv2Bridge() {
    try {
      const tel = await pollSv2Telemetry(cfg.payoutAddress);
      for (const [worker, info] of Object.entries(tel)) {
        upsertMetaForWorker(worker, { ip: info.ip, sv2: info });
      }
    } catch (_) { /* proxy absent - silent no-op */ }
  }
  setInterval(pollBitcoind, 15000);
  setInterval(pollPrices,   300000);   // both apps since 3.9.47 (prices.js)
  if (!isCash) {
    // LoneStrike only: the SRI translator's telemetry, mempool.space (fees,
    // recent blocks) and UTXOracle are all Bitcoin-only. LoneStrike
    // Cash reads its recent blocks from its own node (cash/net-blocks.js).
    pollSv2Bridge();
    setInterval(pollSv2Bridge, 30000);
    setInterval(pollMempool,  60000);
    setInterval(pollBlocks,   120000);
    // v3.1.0: oracle cadence -- first attempt 3min after boot (node RPC warm),
    // then every 30min (cheap no-op via header check until the UTC day rolls).
    setTimeout(maybeRunOracle, 3 * 60 * 1000);
    setInterval(maybeRunOracle, 30 * 60 * 1000);
  }

  // v1.11.58: fire-and-forget the initial polls instead of awaiting them.
  // These were previously awaited before server.listen(), so a slow or
  // not-yet-ready bitcoind RPC at cold boot stalled the api from binding
  // its port — the app looked dead until a manual restart. The setInterval
  // above already schedules recurring polls; these immediate calls just
  // populate state ASAP in the background, and the UI renders each value
  // as it resolves. .catch guards prevent unhandled rejections.
  pollBitcoind().catch(() => {});
  if (isCash) {
    // LoneStrike Cash: the latest blocks and their finders, from the node
    const cashNetBlocks = require('./cash/net-blocks').createNetBlocks({ rpc });
    const pollCashBlocks = async () => {
      try {
        const r = await cashNetBlocks.poll();
        state.netBlocks = r.netBlocks;
        state.topFinders = r.topFinders;
      } catch (e) { console.warn('[cash] recent blocks:', e.message); }
    };
    pollCashBlocks();
    setInterval(pollCashBlocks, 60000);
  }
  if (!isCash) {
    pollMempool().catch(() => {});
    pollBlocks().catch(() => {});
  }
  pollPrices().catch(() => {});

  if (!cfg.payoutAddress) {
    state.status = 'no_address';
  } else {
    state.status = 'starting';
  }

  await loadHooks();

  // Subsystems
  startZmq();
  startUaTailer({ configDir: CONFIG_DIR, logDir: CKPOOL_LOG_DIR });
  // v1.9.0: Miner polling is default-on. Power-user escape hatch: set
  // `"minerPolling": false` in config.json. The poller is fully read-only
  // (only sends `pools|summary|stats` over local LAN) so default-on is
  // safe — and most users would never find a Settings toggle anyway.
  startMinerPoller({
    configDir: CONFIG_DIR,
    // 3.9.64: null while this app doesn't know what the pool has got, or doesn't know the miner yet
    getLastShare: (workerName) => { const w = state.workers && state.workers[workerName]; return w && w.lastSeen && !(state.pool && state.pool.stale) && (!isCash || (cashBridge && cashBridge.health().ok)) ? Number(w.lastSeen) : null; },
    getMeta: getAllMeta,
    getPayoutAddress: () => cfg.payoutAddress,
    getWorkerVendor: (workerName) => {
      const w = state.workers && state.workers[workerName];
      return w ? (w.minerVendor || null) : null;
    },
    enabled: cfg.minerPolling !== false,
  });
  // v3.7.10: worker online/offline and new-best-share webhooks, from the
  // poller's view of the workers. Until now nothing sent the worker events.
  // 3.9.51: a miner that hangs is started again if its owner wants that, and what it says of
  // itself is watched. Told with the workers' names as people know them, like the other alerts.
  await startSmartPlugs();
  minerCare = createMinerCare({
    fire: tellCare, power: smartPlugs,
    restart: (name, rec, tries) => minerControl.dispatch(state.workers[name] && state.workers[name].ip, rec.adapter, 'restart', { whole: tries > 0 }, { httpTunable: !!(rec.live && rec.live.httpTunable), model: rec.live && rec.live.model }),
    wake: (name, rec) => minerControl.dispatch(state.workers[name] && state.workers[name].ip, rec.adapter, 'power-on', {}, { httpTunable: true }),      // 3.9.67
    read: (name) => pollOneMiner(name),
    log: (name, line) => console.log(`[care] ${webhooks.shortWorker(name)}: ${line}`),
    history: careHistory,
  });
  const workerAlerts = webhooks.createWorkerAlerts({ fire: fireHooks, quiet: minerCare.quiet });
  startRentals();
  if (isCash) startCashEngineBridge();
  const engineName = createEngineName(CKPOOL_LOG_DIR, isCash ? 'asicseer-pool' : 'ckpool-solo', process.env.LS_ENGINE_VERSION);
  startStatusPoller(state, broadcast, CKPOOL_LOG_DIR, (st) => {
    st.engine = engineName();
    // Cash: SV2 workers, the round's work and the engine's settings, on top of
    // what the engine's own files gave this poll
    if (cashBridge) {
      try { cashBridge.apply(st, { address: cfg.payoutAddress }); } catch (e) { console.warn('[cash] bridge:', e.message); }
      // 3.9.54: its SV2 miners' best share goes on the record that Pulse, the trophies and the Year in Review read
      // (best-diff.js): only the V1 pool's log was kept there
      const v2 = st.cashEngine && st.cashEngine.sv2, record = getBestDiffTracker();
      if (record && v2 && v2.best > 0) record.record(v2.best, v2.bestBy && v2.bestBy.ts, v2.bestBy && v2.bestBy.key);
    }
    // 3.9.63: the old name of a miner that sends its shares under a new one, before anything says that it is off
    const left = renamed.gone(st.workers || {});
    if (left.length) { for (const n of left) { goesOnAs(n, renamed.became(n)); st.removed.add(n); delete st.workers[n]; } savePersist({ removedMiners: st.removed.save(), renamedMiners: renamed.save() }); }
    try {
      // Cash's come from its engine, above; one that lost its place in the chain is taken back
      if (!isCash) rentals.blocks([...(st.blocks || []).slice(0, 20), ...(st.blockIssues || []).filter((i) => i && i.kind === 'orphaned').map((i) => ({ height: i.height, state: 'orphaned' }))]);
      st.rentals = rentals.list(st);
    } catch (e) { console.warn('[rentals]', e.message); }
    // 3.9.54: in the first seconds of LoneStrike Cash its SV2 miners aren't known yet. One that the V1 pool still
    // lists from an earlier day would be off since then
    const early = isCash && !cashBridge.health().ok && Date.now() - state.startedAt < 60e3;
    try {
      if (!early) minerCare.check({ workers: st.workers, records: getAllRecords(), address: cfg.payoutAddress, care: cleanCare(null, cfg.care), limits: limitsOf(cfg),
                        pool: poolOf(st) });
      st.care = minerCare.view(st.workers);
      // 3.9.64: the plug each miner hangs on, for its own page
      if (smartPlugs.size) { st.care.plugs = {}; for (const n of Object.keys(st.workers || {})) { const p = smartPlugs.of(n); if (p) st.care.plugs[n] = p; } }
    } catch (e) { console.warn('[care]', e.message); }
    try { if (!early) workerAlerts(st.workers); } catch (e) { console.warn('[webhook] worker alerts:', e.message); }
    try { countTheWeek(st); lookAtTrophies(st); } catch (e) { console.warn('[trophies]', e.message); }
    try { reportIfDue(st); } catch (e) { console.warn('[week]', e.message); }
    // 3.9.37: when each miner was off, and the solo blocks that came by (card-records.js)
    try {
      if (!early && outageLog.poll(st.workers)) st._outagesAt = Date.now();
      st.outages = outageLog.list;
      st.soloSeen = noteSolo(st.soloSeen, st.netBlocks);
    } catch (e) { console.warn('[records]', e.message); }
  }, { speed: createSpeed({ recordOf: getRecordForWorker }).look,
       ...(isCash ? { extraHashrate: () => (cashBridge.health().ok ? { ...cashBridge.sv2Hashrate(), ...cashBridge.sv2Sps(), ...cashBridge.sv2Crew() } : null) } : null) });
  startSnapshotScheduler();
  startStratumHealthPoller();
  if (!isCash) startBlockWatcher({ state, broadcast, fireHooks, savePersist, logDir: CKPOOL_LOG_DIR,
    lookupBlock: makeLookupBlock(rpc, process.env.POOL_SIGNATURE || 'LoneStrike on Umbrel/'),
    findFinder: (diff) => findShareByDiff(diff) });
  // 3.9.62: a found block can still lose its place in the chain (LoneStrike Cash's engine looks after its own)
  if (!isCash) { const look = createChainCheck({ state, rpc, fireHooks, savePersist }); setTimeout(look, 60 * 1000); setInterval(look, 10 * 60 * 1000); }
  startShareWatcher({ state, logDir: CKPOOL_LOG_DIR, savePersist, broadcast,
    onShare: (worker, line) => {
      rentals.share(worker, line);
      if (isCash) { if (line.result === true) machineShares.good(worker, landedAt(line), parseInt(line.nonce, 16), Number(line.diff) || 0); else machineShares.bad(worker, landedAt(line), line['reject-reason'] || (line.error !== 'Valid' && line.error) || ''); }
      if (line.result !== true) return;
      const at = landedAt(line), d = Number(line.sdiff) || 0;
      myWeek.share(Number(line.diff) || 0, d, at, worker); shareLanded(worker, at);
      const x = huntShares && detailOf(line); beats.share(at, d, { best: newBest(d), who: rentalOf(worker), x: x ? [...x, worker] : null });
    } });
  // 3.9.24: made here, with savePersist, once the share watcher has loaded the
  // workers' counts it may start from (it reads shares only from its first
  // tick on). It used to be made by the first accepted share, without
  // savePersist, so the Pulse Best Diff record was never saved.
  initBestDiffTracker({ state, savePersist });
  networkStatsController = startNetworkStats({ state, cfg, savePersist, getLive: getAllLive, week: myWeek, champions, strikes: strikeCheck });
  sentReports = createReports({ saved: persist.sentReports, save: (l) => savePersist({ sentReports: l }), app: { ...thisApp(), coin: isCash ? 'bch' : 'btc' },
    deliver: (r) => reportMail.post(reportMail.wrap(r), networkStatsController.relays(), { options: networkStatsController.route }) });

  // iter28-fix: persist Strike Velocity ring buffer + per-worker uptime
  // sparklines to disk every 60 seconds so they survive restarts.
  // 24h coverage means losing up to 60s of latest data on hard crash —
  // acceptable trade vs the alternative (full data loss).
  async function saveHistoryBuffers(extra) {
    try {
      const workersStatusHistory = Object.create(null), sv2StatusHistory = Object.create(null);
      for (const [name, w] of Object.entries(state.workers || {})) {
        if (Array.isArray(w.statusHistory) && w.statusHistory.length > 0) {
          // 3.9.19: LoneStrike Cash's SV2 workers on their own, for the engine
          // bridge to give back (a stub made for them here would read as an SV1
          // worker of the same name)
          (w.protocol === 'sv2' ? sv2StatusHistory : workersStatusHistory)[name] = w.statusHistory;
        }
      }
      await savePersist({
        spsHistory: Array.isArray(state.shares?.spsHistory) ? state.shares.spsHistory : [],
        workersStatusHistory,
        sv2StatusHistory,
        outages: outageLog.list,
        careLog: minerCare ? minerCare.history() : [],
        ...(trophies ? { trophies: trophies.save() } : {}),
        ...(myWeek ? { weekLuck: myWeek.save(), champions: champions.save() } : {}),
        ...(reports && reports.last ? { weekReport: reports.last } : {}),
        ...(huntShares ? { huntShares: huntShares.save() } : {}),
        soloSeen: Array.isArray(state.soloSeen) ? state.soloSeen : [],
        // 3.9.24: the Pulse Best Diff record (best-diff.js only ever called
        // savePersist() with nothing to save) and how far the block watcher
        // has read ckpool.log
        ...(state.bestDiffPulse && state.bestDiffPulse.d > 0 ? { bestDiffPulse: state.bestDiffPulse } : {}),
        ...(state.blockWatch ? { blockWatch: state.blockWatch } : {}),
        ...(extra || {}),
      });
    } catch (e) {
      console.error('[persist] saveHistoryBuffers failed:', e.message);
    }
  }
  setInterval(saveHistoryBuffers, 60 * 1000);
  setInterval(saveHashrateHistory, 10 * 60 * 1000);

  // Save once on graceful shutdown so the most recent samples don't get lost
  // on a clean container restart (Umbrel app updates, etc.). 3.9.24: with
  // everything else that is saved on a timer, as it is at this moment.
  const onShutdown = async (sig) => {
    console.log(`[shutdown] ${sig} received, saving…`);
    if (rentals) rentals.save(true);
    try {
      await Promise.all([
        ...(smartPlugs ? [smartPlugs.close()] : []),      // 3.9.64: no plug is left switched off
        saveHistoryBuffers({
          snapshots: state.snapshots, closestCalls: state.closestCalls,
          blocks: state.blocks, blockIssues: state.blockIssues,
          shareCounters: state.shareCounters, sharelogCursors: state.sharelogCursors,
          shareStatsStartedAt: state.shareStatsStartedAt,
        }),
        saveHashrateHistory(),
      ]);
    } catch {}
    process.exit(0);
  };
  process.once('SIGTERM', () => onShutdown('SIGTERM'));
  process.once('SIGINT',  () => onShutdown('SIGINT'));

  setTimeout(() => {
    if (state.status === 'starting' && cfg.payoutAddress) state.status = 'running';
  }, 5000);
  // UI expects uptime as a Unix millisecond timestamp of boot time.
  // It computes (Date.now() - state.uptime) to get elapsed time client-side.
  state.uptime = state.startedAt;

  // v1.8.4: error-tracking middleware for the System Health card.
  // Registered LAST so it sees errors from all earlier middleware/routes.
  // Increments state.errorCount.lastHour and pushes onto recent[].
  // Does not change response shape — still returns 500 with {error: msg}.
  app.use((err, req, res, next) => {
    // 3.9.52: a request that can't be read, or is too large, is the sender's mistake and no fault of the app's: it
    // gets its own answer (it was a 500), and System Health doesn't count it
    if (err && err.status >= 400 && err.status < 500 && !res.headersSent) return res.status(err.status).json({ error: err.type === 'entity.too.large' ? 'too-large' : 'bad-request' });
    try {
      state.errorCount.lastHour = (state.errorCount.lastHour || 0) + 1;
      state.errorCount.recent.unshift({
        ts: Date.now(),
        msg: err?.message || String(err),
        path: req?.path || '',
      });
      if (state.errorCount.recent.length > 10) state.errorCount.recent.length = 10;
    } catch {}
    console.error('[api error]', err);
    if (res.headersSent) return next(err);
    res.status(500).json({ error: err?.message || 'Internal error' });
  });

  // v1.8.4: reset rolling error counter every 60min. The recent[] log is
  // kept (last 10 errors regardless of age) for diagnostic context.
  setInterval(() => {
    state.errorCount.lastHour = 0;
  }, 3600000);

  // v3.9.4: LISTEN_HOST keeps the API on one address. StartOS sets 127.0.0.1,
  // where only the dashboard (same package) reaches it; Umbrel sets nothing.
  const LISTEN_HOST = String(process.env.LISTEN_HOST || '').trim();
  const onListen = () => {
    console.log(`[SoloStrike API v${state.version}] Listening on ${LISTEN_HOST || ''}:${PORT} (privateMode=${state.privateMode})`);
  };
  if (LISTEN_HOST) server.listen(PORT, LISTEN_HOST, onListen);
  else server.listen(PORT, onListen);
}

main().catch(e => {
  console.error('Boot failed:', e);
  process.exit(1);
});
