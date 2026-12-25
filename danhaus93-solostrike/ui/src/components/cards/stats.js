// The numbers behind the cards of 3.9.37 (components/cards/): plain functions of what
// the API sends, nothing here touches the page. tests/ui/test_cards.mjs checks them.

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const median = (l) => { if (!l.length) return 0; const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const DIP = 0.75, BURST = 1.6;                  // under three quarters of what is usual around then; far over it (a rental)

// The averages, 1M to 7D, as Firepower has them: from the dashboard's own record of the hashrate.
// The pool's own ones start over when it does, so after an update "7D" was the last few minutes
// (4.99 TH/s here and 571 TH/s on Firepower: Gavin's two pictures, Dec 24). They fill in for
// what the record does not have yet.
export function windowsOf(hashrate, pool) {
  const own = (hashrate && hashrate.averages) || {}, theirs = (pool && pool.hashrateWindows) || {}, out = {};
  for (const [k, from] of [['hr1m', 'hr1m'], ['hr5m', 'hr5m'], ['hr15m', 'hr15m'], ['hr1h', 'hr1h'], ['hr6h', 'hr6h'], ['hr1d', 'hr24h'], ['hr7d', 'hr7d']]) out[k] = own[from] > 0 ? own[from] : theirs[k] || 0;
  return out;
}

// ── the averages, 1M to 7D ───────────────────────────────────────────────────────────
// what the pool usually makes: the middle one of its week's minutes, so that neither a
// rental nor an outage of a few days changes it
export function usualHr(week) {
  const l = Array.isArray(week) ? week : [], by = Math.max(1, Math.floor(l.length / 400)), some = [];
  for (let i = l.length - 1; i >= 0; i -= by) if (l[i] && l[i].hr > 0) some.push(l[i].hr);
  return some.length < 10 ? 0 : median(some);
}
// How long each average's bar is, → { pct, over, says }. They were all measured by the
// largest: a day after a hashrate rental, 24H and 7D filled the card and what was mined at
// home was a row of empty bars. Where three or more of them are together, at what is usual
// here, and the next is four times as large, those are drawn to scale, two thirds of the way
// at most, and the larger ones run off the end (over: drawn broken). refs: what else belongs
// on the scale (now, the peak). says: how much of the largest on the scale it is, or how
// many times that
export function barScale(values, { usual = 0, refs = [] } = {}) {
  const s = values.filter((v) => v > 0).sort((a, b) => a - b);
  let i = 2; while (i < s.length - 1 && s[i + 1] < 4 * s[i]) i++;
  const split = i < s.length - 1 && usual > 0 && s[i] >= 0.4 * usual, top = split ? s[i] : s[s.length - 1] || 0, cap = split ? top : Infinity;
  const full = Math.max(top, ...refs.filter((v) => v > 0 && v < 4 * cap)) || 1, reach = split ? 68 : 100;
  return (v) => {
    if (!(v > 0)) return { pct: 0, over: false, says: '0%' };
    if (v > cap) { const t = v / top; return { pct: 100, over: true, says: `${t < 9.5 ? +t.toFixed(1) : Math.round(t)}×` }; }
    return { pct: Math.max(2.5, Math.min(reach, (v / full) * reach)), over: false, says: `${Math.round((v / top) * 100)}%` };
  };
}

// ── the hashrate's week ──────────────────────────────────────────────────────────────
// Seven rows of 24 hours, the last one today, in the reader's own time zone. Each hour:
// { at, v (its mean), q (against what was usual in the half day around it), dip, burst,
// now }, or null without data. best, low: the hours with most and least, whole ones only.
export function weekMap(week, now = Date.now()) {
  const pts = (Array.isArray(week) ? week : []).filter((p) => p && p.ts > 0 && Number.isFinite(p.hr) && p.ts <= now + MIN);
  const first = new Date(now); first.setHours(0, 0, 0, 0); first.setDate(first.getDate() - 6);
  const rows = Array.from({ length: 7 }, (_, r) => { const d = new Date(first); d.setDate(d.getDate() + r); return { day: d.getTime(), hours: Array(24).fill(null) }; });
  const starts = rows.map((r) => r.day), sum = new Map();
  for (const p of pts) {
    if (p.ts < starts[0]) continue;
    let r = 6; while (r > 0 && p.ts < starts[r]) r--;
    const h = new Date(p.ts).getHours(), k = r * 24 + h, c = sum.get(k) || { s: 0, n: 0, from: p.ts, to: p.ts };
    c.s += p.hr; c.n++; c.to = p.ts; sum.set(k, c);
  }
  const keys = [...sum.keys()].sort((a, b) => a - b), mean = new Map(keys.map((k) => [k, sum.get(k).s / sum.get(k).n]));
  const nowKey = 6 * 24 + new Date(now).getHours(), base = new Map();
  for (const k of keys) base.set(k, median(keys.filter((j) => Math.abs(j - k) <= 12).map((j) => mean.get(j))));
  let best = null, low = null;
  for (const k of keys) {
    const v = mean.get(k), b = base.get(k) || 0, q = b > 0 ? v / b : 1, c = sum.get(k);
    const d = new Date(starts[Math.floor(k / 24)]); d.setHours(k % 24);
    const cell = { at: d.getTime(), v, q, dip: q < DIP, burst: q > BURST, now: k === nowKey };
    rows[Math.floor(k / 24)].hours[k % 24] = cell;
    if (cell.now || c.to - c.from < 40 * MIN) continue;
    if (!best || v > best.v) best = cell;
    if (!low || v < low.v) low = cell;
  }
  return { rows, best, low, hours: keys.length, base: (ts) => { const t = new Date(ts); let r = 6; while (r > 0 && ts < starts[r]) r--; return base.get(r * 24 + t.getHours()) || 0; } };
}
// how bright an hour's square is: 0 well under the usual, 1 well over it
export const heat = (q) => clamp((q - 0.86) / 0.26);

// The stretches of ten minutes or more under three quarters of the usual hashrate, the
// newest first: { from, to, low, open, who }. who: the miners that were off then.
export function hashDips(week, outages, map, now = Date.now(), max = 6) {
  const pts = (Array.isArray(week) ? week : []).filter((p) => p && p.ts > 0 && Number.isFinite(p.hr)), out = [];
  if (pts.length < 10) return out;
  const step = median(pts.slice(-60).slice(1).map((p, i, a) => (i ? p.ts - a[i - 1].ts : MIN))) || MIN, half = step < 3 * MIN ? 2 : 0;
  let cur = null;
  const close = () => { if (cur && cur.to - cur.from >= 10 * MIN - step / 2) out.push(cur); cur = null; };
  for (let i = 0; i < pts.length; i++) {
    const a = Math.max(0, i - half), b = Math.min(pts.length, i + half + 1);
    let v = 0; for (let j = a; j < b; j++) v += pts[j].hr; v /= b - a;
    const p = pts[i], usual = map.base(p.ts);
    if (cur && p.ts - cur.to > 10 * MIN + step) close();
    if (usual > 0 && v < usual * DIP) {
      if (!cur) cur = { from: p.ts, to: p.ts + step, low: v };
      cur.to = p.ts + step; cur.low = Math.min(cur.low, v);
    }
  }
  close();
  const last = pts[pts.length - 1].ts;
  return out.map((d) => {
    const who = [...new Set((outages || []).filter((o) => o && o.from < d.to + 5 * MIN && (o.to == null ? now : o.to) > d.from - 5 * MIN).map((o) => o.w))];
    return { ...d, to: Math.min(d.to, now), open: d.to >= last && now - last < 5 * MIN, who };
  }).reverse().slice(0, max);
}

// Of the last 24 hours: how even the hashrate was, 0..100, and how far it swings. The hours
// of a rental (four times what is usual here, and more) say nothing of the miners at home
export function steadiness(history, usual = 0) {
  const all = (Array.isArray(history) ? history : []).map((p) => p && p.hr).filter(Number.isFinite), home = usual > 0 ? all.filter((x) => x < 4 * usual) : all, v = home.length > 9 ? home : all;
  if (v.length < 2) return null;
  const mean = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
  return { pct: mean > 0 ? clamp((1 - sd / mean) * 100, 0, 100) : 0, sd, mean };
}

// ── shares ───────────────────────────────────────────────────────────────────────────
// a day of shares a second, as `n` bars of shares a minute
export function shareBars(history, n = 72, now = Date.now()) {
  const out = Array.from({ length: n }, () => null), w = DAY / n, acc = out.map(() => [0, 0]);
  for (const p of Array.isArray(history) ? history : []) {
    const i = n - 1 - Math.floor((now - p.ts) / w);
    if (i >= 0 && i < n && Number.isFinite(p.sps)) { acc[i][0] += p.sps; acc[i][1]++; }
  }
  return acc.map(([s, c]) => (c ? (s / c) * 60 : null));
}
// What was refused and why: { pct of all shares, list: [{ name, n, pct }] }, the most first
export function refused(shares) {
  const s = shares || {}, ok = s.acceptedCount || 0, no = (s.rejectedCount || 0) + (s.stale || 0), all = ok + no;
  const R = Object.entries(s.rejectReasons || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]), t = R.reduce((a, [, n]) => a + n, 0);
  return { pct: all > 0 ? (no / all) * 100 : null, list: R.map(([name, n]) => ({ name, n, pct: (n / t) * 100 })) };
}
// as many digits as it takes to not read as nothing
// (never 1.5e-8%, and no row of zeros nobody counts: under a millionth of a percent it says so)
export const smallPct = (p) => (p == null ? '—' : !(p > 0) ? '0' : p < 1e-6 ? '<0.000001' : p >= 10 ? p.toFixed(1) : p >= 0.1 ? p.toFixed(2) : p >= 0.001 ? p.toFixed(3) : p.toFixed(Math.min(6, 1 - Math.floor(Math.log10(p))))) + (p == null ? '' : '%');

