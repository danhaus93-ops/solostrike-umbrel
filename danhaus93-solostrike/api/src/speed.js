// How fast each miner is now, as well as it can be known (3.9.55).
//
// Gavin, with his S19 on the table and both pages in front of him, 37.44 TH/s here and 43.80 there: "why the hash
// rate not more accurate???" A pool can't see how fast a miner is. It sees the shares that arrive, some 18 a minute
// from each miner, and they come by chance: the last minute's, which is what the engine says, is right within a
// sixth, the last five minutes' within a twelfth. The miner itself counts what its chips find, many times a second,
// and the dashboard asks it once a minute already, for The Crew.
//
// So it is the miner's own number, as long as the shares that arrive bear it out. One that hangs, one that mines for
// somebody else, too, and one that counts in another unit isn't believed. For those, and for a miner that says
// nothing (a rental, a NerdMiner), it is what arrived in the last half hour, or since the miner has been as fast as
// it is now: steadier than the last minute, too.
//
// What is charted is still what arrived, minute by minute.
const HASHES = 2 ** 32;                                   // per unit of difficulty
const MIN = 60e3, EVERY = 20e3, KEEP = 241 * MIN;         // a miner's count, three times a minute, for the last four hours
const STEPS = [4, 8, 16, 32, 64, 128, 240];               // minutes: how far back
const FRESH = 150e3;                                      // a reading is this good for: they come once a minute
const ENOUGH = 6;                                         // from so many shares on, they say more than the engine's last minute

// What the miner says of itself, or null. r: its record (miner-poller.js)
function ownOf(r, now = Date.now()) {
  const l = r && r.live; if (!l || !(now - (Number(r.lastCheckedAt) || 0) < FRESH)) return null;
  if (l.stratumConnected === false || l.onFallback === true) return null;      // it is with another pool
  if (Number(l.hr1m) > 0) return Number(l.hr1m);
  const last = Number(l.hashrateReported); if (!(last > 0)) return null;
  // the last three readings, those that are of the same speed: some miners say what their last five seconds were
  const some = (Array.isArray(r.hrSamples) ? r.hrSamples : []).filter((s) => s && s.hr > 0 && now - s.ts < 200e3 && Math.abs(s.hr / last - 1) < 0.2);
  return some.length ? some.reduce((n, s) => n + s.hr, 0) / some.length : last;
}

// ring: [{ t, work, n, own }], a miner's accepted work and shares at those times and what it said of itself then, the
// newest last. → { hr, n: its shares, silent: ms since the last one, long: a silence that isn't chance any more,
// true: whether what it says and what arrived agree }, or null
const chance = (n) => 3.2 / Math.sqrt(n);                 // how far n shares can be off, once in a thousand times
function arrived(ring) {
  const end = ring[ring.length - 1]; if (!end || ring.length < 2) return null;
  const all = end.n - ring[0].n; if (!(all > 0)) return null;
  const long = Math.max(90e3, (12 * (end.t - ring[0].t)) / all);
  let from = -1, heard = ring[0].t;                       // from its first share on; or since it was off, and mines again
  for (let i = 1; i < ring.length; i++) if (ring[i].n > ring[i - 1].n) { if (from < 0 || ring[i - 1].t - heard >= long) from = i - 1; heard = ring[i].t; }
  const at = (min) => { let i = from; while (i < ring.length - 1 && ring[i].t < end.t - min * MIN - EVERY / 2) i++; return i; };
  const over = (a, b) => ({ n: b.n - a.n, hr: b.t > a.t ? ((b.work - a.work) * HASHES * 1000) / (b.t - a.t) : 0 });
  // what it says, held against what arrived in the same time: over the last minutes, and over the last hours, where
  // even a small part that is missing shows. A miner that has just been slowed down said so, and is believed
  const says = (a) => { const l = ring.slice(a + 1).map((x) => x.own).filter((x) => x > 0), o = over(ring[a], end); return l.length < (ring.length - 1 - a) / 2 || !(o.n > 0) ? null : Math.abs(l.reduce((n, x) => n + x, 0) / l.length / o.hr - 1) <= chance(o.n) + 0.06; };
  let ok = null; for (const min of STEPS) { const a = at(min), is = says(a); if (is === null) break; ok = is; if (!is || a === from) break; }
  // and what arrived since it is as fast as now: over half an hour, or as long as it takes for some 150 shares, but no
  // further back than the shorter times in it agree with (more than chance explains: it was another speed)
  const parts = []; let got = null;
  for (const min of STEPS) {
    const a = at(min), o = over(ring[a], end); if (got && ((min > 32 && got.n >= 150) || parts.some((x) => x.n >= 12 && Math.abs(Math.log(x.hr / o.hr)) > 2.5 * Math.sqrt(1 / x.n - 1 / o.n) + 0.03))) break;
    parts.push(got = o); if (a === from) break;
  }
  return { ...got, silent: end.t - heard, long, true: ok === true };
}

