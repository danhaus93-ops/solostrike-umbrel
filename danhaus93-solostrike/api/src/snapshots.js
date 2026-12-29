const fs = require('fs-extra');
const path = require('path');
const { writeJsonAtomic } = require('./json-file');
const { ownName } = require('./worker-name');

// 3.9.23: kept for 400 days (was 90), so a whole year is there for the Year in Review
const MAX_DAILY_SNAPSHOTS = 400;
const MAX_CLOSEST_CALLS   = 10;
// v1.12.0: persisted history for Page 3 analytics.
const MAX_BLOCK_EFFORT     = 200;   // last 200 solved-block effort records
const MAX_BEST_TREND       = 2880;  // 48h of best-share samples @ 1min

function todayUtcKey(d = new Date()) {
  return d.toISOString().slice(0, 10); // YYYY-MM-DD
}

async function loadSnapshots(configDir) {
  const file = path.join(configDir, 'snapshots.json');
  try {
    if (await fs.pathExists(file)) {
      const data = await fs.readJson(file);
      return {
        daily:           Array.isArray(data.daily)        ? data.daily.slice(-MAX_DAILY_SNAPSHOTS) : [],
        closestCalls:    Array.isArray(data.closestCalls) ? data.closestCalls.slice(0, MAX_CLOSEST_CALLS) : [],
        lastRollupDate:  data.lastRollupDate || null,
        // v1.12.0 persisted analytics
        blockEffort:     Array.isArray(data.blockEffort)  ? data.blockEffort.slice(0, MAX_BLOCK_EFFORT) : [],
        bestTrend:       Array.isArray(data.bestTrend)    ? data.bestTrend.slice(-MAX_BEST_TREND) : [],
      };
    }
  } catch (e) {
    console.error('[Snapshots] load failed:', e.message);
  }
  return { daily: [], closestCalls: [], lastRollupDate: null, blockEffort: [], bestTrend: [] };
}

async function saveSnapshots(configDir, snapshots) {
  const file = path.join(configDir, 'snapshots.json');
  try {
    await writeJsonAtomic(file, {
      savedAt:        Date.now(),
      daily:          (snapshots.daily || []).slice(-MAX_DAILY_SNAPSHOTS),
      closestCalls:   (snapshots.closestCalls || []).slice(0, MAX_CLOSEST_CALLS),
      lastRollupDate: snapshots.lastRollupDate || null,
      // v1.12.0 persisted analytics
      blockEffort:    (snapshots.blockEffort || []).slice(0, MAX_BLOCK_EFFORT),
      bestTrend:      (snapshots.bestTrend || []).slice(-MAX_BEST_TREND),
    });
  } catch (e) {
    console.error('[Snapshots] save failed:', e.message);
  }
}

// Capture a daily snapshot from current state. 3.9.24: `since` limits the
// hashrate to part of the last 24 hours (the server passes the start of the
// UTC day, so today's snapshot holds today's hashrate); `now` is the time.
function captureDailySnapshot(state, { now = Date.now(), since } = {}) {
  const hist = state.hashrate?.history || [];
  const dayAgo = Math.max(now - 24 * 60 * 60 * 1000, Number.isFinite(since) ? since : -Infinity);
  const recentPoints = hist.filter(p => p && p.ts >= dayAgo && p.ts <= now);

  let avgHr = 0, peakHr = 0;
  if (recentPoints.length > 0) {
    const sum = recentPoints.reduce((s, p) => s + (p.hr || 0), 0);
    avgHr  = sum / recentPoints.length;
    peakHr = Math.max(...recentPoints.map(p => p.hr || 0));
  }

  const workers = Object.values(state.workers || {});
  const workersOnline = workers.filter(w => w.status !== 'offline').length;

  return {
    date:          todayUtcKey(new Date(now)),
    capturedAt:    now,
    avgHashrate:   avgHr,
    peakHashrate:  peakHr,
    currentHashrate: state.hashrate?.current || 0,
    workAccepted:  state.shares?.accepted || 0,
    workRejected:  state.shares?.rejected || 0,
    bestShare:     state.bestshare || 0,
    blocksFound:   (state.blocks || []).length,
    workersTotal:  workers.length,
    workersOnline,
    // 3.9.50: what the engine has added up by now since its first miner (status-poller.js)
    workSinceStart: state.pool?.sinceStart?.work || 0,
    bestEver:       state.pool?.sinceStart?.best || 0,
  };
}

