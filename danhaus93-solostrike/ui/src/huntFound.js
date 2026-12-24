// A block you found, on the Hunt card (3.9.41). Gavin: "Do any of the hunt strike cards show
// something when a block is found?" Until then only the whole screen did, once; the card went
// on as if nothing had happened. Now it takes over when that party is closed, and keeps it for
// a day: components/HuntFound.jsx is what stands on it, components/looks/strikes.js lights
// everything up in the themes with a storm of their own.
export const FOR_A_DAY = 24 * 3600 * 1000;

// The newest block of your own from the last 24 hours, or null. Not one that was lost again
// (orphaned), and on LoneStrike Cash not one solved elsewhere that paid you (external), as
// for the party. A phone whose clock is off by less than a day still shows it.
export function foundLately(blocks, now = Date.now()) {
  let best = null;
  for (const b of Array.isArray(blocks) ? blocks : []) {
    if (!b || !Number.isFinite(b.height) || b.external || b.state === 'orphaned') continue;
    const ts = Number(b.ts || b.timestamp) || 0;
    if (ts > 0 && Math.abs(now - ts) < FOR_A_DAY && (!best || ts > best.ts)) best = { key: String(b.height), height: b.height, ts, block: b };      // its height alone: its time can still be set right, and it isn't found twice
  }
  return best;
}

// What the Hunt shows: nothing while the party is up; Settings' preview for a minute after it
// (preview: { height, ts, until }); else the newest block of the day
export function huntFound({ blocks, party = false, preview = null, now = Date.now() }) {
  if (party) return null;
  if (preview && now < preview.until) return { key: `preview:${preview.ts}`, height: preview.height, ts: preview.ts, block: preview };
  return foundLately(blocks, now);
}

// Where nothing else should land: the box what stands there takes up, with room round it.
// box: { x, y, w, h } in the card's own pixels, or null
export const inTheWay = (box, x, y, room = 14) => !!box && x > box.x - room && x < box.x + box.w + room && y > box.y - room && y < box.y + box.h + room;
