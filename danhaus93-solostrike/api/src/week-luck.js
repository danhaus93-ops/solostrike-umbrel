// week-luck.js (3.9.51): the luck of the week, for the Luckiest Striker race on Pulse.
//
// Luck is the best share of the week over the work done in it (both in difficulty): 1 is what to
// expect, and the chance to get N times that is about 1 in N whoever mines, a Bitaxe or a farm. So
// everybody has the same chance, every week. The week begins on Monday, 0:00 UTC, everywhere.
//
// Whoever stops after a lucky hour would keep its luck while the others' work goes on: only those
// are in the race who mined at least half of the hours the week has had so far (`h`).
//
// A pool sends its week along with its other numbers (network-stats.js), as short as it goes:
//   wl: [week, best, work, hours, last week's best, work, hours]
// and every pool works out the order, and last week's winner, from what the others say. Nothing of
// it can be proven, like the rest of Pulse: numbers that cannot be are left out.
'use strict';

const HOUR = 3600e3, WEEK = 7 * 24 * HOUR, MONDAY = Date.UTC(1970, 0, 5);
const weekOf = (t) => Math.floor((t - MONDAY) / WEEK), weekStart = (w) => MONDAY + w * WEEK;
const MAX_BEST = 1e16, MAX_WORK = 1e18 * WEEK / 1000 / 2 ** 32, MAX_LUCK = 1e6, RACERS = 3, SETTLE_MS = HOUR, MOST = 2000;

const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
const luckOf = (x) => (x && x.k > 0 ? x.b / x.k : 0);
// enough of the week mined to be in the race; at: now, or the end of a week that is over
const enough = (x, at) => !!x && x.k > 0 && x.b > 0 && x.h * 2 >= Math.min(168, Math.max(1, Math.floor((at - weekStart(x.w)) / HOUR)));
const round = (v) => (v >= 1e6 ? Math.round(v) : +v.toFixed(3));

// This pool's own week: { w, b: best share, k: work, h: hours, last: the last of them, at, who: the best one's }.
// share(): every accepted one (its difficulty, how hard it was, when, whose)
function createWeek({ saved = null, now = Date.now } = {}) {
  const fresh = (w) => ({ w, b: 0, k: 0, h: 0, last: -1 });
  const read = (s, w) => (s && s.w === w ? { w, b: num(s.b), k: num(s.k), h: Math.min(168, Math.round(num(s.h))), last: Number.isFinite(s.last) ? s.last : -1, ...(num(s.at) ? { at: num(s.at) } : null), ...(typeof s.who === 'string' && s.who ? { who: s.who.slice(0, 200) } : null) } : null);
  const w0 = weekOf(now());
  let cur = read(saved && saved.cur, w0) || fresh(w0), before = read(saved && saved.before, w0 - 1) || (saved && read(saved.cur, w0 - 1)) || null, sv2 = null;
  const turn = () => { const w = weekOf(now()); if (w > cur.w) { before = w === cur.w + 1 ? cur : null; cur = fresh(w); } };
  const mined = (x, at) => { const h = Math.floor((at - weekStart(x.w)) / HOUR); if (h > x.last && h >= 0 && h < 168) { x.h++; x.last = h; } };
  // LoneStrike Cash: its SV2 pool's part of a week, which its engine counts { w, b, k }
  const whole = (x) => { if (!x) return null; const y = sv2 && [sv2.cur, sv2.before].find((z) => z && z.w === x.w); if (!y) return x; const more = num(y.b) > x.b; return { ...x, k: x.k + num(y.k), ...(more ? { b: num(y.b), at: num(y.at) || undefined, who: typeof y.who === 'string' ? y.who : undefined } : null) }; };
  return {
    share(diff, best, at = now(), who = null) {
      turn(); const x = weekOf(at) === cur.w ? cur : before && weekOf(at) === before.w ? before : null; if (!x || !(diff > 0)) return;
      x.k += diff; if (best > x.b && best <= MAX_BEST) { x.b = best; x.at = at; if (who) x.who = who; else delete x.who; } mined(x, at);
    },
    // once a minute while miners are on: a miner so small that no share comes in an hour mined it all the same
    on() { turn(); mined(cur, now()); },
    engine(v) { sv2 = v && typeof v === 'object' ? v : null; },
    get: () => { turn(); return { cur: whole(cur), before: whole(before) }; },
    forBroadcast() {
      turn(); const c = whole(cur), b = whole(before); if (!(c.k > 0) && !(b && b.k > 0)) return null;
      return [c.w, round(c.b), round(c.k), c.h, ...(b && b.k > 0 ? [round(b.b), round(b.k), b.h] : [])];
    },
    save: () => ({ cur, before }),
  };
}

