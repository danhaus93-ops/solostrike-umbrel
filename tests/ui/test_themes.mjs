// Tests for the themes (ui/src/themes.js, styles/global.css, the baked maps).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_themes.mjs
//
// 3.9.6 added Sapphire (navy and gold) in Emerald's place; 3.9.7 brings
// Emerald back, so both are in the picker. Emerald is restored exactly as it
// shipped before 3.9.6: palette, stylesheet block, world map and names.
//
// 3.9.7 also adds Holidays (holidays.js): one choice in the picker that shows
// each holiday's look (holiday-themes.js) for the whole month the holiday is
// in, with its decorations (holiday-decor.js). 3.9.8 gives every holiday colors
// of its own, fuller scenes (lights, garlands, props on the footer, visitors,
// snow that piles up), and June and August a surprise among three summer looks
// instead of the app's other themes.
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
const HOL = await import(pathToFileURL(path.join(UI, 'src', 'holidays.js')).href);
const { HOLIDAY_THEMES } = await import(pathToFileURL(path.join(UI, 'src', 'holiday-themes.js')).href);
const { SCENES } = await import(pathToFileURL(path.join(UI, 'src', 'holiday-decor.js')).href);
const HOLIDAY_IDS = Object.keys(HOLIDAY_THEMES);
const PICKER_THEMES = T.THEME_IDS.filter((id) => id !== T.HOLIDAYS_ID);

test('Emerald and Sapphire are both in the picker, with Holidays last', () => {
  assert.equal(T.THEME_IDS.length, 10);
  assert.deepEqual(T.THEME_IDS.slice(-3), ['emerald', 'sapphire', 'holidays'], 'Emerald back in its old slot, Sapphire after it');
  assert.equal(new Set(T.THEME_IDS).size, T.THEME_IDS.length, 'no theme listed twice');
  assert.equal(T.THEMES.emerald.label, 'Emerald');
  assert.equal(T.THEMES.sapphire.label, 'Sapphire');
});

test('every theme in the picker has every part the dashboard draws with', () => {
  // Classic's keys, all the way down, are what the renderers read. A theme
  // may add its own (Paper's "special", Sapphire's coastline) but not lack one.
  const missing = (want, have, at) => Object.entries(want).flatMap(([k, v]) => {
    if (!have || !(k in have)) return [at + k];
    return v && typeof v === 'object' && !Array.isArray(v) ? missing(v, have[k], at + k + '.') : [];
  });
  for (const id of [...PICKER_THEMES, ...HOLIDAY_IDS]) {
    const t = T.THEMES[id];
    assert.ok(t, id + ' has a palette');
    assert.equal(t.id, id);
    assert.deepEqual(missing(T.THEMES.classic, t, ''), [], id + ' lacks nothing Classic has');
  }
  const e = T.THEMES.emerald, s = T.THEMES.sapphire;
  assert.equal(e.css['--bg-void'], '#051914', 'Emerald: deep green, as before 3.9.6');
  assert.equal(e.css['--btc-orange'], '#10B981');
  assert.equal(s.css['--bg-void'], '#050b1a', 'Sapphire: navy');
  assert.equal(s.css['--btc-orange'], '#3B82F6');
  assert.equal(e.css['--amber'], '#FCD34D', 'both keep the gold highlights');
  assert.equal(s.css['--amber'], '#FCD34D');
  assert.ok(s.globe && s.globe.ocean && s.globe.land && s.globe.cities, 'the globe has its own colours');
});

test('a saved Emerald opens in Emerald, a saved Sapphire in Sapphire', () => {
  for (const id of ['emerald', 'sapphire']) {
    globalThis.localStorage = storage({ [T.LS_THEME_KEY]: id });
    assert.equal(T.loadTheme(), id);
    assert.equal(globalThis.localStorage.getItem(T.LS_THEME_KEY), id, id + ' is left as it was');
    assert.equal(T.loadTheme(), id, 'and again on the next load');
  }
});

