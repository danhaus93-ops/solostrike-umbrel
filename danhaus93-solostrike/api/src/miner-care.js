// miner-care.js (3.9.51): looks after the miners.
//
//   1. A miner that hangs is started again. Off until it is switched on (Settings, Miners). It counts
//      as hanging when no share came from it for the time chosen there (ten minutes unless changed),
//      or five times as long as its next share should take, if that is longer. Three tries, ten
//      minutes apart, then it says that somebody has to look.
//      Since 3.9.64 a smart plug can go on where that ends (plugs/): the miner that did not come back, that
//      doesn't answer any more, or that can't be restarted from here gets its power cut for some seconds.
//      Twice at most, and also off until it is switched on.
//      Since 3.9.68 it is counted how often each miner hung within seven days, so that one that keeps doing it stands
//      out (kai-theorangewizard on r/BitAxe). Hangs are counted, not tries: one can take five of them.
//   2. It says when a miner is too hot (and once more when it has cooled down), when it does only
//      half of what it usually does, and when its fan has stopped.
//
// What went wrong is told through the webhooks (webhooks.js); nothing here speaks to anyone itself.
//
// NEVER RESTARTED, nor its power cut, because then it is not the miner's fault, or none of our business:
//   • one whose own page says it mines for another pool, or for another worker's name (the same miner
//     was given a new name), or that stands by, or that switched itself off because it got too hot;
//   • one at an address where another worker is still sending shares (it is that worker's miner);
//   • any, when all of them fell silent together: that is the pool, the node or the network;
//   • any, in the first quarter of an hour after the pool or this app started, or after its owner
//     changed something on it from here.
// Only at an address in the home network, that this app has read miner data from before, and only
// Bitaxe, NerdQAxe and their relatives (AxeOS), Avalon, and since 3.9.67 Antminers with TNA-OS: those restart the way
// miner-control.js does it. One with TNA-OS gets its mining program started again first, then all of it, and only then its
// power cut, if it hangs on a plug (Gavin, of his S19 XP: "restart it through its own web page first").
// With a plug it can be any miner, but not one that never let itself be read: of that one nobody knows whether it
// hangs or mines somewhere else. And one whose plug is switched off is left alone, somebody did that.
'use strict';
const { isIP } = require('net');
const { sameMiner } = require('./worker-name');
const { takenElsewhere } = require('./share-count');

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
const TRIES = 3, TRY_MS = 10 * MIN, GRACE_MS = 15 * MIN, TELL_AFTER_MS = 2 * MIN, PER_DAY = 6;
const HOT_C = 80, COOLER_BY = 5, READS = 2, FAN_READS = 3, AGAIN_MS = 30 * MIN;         // the dashboard's own limit unless changed
const LEARN = 30, LOW = 0.5, WELL = 0.8, SAME = 0.9, MEAN = 10;          // readings, one a minute
const WEEK = 7 * DAY, KEEP = 200, KEEP_MS = WEEK + DAY;                  // tries remembered: a week of them, for the count
const CUTS = 2, CUT_WAIT_MS = 15 * MIN, CUTS_A_DAY = 4;                   // a large miner needs some minutes until its first share
const BEFORE_PLUG = 2, WAKE_MS = 30 * MIN;                               // TNA-OS: its program, then all of it; and how long it is looked for afterwards

const AFTER_MIN = 5, AFTER_MAX = 240;
// What the dashboard may set: { restart, afterMin, power }
function cleanCare(v, was = {}) {
  const out = { restart: !!was.restart, afterMin: was.afterMin || 10, power: !!was.power };
  if (v && typeof v === 'object') {
    if (typeof v.restart === 'boolean') out.restart = v.restart;
    if (typeof v.power === 'boolean') out.power = v.power;
    const n = Math.round(Number(v.afterMin)); if (Number.isFinite(n) && v.afterMin !== null && v.afterMin !== '') out.afterMin = Math.min(AFTER_MAX, Math.max(AFTER_MIN, n));
  }
  return out;
}

