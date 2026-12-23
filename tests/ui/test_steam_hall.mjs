// The machinery behind the cards in the Steampunk theme (3.9.37, components/steam/hall.js):
// the gears that touch run in each other's teeth, and keep doing so.
//   node --test tests/ui/test_steam_hall.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

globalThis.window = globalThis.window || {};
const UI = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../danhaus93-solostrike/ui');
const SRC = path.join(UI, 'src/components/steam/hall.js');
const { train } = await import(SRC);
const mod = (x, m) => ((x % m) + m) % m, DEG = 180 / Math.PI;
const REACH = { a: 0.966, b: 0.935, c: 0.9575 };                 // out to the middle of the teeth, of a gear's outside

// where in its pitch a gear stands at the point where it touches another: .5 is a tooth
const stand = (g, to, t) => mod(((Math.atan2(to.y - g.y, to.x - g.x) * DEG - g.turn - g.dir * t * 360 / g.n) * g.n) / 360, 1);

test('a tooth of the one is in a gap of the other, whenever you look', () => {
  const list = [['a'], ['b', 0, 222], ['c', 1, 182], ['b', 0, 118], ['b', 0, 287], ['a', 2, 31]], G = train(list);
  assert.equal(G.length, list.length);
  list.forEach(([kind, on], i) => {
    if (on === undefined) return;
    const g = G[i], p = G[on];
    assert.ok(Math.abs(Math.hypot(g.x - p.x, g.y - p.y) - (g.r * REACH[kind] + p.r * REACH[p.kind])) < 1e-9, `${i}: they touch at the teeth`);
    assert.equal(g.dir, -p.dir, `${i}: the other way round`);
    for (const t of [0, 0.31, 7.7, 100]) {                       // t: teeth gone by; every gear passes one in the same time
      const s = mod(stand(g, p, t) + stand(p, g, t) - 0.5, 1);
      assert.ok(Math.min(s, 1 - s) < 1e-6, `${i} after ${t} teeth: ${s}`);
    }
  });
});

test('each gear takes as long for a turn as it has teeth, and its picture has that many', () => {
  const js = fs.readFileSync(SRC, 'utf8');
  assert.match(js, /animation-duration:\$\{g\.n \* [\d.]+\}s/);
  assert.match(js, /animation-direction:\$\{g\.dir > 0 \? 'normal' : 'reverse'\}/);
  for (const [k, n] of [['a', 36], ['b', 18], ['c', 28]]) assert.ok(js.includes(`${k}: { n: ${n},`), k);
});

test('it stands still in Performance Mode, and the slider sets how much of it shows', () => {
  const js = fs.readFileSync(SRC, 'utf8'), css = fs.readFileSync(path.join(UI, 'src/styles/global.css'), 'utf8');
  assert.ok(js.includes("if (calm()) hall.setAttribute('data-still', '');"));
  assert.ok(css.includes('#ls-hall[data-still] i { animation:none; }'));
  assert.ok(css.includes('--steam-fill:calc(100% - (100% - var(--card-fill, 60%)) * .7);'));
  assert.equal((css.match(/color-mix\(in srgb, var\(--steam-iron\) var\(--steam-fill\), transparent\)/g) || []).length, 2, 'the cards and the desktop strips');
});

// "Should the steam pass in front and not behind?" (Gavin, Dec 23): components/steam/vapour.js
test('the steam thins out as it climbs, and stops when the engine does', async () => {
  const ink = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  globalThis.document = globalThis.document || { createElement: () => ({ getContext: () => ink }) };
  const { vapour, fade, veil, VEIL, LIFE, MOUTH } = await import(path.join(UI, 'src/components/steam/vapour.js'));
  assert.equal(fade(0), 0); assert.equal(fade(1), 0);
  for (let e = 0.08; e < 1; e += 0.04) assert.ok(fade(e) < fade(e - 0.01) && fade(e) <= 1, `thinner at ${e}`);
  assert.ok(fade(0.6) < 0.35, 'what it passes high up can be read');
  const s = vapour(false), drawn = [], g = { save() {}, restore() {}, rotate() {}, translate(x, y) { this.at = [x - MOUTH[0], y - MOUTH[1]]; }, drawImage(_, __, ___, w) { drawn.push([...this.at, w / 2, this.globalAlpha]); } };
  for (let t = 0; t < 14; t += 1 / 30) s.step(1 / 30, 3.1);
  assert.ok(s.size > 20 && s.size < 110, `${s.size} at once`);
  s.draw(g, -640);
  const high = Math.min(...drawn.map((d) => d[1])), right = drawn.filter((d) => d[1] < -250).map((d) => d[0]);
  assert.ok(high < -330 && high > -640, `as far up as ${high}`);
  assert.ok(right.length && right.reduce((a, b) => a + b, 0) / right.length > 20, 'it leans to the right');
  // where there is no room above the engine it is gone before the edge
  drawn.length = 0; s.draw(g, -200);
  assert.ok(drawn.length && drawn.every(([, y, r]) => y - r * 0.6 > -200), 'never cut off at a line');
  // over the words it covers little more than half, however many billows lie on each other
  const stops = [], q = { setTransform() {}, fillRect() {}, createLinearGradient: (...at) => ({ addColorStop: (o, c) => stops.push([at[1] + (at[3] - at[1]) * o, c]) }) };
  veil(q, 300, 400, 200);
  assert.ok(VEIL <= 0.6); assert.deepEqual(stops, [[178, `rgba(0,0,0,${VEIL})`], [210, '#000']]); assert.equal(q.globalCompositeOperation, 'source-over');
  for (let t = 0; t < LIFE + 0.1; t += 1 / 30) s.step(1 / 30, 0);
  assert.equal(s.size, 0, 'the last of it has gone');
});

test('it has a layer of its own: over the rows, under the engine, and no finger touches it', () => {
  const js = fs.readFileSync(path.join(UI, 'src/components/steam/Engine.jsx'), 'utf8');
  const a = js.indexOf('className="ls-vapour"'), b = js.indexOf('className="ls-engine"');
  assert.ok(a > 0 && b > a, 'before the engine on the page, so behind its stack');
  assert.match(js.slice(a, b), /pointerEvents: 'none'/);
  assert.ok(js.includes('if (!still) blow('), 'none in Performance Mode');
});
