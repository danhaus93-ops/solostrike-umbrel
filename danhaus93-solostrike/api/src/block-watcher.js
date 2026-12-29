// ── Block watcher (v3.9.0) ──────────────────────────────────────────────────
//
// Tails ckpool.log for what happens to a block-winning share. A block the node
// accepts goes into state.blocks, with a BLOCK_FOUND websocket event and the
// block_found webhook, as before. Since 3.9.0 a block that is lost goes into
// state.blockIssues, with a red alert on the dashboard and the block_rejected
// webhook: one the node rejected, one no node answered for, or a winning share
// ckpool would not submit. Before 3.9.0 a lost block left no trace in
// LoneStrike at all. While ckpool retries a block its node isn't answering,
// state.blockSubmit says so (it keeps trying for 5 minutes).
//
// The messages, verbatim from the LoneStrike engine's source (ckpool c6650dd
// with the LoneStrike patches):
//
//   stratifier.c  "Possible %sblock solve diff %lf !"          a share met the network target
//                 "Not submitting block solve with out of range ntime %u vs workbase %u !"
//                 "Solved and confirmed block %d by %s%s"     accepted (" on SV1" / " on SV2")
//                 "Solved and confirmed block!"                accepted, no worker known
//                 "Block solved after %.0lf shares at %.1f%% diff"   ckpool's own effort
//                 "Submitted, but had block %d rejected"       lost
//                 "Hash for forced possibly stale block, height %d confirms block was %s"
//                 "Saved unsubmitted block %d %s to %s"        no node answered; ckpool kept the hex
//                 "Mining IPC rejected block %d: %s %s"        "Failed to submit block %d on the mining IPC"
//                 "Block %d solved by %s accepted on SV2/JD"   "Block %d solved (SV2/JD) accepted"
//                 "SV2/JD block hash %s network_diff %.1f"
//                 "SV2/JD block submit rejected/error height %d hash %s by %s"
//   bitcoin.c     "SUBMIT BLOCK RETURNED: %s"                  the node's reason ("duplicate" = accepted)
//                 "BLOCK ACCEPTED!"
//   generator.c   "No bitcoind answered block submission, retrying in %d seconds"
//                 "FAILED TO SUBMIT BLOCK: no bitcoind answered for %d seconds"
//
// Before 3.9.0 this watched for "BLOCK ACCEPTED!" and took the hash from a
// "Block hash:" line ckpool never writes, so a found block was saved with no
// hash, the height of the last node poll and no finder. ckpool still logs no
// hash for a V1 or SV2 block, so it comes from the node: the hash at the
// logged height, checked against the coinbase, which also gives the reward.
//
// 3.9.24: what ckpool logged while the API was stopped is read when it starts.
// Before, it started reading at the end of the log, so a block found while
// the API restarted (an update, a crash) never showed: no celebration, no
// webhook, not in the list. state.blockWatch says how far it has read: the
// time of the last line ("2026-12-13 17:05:12.345", as ckpool writes it) and
// how many lines at that time it has read. It is saved with the found blocks
// and every minute.

'use strict';

const fs = require('fs');
const path = require('path');
const { fill, inARow, numIn } = require('./say');

