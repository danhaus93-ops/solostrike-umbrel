'use strict';
// Hashrate rentals, for the dashboard's rental card: LoneStrike Cash's "Crack
// the Vault" (3.9.31) and LoneStrike's "Strike Gold" (3.9.32). What each one has
// done since it started: its work, its shares and how hard they were, and the
// blocks it found.
//
// A rental comes in on the ports your own miners use. A worker is one if
//   - its worker name has a rental tag (the renter chooses the name), or
//   - its software says NiceHash, or
//   - it runs at 1 PH/s or more, which no home miner does (it is also Braiins
//     Hashpower's smallest order). It stays one until it has been under half of
//     that for a while, so a rate that wavers round 1 PH/s doesn't make the card
//     come and go, or
//   - in LoneStrike, it is on the high-difficulty port (4334): the way every V1
//     rental came until 3.9.31, and pools saved on a marketplace still do.
// Both pools start the first two at a rental's difficulty, on the same rule
// (umbrel-bch-apps: sslabs-solostrike-cash/pool/patches/rental-difficulty.patch;
// lonestrike-ckpool: rental-difficulty.patch), and Cash's engine sends an SV2
// rental's shares on it (dashboard/server.js).
//
// A run is one rental from its first share to an hour of silence: marketplaces
// drop connections and come back, and an order is often topped up. A block ends
// a vault, not the run: the rental mines on, and what counts towards the next
// block (its best tries, its work, how many got how deep) starts over. That
// round is `vault` in here and in what the dashboard gets, in both apps.

const fs = require('fs');

const TAGS = [
  [/\.(?:braiins|hashpower)/i, 'braiins'],
  [/\.nicehash/i, 'nicehash'],
  [/\.mrr/i, 'mrr'],
  [/\.rental/i, 'rental'],
];
const FAST = 1e15;                    // H/s
const FAST_KEEP_MS = 15 * 60 * 1000;
const RUN_GAP_MS = 60 * 60 * 1000;    // silent this long: the next share starts a new run
const QUIET_MS = 10 * 60 * 1000;      // silent this long: the card goes
const YOUNG_MS = 15 * 60 * 1000;
const FRESH_MS = 90 * 1000;           // a share this recent: it is mining, whatever the pool's list says yet
const SPEED_MS = 5 * 60 * 1000, SPEED_FROM_MS = 15 * 1000, SPEED_SHARES = 3;
const RING = 512, SENT = 120, TOP = 3, RUNS_KEEP = 200;
const T232 = 4294967296;

// The rental a worker name says it is ('braiins', 'nicehash', 'mrr', 'rental'), or null
function kindByName(name) {
  const s = String(name || '').replace(/ \(SV2\)$/, '');
  const dot = s.indexOf('.');
  const worker = dot >= 0 ? s.slice(dot) : '.' + s;      // "address.worker", or the worker alone
  for (const [re, kind] of TAGS) if (re.test(worker)) return kind;
  return null;
}
// The same tags in one pattern, for miner-detect.js
const RENTAL_NAME = new RegExp(TAGS.map(([re]) => re.source).join('|'), 'i');
const shortName = (key) => {
  const s = String(key || '').replace(/ \(SV2\)$/, '');
  const dot = s.indexOf('.');
  return dot >= 0 ? s.slice(dot + 1) : s;
};

