// Where a pool's light is on the maps of Pulse (3.9.54): the globe's, wall mode's and Performance Mode's.
//
// A pool tells its place only if its owner has picked one, and then to within five degrees. The globe always had the
// others somewhere on land, by chance and at every visit somewhere else; the two flat maps left them out. Gavin, with
// four lights in front of him: "Pulse only shows a few of the pools even though there are 12 or more???" Now every
// pool has a light on every map, one without a place of its own always at the same spot, by its key.

// Land, in rows three degrees apart from 58.5 north to 46.5 south: the latitude, then from which longitude to which.
// Made from the globe's own map (Natural Earth, public domain), a degree in from the coasts on every side
const LAND = '58.5 -132 -96 -75 -71 30 138/55.5 -128 -90 -75 -64 23 134 157 159/52.5 -126 -84 -77 -62 11 13 16 136'
  + '/49.5 -121 -72 3 138/46.5 -121 -76 1 11 16 28 41 46 55 136/43.5 -123 -72 0 2 20 26 43 45 54 129'
  + '/40.5 -122 -78 -7 -2 43 47 56 118/37.5 -120 -79 38 47 56 116/34.5 -116 -81 1 9 37 118'
  + '/31.5 -111 -92 -85 -83 -8 13 36 47 51 119/28.5 -109 -99 -8 31 37 47 54 119/25.5 -106 -99 -12 32 39 49 69 117'
  + '/22.5 -104 -99 -14 34 41 57 74 85 94 106/19.5 -102 -99 -15 36 43 55 74 83 96 104'
  + '/16.5 -92 -90 -15 37 44 50 75 79 99 105/13.5 -15 39 77 79 104 108/10.5 -12 41/7.5 -75 -63 -9 1 6 48'
  + '/4.5 -76 -59 11 45/1.5 -76 -52 11 42 113 116/-1.5 -78 -54 11 39 112 115/-4.5 -79 -41 14 37'
  + '/-7.5 -77 -37 15 37/-10.5 -76 -39 15 38/-13.5 -74 -41 15 39/-16.5 -70 -41 14 36 130 135'
  + '/-19.5 -69 -42 15 33 124 145/-22.5 -69 -47 16 34 117 148/-25.5 -69 -50 17 31 116 150'
  + '/-28.5 -69 -51 19 30 116 152/-31.5 -70 -60 -57 -54 20 27 117 124 139 151/-34.5 -70 -60 141 149/-37.5 -71 -61'
  + '/-40.5 -71 -67/-43.5 -71 -67/-46.5 -72 -69';
// → [[lon, lat], …], as many to the area in the north as at the equator
const spotsOnLand = () => LAND.split('/').flatMap((row) => {
  const [lat, ...run] = row.split(' ').map(Number), step = 3 / Math.cos((lat * Math.PI) / 180), out = [];
  for (let i = 0; i < run.length; i += 2) for (let lon = run[i] + ((run[i + 1] - run[i]) % step) / 2; lon <= run[i + 1]; lon += step) out.push([lon, lat]);
  return out;
});
let land = null;
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ (h >>> 15)) >>> 0; };

// → { lat, lon, told }: told by the pool, or a spot of its own
export function placeOf(peer) {
  const at = peer && peer.loc; if (Array.isArray(at) && at.length === 2 && Number.isFinite(at[0]) && Number.isFinite(at[1])) return { lat: at[0], lon: at[1], told: true };
  if (!land) land = spotsOnLand();
  // a little off its row and its neighbors, so that many of them don't stand in lines
  const h = hash(String((peer && peer.pubkey) || '')), [lon, lat] = land[h % land.length], off = hash(`${h}`);
  return { lat: lat + ((off % 201) / 100 - 1), lon: lon + (((off >>> 9) % 161) / 100 - 0.8), told: false };
}

const flatOut = (peers, { flat, top, bottom }) => (Array.isArray(peers) ? peers : []).filter((p) => p && (p.pubkey || p.isOwn)).map((p) => { const at = placeOf(p); return { key: p.pubkey || 'you', own: !!p.isOwn, told: at.told, x: (at.lon + 180) / 360, y: (top - at.lat) / (top - bottom) / flat }; })
  .sort((a, b) => (a.own === b.own ? (a.key < b.key ? -1 : 1) : a.own ? 1 : -1));