// Insert a new daily snapshot (replaces existing entry for the same date)
function applyDailySnapshot(snapshots, snap) {
  if (!Array.isArray(snapshots.daily)) snapshots.daily = [];
  const existingIdx = snapshots.daily.findIndex(s => s.date === snap.date);
  if (existingIdx >= 0) {
    snapshots.daily[existingIdx] = snap;
  } else {
    snapshots.daily.push(snap);
  }
  // keep sorted by date ascending
  snapshots.daily.sort((a, b) => a.date.localeCompare(b.date));
  // trim
  if (snapshots.daily.length > MAX_DAILY_SNAPSHOTS) {
    snapshots.daily = snapshots.daily.slice(-MAX_DAILY_SNAPSHOTS);
  }
}

// 3.9.24: today's snapshot, taken again every minute. A peak, best share,
// block count or crew size the day already had stays (the API may have
// restarted since, with less of the day to look at).
function refreshDailySnapshot(snapshots, snap) {
  const prev = Array.isArray(snapshots.daily) ? snapshots.daily.find(s => s && s.date === snap.date) : null;
  if (prev) {
    for (const k of ['peakHashrate', 'bestShare', 'blocksFound', 'workersTotal', 'workSinceStart', 'bestEver']) {
      snap[k] = Math.max(Number(snap[k]) || 0, Number(prev[k]) || 0);
    }
  }
  applyDailySnapshot(snapshots, snap);
}

// 3.9.24: the snapshots kept in persist.json, with what a snapshots.json from
// an early version has that they don't: days by date, block effort by
// height; its Near Strikes and best-share trend only if there are none.
function mergeSnapshots(kept, legacy) {
  const out = { ...(legacy || {}), ...(kept || {}) };
  const a = (x) => (Array.isArray(x) ? x : []);
  const k = kept || {}, l = legacy || {};
  const days = new Map();
  for (const s of a(l.daily)) if (s && s.date) days.set(s.date, s);
  for (const s of a(k.daily)) if (s && s.date) days.set(s.date, s);
  out.daily = [...days.values()].sort((x, y) => x.date.localeCompare(y.date)).slice(-MAX_DAILY_SNAPSHOTS);
  const eff = new Map();
  for (const e of a(l.blockEffort)) if (e && e.height != null) eff.set(e.height, e);
  for (const e of a(k.blockEffort)) if (e && e.height != null) eff.set(e.height, e);
  out.blockEffort = [...eff.values()].sort((x, y) => (y.height || 0) - (x.height || 0)).slice(0, MAX_BLOCK_EFFORT);
  out.closestCalls = a(k.closestCalls).length ? a(k.closestCalls) : a(l.closestCalls).slice(0, MAX_CLOSEST_CALLS);
  out.bestTrend = a(k.bestTrend).length ? a(k.bestTrend) : a(l.bestTrend).slice(-MAX_BEST_TREND);
  return out;
}

