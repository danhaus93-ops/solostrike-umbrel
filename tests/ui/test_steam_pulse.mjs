// The Steampunk theme's Pulse (3.9.37): the coils on their deck, how it grows, the
// globe in its stand, and the map that comes with the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const UI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../danhaus93-solostrike/ui');
const at = (f) => pathToFileURL(path.join(UI, 'src', f)).href;

// a stand-in page: a canvas that swallows what is drawn and counts it
const drawn = [];
const context = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : (...a) => { drawn.push([k, a]); }), set: (o, k, v) => { o[k] = v; return true; } });
const canvas = () => ({ width: 0, height: 0, getContext: () => context() });
globalThis.window = { __LS_COIN: 'btc' };
globalThis.document = { createElement: canvas, documentElement: { getAttribute: () => 'steampunk' } };
globalThis.localStorage = { getItem: () => null };
globalThis.Image = class { constructor() { this.complete = true; this.naturalWidth = 100; this.naturalHeight = 100; } addEventListener() {} removeEventListener() {} };
const { places, createCoilDeck } = await import(at('components/steam/CoilDeck.js'));
const { createConstellationCube } = await import(at('constellation-cube.js'));
const { globePlace } = await import(at('components/steam/OldGlobe.js'));
const { jag } = await import(at('components/steam/spark.js'));

test('every pool has its place: yours in the middle of the top floor, the others round it, none on top of another', () => {
  for (const [n, floors] of [[1, 1], [2, 1], [5, 1], [9, 1], [10, 2], [24, 2], [25, 3], [50, 4], [75, 4], [100, 5], [250, 8], [1000, 17], [5000, 38]]) {
    const P = places(n);
    assert.equal(P.list.length, n, `${n} pools, ${n} coils`);
    assert.equal(P.floors, floors, `${n} pools stand on ${floors} floor(s)`);
    assert.deepEqual([P.list[0].x, P.list[0].z, P.list[0].f, P.list[0].own], [0, 0, 1, true]);
    assert.equal(P.list.filter((p) => p.own).length, 1);
    if (n > 300) continue;
    for (let f = 1; f <= floors; f++) {
      const on = P.list.filter((p) => p.f === f && !p.own);
      if (f < floors) assert.equal(on.length, 8 + 7 * (f - 1), `floor ${f} is full before the next one opens`);
      for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) assert.ok(Math.hypot(on[i].x - on[j].x, on[i].z - on[j].z) > 0.74, `${n}: two coils on floor ${f}`);
      if (f > 1) assert.ok(P.radii[f - 1] - P.radii[f - 2] >= 1, 'a floor is wider than the one above by a coil and its plate');
    }
  }
  assert.deepEqual(places(0), { list: [], floors: 1, radii: [0] });
});

test('the whole tower fits its card, and the lightning stays calm, however many pools', () => {
  for (const [W, H] of [[324, 380], [294, 240], [658, 602], [621, 470], [390, 560]]) for (const n of [1, 2, 5, 9, 12, 30, 100, 250]) {
    const deck = createCoilDeck(canvas()), poolWorkers = Array.from({ length: n }, (_, i) => 1 + (i % 6));
    deck.update({ dpr: 2, width: W, height: H, poolWorkers });
    const L = deck.look();
    assert.equal(L.coils.length, n);
    for (const c of L.coils) assert.ok(c.x > -W * 0.02 && c.x + c.w < W * 1.02 && c.y > -4 && c.y + c.h < H + 4, `${n} pools on ${W}x${H}: a coil at ${[c.x, c.y, c.w, c.h].map(Math.round)}`);
    const low = L.floors[L.floors.length - 1];
    assert.ok(low.y + low.r * L.squash + 6 < H && low.r * 2 < W, `${n} pools on ${W}x${H}: its lowest floor`);
    // every pool strikes at once
    deck.update({ dpr: 2, width: W, height: H, poolWorkers, flashPoolIndices: poolWorkers.map((_, i) => i), flashStrikerEvents: [{ poolIdx: 0, strikerIdx: 3 }] });
    assert.ok(deck.look().bolts >= 1 && deck.look().bolts <= 6, `${n}: ${deck.look().bolts} bolts at a time`);
    if (n > 60) assert.equal(L.bulbs.reduce((a, b) => a + b, 0), 0, 'no bulbs when they would be specks');
  }
});

