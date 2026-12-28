// The shares that The Hunt's Nonce Field and Hash Ticker are made of (3.9.55). Gavin, of the two as they were: "They almost
// appear to be just for visual looks", and of these: "Everything needs to be accurate, real and functional!" So every light
// and every strand is a share of this pool, with its own nonce and its own hash out of the engine's log. The server keeps the
// latest (api/src/hunt-shares.js) and hands them over when a page asks; from then on each comes with its beat (share-beat.js).
import { onBeat, strength } from './share-beat.js';

const SHORT = 600e3, LONG = 86400e3, MOST = 600;
// how long a share stays: an ordinary one ten minutes, one as good as an hour brings a day
export const lifeOf = (f) => SHORT * Math.pow(LONG / SHORT, Math.max(0, Math.min(1, f)));

// ── what a hash looks like ──
// The first digits of the hash that a difficulty comes from: 0xffff · 2^208 / d
export const startOf = (d, digits = 28) => (d > 0 ? BigInt(Math.floor((65535 / d) * 2 ** (4 * (digits - 12)))).toString(16).padStart(digits, '0') : '');
// how many zeros such a hash begins with, of its 64 digits
export const zerosOf = (d) => (d > 0 ? Math.max(0, 11 - Math.floor(Math.log2(65535 / d) / 4 + 1e-12)) : 0);
export const zerosIn = (hash) => { const n = String(hash).search(/[^0]/); return n < 0 ? String(hash).length : n; };
const HEX = /^[0-9a-f]{12,64}$/;
// a share's hash as it was told, or what is certain of it
export const hashOf = (s) => (HEX.test(s.hash || '') ? s.hash : s.d > 0 ? startOf(s.d).slice(0, zerosOf(s.d) + 5) : '');

// ── the list ──
let list = [], taken = 0, rate = 0, stale = true, asking = false, next = 0, heard = null, sorted = 0;
const clean = (now) => { list = list.filter((s) => s.at + lifeOf(s.f) > now); if (list.length > MOST) { const left = (s) => s.at + lifeOf(s.f), keep = new Set([...list].sort((a, b) => left(b) - left(a)).slice(0, MOST)); list = list.filter((s) => keep.has(s)); } sorted = now; };
export const huntRate = (hr) => { rate = Number(hr) || 0; };      // the pool's hashrate: how good a share is goes by it
// a beat that is due: its share is one of them from now on. → the share, or null if the log says no more than that it came
export function noteShare(b, now = Date.now()) {
  if (b.nonce == null && !b.hash) return null;
  const had = list.find((s) => s.beat === b.id); if (had) return had;
  const s = { beat: b.id, at: now, d: b.d, nonce: b.nonce, hash: hashOf(b), who: b.who || '', f: b.f != null ? b.f : strength(b, rate), best: !!b.best, n: b.n }; list.push(s); return s;
}
// what the server has: { now, names, shares: [[at, difficulty, nonce, hash, whose, how good, new best], …] }
export function takeShares(from, now = Date.now()) {
  if (!from || !Array.isArray(from.shares) || !Array.isArray(from.names)) return;
  const off = now - (Number(from.now) || now), its = from.shares.filter((s) => Array.isArray(s) && s[0] > 0 && s[1] > 0).map(([at, d, nonce, hash, i, f, best]) => ({ beat: 0, at: at + off, d, nonce: Number.isInteger(nonce) ? nonce : null, hash: hashOf({ d, hash }), who: from.names[i] || '', f: Math.max(0, Math.min(1, Number(f) || 0)), best: !!best }));
  // one that came with its beat is here already
  const same = (a, b) => a.nonce === b.nonce && a.hash === b.hash && a.d === b.d; const mine = list.filter((s) => s.beat && !its.some((o) => same(o, s)));
  list = [...its.filter((s) => s.at <= now + 500), ...mine].sort((a, b) => a.at - b.at); taken++; clean(now);
}
export const sharesTaken = () => taken;      // how often the server's list has come in
export const sharesStale = () => { stale = true; next = 0; };      // the line to the server was down: some may be missing
export const forgetShares = () => { list = []; stale = true; next = 0; };
// the shares to show, oldest first; asked for the first time, it goes and gets them
export function knownShares(now = Date.now(), get = (typeof fetch === 'function' ? fetch : null)) {
  if (!heard) heard = onBeat((b) => noteShare(b));
  if (stale && !asking && get && now >= next) {
    asking = true; next = now + 15e3;
    get('/api/hunt-shares').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) { takeShares(d); stale = false; } }).catch(() => {}).finally(() => { asking = false; });
  }
  if (now - sorted > 1000) clean(now); return list;
}