// ── each miner's day ─────────────────────────────────────────────────────────────────
// slots: 96 quarter hours, the last one now: true on, false off, null not known yet.
// offMs: how long it was off, back: when it came back last, since: off since then (it is
// off now), known: whether there is a whole day to speak of.
export function minerDay(w, outages, now = Date.now()) {
  const H = (Array.isArray(w && w.statusHistory) ? w.statusHistory : []).filter((e) => e && e.ts > now - DAY), Q = 15 * MIN, slots = Array(96).fill(null);
  for (const e of H) { const i = 95 - Math.floor((now - e.ts) / Q); if (i >= 0 && i < 96) slots[i] = e.status === 'online'; }
  // a sample now and then falls just outside its quarter: the one before it speaks for it
  for (let i = 1; i < 96; i++) if (slots[i] === null && slots[i - 1] !== null && (i > 94 || slots.slice(i, i + 2).some((x) => x !== null))) slots[i] = slots[i - 1];
  const mine = (outages || []).filter((o) => o && w && o.w === w.name && (o.to == null || o.to > now - DAY));
  for (const o of mine) for (let i = 0; i < 96; i++) { const a = now - (96 - i) * Q, b = a + Q; if (Math.min(b, o.to == null ? now : o.to) - Math.max(a, o.from) >= Q / 2) slots[i] = false; }
  let offMs = mine.reduce((a, o) => a + ((o.to == null ? now : o.to) - Math.max(o.from, now - DAY)), 0);
  if (!mine.length) offMs = slots.filter((s) => s === false).length * Q;
  const open = mine.find((o) => o.to == null), done = mine.filter((o) => o.to != null).sort((a, b) => b.to - a.to)[0], isOff = !!w && w.status === 'offline';
  if (slots[95] !== null || isOff) slots[95] = !isOff;
  let back = done ? done.to : null;
  if (!back && offMs && !isOff) { const i = slots.lastIndexOf(false); back = i >= 0 ? now - (95 - i) * Q : null; }
  return { slots, offMs, back: isOff ? null : back, since: isOff ? (open ? open.from : (w && w.lastSeen) || null) : null, known: slots.filter((s) => s !== null).length };
}
// the crew's: the share of the known day that its miners were on
export function crewOnline(days) {
  const all = days.reduce((a, d) => a + d.known, 0) * 15 * MIN, off = days.reduce((a, d) => a + Math.min(d.offMs, d.known * 15 * MIN), 0);
  return all > 0 ? clamp((1 - off / all) * 100, 0, 100) : null;
}

