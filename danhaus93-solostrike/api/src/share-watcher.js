// ── Share watcher (v1.5.13) ─────────────────────────────────────────────────
// Tails ckpool sharelog files (requires --log-shares flag in ckpool command).
// For every share submission, ckpool writes a JSON line with workername,
// result (accepted/rejected), reject-reason, sdiff, and more.
//
// ckpool's log directory layout is:
//   <logDir>/<block-height-hex>/<jobid-hex>.sharelog
// A NEW subdirectory is created for every block height, so the watcher must
// recursively scan and re-discover new directories continuously — not cache a
// single poolDir from first boot (v1.5.12 bug that missed 97% of shares).
//
// Classification:
//   result:true                                       → accepted
//   result:false + reason matches STALE_RE           → stale (latency-adjacent,
//                                                        includes "Invalid JobID")
//   result:false + any other reason                  → rejected (hardware/config)
//
// Persistence (v1.5.11+):
//   Counters persist to persist.json as shareCounters so restarts don't zero.
//   Sharelog file read-offsets persist as sharelogCursors so we resume reading
//   from where we left off instead of skipping ahead to end-of-file on every
//   restart (which previously caused us to miss historical shares entirely).
//   Pool-level acceptedCount/rejectedCount/stale populated in real time.
//
//   Shape:
//     shareCounters: { [workerName]: { accepted, rejected, stale, bestSdiff,
//                                       rejectReasons: { reason: count },
//                                       lastRejectReason, lastRejectAt, port,
//                                       firstSeen } }
//     sharelogCursors: { [absoluteFilePath]: bytesRead }
//     state.shares.acceptedCount / rejectedCount / stale   (pool-level rollup)

const fs = require('fs');
const path = require('path');
const { getMetaForWorker, upsertMetaForWorker } = require('./ua-tailer');
const { isCash } = require('./coin');

const STALE_RE = /stale|invalid.?jobid|old.?job|expired/i;
const POLL_MS = 2000;
const PERSIST_MS = 60000;
const QUICK_MS = 500;                 // 3.9.54: the files that are being written to now: a share's beat waits for it (share-beat.js)
const RESCAN_DIRS_EVERY_MS = 15000;   // re-walk tree every 15s for new block-height dirs

// v1.11.x MEMORY LEAK FIX:
// ckpool creates a new directory for each block height under /var/log/ckpool
// (e.g. 000e708f/, 000e7090/, ...). Once the chain moves on, ckpool stops
// appending to old block-height dirs — they become frozen historical record.
// Previously we tracked ALL .sharelog files forever, which accumulated to
// 75,000+ files after a few weeks of mining. Each one held an entry in the
// `tracked` Map AND `state.sharelogCursors` AND ran fs.stat() every poll
// tick. Result: Node heap exhausted after ~34 hours of uptime, container
// OOM-crash + restart.
//
// Fix: only track sharelog files modified within MAX_FILE_AGE_MS. Files
// older than that are stale block-height dirs ckpool doesn't write to.
// We skip them in walkSharelogFiles() and purge their cursors on startup
// in restorePersistedState().
const MAX_FILE_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours

// v1.11.x MEMORY LEAK FIX (companion to the file-age fix above):
// state.shareCounters is keyed by workerName and was never pruned. With a
// stable fleet (current state: 14 workers) this is fine. But every unique
// workerName ever seen accumulated forever, persisting to persist.json across
// restarts. For long-running pools or pools open to testers, this grows.
// Fix: prune counters for workers without a share submission in 30 days.
const MAX_COUNTER_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const COUNTER_PRUNE_INTERVAL_MS = 60 * 60 * 1000;    // hourly

