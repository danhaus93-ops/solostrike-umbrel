// Pulse's globe in LoneStrike Cash's own looks (3.9.39): a round marker for every pool, lying
// on the globe, and nothing that flies from one to another. Steampunk keeps its lightning.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const UI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../danhaus93-solostrike/ui');
const at = (f) => pathToFileURL(path.join(UI, 'src', f)).href;

// a stand-in page: a canvas that notes what is drawn, and where
let still = false; const seen = [];
const context = () => { const o = { globalAlpha: 1 }; return new Proxy(o, { get: (t, k) => (k in t ? t[k] : k === 'getTransform' ? () => ({ a: 2 }) : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : (...a) => { seen.push([k, a, o.globalAlpha]); }), set: (t, k, v) => { t[k] = v; return true; } }); };
const canvas = () => ({ width: 0, height: 0, made: true, getContext: context });
globalThis.window = { __LS_COIN: 'bch' };
globalThis.document = { createElement: canvas, documentElement: { getAttribute: () => 'cash-note' } };
globalThis.localStorage = { getItem: (k) => (k === 'ss_performance_mode_v1' && still ? 'true' : null) };
globalThis.Image = class { constructor() { this.complete = true; this.naturalWidth = 1200; this.naturalHeight = 160; } addEventListener() {} };
const G = await import(at('components/looks/globes.js')), old = await import(at('components/steam/OldGlobe.js'));
const LOOKS = { Greenback: G.noteGlobe, 'The Vault': G.vaultGlobe, 'High Roller': G.rollGlobe, 'Jade Temple': G.jadeGlobe };

// a pool's marker: how wide it is drawn, where its middle is, how clearly, and how narrow it is seen
const marker = (globe, how = {}, x = 200, y = 200) => {
  const c = context(), draw = () => globe.lamp(c, x, y, { cx: 200, cy: 200, r: 130 }, how); draw(); seen.length = 0; draw();       // its picture is made on first use; what is noted is the second time
  const put = seen.find(([k, a]) => k === 'drawImage' && a[0].made), moves = seen.filter(([k]) => k === 'translate'); assert.ok(put, 'a marker is drawn'); assert.equal(moves.length, 1, 'and stays where it is put');
  return { wide: put[1][3], middle: [moves[0][1][0] + put[1][1] + put[1][3] / 2, moves[0][1][1] + put[1][2] + put[1][4] / 2], alpha: put[2], flat: seen.find(([k]) => k === 'scale')[1][0], turn: seen.find(([k]) => k === 'rotate')[1][0], strokes: seen.length };
};

test('nothing flies from one pool to another in the four looks; Steampunk keeps its lightning', () => {
  for (const [name, globe] of Object.entries(LOOKS)) { assert.equal(globe.bolt, undefined, name); assert.equal(typeof globe.lamp, 'function'); assert.equal(typeof globe.ship, 'function'); }
  assert.equal(typeof old.drawBolt, 'function');
  const app = fs.readFileSync(path.join(UI, 'src', 'App.jsx'), 'utf8'); assert.ok(app.includes('if (!art.bolt) continue;'), 'a share lights its pool up, and that is all');
  const src = fs.readFileSync(path.join(UI, 'src', 'components', 'looks', 'globes.js'), 'utf8'); for (const gone of ['capsule.webp', 'card.webp', 'noteFace']) assert.ok(!src.includes(gone), `${gone} is not fetched for the globe any more`);
});

test('each pool has a marker, its middle where the pool is; yours is the larger one', () => {
  for (const [name, globe] of Object.entries(LOOKS)) {
    const a = marker(globe, { many: 6 }), own = marker(globe, { many: 6, own: true });
    for (const m of [a, own]) assert.ok(Math.hypot(m.middle[0] - 200, m.middle[1] - 200) < 0.01, `${name}: ${m.middle}`);
    assert.ok(a.wide / 1.35 >= 8 && a.wide / 1.35 <= 13, `${name}: ${a.wide / 1.35} px across, small and still to be seen`); assert.ok(own.wide > a.wide * 1.3, `${name}: yours stands out`);
  }
});

test('the more pools, the smaller the markers, down to a size that can still be seen', () => {
  for (const [name, globe] of Object.entries(LOOKS)) {
    const wide = [1, 12, 40, 100, 300].map((many) => marker(globe, { many }).wide); assert.equal(wide[0], wide[1], `${name}: up to twelve they are full size`);
    for (let i = 2; i < wide.length; i++) assert.ok(wide[i] < wide[i - 1], `${name}: ${wide}`); assert.ok(wide.at(-1) / 1.35 > 4, `${name}: ${wide.at(-1) / 1.35} px with 300 pools`);
    assert.ok(marker(globe, { many: 300, own: true }).wide / 1.35 > 12, `${name}: yours is never lost among them`);
  }
});

test('they lie on the globe: narrower where it turns away, and faded in there, so none pops up', () => {
  for (const globe of Object.values(LOOKS)) {
    const mid = marker(globe, { z: 1 }), edge = marker(globe, { z: 0.02 }, 325, 200), top = marker(globe, { z: 0.02 }, 200, 72);
    assert.equal(mid.flat, 1); assert.ok(edge.flat < 0.4 && top.flat < 0.4); assert.ok(edge.alpha < 0.4 && mid.alpha === 1);
    assert.ok(Math.abs(edge.turn) < 0.01 && Math.abs(top.turn + Math.PI / 2) < 0.01, 'narrower outwards, not sideways');
  }
});

// Gavin: "Also remove the bouncing markers from globes."
test('a share lights its marker up and moves nothing', () => {
  for (const [name, globe] of Object.entries(LOOKS)) for (const s of [false, true]) {
    still = s; const rest = marker(globe, { lit: 0 }), lit = marker(globe, { lit: 0.5 }); assert.deepEqual(lit.middle, rest.middle, name); assert.equal(lit.wide, rest.wide); assert.ok(lit.strokes > rest.strokes, `${name}: it lights up`); still = false;
  }
});