// highPort: on a port above this one, a worker is a rental whatever its name
// (LoneStrike: 4000. Cash has no port of that kind: 0)
function createRentals({ file = null, now = Date.now, highPort = 0 } = {}) {
  let runs = new Map();                                  // worker key -> run
  let dirty = false;
  // Every worker has a run, as one can turn out to be a rental by its hashrate.
  // Only the ones that are rentals are worth keeping over a restart (3.9.32: a
  // home fleet's shares were written to disk every 15 seconds too).
  const kept = (s) => !!(s.fastAt || s.nicehash || s.port || kindByName(s.key));

  const newVault = (t) => ({ since: t, work: 0, top: [], deep: {} });
  function newRun(key, proto, t) {
    return { key, proto, since: t, last: t, acc: 0, rej: 0, work: 0, n: 0, tries: [], recent: [], vault: newVault(t), blocks: [], nicehash: false, port: false, fastAt: 0 };
  }
  // Its speed now, from the work it was credited in the last 5 minutes, or since
  // it started while it is younger. The pool lists a new worker only after up to
  // a minute, and its own 5-minute rate then climbs from 0 for a quarter of an
  // hour: a rental would read slow for as long as people watch it most closely.
  function credit(s, t, work, shares) {
    s.work += work; s.acc += shares;
    const r = s.recent, tail = r[r.length - 1];
    if (tail && t - tail[0] < 5000) { tail[1] += work; tail[2] += shares; } else r.push([t, work, shares]);
    while (r.length && r[0][0] < t - SPEED_MS - 10000) r.shift();
  }
  function speed(s, at) {
    const from = Math.max(s.since, at - SPEED_MS), secs = (at - from) / 1000;
    let work = 0, shares = 0;
    for (const [t, w, n] of s.recent) if (t >= from) { work += w; shares += n; }
    if (secs * 1000 < SPEED_FROM_MS || (shares < SPEED_SHARES && from === s.since)) return null;
    // its first share started the clock: that one's work came before it
    if (from === s.since) work *= (shares - 1) / shares;
    return (work * T232) / secs;
  }
  // The worker's run at time t, a new one after a long silence (what it knows of
  // the engine's counters goes with it: those only ever grow). Its protocol is
  // the latest share's: a rental can be moved from one to the other.
  function runFor(key, proto, t) {
    let s = runs.get(key);
    if (!s || t - s.last > RUN_GAP_MS) {
      const e = s && s.e;
      s = newRun(key, proto, t);
      if (e) s.e = e;
      runs.set(key, s);
      if (runs.size > RUNS_KEEP) {
        let old = null;
        for (const r of runs.values()) if (r !== s && (!old || r.last < old.last)) old = r;
        if (old) runs.delete(old.key);
      }
    }
    s.proto = proto;
    return s;
  }
  // One share counts for the round: among its three best, and with how many got
  // that deep ({ 9: 53 }: 53 of 1 G to 10 G, for the rock layers of Strike Gold)
  function keep(v, d) {
    const k = Math.floor(Math.log10(d) + 1e-9);
    v.deep[k] = (v.deep[k] || 0) + 1;
    const top = v.top;
    if (top.length >= TOP && d <= top[top.length - 1]) return;
    top.push(d); top.sort((a, b) => b - a); if (top.length > TOP) top.length = TOP;
  }
  // The share that solved the last block is that vault's, not a try at the next
  // one, however close together the pool wrote the two down
  const solvedIt = (v, d, t) => v.net > 0 && d >= v.net * 0.999 && t - v.since < 10000;
  function addTry(s, d, t) {
    if (!(d > 0)) return;
    s.tries.push([++s.n, Math.round(d), t]);
    if (s.tries.length > RING) s.tries.shift();
    if (t >= s.vault.since && !solvedIt(s.vault, d, t)) keep(s.vault, Math.round(d));
  }

  // One line of the pool's share log: asicseer-pool's (Cash: SV1 only) or
  // ckpool's (LoneStrike: both protocols, its SV2 shares by their own parser)
  function share(key, obj) {
    if (!key || !obj) return;
    const [sec, nsec] = String(obj.createdate || '').split(',').map(Number);
    const t = sec > 1e9 ? Math.min(sec * 1000 + Math.floor((nsec || 0) / 1e6), now()) : now();
    const s = runFor(key, obj.createcode === 'stratifier_sv2_submit_share' ? 'sv2' : 'sv1', t);
    // read again after a restart (the share log is followed from where it was
    // last saved to have been read): already in what was loaded
    if (s.loaded && t <= s.loaded) return;
    if (t > s.last) s.last = t;
    if (/nicehash/i.test(String(obj.agent || ''))) s.nicehash = true;
    if (highPort) { const m = /:(\d+)$/.exec(String(obj.createinet || '')); if (m) s.port = Number(m[1]) > highPort; }
    if (kept(s)) dirty = true;
    if (obj.result !== true) { s.rej++; return; }
    const work = Number(obj.diff) || 0;
    credit(s, t, work, 1);
    if (t >= s.vault.since) s.vault.work += work;
    addTry(s, Number(obj.sdiff) || 0, t);
  }

  // SV2: a rental's totals since Cash's engine started (`boot`), and its last
  // shares, on every look at the engine. Its totals only grow until it restarts.
  function fromEngine(key, y, boot) {
    if (!key || !y || !Array.isArray(y.tries)) return;
    const at = now();
    const last = Math.min(Number(y.last) || 0, at);
    if (!last) return;
    const had = runs.get(key);
    const s = runFor(key, 'sv2', last);
    if (s !== had) {
      const young = Number(y.t0) > 0 && at - y.t0 < YOUNG_MS;
      if (!s.e) {
        // first seen: all of it is this run's if it has only just begun; if not
        // (a big fleet, or this API is new here), count from now
        s.e = young ? { boot, w: 0, a: 0, r: 0, n: 0, t: 0 } : { boot, w: y.w, a: y.a, r: y.r, n: y.n, t: last };
        if (young) { s.since = s.vault.since = y.t0; }
      } else {
        // back after an hour or more: from its first share since
        const first = y.tries.find((x) => x[1] > s.e.t);
        if (first) s.since = s.vault.since = Math.min(first[1], last);
      }
    }
    const e = s.e || (s.e = { boot, w: 0, a: 0, r: 0, n: 0, t: 0 });
    const grew = (v, was) => { v = Number(v) || 0; return e.boot === boot && v >= was ? v - was : v; };
    const w = grew(y.w, e.w), a = grew(y.a, e.a), r = grew(y.r, e.r);
    if (w || a || r) { credit(s, last, w, a); s.vault.work += w; s.rej += r; dirty = true; }
    for (const [n, t, d] of y.tries) {
      // new ones only: by number while the engine runs on, by time across a restart
      if (e.boot === boot ? n <= e.n : t <= e.t) continue;
      addTry(s, d, t);
      dirty = true;
    }
    const tail = y.tries[y.tries.length - 1];
    s.e = { boot, w: Number(y.w) || 0, a: Number(y.a) || 0, r: Number(y.r) || 0, n: Number(y.n) || 0, t: Math.max(e.t, tail ? tail[1] : 0) };
    if (last > s.last) { s.last = last; dirty = true; }
  }

  // Our blocks: each one a rental found opens its vault, and the next vault
  // starts from that moment. Either as Cash's engine records them, which names
  // the finder without its address, or as LoneStrike's block-watcher does
  // (state.blocks), with the worker's whole name and what the block paid.
  function blocks(list, reward) {
    for (const b of Array.isArray(list) ? list : []) {
      if (!b || b.external || b.state === 'orphaned') continue;
      const finder = b.finder || (b.worker && b.worker !== 'SV2' && b.worker !== 'external' ? b.worker : null);
      if (!finder) continue;
      const own = b.ts > 0, proto = b.worker === 'SV2' || b.source === 'sv2-bridge' ? 'sv2' : 'sv1';
      const t = own ? Number(b.ts) : (Number(b.foundAt) || Number(b.time) || 0) * 1000;
      for (const s of runs.values()) {
        if (own ? s.key !== finder : s.proto !== proto || shortName(s.key) !== finder) continue;
        if (t < s.since - 120000 || t > s.last + 120000 || s.blocks.some((x) => x.height === b.height)) continue;
        const pays = (own ? Number(b.reward) : Number(b.reward) / 1e8) || Number(reward) || 0;   // its record is in satoshis
        s.blocks.push({ height: b.height, ts: t, amount: pays > 0 ? pays : null });
        if (s.blocks.length > 50) s.blocks.shift();
        if (t >= s.vault.since) {
          s.vault = newVault(t);
          s.vault.net = Number(b.netdiff) || Number(b.difficulty) || 0;
          for (const [, d, at] of s.tries) if (at > t && !solvedIt(s.vault, d, at)) keep(s.vault, d);
        }
        dirty = true;
      }
    }
    // a block that turned out to be orphaned is taken back
    for (const b of Array.isArray(list) ? list : []) {
      if (!b || b.state !== 'orphaned') continue;
      for (const s of runs.values()) {
        const i = s.blocks.findIndex((x) => x.height === b.height);
        if (i >= 0) { s.blocks.splice(i, 1); dirty = true; }
      }
    }
  }

  function kindOf(s, hashrate, at) {
    const named = kindByName(s.key);
    if (named) return named;
    if (s.nicehash) return 'nicehash';
    if (s.port) return 'rental';
    if (hashrate >= FAST) { s.fastAt = at; return 'fast'; }
    if (s.fastAt && hashrate >= FAST / 2) s.fastAt = Math.max(s.fastAt, at - FAST_KEEP_MS / 2);
    return s.fastAt && at - s.fastAt < FAST_KEEP_MS ? 'fast' : null;
  }

  // The rentals mining now, for the dashboard, the fastest first
  function list(state) {
    const at = now(), out = [];
    const workers = (state && state.workers) || {};
    const pool = Number(state && state.hashrate && state.hashrate.current) || 0;
    for (const s of runs.values()) {
      const w = workers[s.key] || null, on = !!w && w.status !== 'offline';
      if (at - s.last > (on ? QUIET_MS : FRESH_MS)) continue;
      const listed = on ? Number(w.hashrate5m) || Number(w.hashrate) || 0 : 0;     // the pool's own rate for it
      const kind = kindOf(s, on ? Math.max(listed, Number(w.hashrate) || 0) : 0, at);
      if (!kind) continue;
      const own = speed(s, at), hr = own == null ? listed : own;
      const secs = (s.last - s.since) / 1000;
      out.push({
        name: s.key, kind, proto: s.proto, since: s.since, last: s.last,
        hashrate: hr,
        // what it delivered, on average: not worth stating in its first minutes
        average: secs >= 120 && s.acc > 1 ? (s.work * ((s.acc - 1) / s.acc) * T232) / secs : null,
        accepted: s.acc, rejected: s.rej, work: s.work,
        share: hr > 0 ? hr / (hr + Math.max(pool - listed, 0)) : null,
        vault: { since: s.vault.since, work: s.vault.work, top: s.vault.top.slice(), deep: { ...s.vault.deep } },
        blocks: s.blocks.slice(),
        tries: s.tries.slice(-SENT).map(([n, d]) => [n, d]),
      });
    }
    return out.sort((a, b) => b.hashrate - a.hashrate).slice(0, 6);
  }

  // "Reset share stats" and "Reset best", for one worker or for all of them
  function reset(kind, key = null) {
    const t = now();
    for (const s of [...runs.values()]) {
      if (key && s.key !== key) continue;
      if (kind === 'best') { s.vault.top = []; s.vault.deep = {}; }
      else {
        const next = newRun(s.key, s.proto, t);
        next.last = s.last; next.n = s.n; next.e = s.e; next.nicehash = s.nicehash; next.port = s.port; next.fastAt = s.fastAt;
        runs.set(s.key, next);
      }
      dirty = true;
    }
  }

  function load() {
    if (!file) return 0;
    try {
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!j || j.v !== 1 || !Array.isArray(j.runs)) return 0;
      const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
      const at = now();
      runs = new Map();
      for (const r of j.runs) {
        if (!r || typeof r.key !== 'string' || !(num(r.since) > 0) || at - num(r.last) > RUN_GAP_MS) continue;
        const s = newRun(r.key, r.proto === 'sv2' ? 'sv2' : 'sv1', num(r.since));
        s.last = s.loaded = num(r.last); s.acc = num(r.acc); s.rej = num(r.rej); s.work = num(r.work); s.n = num(r.n);
        s.nicehash = !!r.nicehash; s.port = !!r.port; s.fastAt = num(r.fastAt);
        s.tries = (Array.isArray(r.tries) ? r.tries : []).filter((x) => Array.isArray(x) && x.length === 3 && x.every(Number.isFinite)).slice(-RING);
        const v = r.vault || {};
        s.recent = (Array.isArray(r.recent) ? r.recent : []).filter((x) => Array.isArray(x) && x.length === 3 && x.every(Number.isFinite)).slice(-100);
        s.vault = { since: num(v.since) || s.since, work: num(v.work), top: (Array.isArray(v.top) ? v.top : []).map(num).filter((d) => d > 0).slice(0, TOP), deep: {} };
        for (const [k, n] of Object.entries(v.deep || {})) if (Number.isInteger(Number(k)) && num(n) > 0) s.vault.deep[k] = num(n);
        s.blocks = (Array.isArray(r.blocks) ? r.blocks : []).filter((b) => b && num(b.height) > 0).slice(-50);
        if (r.e && typeof r.e === 'object') s.e = { boot: num(r.e.boot), w: num(r.e.w), a: num(r.e.a), r: num(r.e.r), n: num(r.e.n), t: num(r.e.t) };
        runs.set(s.key, s);
      }
      return runs.size;
    } catch (_) { return 0; }
  }
  // Written whole or not at all, when something changed
  function save(force = false) {
    if (!file || !(dirty || force)) return false;
    try {
      const at = now();
      for (const s of [...runs.values()]) if (at - s.last > RUN_GAP_MS * 2) runs.delete(s.key);
      const keep = [...runs.values()].filter(kept).map((s) => ({ ...s, tries: s.tries.slice(-SENT) }));
      fs.writeFileSync(file + '.tmp', JSON.stringify({ v: 1, savedAt: at, runs: keep }));
      fs.renameSync(file + '.tmp', file);
      dirty = false;
      return true;
    } catch (_) { return false; }
  }

  return { share, fromEngine, blocks, list, reset, load, save, _runs: () => runs };
}

module.exports = { createRentals, kindByName, RENTAL_NAME, FAST };