// Find the .sharelog files ckpool may still be writing. ckpool makes one
// folder per block, named by height in 8 hex digits (000e708f, 000e7090,
// ...), so sorting the names sorts the blocks. We re-list every
// RESCAN_DIRS_EVERY_MS to catch new folders. 'pool' and 'users' are
// ckpool's own bookkeeping and never hold share logs.
//
// v3.8.0: only open the newest block folders. This used to walk every
// folder and stat every .sharelog in the log directory every 15 seconds.
// After months of mining that's hundreds of thousands of files: the walk
// stalled the API for about a second each time, and the kernel kept every
// file's metadata cached in memory that umbrelOS counts against the app
// (607 MB on one box with 518,839 files). Now we read the top-level names,
// newest first, and stop once MAX_OLD_DIRS folders in a row are older than
// MAX_FILE_AGE_MS. A folder only changes while its block is current (new
// files) or just after (late shares), so a folder older than that holds no
// file newer than that; the MAX_OLD_DIRS margin covers reorgs and clock
// steps. Inside the folders we keep, files are filtered by age as before.
const BLOCK_DIR_RE = /^[0-9a-f]{8}$/i;
const MAX_OLD_DIRS = 3;
// when a share landed, as the pool wrote it down; never after now
function landedAt(obj) {
  const [sec, nsec] = String((obj && obj.createdate) || '').split(',').map(Number), now = Date.now();
  return sec > 1e9 ? Math.min(now, Math.round(sec * 1000 + (nsec > 0 ? nsec / 1e6 : 0))) : now;
}

function findRecentSharelogs(root, now = Date.now()) {
  const out = [];
  const ageCutoff = now - MAX_FILE_AGE_MS;
  let names;
  try { names = fs.readdirSync(root); }
  catch { return out; }
  const blockDirs = names.filter(n => BLOCK_DIR_RE.test(n)).sort().reverse();
  let oldInARow = 0;
  for (const name of blockDirs) {
    const dir = path.join(root, name);
    let st;
    try { st = fs.statSync(dir); } catch { continue; }
    if (!st.isDirectory()) continue;
    if (st.mtimeMs < ageCutoff) {
      if (++oldInARow >= MAX_OLD_DIRS) break;
      continue;
    }
    oldInARow = 0;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch { continue; }
    for (const e of entries) {
      if (!e.isFile() || !e.name.endsWith('.sharelog')) continue;
      const filepath = path.join(dir, e.name);
      try {
        if (fs.statSync(filepath).mtimeMs >= ageCutoff) out.push(filepath);
      } catch { /* file vanished mid-scan; ignore */ }
    }
  }
  return out;
}