const HEX64 = '([0-9a-fA-F]{64})';
const PATTERNS = [
  ['possible', /Possible (stale share )?block solve diff ([0-9.]+) !/,
    m => ({ stale: !!m[1], diff: Number(m[2]) })],
  ['ntime', /Not submitting block solve with out of range ntime (\d+) vs workbase (\d+) !/,
    m => ({ ntime: Number(m[1]), workbaseNtime: Number(m[2]) })],
  ['returned', /SUBMIT BLOCK RETURNED: (.*)$/, m => ({ reason: m[1].trim() })],
  ['noAnswer', /No bitcoind answered block submission, retrying in (\d+) seconds/,
    m => ({ retryIn: Number(m[1]) })],
  ['failed', /FAILED TO SUBMIT BLOCK: no bitcoind answered for (\d+) seconds/, m => ({ secs: Number(m[1]) })],
  ['saved', new RegExp(`Saved unsubmitted block (\\d+) ${HEX64} to (\\S+)`),
    m => ({ height: Number(m[1]), hash: m[2].toLowerCase(), file: m[3] })],
  ['ipcRejected', /Mining IPC rejected block (\d+): (\S*) ?(.*)$/,
    m => ({ height: Number(m[1]), reason: m[2], debug: m[3].trim() })],
  ['ipcFailed', /Failed to submit block (\d+) on the mining IPC/, m => ({ height: Number(m[1]) })],
  ['forced', /Hash for forced possibly stale block, height (\d+) confirms block was (ACCEPTED|REJECTED)/,
    m => ({ height: Number(m[1]), accepted: m[2] === 'ACCEPTED' })],
  ['accepted', /BLOCK ACCEPTED!/, () => ({})],
  ['solved', /Solved and confirmed block (\d+) by (.+?)(?: on (SV1|SV2))?$/,
    m => ({ height: Number(m[1]), worker: m[2], protocol: m[3] || null })],
  ['solved', /Solved and confirmed block!$/, () => ({ height: null, worker: null, protocol: null })],
  ['effort', /Block solved after ([0-9.]+) shares at ([0-9.]+)% diff/,
    m => ({ shares: Number(m[1]), pct: Number(m[2]) })],
  ['rejected', /Submitted, but had block (\d+) rejected/, m => ({ height: Number(m[1]) })],
  ['jdSolved', /Block (\d+) solved by (.+) accepted on SV2\/JD$/, m => ({ height: Number(m[1]), worker: m[2] })],
  ['jdSolved', /Block (\d+) solved \(SV2\/JD\) accepted$/, m => ({ height: Number(m[1]), worker: null })],
  ['jdHash', new RegExp(`SV2/JD block hash ${HEX64} network_diff`), m => ({ hash: m[1].toLowerCase() })],
  ['jdRejected', new RegExp(`SV2/JD block submit rejected/error height (\\d+) hash ${HEX64} by (.+)$`),
    m => ({ height: Number(m[1]), hash: m[2].toLowerCase(), worker: m[3] === '(unknown)' ? null : m[3] })],
];

// One ckpool.log line ("[2026-12-13 17:05:12.345] <message>") → an event, or null.
function parseLine(raw) {
  const line = String(raw == null ? '' : raw).trim();
  if (!line) return null;
  for (const [type, re, fields] of PATTERNS) {
    const m = line.match(re);
    if (m) return { type, ...fields(m) };
  }
  return null;
}

const SUB_MAX_AGE_MS = 10 * 60 * 1000;  // ckpool retries one submission for 5 minutes
const DEDUP_MS = 10 * 60 * 1000;        // the same block logged twice within this is one block
const EFFORT_MATCH_MS = 30 * 1000;      // ckpool's effort line belongs to a solve this close
const JD_HASH_WAIT_MS = 5000;           // its hash line follows an SV2/JD solve at once
const FINDER_WAITS_MS = [0, 3000, 6000]; // the share log trails ckpool.log by a poll or two
const MAX_ISSUES = 50;

