// Strike Velocity's scale and colors (3.9.27), apart from the drawing so the
// tests can check them on their own (tests/ui/test_strike_velocity.mjs).

// The scale follows the usual bars, not one burst. A miner that connects or
// reconnects starts at the pool's low starting difficulty and sends a minute
// of easy shares, often tens of times its usual rate, until its difficulty
// catches up, and a pool restart (an app update) reconnects every miner at
// once. Scaled to that one bar, every other minute lay flat along the bottom
// (Gavin, 2026-12-20). So the top is the tallest bar, but no higher than the
// larger of three times the median and the 90th percentile of the bars shown:
// a burst reaches the top, capped, and its tooltip still gives its rate. A
// real change in rate (a miner added) moves the median and the percentile,
// and the scale follows it.
//
// 3.9.74: and whatever lasts is no burst. A rental of 9 PH/s had eight of its
// minutes cut off at the top, the tallest tenth of all bars, and Gavin asked:
// "Why are the yellow bars topped out?" Now the scale has room for the highest
// rate that held for four of seven bars in a row, and half as much again.
const nums = (values) => (Array.isArray(values) ? values : []).map((x) => Number(x) || 0);
const middle = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
export function svScale(values) {
  const all = nums(values), v = all.filter((x) => x > 0).sort((a, b) => a - b);
  if (!v.length) return { top: 1, yMax: 1.1, capped: 0 };
  const at = (q) => v[Math.min(v.length - 1, Math.floor(q * (v.length - 1)))];
  let held = 0; for (let i = 0; i + 7 <= all.length; i++) held = Math.max(held, middle(all.slice(i, i + 7)));
  const ceiling = Math.max(at(0.5) * 3, at(0.9), held * 1.5);
  const top = Math.min(v[v.length - 1], ceiling);
  return { top, yMax: top * 1.1, capped: v.filter((x) => x > top).length };
}

// How many shares a second now: the pool's own number, else the newest bar's if that isn't an old one; null while nobody
// knows. Until 3.9.53 the hashrate over 2^32 stood in for it: how many shares that would be at a difficulty of 1, which
// no miner here has. "56994.6 shares/s", over bars of 0.6, in the minute after every restart of the pool.
export function rateNow(sps, history, now = Date.now()) {
  if (Number(sps) > 0) return Number(sps);
  const all = (Array.isArray(history) ? history : []).filter((p) => p && p.ts > 0);
  if (!all.length) return null;
  const last = all[0].ts > all[all.length - 1].ts ? all[0] : all[all.length - 1];
  return now - last.ts < 600e3 ? Math.max(0, Number(last.sps) || 0) : 0;
}
// How it is written, with its unit: a second's shares from one a second on, else a minute's. The computer always had a
// second's: a home pool's half share a second was "0.6", and a Bitaxe alone made "0.0"
export const rateText = (r) => (r == null ? ['—', 'shares/m'] : r >= 1000 ? [`${(r / 1000).toFixed(2)}k`, 'shares/s'] : r >= 1 ? [r.toFixed(1), 'shares/s'] : [(r * 60).toFixed(1), 'shares/m']);

// The bar colors, the legend's dots included. Anomaly has its own color: it
// was the look's accent (--amber), which in the Cash and Matrix looks is the
// very green of a normal bar, and close to Offline's red in four others;
// global.css sets --sv-anomaly in those looks.
export const SV_COLORS = {
  normal: 'var(--sv-normal, var(--green))',      // the Steampunk theme's are brass
  anomaly: 'var(--sv-anomaly, var(--amber))',
  offline: 'var(--red)',
};

// A minute's kind: offline (no shares), an anomaly (above 1.5x or below half
// the usual: a burst, a difficulty change, a partial outage), or normal
export function svKind(v, median) {
  if (!(v > 0)) return 'offline';
  if (!(median > 0)) return 'anomaly';
  if (v > median * 1.5 || v < median * 0.5) return 'anomaly';
  return 'normal';
}
// The usual is the median of the bars around it, ten on each side (3.9.74). It was that of the whole chart, so every single
// minute of a rental was an anomaly, for as long as it ran; now a new rate is the usual one once it has held for ten bars.
export function svKinds(values) {
  const v = nums(values);
  return v.map((x, i) => svKind(x, middle(v.slice(Math.max(0, i - 10), i + 11).filter((y) => y > 0))));
}