const HOME = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|169\.254\.|f[cd][0-9a-f]{2}:|fe80:)/i;
const isLan = (v) => { const ip = String(v || '').replace(/^::ffff:/i, ''); return isIP(ip) > 0 && HOME.test(ip); };      // 3.9.66: an address, not a name that begins like one
// TNA-OS: speaks cgminer, and has the web interface of a Bitaxe
const isTna = (rec) => !!rec && rec.adapter === 'cgminer' && !!(rec.live && rec.live.httpTunable);
const canRestart = (rec) => !!rec && (rec.adapter === 'esp-miner' || isTna(rec) || (rec.adapter === 'cgminer' && /avalon/i.test((rec.live && rec.live.model) || '')));

// Whose shares it makes, as its own page has it: 'ours', 'elsewhere', or 'unknown' where it does not say. 3.9.64: it was the
// username alone, so a miner that was pointed at another pool under the same name still was "ours", and one whose address
// had bitcoincash: in front in one place only never was. Now what it counts comes first (share-count.js)
function mines(rec, worker, address) {
  const live = rec.live || {}, al = rec.alignment || {};
  if (live.onFallback) return 'elsewhere';
  if (takenElsewhere(rec.counter)) return 'elsewhere';
  const adv = live.advanced || {}, user = adv.stratumUser || (al.status === 'aligned' ? al.activePoolUser : null);
  if (al.status === 'misaligned' || al.status === 'backup') return 'elsewhere';
  if (user) return sameMiner(user, worker) || (address && sameMiner(user, address) && sameMiner(worker, address)) ? 'ours' : 'elsewhere';
  return al.status === 'aligned' ? 'ours' : 'unknown';
}

