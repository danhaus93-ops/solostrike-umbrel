// v3.9.5: which OS each Pulse pool runs on.
//
// From 3.9.5 every broadcast says 'umbrel' or 'startos' (the API passes it on
// as peer.os); older versions say nothing, so their pools get no badge. Your
// own pool's OS is known here even before its broadcast comes back.

const NAMES = { umbrel: 'Umbrel', startos: 'StartOS' };

// The badge on a Strikers row: 'Umbrel', 'StartOS', or null for none.
export function platformName(peer, ownPlatform) {
  if (!peer) return null;
  return NAMES[peer.os] || (peer.isOwn ? NAMES[ownPlatform] : null) || null;
}

// The pools by OS, as [{ key, name, count }]: most pools first, OSes with none
// left out, and last the pools on versions too old to say (key 'unknown',
// name null; the dashboard labels it). null while no pool says its OS, so the
// panel doesn't show only old versions.
export function platformSplit(platforms) {
  if (!platforms || typeof platforms !== 'object') return null;
  const count = (k) => Math.max(0, Math.floor(Number(platforms[k]) || 0));
  const rows = Object.keys(NAMES)
    .map((key) => ({ key, name: NAMES[key], count: count(key) }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count);
  if (!rows.length) return null;
  if (count('unknown') > 0) rows.push({ key: 'unknown', name: null, count: count('unknown') });
  return rows;
}
