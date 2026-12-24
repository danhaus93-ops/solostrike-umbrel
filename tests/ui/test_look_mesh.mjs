// Pulse's Strike Mesh in LoneStrike Cash's own looks (3.9.39). Gavin: "What if we just go with the
// original design but in each of the themes? I feel like it scales better." So the four looks have the
// block of pools every theme has, whole on the card with any number of them, made of what the look is
// made of; Steampunk keeps its coils, and the other themes the cubes they had.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const UI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../danhaus93-solostrike/ui');
const at = (f) => pathToFileURL(path.join(UI, 'src', f)).href, src = (f) => fs.readFileSync(path.join(UI, 'src', f), 'utf8');

// a stand-in page: a canvas that notes what is drawn; a number that is none stops the test
let theme = 'cash-note', seen = []; const asked = new Set();
const context = () => { const o = { globalAlpha: 1 }; return new Proxy(o, { get: (t, k) => (k in t ? t[k] : /^getImageData$/.test(String(k)) ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(120) }) : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : (...a) => { for (const v of a) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${String(k)}(${a})`); seen.push([String(k), ...a.map((v) => (typeof v === 'object' ? 'x' : v))].join(' ')); }), set: (t, k, v) => { if (typeof v === 'number') assert.ok(Number.isFinite(v), `${String(k)} = ${v}`); if (/Style$/.test(String(k)) && typeof v === 'string') assert.ok(!/NaN|undefined/.test(v), v); t[k] = v; return true; } }); };
const canvas = () => { const c = context(); return { width: 0, height: 0, getContext: () => c }; };
globalThis.window = { __LS_COIN: 'bch' };
globalThis.document = { createElement: canvas, documentElement: { getAttribute: () => theme } };
globalThis.localStorage = { getItem: () => null };
globalThis.Image = class { constructor() { this.complete = true; this.naturalWidth = 300; this.naturalHeight = 300; } set src(v) { asked.add(v); } addEventListener() {} };
const { createConstellationCube } = await import(at('constellation-cube.js')), M = await import(at('components/looks/mesh.js')), P = await import(at('components/looks/pulse.js'));
const LOOKS = { note: 'cash-note', vault: 'cash-vault', roll: 'cash-roll', jade: 'cash-jade' };

// the mesh with n pools on a card W by H: where each block stands and how large it is
function mesh(id, n, W = 338, H = 346, how = {}) {
  const blocks = [], L = M.meshLook(id), spy = { ...L, block: (c, x, y, s, T, own, i, ...z) => { blocks.push({ x, y, s, own, i, T }); L.block(c, x, y, s, T, own, i, ...z); } };
  const cv = canvas(), m = createConstellationCube(cv, { look: spy }), pools = Array.from({ length: n }, (_, i) => 1 + (i % 4)), go = (more = {}) => { blocks.length = 0; m.update({ dpr: 2, width: W, height: H, poolWorkers: pools, dt: 0.016, ...more }); return [...blocks]; };
  go(how); return { m, go, blocks };
}

test('the four looks have the mesh of blocks, Steampunk its coils, every other theme its cubes', () => {
  for (const [id, css] of Object.entries(LOOKS)) { theme = css; assert.ok(M.meshLook(), id); const art = P.pulseArt(); assert.ok(art.cube && typeof art.place === 'function', `${id}: its globe stays`); const m = art.deck(canvas(), {}); assert.equal(typeof m.focusPeer, 'function'); m.destroy(); }
  theme = 'cash-steam'; assert.ok(!P.pulseArt().cube && P.pulseArt().deck); assert.equal(M.meshLook(), null);
  for (const t of ['emerald', 'classic', 'cash']) { theme = t; assert.equal(P.pulseArt(), null, t); assert.equal(M.meshLook(), null, t); }
});

test('the whole of it is on the card, clear of its edges and of the words over it, however many pools', () => {
  for (const id of Object.keys(LOOKS)) for (const [W, H] of [[338, 346], [300, 230], [318, 300], [620, 380]]) for (const n of [1, 2, 3, 7, 8, 9, 20, 56, 60, 120, 200, 400]) {
    const { blocks } = mesh(id, n, W, H); assert.ok(blocks.length >= Math.min(n, 1) && blocks.filter((b) => b.own).length === 1, `${id} ${n}: one of them is yours`);
    for (const b of blocks) { const r = b.s * 1.15; assert.ok(b.x - r >= 0 && b.x + r <= W && b.y - r >= 8 && b.y + r <= H, `${id}, ${n} pools on ${W}x${H}: ${JSON.stringify([b.x, b.y, b.s].map(Math.round))}`); }
  }
});

test('the more pools, the smaller the blocks, and they fill the card all the same', () => {
  const size = (n) => { const b = mesh('vault', n).blocks; return { s: Math.max(...b.map((q) => q.s)), wide: Math.max(...b.map((q) => q.x)) - Math.min(...b.map((q) => q.x)) }; };
  const all = [8, 20, 60, 320, 1400].map(size); for (let i = 1; i < all.length; i++) assert.ok(all[i].s < all[i - 1].s, JSON.stringify(all)); for (const q of all) assert.ok(q.wide > 338 * 0.62, JSON.stringify(all));
});

test('a block is seen from above and from its side: three sides at most, and its top is the lightest', () => {
  const T = { cy: Math.cos(0.62), sy: Math.sin(0.62), cx: Math.cos(-0.40), sx: Math.sin(-0.40) }, got = []; M.sides(100, 100, 10, T, (name, O, u, v, light) => got.push([name, light, u[0] * v[1] - u[1] * v[0]]));
  assert.deepEqual(got.map(([n]) => n).sort(), ['front', 'right', 'top']);
  const top = got.find(([n]) => n === 'top')[1]; for (const [n, l, area] of got) { assert.ok(area > 0, `${n} is drawn the right way round`); if (n !== 'top') assert.ok(l < top, `${n} ${l} < ${top}`); }
  for (let a = 0; a < 7; a += 0.37) for (const p of [-1.2, -0.4, 0, 0.7]) { let n = 0; M.sides(0, 0, 10, { cy: Math.cos(a), sy: Math.sin(a), cx: Math.cos(p), sx: Math.sin(p) }, (_, O, u, v) => { n++; assert.ok(u[0] * v[1] - u[1] * v[0] > 0); }); assert.ok(n >= 1 && n <= 3); }
});

test('it turns, comes nearer and goes back as the original does', () => {
  const { m, go } = mesh('jade', 9), first = go(); m.addRotation(60, 0); const turned = go(); assert.ok(first.some((b, i) => Math.abs(b.x - turned.find((q) => q.i === b.i).x) > 5));
  m.multiplyZoom(3); assert.equal(m.getZoom(), 3); assert.ok(go()[0].s > first[0].s); m.resetView(); const back = go(); for (const b of first) { const q = back.find((k) => k.i === b.i); assert.ok(Math.hypot(q.x - b.x, q.y - b.y) < 0.01); }
  const mine = first.find((b) => b.own); assert.equal(m.hitTestPeer(mine.x + 3, mine.y - 3, 30), 0, 'a tap finds yours'); assert.deepEqual(m.getPoolScreenPositions(), [], 'the look draws its own lightning');
});

test('shares strike from pool to pool, a few at a time; in Performance Mode it stands', () => {
  for (const id of Object.keys(LOOKS)) {
    let bolts = 0; const L = M.meshLook(id), spy = { ...L, bolt: (...a) => { bolts++; L.bolt(...a); } }, m = createConstellationCube(canvas(), { look: spy }), base = { dpr: 2, width: 338, height: 346, poolWorkers: Array(40).fill(2) };
    m.update({ ...base, dt: 0.016 }); assert.equal(bolts, 0); m.update({ ...base, dt: 0.016, flashPoolIndices: Array.from({ length: 40 }, (_, i) => i) }); assert.ok(bolts > 5 && bolts <= 14, `${id}: ${bolts}`);
    const s = createConstellationCube(canvas(), { look: L }); s.update(base); seen = []; s.update(base); const one = seen.join('|'); seen = []; s.update(base); assert.equal(seen.join('|'), one, `${id}: the same picture every time`); assert.ok(one.length > 1000);
  }
});

test('each look fetches its own pictures and nobody else\'s', () => {
  for (const f of asked) assert.match(f, /^\/(vault|jade|roll|note|looks|steam)\/[a-z0-9-]+\.(webp|svg)(\?v=[0-9a-f]{8})?$/, f);
  const pulse = src('components/looks/pulse.js'); for (const gone of ['decks.js', 'createBankDeck', 'createHouseDeck']) assert.ok(!pulse.includes(gone), `${gone} is not in the app any more`);
  const app = src('App.jsx'); assert.ok(app.includes('pulseArt() && !pulseArt().cube ? '), 'the simulator says peers, not floors'); assert.ok(src('styles/looks.css').includes('.lp[data-cube][data-view="block"] canvas'), 'it ends softly');
});
