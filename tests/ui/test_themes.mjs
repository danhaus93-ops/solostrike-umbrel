// Tests for the themes (ui/src/themes.js, styles/global.css, the baked maps).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_themes.mjs
//
// 3.9.6 retired Emerald: green is LoneStrike Cash's color now, so the two
// apps can't be mistaken for each other. Sapphire (navy and gold) takes its
// slot, and anyone who had Emerald saved opens in Sapphire instead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const UI = path.join(APP, 'ui');

// themes.js reads localStorage: give it one per test.
function storage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m };
}
globalThis.localStorage = storage();
const T = await import(pathToFileURL(path.join(UI, 'src', 'themes.js')).href);

test('Sapphire is in the picker and Emerald is not', () => {
  assert.equal(T.THEME_IDS.length, 8);
  assert.ok(T.THEME_IDS.includes('sapphire'));
  assert.ok(!T.THEME_IDS.includes('emerald'));
  assert.equal(T.THEMES.emerald, undefined, 'no Emerald palette left behind');
});

test('every theme in the picker has every part the dashboard draws with', () => {
  // Classic's keys, all the way down, are what the renderers read. A theme
  // may add its own (Paper's "special", Sapphire's coastline) but not lack one.
  const missing = (want, have, at) => Object.entries(want).flatMap(([k, v]) => {
    if (!have || !(k in have)) return [at + k];
    return v && typeof v === 'object' && !Array.isArray(v) ? missing(v, have[k], at + k + '.') : [];
  });
  for (const id of T.THEME_IDS) {
    const t = T.THEMES[id];
    assert.ok(t, id + ' has a palette');
    assert.equal(t.id, id);
    assert.deepEqual(missing(T.THEMES.classic, t, ''), [], id + ' lacks nothing Classic has');
  }
  const s = T.THEMES.sapphire;
  assert.equal(s.css['--amber'], '#FCD34D', 'gold highlights, like Emerald had');
  assert.equal(s.css['--bg-void'], '#050b1a', 'navy, not green');
  assert.ok(s.globe && s.globe.ocean && s.globe.land && s.globe.cities, 'the globe has its own colours');
});

test('a saved Emerald opens in Sapphire, and Sapphire is saved in its place', () => {
  globalThis.localStorage = storage({ [T.LS_THEME_KEY]: 'emerald' });
  assert.equal(T.loadTheme(), 'sapphire');
  assert.equal(globalThis.localStorage.getItem(T.LS_THEME_KEY), 'sapphire');
  assert.equal(T.loadTheme(), 'sapphire', 'and again on the next load');
});

test('other saved themes are kept, and an unknown one falls back to Classic', () => {
  for (const id of T.THEME_IDS) {
    globalThis.localStorage = storage({ [T.LS_THEME_KEY]: id });
    assert.equal(T.loadTheme(), id);
    assert.equal(globalThis.localStorage.getItem(T.LS_THEME_KEY), id, id + ' is left as it was');
  }
  globalThis.localStorage = storage({ [T.LS_THEME_KEY]: 'nope' });
  assert.equal(T.loadTheme(), 'classic');
  globalThis.localStorage = storage();
  assert.equal(T.loadTheme(), 'classic');
});

test('the stylesheet has a full Sapphire block and no Emerald one', () => {
  const css = fs.readFileSync(path.join(UI, 'src', 'styles', 'global.css'), 'utf8');
  const block = (id) => {
    const a = css.indexOf(`:root[data-theme="${id}"] {`);
    if (a < 0) return null;
    return new Set([...css.slice(a, css.indexOf('}', a)).matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  };
  assert.equal(block('emerald'), null);
  const galaxy = block('galaxy'), sapphire = block('sapphire');
  assert.ok(sapphire, 'Sapphire has a block');
  assert.deepEqual([...sapphire].sort(), [...galaxy].sort(), 'it sets every variable the other themes set');
});

test('every theme has its Performance Mode world map, and Emerald\'s is gone', () => {
  const dir = path.join(UI, 'public', 'static');
  for (const id of T.THEME_IDS) {
    const f = path.join(dir, `pulse-map-${id}.png`);
    assert.ok(fs.existsSync(f), `pulse-map-${id}.png`);
    const png = fs.readFileSync(f);
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [2400, 1200], `pulse-map-${id}.png is 2400×1200 like the others`);
  }
  assert.ok(!fs.existsSync(path.join(dir, 'pulse-map-emerald.png')));
});

test('Sapphire has a name in every language, and Emerald none', () => {
  const src = fs.readFileSync(path.join(UI, 'src', 'i18n.js'), 'utf8');
  assert.equal((src.match(/"Sapphire": "[^"]+"/g) || []).length, 19);
  assert.equal((src.match(/"Emerald":/g) || []).length, 0);
});