// 3.9.60: one miner, one line in Near Strikes. A miner can come under more than one name: LoneStrike Cash files those on
// Stratum V2 under the payout address as it was typed, with bitcoincash: or without, and with "(SV2)" behind it next to a V1
// miner of that name. Under each new name it came in again with the very same share, and the old line stayed. Gavin, with
// white1 there three times and bitaxe602_2 three times: "Are these duplicates?"
const AWAY_MS = 7 * 86400000;
const plainName = (key) => ownName(key).replace(/ \(SV2\)$/, '').replace(/^[a-z]+:(?=[a-z0-9]{40})/i, '');
const addressIn = (key) => { const s = String(key), own = ownName(s); return own === s ? '' : s.slice(0, s.length - own.length - 1).replace(/^[a-z]+:/i, '').toLowerCase(); };
function oneLineEach(calls, state, now = Date.now()) {
  const workers = state.workers || {}, counters = state.shareCounters || {};
  const here = (key) => now - Math.max(Number((workers[key] || {}).lastSeen) || 0, Number((counters[key] || {}).lastShareAt) || 0) < AWAY_MS;
  // whose share it is now: the one that has it as its best, that is mining, that was here lately
  const rank = (c) => ((counters[c.workerName] || {}).bestSinceReset === c.diff ? 4 : 0) + (workers[c.workerName] ? 2 : 0) + (here(c.workerName) ? 1 : 0), out = [];
  for (const c of calls.slice().sort((a, b) => b.diff - a.diff)) {
    // the same name with the same share is the same miner. So is one that has been away for a week, when a better share stands
    // under that name; and one that has a line from the same address, when that one has been away. Two of one name that are
    // both around (a friend's bitaxe and yours, one on V1 and one on V2) keep a line each.
    const i = out.findIndex((o) => plainName(o.workerName) === plainName(c.workerName) && (o.diff === c.diff || !here(c.workerName)
      || (!here(o.workerName) && (!addressIn(o.workerName) || !addressIn(c.workerName) || addressIn(o.workerName) === addressIn(c.workerName)))));
    if (i < 0) { out.push(c); continue; }
    // the better share stays, with the time when it first came in, under the name that the miner has now
    const o = out[i], same = o.diff === c.diff, times = [o.ts, ...(same ? [c.ts] : [])].filter((t) => t > 0);
    const has = (same ? rank(c) - rank(o) || (c.ts || 0) - (o.ts || 0) : here(c.workerName) - here(o.workerName)) > 0 ? c : o;
    out[i] = { ...o, workerName: has.workerName, minerType: has.minerType || o.minerType || c.minerType || null, ts: times.length ? Math.min(...times) : null };
  }
  return out;
}

// Update closest-calls leaderboard based on current worker bestshares
// Returns true if the leaderboard changed (caller should persist)
function updateClosestCalls(snapshots, state) {
  const before = JSON.stringify(snapshots.closestCalls), workers = Object.values(state.workers || {});
  snapshots.closestCalls = (Array.isArray(snapshots.closestCalls) ? snapshots.closestCalls : []).filter((c) => c && c.diff > 0);

  for (const w of workers) {
    // Use SoloStrike's best-since-reset (share-watcher), not ckpool's cumulative
    // bestshare — so a best-diff reset clears Near Strikes consistently and it
    // doesn't refill from ckpool's lifetime value on the next tick.
    const c = (state.shareCounters && state.shareCounters[w.name]) || {}, diff = c.bestSinceReset || 0;
    if (diff <= 0) continue;

    // find if this worker already has an entry with equal or higher diff
    const existing = snapshots.closestCalls.find(x => x.workerName === w.name);
    if (existing && existing.diff >= diff) continue;

    // remove any old entry for this worker
    snapshots.closestCalls = snapshots.closestCalls.filter(x => x.workerName !== w.name);

    // insert new entry
    snapshots.closestCalls.push({
      workerName: w.name,
      minerType:  w.minerType || null,
      diff,
      // 3.9.60: when that share came in, not when its miner got a line here: once others made room, an old one was "just now"
      ts:         Number(c.bestAt) || null,
    });
  }

  snapshots.closestCalls = oneLineEach(snapshots.closestCalls, state).slice(0, MAX_CLOSEST_CALLS);
  return JSON.stringify(snapshots.closestCalls) !== before;
}

