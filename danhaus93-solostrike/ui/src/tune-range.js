// What a miner can be set to on its own page (Controls, Tuning), and what is usual for it (3.9.69).
// Gavin on Dec 31, about to slow down his S19 XP: under its 12,940 mV it said "safe 1100–1200", which is a Bitaxe's, and it
// wouldn't go below 400 MHz, where that board does the same work with less power. So he had to do it somewhere else.
//   → { freq: { full, safe }, volt: { full, safe }, fixed: its power supply sets the voltage, big }
const mv = (n) => Math.round(n);
export function tuneRange(L = {}) {
  const live = Number(L.coreVoltageMv), set = Number(L.coreVoltageSetMv) || live, lo = Number(L.minVoltageMv), hi = Number(L.maxVoltageMv), def = Number(L.defaultCoreVoltageMv);
  // its own bounds, if what it runs at lies within them (some tell those of their power supply); else those of its kind, as in
  // the pool (api/src/miner-control.js, voltageDomainFor), which refuses what lies outside
  const own = lo > 0 && hi > lo && hi < 20000 && (!(live > 0) || (live >= lo && live <= hi)), big = set >= 8000, nano = !big && set >= 2500;
  const full = own ? [mv(lo), mv(hi)] : big ? [11000, 15200] : nano ? [3100, 3900] : [900, 1400];
  // usual: around what its maker gives it. A chip of theirs gets about 1.2 V, and an Antminer has eleven and more of them in a row
  const usual = def > full[0] && def < full[1] ? [mv(def * 0.93), mv(def * 1.04)] : big ? [12000, 13500] : nano ? full : [1100, 1200];
  return { big, fixed: L.voltageFixed === true, volt: { full, safe: [Math.max(full[0], usual[0]), Math.min(full[1], usual[1])] }, freq: big ? { full: [100, 600], safe: [200, 500] } : { full: [400, 700], safe: [450, 600] } };
}
