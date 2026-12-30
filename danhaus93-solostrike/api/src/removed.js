'use strict';
// Miners taken off the list by hand (3.9.63). Gavin, after he had given a Bitaxe a new name and its old one stood on The Crew:
// "How about a delete button on the offline miner after its offline?"
//
// An offline miner stays on the dashboard for 24 hours after its last share. The pool's own files go on naming it for as long
// as the pool runs, so what was taken off is remembered here, with the time, and stays off until the miner sends a share again.
// Then it is back by itself, with its best share and its counts: nothing of it was thrown away.
const { sameMiner } = require('./worker-name');
const KEEP_MS = 48 * 3600e3;      // by then the 24 hours are over as well

function createRemoved(saved, now = Date.now) {
  const at = new Map();
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    for (const [name, t] of Object.entries(saved)) if (Number.isFinite(t) && t <= now() + 60e3 && now() - t < KEEP_MS) at.set(name, t);
  }
  return {
    add(name) { at.set(name, now()); },
    // Is it still off the list? last: when its last share came, in milliseconds
    has(name, last = 0) {
      const t = at.get(name);
      if (t == null) return false;
      if (last > t) { at.delete(name); return false; }
      return true;
    },
    save() {
      for (const [name, t] of at) if (now() - t >= KEEP_MS) at.delete(name);
      return Object.fromEntries(at);
    },
  };
}

// And by itself, for one that was given another name in the app's own Controls. For the pool a new name is a new miner: the
// old one stood there as offline for a day, after a red line and an alert that it was gone. "When you rename a miner in the
// app's Controls, should the old name leave the list by itself once the new name is mining?" "Yes, add it"
function createRenamed(saved, now = Date.now) {
  const to = new Map();      // the old name → { to: the new one, at: when }
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) for (const [from, r] of Object.entries(saved)) if (r && typeof r.to === 'string' && Number.isFinite(r.at) && now() - r.at < KEEP_MS) to.set(from, { to: r.to, at: r.at });
  return {
    // Controls wrote this username into the miner that is on the list as `from`
    note(from, user) {
      const name = String(user || '').trim(); if (!name) return;
      for (const k of [...to.keys()]) if (sameMiner(k, name)) to.delete(k);      // back to a name it had: that one is wanted again
      if (sameMiner(from, name)) to.delete(from); else to.set(from, { to: name, at: now() });
    },
    // The old names that are off by now, while their miner sends shares under the new one. workers: state.workers
    gone(workers) {
      const out = [];
      for (const [from, r] of to) {
        if (now() - r.at >= KEEP_MS) { to.delete(from); continue; }
        const old = workers[from]; if (!old || old.status !== 'offline') continue;
        if (Object.values(workers).some((w) => w && w.name !== from && w.lastSeen > Math.max(r.at, old.lastSeen || 0) && sameMiner(w.name, r.to))) { to.delete(from); out.push(from); }
      }
      return out;
    },
    save() { return Object.fromEntries(to); },
  };
}

module.exports = { createRemoved, createRenamed };