// All of them on a flat map → [{ key, own, told, x, y }], x and y from 0 to 1. size: how wide a light is, for a map as
// wide as 1; flat: the map's width by its height; from the latitude `top` down to `bottom`. Several in one place, as
// everybody around New York, are moved apart until each is seen; your own stays, and is the last: it lies on top
export function lights(peers, { size = 0.02, flat = 2, top = 90, bottom = -90 } = {}) {
  const list = flatOut(peers, { flat, top, bottom });
  const low = 1 / flat, edge = size / 2, keep = (v, most) => Math.max(edge, Math.min(most - edge, v));
  for (let turn = 0, moved = true; turn < (list.length > 200 ? 40 : 90) && moved; turn++) {
    moved = false;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]; let dx = b.x - a.x, dy = b.y - a.y; if (Math.abs(dx) >= size || Math.abs(dy) >= size) continue;
      const far = Math.hypot(dx, dy); if (far >= size) continue;
      if (far < 1e-6) { const k = (i * 7 + j) * 2.4; dx = Math.cos(k); dy = Math.sin(k); } else { dx /= far; dy /= far; }      // on the very same spot: any way will do
      const push = (size - far) * 1.04, mine = b.own ? 1 : 0.5; a.x -= dx * push * mine; a.y -= dy * push * mine; b.x += dx * push * (1 - mine); b.y += dy * push * (1 - mine); moved = true;
    }
    for (const p of list) { p.x = keep(p.x, 1); p.y = keep(p.y, low); }
  }
  return list.map((p) => ({ ...p, y: p.y * flat }));
}

// Those that would lie on one another are one light that says how many it is (3.9.54). Gavin, about wall mode's map:
// "How about for pulse pools that overlap in the same exact area just put a x number for those? And show all the
// others that dont overlap???" And then: "Should we do this for the globe as well?"
//
// list: whatever stands somewhere; far(a, b): how far apart two are; middle(list): where they stand together. Each goes
// to the one that is closest to it, over and over, until all are at least `near` apart. → [{ at, n, them }]
function join(list, near, far, middle) {
  let out = list.map((p) => ({ at: p, n: 1, them: [p] }));
  for (;;) {
    const pairs = []; for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const d = far(out[i].at, out[j].at); if (d < near) pairs.push([d, i, j]); }
    if (!pairs.length) return out;
    const done = new Set(), gone = new Set(); pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    for (const [, i, j] of pairs) if (!done.has(i) && !done.has(j)) { done.add(i); done.add(j); gone.add(j); const them = out[i].them.concat(out[j].them); out[i] = { at: middle(them), n: them.length, them }; }
    out = out.filter((_, i) => !gone.has(i));
  }
}
// on a flat map, as lights() has it → [{ key, own, told, x, y, n, side }]; one with your own pool in it stands where yours
// is. word: how wide and how high "×12" is there; side: 'r', 'l', 'u' or 'd', where it has room beside its light
export function crowds(peers, { size = 0.02, flat = 2, top = 90, bottom = -90, word = [0.05, 0.032] } = {}) {
  const mean = (them, k) => them.reduce((a, p) => a + p[k], 0) / them.length, low = 1 / flat, edge = size / 2;
  const all = join(flatOut(peers, { flat, top, bottom }), size, (a, b) => Math.hypot(a.x - b.x, a.y - b.y), (them) => them.find((p) => p.own) || { x: mean(them, 'x'), y: mean(them, 'y') })
    .map(({ at, n, them }) => ({ key: them[0].key, own: them.some((p) => p.own), told: them.some((p) => p.told), n, x: Math.max(edge, Math.min(1 - edge, at.x)), y: Math.max(edge, Math.min(low - edge, at.y)), side: '' }));
  const [w, h] = word, box = (p, s) => (s === 'r' ? [p.x + edge * 0.6, p.y - h * 0.7, p.x + edge + w, p.y + h * 0.3] : s === 'l' ? [p.x - edge - w, p.y - h * 0.7, p.x - edge * 0.6, p.y + h * 0.3] : s === 'u' ? [p.x - w / 2, p.y - edge - h, p.x + w / 2, p.y - edge * 0.6] : [p.x - w / 2, p.y + edge * 0.6, p.x + w / 2, p.y + edge + h]);
  const said = [], over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), r = edge * 0.75;
  for (const p of [...all].sort((a, b) => b.n - a.n)) {
    if (p.n < 2) continue; let best = null;
    for (const s of 'rlud') { const q = box(p, s), out = q[0] < 0 || q[2] > 1 || q[1] < 0 || q[3] > low ? w * h : 0, bad = out + all.reduce((a, o) => a + (o === p ? 0 : over(q, [o.x - r, o.y - r, o.x + r, o.y + r])), 0) + 2 * said.reduce((a, o) => a + over(q, o), 0); if (!best || bad < best.bad - 1e-9) best = { s, q, bad }; }
    p.side = best.s; said.push(best.q);
  }
  return all.map((p) => ({ ...p, y: p.y * flat })).sort((a, b) => a.own - b.own);
}
// On the globe: pools: [{ pubkey, isOwn, lat, lon, … }], in radians; near: as an angle, so it gets smaller the closer you
// look, and they come apart. A place that was told is good to five degrees: those in one stand round it, a degree and a
// half apart, or no zoom could part them → the same, with n and `them`, the keys
export function crowdOnGlobe(pools, near) {
  const at = new Map(), up = (p) => [Math.cos(p.lat) * Math.sin(p.lon), Math.sin(p.lat), Math.cos(p.lat) * Math.cos(p.lon)];
  const list = [...pools].sort((a, b) => (a.isOwn === b.isOwn ? (String(a.pubkey) < String(b.pubkey) ? -1 : 1) : a.isOwn ? -1 : 1)).map((p) => {
    const spot = `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`, k = at.get(spot) || 0; at.set(spot, k + 1); if (!k) return { p, v: up(p) };
    const r = 0.026 * Math.sqrt(k), a = k * 2.4, lat = Math.max(-1.5, Math.min(1.5, p.lat + r * Math.sin(a))), lon = p.lon + (r * Math.cos(a)) / Math.max(0.2, Math.cos(p.lat)); return { p: { ...p, lat, lon }, v: up({ lat, lon }) };
  });
  const far = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.v[0] * b.v[0] + a.v[1] * b.v[1] + a.v[2] * b.v[2])));
  const middle = (them) => { const own = them.find((x) => x.p.isOwn); if (own) return own; const v = [0, 1, 2].map((i) => them.reduce((s, x) => s + x.v[i], 0)), l = Math.hypot(...v) || 1; return { v: v.map((x) => x / l) }; };
  return join(list, near, far, middle).map(({ at: { v }, n, them }) => { const own = them.find((x) => x.p.isOwn), p = (own || them[0]).p; return { ...p, isOwn: !!own, realLoc: them.some((x) => x.p.realLoc), lat: Math.asin(Math.max(-1, Math.min(1, v[1]))), lon: Math.atan2(v[0], v[2]), n, them: them.map((x) => x.p.pubkey) }; });
}