// fire(event, payload): tells it. restart(name, record, tries) -> { ok }. read(name) -> its record, read now. wake(name, record) -> { ok }:
// power for the boards of one that starts without (TNA-OS can be set so, and an Avalon Q comes that way)
// power: the smart plugs (plugs/index.js), of which it needs has, cut, mates and wasRead
function createMinerCare({ fire = () => {}, restart = async () => ({ ok: false }), read = async () => null, wake = async () => ({ ok: false }), power = null, now = Date.now, up = now === Date.now ? () => performance.now() : now, log = () => {}, history = [] } = {}) {
  let started = now(), clock = null; const at = new Map();
  // 3.9.71: a clock that is set forward. After a power cut a Raspberry Pi runs behind until it has asked the internet for the
  // time, and then every miner seems to have been silent for as long as that. It begins again, with its quarter of an hour
  function steady() {
    const c = { t: now(), up: up() };
    if (clock && Math.abs((c.t - clock.t) - (c.up - clock.up)) > MIN) { started = c.t; for (const s of at.values()) if (s.job && !s.job.busy) s.job = null; log('all', 'the clock was set: nothing is done for a quarter of an hour'); }
    clock = c;
  }
  let past = (Array.isArray(history) ? history : []).filter((h) => h && h.name && Number.isFinite(h.at)).slice(-KEEP), changed = 0;
  const of = (name) => { let s = at.get(name); if (!s) at.set(name, (s = { hands: 0, hot: 0, cool: 0, isHot: false, hotSaid: 0, fanSeen: false, fanOff: 0, fanSaid: false, base: null, seen: 0, freq: null, last: [], low: false, readAt: 0, wakeAt: 0, job: null })); return s; };
  const say = (event, payload) => { Promise.resolve().then(() => fire(event, payload)).catch(() => {}); };
  const note = (e) => { past = [...past.filter((h) => now() - h.at < KEEP_MS), e].slice(-KEEP); changed++; };
  // How often a miner hung in these seven days, and when something was last done about it. All tries of one hang go back to
  // the same last share (before 3.9.68 a power cut was noted with the seconds it took on top)
  function hung(name) {
    let n = 0, last = 0, since = -Infinity;
    for (const h of past) {
      if (h.name !== name || !(now() - h.at < WEEK)) continue;
      const s = h.since || h.at - (h.silentMs || 0); if (Math.abs(s - since) > 2 * MIN) n++;
      since = s; last = Math.max(last, h.at);
    }
    return { n, last };
  }

  // ── one that hangs ─────────────────────────────────────────────────────────
  const eachMs = (w) => { const hr = Number(w.hashrate1h) || Number(w.hashrate5m) || 0; return hr > 0 ? Math.max(1, Number(w.diff) || 1) * 4294967296 / hr * 1000 : 0; };
  const silence = (w, afterMin) => Math.min(DAY, Math.max(afterMin * MIN, 5 * eachMs(w)));
  const leave = (job, why) => { job.phase = 'left'; job.why = why; log(job.name, `no shares, left alone (${why})`); };

  // Asks the miner itself, then starts it again if that is the thing to do, or cuts its power
  async function tryIt(name, w, job, ctx) {
    job.busy = true;
    try {
      const rec = await read(name), t = now(), live = (rec && rec.live) || {}, there = !!(rec && rec.live && !rec.error), plug = ctx.plugged(name);
      if ((at.get(name) || {}).job !== job) return;      // meanwhile its owner did something to it, or switched this off (3.9.53)
      if (!there && !(plug && power.wasRead(name))) return leave(job, 'not to be reached');
      if (there) {
        if (!canRestart(rec) && !plug) return leave(job, 'a kind that can not be restarted from here');
        if (live.overheatMode) { say('miner_hot', { workers: [{ name, tempC: live.tempC, overheated: true }] }); job.told = true; return leave(job, 'switched itself off, too hot'); }
        if (live.standby) return leave(job, 'standing by');
        const whose = mines(rec, name, ctx.address);
        if (whose === 'elsewhere') return leave(job, 'mines for another pool or name');
        if (whose === 'unknown' && Number(live.hashrateReported) > 0) return leave(job, 'hashing, and it does not say for whom');
      }
      const enough = past.filter((h) => h.name === name && h.how !== 'power' && t - h.at < DAY).length >= PER_DAY;
      if (there && canRestart(rec) && job.tries < (plug && isTna(rec) ? BEFORE_PLUG : TRIES) && !job.cuts && !enough) {
        const r = await restart(name, rec, job.tries);
        if (r && r.ok) {
          Object.assign(job, { phase: 'waiting', tries: job.tries + 1, askedAt: now() }); of(name).wakeAt = now();
          note({ name, at: job.askedAt, since: job.since, silentMs: job.askedAt - job.since, ok: null });
          return log(name, `no shares for ${Math.round((job.askedAt - job.since) / MIN)} min, restarted (try ${job.tries})`);
        }
        if (!plug) return job.tries ? stuck(name, w, job) : leave(job, (r && (r.message || r.error)) || 'it did not take the command');
      }
      if (!plug) { job.tries = job.tries || PER_DAY; return stuck(name, w, job); }
      await cutIt(name, w, job, ctx);
    } catch (e) { leave(job, e.message); } finally { job.busy = false; }
  }
  // Its smart plug: off, and on again. The others that hang on it go off as well, and are not looked at for a while
  async function cutIt(name, w, job, ctx) {
    const began = now();
    if (job.cuts >= CUTS || past.filter((h) => h.name === name && h.how === 'power' && began - h.at < DAY).length >= CUTS_A_DAY) return stuck(name, w, job);
    job.phase = 'power';
    const with_ = power.mates(name), r = await power.cut(name);
    for (const m of [name, ...with_.filter((x) => !rests(ctx.records[x]))]) of(m).wakeAt = now();
    for (const m of with_) { const s = of(m); s.hands = now(); if (s.job && s.job.phase === 'waiting') s.job.askedAt = Math.max(s.job.askedAt, now()); }
    if ((at.get(name) || {}).job !== job) return;
    if (!r || !r.ok) {
      const why = (r && r.error) || 'odd';
      if (why === 'off') return leave(job, 'its plug is switched off');
      if (why === 'stays off') { job.told = true; job.phase = 'stuck'; return log(name, 'its plug does not switch on again'); }      // the plugs say so themselves
      job.plug = why; return stuck(name, w, job);
    }
    Object.assign(job, { phase: 'waiting', cuts: job.cuts + 1, askedAt: now(), seconds: r.seconds });
    note({ name, at: job.askedAt, since: job.since, silentMs: began - job.since, ok: null, how: 'power' });
    log(name, `no shares for ${Math.round((began - job.since) / MIN)} min, its power was cut for ${r.seconds} s (${job.cuts})`);
  }
  function stuck(name, w, job) {
    job.phase = 'stuck'; job.told = true;
    say('miner_restart', { workers: [{ name, stuck: true, tries: job.tries, cuts: job.cuts, ...(job.plug ? { plug: job.plug } : null), sinceMs: now() - job.since, week: hung(name).n }] });
    log(name, `still silent after ${job.tries} restarts and ${job.cuts} power cuts${job.plug ? ` (${job.plug})` : ''}`);
  }

  const rests = (rec) => !!(rec && rec.live && rec.live.standby);
  // One that was mining, and starts without power for its boards after what was done here: it gets it, once
  function wakes(workers, records) {
    for (const [name, s] of at) {
      if (!s.wakeAt) continue; const w = workers && workers[name], rec = records && records[name], live = rec && !rec.error && rec.live, t = now();
      if (!w || t - s.wakeAt > WAKE_MS || Number(w.lastSeen) > s.wakeAt) { s.wakeAt = 0; continue; }
      if (!live || !(Number(rec.lastCheckedAt) > s.wakeAt) || !live.standby || live.autoPowerOn !== false || !isTna(rec) || !isLan(w.ip)) continue;
      s.wakeAt = 0; log(name, 'started without power for its boards: switched on');
      Promise.resolve(wake(name, rec)).then((r) => { if (!r || !r.ok) log(name, `its boards could not be switched on (${(r && (r.message || r.error)) || '?'})`); }).catch(() => {});
    }
  }

  // What became of a restart nobody waited for: this app was updated in the middle of one, or its owner took over.
  // Shares since then say that it is back. (3.9.53: the list said "restarting…" for a week)
  function settle(workers) {
    past = past.map((h) => {
      if (h.ok != null || under(h)) return h;
      const w = workers && workers[h.name]; if (!w || !(Number(w.lastSeen) > h.at)) return h;
      changed++; return { ...h, ok: true };
    });
  }
  const under = (h) => { const s = at.get(h.name); return !!(s && s.job && s.job.askedAt === h.at); };

  function hangs({ workers, records, pool, care, address }) {
    const t = now(), all = Object.values(workers || {}).filter((w) => w && w.name), heard = (w) => Number(w.lastSeen) || 0;
    const plugged = (name) => !!(care.power && power && power.has(name)), ctx = { address, plugged, records: records || {} };
    const own = all.filter((w) => (w.ip && isLan(w.ip) && canRestart(records[w.name])) || plugged(w.name));
    // those being looked after
    for (const [name, s] of at) {
      const job = s.job, w = workers && workers[name]; if (!job) continue;
      if (!w || (job.phase !== 'back' && !care.restart)) { s.job = null; continue; }
      if (job.busy) continue;
      // it says of itself that it runs again: only its first share is still to come
      const rec = records && records[name], live = rec && !rec.error && rec.live, readAt = Number(rec && rec.lastCheckedAt) || 0;
      job.hashing = job.phase === 'waiting' && !!live && readAt > job.askedAt && Number(live.hashrateReported) > 0 && (live.uptimeSec == null || live.uptimeSec * 1000 < readAt - job.askedAt + MIN);
      if (job.phase === 'waiting' && heard(w) > job.askedAt) {
        job.phase = 'back'; job.backAt = heard(w); past = past.map((h) => (h.name === name && h.at === job.askedAt ? { ...h, ok: true, tookMs: job.backAt - job.askedAt } : h)); changed++;
      } else if (job.phase === 'waiting' && t - job.askedAt >= (job.cuts ? Math.max(CUT_WAIT_MS, 5 * eachMs(w)) : TRY_MS)) {
        past = past.map((h) => (h.name === name && h.at === job.askedAt ? { ...h, ok: false } : h)); changed++;
        if (plugged(name) ? job.cuts >= CUTS : job.cuts || job.tries >= TRIES) stuck(name, w, job); else tryIt(name, w, job, ctx);
      } else if (job.phase === 'back' && t - job.backAt >= TELL_AFTER_MS) {
        s.job = null;      // told a little later, when it says how fast it runs again
        const shares = { name, sinceMs: job.askedAt - job.since, tookMs: job.backAt - job.askedAt, tries: job.tries, week: hung(name).n, ...(job.cuts ? { cuts: job.cuts, seconds: job.seconds } : null) };
        Promise.resolve(read(name)).catch(() => null).then((rec) => say('miner_restart', { workers: [{ ...shares, hashrate: Number(rec && rec.live && rec.live.hashrateReported) || 0 }] }));
      } else if ((job.phase === 'left' || job.phase === 'stuck') && heard(w) > job.since) s.job = null;      // it came back by itself, or somebody saw to it
    }
    if (!care.restart || t - started < GRACE_MS) return;
    if (!pool || pool.stale || !pool.synced || (pool.runtimeSec > 0 && pool.runtimeSec * 1000 < GRACE_MS)) return;
    const quiet = own.filter((w) => heard(w) > 0 && t - heard(w) >= silence(w, care.afterMin)), talks = all.filter((w) => t - heard(w) < 5 * MIN);
    if (quiet.length > 1 && !talks.length) return;      // all of them at once
    for (const w of quiet) {
      const s = of(w.name);
      if (s.job || t - s.hands < GRACE_MS || t - heard(w) > 6 * HOUR) continue;      // six hours: long gone, a miner put away
      s.job = { name: w.name, phase: 'asking', since: heard(w), tries: 0, cuts: 0, askedAt: 0 };
      const twin = w.ip && talks.find((o) => o.name !== w.name && o.ip === w.ip);
      if (twin) leave(s.job, 'its miner sends shares under another name'); else tryIt(w.name, w, s.job, ctx);
    }
  }

  // ── what a miner says of itself, once a minute ─────────────────────────────
  function readings({ workers, records, limits }) {
    const hot = [], cool = [], weak = [], fans = [], t = now();
    for (const [name, rec] of Object.entries(records || {})) {
      const live = rec && rec.live, w = workers && workers[name], when = Number(rec && rec.lastCheckedAt) || 0;
      if (!live || !w || rec.error || when < started) continue;
      const s = of(name); if (when <= s.readAt) continue;
      s.readAt = when;
      if (live.uptimeSec != null && live.uptimeSec < 300) { s.last = []; continue; }      // still warming up
      const temp = Number(live.tempC), hr = Number(live.hashrateReported) || 0, limit = limits.of(name);
      if (temp > 0) {
        s.hot = temp >= limit ? s.hot + 1 : 0; s.cool = temp <= limit - COOLER_BY ? s.cool + 1 : 0;
        if (!s.isHot && s.hot >= READS && t - s.hotSaid >= AGAIN_MS) { s.isHot = true; s.hotSaid = t; hot.push({ name, tempC: Math.round(temp), limitC: limit, fanPct: live.fanPct == null ? null : Math.round(live.fanPct), hashrate: hr }); }
        if (s.isHot && s.cool >= READS) { s.isHot = false; cool.push({ name, tempC: Math.round(temp), cooled: true }); }
      }
      if (Number(live.fanRpm) > 0) { s.fanSeen = true; s.fanOff = 0; s.fanSaid = false; } else if (live.fanRpm !== 0 || live.fanPct === 0) s.fanOff = 0;      // no word of it, or told to rest (a cool miner may do that)
      else if (s.fanSeen && hr > 0) { s.fanOff++; if (s.fanOff >= FAN_READS && !s.fanSaid) { s.fanSaid = true; fans.push({ name, tempC: temp > 0 ? Math.round(temp) : null }); } }
      if (live.frequencyMhz && s.freq && Math.abs(live.frequencyMhz / s.freq - 1) > 0.04) { s.base = null; s.seen = 0; s.last = []; s.low = false; }      // set to another speed: learnt again
      if (live.frequencyMhz) s.freq = live.frequencyMhz;
      if (!(hr > 0)) continue;
      s.last = [...s.last, hr].slice(-MEAN); if (s.last.length < MEAN) continue;
      const mean = s.last.reduce((a, b) => a + b, 0) / MEAN;
      if (s.base && s.seen >= LEARN && !s.low && mean < s.base * LOW) { s.low = true; weak.push({ name, hashrate: mean, usual: s.base }); }
      if (s.low && mean > s.base * WELL) s.low = false;
      if (s.base && mean < s.base * SAME) {      // less than usual is not learnt, or "usually" would sink along with it; but a day of it is what is usual now
        s.offAt = s.offAt || t; if (t - s.offAt > DAY) { s.low = false; s.base = null; s.seen = 0; s.offAt = 0; } continue;
      }
      s.offAt = 0;
      s.base = s.base ? s.base + (mean - s.base) / Math.min(++s.seen, 360) : mean; if (s.seen === 0) s.seen = 1;
    }
    if (hot.length) say('miner_hot', { workers: hot });
    if (cool.length) say('miner_hot', { workers: cool });
    if (weak.length) say('miner_half', { workers: weak });
    if (fans.length) say('miner_fan', { workers: fans });
  }

  return {
    check(ctx) {
      steady();
      for (const name of [...at.keys()]) if (!ctx.workers || !ctx.workers[name]) at.delete(name);
      readings(ctx); hangs(ctx); wakes(ctx.workers, ctx.records); settle(ctx.workers);
    },
    // Its owner did something to it from here: hands off for a while, and what it usually does is learnt again. off: its power was off for that
    hands(name, off = false) { const s = of(name); s.hands = now(); if (off) s.wakeAt = now(); s.job = null; s.base = null; s.seen = 0; s.last = []; s.low = false; },
    // For the worker alerts (webhooks.js): 'hold' while it is being looked after, 'told' once it was said here
    quiet(name) { const j = at.get(name) && at.get(name).job; return !j ? null : j.told ? 'told' : j.phase === 'left' || j.phase === 'stuck' ? null : 'hold'; },
    // For the dashboard: what is going on, and what was done
    view(names) {
      const doing = {}; for (const [name, s] of at) if (s.job && s.job.phase !== 'left' && (!names || names[name])) doing[name] = { phase: s.job.phase, tries: s.job.tries, ...(s.job.cuts ? { cuts: s.job.cuts } : null), ...(s.job.hashing ? { hashing: true } : null) };
      const shown = past.filter((h) => (h.ok != null || under(h)) && now() - h.at < WEEK), hangs = {}; for (const h of shown) if (!hangs[h.name]) hangs[h.name] = hung(h.name);
      return { doing, hangs, past: shown.map((h) => ({ name: h.name, at: h.at, ok: h.ok, tookMs: h.tookMs ?? null, ...(h.how ? { how: h.how } : null) })) };
    },
    history: () => past,
    // 3.9.68: it got another name on its own page. What it did stays with it
    renamed(from, to) { if (past.some((h) => h.name === from)) { past = past.map((h) => (h.name === from ? { ...h, name: to } : h)); changed++; } },
    get changed() { return changed; },
  };
}

// The limit above which a miner is too hot: its own, else everybody's (Settings, Miners)
const limitsOf = (cfg) => ({ of: (name) => { const o = cfg.tempOverrides && cfg.tempOverrides[name], all = cfg.tempLimits; return Number(o && o.red) || Number(all && all.red) || HOT_C; } });

// What the pool is like (state: server.js). While its node is gone or behind, and for a quarter of an hour after, a silent
// miner is not the miner's fault. 3.9.71: a node that was gone altogether didn't count: somebody with a single miner would
// have had it started again three times, and then its power cut
const poolOf = (st, now = Date.now()) => ({ stale: !!(st.pool && st.pool.stale), runtimeSec: st.pool ? st.pool.runtimeSec : null,
  synced: !!st.sync && !st.sync.warn && !st.nodeFailingSince && !(now - (st.nodeBackAt || 0) < GRACE_MS) });

module.exports = { createMinerCare, cleanCare, mines, canRestart, isTna, isLan, limitsOf, poolOf, HOT_C };