// ── near strikes ─────────────────────────────────────────────────────────────────────
// Where a difficulty stands in the column, 0 at the bottom, 1 where a block is, by its
// number of digits; ticks: the round ones in between.
export function strikeScale(netDiff, lowest) {
  const top = Math.log10(Math.max(1e3, netDiff || 1)), bot = Math.min(6, Math.floor(Math.log10(Math.max(1, lowest || 1e6))), top - 3);
  const ticks = [];
  for (let e = Math.ceil(bot / 3) * 3; e < top - 0.15; e += 3) ticks.push(10 ** e);
  return { at: (d) => clamp((Math.log10(Math.max(1, d)) - bot) / (top - bot)), ticks };
}
// labels beside the column, each as near its level as the one above lets it, none closer than `gap`
export function spread(levels, top, bottom, gap) {
  const y = levels.slice();
  for (let i = 0; i < y.length; i++) y[i] = Math.max(y[i], i ? y[i - 1] + gap : top);
  for (let i = y.length - 1; i >= 0; i--) y[i] = Math.min(y[i], i === y.length - 1 ? bottom : y[i + 1] - gap);
  return y;
}
// the best share's last 48 hours: [{ t, d }] thinned, and when it last rose
export function bestSteps(trend, history) {
  const ok = (l) => (Array.isArray(l) ? l : []).filter((p) => p && p.best > 0 && p.ts > 0), T = ok(trend), H = ok(history), end = T.length ? T[T.length - 1].ts : 0;
  const s = T.length > 1 ? [...T, ...H.filter((p) => p.ts > end)] : H, out = [];       // the day is kept up to date on an open page, the two days are not
  let rose = null;
  s.forEach((p, i) => {
    const up = i && p.best > s[i - 1].best * 1.0005, down = i && p.best < s[i - 1].best;
    if (!i || up || down || i === s.length - 1) { if (i && (up || down)) out.push({ t: p.ts, d: s[i - 1].best }); out.push({ t: p.ts, d: p.best, up: !!up }); }
    if (up) rose = p.ts;
  });
  return { pts: out, rose };
}

