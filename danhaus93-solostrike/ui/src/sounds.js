// Sounds (3.9.51): what is heard, and when. How each sounds is sound-box.js's. Off until they are switched on in
// Settings, Display; heard only where the dashboard is open. Gavin, having tried them: "probably all of them."
const KEY = 'ls_sounds_v1', MIN = 60e3, HOUR = 60 * MIN;
// in the order Settings has them; a share every few seconds is much, so that one has to be picked. So has the quiet at
// night (3.9.56): it was on by itself, and at ten in the evening both apps fell silent. Gavin: "It's not working again!!!!!"
export const KINDS = ['hit', 'best', 'back', 'lost', 'pulse', 'block'];
const DEFAULT = { on: false, vol: 70, night: false, hit: false, best: true, back: true, lost: true, pulse: true, block: true };

export function loadSounds() {
  let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch (_) { /* none yet, or broken */ }
  const s = { ...DEFAULT }; if (o && typeof o === 'object') for (const k of Object.keys(DEFAULT)) if (typeof o[k] === typeof DEFAULT[k]) s[k] = o[k];
  s.vol = Number.isFinite(s.vol) ? Math.max(0, Math.min(100, Math.round(s.vol))) : DEFAULT.vol; return s;
}
export function saveSounds(patch) {
  const s = { ...loadSounds(), ...patch }; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) { /* full, or private */ }
  try { window.dispatchEvent(new Event('ls-sounds')); } catch (_) { /* no window: the tests */ } return s;
}
// Each look has its own set: rock and thunder, brass and steam, coins and a till
export const setOf = (theme, cash) => (/steam/.test(String(theme || '')) ? 'steam' : cash ? 'cash' : 'btc');

// Do they keep quiet now, as they were told to? From ten to seven only your own block is heard
export const quiet = (s, at = new Date()) => { const h = at.getHours(); return !!(s.on && s.night && (h >= 22 || h < 7)); };
export const heard = (kind, s, at = new Date()) => !!(s.on && s[kind] && (kind === 'block' || !quiet(s, at)));

// What happened between one state of the pool and the next: a list of [which, after how many ms]. What was there when
// the page came is no news. For a while after that (or after the connection was gone) miners only come and go because
// the pool itself has just started, so they say nothing. Your own block is told by the party (App.jsx)
const SETTLE = 90e3, BEST_WAITS = 2500, num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0), ms = (t) => (num(t) < 1e12 ? num(t) * 1000 : num(t));
export function createEar() {
  let was = null, since = 0, bestAt = 0, late = null; const rented = new Set(), strikes = new Set();
  const ear = (state, { connected = true, now = Date.now() } = {}) => {
    const s = state || {}; if (!connected || !s._loaded) { was = null; return []; }
    for (const r of Array.isArray(s.rentals) ? s.rentals : []) if (r && r.name) rented.add(r.name);
    const is = { best: num(s.bestshare), miners: new Map((Array.isArray(s.workers) ? s.workers : []).filter((w) => w && w.name).map((w) => [w.name, w.status !== 'offline'])) };
    const ns = s.networkStats, others = ns && ns.enabled && Array.isArray(ns.peers) ? ns.peers.filter((p) => p && !p.isOwn && !p.filtered && p.lastStrike && Number.isFinite(p.lastStrike.height)) : [], out = [];
    if (!was) { was = is; since = now; for (const p of others) strikes.add(p.lastStrike.height); return out; }
    // a new best one: not each of those that come one after another once it was reset, and none that any hour brings
    if (was.best > 0 && is.best > was.best && is.best >= (num(s.hashrate && s.hashrate.current) * 3600) / 2 ** 32 && now - bestAt > MIN) { bestAt = now; late = { d: is.best, at: now }; out.push(['best', BEST_WAITS]); }
    if (now - since > SETTLE) {
      let up = 0, down = 0; for (const [name, on] of is.miners) if (!rented.has(name)) { const before = was.miners.get(name); if (on && !before) up++; if (!on && before) down++; }
      if (down) out.push(['lost', 0]); if (up) out.push(['back', down ? 1600 : 0]);
    }
    // a block somebody on Pulse found, just now and not the one you found
    const own = new Set((Array.isArray(s.blocks) ? s.blocks : []).map((b) => b && b.height)); let found = false;
    for (const { lastStrike: k } of others) if (!strikes.has(k.height)) { strikes.add(k.height); if (!own.has(k.height) && now - ms(k.ts) < 2 * HOUR) found = true; }
    if (found) out.push(['pulse', 0]);
    was = is; return out;
  };
  // 3.9.54: each share is heard on its own beat (share-beat.js), and so are the bells for a new best one. The pool's
  // numbers can be here before that beat, so what they bring waits for it: best() says that the beat has the bells,
  // due() whether they are still to come
  ear.best = (d, hashrate, now = Date.now()) => {
    if (late && now - late.at <= BEST_WAITS && d >= late.d * 0.999) { late = null; return true; }
    if (!was || !(was.best > 0) || !(d > was.best) || d < (num(hashrate) * 3600) / 2 ** 32 || now - bestAt <= MIN) return false; bestAt = now; return true;
  };
  ear.due = () => { const is = !!late; late = null; return is; };
  return ear;
}