// est: the engine's last minute; m: what arrived; own: what the miner says
function speedOf(est, m, own) {
  if (!(est > 0) || !m || m.silent > m.long) return est;   // it may have stopped: the engine's number goes down by itself
  if (own > 0 && m.n >= 3 && m.true) return own;
  return m.n >= ENOUGH ? m.hr : est;
}

function createSpeed({ recordOf = () => null } = {}) {
  const rings = new Map();
  function note(name, c, own, now) {
    const is = { t: now, work: Number(c.sdiffSum) || 0, n: Number(c.accepted) || 0, own }; let ring = rings.get(name); if (!ring) rings.set(name, ring = []);
    const last = ring[ring.length - 1]; if (last && (is.n < (last.all ?? last.n) || is.work < last.work || now < last.t)) ring.length = 0;      // counted anew
    // LoneStrike Cash's SV2 pool tells the work of the last whole minute (cash/engine-bridge.js): its shares are those of a minute ago, too
    if (c.eng) { is.all = is.n; let i = ring.length - 1; while (i > 0 && ring[i].t > now - MIN) i--; is.n = ring.length ? ring[i].all : is.all; if (ring.length && is.n < ring[ring.length - 1].n) is.n = ring[ring.length - 1].n; }
    if (!ring.length || now - ring[ring.length - 1].t >= EVERY) ring.push(is);
    while (now - ring[0].t > KEEP) ring.shift();
    return ring[ring.length - 1] === is ? ring : [...ring, is];
  }

  // Called when a look at the pool is complete. Each worker's hashrate1m and the pool's `measured` are what the
  // engine said; `hashrate` and `current` are what the dashboard shows, set here and nowhere else, at once
  function look(state, now = Date.now()) {
    const h = state.hashrate, workers = state.workers || {}, counts = state.shareCounters || {}, pool = Number(h.measured) || 0; let sum = 0, said = 0, better = false;
    // one that has just come: the engine lists it within a minute, its shares are here already
    const coming = Object.keys(counts).filter((n) => !workers[n] && counts[n] && now - (Number(counts[n].lastOkAt) || 0) < 3 * MIN); for (const n of coming) note(n, counts[n], ownOf(recordOf(n), now), now);
    for (const [name, w] of Object.entries(workers)) {
      if (!w || !Number.isFinite(w.hashrate1m)) continue; const c = counts[name], est = w.hashrate1m; let is = est;
      if (w.status === 'offline' && now - (Number(w.lastSeen) || 0) > 10 * MIN) { w.hashrate = est; continue; }      // its last number, if the engine has dropped it: no part of the pool's
      try { const own = ownOf(recordOf(name), now); is = speedOf(est, c ? arrived(note(name, c, own, now)) : null, own); } catch (_) { /* the engine's, then */ }
      if (!Number.isFinite(is) || is < 0) is = est; if (is !== est) better = true; w.hashrate = is; sum += is; said += est;
    }
    for (const name of rings.keys()) if (!workers[name] && !coming.includes(name)) rings.delete(name);
    const rest = pool - said;                             // of miners that aren't listed yet; a little is only the two files' times
    h.current = !better ? pool : pool > 0 ? sum + (rest > 0.3 * pool ? rest : 0) : 0;
    return h.current;
  }
  return { look };
}

// without the miners' own readings: the engine's numbers as they are (a poller that was started without any)
const plain = (state) => { for (const w of Object.values(state.workers || {})) if (w && Number.isFinite(w.hashrate1m)) w.hashrate = w.hashrate1m; state.hashrate.current = Number(state.hashrate.measured) || 0; };

module.exports = { createSpeed, ownOf, arrived, speedOf, plain };
