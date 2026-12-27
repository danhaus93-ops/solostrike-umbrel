// "Last share" (3.9.54): how long ago a miner's latest share landed, by the second. Gavin, with "47s" before him and a
// share every five seconds: "Is this time since last share? Should it restart every time a new share lands/accepted?"
//
// It was read from a file the pool writes once a minute. Now the pool tells an open page of each share as it lands
// (server.js, SHARES), and the seconds count on by themselves in between. By this device's own clock: one that is a
// minute slow or fast is told by how much. It starts over on the share's beat, not before: with the sound and the strike
// (share-beat.js), so the time shown is the time since then.
import { fmtAgoShort } from './utils.js';

const at = new Map(), all = new Set(); let off = 0, lag = 0, timer = 0;      // at: each miner's latest beat, by the pool's clock
const tell = () => { for (const f of all) f(); };
// what the pool sends: { now, lag, w: [[name, when], …] }, by its clock; a share's beat is lag after it landed
export function heardShares(d, now = Date.now()) {
  if (!d || !(d.now > 0) || !Array.isArray(d.w)) return;
  off = now - d.now; lag = d.lag > 0 ? Math.min(5000, d.lag) : 0; const due = new Map();
  for (const [name, t] of d.w) if (name && t > 0) { const beat = t + lag, wait = Math.max(0, beat - d.now); due.set(wait, [...(due.get(wait) || []), [name, beat]]); }
  for (const [wait, them] of due) { const set = () => { for (const [name, beat] of them) if (!(at.get(name) >= beat)) at.set(name, beat); if (at.size > 400) for (const k of [...at.keys()].slice(0, 200)) at.delete(k); tell(); }; if (wait > 20) setTimeout(set, wait); else set(); }
}
// → '5s', '3m', '—'
export function lastShare(w, now = Date.now()) {
  const said = Number(w && w.lastSeen) || 0, beat = said > 0 ? said + lag : 0, had = (w && at.get(w.name)) || 0;
  const t = Math.max(had, beat + off <= now ? beat : 0) || beat; return t > 0 ? fmtAgoShort(Math.min(now, t + off), now) : '—';      // one whose beat is still to come doesn't count yet
}
// f is called once a second, and with every share. → how to stop it
export function eachSecond(f) {
  all.add(f); if (!timer) timer = setInterval(tell, 1000);
  return () => { all.delete(f); if (!all.size) { clearInterval(timer); timer = 0; } };
}
