// Tests for what the Hunt card's pickaxe strikes in a holiday look
// (ui/src/holiday-hunt.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_holiday_hunt.mjs
//
// 3.9.25: at Christmas the pickaxe strikes the painted presents from under the
// tree (public/holiday/presents.webp) instead of a drawn box: a red present for
// a red block and a green one for a green block. Until the pictures load it
// strikes the drawn present, as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui', 'src');
const load = (f) => import(pathToFileURL(path.join(SRC, f)).href);

const { presentFor, paintHuntPiece, huntStrike, HUNT_PIECE, HUNT_DRAWN } = await load('holiday-hunt.js');
const { SHEETS } = await load('holiday-sheets.js');
const { HOLIDAY_THEMES } = await load('holiday-themes.js');

// the tint the Hunt card gives a block of this colour (App.jsx huntBlockTint)
const tint = (hex) => ({ mid: hex, light: hex, dark: hex, rgb: '0, 0, 0', edge: '0, 0, 0', crack: '0, 0, 0' });
const SEEDS = [0, 0.1, 0.3, 0.49, 0.5, 0.7, 0.99];

// a canvas context that writes down what is drawn on it
function recorder() {
  const calls = [];
  const ctx = new Proxy({}, {
    get(_, name) {
      if (name === 'calls') return calls;
      if (name === 'roundRect') return undefined;        // like an older Safari: falls back to rect()
      return (...args) => {
        calls.push([name, args]);
        if (name === 'createLinearGradient') return { addColorStop() {} };
      };
    },
    set() { return true; },
  });
  return ctx;
}

test('Christmas: the pickaxe strikes presents, and they crack like the blocks', () => {
  assert.equal(HUNT_PIECE.christmas, 'present');
  assert.equal(HUNT_DRAWN.present, true);
});

// 3.9.35 (Gavin's phone, December 22nd): one strike in twenty was still the gold block,
// in the middle of the presents
test('in a holiday look the big gold strike is the holiday\'s own thing too, and larger', () => {
  for (const [decor, piece] of Object.entries(HUNT_PIECE)) {
    const small = huntStrike(false, decor), big = huntStrike(true, decor);
    assert.equal(small.piece, piece); assert.equal(big.piece, piece, decor);
    assert.ok(big.blockSize >= 1.8 * small.blockSize && big.size > small.size, decor);
  }
  assert.ok(huntStrike(true, 'christmas', 0.66).blockSize < huntStrike(true, 'christmas', 1).blockSize, 'smaller on a small card');
});

test('without a holiday the strikes are the plain blocks, the gold one a little larger', () => {
  for (const decor of [undefined, null, 'none']) {
    assert.deepEqual(huntStrike(false, decor), { piece: null, size: 22, blockSize: 13 });
    assert.deepEqual(huntStrike(true, decor), { piece: null, size: 28, blockSize: 18 });
  }
});

test('a red block becomes one of the red presents, a green block one of the green ones', () => {
  const [green, red] = HOLIDAY_THEMES.christmas.holiday.blocks;   // Christmas's two block colours
  assert.match(green, /^#2B/i);
  assert.match(red, /^#E8/i);
  const reds = new Set(SEEDS.map((s) => presentFor(tint(red), s)));
  const greens = new Set(SEEDS.map((s) => presentFor(tint(green), s)));
  assert.deepEqual([...reds].sort(), [2, 5], 'red paper: the dotted one and the candy stripes');
  assert.deepEqual([...greens].sort(), [1, 6], 'green paper: the stripes and the gold dots');
  for (const s of SEEDS) assert.ok(presentFor(null, s) >= 0 && presentFor(null, s) < SHEETS.presents.r.length);
});

test('until the pictures load, the drawn present stands in', () => {
  delete globalThis.Image;
  const ctx = recorder();
  assert.equal(paintHuntPiece(ctx, 'present', 13, 0.3, tint('#E8202A')), true);
  const names = ctx.calls.map((c) => c[0]);
  assert.ok(names.includes('fillRect'), 'the gold ribbon is drawn');
  assert.ok(!names.includes('drawImage'), 'no picture yet');
});

test('once loaded, the painted present is drawn, from its own cell of the sheet', () => {
  let made = 0;
  globalThis.Image = class {
    set src(v) { made++; this.naturalWidth = 430; this.onload && this.onload(); }
  };
  for (const [hex, seed] of [['#E8202A', 0.2], ['#E8202A', 0.8], ['#2BE36B', 0.2], ['#2BE36B', 0.8]]) {
    const ctx = recorder();
    assert.equal(paintHuntPiece(ctx, 'present', 13, seed, tint(hex)), true);
    const draws = ctx.calls.filter((c) => c[0] === 'drawImage');
    assert.equal(draws.length, 1, 'one picture');
    const cell = SHEETS.presents.r[presentFor(tint(hex), seed)];
    assert.deepEqual(draws[0][1].slice(1, 5), cell, 'the chosen present\'s cell');
    const k = Math.max(draws[0][1][7], draws[0][1][8]);     // drawn width and height
    assert.ok(k > 13 && k < 22, `a little larger than the block it replaces (${k.toFixed(1)}px)`);
    assert.ok(!ctx.calls.some((c) => c[0] === 'fillRect'), 'not the drawn one as well');
  }
  assert.equal(made, 1, 'the sheet is loaded once');
  delete globalThis.Image;
});