// v1.12.0: mirror state.blockEffortHistory into the persisted snapshot store
// so block-effort survives restarts. Returns true if changed.
function syncBlockEffort(snapshots, state) {
  if (!Array.isArray(snapshots.blockEffort)) snapshots.blockEffort = [];
  const live = Array.isArray(state.blockEffortHistory) ? state.blockEffortHistory : [];
  if (!live.length) return false;
  // Merge by block height (live is newest-first). Add any not already stored.
  const known = new Set(snapshots.blockEffort.map(e => e.height));
  let changed = false;
  for (const e of live) {
    if (e && e.height != null && !known.has(e.height)) {
      snapshots.blockEffort.unshift(e);
      known.add(e.height);
      changed = true;
    }
  }
  if (changed) {
    snapshots.blockEffort.sort((a, b) => (b.height || 0) - (a.height || 0));
    if (snapshots.blockEffort.length > MAX_BLOCK_EFFORT) {
      snapshots.blockEffort = snapshots.blockEffort.slice(0, MAX_BLOCK_EFFORT);
    }
  }
  return changed;
}

// Pool-wide best share diff since the last best-diff reset = max over workers
// of share-watcher's bestSinceReset. Used so the trend + pool best reflect the
// resettable value rather than ckpool's cumulative lifetime best.
// 3.9.33 (Cash): and the best its engine has for SV2 since that reset, which is
// that of miners that have left too. An SV2 worker's own counters go with it when
// the engine takes it off its list, an hour after it left: a rental's 6.27 G went
// from Closest Strike with the rental, and was back when the next one came.
function poolBestSinceReset(state) {
  const cash = state.cashEngine && state.cashEngine.sv2;
  let m = Number(cash && cash.best) || 0;
  const sc = state.shareCounters || {};
  for (const k in sc) { const v = (sc[k] && sc[k].bestSinceReset) || 0; if (v > m) m = v; }
  return m;
}

// Whose share that is, and when it came in (ms; null: not known), or null.
// Closest Strike says so: "Braiins, Dec 20" under the number.
function poolBestBy(state) {
  const best = poolBestSinceReset(state);
  if (!(best > 0)) return null;
  const cash = state.cashEngine && state.cashEngine.sv2;
  if (cash && cash.bestBy && cash.bestBy.name && Number(cash.best) === best) {
    return { name: cash.bestBy.key || cash.bestBy.name, at: cash.bestBy.ts > 0 ? cash.bestBy.ts * 1000 : null };
  }
  const sc = state.shareCounters || {}, name = Object.keys(sc).find((k) => sc[k] && sc[k].bestSinceReset === best);
  if (!name) return null;
  const calls = (state.snapshots && state.snapshots.closestCalls) || [];      // Near Strikes: every worker's best, with its time
  const c = Array.isArray(calls) && calls.find((x) => x && x.workerName === name && x.diff === best);
  return { name, at: (c && Number(c.ts)) || Number(sc[name].bestAt) || null };
}

// v1.12.0: sample the current pool bestshare into the persisted best-share
// trend once per tick (scheduler runs every 60s). Monotonic per round.
function sampleBestTrend(snapshots, state) {
  if (!Array.isArray(snapshots.bestTrend)) snapshots.bestTrend = [];
  const best = poolBestSinceReset(state);
  if (best <= 0) return false;
  const now = Date.now();
  const last = snapshots.bestTrend[snapshots.bestTrend.length - 1];
  // Skip if <55s since last sample (scheduler cadence guard) or unchanged.
  if (last && (now - last.ts) < 55000) return false;
  snapshots.bestTrend.push({ ts: now, best });
  if (snapshots.bestTrend.length > MAX_BEST_TREND) {
    snapshots.bestTrend.splice(0, snapshots.bestTrend.length - MAX_BEST_TREND);
  }
  return true;
}

