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
// instead of the app's other themes. 3.9.9 paints the visitors and props
// (holiday-sprites.js, pictures in public/holiday/), adds the leprechaun,
// hangs the lights from the ticker's edge, sizes the decorations to the screen
// they are on (an iPhone's 100vh is taller than its screen), and gives every
// look's background blocks a second colour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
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
const { SCENES, createHolidayDecor } = await import(pathToFileURL(path.join(UI, 'src', 'holiday-decor.js')).href);
const { SHEETS } = await import(pathToFileURL(path.join(UI, 'src', 'holiday-sheets.js')).href);
const HOLIDAY_IDS = Object.keys(HOLIDAY_THEMES);
// a webp's own width and height
const webpSize = (b) => {
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
};
const PICKER_THEMES = T.THEME_IDS.filter((id) => id !== T.HOLIDAYS_ID);

test('Emerald, Sapphire and Steampunk are in the picker, with Holidays last', () => {
  assert.equal(T.THEME_IDS.length, 11);
  assert.deepEqual(T.THEME_IDS.slice(-4), ['emerald', 'sapphire', 'steampunk', 'holidays'], 'Emerald back in its old slot, Sapphire after it');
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
    // 3.9.27: --sv-anomaly is an override some looks set (Strike Velocity's
    // Anomaly where their accent matched Normal or Offline), not a palette slot;
    // 3.9.37: and --sv-normal, its bars in the holiday's own colours
    return new Set([...css.slice(a, css.indexOf('}', a)).matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1])
      .filter((v) => v !== '--sv-anomaly' && v !== '--sv-normal'));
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
  // 3.9.36: LoneStrike Cash's too; it had none, so its map stayed empty
  for (const id of [...PICKER_THEMES, ...HOLIDAY_IDS, 'cash', 'cash-steam']) {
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

test('Holidays shows each holiday for its whole month, from the 1st (United States)', () => {
  const want = { 0: 'newyear', 1: 'valentines', 2: 'stpatricks', 3: 'easter', 4: 'memorial', 6: 'july4',
                 8: 'laborday', 9: 'halloween', 10: 'thanksgiving', 11: 'christmas' };
  globalThis.localStorage = storage({ [HOL.LS_HOLIDAY_REGION]: 'us' });
  for (const [m, id] of Object.entries(want)) {
    for (const day of [1, 15, 28]) {
      assert.deepEqual(HOL.holidayFor(at(2027, Number(m), day), 'us'), { themeId: id, surprise: false, region: 'us', dated: false },
                       `month ${m} day ${day}`);
    }
    assert.equal(T.activeThemeId('holidays', at(2027, Number(m))), id);
  }
  // the very first and last minutes of a month
  assert.equal(HOL.holidayFor(new Date(2027, 11, 1, 0, 0, 0), 'us').themeId, 'christmas');
  assert.equal(HOL.holidayFor(new Date(2027, 10, 30, 23, 59, 59), 'us').themeId, 'thanksgiving');
  assert.equal(HOL.holidayFor(new Date(2028, 0, 1, 0, 0, 0), 'us').themeId, 'newyear');
  globalThis.localStorage = storage();
});

test('June and August are a surprise: a summer look of their own, never the same twice in a row', () => {
  assert.equal(HOL.SURPRISE_POOL.length, 3);
  for (const id of HOL.SURPRISE_POOL) {
    assert.ok(HOLIDAY_THEMES[id], id + ' is a look of its own');
    assert.ok(!T.THEME_IDS.includes(id), id + ' is not one of the app\'s other themes');
  }
  for (const [region, months] of [['us', [5, 7]], ['world', [5, 6, 7, 8]]]) {
    const seen = new Set();
    let prev = null;
    for (let y = 2026; y <= 2034; y++) {
      for (const m of months) {
        // 3.9.23: the 1st (the Mid-Autumn Festival can take some of September's days)
        const h = HOL.holidayFor(at(y, m, 1), region);
        assert.equal(h.surprise, true, `${region} ${y}-${m + 1}`);
        assert.ok(HOL.SURPRISE_POOL.includes(h.themeId));
        assert.notEqual(h.themeId, prev, `${region} ${y}-${m + 1} differs from the surprise before it`);
        for (const day of [10, 20, 28]) {
          const o = HOL.holidayFor(at(y, m, day), region);
          if (!o.dated) assert.equal(o.themeId, h.themeId, 'the same all month, but for a holiday with dates of its own');
        }
        prev = h.themeId;
        seen.add(h.themeId);
      }
    }
    assert.equal(seen.size, HOL.SURPRISE_POOL.length, region + ': every surprise turns up over the years');
  }
});

test('every look either calendar shows is a look of its own, with its scene', () => {
  for (const region of HOL.HOLIDAY_REGIONS) {
    const ids = [...Object.values(HOL.HOLIDAY_MONTHS[region]), ...HOL.HOLIDAY_DATES[region].map(([id]) => id), ...HOL.SURPRISE_POOL];
    for (const id of ids) {
      assert.ok(HOLIDAY_THEMES[id], `${region}: ${id} has a look`);
      assert.ok(SCENES[HOLIDAY_THEMES[id].holiday.decor], `${region}: ${id} has a scene`);
    }
  }
  // and every look is shown by one calendar or the other
  const shown = new Set(HOL.HOLIDAY_REGIONS.flatMap((r) => [...Object.values(HOL.HOLIDAY_MONTHS[r]), ...HOL.HOLIDAY_DATES[r].map(([id]) => id)]));
  for (const id of HOLIDAY_IDS) assert.ok(shown.has(id) || HOL.SURPRISE_POOL.includes(id), id + ' turns up');
});

test('Worldwide: the holidays shared around the world, with its own in place of the US ones', () => {
  // the month's look on days no holiday of its own has (Lunar New Year's
  // Lantern Festival can be as late as March 6th)
  const want = { 2: 'stpatricks', 3: 'easter', 4: 'pizzaday', 11: 'christmas' };
  for (let y = 2026; y <= 2036; y++) {
    for (const [m, id] of Object.entries(want)) {
      for (const day of [10, 17, 28]) {
        assert.deepEqual(HOL.holidayFor(at(y, Number(m), day), 'world'), { themeId: id, surprise: false, region: 'world', dated: false },
                         `${y}-${Number(m) + 1}-${day}`);
      }
    }
    // January's New Year and February's Valentine's around Lunar New Year
    assert.equal(HOL.holidayFor(at(y, 0, 1), 'world').themeId, 'newyear');
    assert.equal(HOL.holidayFor(at(y, 1, 14), 'world').themeId === 'valentines' ||
                 HOL.holidayFor(at(y, 1, 14), 'world').themeId === 'lunarnewyear', true, `${y}: Feb 14`);
    // Halloween in October (after the Mid-Autumn Festival, at the latest October 4th, and before Diwali)
    assert.equal(HOL.holidayFor(at(y, 9, 10), 'world').themeId, 'halloween', `${y}: early October`);
  }
  for (const id of ['memorial', 'july4', 'laborday', 'thanksgiving']) {
    for (let y = 2026; y <= 2036; y++) {
      for (let m = 0; m < 12; m++) {
        for (const day of [1, 8, 15, 22, 28]) assert.notEqual(HOL.holidayFor(at(y, m, day), 'world').themeId, id);
      }
    }
  }
});

test('Lunar New Year: from its eve to the Lantern Festival, the 15th day', () => {
  for (const [y, [m, d]] of Object.entries(HOL.LUNAR_NEW_YEAR)) {
    const Y = Number(y);
    // its date falls between Jan 21 and Feb 20, as it always does
    assert.ok((m === 0 && d >= 21) || (m === 1 && d <= 20), `${y}: ${m + 1}/${d}`);
    for (const k of [-1, 0, 7, 14]) {
      assert.deepEqual(HOL.holidayFor(new Date(Y, m, d + k, 12), 'world'), { themeId: 'lunarnewyear', surprise: false, region: 'world', dated: true },
                       `${y}: day ${k}`);
    }
    assert.notEqual(HOL.holidayFor(new Date(Y, m, d - 2, 12), 'world').themeId, 'lunarnewyear', `${y}: two days before`);
    assert.notEqual(HOL.holidayFor(new Date(Y, m, d + 15, 12), 'world').themeId, 'lunarnewyear', `${y}: the day after`);
    // the first and last minutes
    assert.equal(HOL.holidayFor(new Date(Y, m, d - 1, 0, 0, 0), 'world').themeId, 'lunarnewyear');
    assert.equal(HOL.holidayFor(new Date(Y, m, d + 14, 23, 59, 59), 'world').themeId, 'lunarnewyear');
    // not in the United States' calendar
    assert.notEqual(HOL.holidayFor(new Date(Y, m, d, 12), 'us').themeId, 'lunarnewyear');
  }
});

test('Diwali: its five days, and all of November when it falls in November after Día de Muertos', () => {
  for (const [y, [m, d]] of Object.entries(HOL.DIWALI)) {
    const Y = Number(y);
    assert.ok((m === 9 && d >= 15) || (m === 10 && d <= 16), `${y}: ${m + 1}/${d}`);
    for (const k of [-2, 0, 2]) assert.equal(HOL.holidayFor(new Date(Y, m, d + k, 12), 'world').themeId, 'diwali', `${y}: day ${k}`);
    const nov = (day) => HOL.holidayFor(new Date(Y, 10, day, 12), 'world').themeId;
    const inWindow = (date) => date >= new Date(Y, m, d - 2) && date <= new Date(Y, m, d + 2, 23, 59);
    if (m === 10) {
      for (const day of [3, 15, 30]) assert.equal(nov(day), 'diwali', `${y}: Nov ${day}`);
    } else {
      assert.equal(HOL.holidayFor(new Date(Y, m, d - 3, 12), 'world').themeId, 'halloween', `${y}: before Diwali`);
      for (const day of [3, 15, 30]) assert.equal(nov(day), 'muertos', `${y}: Nov ${day}`);
    }
    // Día de Muertos keeps November 1st and 2nd unless Diwali's own days are on them
    for (const day of [1, 2]) {
      const date = new Date(Y, 10, day, 12);
      assert.equal(nov(day), inWindow(date) ? 'diwali' : 'muertos', `${y}: Nov ${day}`);
      assert.equal(HOL.holidayFor(date, 'world').dated, inWindow(date));
    }
    assert.notEqual(HOL.holidayFor(new Date(Y, m, d, 12), 'us').themeId, 'diwali');
  }
});

test('Bitcoin Pizza Day: May 22, its week in the United States\' calendar and all May worldwide', () => {
  for (let y = 2026; y <= 2036; y++) {
    for (const d of [18, 22, 24]) {
      assert.deepEqual(HOL.holidayFor(new Date(y, 4, d, 12), 'us'), { themeId: 'pizzaday', surprise: false, region: 'us', dated: true }, `${y}-05-${d}`);
    }
    for (const d of [1, 17, 25, 31]) assert.equal(HOL.holidayFor(new Date(y, 4, d, 12), 'us').themeId, 'memorial', `${y}-05-${d}`);
    // Memorial Day itself (the last Monday of May) is always after the week
    const last = new Date(y, 4, 31);
    const memorial = 31 - ((last.getDay() + 6) % 7);
    assert.ok(memorial >= 25 && HOL.holidayFor(new Date(y, 4, memorial, 12), 'us').themeId === 'memorial', `${y}: Memorial Day`);
    for (const d of [1, 22, 31]) assert.equal(HOL.holidayFor(new Date(y, 4, d, 12), 'world').themeId, 'pizzaday');
  }
});

test('the region: the saved one, or by itself from the browser', () => {
  assert.equal(HOL.detectRegion({ languages: ['en-US'] }), 'us');
  assert.equal(HOL.detectRegion({ languages: ['es-US', 'en'] }), 'us');
  assert.equal(HOL.detectRegion({ languages: ['en-GB'] }), 'world');
  assert.equal(HOL.detectRegion({ languages: ['es-MX', 'en-US'] }), 'world', 'the first language with a region decides');
  assert.equal(HOL.detectRegion({ language: 'zh-CN' }), 'world');
  // a language with no region: by the time zone
  assert.equal(HOL.detectRegion({ languages: ['en'] }, 'America/Chicago'), 'us');
  assert.equal(HOL.detectRegion({ languages: ['en'] }, 'America/Indiana/Indianapolis'), 'us');
  assert.equal(HOL.detectRegion({ languages: ['en'] }, 'Pacific/Honolulu'), 'us');
  assert.equal(HOL.detectRegion({ languages: ['en'] }, 'America/Toronto'), 'world');
  assert.equal(HOL.detectRegion({ languages: ['en'] }, 'Europe/London'), 'world');
  assert.equal(HOL.detectRegion(null, 'Asia/Kolkata'), 'world');
  globalThis.localStorage = storage();
  assert.equal(HOL.loadHolidayRegion(), 'auto');
  HOL.saveHolidayRegion('world');
  assert.equal(HOL.loadHolidayRegion(), 'world');
  assert.equal(HOL.holidayRegion(), 'world');
  assert.equal(HOL.holidayFor(new Date(2027, 1, 8, 12)).themeId, 'lunarnewyear', 'the saved region is the one used');
  HOL.saveHolidayRegion('us');
  assert.equal(HOL.holidayFor(new Date(2027, 1, 8, 12)).themeId, 'valentines');
  HOL.saveHolidayRegion('somewhere');
  assert.equal(HOL.loadHolidayRegion(), 'auto', 'anything else is automatic');
  assert.ok(HOL.HOLIDAY_REGIONS.includes(HOL.holidayRegion()));
  globalThis.localStorage = storage();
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

// The same random numbers every run (mulberry32), for tests that time a
// scene: unseeded, Pizza Day's heap sometimes filled in 86-89 s against a 90 s
// floor (about one CI run in twelve).
function withSeed(seed, fn) {
  const was = Math.random;
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try { return fn(); } finally { Math.random = was; }
}

test('whatever falls piles up where it lands, grows, then starts over', () => {
  for (const id of ['newyear', 'stpatricks', 'easter', 'memorial', 'july4', 'thanksgiving', 'tropical', 'lunarnewyear', 'pizzaday', 'muertos']) withSeed(0x1e57 + id.length, () => {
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
  });
});

test('Christmas snow piles up along the bottom over minutes, then melts and starts again', () => {
  const env = { W: 390, H: 844, top: 90, ground: 814, colors: HOLIDAY_THEMES.christmas.holiday.colors, lights: HOLIDAY_THEMES.christmas.holiday.lights };
  const scene = SCENES.christmas(env);
  const pile = scene.layers.find((l) => typeof l.depth === 'function');
  assert.ok(pile, 'Christmas has a snow pile');
  const start = pile.depth();
  assert.ok(start > 3 && start < 16, `a shallow bank from the start (${start.toFixed(1)} px)`);
  // the bank's pace is random: over 400 runs it was deep after 68 to 148 s
  // and melted within 25 s of its peak, so the bounds below leave room
  let t = 0, peak = start, peakAt = 0, meltedAt = null, deepAt = null;
  const after = {};
  while (t < 900 && meltedAt == null) {
    scene.step(0.05);
    t += 0.05;
    const d = pile.depth();
    if (d > peak) { peak = d; peakAt = t; }
    if (deepAt == null && d > 40) deepAt = t;
    if (deepAt != null && d < 5) meltedAt = t;
    for (const m of [30, 60]) if (after[m] == null && t >= m) after[m] = d;
  }
  const px = (v) => (v == null ? '—' : v.toFixed(0));
  assert.ok(after[30] > start && after[60] > after[30], `it grows: ${px(start)} → ${px(after[30])} → ${px(after[60])} px`);
  assert.ok(deepAt > 45 && deepAt < 300, `deep after a minute or two, not seconds (${deepAt && Math.round(deepAt)} s)`);
  // 3.9.11: the bank rises from the bottom of the screen until it buries the
  // footer (30 px here), and a little more
  assert.ok(pile.base() === env.H, 'the bank starts at the bottom of the screen');
  assert.ok(peak > env.H - env.ground, `deep enough to bury the footer (${peak.toFixed(0)} px)`);
  assert.ok(peak < 56, `never much deeper than that (${peak.toFixed(0)} px)`);
  assert.ok(meltedAt != null && meltedAt - peakAt < 40, `then it melts away within half a minute (${meltedAt && (meltedAt - peakAt).toFixed(1)} s)`);
  for (let i = 0; i < 600; i++) scene.step(0.05);
  assert.ok(pile.depth() > 0.5, 'and snow starts gathering again');
});

// A 2D context that keeps track of where things land: translate and scale
// (no turns), and the lowest point of every bulb or picture drawn
function placingCtx() {
  let m = [0, 0, 1, 1];
  const stack = [];
  const out = { bottom: -Infinity, images: [] };
  const ctx = new Proxy({}, {
    get: (t, k) => {
      if (k === 'out') return out;
      if (k === 'save') return () => stack.push([...m]);
      if (k === 'restore') return () => { m = stack.pop() || [0, 0, 1, 1]; };
      if (k === 'translate') return (x, y) => { m = [m[0] + x * m[2], m[1] + y * m[3], m[2], m[3]]; };
      if (k === 'scale') return (x, y) => { m = [m[0], m[1], m[2] * x, m[3] * y]; };
      if (k === 'ellipse') return (x, y, rx, ry) => { out.bottom = Math.max(out.bottom, m[1] + (y + ry) * m[3]); };
      if (k === 'arc') return (x, y, r) => { out.bottom = Math.max(out.bottom, m[1] + (y + r) * m[3]); };
      if (k === 'fillRect') return (x, y, w, h) => { out.bottom = Math.max(out.bottom, m[1] + (y + h) * m[3]); };
      if (k === 'lineTo' || k === 'moveTo') return (x, y) => { out.bottom = Math.max(out.bottom, m[1] + y * m[3]); };
      if (k === 'drawImage') return (img, sx, sy, sw, sh, dx, dy, dw, dh) => {
        out.images.push({ src: img.src, sx, sy, sw, sh });
        out.bottom = Math.max(out.bottom, m[1] + (dy + dh) * m[3]);
      };
      return k in t ? t[k] : () => {};
    },
    set: (t, k, v) => { t[k] = v; return true; },
  });
  return ctx;
}

test('Christmas lights hang from the bottom edge of the ticker, as big as the room above the cards allows', () => {
  const bottoms = {};
  for (const room of [21, 36]) {
    const env = { W: 390, H: 844, top: 120, room, ground: 814, colors: HOLIDAY_THEMES.christmas.holiday.colors, lights: HOLIDAY_THEMES.christmas.holiday.lights };
    const lights = SCENES.christmas(env).layers[0];
    const ctx = placingCtx();
    for (let f = 0; f < 300; f++) { lights.step(1 / 30); if (f % 10 === 0) lights.draw(ctx); }
    bottoms[room] = ctx.out.bottom - env.top;
    assert.ok(bottoms[room] > 0 && bottoms[room] <= room - 4, `with ${room} px to the titles, bulbs end ${bottoms[room].toFixed(1)} px under the ticker`);
  }
  assert.ok(bottoms[36] > bottoms[21] * 1.6, `more room, bigger bulbs (${bottoms[21].toFixed(1)} → ${bottoms[36].toFixed(1)} px)`);
});

test('lanterns, marigold strings and papel picado hang under the ticker, clear of the cards\' titles', () => {
  for (const id of ['lunarnewyear', 'diwali', 'muertos']) {
    const bottoms = {};
    for (const room of [21, 36]) {
      const h = HOLIDAY_THEMES[id].holiday;
      const env = { W: 390, H: 844, top: 120, room, ground: 814, colors: h.colors };
      const layer = SCENES[id](env).layers[0];
      const ctx = placingCtx();
      for (let f = 0; f < 300; f++) { layer.step(1 / 30); if (f % 10 === 0) layer.draw(ctx); }
      bottoms[room] = ctx.out.bottom - env.top;
      assert.ok(bottoms[room] > 6 && bottoms[room] <= room - 4, `${id}: with ${room} px to the titles, it ends ${bottoms[room].toFixed(1)} px under the ticker`);
    }
    assert.ok(bottoms[36] > bottoms[21], `${id}: more room, longer (${bottoms[21].toFixed(1)} → ${bottoms[36].toFixed(1)} px)`);
  }
});

test('the decorations are drawn at the size of the screen they are on', () => {
  const was = { window: globalThis.window, document: globalThis.document };
  const listeners = () => ({ addEventListener() {}, removeEventListener() {} });
  // an iPhone in Safari with its bars showing: 664 px of screen
  globalThis.window = { innerWidth: 390, innerHeight: 664, devicePixelRatio: 3, ...listeners() };
  globalThis.document = { hidden: false, querySelector: () => null, querySelectorAll: () => [], ...listeners() };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  try {
    const canvas = { style: {}, getContext: () => fakeCtx() };
    const decor = createHolidayDecor(canvas, HOLIDAY_THEMES.christmas.holiday);
    assert.equal(canvas.style.height, '664px', 'as tall as the screen, not 100vh');
    assert.equal(canvas.style.width, '390px');
    assert.equal(canvas.height, 664 * 2, 'and drawn at that size, so nothing is stretched');
    decor.stop();
  } finally {
    globalThis.window = was.window;
    globalThis.document = was.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  }
});

test('on the desktop pages, the lights hang from the top bar, not the hidden mobile header', () => {
  const was = { window: globalThis.window, document: globalThis.document };
  const listeners = () => ({ addEventListener() {}, removeEventListener() {} });
  const rect = (top, height) => ({ getBoundingClientRect: () => ({ top, bottom: top + height, height }) });
  const els = { '.ssdesk .apphead': rect(0, 56), '.ss-app-header': rect(0, 0) };
  globalThis.window = { innerWidth: 1440, innerHeight: 900, devicePixelRatio: 2, ...listeners() };
  globalThis.document = { hidden: false, querySelector: (sel) => els[sel] || null, querySelectorAll: () => [rect(870, 30)], ...listeners() };
  let frame = null;
  globalThis.requestAnimationFrame = (f) => { frame = f; return 1; };
  globalThis.cancelAnimationFrame = () => {};
  try {
    const ctx = placingCtx();
    let lowest = -Infinity;
    const ellipse = ctx.ellipse;
    const canvas = { style: {}, getContext: () => new Proxy(ctx, { get: (t, k) => (k === 'ellipse'
      ? (x, y, rx, ry) => { if (y < 300) lowest = Math.max(lowest, y + ry); ellipse(x, y, rx, ry); } : t[k]) }) };
    const decor = createHolidayDecor(canvas, HOLIDAY_THEMES.christmas.holiday);
    frame(1000);
    frame(1040);
    assert.ok(lowest > 56 && lowest <= 56 + 18, `bulbs end ${lowest.toFixed(1)} px down, under a 56 px top bar`);
    decor.stop();
  } finally {
    globalThis.window = was.window;
    globalThis.document = was.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  }
});

test('every look\'s background blocks come in two colours, red and green at Christmas', () => {
  for (const id of HOLIDAY_IDS) {
    const { bg, nonce } = HOLIDAY_THEMES[id];
    for (const [part, keys] of [[bg.alt, ['base', 'pulse', 'bevel']], [nonce.alt, ['dim', 'mid', 'dark', 'light']]]) {
      assert.ok(part && part.share > 0 && part.share < 1, id + ' has a second colour for some blocks');
      for (const k of keys) assert.ok(part[k].length === 3 && part[k].every((v) => v >= 0 && v <= 1), `${id} ${k}`);
    }
  }
  for (const id of HOLIDAY_IDS) {
    const b = HOLIDAY_THEMES[id].holiday.blocks;
    assert.ok(b && b.length === 2 && b.every((c) => /^#[0-9A-F]{6}$/.test(c)) && b[0] !== b[1], id + ': two colours for the pickaxe\'s blocks');
  }
  const { bg, nonce, holiday } = HOLIDAY_THEMES.christmas;
  const green = (c) => c[1] > c[0] * 2 && c[1] > c[2];
  const red = (c) => c[0] > c[1] * 2.5 && c[0] > c[2] * 2.5;
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  assert.ok(green(bg.blockBase) && green(bg.blockPulse), 'Christmas blocks: green');
  assert.ok(red(bg.alt.base) && red(bg.alt.pulse), 'and red');
  assert.ok(red(nonce.mid) && green(nonce.alt.mid), 'the Hunt card\'s nonce blocks light up red and green');
  assert.ok(green(rgb(holiday.blocks[0])) && red(rgb(holiday.blocks[1])), 'and the pickaxe strikes green and red blocks');
});

test('the painted pictures are laid out in their sheets, one row of cells', () => {
  for (const [name, m] of Object.entries(SHEETS)) {
    assert.ok(fs.existsSync(path.join(UI, 'public', 'holiday', name + '.webp')), name + '.webp is in public/holiday');
    assert.match(m.v, /^[0-9a-f]{8}$/, name + ' has a version');
    assert.ok(m.n > 0 && ['w', 'h', 'max'].includes(m.by) && m.r.length >= 1, name);
    let x = 0;
    for (const r of m.r) {
      assert.ok(r[0] >= x && r[1] === 0 && r[2] > 0 && r[3] > 0, `${name} cells in a row`);
      const side = { w: r[2], h: r[3], max: Math.max(r[2], r[3]) }[m.by];
      // (a rig's legs are cut to their own size: only its body is n tall)
      if (!m.rig || r === m.r[0]) assert.ok(Math.abs(side - m.n) <= 1 || m.r.length === 2, `${name}: each piece ${m.by} = ${m.n} (${side})`);
      x = r[0] + r[2];
    }
  }
  assert.equal(SHEETS.bulbs.r.length, 6, 'one picture per light colour');
  assert.ok(SHEETS.sleigh.reins.length === 2 && SHEETS.reindeer.hitch.length === 2, 'the team hitches to the reins');
});

test('scenes draw their painted pictures once loaded, and the drawn ones before', () => {
  const visitorsUp = (id, env) => {
    const scene = SCENES[id](env);
    for (const l of scene.layers) if (typeof l.place === 'function') l.place(env.W / 2);
    return scene;
  };
  const run = (id) => {
    const h = HOLIDAY_THEMES[id].holiday;
    const env = { W: 390, H: 844, top: 120, ground: 814, colors: h.colors, lights: h.lights || null };
    const scene = visitorsUp(id, env);
    const ctx = placingCtx();
    for (let f = 0; f < 240; f++) { scene.step(1 / 30); if (f % 8 === 0) scene.draw(ctx); }
    return ctx.out.images;
  };
  const want = { christmas: ['bulbs', 'flakes', 'sleigh', 'reindeer'], thanksgiving: ['leaves', 'turkeyrig'],
                 halloween: ['pumpkins', 'bat', 'spider', 'witch'], easter: ['eggs', 'flowers', 'bunnyrig'],
                 stpatricks: ['leprechaunrig', 'shamrocks', 'coins'], valentines: ['hearts'], memorial: ['poppies'],
                 tropical: ['palms', 'hibiscus'], beach: ['ball', 'starfish', 'shells', 'gull'],
                 lunarnewyear: ['lanterns', 'envelopes', 'holecoins', 'lionrig'], diwali: ['diyas', 'rangoli', 'toran'],
                 muertos: ['picado', 'marigolds', 'candles', 'skulls'],
                 // 3.9.18
                 july4: ['bulbs', 'eagle'], newyear: ['discoball'], pizzaday: ['slices', 'pizzaguyrig'] };
  // no pictures here (as on a page where they can't load): only drawn art
  for (const id of Object.keys(want)) assert.equal(run(id).length, 0, id + ' draws without pictures');
  // pictures that load at once
  globalThis.Image = class { set src(v) { this._src = v; this.naturalWidth = 100; queueMicrotask(() => this.onload && this.onload()); } get src() { return this._src; } };
  try {
    return (async () => {
      for (const id of Object.keys(want)) run(id);                 // asks for them
      await new Promise((r) => setTimeout(r, 0));                    // they load
      for (const [id, names] of Object.entries(want)) {
        const used = new Set(run(id).map((d) => d.src.match(/holiday\/([a-z]+)\.webp\?v=[0-9a-f]{8}$/)[1]));
        for (const n of names) assert.ok(used.has(n), `${id} paints its ${n}`);
        for (const d of run(id)) {
          const m = SHEETS[d.src.match(/holiday\/([a-z]+)\.webp/)[1]];
          assert.ok(m.r.some((r) => r[0] === d.sx && r[1] === d.sy && r[2] === d.sw && r[3] === d.sh), 'one whole cell at a time');
        }
      }
    })().finally(() => { delete globalThis.Image; });
  } catch (e) { delete globalThis.Image; throw e; }
});

// ── 3.9.17: Holidays · Preview ───────────────────────────────────────

function session(initial = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

test('the preview lists every holiday look once, in the calendar\'s order, then the surprises', () => {
  assert.deepEqual([...HOL.HOLIDAY_PREVIEW_ORDER].sort(), [...HOLIDAY_IDS].sort(), 'every look, and only looks');
  assert.equal(new Set(HOL.HOLIDAY_PREVIEW_ORDER).size, HOL.HOLIDAY_PREVIEW_ORDER.length, 'none twice');
  assert.equal(HOL.HOLIDAY_PREVIEW_ORDER[0], 'newyear');
  assert.deepEqual(HOL.HOLIDAY_PREVIEW_ORDER.slice(-3), HOL.SURPRISE_POOL, 'the surprises last');
  assert.equal(HOL.HOLIDAY_PREVIEW_ORDER.indexOf('christmas'), HOL.HOLIDAY_PREVIEW_ORDER.length - 4);
});

test('a preview is kept for this tab only, and only a real look', () => {
  const was = globalThis.sessionStorage;
  try {
    globalThis.sessionStorage = session();
    assert.equal(HOL.loadHolidayPreview(), null, 'none to start with');
    HOL.saveHolidayPreview('christmas');
    assert.equal(HOL.loadHolidayPreview(), 'christmas');
    assert.equal(globalThis.localStorage.getItem(HOL.SS_HOLIDAY_PREVIEW), null, 'nothing saved for good');
    HOL.saveHolidayFastForward(true);
    assert.equal(HOL.loadHolidayFastForward(), true);
    HOL.saveHolidayPreview(null);
    assert.equal(HOL.loadHolidayPreview(), null, 'Stop ends it');
    assert.equal(HOL.loadHolidayFastForward(), false, 'and its fast-forward');
    globalThis.sessionStorage = session({ [HOL.SS_HOLIDAY_PREVIEW]: 'classic' });
    assert.equal(HOL.loadHolidayPreview(), null, 'one of the other themes is no holiday look');
    globalThis.sessionStorage = session({ [HOL.SS_HOLIDAY_PREVIEW]: '<img>' });
    assert.equal(HOL.loadHolidayPreview(), null);
    globalThis.sessionStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() {} };
    assert.equal(HOL.loadHolidayPreview(), null, 'storage refused: no preview, no crash');
    HOL.saveHolidayPreview('easter');
  } finally {
    globalThis.sessionStorage = was;
  }
});

test('‹ and › step through the looks, round the ends', () => {
  const O = HOL.HOLIDAY_PREVIEW_ORDER;
  assert.equal(HOL.stepHolidayPreview('christmas', 1), 'beach');
  assert.equal(HOL.stepHolidayPreview('christmas', -1), 'thanksgiving');
  assert.equal(HOL.stepHolidayPreview(O[O.length - 1], 1), O[0]);
  assert.equal(HOL.stepHolidayPreview(O[0], -1), O[O.length - 1]);
  const seen = new Set();
  let id = O[0];
  for (let i = 0; i < O.length; i++) { seen.add(id); id = HOL.stepHolidayPreview(id, 1); }
  assert.equal(seen.size, O.length, '› visits every look');
});

test('the previewed look is on screen; the saved theme and the picker stay as they are', () => {
  const was = { s: globalThis.sessionStorage, l: globalThis.localStorage };
  try {
    globalThis.localStorage = storage({ [T.LS_THEME_KEY]: 'sapphire' });
    globalThis.sessionStorage = session();
    assert.equal(T.shownThemeId(), 'sapphire');
    HOL.saveHolidayPreview('halloween');
    assert.equal(T.shownThemeId(), 'halloween');
    assert.equal(T.loadTheme(), 'sapphire', 'the saved choice');
    assert.equal(T.getThemeById('sapphire').id, 'sapphire', 'the picker\'s swatches are their own themes');
    assert.equal(T.getThemeById('classic').id, 'classic');
    globalThis.localStorage = storage({ [T.LS_THEME_KEY]: 'holidays' });
    assert.equal(T.shownThemeId(), 'halloween', 'over Holidays too');
    HOL.saveHolidayPreview(null);
    assert.equal(T.shownThemeId(), 'holidays');
  } finally {
    globalThis.sessionStorage = was.s;
    globalThis.localStorage = was.l;
  }
});

test('the app puts the previewed look on screen, and never reloads into a loop', () => {
  const app = fs.readFileSync(path.join(UI, 'src', 'App.jsx'), 'utf8');
  const main = fs.readFileSync(path.join(UI, 'src', 'main.jsx'), 'utf8');
  assert.ok(main.includes('const themeId = shownThemeId();'), 'the boot paints the look on screen');
  assert.ok(app.includes('const shownId = holPreview || themeId;'));
  assert.ok(app.includes('if (themeId !== HOLIDAYS_ID || holPreview) return undefined;'),
    'the 1st-of-the-month check stays off during a preview (it would reload every 5 minutes)');
  assert.ok(app.includes('saveHolidayPreview(null);   // 3.9.17: picking a theme ends a preview'));
  assert.ok(app.includes('getThemeById(shownThemeId())?.holiday?.blocks'), 'The Hunt\'s blocks follow it too');
  assert.ok(app.includes('<HolidayPreviewBar '), 'the bar');
  assert.ok(/className="ss-app-header"[\s\S]{0,1600}<HolidayPreviewBar /.test(app), 'inside the sticky header, so the lights hang below it');
});

test('fast-forward runs the scene that many small steps a frame, up to 16', () => {
  const was = { window: globalThis.window, document: globalThis.document };
  const listeners = () => ({ addEventListener() {}, removeEventListener() {} });
  globalThis.window = { innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, ...listeners() };
  globalThis.document = { hidden: false, querySelector: () => null, querySelectorAll: () => [], ...listeners() };
  let frame = null;
  globalThis.requestAnimationFrame = (f) => { frame = f; return 1; };
  globalThis.cancelAnimationFrame = () => {};
  const dts = [];
  SCENES.__probe = () => ({ step: (dt) => dts.push(dt), draw() {} });
  try {
    const canvas = { style: {}, getContext: () => fakeCtx() };
    const decor = createHolidayDecor(canvas, { decor: '__probe' }, { speed: HOL.HOLIDAY_FF_SPEED });
    let t = 1000;
    const run = (n) => { dts.length = 0; for (let i = 0; i < n; i++) { t += 40; frame(t); } return dts.length; };
    run(1);
    assert.equal(run(10), 10 * HOL.HOLIDAY_FF_SPEED, `×${HOL.HOLIDAY_FF_SPEED}`);
    assert.ok(dts.every((d) => d > 0 && d <= 0.1), 'each step as small as a normal frame\'s');
    decor.setSpeed(1);
    assert.equal(run(10), 10, 'back to normal');
    decor.setSpeed(500);
    assert.equal(run(2), 32, 'never more than 16 a frame');
    decor.stop();
    const plain = createHolidayDecor(canvas, { decor: '__probe' });
    t += 1000; frame(t);
    assert.equal(run(5), 5, 'no speed given: one step a frame, as before');
    plain.stop();
  } finally {
    delete SCENES.__probe;
    globalThis.window = was.window;
    globalThis.document = was.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  }
});

test('the preview\'s words are in every language', () => {
  const src = fs.readFileSync(path.join(UI, 'src', 'i18n.js'), 'utf8');
  const line = src.split('\n').find((l) => l.startsWith('const DICT = '));
  const dict = JSON.parse(line.slice('const DICT = '.length, -1));
  const want = ['Preview', "See any holiday's look in this tab until you close it. Your saved theme stays as it is.",
    'Previewing', 'Previous look', 'Next look', 'Fast-forward', 'Stop',
    'Decorations are off in Minimal Mode', 'Decorations are off in Performance Mode',
    'Decorations are off: this device asks for less motion'];
  const app = fs.readFileSync(path.join(UI, 'src', 'App.jsx'), 'utf8');
  for (const k of want) assert.ok(app.includes(`'${k.replace(/'/g, "\\'")}'`), `App.jsx uses "${k}"`);
  for (const [lang, d] of Object.entries(dict)) {
    for (const k of want) assert.ok(typeof d[k] === 'string' && d[k].trim(), `${lang}: ${k}`);
  }
});

// ── 3.9.18: the new painted art ──────────────────────────────────────

test('the new pictures are cut: Pizza Day, July 4th, New Year, the snowman, the tree', () => {
  const cells = { slices: 6, pizzaguy: 2, pizzabox: 2, bunting: 1, fan: 1, eagle: 2, tinsel: 1, discoball: 1,
                  snowballs: 5, snowparts: 6, tree: 1, presents: 7 };
  for (const [name, n] of Object.entries(cells)) {
    assert.ok(SHEETS[name], name + ' is listed');
    assert.equal(SHEETS[name].r.length, n, `${name}: ${n} pictures`);
  }
  const decor = fs.readFileSync(path.join(UI, 'src', 'holiday-decor.js'), 'utf8');
  for (const [id, names] of Object.entries({ christmas: ['snowballs', 'snowparts'], july4: ['bunting', 'fan', 'bulbs', 'eagle'],
                                             newyear: ['tinsel', 'discoball'], pizzaday: ['slices', 'pizzaguy', 'pizzabox'] })) {
    const line = decor.split('\n').find((l) => l.startsWith(`  ${id}: [`) && l.includes("'"));
    for (const n of names) assert.ok(line && line.includes(`'${n}'`), `${id} loads its ${n} with the scene`);
  }
});

test('July 4th hangs bunting with fans and red, white and blue lights; New Year, tinsel and a disco ball', () => {
  const decor = fs.readFileSync(path.join(UI, 'src', 'holiday-decor.js'), 'utf8');
  const july4 = decor.slice(decor.indexOf('  july4(env) {'), decor.indexOf('  laborday(env) {'));
  // the bulbs sheet is the six lights in this order: red, green, yellow, blue, orange, white
  assert.ok(july4.includes("lights(env, ['#FF3B3B', '#FFFFFF', '#4DA6FF'], { look: 'bunting', bulbs: [0, 5, 3] })"), 'red, white and blue bulbs on the bunting');
  assert.ok(!july4.includes("'pennants'"), 'no drawn pennants');
  const ny = decor.slice(decor.indexOf('  newyear(env) {'), decor.indexOf('  valentines(env) {'));
  assert.ok(ny.includes('tinsel(env)') && !ny.includes("'streamers'"), 'tinsel, not drawn streamers');
  assert.ok(/bunting: \{ band: 'bunting'[^}]*hook: 'fan'/.test(decor), 'a fan on each of the bunting\'s hooks');
  assert.ok(/christmas: \{ band: 'garland'[^}]*hook: 'bow'/.test(decor), 'Christmas keeps its garland and bows');
});

test('the snowman is built on the bank just before it melts, and melts with it', () => withSeed(0x5170, () => {
  const h = HOLIDAY_THEMES.christmas.holiday;
  for (const [W, H, ground] of [[390, 844, 806], [390, 664, 620], [1440, 900, 860]]) {
    const scene = SCENES.christmas({ W, H, top: 118, room: 24, ground, colors: h.colors });
    const pile = scene.layers.find((l) => typeof l.fill === 'function');
    const man = scene.layers.find((l) => typeof l.phase === 'function');
    assert.ok(pile && man, 'a bank and a snowman');
    const seen = [];
    let t = 0, prev = 'wait', builtAt = null;
    while (t < 1500 && seen.filter((p) => p.phase === 'wait').length < 2) {
      scene.step(1 / 30); t += 1 / 30;
      const p = man.phase();
      if (p !== prev) {
        seen.push({ phase: p, t, fill: pile.fill(), melting: pile.melting() });
        if (p === 'build') { assert.ok(pile.fill() >= 0.33 && !pile.melting(), `${W}x${H}: built once the bank is a third deep (${pile.fill().toFixed(2)})`); builtAt = t; }
        if (p === 'stand') assert.ok(!pile.melting(), `${W}x${H}: finished before the melt`);
        if (p === 'melt') { assert.ok(pile.melting(), `${W}x${H}: melts when the bank does`); assert.ok(t - builtAt >= 9.4, 'once he\'s finished'); }
        prev = p;
      }
    }
    assert.deepEqual(seen.map((s) => s.phase).slice(0, 5), ['build', 'stand', 'melt', 'puddle', 'wait'], `${W}x${H}: ${JSON.stringify(seen.map((s) => s.phase))}`);
    const stand = seen[2].t - seen[1].t;
    // 3.9.20: "the snowman should appear sooner": up well before the melt
    assert.ok(stand > 60 && stand < 400, `${W}x${H}: stands ${stand.toFixed(0)} s before melting`);
    assert.ok(seen[0].t < (W > 1000 ? 120 : 70), `${W}x${H}: built ${seen[0].t.toFixed(0)} s into the first snowfall`);
    assert.ok(seen[4].t - seen[2].t <= 11, 'gone with the last of the snow');
  }
}));

test('the snowman draws nothing until his pictures load, and keeps to the screen', () => {
  const h = HOLIDAY_THEMES.christmas.holiday;
  const env = { W: 390, H: 844, top: 118, room: 24, ground: 806, colors: h.colors };
  const scene = withSeed(7, () => SCENES.christmas(env));
  const man = scene.layers.find((l) => typeof l.phase === 'function');
  withSeed(8, () => { let n = 0; while (man.phase() !== 'stand' && n++ < 30 * 600) scene.step(1 / 30); });
  assert.equal(man.phase(), 'stand');
  const ctx = placingCtx();
  man.draw(ctx);
  assert.equal(ctx.out.images.length, 0, 'no pictures: nothing drawn (no drawn stand-in)');
});

// ── 3.9.18: fireworks like the real thing ────────────────────────────

test('the fireworks burst every kind of shell, whole, under the header, within their budget', () => withSeed(0xF1BE, () => {
  for (const id of ['newyear', 'july4', 'lunarnewyear', 'diwali']) {
    const h = HOLIDAY_THEMES[id].holiday;
    for (const [W, H, ground] of [[390, 844, 806], [1440, 900, 860]]) {
      // 3.9.23: the 4th's show waits for dark: its night
      const env = { W, H, top: 118, room: 24, ground, colors: h.colors, clock: () => new Date(2027, 6, 4, 22, 0) };
      const show = SCENES[id](env).layers.find((l) => typeof l.stats === 'function');
      assert.ok(show, id + ' has fireworks');
      let whiteHot = 0, checked = 0;
      for (let f = 0; f < 30 * 120; f++) {
        show.step(1 / 30);
        if (f % 90 === 0) {
          // a star thrown out a moment ago starts white-hot (drawn from its life)
          for (const s of show.stats().stars) if (s.max - s.life < 0.05) { checked++; if (s.max > 0) whiteHot++; }
        }
      }
      const st = show.stats();
      for (const k of ['peony', 'chrysanthemum', 'willow', 'palm', 'ring', 'crackle', 'crossette', 'strobe', 'kamuro', 'dahlia']) {
        assert.ok(st.kinds[k] > 0, `${id} ${W}px: a ${k} in two minutes (${JSON.stringify(st.kinds)})`);
      }
      const n = Object.values(st.kinds).reduce((a, b) => a + b, 0);
      assert.ok(n >= 55 && n <= 150, `${id} ${W}px: a burst every second or two (${n} in two minutes)`);
      assert.ok(st.most <= st.max, `${id}: never more than ${st.max} stars (${st.most})`);
      for (const [x, y] of st.bursts) {
        assert.ok(y >= st.top - 1 && y <= st.low + 1, `${id}: bursts between ${st.top.toFixed(0)} and ${st.low.toFixed(0)} px down (${y.toFixed(0)})`);
        assert.ok(x >= W * 0.1 && x <= W * 0.9, `${id}: and across the middle (${x.toFixed(0)})`);
      }
      assert.ok(st.top >= env.top + 60, 'far enough under the header for a burst to open whole');
    }
  }
}));

test('a firework star starts white-hot, takes its colour and dies down to an ember', () => {
  const decor = fs.readFileSync(path.join(UI, 'src', 'holiday-decor.js'), 'utf8');
  const head = 'function fireworks(env, colors, opts = {}) {';
  assert.ok(decor.includes(head));
  const fw = decor.slice(decor.indexOf(head), decor.indexOf('\n}\n', decor.indexOf(head)));
  assert.ok(fw.includes('if (f < 0.12) { const u = f / 0.12; R = 255 + (R - 255) * u;'), 'white at first');
  assert.ok(fw.includes("ctx.globalCompositeOperation = 'lighter';"), 'glowing where they cross');
  assert.ok(/R \+= \(255 - R\) \* u; Gr \+= \(110 - Gr\) \* u; B \+= \(40 - B\) \* u;/.test(fw), 'a warm ember at the end');
});

// ── 3.9.20: walkers that walk, the snowman's scarf ───────────────────

test('the walkers are rigged: legs cut from the body, each swinging from its hip', () => {
  for (const [name, legs] of [['turkey', 2], ['leprechaun', 2], ['bunny', 2], ['lion', 4], ['pizzaguy', 2]]) {
    const m = SHEETS[name + 'rig'];
    assert.ok(m && Array.isArray(m.rig), name + ' has a rig');
    assert.equal(m.rig.length, legs, `${name}: ${legs} legs`);
    assert.equal(m.r.length, legs + 1, 'the body and its legs');
    const body = m.r[0];
    assert.ok(Math.abs(body[3] - m.n) <= 1, 'the body is the walker\'s height');
    for (let p = 0; p < legs; p += 2) {
      assert.deepEqual([m.rig[p][7], m.rig[p + 1][7]].sort(), [-1, 1], `${name}: the two legs of a pair start opposite ways`);
    }
    for (const [c, ox, oy, px, py, th, L] of m.rig) {
      assert.ok(c >= 1 && c <= legs, 'its own cell');
      assert.ok(px >= ox && px <= ox + m.r[c][2] && py >= oy && py <= oy + m.r[c][3], 'its hip is on the leg');
      assert.ok(py > body[3] * 0.4 && py < body[3], `${name}: hips below the middle (${py})`);
      assert.ok(L > body[3] * 0.08 && L < body[3] * 0.6 && Math.abs(th) < 1.2, `${name}: a leg's length and lean (${L}, ${th})`);
    }
  }
});

test('a rigged walker scissors its legs with its feet on the ground', () => {
  // the drawing calls, read back: each leg's rotation, and where the lowest foot lands
  const m = SHEETS.pizzaguyrig;
  globalThis.Image = class { set src(v) { this._src = v; this.naturalWidth = 100; queueMicrotask(() => this.onload && this.onload()); } get src() { return this._src; } };
  return (async () => {
    const sprites = await import(pathToFileURL(path.join(UI, 'src', 'holiday-sprites.js')).href + '?rig');
    sprites.preload(['pizzaguyrig']);
    await new Promise((r) => setTimeout(r, 0));
    // the far leg (forward in the picture, s = -1) is drawn first, the near one over it
    const order = m.rig.map((l, i) => i).sort((x, y) => (m.rig[x][7] - m.rig[y][7]) || (x - y));
    assert.deepEqual(order.map((i) => m.rig[i][7]), [-1, 1]);
    const turns = [], lifts = [];
    for (const t of [0, 0.09, 0.18, 0.27, 0.36, 0.45, 0.54, 0.63]) {
      const rot = [], sc = [], drawn = [];
      const ctx = { save() {}, restore() {}, translate() {}, beginPath() {}, ellipse() {}, fill() {},
                    scale(x, y) { sc.push(y); }, rotate(a) { rot.push(a); }, drawImage(img, sx) { drawn.push(sx); },
                    set fillStyle(v) {}, set globalAlpha(v) {} };
      assert.ok(sprites.paintPizzaGuy(ctx, 56, t), 'drawn from its rig');
      const legCell = (i) => m.r[m.rig[i][0]][0];
      assert.deepEqual(drawn, [legCell(order[0]), legCell(order[1]), m.r[0][0]], 'far leg, near leg, then the body');
      const angle = [], bend = [];
      order.forEach((i, j) => { angle[i] = rot[j] + m.rig[i][5]; bend[i] = 1 - sc[j + 1]; });   // sc[0]: the whole walker's size
      turns.push(angle);
      lifts.push(bend);
    }
    const spread = (i) => Math.max(...turns.map((r) => r[i])) - Math.min(...turns.map((r) => r[i]));
    assert.ok(spread(0) > 0.5 && spread(1) > 0.5, `both legs swing (${spread(0).toFixed(2)}, ${spread(1).toFixed(2)} rad)`);
    for (const r of turns) assert.ok(Math.abs(r[0] + r[1]) < 1e-9, 'one leg forward as the other goes back');
    // the leg coming forward lifts its foot; the one going back stays down
    for (let k = 1; k < turns.length; k++) {
      for (const i of [0, 1]) {
        const forward = turns[k][i] < turns[k - 1][i] - 1e-6;
        if (lifts[k][i] > 0.02) assert.ok(forward || lifts[k - 1][i] > 0.02, `leg ${i} lifts only as it comes forward`);
      }
    }
    assert.ok(Math.max(...lifts.map((b) => Math.max(...b))) > 0.1, 'a foot lifts visibly at mid-swing');
    assert.ok(lifts.every((b) => Math.min(...b) === 0), 'and the other is always on the ground');
  })().finally(() => { delete globalThis.Image; });
});

test('the snowman\'s scarf is drawn round his neck, not the picture of a scarf laid over him', () => {
  const decor = fs.readFileSync(path.join(UI, 'src', 'holiday-decor.js'), 'utf8');
  assert.ok(decor.includes('snowScarf(ctx, x, headC + d2 * 0.43, d1 * 0.8, now);'), 'a band where his head sits on his middle');
  assert.ok(!decor.includes('paintSnowPart(ctx, 1,'), 'no longer the scarf picture');
  const app = fs.readFileSync(path.join(UI, 'src', 'App.jsx'), 'utf8');
  // 3.9.30: the same tree stands under The Crew on a wide screen, so its size
  // and its drop into the padding are settings, the Firepower card's the defaults
  assert.ok(app.includes('const TREE_DOWN = 14;') && app.includes('function CardTree({ on, max = 190, down = TREE_DOWN, want = 0 })') &&
            app.includes('bottom: 2 - down'), 'the tree down into the card\'s padding');
  assert.ok(app.includes('const h = Math.min(max, room + down - 6);'), 'and bigger with it');
  // 3.9.37: every look's centerpiece stands there, Christmas's tree among them
  assert.ok(app.includes("crewTree={hasPiece(holidayDecor?.decor) ? <HolidayPiece decor={holidayDecor.decor} max={300} down={8}/> : null}"),
            'and, on a wide screen, under The Crew');
  assert.ok(app.includes("if (!P) return <CardTree on={decor === 'christmas'} max={max} down={down} want={want}/>;"), 'at Christmas it is the tree');
});

// ── 3.9.23: the holidays, next level ─────────────────────────────────
// Mid-Autumn, Bitcoin's own days and the halving, a countdown on the ticker,
// decorations that answer the mining (holiday-decor.js REACT and FINALE), the
// Hunt's pieces (holiday-hunt.js), the Year in Review (year-review.js), and
// two settings: how much decoration, and which holidays.
const DECOR = await import(pathToFileURL(path.join(UI, 'src', 'holiday-decor.js')).href);
const HUNT = await import(pathToFileURL(path.join(UI, 'src', 'holiday-hunt.js')).href);
const YR = await import(pathToFileURL(path.join(UI, 'src', 'year-review.js')).href);
const local = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

test('Christmas Eve: the whole moon, just inside the right edge, for the sleigh to cross (3.9.30)', () => {
  for (const W of [360, 390, 1280, 1920]) {
    const env = { W, top: 60, room: 21 };
    const m = DECOR.edgeMoon(env, 0.9, true);
    assert.ok(m.x + m.r <= W - 10 && m.x - m.r > W / 2, `${W} px: the whole moon on screen, at the right (${JSON.stringify(m)})`);
    const p = DECOR.edgeMoon(env);
    assert.ok(p.x - p.r < W && p.x + p.r > W && p.x > W, `${W} px: Mid-Autumn's moon still only peeks in`);
  }
  const decor = fs.readFileSync(path.join(UI, 'src', 'holiday-decor.js'), 'utf8');
  assert.equal((decor.match(/edgeMoon\(env, 0\.9, true\)/g) || []).length, 1, 'one place says where the moon is, for the picture and for the sleigh');
});

test('Christmas Eve: the moon is as large as the card has room for, and on nothing (3.9.39)', () => {
  const CELL = 12;
  const card = (W, H, top, ground, boxes) => {
    const w = Math.ceil(W / CELL), h = Math.ceil(H / CELL), map = new Uint8Array(w * h);
    for (const [l, t, r, b] of boxes) for (let y = Math.max(0, Math.floor(t / CELL)); y <= Math.min(h - 1, Math.floor(b / CELL)); y++) for (let x = Math.max(0, Math.floor(l / CELL)); x <= Math.min(w - 1, Math.floor(r / CELL)); x++) map[y * w + x] = 1;
    return { W, H, top, ground, room: 21, words: { free: { w, h, map, boxes } } };
  };
  const clear = (env, m) => env.words.free.boxes.every(([l, t, r, b]) => Math.hypot(Math.max(l - m.x, 0, m.x - r), Math.max(t - m.y, 0, m.y - b)) >= m.r + 6);
  const inside = (env, m) => m.x - m.r >= 6 && m.x + m.r <= env.W - 6 && m.y - m.r > env.top && m.y + m.r < env.ground;
  // Firepower: words at the top, the tree at the bottom, and the whole middle free
  const fire = card(390, 844, 88, 822, [[32, 124, 350, 180], [60, 590, 330, 784]]), big = DECOR.moonRoom(fire);
  assert.ok(big && big.r > 100 && big.r <= 390 * 0.3 + 0.01, `large: ${JSON.stringify(big)}`);
  assert.ok(clear(fire, big) && inside(fire, big), 'on nothing, and whole on the screen');
  // the Hunt: a gap between its picture and the reward
  const hunt = card(390, 844, 88, 822, [[32, 124, 360, 176], [32, 184, 362, 467], [32, 589, 362, 649], [32, 664, 362, 764]]), gap = DECOR.moonRoom(hunt);
  assert.ok(gap && gap.r > 48 && gap.r < 61, `as large as the gap: ${JSON.stringify(gap)}`);
  assert.ok(clear(hunt, gap) && inside(hunt, gap));
  // the crew: six rows and no room, so it stays the small one that comes with Santa
  assert.equal(DECOR.moonRoom(card(390, 844, 88, 822, Array.from({ length: 7 }, (_, i) => [32, 124 + i * 96, 362, 212 + i * 96]))), null);
  // it stays where it is while something else is only a little better
  const two = card(390, 844, 88, 822, [[0, 90, 390, 180], [0, 420, 390, 440], [0, 690, 390, 822]]), first = DECOR.moonRoom(two);
  two.moonTo = { x: 195, y: 560, r: 100 }; const kept = DECOR.moonRoom(two);
  assert.ok(first && kept && first.y < 420, 'the upper one of two');
  assert.ok(clear(two, first) && clear(two, kept));
  // no page to measure: the small one
  assert.equal(DECOR.moonRoom({ W: 390, H: 844, top: 88, ground: 822 }), null);
  // a computer: never larger than a hand
  const wide = DECOR.moonRoom(card(1440, 900, 56, 870, [[0, 60, 1440, 90]])); assert.ok(wide && wide.r <= 132);
});

test('Christmas Eve night: the moon stays up where there is room, and Santa crosses its middle (3.9.39)', () => {
  const env = { W: 390, H: 844, top: 90, ground: 814, level: 'full', colors: HOLIDAY_THEMES.christmas.holiday.colors, clock: () => new Date(2026, 11, 24, 21, 0, 0) };
  const scene = SCENES.christmas(env), eve = scene.layers.find((l) => l.moonY); env.moonTo = { x: 195, y: 460, r: 112 };
  let away = 0; const seen = [];
  for (let f = 0; f < 30 * 60; f++) { scene.step(1 / 30); const p = env.hooks.visitor.pos(); if (p) seen.push(p.y); else away++; }
  assert.ok(env.eve, 'the night is known, so the card is measured for it');
  assert.ok(away > 30 * 10 && seen.length > 30 * 8, 'Santa comes and goes');
  assert.ok(seen.slice(60).every((y) => Math.abs(y - (460 - 112 * 0.15)) <= 9), `across it (${Math.min(...seen)}..${Math.max(...seen)})`);
  assert.ok(Math.abs(eve.moonY() - (460 - 112 * 0.15)) < 0.5);
  const calm = { ...env, level: 'lights', moonTo: null, hooks: undefined, eve: undefined }; const quiet = SCENES.christmas(calm); for (let f = 0; f < 60; f++) quiet.step(1 / 30);
  assert.ok(!calm.eve, 'Lights only stays lights only');
  assert.ok(fs.statSync(path.join(UI, 'public', 'moon-big.webp')).size < 40000);
});

test('Christmas Eve night: every pass of the sleigh crosses the moon (3.9.30)', () => {
  const colors = HOLIDAY_THEMES.christmas.holiday.colors;
  for (const [W, H] of [[390, 844], [1920, 1080]]) {
    const ys = (when) => {
      const env = { W, H, top: 90, ground: H - 30, colors, clock: () => when };
      const scene = SCENES.christmas(env);
      const seen = [];
      for (let f = 0; f < 30 * 150; f++) {
        scene.step(1 / 30);
        const p = env.hooks.visitor.pos();
        if (p) seen.push(p.y);
      }
      const m = DECOR.edgeMoon(env, 0.9, true);
      return { seen, moon: m.y - m.r * 0.15 };
    };
    const eve = ys(new Date(2026, 11, 24, 21, 0, 0));
    assert.ok(eve.seen.length > 30 * 20, `${W}: Santa is out on Christmas Eve (${eve.seen.length} frames)`);
    assert.ok(eve.seen.every((y) => Math.abs(y - eve.moon) <= 8.5), `${W}: always across the moon (${Math.min(...eve.seen)}..${Math.max(...eve.seen)} vs ${eve.moon})`);
    const day = ys(new Date(2026, 11, 21, 12, 0, 0));
    assert.ok(day.seen.length > 0 && day.seen.some((y) => Math.abs(y - day.moon) > 9), `${W}: any other night he flies at his usual heights`);
  }
});

test('Christmas Eve night: when the page is measured again mid-pass, the sleigh glides to the moon (3.9.30)', () => {
  // just after the page opens the room under the header can measure far too
  // big, then right: the moon moves up, and Santa, already out, follows it
  const env = { W: 1280, H: 720, top: 56, room: 292, ground: 692, colors: HOLIDAY_THEMES.christmas.holiday.colors,
                clock: () => new Date(2026, 11, 24, 20, 56, 0) };
  const scene = SCENES.christmas(env);
  let out = 0;
  for (let f = 0; f < 30 * 4 && !out; f++) { scene.step(1 / 30); if (env.hooks.visitor.pos()) out = f; }
  assert.ok(out, 'Santa sets out');
  env.room = 21;
  for (let f = 0; f < 30 * 4; f++) scene.step(1 / 30);
  const p = env.hooks.visitor.pos(), m = DECOR.edgeMoon(env, 0.9, true);
  assert.ok(p && Math.abs(p.y - (m.y - m.r * 0.15)) <= 9, `still out, and across the moon where it is now (${p && p.y} vs ${m.y - m.r * 0.15})`);
});

test('Mid-Autumn: two days either side of the full moon, worldwide', () => {
  for (const [y, m, d] of [[2026, 9, 25], [2027, 9, 15], [2028, 10, 3]]) {
    const at = (dd) => HOL.holidayFor(local(y, m, dd), 'world', []).themeId;
    assert.equal(at(d), 'midautumn', `${y}-${m}-${d}`);
    assert.equal(at(d - 2), 'midautumn');
    assert.equal(at(d + 2), 'midautumn');
    assert.notEqual(at(d + 3), 'midautumn');
    assert.notEqual(HOL.holidayFor(local(y, m, d), 'us', []).themeId, 'midautumn', 'not in the US calendar');
  }
  assert.ok(HOL.HOLIDAY_PREVIEW_ORDER.includes('midautumn'));
});

test('the ticker counts down to the look\'s own day, then New Year after Christmas', () => {
  const cd = (date, r = 'us') => HOL.holidayCountdown(date, r);
  assert.deepEqual(cd(local(2026, 12, 18)), { id: 'christmas', days: 7 });
  assert.deepEqual(cd(local(2026, 12, 25, 23, 59)), { id: 'christmas', days: 0 });
  assert.deepEqual(cd(local(2026, 12, 26)), { id: 'newyear', days: 6 });
  assert.deepEqual(cd(local(2027, 7, 4)), { id: 'july4', days: 0 });
  assert.equal(cd(local(2027, 7, 5)), null, 'once the day has passed');
  assert.deepEqual(cd(local(2027, 11, 1)), { id: 'thanksgiving', days: 24 });
  assert.deepEqual(cd(local(2027, 9, 13), 'world'), { id: 'midautumn', days: 2 });
  assert.equal(cd(local(2027, 6, 15)), null, 'a surprise month has no day');
  assert.equal(HOL.easterSunday(2027).getTime(), local(2027, 3, 28, 0).getTime());
  assert.equal(HOL.easterSunday(2026).getTime(), local(2026, 4, 5, 0).getTime());
});

test('Bitcoin\'s days: the Genesis block on January 3rd, the white paper on October 31st', () => {
  assert.deepEqual(HOL.bitcoinDay(local(2027, 1, 3)), { id: 'genesis', years: 18 });
  assert.deepEqual(HOL.bitcoinDay(local(2026, 10, 31)), { id: 'whitepaper', years: 18 });
  assert.equal(HOL.bitcoinDay(local(2027, 1, 4)), null);
  assert.equal(HOL.bitcoinDay(local(2026, 12, 18)), null);
});

test('the halving: every 210,000 blocks, counted down and then celebrated', () => {
  assert.deepEqual(HOL.halvingAt(1049997), { next: 1050000, left: 3, since: 209997 });
  assert.deepEqual(HOL.halvingAt(1050010), { next: 1260000, left: 209990, since: 10 });
  assert.equal(HOL.halvingAt(0), null);
  assert.equal(HOL.halvingAt(undefined), null);
  assert.equal(HOL.halvingAt(100).since, Infinity, 'before the first halving there is none to celebrate');
  assert.ok(HOL.HALVING_SOON >= 1000 && HOL.HALVING_AFTER >= 100);
});

test('a holiday turned off gives its days to the month, and a month turned off is Classic', () => {
  const at = (date, r, off) => HOL.holidayFor(date, r, off);
  assert.equal(at(local(2026, 12, 18), 'us', ['christmas']).themeId, 'classic');
  assert.equal(at(local(2026, 12, 18), 'us', ['christmas']).off, true);
  assert.equal(at(local(2026, 12, 18), 'us', ['halloween']).themeId, 'christmas', 'others untouched');
  assert.equal(at(local(2027, 10, 29), 'world', ['diwali']).themeId, 'halloween', 'Diwali\'s days go back to October\'s look');
  assert.equal(at(local(2027, 10, 29), 'world', []).themeId, 'diwali');
  assert.equal(at(local(2027, 5, 22), 'us', ['pizzaday']).themeId, 'memorial');
  assert.equal(at(local(2027, 6, 15), 'us', ['surprise']).themeId, 'classic', 'the summer surprises go as one');
  // the countdown and the look on screen follow: none for a look that's off, no New Year if it's off
  const was = globalThis.localStorage;
  try {
    globalThis.localStorage = storage({ ss_holiday_off_v1: JSON.stringify(['christmas']), ss_holiday_region_v1: 'us' });
    assert.equal(HOL.holidayCountdown(local(2026, 12, 18), 'us'), null);
    assert.equal(T.activeThemeId(T.HOLIDAYS_ID, local(2026, 12, 18)), 'classic');
    globalThis.localStorage = storage({ ss_holiday_off_v1: JSON.stringify(['newyear']) });
    assert.deepEqual(HOL.holidayCountdown(local(2026, 12, 18), 'us'), { id: 'christmas', days: 7 });
    assert.equal(HOL.holidayCountdown(local(2026, 12, 27), 'us'), null);
  } finally {
    globalThis.localStorage = was;
  }
});

test('Settings lists the holidays the region has; the choices and the decoration level are kept', () => {
  const us = HOL.holidayChoices('us'), world = HOL.holidayChoices('world');
  for (const id of ['memorial', 'july4', 'laborday', 'thanksgiving']) assert.ok(us.includes(id) && !world.includes(id), id);
  for (const id of ['lunarnewyear', 'midautumn', 'muertos', 'diwali']) assert.ok(world.includes(id) && !us.includes(id), id);
  for (const list of [us, world]) {
    assert.equal(list[list.length - 1], 'surprise');
    assert.equal(new Set(list).size, list.length, 'each once');
    assert.ok(list.every((id) => id === 'surprise' || HOLIDAY_THEMES[id]), 'real looks');
  }
  const was = globalThis.localStorage;
  try {
    globalThis.localStorage = storage();
    assert.deepEqual(HOL.loadHolidayOff(), []);
    HOL.saveHolidayOff(['christmas', 'nonsense', 'surprise']);
    assert.deepEqual(HOL.loadHolidayOff(), ['christmas', 'surprise'], 'unknown ids dropped');
    globalThis.localStorage = storage({ ss_holiday_off_v1: '{not json' });
    assert.deepEqual(HOL.loadHolidayOff(), []);
    assert.equal(HOL.loadDecorLevel(), 'full', 'the full show unless chosen');
    HOL.saveDecorLevel('lights');
    assert.equal(HOL.loadDecorLevel(), 'lights');
    globalThis.localStorage = storage({ ss_holiday_decor_v1: 'loud' });
    assert.equal(HOL.loadDecorLevel(), 'full');
    globalThis.localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
    assert.equal(HOL.loadDecorLevel(), 'full', 'storage that throws');
    assert.deepEqual(HOL.loadHolidayOff(), []);
    HOL.saveDecorLevel('calm');
    HOL.saveHolidayOff(['easter']);
  } finally {
    globalThis.localStorage = was;
  }
});

test('every look answers a share, a new best and a block', () => {
  const kinds = new Set(['drop', 'twinkle', 'pop', 'salvo', 'visit', 'shoot']);
  for (const id of HOLIDAY_IDS) {
    const d = HOLIDAY_THEMES[id].holiday.decor;
    const r = DECOR.REACT[d], f = DECOR.FINALE[d];
    assert.ok(r && f, `${id}: reactions and a finale`);
    for (const k of ['share', 'best']) {
      assert.ok(typeof r[k] === 'string' && r[k].split('+').every((a) => kinds.has(a)), `${id} ${k}: ${r[k]}`);
    }
    const fw = f.fw || HOLIDAY_THEMES[id].holiday.colors;  // the look's own colours unless it names some
    assert.ok(Array.isArray(fw) && fw.length && fw.every((c) => /^#[0-9A-F]{6}$/i.test(c)), `${id} finale colours`);
    assert.ok(f.shells > 0, `${id} finale shells`);
  }
});

// a 2D context whose gradients and text measure work, for painters that use them
function paintCtx() {
  const calls = { n: 0 };
  const grad = { addColorStop() {} };
  return new Proxy({}, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === 'calls') return calls;
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createConicGradient') return () => grad;
      if (k === 'measureText') return () => ({ width: 10 });
      return () => { calls.n++; };
    },
    set: (t, k, v) => { t[k] = v; return true; },
  });
}

test('the Hunt strikes each holiday\'s own piece, drawn or pictured', () => {
  const pieces = new Set(Object.values(HUNT.HUNT_PIECE).flat());
  for (const [id, of] of Object.entries(HUNT.HUNT_PIECE)) { assert.ok(HOLIDAY_THEMES[id], `${id} is a look`); assert.ok(Array.isArray(of) && of.length, id); }
  for (const kind of pieces) {
    const ctx = paintCtx();
    const tint = { light: '#FF6B6B', mid: '#E0283F', dark: '#8E1022' };
    const drawn = HUNT.paintHuntPiece(ctx, kind, 24, 0.37, tint);
    assert.equal(typeof drawn, 'boolean', kind);
    if (HUNT.HUNT_DRAWN[kind]) assert.equal(drawn, true, `${kind} is drawn by hand, always`);
  }
  assert.equal(HUNT.paintHuntPiece(paintCtx(), 'nothing', 24, 0.1), false, 'an unknown piece: the block instead');
});

// a scene's draw calls after some seconds, at a decoration level
function sceneCalls(decor, level, secs, extra = {}) {
  return withSeed(0x3923, () => {
    const h = HOLIDAY_THEMES[decor].holiday;
    const env = { W: 390, H: 844, top: 90, ground: 814, colors: h.colors, lights: h.lights || null, level, ...extra };
    const scene = SCENES[h.decor](env);
    for (let f = 0; f < secs * 30; f++) scene.step(1 / 30);
    const ctx = fakeCtx();
    scene.draw(ctx);
    return ctx.calls.n;
  });
}

test('Decorations: the full show, calm with less of it, lights only with nothing falling', () => {
  // (the painted pictures don't load here: what's left in lights only is what's drawn by hand)
  for (const id of ['christmas', 'thanksgiving', 'stpatricks', 'valentines']) {
    const full = sceneCalls(id, 'full', 20), calm = sceneCalls(id, 'calm', 20), lights = sceneCalls(id, 'lights', 20);
    assert.ok(full > calm && calm > lights, `${id}: ${full} > ${calm} > ${lights}`);
  }
  assert.ok(sceneCalls('christmas', 'lights', 20) > 0, 'Christmas lights still hang');
  // July 4th after dark: a show in full, none of its own in lights only
  const night = { clock: () => new Date(2027, 6, 4, 22, 0) };
  const full = sceneCalls('july4', 'full', 30, night), lights = sceneCalls('july4', 'lights', 30, night);
  assert.ok(full > lights * 1.5, `fireworks in the full show: ${full} vs ${lights}`);
});

test('the decorations answer shares and bests, and a block\'s finale goes over its screen', () => {
  const was = { window: globalThis.window, document: globalThis.document };
  const listeners = () => ({ addEventListener() {}, removeEventListener() {} });
  globalThis.window = { innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, ...listeners() };
  globalThis.document = { hidden: false, querySelector: () => null, querySelectorAll: () => [], ...listeners() };
  let frame = null;
  globalThis.requestAnimationFrame = (f) => { frame = f; return 1; };
  globalThis.cancelAnimationFrame = () => {};
  try {
    for (const level of ['full', 'calm', 'lights']) {
      for (const id of HOLIDAY_IDS) {
        const canvas = { style: {}, getContext: () => fakeCtx() };
        const decor = createHolidayDecor(canvas, HOLIDAY_THEMES[id].holiday, { level });
        let t = 1000;
        const run = (n) => { for (let i = 0; i < n; i++) { t += 34; frame(t); } };
        run(3);
        decor.react('share', { n: 9 });
        decor.react('best');
        decor.react('height', { height: 1049997 });
        run(60);
        decor.celebrate(true);
        assert.equal(canvas.style.zIndex, '10000', `${id} ${level}: over the block-found screen`);
        run(60);
        decor.celebrate(false);
        assert.equal(canvas.style.zIndex, '', `${id} ${level}: back under the cards`);
        decor.stop();
        decor.react('best');
        decor.celebrate(true);
        assert.equal(canvas.style.zIndex, '', 'nothing after stop');
      }
    }
  } finally {
    globalThis.window = was.window;
    globalThis.document = was.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  }
});

test('Year in Review: Dec 26 to Jan 15, and its numbers', () => {
  assert.equal(YR.yearReviewShows(local(2026, 12, 25, 23, 59)), false);
  assert.equal(YR.yearReviewShows(local(2026, 12, 26, 0, 0)), true);
  assert.equal(YR.yearReviewShows(local(2027, 1, 15, 23, 59)), true);
  assert.equal(YR.yearReviewShows(local(2027, 1, 16, 0, 0)), false);
  assert.equal(YR.yearReviewShows(local(2027, 7, 4)), false);
  assert.equal(YR.fmtHashes(4.07e21), '4.07 ZH');
  assert.equal(YR.fmtHashes(5.2e20), '520 EH');
  assert.equal(YR.fmtHashes(0), '0');
  assert.equal(YR.pctOfBlock(4.1e10, 1.4509e14), '0.028%');
  assert.equal(YR.pctOfBlock(1.45e14, 1.45e14), '100.0%');
  assert.equal(YR.pctOfBlock(1e9, 1.45e14), '0.00069%');
  assert.equal(YR.pctOfBlock(1e6, 1.45e14), '<0.0001%', 'never written as 6.9e-7');
  assert.equal(YR.pctOfBlock(1e9, 0), null);
  const r = { year: 2026, hashes: 4.07e21, daysMined: 338, avgHashrate: 1.38e14, bestShare: 4.1e10, peakHashrate: 1.52e14,
    streak: 96, blocks: 0, miners: 3 };
  const s = YR.yearStats(r, 1.4509e14);
  assert.deepEqual(s.map((x) => x.k), ['hashes', 'days', 'avg', 'best', 'peak', 'streak', 'blocks', 'miners']);
  assert.deepEqual(s.filter((x) => x.wide).map((x) => x.k), ['hashes', 'best']);
  assert.equal(s.find((x) => x.k === 'best').l, 'best share · 0.028% of a block');
  assert.equal(s.find((x) => x.k === 'avg').v, '138 TH/s');
  // 3.9.50: 2026 as the engine's own totals tell it: as many numbers, none of them for a few days only
  const w = YR.yearStats({ ...r, whole: true, days: 250, peakFrom: '2026-12-19' }, 1.4509e14, undefined, (d) => `<${d}>`);
  assert.deepEqual(w.map((x) => x.k), ['hashes', 'days', 'avg', 'best', 'peak', 'work', 'blocks', 'miners']);
  assert.deepEqual([w[1].v, w[1].l], ['250', 'days since the start']);
  assert.equal(w[4].l, 'peak since <2026-12-19>');
  assert.deepEqual([w[5].v, w[5].l], ['0.653%', 'of the work a block takes']);
  assert.equal(YR.yearStats({ ...r, whole: true, days: 250, peakFrom: null }, 0)[4].l, 'peak hashrate');
  assert.equal(YR.yearStats({ ...r, whole: true, days: 250 }, 0)[5].v, '—', 'no difficulty yet');
});

test('the new words are in every language', () => {
  const src = fs.readFileSync(path.join(UI, 'src', 'i18n.js'), 'utf8');
  const line = src.split('\n').find((l) => l.startsWith('const DICT = '));
  const dict = JSON.parse(line.slice('const DICT = '.length, -1));
  const want = ['Mid-Autumn Festival', 'TODAY', 'BLOCKS', 'YEARS', 'Decorations', 'Full show', 'Calm', 'Lights only', 'Off',
    'Which ones', 'Tap one to turn it off: its days show the Classic look instead.', 'Summer surprises',
    'Your {year} in mining', 'hashes made', 'days mining', 'average hashrate', 'peak hashrate', 'best share', 'of a block',
    'longest streak (days)', 'blocks found', 'miners in the crew', 'Share', 'Saved', 'Sharing isn’t available here',
    'solo mining on my own node'];
  for (const [lang, d] of Object.entries(dict)) {
    for (const k of want) assert.ok(typeof d[k] === 'string' && d[k].trim(), `${lang}: ${k}`);
    assert.ok(d['Your {year} in mining'].includes('{year}'), `${lang}: the year goes in`);
  }
});

// ── 3.9.23: the snowman rolled in and melting for real ──────────────
// "can we have the snowman balls roll out into the screen, and assemble?
// Instead of sliding. Also when it melts something looks off."
// The drawing calls, read back with their whole transform: each picture's
// point, turn, size and how opaque it is.
function recorder() {
  let m = [1, 0, 0, 1, 0, 0], alpha = 1;
  const stack = [], drawn = [];
  const mul = (n) => {
    const [a, b, c, d, e, f] = m;
    m = [a * n[0] + c * n[1], b * n[0] + d * n[1], a * n[2] + c * n[3], b * n[2] + d * n[3], a * n[4] + c * n[5] + e, b * n[4] + d * n[5] + f];
  };
  return new Proxy({}, {
    get: (t, k) => {
      if (k === 'drawn') return drawn;
      if (k === 'globalAlpha') return alpha;
      if (k === 'save') return () => stack.push([m, alpha]);
      if (k === 'restore') return () => { const s = stack.pop(); if (s) [m, alpha] = s; };
      if (k === 'translate') return (x, y) => mul([1, 0, 0, 1, x, y]);
      if (k === 'scale') return (x, y) => mul([x, 0, 0, y, 0, 0]);
      if (k === 'rotate') return (r) => mul([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]);
      if (k === 'drawImage') return (img, sx, sy, sw, sh, dx, dy, dw) => {
        const name = (String(img.src).match(/holiday\/([a-z]+)\.webp/) || [])[1];
        drawn.push({ name, cell: SHEETS[name] ? SHEETS[name].r.findIndex((r) => r[0] === sx && r[1] === sy) : -1,
                     x: m[4], y: m[5], a: Math.atan2(m[1], m[0]), w: dw * Math.hypot(m[0], m[1]), alpha });
      };
      return k in t ? t[k] : () => {};
    },
    set: (t, k, v) => { if (k === 'globalAlpha') alpha = v; else t[k] = v; return true; },
  });
}

test('the snowman\'s balls roll in turning and are lifted on; he melts solid, comes down with the snow under him, and his things fall into the slush', () => {
  globalThis.Image = class { set src(v) { this._src = v; this.naturalWidth = 100; queueMicrotask(() => this.onload && this.onload()); } get src() { return this._src; } };
  return (async () => {
    // his pictures, loaded into the same module the scenes draw with
    const sprites = await import(pathToFileURL(path.join(UI, 'src', 'holiday-sprites.js')).href);
    sprites.preload(['snowballs', 'snowparts']);
    await new Promise((r) => setTimeout(r, 0));
    assert.ok(sprites.painted('snowballs') && sprites.painted('snowparts'));
    withSeed(0x5A0E, () => {
      const h = HOLIDAY_THEMES.christmas.holiday;
      const env = { W: 390, H: 844, top: 118, room: 24, ground: 806, colors: h.colors };
      const scene = SCENES.christmas(env);
      const pile = scene.layers.find((l) => typeof l.fill === 'function');
      const man = scene.layers.find((l) => typeof l.phase === 'function');
      const film = (secs) => {
        const out = [];
        for (let f = 0; f < secs * 30; f++) {
          const rec = recorder();
          man.draw(rec);
          out.push({ phase: man.phase(), drawn: rec.drawn });
          scene.step(1 / 30);
        }
        return out;
      };
      const pic = (fr, name, cell) => fr.drawn.find((d) => d.name === name && d.cell === cell);
      let n = 0;
      while (man.phase() !== 'build' && n++ < 30 * 600) scene.step(1 / 30);
      assert.equal(man.phase(), 'build');

      // the build: the big ball rolls in from off the left edge, turning and
      // growing, and stops unturned on his spot
      const build = film(12);
      const big = build.map((fr) => pic(fr, 'snowballs', 0)).filter(Boolean);
      assert.ok(big[0].x < 0, `comes in from off the edge (${big[0].x.toFixed(1)})`);
      const R0 = big[big.length - 1].w / 2;
      assert.ok(Math.abs(big[0].w / 2 - R0 * 0.6) < R0 * 0.05, 'starting smaller, as a ball does that picks up snow as it rolls');
      const turning = big.slice(0, 60).map((d) => d.a);
      assert.ok(new Set(turning.map((a) => a.toFixed(2))).size > 20, 'turning as it rolls, not sliding');
      // turned by how far it rolled over its size (a full turn and more)
      let turned = 0;
      for (let i = 1; i < 72; i++) turned += Math.abs(Math.atan2(Math.sin(big[i].a - big[i - 1].a), Math.cos(big[i].a - big[i - 1].a)));
      assert.ok(turned > Math.PI * 1.6, `turned ${(turned / (2 * Math.PI)).toFixed(2)} times`);
      assert.ok(Math.abs(big[big.length - 1].a) < 1e-9 && Math.abs(big[90].a) < 1e-9, 'and stops unturned');
      const spot = big[big.length - 1].x;
      // the middle one rolls up beside him and is lifted on top
      const mids = build.map((fr) => pic(fr, 'snowballs', 1)).filter(Boolean);
      const beside = mids.findIndex((d, i) => i > 0 && d.x === mids[i - 1].x);
      assert.ok(beside > 0 && mids[beside].x < spot - R0, 'stops beside him on the ground');
      const top = mids[mids.length - 1];
      assert.ok(top.x === spot && top.y < big[big.length - 1].y - R0, 'and ends up on top of the big one');
      assert.ok(mids.some((d) => d.y < top.y - 4), 'lifted up and over, not slid');
      assert.equal(build[build.length - 1].phase, 'stand');
      const dressed = build[build.length - 1].drawn;
      assert.ok(pic({ drawn: dressed }, 'snowballs', 3) && pic({ drawn: dressed }, 'snowballs', 4) && pic({ drawn: dressed }, 'snowparts', 0), 'then dressed: face, buttons and hat');

      // the melt
      n = 0;
      while (man.phase() !== 'melt' && n++ < 30 * 900) scene.step(1 / 30);
      assert.equal(man.phase(), 'melt');
      const bank0 = pile.level(spot);
      const melt = film(12);
      assert.ok(melt.some((fr) => fr.phase === 'puddle') && melt[melt.length - 1].phase === 'wait', 'melts, then the slush goes');
      const melting = melt.filter((fr) => fr.phase === 'melt');
      // solid to the last: never see-through, and never the old puddle picture
      for (const fr of melting) {
        const b = pic(fr, 'snowballs', 0);
        assert.ok(b && b.alpha === 1, 'the big ball, slumping, stays solid');
        // (only the last crumb of his head or middle fades)
        for (const d of fr.drawn) if (d.name === 'snowballs' && d.w > R0 * 0.65) assert.equal(d.alpha, 1, 'no see-through snowman');
      }
      assert.ok(!melt.some((fr) => fr.drawn.some((d) => d.name === 'snowparts' && d.cell === 5)), 'no second hat and scarf from the old puddle picture');
      // his head and middle shrink away, head first
      const headW = melting.map((fr) => (pic(fr, 'snowballs', 3) || { w: 0 }).w), midW = melting.map((fr) => (pic(fr, 'snowballs', 4) || { w: 0 }).w);
      const halfHead = headW.findIndex((w) => w < headW[0] / 2), halfMid = midW.findIndex((w) => w < midW[0] / 2);
      assert.ok(halfHead > 0 && halfMid > halfHead, `head first (half gone at ${(halfHead / 30).toFixed(1)} s), then the middle (${(halfMid / 30).toFixed(1)} s)`);
      // he comes down with the snow packed under him, not with the bank
      const baseY = melting.map((fr) => pic(fr, 'snowballs', 0).y);
      const fall = baseY[baseY.length - 1] - baseY[0], firstSecond = baseY[30] - baseY[0];
      assert.ok(fall > 10, `he does come down (${fall.toFixed(1)} px)`);
      assert.ok(firstSecond < fall * 0.25 && pile.level(spot) < bank0 * 0.5, `slowly at first (${firstSecond.toFixed(1)} of ${fall.toFixed(1)} px in the first second, while the bank went from ${bank0.toFixed(1)} to ${pile.level(spot).toFixed(1)} px)`);
      // his things fall off and lie in the slush the way they landed
      const end = melting[melting.length - 1];
      const lie = { 0: -0.45, 2: 0.3, 3: -0.85, 4: 0.85 };
      for (const [cell, a] of Object.entries(lie)) {
        const d = pic(end, 'snowparts', +cell);
        assert.ok(d, `snowparts ${cell} still there`);
        assert.ok(Math.abs(d.a - a) < 0.02, `lying at ${a} (${d.a.toFixed(2)})`);
        assert.ok(d.y > env.H - 30, `down on the ground (${d.y.toFixed(1)})`);
      }
      const onHim = pic(melting[0], 'snowparts', 0);
      assert.ok(onHim && Math.abs(onHim.a) < 0.05 && onHim.y < env.H - 60, 'the hat on his head when he starts');
    });
  })().finally(() => { delete globalThis.Image; });
});

// ── 3.9.37: what stands still goes behind the words ──────────────────

test('what stands still goes behind the words on the cards; what falls or passes by goes over them, in its own order', () => withSeed(0x3937, () => {
  const STILL = { tropical: 1, midautumn: 1, stpatricks: 1, muertos: 1, halloween: 1, diwali: 1 };
  for (const id of HOLIDAY_IDS) {
    const env = { W: 390, H: 844, top: 118, room: 24, ground: 806, colors: HOLIDAY_THEMES[id].holiday.colors, lights: null };
    const scene = DECOR.SCENES[id](env), seen = [];
    for (const l of scene.layers) l.draw = () => seen.push(l);
    const still = scene.layers.filter((l) => l.still), rest = scene.layers.filter((l) => !l.still);
    assert.equal(still.length, STILL[id] || 0, id + ': what stands still in it');
    scene.draw({}, () => seen.push('veil'));
    assert.deepEqual(seen, still.length ? [...still, 'veil', ...rest] : rest, id);
    seen.length = 0;
    scene.draw({});
    assert.deepEqual(seen, [...still, ...rest], id + ': without the words\' places');
    const visitor = env.hooks && env.hooks.visitor;
    if (visitor) assert.ok(!visitor.still, id + ': who passes by');
  }
  assert.equal(DECOR.wordsOn({ W: 390, H: 844 }), null, 'no page, no words');
  const m = DECOR.edgeMoon({ W: 390, H: 844, top: 118, room: 24 }), down = DECOR.edgeMoon({ W: 390, H: 844, top: 118, room: 24, sky: 90 });
  assert.deepEqual([down.x, down.y - m.y, down.r], [m.x, 90, m.r], 'the moon moves down to a clear stretch of sky');
}));

// Gavin, about Pizza Day: "I don't think we need to make less ... They fluttered down anyway"
test('as many pieces fall as always', () => {
  const decor = fs.readFileSync(path.join(UI, 'src', 'holiday-decor.js'), 'utf8');
  assert.ok(decor.includes('const FALL = { full: 1, calm: 0.45, lights: 0 };'));
});

test('every centerpiece has its picture, at its size, and its lights inside it', async () => {
  const { HOLIDAY_PIECES, hasPiece } = await import(pathToFileURL(path.join(UI, 'src', 'holiday-pieces.js')).href);
  const dir = path.join(UI, 'public', 'holiday', 'pieces');
  for (const [id, p] of Object.entries(HOLIDAY_PIECES)) {
    assert.ok(HOLIDAY_IDS.includes(id) && id !== 'christmas', id);
    const f = fs.readFileSync(path.join(dir, id + '.webp'));
    assert.equal(createHash('md5').update(f).digest('hex').slice(0, 8), p.v, id + "'s address changes with its picture");
    assert.ok(f.length < 90 * 1024, `${id}: ${f.length} bytes`);
    assert.deepEqual(webpSize(f), [p.w, p.h], id);
    for (const [x, y, r, rgb] of p.glow || []) assert.ok(x > 0 && x < 1 && y > -0.05 && y < 1 && r > 0 && r < 0.6 && /^\d+,\d+,\d+$/.test(rgb), id);
  }
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) assert.ok(HOLIDAY_PIECES[f.replace('.webp', '')], f + ' is used');
  assert.ok(hasPiece('christmas') && !hasPiece('classic') && !hasPiece(undefined));
  for (const id of HOLIDAY_IDS) assert.ok(hasPiece(id), `${id} has one`);      // all of them, since his sheets of December 23rd
});

test('Peak and the units can be read in every look', () => {
  const css = fs.readFileSync(path.join(UI, 'src', 'styles', 'global.css'), 'utf8');
  assert.ok(css.includes(':root { --unit:color-mix(in srgb, var(--amber) 78%, var(--bg-surface)); }'), 'their own shade, in each look');
  const lum = (h) => { const f = (v) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92); return [0.2126, 0.7152, 0.0722].reduce((a, k, i) => a + k * f(h[i]), 0); };
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const looks = [...css.matchAll(/^:root(?:\[data-theme="([a-z0-9-]+)"\])? \{\n?[^}]*?--bg-surface:(#[0-9A-Fa-f]{6})[^}]*?--amber:(#[0-9A-Fa-f]{6})/gm)];
  const ids = looks.map((m) => m[1] || 'classic');
  for (const id of [...HOLIDAY_IDS, 'classic', 'galaxy', 'matrix', 'synth', 'arctic', 'blood', 'paper', 'emerald', 'sapphire', 'cash', 'steampunk', 'cash-steam']) assert.ok(ids.includes(id), id);
  looks.forEach((m, k) => {
    const amber = hex(m[3]), card = hex(m[2]);
    const mix = amber.map((v, i) => v * 0.78 + card[i] * 0.22), [x, y] = [lum(mix), lum(card)].sort((p, q) => q - p);
    assert.ok((x + 0.05) / (y + 0.05) > 3, `${ids[k]}: ${((x + 0.05) / (y + 0.05)).toFixed(2)}:1`);
  });
});

// 3.9.42: LoneStrike Cash's four new looks were offered, and a tap on them did nothing: the check
// in front of it went by another list. test_settings_browser.py taps them all
test('what the picker offers is what it takes', () => {
  const app = fs.readFileSync(path.join(UI, 'src', 'App.jsx'), 'utf8');
  assert.ok(app.includes('{PICKER_IDS.map(id => {') && app.includes('if (!PICKER_IDS.includes(id)) return;'), 'one list for both');
  assert.deepEqual(T.PICKER_IDS, T.THEME_IDS);
  const themes = fs.readFileSync(path.join(UI, 'src', 'themes.js'), 'utf8');
  assert.ok(themes.includes("export const PICKER_IDS = IS_CASH ? ['cash', ...Object.keys(CASH_LOOKS)] : THEME_IDS;"));
});