// onShare(workername, line): called with every share, for the rentals
// (rentals.js)
function startShareWatcher({ state, logDir, savePersist, broadcast, onShare = null }) {
  if (!fs.existsSync(logDir)) {
    console.warn('[share-watcher] logDir not found:', logDir);
    return;
  }

  const tracked = new Map(); // filepath -> lastSize (mirrors state.sharelogCursors)
  let lastPersistAt = Date.now();
  let lastDirScanAt = 0;
  let cachedFileList = [];

  if (!state.shareCounters) state.shareCounters = Object.create(null);
  if (!state.sharelogCursors) state.sharelogCursors = {};
  if (!state.shares) state.shares = {};
  if (typeof state.shares.acceptedCount !== 'number') state.shares.acceptedCount = 0;
  if (typeof state.shares.rejectedCount !== 'number') state.shares.rejectedCount = 0;
  if (typeof state.shares.stale !== 'number') state.shares.stale = 0;
  if (!state.shares.rejectReasons) state.shares.rejectReasons = {};
  // v1.8.3-rev22: session-scoped sum of accepted share difficulties.
  // Used by UI for implied-hashrate calculation. Resets with session.
  // (state.shares.accepted is the LIFETIME work-weighted sum from ckpool's
  // pool.status — that one never resets and would inflate session math.)
  if (typeof state.shares.acceptedSdiffSum !== 'number') state.shares.acceptedSdiffSum = 0;
  if (typeof state.shareStatsStartedAt !== 'number' || !state.shareStatsStartedAt) state.shareStatsStartedAt = Date.now();

  // Restore counters + cursors from persist.json if present.
  // v1.8.3-rev21: Track whether the persisted shareStatsStartedAt was
  // valid. If we restore non-zero shareCounters but the timestamp was
  // missing/zero (forcing line 60 default to Date.now()), we have a
  // sync drift — implied-hashrate math would be wildly wrong because
  // it'd divide lifetime shares by a fresh session window. The guard
  // below detects this and resets counters to bring back into sync.
  let persistedTimestampValid = false, startOver = false;
  try {
    const persistPath = path.join(process.env.CONFIG_DIR || '/app/config', 'persist.json');
    if (fs.existsSync(persistPath)) {
      const p = JSON.parse(fs.readFileSync(persistPath, 'utf8'));
      if (p.shareCounters && typeof p.shareCounters === 'object') {
        state.shareCounters = Object.assign(Object.create(null), p.shareCounters);      // (3.9.66: a miner can be called "constructor")
        // v1.11.x MEMORY LEAK FIX: prune counters for workers not seen in
        // MAX_COUNTER_AGE_MS. Previously this Object grew unboundedly across
        // restarts as every unique workerName ever observed accumulated.
        //
        // UPGRADE-SAFE BACKFILL: counters created before this fix lack
        // lastShareAt. We backfill them with Date.now() (NOT firstSeen) on
        // first load, which gives every existing worker a 30-day grace
        // period from this deploy. This prevents accidentally wiping the
        // user's entire lifetime stat history on upgrade. From this deploy
        // forward, every share submission updates lastShareAt, so genuinely
        // inactive workers will be pruned ~30 days later.
        const ageCutoff = Date.now() - MAX_COUNTER_AGE_MS;
        let pruned = 0;
        for (const name of Object.keys(state.shareCounters)) {
          const c = state.shareCounters[name];
          delete c.recentSdiffs;   // Strike Force's, until 3.9.31: rentals.js keeps a rental's shares now
          if (typeof c.lastShareAt !== 'number') {
            // Upgrade backfill: give grace period from now, not from firstSeen
            c.lastShareAt = Date.now();
          }
          if (c.lastShareAt < ageCutoff) {
            delete state.shareCounters[name];
            pruned++;
          }
        }
        // 3.9.54, LoneStrike Cash: an SV2 miner's counts were the engine's own
        // until then, without the work they stand for. They count from here on
        // (cash/engine-bridge.js), and the pool's with them if it has no others.
        if (isCash) {
          const all = Object.values(state.shareCounters), old = all.filter((c) => c && c.protocol === 'sv2' && !c.eng);
          for (const c of old) {
            c.eng = { a: c.accepted || 0, r: c.rejected || 0, why: c.rejectReasons || {} };
            c.accepted = 0; c.rejected = 0; c.sdiffSum = 0; c.rejectReasons = {};
          }
          startOver = old.length > 0 && !all.some((c) => c && (c.accepted || c.rejected || c.stale));
        }
        let poolAccepted = 0;
        let poolRejected = 0;
        let poolStale = 0;
        let poolSdiffSum = 0;
        const poolReasons = {};
        for (const name of Object.keys(state.shareCounters)) {
          const c = state.shareCounters[name];
          poolAccepted += (c.accepted || 0);
          poolRejected += (c.rejected || 0);
          poolStale += (c.stale || 0);
          poolSdiffSum += (c.sdiffSum || 0);
          for (const [r, n] of Object.entries(c.rejectReasons || {})) {
            poolReasons[r] = (poolReasons[r] || 0) + n;
          }
        }
        state.shares.acceptedCount = poolAccepted;
        state.shares.rejectedCount = poolRejected;
        state.shares.stale = poolStale;
        state.shares.rejectReasons = poolReasons;
        state.shares.acceptedSdiffSum = poolSdiffSum;
        const remaining = Object.keys(state.shareCounters).length;
        console.log(`[share-watcher] Restored counters for ${remaining} workers (pruned ${pruned} stale) (accepted=${poolAccepted} rejected=${poolRejected} stale=${poolStale} sdiffSum=${poolSdiffSum})`);
      }
      if (p.sharelogCursors && typeof p.sharelogCursors === 'object') {
        state.sharelogCursors = p.sharelogCursors;
        // v1.11.x MEMORY LEAK FIX: purge cursors for files that no longer
        // exist or are older than MAX_FILE_AGE_MS. Previously this Object
        // grew unboundedly (75,000+ entries observed in production after a
        // few weeks of mining), causing eventual heap exhaustion. Pruning
        // on startup ensures we don't drag old cursors forward.
        const before = Object.keys(state.sharelogCursors).length;
        const ageCutoff = Date.now() - MAX_FILE_AGE_MS;
        let purged = 0;
        for (const fp of Object.keys(state.sharelogCursors)) {
          try {
            const st = fs.statSync(fp);
            if (st.mtimeMs < ageCutoff) {
              delete state.sharelogCursors[fp];
              purged++;
            }
          } catch {
            // File no longer exists
            delete state.sharelogCursors[fp];
            purged++;
          }
        }
        const after = Object.keys(state.sharelogCursors).length;
        console.log(`[share-watcher] Restored sharelog cursors for ${after} files (purged ${purged} stale of ${before} total)`);
      }
      if (typeof p.shareStatsStartedAt === 'number' && p.shareStatsStartedAt > 0) {
        state.shareStatsStartedAt = startOver ? Date.now() : p.shareStatsStartedAt;
        persistedTimestampValid = true;
      }
    }
  } catch (e) { console.log('[share-watcher] persist restore failed:', e.message); }

  // v1.8.3-rev21: Sync drift guard. If shareCounters were restored with
  // non-zero data but shareStatsStartedAt was NOT a valid persisted
  // value (so line 60 had to default it to Date.now()), the two are
  // out of sync — implied hashrate would compute lifetime-shares /
  // recent-session-window and produce a value that is orders of
  // magnitude too high. Reset counters to bring back into sync. The
  // freshly-defaulted shareStatsStartedAt at line 60 stays as-is so
  // tracking begins now. Lifetime data is intentionally sacrificed to
  // keep the implied hashrate display honest.
  // v1.8.3-rev22: Sync drift guard, expanded. Triggers if EITHER:
  //   (a) shareStatsStartedAt was missing/invalid (rev21 case — counts
  //       restored but session timestamp defaulted to now), OR
  //   (b) acceptedCount > 0 but acceptedSdiffSum is 0 (rev22 upgrade
  //       case — old persist file lacks per-worker sdiffSum field, so
  //       new sum starts at 0 while count is restored from history).
  // In either case the implied-hashrate math would be off. Reset
  // session counters to bring everything back into sync. The
  // freshly-defaulted shareStatsStartedAt at line 60 stays as-is so
  // tracking begins now. Lifetime data is intentionally sacrificed.
  const driftA = !persistedTimestampValid && state.shares.acceptedCount > 0;
  const driftB = state.shares.acceptedCount > 0 && state.shares.acceptedSdiffSum === 0;
  if (driftA || driftB) {
    const reason = driftA ? 'shareStatsStartedAt missing/invalid'
                          : 'acceptedSdiffSum is 0 but acceptedCount > 0 (likely rev22 upgrade)';
    console.log('[share-watcher] DRIFT GUARD: ' + reason + '. Resetting counters (' + state.shares.acceptedCount + ' accepted) to sync with fresh session.');
    if (state.shareCounters) {
      for (const name of Object.keys(state.shareCounters)) {
        const c = state.shareCounters[name];
        c.accepted = 0; c.rejected = 0; c.stale = 0; c.bestSdiff = 0; c.sdiffSum = 0;
        c.rejectReasons = {}; c.lastRejectReason = null; c.lastRejectAt = null;
      }
    }
    state.shares.acceptedCount = 0;
    state.shares.rejectedCount = 0;
    state.shares.stale = 0;
    state.shares.rejectReasons = {};
    state.shares.acceptedSdiffSum = 0;
    state.shareStatsStartedAt = Date.now();
  }

  function walkSharelogFiles(root) {
    return findRecentSharelogs(root);
  }

  function ensureCounter(name) {
    if (!state.shareCounters[name]) {
      state.shareCounters[name] = {
        accepted: 0, rejected: 0, stale: 0, bestSdiff: 0,
        // best share diff since the last *best-diff* reset (independent of the
        // session-stats reset that zeros bestSdiff). Drives all best-diff
        // displays so a reset clears them consistently. ckpool's cumulative
        // best stays available separately as the worker's lifetime value.
        bestSinceReset: 0,
        rejectReasons: {}, lastRejectReason: null, lastRejectAt: null,
        // v3.8.3: the difficulty of the latest accepted share, so the miner
        // panel can work out how many shares a minute the miner really sends.
        lastDiff: 0,
        port: null, firstSeen: Date.now(),
        // v1.11.x MEMORY LEAK FIX: track lastShareAt so we can prune counters
        // for workers that haven't submitted shares in a long time. Without
        // this, every unique workerName ever seen accumulates forever.
        lastShareAt: Date.now(),
      };
    } else {
      // Touch lastShareAt so existing counters get bumped on activity
      state.shareCounters[name].lastShareAt = Date.now();
    }
    return state.shareCounters[name];
  }

  // LoneStrike Cash's engine (asicseer-pool) never logs a miner's IP or
  // software when it connects; it writes both into every share ("address",
  // "agent"). Fill them in from here when nothing else has: ckpool's connect
  // line and the SV2 bridge's device IP are left as they are.
  function fillMeta(name, obj) {
    const ip = typeof obj.address === 'string' ? obj.address.trim().replace(/^::ffff:/, '') : '';
    const agent = typeof obj.agent === 'string' ? obj.agent.trim() : '';
    if (!ip && !agent) return;
    const prev = getMetaForWorker(name) || {};
    const fields = {};
    if (ip && !prev.ip && /^[0-9a-fA-F.:]{3,45}$/.test(ip)) fields.ip = ip;
    if (agent && !prev.userAgent) fields.userAgent = agent.slice(0, 200);
    if (Object.keys(fields).length) upsertMetaForWorker(name, fields);
  }

  function processShare(obj) {
    if (!obj || !obj.workername) return;
    const name = obj.workername;
    const c = ensureCounter(name);
    try { fillMeta(name, obj); } catch (_) {}
    if (onShare) { try { onShare(name, obj); } catch (_) {} }
    // v3.7.7: engines from ckpool's yyjson rewrite (the v1.2.0-216 engine
    // 3.7.7 ships) no longer write "reject-reason" into the share log; the same
    // text ("Stale", "Above target", ...) is in "error". Read either, so stale
    // shares still count as stale and reject reasons still show.
    const reason = obj['reject-reason']
      || (obj.result !== true && typeof obj.error === 'string' && obj.error !== 'Valid' ? obj.error : null);
    const port = (obj.createinet || '').match(/:(\d+)$/);
    if (port) c.port = parseInt(port[1], 10);
    // v3.8.1: which protocol the worker's latest share came over, for the SV2
    // badge on its crew card. The LoneStrike engine logs SV2 shares from
    // stratifier_sv2_submit_share; V1 shares name their own parser. Engines
    // without a createcode leave the field unset.
    if (obj.createcode) c.protocol = obj.createcode === 'stratifier_sv2_submit_share' ? 'sv2' : 'sv1';
    // v3.9.0: shares near the network difficulty, accepted or not (a stale
    // block's share is rejected), so a lost block can be put to its miner.
    noteBlockShare(name, obj.sdiff, state.network && state.network.difficulty);

    if (obj.result === true) {
      c.accepted++;
      state.shares.acceptedCount = (state.shares.acceptedCount || 0) + 1;
      // v1.8.4: timestamp the most recent accepted share so the System Health
      // card can answer "when did ckpool last process a share?". This is the
      // single most useful liveness signal — if it's been more than ~2min
      // since the last share, something is wrong (every miner offline,
      // ckpool stuck, sharelog rotation broken, etc.).
      state.shares.lastShareAt = Date.now();
      const sd = typeof obj.sdiff === 'number' ? obj.sdiff : 0;
      const td = typeof obj.diff  === 'number' ? obj.diff  : 0;
      if (sd > c.bestSdiff) c.bestSdiff = sd;
      if (sd > (c.bestSinceReset || 0)) { c.bestSinceReset = sd; c.bestAt = landedAt(obj); }      // (its time: Near Strikes, 3.9.60)
      // v3.7.0 Best Diff leaderboard: feed the pool-wide tracker (keeps the
      // all-time best WITH a timestamp; counters have only the value).
      try { const t = require('./best-diff').getBestDiffTracker({ state }); if (t) t.record(sd, 0, name); } catch (_) {}
      // v1.8.3-rev24: sum TARGET difficulties (obj.diff), not achieved sdiff.
      // sdiff includes a luck factor (sdiff >= diff for accepted shares;
      // lucky shares can have sdiff orders of magnitude higher than diff).
      // For implied-hashrate calc we want the unbiased estimator, which is
      // sum(target_diff) × 2^32 / time. Using sdiff lets a single lucky
      // share inflate the implied HR by entire PH/s (rev22 bug). The field
      // names retain "Sdiff" for backwards compat with persist files but
      // now sum target diffs. bestSdiff (the display metric) still uses
      // sdiff — that one really is "best lucky share".
      c.lastOkAt = Math.max(c.lastOkAt || 0, landedAt(obj));      // 3.9.54: "Last share" (status-poller.js)
      c.sdiffSum = (c.sdiffSum || 0) + td;
      if (td > 0) c.lastDiff = td;
      state.shares.acceptedSdiffSum = (state.shares.acceptedSdiffSum || 0) + td;
    } else if (/^0+$/.test(obj.ntime || '')) {
      // 3.9.74: an Antminer with TNA-OS sends about seven shares with no time in them each time it connects, before it has its first
      // job. They were never work, so they are no refused shares either. Gavin: "Having too many rejects on the app!"
      c.empty = (c.empty || 0) + 1;
    } else {
      const isStale = reason && STALE_RE.test(reason);
      if (isStale) {
        c.stale++;
        state.shares.stale = (state.shares.stale || 0) + 1;
      } else {
        c.rejected++;
        state.shares.rejectedCount = (state.shares.rejectedCount || 0) + 1;
      }
      if (reason) {
        c.rejectReasons[reason] = (c.rejectReasons[reason] || 0) + 1;
        state.shares.rejectReasons[reason] = (state.shares.rejectReasons[reason] || 0) + 1;
        c.lastRejectReason = reason;
        c.lastRejectAt = Date.now();
      }
    }
  }

  function processChunk(chunk) {
    const lines = chunk.split(/\r?\n/);
    for (const raw of lines) {
      if (!raw) continue;
      const trimmed = raw.trim();
      if (!trimmed.startsWith('{')) continue;
      try {
        const obj = JSON.parse(trimmed);
        processShare(obj);
      } catch {}
    }
  }

  function scanFiles() {
    const now = Date.now();

    // Re-walk the directory tree periodically (every 15s) to pick up new
    // block-height subdirectories created by ckpool. Between walks we reuse
    // the cached list — cheap, avoids thrashing the filesystem.
    if (now - lastDirScanAt >= RESCAN_DIRS_EVERY_MS || cachedFileList.length === 0) {
      cachedFileList = walkSharelogFiles(logDir);
      lastDirScanAt = now;
    }
    // 3.9.54: the folder of the block that is being worked on, at every look. The pool begins a new file about every
    // half a minute and a new folder with every block: up to fifteen seconds passed before a share in one was seen,
    // and "Last share", the counts and the sound of a share waited for it
    const tip = Number(state.network && state.network.height) || 0;
    if (tip > 0 && cachedFileList.length) for (const h of [tip, tip + 1]) {
      const dir = path.join(logDir, h.toString(16).padStart(8, '0'));
      try { for (const n of fs.readdirSync(dir)) { const f = path.join(dir, n); if (n.endsWith('.sharelog') && !tracked.has(f) && !cachedFileList.includes(f)) cachedFileList.push(f); } } catch { /* none yet */ }
    }
    const files = cachedFileList;
    if (!files.length) return;

    const fileSet = new Set(files);

    // Purge tracked files that no longer exist on disk (deleted/rotated away).
    // Keep cursors for files that still exist — we want to resume them.
    for (const p of Array.from(tracked.keys())) {
      if (!fileSet.has(p)) {
        tracked.delete(p);
        delete state.sharelogCursors[p];
      }
    }

    // Track and tick every sharelog file — no cap. At ~300 files across 60
    // block-height dirs this is fine; fs.stat is cheap and streams only read
    // new bytes beyond the cursor.
    for (const filepath of files) {
      if (!tracked.has(filepath)) {
        const savedCursor = state.sharelogCursors[filepath];
        tracked.set(filepath, typeof savedCursor === 'number' ? savedCursor : 0);
      }
      tickFile(filepath);
    }
  }

  // 3.9.54: the three newest files of the block that is being worked on, twice a second
  function quickLook() {
    const tip = Number(state.network && state.network.height) || 0;
    if (!(tip > 0) || !cachedFileList.length) return;
    for (const h of [tip, tip + 1]) {
      const dir = path.join(logDir, h.toString(16).padStart(8, '0'));
      let names; try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.sharelog')).sort().slice(-3); } catch { continue; }      // no such folder yet
      for (const n of names) {
        const f = path.join(dir, n);
        if (!tracked.has(f)) { const at = state.sharelogCursors[f]; tracked.set(f, typeof at === 'number' ? at : 0); if (!cachedFileList.includes(f)) cachedFileList.push(f); }
        tickFile(f);
      }
    }
  }

  const reading = new Set();      // a file that is still being read isn't read again: its shares would count twice
  function tickFile(filepath) {
    if (reading.has(filepath)) return;
    reading.add(filepath);
    const done = () => reading.delete(filepath);
    fs.stat(filepath, (err, stats) => {
      if (err) { tracked.delete(filepath); delete state.sharelogCursors[filepath]; return done(); }
      const lastSize = tracked.get(filepath) || 0;
      if (stats.size < lastSize) {
        // File was truncated/rotated in place — reset cursor
        tracked.set(filepath, 0);
        state.sharelogCursors[filepath] = 0;
        return done();
      }
      if (stats.size <= lastSize) return done();
      const stream = fs.createReadStream(filepath, {
        start: lastSize, end: stats.size, encoding: 'utf8',
      });
      let buf = '';
      stream.on('data', (d) => { buf += d; });
      stream.on('end', () => {
        processChunk(buf);
        tracked.set(filepath, stats.size);
        state.sharelogCursors[filepath] = stats.size;
        done();
      });
      stream.on('error', done);
    });
  }

  function maybePersist() {
    const now = Date.now();
    if (now - lastPersistAt < PERSIST_MS) return;
    lastPersistAt = now;
    try {
      savePersist({
        closestCalls: state.closestCalls,
        blocks: state.blocks,
        snapshots: state.snapshots,
        webhooks: state.webhooks,
        shareCounters: state.shareCounters,
        sharelogCursors: state.sharelogCursors,
        shareStatsStartedAt: state.shareStatsStartedAt,
      });
    } catch (e) { console.log('[share-watcher] persist failed:', e.message); }
  }

  function tick() {
    scanFiles();
    maybePersist();
  }

  setInterval(tick, POLL_MS);
  setInterval(quickLook, QUICK_MS);

  // v1.11.x MEMORY LEAK FIX: hourly prune of stale shareCounters.
  // Companion to the on-load prune in restorePersistedState — handles long-
  // running containers where workers eventually go silent for >30d.
  setInterval(() => {
    const ageCutoff = Date.now() - MAX_COUNTER_AGE_MS;
    let pruned = 0;
    for (const name of Object.keys(state.shareCounters)) {
      const c = state.shareCounters[name];
      const lastShareAt = (typeof c.lastShareAt === 'number') ? c.lastShareAt : 0;
      if (lastShareAt < ageCutoff) {
        delete state.shareCounters[name];
        pruned++;
      }
    }
    if (pruned > 0) {
      const remaining = Object.keys(state.shareCounters).length;
      console.log(`[share-watcher] Pruned ${pruned} stale share counters (now tracking ${remaining} workers)`);
    }
  }, COUNTER_PRUNE_INTERVAL_MS).unref();

  console.log('[share-watcher] Watching', logDir, 'recursively for .sharelog files (v1.5.13)');
}