test('it takes everything the card asks of the cubes', () => {
  const cube = createConstellationCube(canvas()), deck = createCoilDeck(canvas());
  for (const k of Object.keys(cube)) assert.equal(typeof deck[k], 'function', k);
  deck.update({ dpr: 1, width: 324, height: 380, poolWorkers: [3, 2, 1, 4] });
  const mine = deck.look().coils.find((c) => c.i === 0);
  assert.equal(deck.hitTestPeer(mine.x + mine.w / 2, mine.y + 12), 0, 'a tap on your coil finds it');
  assert.equal(deck.hitTestPeer(4, 4), -1, 'and beside them none');
  deck.multiplyZoom(100); assert.equal(deck.getZoom(), 8); deck.multiplyZoom(0.0001); assert.equal(deck.getZoom(), 0.6);
  deck.resetView(); assert.equal(deck.getZoom(), 1);
  const app = fs.readFileSync(path.join(UI, 'src', 'App.jsx'), 'utf8');
  assert.ok(app.includes('const meshRenderer = () => (isSteam() ? createCoilDeck : createConstellationCube);'));
  assert.equal((app.match(/createConstellationCube\(/g) || []).length, 0, 'the card and its simulator both ask for the theme\'s own');
  deck.destroy(); assert.equal(deck.isReady(), false);
});

test('lightning starts and ends where it should, and keeps its shape for a blink', () => {
  const a = { x: 10, y: 20 }, b = { x: 110, y: 60 }, p = jag(a, b, 7, 0.2, 0.16);
  assert.deepEqual([p[0], p[p.length - 1].x, Math.round(p[p.length - 1].y)], [a, 110, 60]);
  assert.deepEqual(p, jag(a, b, 7, 0.2, 0.16));
  assert.notDeepEqual(p, jag(a, b, 8, 0.2, 0.16));
});

test('the globe sits in the ring of its stand, the whole of it on the card', () => {
  for (const [W, H] of [[324, 380], [294, 245], [658, 602], [621, 470], [300, 700]]) {
    const P = globePlace(W, H);
    assert.ok(P.x >= -0.5 && P.y >= -0.5 && P.x + 724 * P.k <= W + 0.5 && P.y + 872 * P.k <= H + 0.5, `${W}x${H}`);
    assert.ok(P.r < P.inner && P.inner < P.out && P.r > P.inner * 0.95, 'a hair smaller than the ring');
    assert.ok(P.cx - P.out >= -1 && P.cx + P.out <= W + 1);
  }
});

test('the world map comes with the app: no other server is asked for it, and it shows in Private Mode', () => {
  const topo = JSON.parse(fs.readFileSync(path.join(UI, 'public', 'world-atlas-land-50m.json'), 'utf8'));
  assert.ok(topo.arcs.length > 1000 && topo.objects.land.geometries.length >= 1 && topo.transform.scale.length === 2);
  const app = fs.readFileSync(path.join(UI, 'src', 'App.jsx'), 'utf8');
  assert.ok(app.includes("fetch('/world-atlas-land-50m.json')"));
});

test('strikes nobody sees are not kept to go off all at once', () => {
  const app = fs.readFileSync(path.join(UI, 'src', 'App.jsx'), 'utf8');
  assert.ok(app.includes('if (pendingFlashesRef.current.length > 12) pendingFlashesRef.current.splice(0, pendingFlashesRef.current.length - 12);'), 'while the card is out of sight');
  assert.ok(app.includes('if (!old) pendingFlashesRef.current = [];'), 'and on a globe that shows none');
});
