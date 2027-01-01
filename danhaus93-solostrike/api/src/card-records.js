// What the cards of 3.9.37 show and nothing kept before: when each miner was off
// (seven days of it), the last difficulty changes, from the node's own headers, and
// the solo blocks that came by. No I/O of their own: server.js calls these, saves
// the two lists with persist.json and hands the epochs its rpc.

const DAY = 24 * 3600e3;
const KEEP_MS = 7 * DAY;
const MIN_OFF_MS = 10 * 60e3;       // shorter is a quiet stretch of a small miner, not a miner that was off
const JOIN_MS = 5 * 60e3;           // off again this soon after coming back: the same time off
const GONE_MS = 10 * 60e3;          // not in the list for this long: it left (a rental that ended, a new name)
const MAX_OUTAGES = 120;
const MAX_SOLO = 12;

const okOutage = (o) => o && typeof o.w === 'string' && Number.isFinite(o.from) && (o.to === null || Number.isFinite(o.to));

// poll(workers) -> true when the list changed. list: [{ w, from, to }], oldest first; to
// is null while the miner is still off. A miner is off from its last share on.
function createOutageLog(initial) {
  let list = (Array.isArray(initial) ? initial : []).filter(okOutage).map(({ w, from, to }) => ({ w, from, to })).slice(-MAX_OUTAGES);
  const missing = new Map();
  return {
    get list() { return list; },
    poll(workers, now = Date.now()) {
      const all = workers || {}, was = list;
      let next = list;
      const edit = () => { if (next === was) next = was.slice(); return next; };
      const open = new Map(was.filter((o) => o.to === null).map((o) => [o.w, o]));
      for (const [name, w] of Object.entries(all)) {
        const seen = Number(w && w.lastSeen);
        if (!(seen > 0)) continue;
        const o = open.get(name);
        if (w.status === 'offline') {
          if (o || now - seen < MIN_OFF_MS) continue;
          const l = edit(), before = [...l].reverse().find((x) => x.w === name);
          if (before && before.to !== null && seen - before.to < JOIN_MS) l[l.indexOf(before)] = { ...before, to: null };
          else l.push({ w: name, from: seen, to: null });
        } else if (o) {
          const l = edit();
          l[l.indexOf(o)] = { ...o, to: Math.max(o.from, Math.min(now, seen)) };
        }
      }
      // one that isn't in the crew any more wasn't off: it left
      for (const [name, o] of open) {
        if (all[name]) { missing.delete(name); continue; }
        if (!missing.has(name)) missing.set(name, now);
        if (now - missing.get(name) >= GONE_MS) { const l = edit(); l.splice(l.indexOf(o), 1); missing.delete(name); }
      }
      if (next.some((o) => o.to !== null && now - o.to > KEEP_MS) || next.length > MAX_OUTAGES) {
        next = next.filter((o) => o.to === null || now - o.to <= KEEP_MS).slice(-MAX_OUTAGES);
      }
      list = next;
      return next !== was;
    },
  };
}

// The solo miners' blocks among the network's latest, kept: [{ h, pool, t }], newest
// first (t in ms). Returns the same list when there is nothing new.
function noteSolo(list, netBlocks) {
  const was = Array.isArray(list) ? list : [];
  const has = new Set(was.map((b) => b.h));
  const add = (Array.isArray(netBlocks) ? netBlocks : [])
    .filter((b) => b && b.isSolo && Number.isFinite(b.height) && b.height > 0 && b.timestamp > 0 && !has.has(b.height))
    .map((b) => ({ h: b.height, pool: String(b.pool || '').slice(0, 40), t: b.timestamp * 1000 }));
  if (!add.length) return was;
  return [...was, ...add].sort((a, b) => b.h - a.h).slice(0, MAX_SOLO);
}

// The difficulty of the last `n` changes: [{ h, t, d }], oldest first, h the block an
// epoch of 2016 began with. A few headers a call, so a node just started isn't asked
// for all of them at once, and each only once: headers survive pruning.
const EPOCH = 2016;
function createEpochs(rpc, { n = 13, perCall = 4 } = {}) {
  const got = new Map();
  let tip = -1;
  return {
    async update(blocks) {
      const start = Math.floor(blocks / EPOCH) * EPOCH;
      if (start < tip) got.clear();                   // another chain, or one that starts over
      tip = start;
      const want = [];
      for (let k = 0; k < n && start - k * EPOCH >= 0; k++) want.push(start - k * EPOCH);
      for (const h of [...got.keys()]) if (!want.includes(h)) got.delete(h);
      for (const h of want.filter((x) => !got.has(x)).slice(0, perCall)) {
        const hdr = await rpc('getblockheader', [await rpc('getblockhash', [h]), true]);
        if (!(hdr && hdr.difficulty > 0 && hdr.time > 0)) break;
        got.set(h, { h, t: hdr.time * 1000, d: hdr.difficulty });
      }
      return this.list();
    },
    // only a run without holes: a change is told from the epoch before it
    list() {
      const out = [];
      for (let h = tip; got.has(h); h -= EPOCH) out.unshift(got.get(h));
      return out;
    },
  };
}

// What a kWh costs, as typed into the Fleet Efficiency card: a price, null to
// forget it, undefined for anything else
function cleanPrice(v) {
  if (v === null || v === '') return null;
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 10000) return undefined;
  return n === 0 ? null : Math.round(n * 1e5) / 1e5;
}

// What the rigs draw together, as typed into the BareBones page where no miner says it itself (3.9.71): whole watts,
// null to forget it, undefined for anything else
function cleanWatts(v) {
  if (v === null || v === '') return null;
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 1e7) return undefined;
  return Math.round(n) || null;
}

// The near strikes and the work each block took are part of the snapshots, which no live
// update carries: a page that stayed open showed the list it had opened with. watch(snapshots)
// -> true for a minute after one of the two changed, and the updates of that minute have both.
function createStrikeWatch(forMs = 60e3) {
  let sig = null, at = -Infinity;
  return (snapshots, now = Date.now()) => {
    const s = snapshots || {}, e = s.blockEffort || [];
    const next = JSON.stringify([(s.closestCalls || []).map((c) => c && [c.workerName, c.diff]), e.length, e[0], e[e.length - 1]]);
    if (sig !== null && next !== sig) at = now;
    sig = next;
    return now - at < forMs;
  };
}

module.exports = { createStrikeWatch, createOutageLog, noteSolo, createEpochs, cleanPrice, cleanWatts, KEEP_MS, MIN_OFF_MS, GONE_MS, MAX_OUTAGES, MAX_SOLO };