// ── the network ──────────────────────────────────────────────────────────────────────
// how many blocks' worth is waiting: BTC by a megabyte of virtual size (about what one
// holds), BCH by its 32 MB
export const waiting = (bytes, cash) => (bytes > 0 ? bytes / (cash ? 32e6 : 1.55e6) : 0);

// ── difficulty ───────────────────────────────────────────────────────────────────────
// [{ t, chg }], the oldest first: how much every epoch's difficulty moved from the one before
export function epochChanges(history, max = 12) {
  const h = (Array.isArray(history) ? history : []).filter((e) => e && e.d > 0 && e.t > 0);
  return h.slice(1).map((e, i) => ({ t: e.t, h: e.h, chg: (e.d / h[i].d - 1) * 100 })).slice(-max);
}

// ── power ────────────────────────────────────────────────────────────────────────────
// Of the miners that report their watts: each one's joules a terahash, the least first,
// and the crew's: all the watts over all the terahash (until 3.9.36 the card gave the
// plain mean, where a Bitaxe counted as much as an S19).
export function fleetPower(workers, price) {
  const list = (Array.isArray(workers) ? workers : []).map((w) => {
    const L = (w && w.live) || {}, W = L.powerW > 0 ? L.powerW : null, th = (w && w.hashrate > 0 ? w.hashrate : 0) / 1e12;
    const j = L.efficiencyJTH > 0 ? L.efficiencyJTH : W && th > 0 ? W / th : null;
    return { w, watts: W, th, j };
  }).filter((r) => r.w && r.w.status !== 'offline' && (r.watts || r.j)).sort((a, b) => (a.j ?? 1e9) - (b.j ?? 1e9));
  const both = list.filter((r) => r.watts && r.th > 0), watts = list.reduce((a, r) => a + (r.watts || 0), 0);
  const th = both.reduce((a, r) => a + r.th, 0), kwh = (watts * 24) / 1000;
  return { list, watts, kwh, jth: th > 0 ? both.reduce((a, r) => a + r.watts, 0) / th : list.length && list[0].j ? list.reduce((a, r) => a + (r.j || 0), 0) / list.filter((r) => r.j).length : null,
           cost: price > 0 && watts > 0 ? kwh * price : null };
}

// ── the crew ─────────────────────────────────────────────────────────────────────────
export function crewTotals(workers) {
  const on = (Array.isArray(workers) ? workers : []).filter((w) => w && w.status !== 'offline'), T = on.map((w) => [w.live && w.live.tempC, w]).filter(([t]) => t > 0).sort((a, b) => b[0] - a[0]);
  return { on: on.length, hr: on.reduce((a, w) => a + (w.hashrate || 0), 0), watts: on.reduce((a, w) => a + ((w.live && w.live.powerW) || 0), 0),
           temp: T.length ? T.reduce((a, [t]) => a + t, 0) / T.length : null, hot: T.length ? { t: T[0][0], w: T[0][1] } : null };
}