// Schedule UTC-midnight rollups. Also immediately runs a rollup if we've passed
// midnight since last rollup (catches restarts).
function startSnapshotScheduler({ state, snapshots, configDir, intervalMs = 60 * 1000 }) {
  const tick = async () => {
    try {
      const todayKey = todayUtcKey();

      // Capture-if-needed logic:
      // - If lastRollupDate is not today, roll up yesterday's final snapshot and save
      // - Also keep updating today's snapshot so we always have a fresh view
      const snap = captureDailySnapshot(state);
      applyDailySnapshot(snapshots, snap);

      if (snapshots.lastRollupDate !== todayKey) {
        snapshots.lastRollupDate = todayKey;
        await saveSnapshots(configDir, snapshots);
        console.log(`[Snapshots] Daily rollup completed for ${todayKey} (avg: ${(snap.avgHashrate/1e12).toFixed(2)} TH/s)`);
      }

      // Closest calls can change at any time as bestshares grow
      const ccChanged = updateClosestCalls(snapshots, state);
      // v1.12.0: persist block-effort + best-share trend
      const effChanged  = syncBlockEffort(snapshots, state);
      const bestChanged = sampleBestTrend(snapshots, state);
      if (ccChanged || effChanged || bestChanged) {
        await saveSnapshots(configDir, snapshots);
      }
    } catch (e) {
      console.error('[Snapshots] tick error:', e.message);
    }
  };

  // First tick soon after boot (5s delay to let state settle)
  setTimeout(tick, 5000);
  // Then every minute
  setInterval(tick, intervalMs);

  console.log(`[Snapshots] Scheduler started (interval ${intervalMs/1000}s, daily rollup at UTC midnight)`);
}

// 3.9.23: the Year in Review. What the daily snapshots and the found blocks
// say about one calendar year (the snapshots' UTC dates), or null with
// nothing for it. hashes: every mined day at its average hashrate; shares:
// the accepted counter's rises (a pool restart starts it over); best: the
// best share any day of it held, and `bestNow` if the year is this one.
//
// 3.9.50: up to 3.9.23 every restart emptied the daily snapshots, so for 2026 they
// begin in late December, whenever the app came. `engine` is what the engine has
// added up itself since its first miner ({ work, best, since }): if that was in
// this year, before the first snapshot, the year is told by it: `whole`, the work
// done from that day on, and the average over that time. What only the snapshots
// know (the peak) is from `peakFrom` on; the days mined and their longest run stay
// what they counted, and the card leaves them out.
// record: the best share ever and when it came, { d, ts } in seconds (best-diff.js). The days didn't note that of
// LoneStrike Cash's SV2 miners until 3.9.54
function yearSummary(snapshots, blocks, year, bestNow = 0, now = Date.now(), engine = null, record = null) {
  const all = snapshots && Array.isArray(snapshots.daily) ? snapshots.daily : [];
  const days = all.filter((s) => s && typeof s.date === 'string' && s.date.startsWith(year + '-'));
  const mined = days.filter((s) => (s.avgHashrate || 0) > 0);
  const found = (Array.isArray(blocks) ? blocks : []).filter((b) => {
    const t = b && (b.ts || b.timestamp);
    return t && !b.external && new Date(t).getUTCFullYear() === year;
  });
  const thisYear = new Date(now).getUTCFullYear() === year;
  const whole = wholeYear(all, days, year, thisYear, now, engine);
  const best = Math.max(thisYear ? Number(bestNow) || 0 : 0, record && new Date((Number(record.ts) || 0) * 1000).getUTCFullYear() === year ? Number(record.d) || 0 : 0);
  if (whole) whole.bestShare = Math.max(whole.bestShare, best);
  if (!mined.length && !found.length && !whole) return null;
  const sum = mined.reduce((a, s) => a + (s.avgHashrate || 0), 0);
  // the longest run of days in a row with hashrate
  let streak = 0, run = 0, prev = null;
  for (const s of mined) {
    const t = Date.parse(s.date + 'T00:00:00Z');
    run = prev != null && t - prev === 86400000 ? run + 1 : 1;
    streak = Math.max(streak, run);
    prev = t;
  }
  return {
    year,
    from: days.length ? days[0].date : null,
    to: days.length ? days[days.length - 1].date : null,
    daysMined: mined.length,
    avgHashrate: mined.length ? sum / mined.length : 0,
    peakHashrate: mined.reduce((m, s) => Math.max(m, s.peakHashrate || 0), 0),
    hashes: sum * 86400,
    bestShare: Math.max(best, days.reduce((m, s) => Math.max(m, s.bestShare || 0), 0)),
    streak,
    blocks: found.length,
    miners: days.reduce((m, s) => Math.max(m, s.workersTotal || 0), 0),
    ...whole,
  };
}