// What the dashboard and webhooks say about a lost block. The dashboard gets the English and says it
// in its reader's language (ui/src/words.js); a message to Discord is written in the pool's
// (webhooks.js hands in its translator `t` and its way to write a number).
function issueText(i, t = fill, num = numIn('en')) {
  const n = Number.isFinite(i.height) ? num(Number(i.height)) : null;
  const at = n ? t('block {n}', { n }) : t('a block');
  // the reason is the node's own code
  const why = (s) => (!i.reason ? s : /rejected it\.$/.test(s) ? s.replace(/\.$/, `: ${i.reason}.`) : s.replace(/([.。।]?)$/, ` (${i.reason})$1`));
  if (i.kind === 'not-submitted') {
    return { title: t('Block-winning share not submitted'),
      message: t("A miner found a block-winning share, but its time (ntime) was out of range, so ckpool did not submit it. Check that miner's clock and firmware.") };
  }
  if (i.kind === 'unsubmitted') {
    return { title: n ? t('Block {n} was not submitted', { n }) : t('A block was not submitted'),
      message: inARow(t('LoneStrike found {at}, but your Bitcoin node did not answer for {s} seconds, so it never reached the network.', { at, s: i.noAnswerSecs || 300 }),
        i.savedFile && t('ckpool saved it as {file} in its log folder.', { file: i.savedFile })) };
  }
  if (i.kind === 'orphaned') {      // LoneStrike Cash: taken into the chain at first, and then another one was (cash/blocks.js)
    return { title: n ? t('Block {n} lost the race', { n }) : t('A block lost the race'),
      message: t('LoneStrike found {at}, but the network kept another block at that height, so yours pays nothing.', { at }) };
  }
  if (i.stale) {
    return { title: n ? t('Block {n} lost the race', { n }) : t('A block lost the race'),
      message: why(t('LoneStrike found {at}, but another block at that height reached your node first, so yours did not make the chain.', { at })) };
  }
  return { title: n ? t('Block {n} was rejected', { n }) : t('A block was rejected'),
    message: why(t('LoneStrike found {at}, but your Bitcoin node rejected it.', { at })) };
}

// The hash, reward and difficulty of a block the node accepted. Without a hash
// it is the node's block at that height, which is ours: ckpool logs "Solved and
// confirmed" only after the node accepted it. `verified` says whether the
// coinbase carries the pool's signature.
function makeLookupBlock(rpc, signature) {
  const sig = signature ? Buffer.from(String(signature), 'utf8').toString('hex') : '';
  return async function lookupBlock({ height, hash }) {
    let h = hash;
    if (!h) {
      const at = Number.isFinite(height) ? height : await rpc('getblockcount');
      h = await rpc('getblockhash', [at]);
    }
    const blk = await rpc('getblock', [h, 1], 30000);
    const out = { hash: h, height: blk.height, time: blk.time * 1000, difficulty: blk.difficulty,
                  reward: null, verified: null };
    try {
      const cb = await rpc('getrawtransaction', [blk.tx[0], true, h], 15000);
      out.reward = +cb.vout.reduce((a, o) => a + (Number(o.value) || 0), 0).toFixed(8);
      const script = cb.vin && cb.vin[0] && cb.vin[0].coinbase;
      if (sig && typeof script === 'string') out.verified = script.toLowerCase().includes(sig);
    } catch (e) {
      console.warn('[block-watcher] coinbase lookup failed:', e.message);
    }
    return out;
  };
}