// What another pool sent, checked: { cur: { w, b, k, h }, before }, or null
function readWeek(raw, now = Date.now()) {
  if (!Array.isArray(raw) || (raw.length !== 4 && raw.length !== 7) || !raw.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) return null;
  const [w, b, k, h, pb, pk, ph] = raw, today = weekOf(now);
  if (!Number.isInteger(w) || Math.abs(w - today) > 1) return null;
  const one = (x) => (Number.isInteger(x.h) && x.h <= 168 && x.b <= MAX_BEST && x.k <= MAX_WORK && luckOf(x) <= MAX_LUCK ? x : null);
  const cur = one({ w, b, k, h }), before = raw.length === 7 ? one({ w: w - 1, b: pb, k: pk, h: ph }) : null;
  return cur || before ? { cur, before } : null;
}

// Last week's winner, from everything heard of that week, kept over a restart
function createChampions({ saved = null, now = Date.now } = {}) {
  let list = new Map(), won = (saved && Array.isArray(saved.won) ? saved.won : []).filter((x) => x && Number.isInteger(x.w) && x.at > 0).slice(-520), changed = 0;
  for (const x of (saved && Array.isArray(saved.list) ? saved.list : [])) if (x && x.id && Number.isInteger(x.w) && x.k > 0) list.set(`${x.w} ${x.id}`, x);
  return {
    // id: the pool's key, 'you' for this one; who: { alias, rf }
    hear(id, who, week) {
      const today = weekOf(now()), known = [week && week.cur, week && week.before].filter((x) => x && x.k > 0 && x.w >= today - 1 && x.w <= today);
      for (const x of known) { const key = `${x.w} ${id}`; if (list.has(key) || list.size < MOST) list.set(key, { id, ...who, w: x.w, b: x.b, k: x.k, h: x.h }); }
      for (const [k, x] of list) if (x.w < today - 1) list.delete(k);
    },
    // the best three of last week, or null while there is nobody to beat. The first hour of a week the others' last
    // word of the old one may still be on its way
    last() {
      const t = now(), w = weekOf(t) - 1, end = weekStart(w + 1), all = [...list.values()].filter((x) => x.w === w && enough(x, end)).sort((a, b) => luckOf(b) - luckOf(a));
      if (all.length < RACERS || t - end < SETTLE_MS) return null;
      if (all[0].id === 'you' && !won.some((x) => x.w === w)) { won = [...won, { w, at: end, luck: +luckOf(all[0]).toFixed(2) }]; changed++; }
      return { w, racers: all.length, top: all.slice(0, 3).map((x) => ({ id: x.id, alias: x.alias || null, rf: x.rf || null, luck: +luckOf(x).toFixed(2), best: x.b })) };
    },
    // where this pool stood in a week, or stands: { no, of }, or null if it is not in that race
    place(w) {
      const t = now(), at = Math.min(t, weekStart(w + 1)), all = [...list.values()].filter((x) => x.w === w && enough(x, at)).sort((a, b) => luckOf(b) - luckOf(a)), i = all.findIndex((x) => x.id === 'you');
      return i >= 0 && all.length >= RACERS ? { no: i + 1, of: all.length } : null;
    },
    won: () => won,
    save: () => ({ won, list: [...list.values()].sort((a, b) => luckOf(b) - luckOf(a)).slice(0, 40) }),
    get changed() { return changed; },
  };
}

module.exports = { createWeek, createChampions, readWeek, enough, luckOf, weekOf, weekStart, RACERS };
