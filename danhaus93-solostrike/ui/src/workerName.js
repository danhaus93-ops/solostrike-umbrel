// The worker's own name, out of what the engine calls it. Gavin: "Make sure any name will be accepted?" (3.9.57)
// "bc1q….rig1" and "bc1q…_rig1" are both rig1: the engines end the address at the first dot or underscore. After it anything
// can stand, more dots, too ("rig.1"). A name with nothing before it ("living_room") stays whole, and one with nothing after
// the dot is its address. (api/src/worker-name.js is the same for the server.)
const ADDRESS = /^(?:[a-z]+:)?[a-zA-Z0-9]{25,108}$/;
export function ownName(full) {
  const s = String(full == null ? '' : full), i = s.search(/[._]/); if (i < 0) return s;
  const dot = s[i] === '.' || ADDRESS.test(s.slice(0, i)) ? i : s.indexOf('.'); if (dot < 0) return s;
  const own = s.slice(dot + 1); return own.trim() ? own : s.slice(0, dot);
}
