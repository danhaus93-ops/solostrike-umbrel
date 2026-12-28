'use strict';
// One beat for every share that lands (3.9.54). On an open page its sound is heard, its bolt or its pickaxe comes down
// in The Hunt, with how good it was, and "Last share" starts over, all at that one moment. Gavin: "Should the sound be
// in synch with the lightening strikes? Because some are but alot are not!" and "Should we have the pick axe strike and
// bolts match the actual shares?"
//
// The pool's log is looked at twice a second, so one share is seen at once and the next half a second late. Told as
// they are seen, their rhythm would be gone. So each is told a little ahead, with the moment it is due: LAG after it
// landed. No two are due within GAP of each other: more than three flashes a second can bring on a seizure, and
// nobody could tell them apart. Shares that come closer than that have one beat together, which says how many they are
// and how good the best of them was. None is left out: the numbers of all beats add up to the shares.
//
// A rental's shares are told as such, too: its own card shows them. Gavin: "Should all the rental cards for all themes
// both apps also show each shares difficulty?"
const LAG = 1800, GAP = 340, AHEAD = 1000, OLD = 15e3;

// tell(beats): [[due in ms, how many, the best one's difficulty, 1 if that is the pool's new best], …], and where some of
// them are a rental's, after that [[its name, how many, the best one's difficulty], …]. Then (3.9.55), where the log tells it,
// the best one's own [nonce, hash, whose it is]; 0 stands in the rentals' place if there are none (hunt-shares.js)
function createBeats({ tell, now = Date.now, later = setTimeout } = {}) {
  let waiting = [], last = 0, timer = null;
  const again = () => { if (!timer && waiting.length) timer = later(send, Math.max(30, Math.min(1000, Math.min(...waiting.map((s) => s.due)) - AHEAD - now()))); };
  function send() {
    timer = null; const t = now(), out = [];
    waiting.sort((a, b) => a.due - b.due);
    while (waiting.length && waiting[0].due <= t + AHEAD) {
      // one that was seen too late comes as soon as it can
      const due = Math.max(waiting[0].due, last + GAP, t); let n = 0, d = 0, best = 0, x = null; const rented = new Map();
      while (waiting.length && waiting[0].due < due + GAP) { const s = waiting.shift(); n += s.n; if (s.d > d) { d = s.d; x = s.x; } if (s.best) best = 1; if (s.who) { const r = rented.get(s.who) || [0, 0]; rented.set(s.who, [r[0] + s.n, Math.max(r[1], s.d)]); } }
      last = due; const b = [Math.round(due - t), n, Number(d.toPrecision(5)), best]; if (rented.size) b.push([...rented].map(([k, [m, q]]) => [k, m, Number(q.toPrecision(5))])); if (x) b.push(...(rented.size ? [] : [0]), x); out.push(b);
    }
    if (out.length) { try { tell(out); } catch (_) { /* nobody is there to be told */ } }
    again();
  }
  return {
    // a share landed at `at` (ms), its difficulty d (0 if it isn't known); who: the rental it came from. n of them,
    // spread from `from` until then, where only their number is known. What is found in the log after a restart is no news.
    // x: [nonce, hash, whose it is], if the log says so
    share(at, d = 0, { best = false, n = 1, from = at, who = '', x = null } = {}) {
      const t = now(); if (!(t - at < OLD) || !(n > 0)) return;
      const k = Math.min(n, 40); for (let i = 0; i < k; i++) waiting.push({ due: Math.min(t, from + ((at - from) * (i + 1)) / k) + LAG, d: Number(d) > 0 ? Number(d) : 0, best: best && i === k - 1, n: Math.floor(n / k) + (i < n % k ? 1 : 0), who, x: n === 1 ? x : null });
      if (waiting.length > 4000) waiting.splice(0, waiting.length - 4000);
      again();
    },
    waiting: () => waiting.length,
  };
}

module.exports = { createBeats, LAG, GAP };