// The globe is turned (yaw), leans (tilt) and is tipped towards you (pitch), in this order. What is seen at x, y (in
// radii from its middle, y upwards) is to be at x2, y2 instead, as when it comes closer under two fingers: → how it
// has to be turned and tipped for that
export function turnTo({ yaw = 0, pitch = 0, tilt = 0 }, x, y, x2, y2) {
  const edge = (a, b) => { const q = Math.hypot(a, b); return q > 0.97 ? [(a * 0.97) / q, (b * 0.97) / q] : [a, b]; }, hold = (v, m) => Math.max(-m, Math.min(m, v));
  [x, y] = edge(x, y); [x2, y2] = edge(x2, y2); const z = Math.sqrt(1 - x * x - y * y), cp = Math.cos(pitch), sp = Math.sin(pitch), ct = Math.cos(tilt), st = Math.sin(tilt);
  const h = y * cp + z * sp, c = z * cp - y * sp, a = x * ct + h * st, up = h * ct - x * st, flat = Math.hypot(a, c); if (flat < 1e-4) return { yaw, pitch };      // it is a pole
  const a2 = hold((x2 + up * st) / ct, flat), c2 = Math.sqrt(Math.max(0, flat * flat - a2 * a2)) * (c < 0 ? -1 : 1), h2 = a2 * st + up * ct, q = Math.hypot(h2, c2) || 1; let by = Math.atan2(a2, c2) - Math.atan2(a, c); if (by > Math.PI) by -= 2 * Math.PI; if (by < -Math.PI) by += 2 * Math.PI;
  return { yaw: yaw + by, pitch: hold(Math.atan2(h2, c2) - Math.asin(hold(y2 / q, 1)), Math.PI / 2) };
}