// ── the Nonce Field ──
// All nonces a block header can have, 0 to 4,294,967,295, from the top left to the bottom right, as one reads. How many blocks they
// lie in, and how many of these stand side by side, goes by the room there is, so that they come out nearly square and large
// enough to be seen: 64 × 64 on a phone, a million nonces each. Always a power of two, so none has more nonces than another
export const NONCES = 2 ** 32;
export function fieldOf(W, H) {
  const large = Math.max(5.5, Math.min(14, Math.sqrt(W * H) / 60)); let best = [64, 64], least = Infinity;
  for (const cols of [32, 64, 128, 256]) for (const rows of [16, 32, 64, 128]) { const w = W / cols, h = H / rows, off = Math.abs(Math.log(w / h)) + 0.6 * Math.abs(Math.log(Math.sqrt(w * h) / large)); if (off < least) { least = off; best = [cols, rows]; } }
  return best;
}
export const cellOf = (nonce, [cols, rows]) => Math.floor((nonce >>> 0) / (NONCES / (cols * rows)));
export const spotOf = (nonce, W, H, field = fieldOf(W, H)) => { const [cols, rows] = field, c = cellOf(nonce, field); return { x: ((c % cols) + 0.5) * (W / cols), y: (Math.floor(c / cols) + 0.5) * (H / rows) }; };
// how brightly a share is lit now, 0 to 1: the better the brighter, and less and less until its time is over
export const lightOf = (s, now) => { const left = 1 - (now - s.at) / lifeOf(s.f); return left <= 0 ? 0 : (0.5 + 0.5 * s.f) * (0.34 + 0.66 * Math.pow(Math.min(1, left), 0.7)) * Math.min(1, left * 25); };
const GLOW = [[0, 0, 1], [1, 0, 0.5], [-1, 0, 0.5], [0, 1, 0.5], [0, -1, 0.5], [1, 1, 0.3], [-1, 1, 0.3], [1, -1, 0.3], [-1, -1, 0.3], [2, 0, 0.16], [-2, 0, 0.16], [0, 2, 0.16], [0, -2, 0.16]];
// The field as a picture of cols × rows points, four numbers each: how bright its block is, how golden, the light round it, and how golden that is
export function lightMap(shares, field, now, gold, out = new Uint8Array(field[0] * field[1] * 4)) {
  const [cols, rows] = field;
  out.fill(0); const up = (i, v) => { const q = Math.round(Math.min(1, v) * 255); if (q > out[i]) out[i] = q; };
  for (const s of shares) {
    if (s.nonce == null) continue; const b = lightOf(s, now); if (!(b > 0)) continue;
    const c = cellOf(s.nonce, field), x = c % cols, y = Math.floor(c / cols), g = s.best || s.f >= gold ? 1 : 0, young = Math.exp(-Math.max(0, now - s.at) / 900), i = c * 4;
    up(i, Math.max(b, young)); if (g) up(i + 1, 1);
    const wide = b * (0.62 + 0.38 * s.f) + 0.5 * young; for (const [dx, dy, k] of GLOW) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= cols || Y >= rows) continue; const j = (Y * cols + X) * 4; up(j + 2, wide * k); if (g) up(j + 3, wide * k); }
  }
  return out;
}
// the share under a finger: the nearest light, a bright one from a little further away
export function shareAt(shares, x, y, W, H, now, reach = 22) {
  const field = fieldOf(W, H); let best = null, least = Infinity;
  for (const s of shares) { if (s.nonce == null) continue; const b = lightOf(s, now); if (!(b > 0)) continue; const p = spotOf(s.nonce, W, H, field), d = Math.hypot(p.x - x, p.y - y); if (d <= reach && d * (1.3 - 0.6 * b) < least) { least = d * (1.3 - 0.6 * b); best = { share: s, x: p.x, y: p.y }; } }
  return best;
}
// how often the miners go through all of them, in a second
export const passesOf = (hr) => (Number(hr) || 0) / NONCES;
