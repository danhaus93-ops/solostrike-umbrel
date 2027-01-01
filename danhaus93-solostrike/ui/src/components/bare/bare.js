// The numbers of the BareBones theme (BareBones.jsx): plain functions of what the API sends, nothing here touches the page.
// tests/ui/test_bare.mjs checks them.
const DAY = 86400e3, num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// A difficulty, as the old page wrote it: "2.41G", "528G"
export function diffSays(n) {
  n = num(n);
  for (const [v, s] of [[1e18, 'E'], [1e15, 'P'], [1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'K']]) if (n >= v) return (n / v).toFixed(n / v >= 100 ? 0 : 2) + s;
  return n.toFixed(0);
}
// How near the best share came to a block, in percent: as the old page wrote it, with as many digits as it takes
export function closeness(best, need) {
  const p = num(need) > 0 && num(best) > 0 ? (num(best) / num(need)) * 100 : 0;
  return `${p >= 1 ? p.toFixed(1) : p >= 0.01 ? p.toFixed(3) : p > 0 ? p.toFixed(Math.min(12, Math.max(4, 1 - Math.floor(Math.log10(p))))) : '0'}%`;
}
// The work since the last block against what one takes on average
export const effort = (work, need) => (num(need) > 0 ? (Math.max(0, num(work)) / num(need)) * 100 : 0);
export const effortSays = (p) => `${p >= 100 ? p.toFixed(0) : p >= 1 || !p ? p.toFixed(1) : p.toFixed(3)}%`;
// green while it is good luck, gold, and red from two and a half times the average on
export const effortTone = (p) => (p < 100 ? 'var(--bb-mint)' : p < 250 ? 'var(--bb-gold)' : 'var(--bb-red)');

// From its week's average to the last minute, as the points of a small line; null when there is nothing to draw
export function sparkPoints(w, width = 46, height = 19) {
  const v = [w && w.hashrate7d, w && w.hashrate24h, w && w.hashrate1h, w && w.hashrate5m, w && w.hashrate1m].map(num), max = Math.max(...v);
  return max > 0 ? v.map((x, i) => `${4 + i * ((width - 6) / 4)},${(height - 2 - Math.max(1, (x / max) * (height - 6))).toFixed(1)}`).join(' ') : null;
}

// How long a miner has been on: since it came back last. The record of that goes back seven days (api/src/card-records.js),
// so of one that was never off in it nothing more is said than that (more). → { ms, more }, or null
export function onFor(w, outages, now = Date.now()) {
  if (!w || w.status === 'offline') return null;
  const back = (Array.isArray(outages) ? outages : []).filter((o) => o && o.w === w.name && o.to > 0).reduce((a, o) => Math.max(a, o.to), 0);
  const first = num(w.shareEvents && w.shareEvents.firstSeen), since = back || first; if (!(since > 0) || since > now) return null;
  const ms = now - since; return ms >= 7 * DAY ? { ms: 7 * DAY, more: true } : { ms, more: false };
}

// How many payout addresses the miners that are on use
const ADDRESS = /^(?:[a-z]+:)?[a-zA-Z0-9]{25,108}$/;
export const addresses = (workers) => new Set((workers || []).filter((w) => w && w.status !== 'offline').map((w) => String(w.name).split(/[._]/)[0]).filter((a) => ADDRESS.test(a)).map((a) => a.replace(/^[a-z]+:/, ''))).size;

// What the electricity costs: typed watts, or what the miners report themselves. days: how long a block takes on average
export function electricity({ price, typed, measured, days }) {
  const watts = num(typed) > 0 ? num(typed) : num(measured), day = (watts / 1000) * 24 * num(price);
  return { watts, day, week: day * 7, month: day * 30.44, block: day > 0 && num(days) > 0 ? day * num(days) : 0 };
}

// "Bitcoin Cash Node", "29.1.0(EB32.0)" → "Bitcoin Cash Node 29.1.0": which version, not how large a block may be
export const nodeSays = ({ name, version } = {}) => [name, String(version || '').replace(/\(.*$/, '')].filter(Boolean).join(' ');

// "00000000…1137d5"
export const shortHash = (h) => (/^[0-9a-f]{64}$/i.test(String(h || '')) ? `${String(h).slice(0, 8)}…${String(h).slice(-6)}` : '');
