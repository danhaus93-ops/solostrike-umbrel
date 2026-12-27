// Where a pool's light is on the maps of Pulse (ui/src/pool-places.js) and the color of a temperature (ui/src/heat.js),
// both 3.9.54. Gavin, with 12 pools and four lights on the wall: "Pulse only shows a few of the pools even though there
// are 12 or more???" and "Should we color code the miner temp on the wall mode?"
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { crowdOnGlobe, crowds, lights, placeOf, turnTo } from '../../danhaus93-solostrike/ui/src/pool-places.js';
import { heat } from '../../danhaus93-solostrike/ui/src/heat.js';

const UI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui');
const key = (i) => ((i + 1) * 2654435761 % 4294967296).toString(16).padStart(8, '0').repeat(8);
const pools = (n, loc = () => null, own = 2) => Array.from({ length: n }, (_, i) => ({ pubkey: key(i), isOwn: i === own, ...(loc(i) ? { loc: loc(i) } : {}) }));
const WALL = { size: 0.0204, flat: 2.5, top: 84, bottom: -60 };
const nearest = (l, flat) => { let m = Infinity; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) m = Math.min(m, Math.hypot(l[i].x - l[j].x, (l[i].y - l[j].y) / flat)); return m; };

// the app's own map of the world: is a place on land?
const atlas = (() => {
  const t = JSON.parse(fs.readFileSync(path.join(UI, 'public', 'world-atlas-land-50m.json'))), { scale: s, translate: o } = t.transform;
  const arcs = t.arcs.map((a) => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * s[0] + o[0], y * s[1] + o[1]]; }); });
  const ring = (ids) => ids.reduce((r, i) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; return r.concat(r.length ? a.slice(1) : a); }, []);
  return t.objects.land.geometries.flatMap((g) => (g.type === 'Polygon' ? [g.arcs] : g.arcs).flatMap((p) => p.map(ring)));
})();
const onLand = (lat, lon) => { let odd = false; for (const r of atlas) for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i]; if ((a[1] > lat) !== (b[1] > lat) && lon < a[0] + ((lat - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) odd = !odd; } return odd; };

test('a pool that tells its place stands there; every other has a spot of its own on land, always the same', () => {
  assert.deepEqual(placeOf({ pubkey: key(1), loc: [40, -75] }), { lat: 40, lon: -75, told: true });
  const spots = pools(400).map((p) => placeOf(p));
  assert.ok(spots.every((s) => !s.told && onLand(s.lat, s.lon)), JSON.stringify(spots.find((s) => !onLand(s.lat, s.lon))));
  assert.deepEqual(pools(400).map((p) => placeOf(p)), spots);
  assert.ok(new Set(spots.map((s) => `${s.lat} ${s.lon}`)).size > 280, 'they are all over the world');
  for (const half of [(s) => s.lat > 0, (s) => s.lat < 0, (s) => s.lon < -30, (s) => s.lon > 60]) assert.ok(spots.filter(half).length > 40);
  for (const bad of [{ pubkey: 'x', loc: [40] }, { pubkey: 'x', loc: [null, 3] }, { pubkey: 'x', loc: 'here' }, { pubkey: 'x', loc: [NaN, 1] }, {}, null]) { const s = placeOf(bad); assert.ok(!s.told && onLand(s.lat, s.lon), JSON.stringify(bad)); }
});

test('twelve pools are twelve lights, and none hides another', () => {
  // four that tell their place, two of them the same
  const at = { 0: [40, -75], 1: [40, -75], 4: [55, -5], 7: [35, -120] }, l = lights(pools(12, (i) => at[i]), WALL);
  assert.equal(l.length, 12);
  assert.ok(nearest(l, 2.5) >= WALL.size * 0.98, `${nearest(l, 2.5)}`);
  assert.deepEqual([l.at(-1).own, l.filter((p) => p.own).length, l.filter((p) => p.told).length], [true, 1, 4], 'your own is the last: on top');
  // told: where it said, but for a step aside
  for (const [i, [lat, lon]] of Object.entries(at)) { const p = l.find((x) => x.key === key(Number(i))); assert.ok(Math.abs(p.x - (lon + 180) / 360) < 0.02 && Math.abs(p.y - (84 - lat) / 144) < 0.05, `${i}: ${p.x} ${p.y}`); }
  assert.deepEqual(lights(pools(12, (i) => at[i]).reverse(), WALL), l, 'in whatever order they come');
});

