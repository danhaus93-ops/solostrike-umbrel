// The numbers on the rental cards (LoneStrike Cash's Crack the Vault, 3.9.31, and
// LoneStrike's Strike Gold, 3.9.32), worked out from one rental (api/src/rentals.js)
// and the network. No DOM in here: tests/ui/test_vault.mjs and test_mine.mjs run it
// on its own.

const T232 = 4294967296;
const HOUR = 3600, DAY = 86400;

// [number, unit], for a small unit beside a big number
export function withUnit(v, units, digits = 3) {
  if (!(v > 0)) return ['–', ''];
  for (const [m, u] of units) {
    if (v >= m * 0.9995) {
      const q = v / m, d = Math.max(0, digits - String(Math.floor(q + 1e-9)).length);
      return [q >= 1000 ? Math.round(q).toLocaleString('en-US') : q.toFixed(d), u];
    }
  }
  return [v >= 1 ? String(Math.round(v)) : v.toPrecision(2), ''];
}
const SI = [[1e21, 'Z'], [1e18, 'E'], [1e15, 'P'], [1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'K']];
export const diffParts = (d) => withUnit(d, SI);
export const rateParts = (h) => { const [n, u] = withUnit(h, SI); return [n, n === '–' ? '' : u + 'H/s']; };
export const workParts = (w) => { const [n, u] = withUnit(w * T232, SI); return [n, n === '–' ? '' : u + 'H']; };

// A chance (0..1) as a percentage: no more digits than it means
export function pct(p) {
  if (!(p > 0)) return '0%';
  const v = p * 100;
  if (v > 99.9) return '>99.9%';
  if (v >= 99) return v.toFixed(1) + '%';
  if (v >= 10) return Math.round(v) + '%';
  if (v >= 0.995) return v.toFixed(1) + '%';
  if (v >= 0.01) return v.toFixed(2) + '%';
  return '<0.01%';
}
// The chance of at least one block from this much work (in blocks' worth of it)
export const chanceOf = (blocks) => (blocks > 0 ? 1 - Math.exp(-blocks) : 0);

// 1 in how many: "656", "2,538", "15.8K", "1.7M"; null when a percentage says it better
export function short1in(p) {
  if (!(p > 0)) return null;
  const n = 1 / p;
  if (n < 19.5) return null;                                   // over 5%
  for (const [m, u] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M']]) if (n >= m * 0.9995) return (n / m).toFixed(n / m >= 99.95 ? 0 : 1) + u;
  if (n >= 9999.5) return (n / 1e3).toFixed(n >= 99950 ? 0 : 1) + 'K';
  return Math.round(n).toLocaleString('en-US');
}
// A chance both ways: components/rental/Odds.jsx says it the one that reads better
const odds = (p) => ({ oneIn: short1in(p), pct: p > 0 ? pct(p) : '–' });

// How long a block takes at this speed, on average: [number, 'min' | 'hours' |
// 'days' | 'years'], in years from so many days on
export function every(secs, years = 1000) {
  if (!(secs > 0) || !Number.isFinite(secs)) return ['–', ''];
  const f = (v) => (v >= 100 ? Math.round(v).toLocaleString('en-US') : v >= 10 ? String(Math.round(v)) : v.toFixed(1));
  if (secs < 5400) return ['~' + Math.max(1, Math.round(secs / 60)), 'min'];
  if (secs < 48 * HOUR) return ['~' + f(secs / HOUR), 'hours'];
  if (secs < years * DAY) return ['~' + f(secs / DAY), 'days'];
  return ['~' + f(secs / DAY / 365.25), 'years'];
}

export function howLong(ms) {
  const m = Math.max(0, Math.floor(ms / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (d >= 3) return `${d}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m % 60}m`;
  return `${m}m`;
}

// What both cards say. rental: one entry of poolState.rentals; net: the network's
// difficulty; reward: what a block pays now, in coins; price: of one coin
export function rentalStats({ rental, net, reward, price, years, now = Date.now() }) {
  const r = rental, D = net > 0 ? net : 0;
  const perBlock = D * T232;                                   // hashes a block takes, on average
  const hr = r.hashrate > 0 ? r.hashrate : 0;
  const top = (r.vault && r.vault.top) || [];
  const mins = Math.max(r.last - r.since, 0) / 60000;
  const accepted = Number(r.accepted) || 0, rejected = Number(r.rejected) || 0, tries = accepted + rejected, blocks = r.blocks || [];
  const soFar = D ? chanceOf(((r.vault && r.vault.work) || 0) / D) : 0;
  const inHour = D && hr ? chanceOf((hr * HOUR) / perBlock) : 0, inDay = D && hr ? chanceOf((hr * DAY) / perBlock) : 0;
  const pays = D && reward > 0 ? (r.work / D) * reward : 0;    // what this much work earns on average, in BCH
  const perMin = mins >= 1 ? accepted / mins : null;
  const rej = tries > 0 ? rejected / tries : 0;
  return {
    found: blocks.length,
    won: blocks.reduce((a, b) => a + (Number(b.amount) || Number(reward) || 0), 0),
    chances: [odds(soFar), odds(inHour), odds(inDay)],         // of a block: so far, this hour, the next 24 hours
    every: D && hr ? every(perBlock / hr, years) : ['–', ''],
    top: [0, 1, 2].map((i) => diffParts(top[i])),
    ofBlock: D && top[0] ? pct(Math.min(top[0] / D, 1)) : null,
    speed: rateParts(hr), average: r.average > 0 ? rateParts(r.average) : ['–', ''],
    rejected: tries > 0 ? (rej > 0 && rej < 0.001 ? '<0.1%' : (rej * 100).toFixed(1) + '%') : '–',
    rejectLevel: rej < 0.01 ? 'good' : rej < 0.03 ? 'fair' : 'bad',
    tries: accepted.toLocaleString('en-US'),
    perMin: perMin == null ? '–' : perMin >= 10 ? Math.round(perMin).toLocaleString('en-US') : perMin.toFixed(1),
    work: workParts(r.work),
    pays, paysFiat: pays > 0 && price > 0 ? pays * price : null,
    share: r.share > 0 ? (r.share >= 0.995 ? '>99%' : r.share >= 0.1 ? Math.round(r.share * 100) + '%' : (r.share * 100).toFixed(1) + '%') : '–',
    time: howLong(Math.max(now - r.since, 0)),
  };
}

export function money(v, currency) {
  if (!(v > 0)) return null;
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'USD', maximumFractionDigits: v < 10 ? 2 : 0 }).format(v); }
  catch (_) { return '$' + (v < 10 ? v.toFixed(2) : Math.round(v)); }
}
// the worker's own name, without the payout address before it
export const workerOf = (name) => { const s = String(name || '').replace(/ \(SV2\)$/, ''), i = s.indexOf('.'); return i >= 0 ? s.slice(i + 1) : s; };
