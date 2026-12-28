// Wall mode (3.9.51): an old tablet as the pool's own screen. Which pictures there are, how long each stays, when it
// is night. Kept apart from what draws them (components/WallMode.jsx) so the tests can run it.
import { race } from './race.js';
import { fireScale } from './fire-scale.js';

const KEY = 'ls_wall_v1', HOUR = 3600e3;
export const EVERY = [10, 15, 30, 60];
const DEFAULT = { on: false, every: 15, night: true };
export function loadWall() {
  let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch (_) { /* none yet, or broken */ }
  const s = { ...DEFAULT, ...(o && typeof o === 'object' ? o : null) };
  return { on: s.on === true, every: EVERY.includes(s.every) ? s.every : DEFAULT.every, night: s.night !== false };
}
export function saveWall(patch) { const s = { ...loadWall(), ...patch }; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) { /* full, or private */ } return s; }
export const ADDRESS = '#wall';
// opened by its address (…/#wall), as a tablet's Home Screen icon or its start page does it, or on when the page was last open
export const startsOnWall = () => { try { return /^#wall\b/i.test(window.location.hash) || loadWall().on; } catch (_) { return false; } };

// Is this page an older one than the pool would hand out now? By the name of its script, which every build has its own of
export async function newerPage() {
  try {
    const mine = document.querySelector('script[type="module"][src]').getAttribute('src'), html = await (await fetch(`/?wall=${Date.now()}`, { cache: 'no-store' })).text();
    const now = (html.match(/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/) || [])[1]; return !!now && now !== mine;
  } catch (_) { return false; }
}

export const isNight = (d) => d.getHours() >= 22 || d.getHours() < 7;

// How near a share came, from the first one to a block, in powers of ten: 0..1
export const strikeAt = (best, need) => (best > 0 && need > 0 ? Math.max(0.02, Math.min(1, (Math.log10(Math.max(1e6, best)) - 6) / (Math.log10(need) - 6))) : 0);

// The hashrate of the last day as a line: n means of it, 0..1, 1 the highest; null where nothing is known. A steady
// one keeps a little of its up and down: the foot of the picture is not zero then
// usual: what the pool makes otherwise; a rental that is over runs out through the top (3.9.54, fire-scale.js)
//
// 3.9.55: levels far apart, and the high one is still on (a big miner beside a small one, a rental). To scale, the rest
// of the day lay along the bottom edge: "Why is the average line just about gone in wall mode now?" Each level has a
// height of its own then, by its powers of ten, and keeps its ups and downs. There are no numbers on this line
const APART = 4, PART = 0.08;
function levels(all) {
  const runs = []; all.forEach((x, i) => {
    if (!(x > 0)) return; let r = runs[runs.length - 1]; if (!r || x > r.mid * 2 || x < r.mid / 2) runs.push(r = { sum: 0, n: 0, of: [] });
    r.sum += Math.log(x); r.of.push(i); r.mid = Math.exp(r.sum / ++r.n);
  });
  const long = runs.filter((r) => r.n > 2), mids = (long.length ? long : runs).map((r) => r.mid), last = runs[runs.length - 1].mid, lo = Math.min(...mids), hi = Math.max(...mids, last), wide = Math.log(hi / lo) || 1, out = all.map((x) => (x == null ? null : 0));
  for (const r of runs) for (const i of r.of) { const at = r.n > 2 ? r.mid : all[i], up = Math.max(0, Math.min(1, Math.log(at / lo) / wide)); out[i] = 0.3 + 0.5 * up + Math.max(-0.16, Math.min(0.16, (all[i] / at - 1) * 1.1)); }
  return out;
}
export function dayLine(history, n = 144, now = Date.now(), usual = 0) {
  const span = 24 * HOUR, sum = new Float64Array(n), many = new Uint32Array(n);
  for (const p of Array.isArray(history) ? history : []) { if (!p || !(p.hr >= 0)) continue; const i = Math.floor(((p.ts - (now - span)) / span) * n); if (i >= 0 && i < n) { sum[i] += p.hr; many[i]++; } }
  const all = Array.from(sum, (x, i) => (many[i] ? x / many[i] : null)), known = all.filter((x) => x != null), scale = fireScale(known, usual), top = scale.top; if (!(top > 0)) return [];
  if (!scale.over.length && known.filter((x) => x > 0 && x * APART < top).length >= Math.max(3, known.length * PART)) return levels(all);
  const v = scale.over.length ? all.map((x) => (x == null ? null : Math.min(x, top * 3))) : all;
  const low = Math.min(...v.filter((x) => x != null)) / top, foot = Math.max(0, low - (1 - low) * 1.6 - 0.02); return v.map((x) => (x == null ? null : (x / top - foot) / (1 - foot)));
}
// an SVG path of it, w by h, as rows of points; a hole in it stays a hole
export function linePath(v, w, h) {
  let d = '', open = false; const x = (i) => ((i / Math.max(1, v.length - 1)) * w).toFixed(1), y = (k) => (h - k * h * 0.92).toFixed(1);
  v.forEach((k, i) => { if (k == null) { open = false; return; } d += `${open ? 'L' : 'M'}${x(i)} ${y(k)}`; open = true; }); return d;
}

// What there is to show now, in turn. more: { rental: is the rental's card on?, best, need, crew: how many miners }
const BLOCK_FOR = 24 * HOUR;
export const lastBlock = (blocks) => (Array.isArray(blocks) ? blocks : []).filter((b) => b && !b.external && b.state !== 'orphaned').sort((a, b) => (b.ts || b.timestamp || 0) - (a.ts || a.timestamp || 0))[0] || null;
export function scenes(state, { rental = false, best = 0, need = 0, crew = 0, perPage = 6, now = Date.now() } = {}) {
  const s = state || {}, ns = s.networkStats, out = [], b = lastBlock(s.blocks), at = b ? b.ts || b.timestamp || 0 : 0;
  if (b && now - at < BLOCK_FOR) out.push({ id: 'block', key: 'block' });
  if (rental) out.push({ id: 'rental', key: 'rental', long: 2 });
  out.push({ id: 'power', key: 'power' });
  if (best > 0 && need > 0) out.push({ id: 'strike', key: 'strike' });
  for (let i = 0; i < Math.min(3, Math.ceil(crew / perPage)); i++) out.push({ id: 'crew', key: `crew${i}`, page: i });
  if (ns && ns.enabled && Array.isArray(ns.peers) && ns.peers.length > 1) out.push({ id: 'pulse', key: 'pulse' });
  if (race(ns, s.weekLuck).racing) out.push({ id: 'race', key: 'race' });
  if (s.trophies && Object.keys(s.trophies.got || {}).length) out.push({ id: 'trophies', key: 'trophies' });
  if (s.network && s.network.height > 0) out.push({ id: 'network', key: 'network' });
  return out;
}
// The one after it: by its key, since the list may have changed meanwhile. by: 1 or -1
export function step(list, key, by = 1) { const i = list.findIndex((x) => x.key === key); return list.length ? list[((i < 0 ? (by > 0 ? -1 : 0) : i) + by + list.length) % list.length].key : null; }
