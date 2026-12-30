'use strict';
// Miners taken off the list by hand (3.9.63). Gavin, after he had given a Bitaxe a new name and its old one stood on The Crew:
// "How about a delete button on the offline miner after its offline?"
//
// An offline miner stays on the dashboard for 24 hours after its last share. The pool's own files go on naming it for as long
// as the pool runs, so what was taken off is remembered here, with the time, and stays off until the miner sends a share again.
// Then it is back by itself, with its best share and its counts: nothing of it was thrown away.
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

module.exports = { createRemoved };
