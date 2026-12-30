'use strict';
// The worker's own name, out of what the engine calls it. Gavin: "Make sure any name will be accepted?" (3.9.57)
// "bc1q….rig1" and "bc1q…_rig1" are both rig1: the engines end the address at the first dot or underscore. After it anything
// can stand, more dots, too ("rig.1"). A name with nothing before it ("living_room") stays whole, and one with nothing after
// the dot is its address. (ui/src/workerName.js is the same for the pages.)
const ADDRESS = /^(?:[a-z]+:)?[a-zA-Z0-9]{25,108}$/;
function ownName(full) {
  const s = String(full == null ? '' : full), i = s.search(/[._]/); if (i < 0) return s;
  const dot = s[i] === '.' || ADDRESS.test(s.slice(0, i)) ? i : s.indexOf('.'); if (dot < 0) return s;
  const own = s.slice(dot + 1); return own.trim() ? own : s.slice(0, dot);
}

// The name alone, and the address before it, however they were typed: with bitcoincash: or without, and "(SV2)" behind it or
// not (3.9.60). Two that are the same miner's: one of them may stand without its address
const plainName = (key) => ownName(key).replace(/ \(SV2\)$/, '').replace(/^[a-z]+:(?=[a-z0-9]{40})/i, '');
const addressIn = (key) => { const s = String(key), own = ownName(s); return own === s ? '' : s.slice(0, s.length - own.length - 1).replace(/^[a-z]+:/i, '').toLowerCase(); };
function sameMiner(a, b) { const x = addressIn(a), y = addressIn(b); return plainName(a) === plainName(b) && (!x || !y || x === y); }

module.exports = { ownName, plainName, addressIn, sameMiner };