// The block logic, apart from the file: events in, state and hooks out.
function createBlockTracker(deps) {
  const { state } = deps;
  const now = deps.now || (() => Date.now());
  const sleep = deps.sleep || (ms => new Promise(r => setTimeout(r, ms)));
  const broadcast = deps.broadcast || (() => {});
  const fireHooks = deps.fireHooks || (() => {});
  const savePersist = deps.savePersist || (() => {});
  const lookupBlock = deps.lookupBlock || (async () => null);
  const findFinder = deps.findFinder || (() => null);

  // 3.9.24: a line read back from before this start carries its own time
  let evAt = null;
  const clock = () => (evAt != null ? evAt : now());
  let sub = null;         // the submission in progress
  let jd = null;          // an SV2/JD solve waiting for its hash line
  let lastEffort = null;  // ckpool's "Block solved after …" figures
  const recent = new Map(); // block keys being or just recorded → when
  const inflight = new Set();

  const track = (p) => { inflight.add(p); p.finally(() => inflight.delete(p)); return p; };
  const save = () => {
    try {
      savePersist({ blocks: state.blocks, blockIssues: state.blockIssues, snapshots: state.snapshots,
                    closestCalls: state.closestCalls, ...(state.blockWatch ? { blockWatch: state.blockWatch } : {}) });
    } catch {}
  };
  const seen = (key) => {
    const t = clock();
    for (const [k, at] of recent) if (t - at > DEDUP_MS) recent.delete(k);
    if (recent.has(key)) return true;
    recent.set(key, t);
    return false;
  };
  const setLive = (v) => { state.blockSubmit = v; };

  function current() {
    if (sub && clock() - sub.startedAt > SUB_MAX_AGE_MS) sub = null;
    if (!sub) {
      sub = { startedAt: clock(), diff: null, stale: false, reasons: [], height: null, hash: null, file: null,
              noAnswerAt: null, failedSecs: null, forced: null, accepted: false };
    }
    return sub;
  }
  function finish() {
    const s = sub || current();
    sub = null;
    setLive(null);
    return s;
  }

  // ── found ──────────────────────────────────────────────────────────────────
  function found(f) {
    const key = f.hash ? `hash:${f.hash}` : `height:${f.height}`;
    if (seen(key)) return;
    f = { ...f, at: clock() };
    track((async () => {
      let info = null;
      try { info = await lookupBlock({ height: f.height, hash: f.hash }); }
      catch (e) { console.warn('[block-watcher] block lookup failed:', e.message); }
      record(f, info);
    })());
  }

  function record(f, info) {
    const t = Number.isFinite(f.at) ? f.at : now();
    const height = (info && Number.isFinite(info.height)) ? info.height
      : (Number.isFinite(f.height) ? f.height : (state.network && state.network.height) || 0);
    // A hash whose coinbase isn't ours would point at someone else's block.
    const hash = f.hash || (info && info.verified !== false ? info.hash : null) || null;
    const dup = (state.blocks || []).find(b => (hash && b.hash === hash)
      || (height && b.height === height && Math.abs(t - (b.timestamp || b.ts || 0)) < DEDUP_MS));
    if (dup) {
      if (hash && !dup.hash) { dup.hash = hash; save(); }
      return;
    }
    const netDiff = (state.network && state.network.difficulty) || 0;
    // Effort: ckpool's own count of the round (it restarts it at every solve),
    // else the share counter's rise since the last block.
    let sharesThisRound, effortPct, effortSource;
    if (lastEffort && Math.abs(lastEffort.at - t) < EFFORT_MATCH_MS) {
      sharesThisRound = lastEffort.shares;
      effortPct = lastEffort.pct;
      effortSource = 'ckpool';
      lastEffort = null;
    } else {
      const acceptedNow = (state.shares && state.shares.accepted) || 0;
      sharesThisRound = Math.max(0, acceptedNow - (state._sharesAtLastBlock || 0));
      effortPct = netDiff > 0 && sharesThisRound > 0 ? +((sharesThisRound / netDiff) * 100).toFixed(1) : null;
      effortSource = 'estimate';
    }
    const reward = info && Number.isFinite(info.reward) ? info.reward
      : 3.125 + ((state.mempool && state.mempool.totalFeesBtc) || 0);
    const block = {
      hash,
      height,
      timestamp: t,
      ts: t,
      miner: 'SoloStrike',
      minerAlias: null,
      finder: f.worker || null,
      protocol: f.protocol || null,
      difficulty: (info && info.difficulty) || netDiff,
      reward,
      rewardSource: info && Number.isFinite(info.reward) ? 'coinbase' : 'estimate',
      verified: info ? info.verified : null,
      shareDiff: Number.isFinite(f.diff) ? f.diff : null,
      sharesThisRound,
      effortPct,
      effortSource,
    };
    console.log('[block-watcher] 🎉 BLOCK FOUND:', block.height, block.hash || '(no hash)',
                'by', block.finder || '(unknown)');
    state.blocks = [block, ...(state.blocks || [])].slice(0, 1000);
    // ckpool restarts its share count at every solve
    state._sharesAtLastBlock = 0;
    if (!Array.isArray(state.blockEffortHistory)) state.blockEffortHistory = [];
    state.blockEffortHistory.unshift({ height: block.height, ts: t, effortPct, sharesThisRound, difficulty: block.difficulty });
    state.blockEffortHistory = state.blockEffortHistory.slice(0, 200);
    try { broadcast({ type: 'BLOCK_FOUND', data: block }); } catch {}
    try { fireHooks('block_found', { block }); } catch {}
    save();
  }

  // ckpool's effort line came after the block was recorded (a poll split them).
  function patchEffort() {
    const b = state.blocks && state.blocks[0];
    if (!b || b.effortSource === 'ckpool' || !lastEffort) return;
    if (Math.abs(lastEffort.at - (b.timestamp || 0)) >= EFFORT_MATCH_MS) return;
    b.sharesThisRound = lastEffort.shares;
    b.effortPct = lastEffort.pct;
    b.effortSource = 'ckpool';
    const fix = (e) => { if (e && e.height === b.height) { e.effortPct = b.effortPct; e.sharesThisRound = b.sharesThisRound; } };
    (state.blockEffortHistory || []).forEach(fix);
    ((state.snapshots && state.snapshots.blockEffort) || []).forEach(fix);
    lastEffort = null;
    save();
  }

  // ── lost ───────────────────────────────────────────────────────────────────
  function lose(p) {
    if (Number.isFinite(p.height) && seen(`issue:${p.kind}:${p.height}`)) return;
    const t = clock();
    // 3.9.24: one already recorded before a restart, read back again
    const again = (state.blockIssues || []).some(i => i && i.kind === p.kind && Math.abs((i.ts || 0) - t) < DEDUP_MS
      && (Number.isFinite(p.height) ? i.height === p.height : Math.abs((i.ts || 0) - t) < 5000));
    if (again) return;
    const issue = {
      id: `bi_${t.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      ts: t,
      ack: false,
      kind: p.kind,
      height: Number.isFinite(p.height) ? p.height : null,
      hash: p.hash || null,
      reason: p.reason || null,
      stale: !!p.stale,
      noAnswerSecs: p.noAnswerSecs || null,
      savedFile: p.savedFile || null,
      finder: p.finder || null,
      protocol: p.protocol || null,
      shareDiff: Number.isFinite(p.diff) ? p.diff : null,
    };
    Object.assign(issue, issueText(issue));
    console.warn(`[block-watcher] ⚠ ${issue.title}: ${issue.message}`);
    state.blockIssues = [issue, ...(state.blockIssues || [])].slice(0, MAX_ISSUES);
    save();
    track((async () => {
      // ckpool doesn't name the miner of a lost V1/SV2 block; its share does.
      if (!issue.finder && issue.shareDiff) {
        for (const ms of FINDER_WAITS_MS) {
          if (ms) await sleep(ms);
          const name = findFinder(issue.shareDiff);
          if (name) { issue.finder = name; save(); break; }
        }
      }
      try { fireHooks('block_rejected', { issue }); } catch {}
    })());
  }

  function lostFrom(s, height) {
    const reason = s.reasons.length ? s.reasons[s.reasons.length - 1] : null;
    const h = Number.isFinite(height) ? height : s.height;
    if (s.failedSecs != null) {
      return { kind: 'unsubmitted', height: h, hash: s.hash, noAnswerSecs: s.failedSecs, savedFile: s.file,
               diff: s.diff, reason };
    }
    return { kind: 'rejected', height: h, hash: s.hash, reason, diff: s.diff,
             stale: s.stale || reason === 'inconclusive' };
  }

  // ── events ─────────────────────────────────────────────────────────────────
  function handle(ev) {
    if (!ev) return;
    switch (ev.type) {
      case 'possible': {
        sub = null;
        const s = current();
        s.diff = ev.diff;
        s.stale = ev.stale;
        return;
      }
      case 'ntime':
        lose({ kind: 'not-submitted', reason: 'ntime out of range' });
        return;
      case 'returned':
        if (ev.reason && ev.reason !== 'duplicate') current().reasons.push(ev.reason);
        return;
      case 'ipcRejected': {
        const s = current();
        s.height = ev.height;
        if (ev.reason && ev.reason !== 'duplicate') s.reasons.push(ev.reason);
        return;
      }
      case 'ipcFailed':
        current().height = ev.height;
        return;
      case 'noAnswer': {
        const s = current();
        if (!s.noAnswerAt) {
          s.noAnswerAt = clock();
          setLive({ status: 'retrying', since: s.noAnswerAt, shareDiff: s.diff });
        }
        return;
      }
      case 'failed':
        current().failedSecs = ev.secs;
        return;
      case 'saved': {
        const s = current();
        if (ev.height) s.height = ev.height;
        s.hash = ev.hash;
        s.file = path.basename(ev.file);
        return;
      }
      case 'forced': {
        const s = current();
        s.height = ev.height;
        s.forced = ev.accepted;
        return;
      }
      case 'accepted':
        current().accepted = true;
        return;
      case 'solved': {
        const s = finish();
        found({ height: Number.isFinite(ev.height) ? ev.height : s.height, worker: ev.worker,
                protocol: ev.protocol, diff: s.diff });
        return;
      }
      case 'effort':
        lastEffort = { shares: ev.shares, pct: ev.pct, at: clock() };
        patchEffort();
        return;
      case 'rejected':
        lose(lostFrom(finish(), ev.height));
        return;
      case 'jdSolved': {
        const s = finish();
        jd = { height: ev.height, worker: ev.worker, at: clock(), diff: s.diff };
        return;
      }
      case 'jdHash':
        if (jd) {
          const j = jd;
          jd = null;
          found({ height: j.height, worker: j.worker, protocol: 'SV2/JD', hash: ev.hash, diff: j.diff });
        }
        return;
      case 'jdRejected':
        lose({ ...lostFrom(finish(), ev.height), hash: ev.hash, finder: ev.worker, protocol: 'SV2/JD' });
        return;
      default:
    }
  }

  // An SV2/JD solve whose hash line never came: look it up by height.
  function tick() {
    if (jd && now() - jd.at > JD_HASH_WAIT_MS) {
      const j = jd;
      jd = null;
      found({ height: j.height, worker: j.worker, protocol: 'SV2/JD', diff: j.diff });
    }
  }

  // at: the line's own time, for a line read back from before this start
  function handleAt(ev, at) {
    evAt = Number.isFinite(at) ? at : null;
    try { handle(ev); } finally { evAt = null; }
  }

  return {
    handleLine: (line, at) => handleAt(parseLine(line), at),
    handle: (ev, at) => handleAt(ev, at),
    tick,
    settled: async () => { while (inflight.size) await Promise.all([...inflight]); },
  };
}

// ckpool's own time at the start of a line: "[2026-12-13 17:05:12.345] ..."
const STAMP_RE = /^\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?)\]/;
function lineStamp(line) {
  const m = STAMP_RE.exec(line);
  return m ? m[1] : null;
}
// ckpool writes its log in the container's time zone, UTC on Umbrel; never
// later than now
function stampMs(stamp, now = Date.now()) {
  const t = Date.parse(stamp.replace(' ', 'T') + 'Z');
  return Number.isFinite(t) ? Math.min(t, now) : null;
}

// How far the log has been read, moved on by one line: the last line's time,
// and how many lines with that time have been read (several can share a
// millisecond, the lines of one block among them)
function advanceMark(mark, stamp) {
  if (!stamp) return mark;
  if (mark && mark.at === stamp) return { at: stamp, n: (mark.n || 0) + 1 };
  return { at: stamp, n: 1 };
}

function startBlockWatcher({ state, broadcast, fireHooks, savePersist, logDir, lookupBlock, findFinder,
                             pollMs = 2000, catchUpBytes = 8 * 1024 * 1024 }) {
  const logPath = path.join(logDir, 'ckpool.log');
  if (!Array.isArray(state.blockIssues)) state.blockIssues = [];
  if (state.blockSubmit === undefined) state.blockSubmit = null;
  const tracker = createBlockTracker({ state, broadcast, fireHooks, savePersist, lookupBlock, findFinder });

  // Where to start: after the last line read before this start (state.
  // blockWatch), so what ckpool logged in between is read now. With nothing
  // saved (a new install, or one updated from before 3.9.24), at the end. A log
  // that only appears later is read from its start.
  let offset = null;
  let missing = false;
  let partial = '';
  let busy = false;

  function readFrom(start, end) {
    return new Promise((resolve) => {
      let buf = '';
      const stream = fs.createReadStream(logPath, { start, end: end - 1, encoding: 'utf8' });
      stream.on('data', (d) => { buf += d; });
      stream.on('end', () => resolve(buf));
      stream.on('error', () => resolve(null));
    });
  }

  function take(line, at) {
    state.blockWatch = advanceMark(state.blockWatch, lineStamp(line));
    try { tracker.handleLine(line, at); }
    catch (e) { console.warn('[block-watcher] line failed:', e.message); }
  }

  // The first read: what was logged after the saved place, from the last
  // catchUpBytes of the log at most. Returns the line still being written.
  async function catchUp(size) {
    const mark = state.blockWatch;
    const from = Math.max(0, size - (mark && typeof mark.at === 'string' ? catchUpBytes : 64 * 1024));
    const chunk = size > from ? await readFrom(from, size) : '';
    if (chunk === null) return '';
    const lines = chunk.split(/\r?\n/);
    const rest = lines.pop();
    if (from > 0) lines.shift();             // started inside a line
    if (!mark || typeof mark.at !== 'string') {
      // nothing saved: just note where the log ends
      for (const line of lines) state.blockWatch = advanceMark(state.blockWatch, lineStamp(line));
      return rest;
    }
    let same = Number(mark.n) || 0, read = 0;
    const now = Date.now();
    for (const line of lines) {
      const st = lineStamp(line);
      if (!st || st < mark.at) continue;
      if (st === mark.at && same > 0) { same--; continue; }
      take(line, stampMs(st, now));
      read++;
    }
    if (read) console.log(`[block-watcher] read ${read} line(s) ckpool logged while the API was stopped`);
    return rest;
  }

  async function tick() {
    tracker.tick();
    if (busy) return;
    busy = true;
    try {
      let size;
      try { size = fs.statSync(logPath).size; }
      catch { missing = true; return; }      // not there yet: wait for ckpool to create it
      if (offset === null) {
        console.log('[block-watcher] Watching', logPath, 'for block solves');
        if (missing) offset = 0;
        else {
          partial = await catchUp(size);
          offset = size;
          return;
        }
      }
      if (size < offset) { offset = 0; partial = ''; }   // truncated or replaced
      if (size === offset) return;
      const chunk = await readFrom(offset, size);
      if (chunk === null) return;
      offset = size;
      const lines = (partial + chunk).split(/\r?\n/);
      partial = lines.pop();                 // a line ckpool is still writing
      for (const line of lines) take(line);
    } finally {
      busy = false;
    }
  }

  if (!fs.existsSync(logPath)) console.warn('[block-watcher] waiting for', logPath);
  tick();
  setInterval(tick, pollMs);
  return tracker;
}

module.exports = { startBlockWatcher, createBlockTracker, parseLine, issueText, makeLookupBlock, lineStamp, advanceMark };
