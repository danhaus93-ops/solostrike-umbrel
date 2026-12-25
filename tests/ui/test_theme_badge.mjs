// The theme of each Pulse pool, and its coin (3.9.47, ui/src/themeBadge.js, themeCoins.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_theme_badge.mjs
//
// How the id gets there is in tests/api/test_pulse_theme.js. The dashboard names it. (That each picture is
// there, under an address that changes with it, is in test_miner_art.mjs.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui', 'src');
const load = (f) => import(pathToFileURL(path.join(SRC, f)).href);
const { themeOf, themeBadge, themeSplit, tellTheme } = await load('themeBadge.js');
const { PICKER_IDS, THEMES } = await load('themes.js');
const { COINS, BLANK } = await load('themeCoins.js');
const { makeTT, SUPPORTED } = await load('i18n.js');

test('every theme that can be picked has a name and a coin of its own', () => {
  const seen = new Set(BLANK);
  for (const id of PICKER_IDS) {
    const t = themeOf(id);
    assert.ok(t && t.name, id);
    assert.equal(t.coin.length, 2, 'one for a list, one on its own');
    for (const c of t.coin) { assert.match(c, new RegExp(`^/coins/btc-${id}(?:-l)?\\.webp\\?v=[0-9a-f]{8}$`)); assert.ok(!seen.has(c), c); seen.add(c); }
  }
  assert.deepEqual(Object.keys(COINS.btc).sort(), [...PICKER_IDS].sort(), 'and none for a theme there is not');
  assert.equal(themeOf('steampunk').name, 'Steampunk');
  assert.equal(themeOf('holidays').name, 'Holidays', 'whatever the month');
  assert.equal(themeOf('classic').name, THEMES.classic.label);
});

test('the names are translated', () => {
  for (const l of SUPPORTED.filter((x) => x !== 'en')) for (const t of ['Classic', 'Theme', 'Themes in network', 'Other themes', 'Older versions']) if (`${l} ${t}` !== 'de Theme') assert.notEqual(makeTT(l)(t), t, `${l}: ${t}`);   // a German says Theme, too, as on the Settings tab
});

test('a coin for what a broadcast names, and none for anything else', () => {
  assert.equal(themeBadge({ theme: 'galaxy', isOwn: false }, 'steampunk').name, 'Galaxy');
  for (const theme of [null, undefined, '', 'a-theme-of-tomorrow', '<b>x</b>', 'constructor', '__proto__', 7]) assert.equal(themeBadge({ theme, isOwn: false }, 'steampunk'), null, String(theme));
  assert.equal(themeBadge(null, 'steampunk'), null);
});

test('your own pool shows the theme on this screen, before its broadcast comes back', () => {
  assert.equal(themeBadge({ isOwn: true, theme: null }, 'steampunk').id, 'steampunk');
  assert.equal(themeBadge({ isOwn: true, theme: 'galaxy' }, 'steampunk').id, 'steampunk', 'just changed');
});

test('the count: most first, then themes of a newer version, older versions last', () => {
  assert.deepEqual(themeSplit({ classic: 4, steampunk: 7, unknown: 9, 'a-new-one': 2, another: 1, galaxy: 4 }).map((r) => [r.key, r.count]),
    [['steampunk', 7], ['classic', 4], ['galaxy', 4], ['other', 3], ['unknown', 9]]);
  assert.equal(themeSplit({ unknown: 12 }), null, 'nobody says theirs yet: no box');
  for (const x of [null, undefined, 'x', {}]) assert.equal(themeSplit(x), null);
});

test('who tells the pool, and when', () => {
  const say = (o) => tellTheme({ theme: 'steampunk', picked: true, told: null, poolHas: null, ...o });
  assert.equal(say({}), true, 'the pool has none');
  assert.equal(say({ picked: false, theme: 'classic' }), true, 'not even a picked one: better than none');
  assert.equal(say({ poolHas: 'galaxy' }), true, 'this browser has a choice it never told');
  assert.equal(say({ poolHas: 'galaxy', told: 'steampunk' }), false, 'told already: another screen has been changed since, and that one counts');
  assert.equal(say({ poolHas: 'steampunk', told: 'steampunk', theme: 'jungle' }), false, 'no theme of ours');
  assert.equal(say({ poolHas: 'steampunk', told: 'steampunk', theme: 'galaxy' }), true, 'changed here');
  assert.equal(say({ poolHas: 'steampunk', picked: false, theme: 'classic' }), false, 'a new computer that opens the dashboard changes nothing');
  assert.equal(say({ poolHas: undefined }), false, 'an API before 3.9.47 has nowhere to put it');
});

test("LoneStrike Cash names its own looks, and none of LoneStrike's", () => {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `globalThis.window = { __LS_COIN: 'bch' }; const { themeOf } = await import(${JSON.stringify(pathToFileURL(path.join(SRC, 'themeBadge.js')).href)}); console.log(JSON.stringify(['cash', 'steampunk', 'greenback', 'vault', 'roll', 'jade', 'galaxy', 'holidays', 'cash-note'].map((id) => { const t = themeOf(id); return t && [t.name, t.coin[1].split('?')[0]]; })));`], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(out), [['Classic', '/coins/bch-cash-l.webp'], ['Steampunk', '/coins/bch-steampunk-l.webp'], ['Greenback', '/coins/bch-greenback-l.webp'], ['The Vault', '/coins/bch-vault-l.webp'],
    ['High Roller', '/coins/bch-roll-l.webp'], ['Jade Temple', '/coins/bch-jade-l.webp'], null, null, null]);
});