// ── v3.9.0: who found a lost block ──────────────────────────────────────────
// ckpool names the miner of a block it got accepted, but not of one it lost
// ("Submitted, but had block N rejected"). It does log the winning share's
// difficulty ("Possible block solve diff %lf"), and that share reaches the
// share log with its worker and the same difficulty, a poll or two later.
const BLOCK_SHARES_MAX = 32;
const blockShares = [];   // { name, sdiff, at }, oldest first

function noteBlockShare(name, sdiff, networkDiff, at = Date.now()) {
  if (!(typeof sdiff === 'number' && sdiff > 0 && networkDiff > 0 && sdiff >= networkDiff * 0.5)) return;
  blockShares.push({ name, sdiff, at });
  if (blockShares.length > BLOCK_SHARES_MAX) blockShares.shift();
}

// The worker whose share had this difficulty (to the 6 decimals ckpool logs).
function findShareByDiff(diff, { maxAgeMs = 15 * 60 * 1000, now = Date.now() } = {}) {
  if (!(diff > 0)) return null;
  for (let i = blockShares.length - 1; i >= 0; i--) {
    const s = blockShares[i];
    if (now - s.at > maxAgeMs) break;
    if (Math.abs(s.sdiff - diff) <= Math.max(1e-6, diff * 1e-9)) return s.name;
  }
  return null;
}

module.exports = { startShareWatcher, findRecentSharelogs, noteBlockShare, findShareByDiff, landedAt };
