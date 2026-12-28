// One beat for every share that lands (3.9.54; the server's side is api/src/share-beat.js). The sounds, The Hunt and
// "Last share" all keep to it, so they come at the same moment. Gavin: "Should we have the pick axe strike and bolts
// match the actual shares?" So nothing strikes in The Hunt but a share, and each says how good it was: "Can it also
// include the shares difficulty? Like you did for the Greenbacks rental card tip the scale?"
//
// A beat: { id, at: when it is due (performance.now()), n: how many shares it is, d: the best one's difficulty or 0,
// nonce, hash, who: the best one's nonce, what its hash begins with and whose it is (null or '' where nobody says; 3.9.55),
// best: is that the pool's new best, rented: [[a rental's name, how many of them are its, the best one's difficulty], …] }.
// It is told about a second ahead: a pickaxe has to come first.
const list = [], ears = new Set(), early = new Set(); let id = 0;
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// what the pool sends: [[due in ms, how many, difficulty, 1 for a new best, the rentals' of them, [nonce, hash, whose]], …]
export function heardBeats(from, now = clock()) {
  for (const x of Array.isArray(from) ? from : []) {
    if (!Array.isArray(x) || !(x[1] > 0)) continue;
    const [nonce, hash, who] = Array.isArray(x[5]) ? x[5] : [];
    const b = { id: ++id, at: now + Math.max(0, Math.min(5000, Number(x[0]) || 0)), n: Math.round(x[1]), d: Math.max(0, Number(x[2]) || 0), best: !!x[3], nonce: nonce >>> 0 === nonce ? nonce : null, hash: /^[0-9a-f]{12,64}$/.test(hash || '') ? hash : '', who: typeof who === 'string' ? who : '', rented: (Array.isArray(x[4]) ? x[4] : []).filter((r) => Array.isArray(r) && r[0] && r[1] > 0) };
    list.push(b); for (const f of early) f(b); if (ears.size) setTimeout(() => { for (const f of ears) f(b); }, b.at - now);
  }
  while (list.length && list[0].at < now - 5000) list.shift();
}
// f is called with each beat as it is due, or as soon as it is known: a sound has to be ready first. → how to stop it
export function onBeat(f) { ears.add(f); return () => { ears.delete(f); }; }
export function onBeatSoon(f) { early.add(f); return () => { early.delete(f); }; }
// For a picture that is drawn: → a function that gives, at every frame, the beats that are new since the frame before,
// as soon as they are known. Those that passed while it stood still are left out
export function beatFeed() {
  let had = id; return (now = clock()) => { if (had === id) return []; const out = list.filter((b) => b.id > had && b.at > now - 120); had = id; return out; };
}

// How good a share is, 0 to 1: by how long this pool takes, on average, to find one like it. Three seconds is nothing,
// an hour is as good as it gets, and so is a new best. So a great strike is as rare for a Bitaxe as for a farm
const T32 = 2 ** 32, WEAK = 3, GREAT = 3600;
export function strength(b, hashrate) {
  if (b.best) return 1; const hr = Number(hashrate) || 0; if (!(b.d > 0) || !(hr > 0)) return 0;
  return Math.max(0, Math.min(1, Math.log(((b.d * T32) / hr) / WEAK) / Math.log(GREAT / WEAK)));
}
export const GOLD = 0.55, MEGA = 0.92;      // from about two minutes on, and from about half an hour on

// What the picture on the screen strikes with: 'bolt', 'pick' or ''. A share sounds like what is seen (sound-box.js)
let seen = '', seenAt = -1e9;
export const strikesWith = (what, now = clock()) => { seen = what; seenAt = now; };
export const struckWith = (now = clock()) => (now - seenAt < 400 ? seen : '');

// A rental's card on the screen: { name, hashrate, sound }. There its shares are seen and sound like its picture, and
// nothing else is heard: not even a share of your own miners, for nothing is seen of it (Sounds.jsx).
// Gavin: "Shouldnt the make it rain rental card sound like an actual tesla coil or electrical of some kind? Not pings!"
const cards = new Set(), played = new Set();
export function onRentalCard(f) { cards.add(f); return () => { cards.delete(f); }; }      // f: → the card, or null while it can't be seen
export function rentalOnScreen() { for (const f of cards) { const c = f(); if (c) return c; } return null; }
// one that a card shows by itself, because no beat told of it: the preview's in Settings, and a pool that says no names yet
export function onCardShare(f) { played.add(f); return () => { played.delete(f); }; }
export const cardShare = (s) => { for (const f of played) f(s); };