test('other saved themes are kept, and an unknown one falls back to Classic', () => {
  for (const id of T.THEME_IDS) {   // Holidays included: it is saved as itself
    globalThis.localStorage = storage({ [T.LS_THEME_KEY]: id });
    assert.equal(T.loadTheme(), id);
    assert.equal(globalThis.localStorage.getItem(T.LS_THEME_KEY), id, id + ' is left as it was');
  }
  globalThis.localStorage = storage({ [T.LS_THEME_KEY]: 'nope' });
  assert.equal(T.loadTheme(), 'classic');
  globalThis.localStorage = storage();
  assert.equal(T.loadTheme(), 'classic');
});

test('the stylesheet has a full block for every theme in the picker', () => {
  const css = fs.readFileSync(path.join(UI, 'src', 'styles', 'global.css'), 'utf8');
  const block = (id) => {
    const a = css.indexOf(`:root[data-theme="${id}"] {`);
    if (a < 0) return null;
    return new Set([...css.slice(a, css.indexOf('}', a)).matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  };
  const galaxy = [...block('galaxy')].sort();
  for (const id of ['emerald', 'sapphire', ...HOLIDAY_IDS]) {
    const b = block(id);
    assert.ok(b, id + ' has a block');
    assert.deepEqual([...b].sort(), galaxy, id + ' sets every variable the other themes set');
  }
  assert.match(css, /:root\[data-theme="emerald"\] \{\s*--bg-void:#051914;/, 'Emerald\'s own colours');
});

test('every theme and holiday look has its Performance Mode world map', () => {
  const dir = path.join(UI, 'public', 'static');
  for (const id of [...PICKER_THEMES, ...HOLIDAY_IDS]) {
    const f = path.join(dir, `pulse-map-${id}.png`);
    assert.ok(fs.existsSync(f), `pulse-map-${id}.png`);
    const png = fs.readFileSync(f);
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [2400, 1200], `pulse-map-${id}.png is 2400×1200 like the others`);
  }
});

test('Emerald, Sapphire, Holidays and every holiday have a name in every language', () => {
  const src = fs.readFileSync(path.join(UI, 'src', 'i18n.js'), 'utf8');
  const line = src.split('\n').find((l) => l.startsWith('const DICT = '));
  const dict = JSON.parse(line.slice('const DICT = '.length, -1));
  const want = ['Emerald', 'Sapphire', 'Holidays', 'This month', 'Surprise', ...HOLIDAY_IDS.map((id) => HOLIDAY_THEMES[id].label)];
  assert.equal(Object.keys(dict).length, 19);
  for (const [lang, d] of Object.entries(dict)) {
    for (const k of want) assert.ok(typeof d[k] === 'string' && d[k].trim(), `${lang}: ${k}`);
  }
});

// ── Holidays ───────────────────────────────────────────────────────────────

const at = (y, m, d = 15) => new Date(y, m, d, 12, 0, 0);

test('Holidays shows each holiday for its whole month, from the 1st', () => {
  const want = { 0: 'newyear', 1: 'valentines', 2: 'stpatricks', 3: 'easter', 4: 'memorial', 6: 'july4',
                 8: 'laborday', 9: 'halloween', 10: 'thanksgiving', 11: 'christmas' };
  for (const [m, id] of Object.entries(want)) {
    for (const day of [1, 15, 28]) {
      assert.deepEqual(HOL.holidayFor(at(2027, Number(m), day)), { themeId: id, surprise: false }, `month ${m} day ${day}`);
    }
    assert.equal(T.activeThemeId('holidays', at(2027, Number(m))), id);
  }
  // the very first and last minutes of a month
  assert.equal(HOL.holidayFor(new Date(2027, 11, 1, 0, 0, 0)).themeId, 'christmas');
  assert.equal(HOL.holidayFor(new Date(2027, 10, 30, 23, 59, 59)).themeId, 'thanksgiving');
  assert.equal(HOL.holidayFor(new Date(2028, 0, 1, 0, 0, 0)).themeId, 'newyear');
  for (const id of Object.values(HOL.HOLIDAY_MONTHS)) assert.ok(HOLIDAY_THEMES[id], id + ' has a look');
});

test('June and August are a surprise: a summer look of their own, never the same twice in a row', () => {
  assert.equal(HOL.SURPRISE_POOL.length, 3);
  for (const id of HOL.SURPRISE_POOL) {
    assert.ok(HOLIDAY_THEMES[id], id + ' is a look of its own');
    assert.ok(!T.THEME_IDS.includes(id), id + ' is not one of the app\'s other themes');
  }
  const seen = new Set();
  let prev = null;
  for (let y = 2026; y <= 2034; y++) {
    for (const m of [5, 7]) {
      const h = HOL.holidayFor(at(y, m));
      assert.equal(h.surprise, true);
      assert.ok(HOL.SURPRISE_POOL.includes(h.themeId));
      assert.notEqual(h.themeId, prev, `${y}-${m + 1} differs from the surprise before it`);
      assert.equal(HOL.holidayFor(at(y, m, 1)).themeId, h.themeId, 'the same all month');
      prev = h.themeId;
      seen.add(h.themeId);
    }
  }
  assert.equal(seen.size, HOL.SURPRISE_POOL.length, 'every surprise turns up over the years');
});

test('a saved Holidays stays Holidays and shows the month\'s look', () => {
  globalThis.localStorage = storage({ [T.LS_THEME_KEY]: 'holidays' });
  assert.equal(T.loadTheme(), 'holidays');
  const now = T.getThemeById('holidays');
  assert.equal(now.id, HOL.holidayFor(new Date()).themeId);
  assert.ok(!T.THEMES.holidays, 'Holidays is a choice, not a palette of its own');
  for (const id of HOLIDAY_IDS) assert.ok(!T.THEME_IDS.includes(id), id + ' is shown through Holidays, not listed');
});

test('every holiday look reads well: text, accent and status colours on its cards', () => {
  const css = fs.readFileSync(path.join(UI, 'src', 'styles', 'global.css'), 'utf8');
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const id of HOLIDAY_IDS) {
    const a = css.indexOf(`:root[data-theme="${id}"] {`);
    const vars = Object.fromEntries([...css.slice(a, css.indexOf('}', a)).matchAll(/(--[a-z0-9-]+):(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
    const card = vars['--bg-surface'];
    for (const [v, min] of [['--text-1', 7], ['--text-2', 4.5], ['--text-3', 3], ['--amber', 4.5], ['--cyan', 4.5], ['--red', 4.5], ['--green', 4.5]]) {
      assert.ok(contrast(vars[v], card) >= min, `${id} ${v} ${contrast(vars[v], card).toFixed(1)} < ${min}`);
    }
  }
});

// A 2D context that accepts every drawing call, and counts them
function fakeCtx() {
  const calls = { n: 0 };
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : (k === 'calls' ? calls : () => { calls.n++; })),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  return ctx;
}

test('every holiday scene runs for a minute of frames on a phone and a desktop', () => {
  for (const id of HOLIDAY_IDS) {
    const h = HOLIDAY_THEMES[id].holiday;
    assert.ok(SCENES[h.decor], `${id}: scene "${h.decor}" exists`);
    assert.ok(Array.isArray(h.colors) && h.colors.length && h.colors.every((c) => /^#[0-9A-F]{6}$/i.test(c)), id + ' colours');
    assert.ok(h.emoji, id + ' emoji');
    for (const [W, H] of [[390, 844], [1920, 1080]]) {
      const env = { W, H, top: 90, ground: H - 30, colors: h.colors, lights: h.lights || null };
      const scene = SCENES[h.decor](env);
      const ctx = fakeCtx();
      for (let f = 0; f < 1800; f++) {
        scene.step(1 / 30);
        if (f % 30 === 0) scene.draw(ctx);
      }
      assert.ok(ctx.calls.n > 50, `${id} ${W}x${H} draws (${ctx.calls.n} calls)`);
    }
  }
});

test('landed snowflakes sit on the snow bank, on its surface', () => {
  const env = { W: 390, H: 844, top: 90, ground: 814, colors: HOLIDAY_THEMES.christmas.holiday.colors, lights: HOLIDAY_THEMES.christmas.holiday.lights };
  const scene = SCENES.christmas(env);
  const pile = scene.layers.find((l) => typeof l.depth === 'function');
  for (let t = 0; t < 30; t += 0.05) scene.step(0.05);
  assert.ok(pile.resting() > 20, `flakes that landed are still there (${pile.resting()})`);
});

test('whatever falls piles up where it lands, grows, then starts over', () => {
  for (const id of ['newyear', 'stpatricks', 'easter', 'memorial', 'july4', 'thanksgiving', 'tropical']) {
    const h = HOLIDAY_THEMES[id].holiday;
    const env = { W: 390, H: 844, top: 90, ground: 814, colors: h.colors, lights: h.lights || null };
    const scene = SCENES[h.decor](env);
    const pile = scene.layers.find((l) => typeof l.count === 'function' && typeof l.level === 'function');
    assert.ok(pile, id + ' has a heap');
    let t = 0, most = 0, deepest = 0, reset = null;
    const at = {};
    while (t < 420 && reset == null) {
      scene.step(1 / 30); t += 1 / 30;
      const n = pile.count();
      if (n > most) most = n;
      deepest = Math.max(deepest, pile.depth());
      if (most > 5 && n === 0) reset = t;
      for (const m of [20, 60]) if (at[m] == null && t >= m) at[m] = { n, mean: pile.mean() };
    }
    assert.ok(at[20].n >= 3, `${id}: pieces stay where they land (${at[20].n} after 20 s)`);
    assert.ok(at[60].n > at[20].n && at[60].mean > at[20].mean, `${id}: the heap grows (${at[20].mean.toFixed(1)} → ${at[60].mean.toFixed(1)} px)`);
    assert.ok(reset != null && reset > 90 && reset < 360, `${id}: it fills in a few minutes, then starts over (${reset && Math.round(reset)} s)`);
    assert.ok(deepest < 52, `${id}: never much deeper than its limit (${deepest.toFixed(0)} px)`);
  }
});

test('Christmas snow piles up along the bottom over minutes, then melts and starts again', () => {
  const env = { W: 390, H: 844, top: 90, ground: 814, colors: HOLIDAY_THEMES.christmas.holiday.colors, lights: HOLIDAY_THEMES.christmas.holiday.lights };
  const scene = SCENES.christmas(env);
  const pile = scene.layers.find((l) => typeof l.depth === 'function');
  assert.ok(pile, 'Christmas has a snow pile');
  const start = pile.depth();
  assert.ok(start > 3 && start < 16, `a shallow bank from the start (${start.toFixed(1)} px)`);
  let t = 0, peak = start, peakAt = 0, meltedAt = null, deepAt = null;
  const after = {};
  while (t < 900 && meltedAt == null) {
    scene.step(0.05);
    t += 0.05;
    const d = pile.depth();
    if (d > peak) { peak = d; peakAt = t; }
    if (deepAt == null && d > 40) deepAt = t;
    if (deepAt != null && d < 5) meltedAt = t;
    for (const m of [60, 120]) if (after[m] == null && t >= m) after[m] = d;
  }
  assert.ok(after[60] > start && after[120] > after[60], `it grows: ${start.toFixed(0)} → ${after[60].toFixed(0)} → ${after[120].toFixed(0)} px`);
  assert.ok(deepAt > 60 && deepAt < 300, `deep after a couple of minutes, not seconds (${Math.round(deepAt)} s)`);
  assert.ok(peak < 50, `never much deeper than the limit (${peak.toFixed(0)} px)`);
  assert.ok(meltedAt != null && meltedAt - peakAt < 12, `then it melts away within seconds (${meltedAt && (meltedAt - peakAt).toFixed(1)} s)`);
  for (let i = 0; i < 600; i++) scene.step(0.05);
  assert.ok(pile.depth() > 0.5, 'and snow starts gathering again');
});
