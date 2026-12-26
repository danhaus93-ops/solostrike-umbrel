// week-report.js (3.9.51): the week in one message, on Sundays at 6 pm where its owner lives.
//
// The pool's container runs on UTC and does not know where that is: the dashboard tells it its time
// zone and the money it shows (POST /api/config { home }). A report covers Monday to that evening. One
// that could not be sent then, because the app was off, comes by Monday noon.
//
//   createSchedule().due(now, zone)   the Sunday a report is due for, once
//   makeReport(state, …)              its numbers; webhooks.js puts them into words
//
// The work comes from the hashrate chart's week (a point a minute), the best share and the luck from
// week-luck.js, whose week runs from Monday to Monday, 0:00 UTC: a few hours apart at most.
'use strict';
const { kindByName } = require('./rentals');

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, AT = 18, LATEST = 12;

function zoneOf(z) {
  if (typeof z !== 'string' || !/^[A-Za-z][A-Za-z0-9_+\-/]{0,63}$/.test(z)) return null;
  try { return new Intl.DateTimeFormat('en-US', { timeZone: z }).resolvedOptions().timeZone; } catch (_) { return null; }
}
const clocks = new Map();
// the time on the wall there: { y, m, d, h, mi, s, wd (0: Sunday) }
function local(t, zone) {
  if (!clocks.has(zone)) clocks.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
  const p = Object.fromEntries(clocks.get(zone).formatToParts(new Date(t)).map((x) => [x.type, Number(x.value)]));
  return { y: p.year, m: p.month, d: p.day, h: p.hour, mi: p.minute, s: p.second, wd: new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay() };
}
// midnight there, `back` days before the day of t
function midnight(t, zone, back = 0) {
  const now = local(t, zone), want = Date.UTC(now.y, now.m - 1, now.d - back); let at = want;
  for (let i = 0; i < 3; i++) { const p = local(at, zone), off = want - Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s); if (!off) break; at += off; }
  return at;
}
const iso = (t, zone) => { const p = local(t, zone); return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; };

// midnight there on the Monday of the week that t is in
const monday = (t, zone) => midnight(t, zone, (local(t, zone).wd + 6) % 7);

function createSchedule({ last = null } = {}) {
  return {
    // → { day: '2026-12-27', until } or null; asked again and again, it says so once
    due(now, zone) {
      const p = local(now, zone); let day = null, until = now;
      if (p.wd === 0 && p.h >= AT) day = iso(now, zone);
      else if (p.wd === 1 && p.h < LATEST) { until = midnight(now, zone); day = iso(until - HOUR, zone); }
      if (!day || (last && last >= day)) return null;
      last = day; return { day, until };
    },
    get last() { return last; },
  };
}

const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);

// luck: the pool's week (week-luck.js: { b, k, at, who }), place: { no, of } on Pulse; powerOf(worker) -> watts;
// trophies: what was reached ({ id: { at, early } }); care: what miner-care.js did; price: of a kWh, in `currency`
function makeReport(state, { now = Date.now(), until = now, zone = 'UTC', luck = null, place = null, powerOf = () => 0, trophies = {}, care = [], price = null, currency = null } = {}) {
  const wd = local(until - 1, zone).wd, back = (wd + 6) % 7, days = [];
  for (let i = 0; i < 7; i++) { const from = midnight(until - 1, zone, back - i), to = midnight(until - 1, zone, back - i - 1); days.push({ from, to, date: iso(from, zone), day: local(from, zone).d, work: 0, best: null }); }
  const from = days[0].from, points = (Array.isArray(state.hashrate && state.hashrate.week) ? state.hashrate.week : []).filter((x) => x && x.ts >= from && x.ts < until && Number.isFinite(x.hr));
  points.forEach((x, i) => {
    const secs = i + 1 < points.length ? Math.min(120, Math.max(0, (points[i + 1].ts - x.ts) / 1000)) : 60, d = days.find((y) => x.ts >= y.from && x.ts < y.to); if (d) d.work += x.hr * secs;
  });
  const work = days.reduce((n, d) => n + d.work, 0); if (!(work > 0)) return null;
  const since = Math.max(from, points[0].ts - MIN), within = (t) => t >= from && t < until;

  const best = luck && num(luck.b) ? { d: num(luck.b), at: num(luck.at) || null, who: luck.who || null } : null;
  if (best && best.at) { const d = days.find((x) => best.at >= x.from && best.at < x.to); if (d) d.best = best.d; else best.at = null; }

  // the miners: a rental comes and goes, that is not one that was off
  const rented = new Set((Array.isArray(state.rentals) ? state.rentals : []).map((r) => r && r.name)), counters = state.shareCounters || {};
  const crew = Object.values(state.workers || {}).filter((w) => w && w.name && !rented.has(w.name) && !kindByName(w.name));
  let watts = 0;
  const uptime = crew.map((w) => {
    const first = num(counters[w.name] && counters[w.name].firstSeen), start = Math.max(since, first), span = until - start; if (span < HOUR) return null;
    const off = (Array.isArray(state.outages) ? state.outages : []).filter((o) => o && o.w === w.name).reduce((n, o) => n + Math.max(0, Math.min(until, o.to === null ? until : o.to) - Math.max(start, o.from)), 0);
    const on = Math.max(0, 1 - off / span); watts += num(powerOf(w)) * on * (span / HOUR); return { name: w.name, pct: Math.round(1000 * on) / 10 };
  }).filter(Boolean).sort((a, b) => a.pct - b.pct);
  const kwh = watts / 1000;

  const fixed = new Map(); for (const c of care) if (c && c.name && c.ok && within(c.at)) fixed.set(c.name, (fixed.get(c.name) || 0) + 1);
  return {
    from: days[0].date, to: iso(until - 1, zone), zone, days: days.map(({ date, day, work: w, best: b }) => ({ date, day, work: Math.round(w), best: b })), work: Math.round(work), average: work / Math.max(60, (until - since) / 1000),
    best, difficulty: num(state.network && state.network.difficulty) || null, luck: luck && num(luck.k) ? { x: +(num(luck.b) / num(luck.k)).toFixed(2), ...(place || null) } : null,
    uptime, power: kwh > 0.05 ? { kwh: +kwh.toFixed(1), ...(num(price) && currency ? { cost: +(kwh * num(price)).toFixed(2), currency } : null) } : null,
    fixed: [...fixed].map(([name, n]) => ({ name, n })), trophies: Object.entries(trophies || {}).filter(([, g]) => g && !g.early && within(num(g.at))).map(([id]) => id),
    blocks: (Array.isArray(state.blocks) ? state.blocks : []).filter((b) => b && !b.external && b.state !== 'orphaned' && within(num(b.ts || b.timestamp))).map((b) => ({ height: num(b.height) || null })),
  };
}

module.exports = { zoneOf, local, midnight, monday, createSchedule, makeReport };
