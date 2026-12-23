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
const canvas = (w = 324, h = 380) => ({ width: 0, height: 0, getContext: () => context(), getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }) });
globalThis.window = { __LS_COIN: 'btc' };
globalThis.document = { createElement: canvas, documentElement: { getAttribute: () => 'steampunk' } };
globalThis.localStorage = { getItem: () => null };
globalThis.Image = class { constructor() { this.complete = true; this.naturalWidth = 100; this.naturalHeight = 100; } addEventListener() {} removeEventListener() {} };
const { places, createCoilDeck } = await import(at('components/steam/CoilDeck.js'));
const { createConstellationCube } = await import(at('constellation-cube.js'));
const { globePlace, sail } = await import(at('components/steam/OldGlobe.js'));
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
    assert.ok(L.bulbs.every((b, i) => b === Math.min(poolWorkers[i], i ? (n <= 9 ? 5 : 3) : 14)), `${n} pools: every one has its lights`);
  }
});

test('it takes everything the card asks of the cubes', () => {
  const cube = createConstellationCube(canvas()), deck = createCoilDeck(canvas());
  for (const k of Object.keys(cube)) assert.equal(typeof deck[k], 'function', k);
  deck.update({ dpr: 1, width: 324, height: 380, poolWorkers: [3, 2, 1, 4] });
  const mine = deck.look().coils.find((c) => c.i === 0);
  assert.equal(deck.hitTestPeer(mine.x + mine.w / 2, mine.y + 12), 0, 'a tap on your coil finds it');
  assert.equal(deck.hitTestPeer(4, 4), -1, 'and beside them none');
  deck.multiplyZoom(1000); const close = deck.getZoom(); assert.ok(close >= 4 && close <= 60); deck.multiplyZoom(0.0001); assert.equal(deck.getZoom(), 0.7);
  deck.resetView(); assert.equal(deck.getZoom(), 1);
  const app = fs.readFileSync(path.join(UI, 'src', 'App.jsx'), 'utf8');
  assert.ok(app.includes('const meshRenderer = () => { const art = pulseArt(); return art ? art.deck : createConstellationCube; };'));
  const pulse = fs.readFileSync(path.join(UI, 'src', 'components', 'looks', 'pulse.js'), 'utf8');
  assert.ok(pulse.includes('const STEAM = { deck: createCoilDeck, painted: whenPainted,') && pulse.includes('export const pulseArt = () => (isSteam() ? STEAM :'), 'which in Steampunk are the coils');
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

// "It will move off screen and unable to re center using finger/s. Have to tap reset."
test('fingers: the tower goes where they go, and never off the card', () => {
  const W = 324, H = 380, poolWorkers = Array.from({ length: 100 }, (_, i) => 1 + (i % 5));
  let clock = 1000; const real = performance.now; performance.now = () => clock;
  try {
    const deck = createCoilDeck(canvas(W, H)), draw = () => { clock += 16; deck.update({ dpr: 2, width: W, height: H, poolWorkers }); };
    const touch = (kind, id, x, y) => { clock += 8; return deck.finger(kind, { pointerId: id, clientX: x, clientY: y }); };
    const slide = (paths, steps = 12) => { paths.forEach(([a], i) => touch('down', i, ...a)); for (let k = 1; k <= steps; k++) { paths.forEach(([a, b], i) => touch('move', i, a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps)); draw(); } clock += 200; const out = paths.map((_, i) => touch('up', i, ...paths[i][1])); draw(); return out; };
    // the coil in front under the finger, and where it is after
    const front = (x, y) => deck.look().coils.filter((c) => c.z > 0).sort((a, b) => Math.hypot(a.foot.x - x, a.foot.y - y) - Math.hypot(b.foot.x - x, b.foot.y - y))[0];
    draw();
    const c0 = front(W / 2, 300);
    slide([[[c0.foot.x, c0.foot.y], [c0.foot.x + 30, c0.foot.y]]]);
    const c1 = deck.look().coils.find((c) => c.i === c0.i);
    assert.ok(c1.foot.x - c0.foot.x > 18 && c1.foot.x - c0.foot.x < 40, `turned with the finger: 30 to the right, its coil ${(c1.foot.x - c0.foot.x).toFixed(1)}`);
    // two fingers apart, on the left: closer, and what is between them stays there
    const p0 = front(90, 250), x0 = p0.foot.x, y0 = p0.foot.y;
    slide([[[x0 - 25, y0 - 20], [x0 - 75, y0 - 60]], [[x0 + 25, y0 + 20], [x0 + 75, y0 + 60]]]);
    const p1 = deck.look().coils.find((c) => c.i === p0.i);
    assert.ok(deck.getZoom() > 2.4, 'closer'); assert.ok(Math.hypot(p1.foot.x - x0, p1.foot.y - y0) < 40, `what is between two fingers stays there: moved ${Math.hypot(p1.foot.x - x0, p1.foot.y - y0).toFixed(1)}`);
    // however far it is dragged, it stays in the middle of the card
    for (const [dx, dy] of [[0, -4000], [0, 9000], [5000, 0], [-5000, -300], [3000, 3000]]) {
      slide([[[W / 2, H / 2], [W / 2 + dx, H / 2 + dy]]]);
      const L = deck.look(); assert.ok(Math.abs(L.center - W / 2) < 0.01, 'on the middle line');
      assert.ok(L.coils.some((c) => Math.abs(c.x + c.w / 2 - W / 2) < W / 2 && Math.abs(c.y + c.h / 2 - H / 2) < H * 0.3), `dragged ${dx}, ${dy}: coils still in the middle of the card`);
    }
    // pinched shut: the whole tower, in the middle, without a tap on Reset
    slide([[[40, 60], [150, 180]], [[280, 330], [170, 200]]]); slide([[[40, 60], [150, 180]], [[280, 330], [170, 200]]]);
    for (let k = 0; k < 70; k++) draw();
    const L = deck.look(), fresh = createCoilDeck(canvas(W, H)); fresh.update({ dpr: 2, width: W, height: H, poolWorkers });
    assert.ok(Math.abs(deck.getZoom() - 1) < 1e-6, 'smaller than whole it springs back to whole');
    assert.ok(Math.abs(L.coils[0].foot.x - fresh.look().coils[0].foot.x) < 0.5 && L.coils.every((c) => c.x > -W * 0.03 && c.x + c.w < W * 1.03 && c.y > -8 && c.y + c.h < H + 8), 'and all of it is on the card');
    // a finger that stays after a pinch goes on turning it
    touch('down', 1, 100, 200); touch('down', 2, 200, 260); touch('up', 2, 200, 260); const was = deck.look().coils[40].foot.x; touch('move', 1, 130, 200); draw();
    assert.ok(Math.abs(deck.look().coils[40].foot.x - was) > 2, 'the finger that is left still moves it'); touch('up', 1, 130, 200);
    // taps: one, two; two bring it closer and back
    clock += 900; touch('down', 1, 120, 250); assert.equal(touch('up', 1, 121, 250), 'tap'); clock += 60; touch('down', 1, 120, 250); assert.equal(touch('up', 1, 120, 251), 'tap2');
    deck.closer({ clientX: 120, clientY: 250 }); for (let k = 0; k < 70; k++) draw(); assert.ok(deck.getZoom() > 2); deck.closer({ clientX: 120, clientY: 250 }); for (let k = 0; k < 70; k++) draw(); assert.ok(Math.abs(deck.getZoom() - 1) < 1e-6);
    // Find Me and a tap in the simulator: that coil comes to the middle
    for (const i of [0, 5, 40, 99]) { deck.focusPeer(i); for (let k = 0; k < 70; k++) draw(); const c = deck.look().coils.find((q) => q.i === i); assert.ok(Math.abs(c.x + c.w / 2 - W / 2) < 3 && Math.abs(c.y + c.h / 2 - H / 2) < H * 0.12 && c.h > H * 0.45, `coil ${i} comes up: ${[c.x + c.w / 2, c.y + c.h / 2, c.h].map(Math.round)}`); }
  } finally { performance.now = real; }
  const app = fs.readFileSync(path.join(UI, 'src', 'App.jsx'), 'utf8');
  for (const k of ['down', 'move', 'up', 'cancel']) assert.ok(app.includes(`meshFinger('${k}', e)`), `the card hands it: ${k}`);
});

// "The airship on the globe is disappearing/flickering and looks flat. No 3d shape to it."
test('the airship is always in sight, inside the ring, and turns round in the air', () => {
  const step = 0.05; let last = sail(0), near = 0, far = 9, most = 0;
  for (let t = 0; t <= 120; t += step) {
    const s = sail(t), wide = 0.31 * s.size * (Math.cos(s.turn) + 0.45);
    assert.ok(Math.hypot(Math.abs(s.x) + wide * 0.8, s.y) < 1, `at ${t.toFixed(1)} s it is ${s.x.toFixed(2)}, ${s.y.toFixed(2)}: in front of the globe, inside its ring`);
    assert.ok(Math.hypot(s.x - last.x, s.y - last.y) < 0.006, 'it glides, it does not jump');
    // which side of it is seen changes little by little too, and it is turned round in a mirror only with its nose or its tail towards us
    assert.ok(Math.abs(s.turn - last.turn) < 0.03, `at ${t.toFixed(1)} s it turns ${(s.turn - last.turn).toFixed(3)}`);
    if (s.right !== last.right) assert.ok(Math.abs(s.turn) > 1.5, 'the other way only end on');
    near = Math.max(near, s.size); far = Math.min(far, s.size); most = Math.max(most, Math.abs(s.turn)); last = s;
  }
  assert.ok(near / far > 1.25 && most > 1.55, 'larger when near, and seen from every side');
  const src = fs.readFileSync(path.join(UI, 'src', 'components', 'steam', 'OldGlobe.js'), 'utf8'), app = fs.readFileSync(path.join(UI, 'src', 'App.jsx'), 'utf8');
  for (const f of ['ship', 'ship-cash']) { const b = fs.readFileSync(path.join(UI, 'public', 'steam', f + '.webp')); const x = b.indexOf('VP8X'); assert.ok(x > 0); assert.deepEqual([1 + b.readUIntLE(x + 12, 3), 1 + b.readUIntLE(x + 15, 3)], [224 * 8, 155 * 8], 'sixty-one sides, eight in a row'); }
  assert.ok(src.includes("const SHIP = { w: 224, h: 155, cols: 8, last: 60,"));
  assert.equal((app.match(/\.ship\(/g) || []).length, 1, 'drawn once, over everything: nothing hides it');
});

test('the cubes of the other themes are not lost off the card either', () => {
  const W = 324, H = 380, poolWorkers = Array.from({ length: 50 }, (_, i) => 1 + (i % 4)), cube = createConstellationCube(canvas(W, H)), draw = () => cube.update({ dpr: 1, width: W, height: H, poolWorkers, dt: 0.016 });
  const middle = () => { const p = cube.getPoolScreenPositions(W, H); return [p.reduce((a, q) => a + q.x, 0) / p.length, p.reduce((a, q) => a + q.y, 0) / p.length]; };
  draw(); const [x0, y0] = middle();
  cube.multiplyZoom(4); draw();
  for (const [dx, dy] of [[4000, 0], [-9000, 3000], [0, -9000]]) { cube.addRotation(dx, dy); draw(); const p = cube.getPoolScreenPositions(W, H); assert.ok(p.some((q) => Math.abs(q.x - W / 2) < W * 0.5 && Math.abs(q.y - H / 2) < H * 0.5), 'some of it is still on the card'); }
  cube.multiplyZoom(0.25); draw(); const [x1, y1] = middle();
  assert.ok(Math.hypot(x1 - x0, y1 - y0) < 2, `out again it is in the middle: ${[x1 - x0, y1 - y0].map((v) => v.toFixed(1))}`);
});

// Drawing the map in the browser held things up each time the globe was opened, for twenty
// seconds on a computer without a graphics card: it is a picture now (ui/tools/bake_old_map.py)
test('the globe wears its map as a picture: bare paper until it is here, the plain map if it never comes', async () => {
  const src = fs.readFileSync(path.join(UI, 'src/components/steam/OldGlobe.js'), 'utf8');
  assert.ok(!/Path2D|createImageData|stroke\(land\)/.test(src), 'nothing of it is drawn by the app');
  const images = [], was = [globalThis.Image, globalThis.document];
  globalThis.Image = class { constructor() { this.on = {}; this.complete = false; this.naturalWidth = 0; images.push(this); } addEventListener(k, f) { (this.on[k] = this.on[k] || []).push(f); } say(k) { (this.on[k] || []).forEach((f) => f()); } };
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
  try {
    const fresh = async (n) => { images.length = 0; const m = await import(`${path.join(UI, 'src/components/steam/OldGlobe.js')}?skin=${n}`); return m.globeSkin; };
    const worn = [], renderer = { isReady: () => true, setTexture: (t) => worn.push(t) };
    // it comes
    let skin = await fresh(1);
    const paper = skin(renderer, () => 'plain'), map = images.find((im) => /\/steam\/map(-cash)?\.webp\?v=[0-9a-f]{8}$/.test(im.src));
    assert.ok(map); assert.deepEqual([paper.width, paper.height], [1, 1]);
    map.complete = true; map.naturalWidth = 2048; map.say('load');
    assert.deepEqual(worn, [map]);
    assert.equal(skin(renderer, () => 'plain'), map, 'and the next time it is there at once');
    // it doesn't
    worn.length = 0; skin = await fresh(2); skin(renderer, () => 'plain');
    const lost = images.find((im) => /map/.test(im.src)); lost.complete = true; lost.say('error');
    assert.deepEqual(worn, ['plain']);
    assert.equal(skin(renderer, () => 'plain'), 'plain', 'nor is it waited for again');
  } finally { [globalThis.Image, globalThis.document] = was; }
});
