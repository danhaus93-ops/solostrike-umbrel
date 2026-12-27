// trophies.js (3.9.51): what this pool has reached, each with its day. The trophy room (twelve
// trophies Gavin had painted) shows them; here the list is kept.
//
//   pick     the first share             medal    100 days since then
//   bronze   a share of 1 G              lantern  a year since then
//   silver   10 G                        shield   five miners at once (a rental is not one of them)
//   gold     100 G                       crown    Luckiest Striker of a week on Pulse (week-luck.js)
//   grand    1 T (LoneStrike Cash 500 G) target   the first rental
//   bolt     1 ZH of hashes              block    a block of its own
//
// What was reached stays, whatever is reset later. What had been reached before there was a trophy
// room is `early`: it stands there without a word being said, with its day where that can still be
// told (`by`: that day or before it), or without one.
'use strict';
const { kindByName } = require('./rentals');

const G = 1e9, DAY = 86400e3, HASHES = 2 ** 32;
const IDS = ['pick', 'bronze', 'silver', 'gold', 'grand', 'bolt', 'medal', 'lantern', 'shield', 'crown', 'target', 'block'];
const MANY = new Set(['crown', 'block']);                       // these can be won again: n
const ZH = 1e21, CREW = 5, FRESH_MS = 10 * 60e3, GAP_MS = 5 * 60e3;
const steps = (cash) => [['bronze', G], ['silver', 10 * G], ['gold', 100 * G], ['grand', cash ? 500 * G : 1000 * G]];

const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
function sane(got) {
  const out = {};
  for (const id of IDS) {
    const g = got && got[id]; if (!g || typeof g !== 'object') continue;
    out[id] = { at: num(g.at) || null, ...(g.by ? { by: true } : null), ...(g.early ? { early: true } : null), ...(typeof g.who === 'string' && g.who ? { who: g.who.slice(0, 160) } : null), ...(MANY.has(id) ? { n: Math.max(1, Math.round(num(g.n)) || 1) } : null) };
  }
  return out;
}

// What the state says today: when the first share came, the hashes made since, the best share, how
// many miners are on, the rentals and the blocks. sv2: LoneStrike Cash's SV2 hashrate, which its
// engine's own totals leave out (it is added up here, minute by minute).
function facts(state, { sv2 = 0, crowns = null } = {}) {
  const since = (state.pool && state.pool.sinceStart) || {}, counters = Object.entries(state.shareCounters || {}), pulse = state.bestDiffPulse || {};
  const rentals = Array.isArray(state.rentals) ? state.rentals : [], calls = (state.snapshots && state.snapshots.closestCalls) || [];
  const mined = num(since.work) || num(state.shares && state.shares.acceptedCount) || num(pulse.d), seen = counters.map(([, c]) => num(c && c.firstSeen)).filter(Boolean);
  const best = Math.max(num(since.best), num(state.bestshareLifetime), num(state.bestshare), num(pulse.d));
  const rented = new Set(rentals.map((r) => r && r.name)), crew = Object.values(state.workers || {}).filter((w) => w && w.status !== 'offline' && !rented.has(w.name) && !kindByName(w.name)).length;
  const old = counters.filter(([k]) => kindByName(k)).map(([k, c]) => ({ at: num(c && c.firstSeen) || null, who: k })).sort((a, b) => (a.at || Infinity) - (b.at || Infinity))[0];
  const now = rentals.map((r) => ({ at: num(r.since) || null, who: r.name })).sort((a, b) => (a.at || Infinity) - (b.at || Infinity))[0];
  return {
    first: mined ? num(since.since) || (seen.length ? Math.min(...seen) : 0) || Date.now() : 0,
    work: num(since.work) * HASHES, sv2: num(sv2), best,
    // each share that is known with its day, for when a step was reached at the latest
    shares: [...calls.filter(Boolean).map((c) => ({ d: num(c.diff), at: num(c.ts), who: c.workerName })), { d: num(pulse.d), at: num(pulse.ts) * 1000, who: pulse.who || null }].filter((x) => x.d && x.at),
    crew, rental: old || now || null, crowns,
    blocks: (Array.isArray(state.blocks) ? state.blocks : []).filter((b) => b && !b.external && b.state !== 'orphaned').map((b) => ({ at: num(b.ts || b.timestamp) || null, who: b.finder || null })),
  };
}

// onNew(list): [{ id, at, who, n }], what was just reached, together
function createTrophies({ cash = false, saved = null, now = Date.now, onNew = () => {} } = {}) {
  let opened = num(saved && saved.opened), extra = num(saved && saved.sv2), last = 0, changed = 0, seen = { best: 0, work: 0, first: 0, crew: 0 };
  const got = sane(saved && saved.got), STEPS = steps(cash);
  return {
    check(f) {
      const t = now(), start = !opened, fresh = [];
      if (start) { opened = t; changed++; }
      if (last && t > last && t - last < GAP_MS && f.sv2 > 0) extra += f.sv2 * (t - last) / 1000;
      last = t;
      const reach = (id, { at = null, who = null, n = 1, by = false } = {}) => {
        const g = got[id], old = start && !(at && !by && t - at < FRESH_MS);
        if (g && !(MANY.has(id) && n > (g.n || 1))) return;
        got[id] = { at: at || (old ? null : t), ...(by && at ? { by: true } : null), ...(old ? { early: true } : null), ...(who ? { who } : null), ...(MANY.has(id) ? { n } : null) };
        changed++; if (!old) fresh.push({ id, ...got[id] });
      };
      const work = f.work + extra;
      if (f.first) {
        reach('pick', { at: Math.min(f.first, t) });
        if (t - f.first >= 100 * DAY) reach('medal', { at: f.first + 100 * DAY });
        if (t - f.first >= 365 * DAY) reach('lantern', { at: f.first + 365 * DAY });
      }
      for (const [id, d] of STEPS) {
        if (f.best < d || got[id]) continue;
        const known = (f.shares || []).filter((x) => x.d >= d).sort((a, b) => a.at - b.at), just = known.filter((x) => t - x.at < FRESH_MS), one = just.find((x) => x.who) || just[0];
        reach(id, start ? { at: known.length ? known[0].at : null, by: true } : { at: one ? one.at : t, who: one ? one.who : null });
      }
      if (work >= ZH) reach('bolt');
      if (f.crew >= CREW) reach('shield');
      if (f.rental) reach('target', { at: f.rental.at, who: f.rental.who });
      const B = f.blocks || []; if (B.length) reach('block', { n: B.length, ...B.reduce((a, b) => ((b.at || 0) > (a.at || 0) ? b : a), B[0]) });
      const C = f.crowns || []; if (C.length) reach('crown', { n: C.length, at: C[C.length - 1].at });
      seen = { best: f.best, work, first: f.first, crew: f.crew };
      if (fresh.length) { try { onNew(fresh); } catch (_) { /* told next time */ } }
      return fresh;
    },
    // for the dashboard, with what the ones to come are measured by
    view: () => ({ opened, got, now: { ...seen } }),
    save: () => ({ opened, sv2: Math.round(extra), got }),
    get changed() { return changed; },
  };
}

module.exports = { createTrophies, facts, IDS, steps };