const DAY_MS = 86400000;
const HASHES = 2 ** 32;                               // in one share of difficulty 1
function wholeYear(all, days, year, thisYear, now, engine) {
  if (!engine || !(engine.work > 0) || !(engine.since > 0)) return null;
  const start = todayUtcKey(new Date(engine.since));
  if (!start.startsWith(year + '-') || (days.length && start >= days[0].date)) return null;
  const last = days[days.length - 1], end = thisYear ? now : Date.UTC(year + 1, 0, 1);
  // in January, last year's is what it was on its last day; if that didn't note it
  // (3.9.50 came later), what it is now without what the days since have made
  let work = engine.work, best = engine.best;
  if (!thisYear) {
    if (last && last.workSinceStart > 0) { work = last.workSinceStart; best = last.bestEver; }
    else {
      for (const s of all) {
        const t = Date.parse(s && s.date);
        if (t >= end) work -= ((s.avgHashrate || 0) * Math.max(0, Math.min(DAY_MS, now - t))) / 1000 / HASHES;
      }
      best = days.reduce((m, s) => Math.max(m, s.bestEver || 0, s.bestShare || 0), 0) || engine.best;
    }
  }
  if (!(work > 0)) return null;
  // 3.9.54: never less than the days together. In LoneStrike Cash the engine adds up its V1 miners only: with most of
  // the hashrate on SV2 the whole year came to less than its last month
  work = Math.max(work, days.reduce((n, s) => n + (Number(s.avgHashrate) || 0) * Math.max(0, Math.min(DAY_MS, end - Date.parse(s.date))), 0) / 1000 / HASHES);
  return {
    whole: true,
    from: start,
    to: todayUtcKey(new Date(end - 1)),
    days: Math.round((Date.parse(todayUtcKey(new Date(end - 1))) - Date.parse(start)) / DAY_MS) + 1,
    hashes: work * HASHES,
    avgHashrate: (work * HASHES) / Math.max(3600, (end - engine.since) / 1000),
    bestShare: best,
    peakFrom: days.length ? days[0].date : null,
  };
}
// The year a review is about: this one from December 15th, last year's until
// January 16th (UTC: the dashboard shows it to the end of January 15th, its
// own time, wherever it is)
function reviewYear(now = Date.now()) {
  const d = new Date(now), m = d.getUTCMonth(), day = d.getUTCDate(), y = d.getUTCFullYear();
  if (m === 11 && day >= 15) return y;
  if (m === 0 && day <= 16) return y - 1;
  return null;
}

module.exports = {
  yearSummary,
  reviewYear,
  loadSnapshots,
  saveSnapshots,
  captureDailySnapshot,
  applyDailySnapshot,
  refreshDailySnapshot,
  mergeSnapshots,
  updateClosestCalls,
  syncBlockEffort,
  sampleBestTrend,
  poolBestSinceReset,
  poolBestBy,
  startSnapshotScheduler,
  MAX_DAILY_SNAPSHOTS,
  MAX_CLOSEST_CALLS,
  MAX_BLOCK_EFFORT,
  MAX_BEST_TREND,
};