test('a crowd: everybody around New York, a hundred, six hundred', () => {
  for (const [n, loc, size] of [[30, () => [40, -75], 0.02], [100, (i) => (i % 2 ? null : [50, 10]), 0.0085], [640, () => null, 0.006]]) {
    const own = { lat: 40, lon: -75 }, list = pools(n, (i) => (i === 2 && n === 30 ? [own.lat, own.lon] : loc(i))), t = Date.now(), l = lights(list, { ...WALL, size });
    assert.equal(l.length, n); assert.ok(nearest(l, 2.5) > size * 0.9, `${n}: ${nearest(l, 2.5) / size}`);
    assert.ok(l.every((p) => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1)); assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`);
    if (n === 30) assert.ok(Math.abs(l.at(-1).x - 105 / 360) < 1e-9 && Math.abs(l.at(-1).y - 44 / 144) < 1e-9, 'your own stays where you put it');
  }
  assert.deepEqual(lights(null), []); assert.deepEqual(lights([null, {}, { workers: 3 }]), []);
});

// Gavin: "How about for pulse pools that overlap in the same exact area just put a x number for those? And show all the others that dont overlap???"
test('on the wall: several in one place are one light with their number, everybody else has one of their own', () => {
  const at = { 0: [40, -75], 1: [40, -75], 3: [40, -75], 5: [50, 5], 6: [50, 10], 8: [35, 140], 9: [-35, 150], 2: [-15, -55] }, list = pools(10, (i) => at[i] || [-25, 25 - 60 * (i % 2)]), l = crowds(list, WALL);
  assert.equal(l.reduce((n, p) => n + p.n, 0), 10, 'none is lost'); const ny = l.find((p) => p.n === 3); assert.ok(Math.abs(ny.x - 105 / 360) < 1e-9 && Math.abs(ny.y - 44 / 144) < 1e-9 && ny.told);
  for (const i of [8, 9]) { const p = l.find((x) => x.key === key(i)); assert.equal(p.n, 1); assert.ok(Math.abs(p.x - (at[i][1] + 180) / 360) < 1e-9, 'where it said, and not moved'); }
  assert.ok(nearest(l, 2.5) >= WALL.size); assert.deepEqual([l.at(-1).own, l.filter((p) => p.own).length], [true, 1]); assert.deepEqual(crowds([...list].reverse(), WALL), l, 'in whatever order they come'); assert.ok(l.every((p) => (p.n > 1 ? 'rlud'.includes(p.side) && p.side : p.side === '')));
  // yours among them: the light stands where yours is
  const mine = crowds(pools(6, (i) => (i === 2 ? [50, 10] : [50, 10 + (i % 3)])), WALL); assert.equal(mine.length, 1); assert.deepEqual([mine[0].n, mine[0].own], [6, true]); assert.ok(Math.abs(mine[0].x - 190 / 360) < 1e-9);
});
test('on the wall with a hundred and with six hundred pools: no two on one another, and every number can be read', () => {
  for (const n of [67, 100, 640]) {
    const t = Date.now(), l = crowds(pools(n, (i) => (i % 3 ? null : [[40, -75], [50, 10], [35, 140]][(i / 3) % 3])), { ...WALL, size: 0.03 }); assert.ok(Date.now() - t < 2500, `${n}: ${Date.now() - t} ms`);
    assert.equal(l.reduce((a, p) => a + p.n, 0), n); assert.ok(nearest(l, 2.5) >= 0.0299, `${nearest(l, 2.5)}`); assert.ok(l.every((p) => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1));
  }
  assert.deepEqual(crowds(null), []); assert.deepEqual(crowds([null, {}, { workers: 3 }]), []);
});
test('on the globe they come apart the closer you look, also those that told the same place', () => {
  const rad = Math.PI / 180, spots = { 0: [40, -75], 1: [40, -75], 3: [40, -75], 4: [50, 5], 5: [50, 10], 6: [-35, 150] }, list = pools(7, (i) => spots[i]).map((p, i) => { const [lat, lon] = spots[i] || [20, 80]; return { pubkey: p.pubkey, isOwn: p.isOwn, realLoc: true, lat: lat * rad, lon: lon * rad, rate: 1 }; });
  const near = (z) => 11 / (140 * z), of = (z) => crowdOnGlobe(list, near(z)).map((p) => p.n).sort((a, b) => b - a);
  assert.deepEqual(of(1), [3, 2, 1, 1]); assert.deepEqual(of(6), [1, 1, 1, 1, 1, 1, 1]); for (const z of [1, 1.7, 2.5, 4, 6]) assert.equal(of(z).reduce((a, b) => a + b, 0), 7);
  const far = crowdOnGlobe(list, near(1)), ny = far.find((p) => p.n === 3); assert.ok(Math.abs(ny.lat / rad - 40) < 1.2 && Math.abs(ny.lon / rad + 75) < 1.6); assert.deepEqual([...ny.them].sort(), [0, 1, 3].map(key).sort()); assert.equal(far.filter((p) => p.isOwn).length, 1);
  // one of yours in a crowd: it stands where yours is
  const mine = crowdOnGlobe([{ pubkey: 'b', lat: 0.7, lon: 1 }, { pubkey: 'a', isOwn: true, lat: 0.72, lon: 1.01 }], 0.2); assert.deepEqual([mine.length, mine[0].isOwn, mine[0].n], [1, true, 2]); assert.ok(Math.abs(mine[0].lat - 0.72) < 1e-9 && Math.abs(mine[0].lon - 1.01) < 1e-9); assert.deepEqual(crowdOnGlobe([], 1), []);
});

test('what is under two fingers stays there while the globe comes closer, wherever anybody lives', () => {
  // seen as the page draws it: turned, leaning, tipped
  const see = (lat, lon, { yaw, pitch, tilt }) => { const v = [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)], [cy, sy, ct, st, cp, sp] = [yaw, tilt, pitch].flatMap((a) => [Math.cos(a), Math.sin(a)]), yx = v[0] * cy + v[2] * sy, yz = v[2] * cy - v[0] * sy, tx = yx * ct - v[1] * st, ty = yx * st + v[1] * ct; return [tx, ty * cp - yz * sp, ty * sp + yz * cp, yz]; };
  let n = 0; for (let lat = -60; lat <= 66; lat += 6) for (let lon = -180; lon < 180; lon += 9) for (const pitch of [-0.5, 0, 0.4]) for (const yaw of [-2, 0.75, 9]) {
    const g = { yaw, pitch, tilt: 23.5 * Math.PI / 180 }, a = [lat * Math.PI / 180, lon * Math.PI / 180], s = see(...a, g); if (s[2] < 0.25 || s[3] < 0) continue; n++;      // (not on its back, nor beyond a pole)
    for (const z of [1.02, 2.5, 6]) { const t = turnTo(g, s[0], s[1], s[0] / z, s[1] / z), q = see(...a, { ...g, ...t }); assert.ok(q[2] > 0 && Math.hypot(q[0] - s[0] / z, q[1] - s[1] / z) < 1e-6, `${lat}, ${lon}, ${pitch}, ${yaw}, ${z}: ${s} → ${q}`); }
  }
  assert.ok(n > 1500, `${n}`); for (const v of [[0, 0, 0, 0], [3, 3, 1, 1], [0.97, 0, 0, 0.97], [0, 1, 0, 0.2]]) { const t = turnTo({ yaw: 1, pitch: 0.1, tilt: 0.41 }, ...v); assert.ok(Number.isFinite(t.yaw) && Math.abs(t.pitch) <= Math.PI / 2, JSON.stringify([v, t])); }
});
test('a temperature: green, then a pale blue, amber from the warning and red from the limit, each miner by its own', () => {
  const th = { amber: 75, red: 80 };
  assert.deepEqual([null, 0, 47, 69.9, 70, 74.9, 75, 79.9, 80, 96].map((t) => heat(t, th)), ['var(--text-2)', 'var(--text-2)', 'var(--green)', 'var(--green)', 'var(--mild)', 'var(--mild)', 'var(--warm)', 'var(--warm)', 'var(--red)', 'var(--red)']);
  assert.deepEqual([54, 55, 60, 65].map((t) => heat(t, { amber: 60, red: 65 })), ['var(--green)', 'var(--mild)', 'var(--warm)', 'var(--red)']);
});

test('in every look the four are four colors, and can be read', () => {
  const css = ['global', 'looks', 'looks-jade', 'looks-roll'].map((f) => fs.readFileSync(path.join(UI, 'src', 'styles', `${f}.css`), 'utf8')).join('\n');
  const vars = (b) => Object.fromEntries([...b.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/g)].map((m) => [m[1], m[2]])), base = vars(css.match(/:root\s*\{([\s\S]*?)\n\}/)[1]), looks = { classic: base };
  for (const m of css.matchAll(/:root\[data-theme="([\w-]+)"\]\s*\{([^}]*)\}/g)) looks[m[1]] = { ...base, ...looks[m[1]], ...vars(m[2]) };
  const card = css.match(/:root\[data-theme="cash-note"\] \.ss-card-chrome,[^{]*\{([^}]*)\}/); looks['cash-note, a card'] = { ...looks['cash-note'], ...vars(card[1]) };
  assert.ok(Object.keys(looks).length > 25, Object.keys(looks).join());
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), lum = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ok = (h) => { const [r, g, b] = rgb(h).map(lin), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459936 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
  const apart = (a, b) => 100 * Math.hypot(...ok(a).map((v, i) => v - ok(b)[i])), contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }, bad = [];
  for (const [name, v] of Object.entries(looks)) {
    for (const [a, b, least] of [['warm', 'green', 9], ['warm', 'red', 9], ['mild', 'warm', 12], ['mild', 'red', 12], ['green', 'red', 12]]) if (apart(v[a], v[b]) < least) bad.push(`${name}: ${a} ${v[a]} and ${b} ${v[b]} ${apart(v[a], v[b]).toFixed(1)}`);
    for (const k of ['warm', 'mild']) if (contrast(v[k], v['bg-surface']) < 4.5) bad.push(`${name}: ${k} on its card ${contrast(v[k], v['bg-surface']).toFixed(2)}`);
  }
  assert.deepEqual(bad, []);
  // and nobody colors a temperature on its own any more
  const src = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? src(path.join(d, e.name)) : /\.jsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
  for (const f of src(path.join(UI, 'src'))) if (!f.endsWith('heat.js')) assert.ok(!/>= ?(th|lim)\.amber ?\? ?'var/.test(fs.readFileSync(f, 'utf8')), f);
});
