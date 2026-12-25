// The words in Settings, the pop-ups and the banners, in every language (3.9.46).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_page_words.mjs
//
// The cards were checked for this since 3.9.35 (test_card_words.mjs), the rest was not:
// 194 texts had no translation in any language, and some 60 more never asked for one,
// so the page of a miner said ONLINE and "This miner is not configured to point at"
// to somebody reading Japanese.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui', 'src');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const load = (f) => import(pathToFileURL(path.join(SRC, f)).href);
const { makeTT, SUPPORTED } = await load('i18n.js');
const { PAGES_DICT } = await load('i18n-pages.js');
const { CARDS_DICT } = await load('i18n-cards.js');
const { minerReadProblem, NO_API_TEXT } = await load('minerRead.js');

const others = SUPPORTED.filter((l) => l !== 'en');
const slots = (s) => (String(s).match(/\{[a-z]+\}/g) || []).sort().join(' ');
const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const FILES = (function walk(d) {
  return fs.readdirSync(path.join(SRC, d), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(path.join(d, f.name)) : /\.jsx$/.test(f.name) ? [path.join(d, f.name)] : []));
})('');
const app = read('App.jsx');
const part = (name) => {
  const at = app.search(new RegExp(`^(?:function|const) ${name}\\b`, 'm'));
  assert.ok(at >= 0, name);
  const rest = app.slice(at + 10), end = rest.search(/^(?:function|const [A-Z]\w* = React\.memo)/m);
  return app.slice(at, at + 10 + (end < 0 ? rest.length : end));
};

test('every text of the pages has its 18 translations, with the same fields to fill in', () => {
  assert.deepEqual(Object.keys(PAGES_DICT).sort(), [...others].sort());
  for (const [lang, words] of Object.entries(PAGES_DICT)) for (const [en, v] of Object.entries(words)) {
    assert.ok(typeof v === 'string' && v.trim(), `${lang}: ${en}`);
    assert.equal(slots(v), slots(en), `${lang}: ${en} -> ${v}`);
    assert.equal(/^\s|\s$/.test(v), /^\s|\s$/.test(en) && !/[：]$/.test(v), `${lang}: a space at an end of "${v}"`);
    assert.equal((v.match(/\n/g) || []).length, (en.match(/\n/g) || []).length, `${lang}: the paragraphs of "${en.slice(0, 40)}"`);
    assert.equal(CARDS_DICT[lang][en], undefined, `"${en}" is a card's already`);
  }
});

test('nothing the app shows is left in English for everybody', () => {
  // names, units, protocols and examples: the same in every language
  const same = new Set(['API', 'ASIC °C', 'VR °C', 'J/TH', 'LoneStrike', 'Pulse', 'STRIKES', 'Strikes', 'Strikers', 'striker', 'SV2', 'TLS', 'TLS :4333',
    'WebGL', 'Webhooks', 'ZMQ', 'bc1q...', 'ckpool', 'https://…', 'nostr', '⬇ CSV', 'The Hunt', 'Hashrate', 'STRIKERS']);      // Gavin's list, below, and units
  const T = others.map((l) => makeTT(l)), left = new Set();
  for (const f of FILES) for (const m of bare(read(f)).matchAll(/\b_?tt\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\s*[),]/g)) {
    const t = (m[1] ?? m[2]).replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
    if (/[A-Za-z]{2}/.test(t) && !same.has(t) && T.every((tt) => tt(t) === t)) left.add(`${f}: ${t}`);
  }
  assert.deepEqual([...left], []);
});

test('a new translation is the one that is shown: no older entry stands before it', () => {
  for (const l of others) { const tt = makeTT(l); for (const [en, v] of Object.entries(PAGES_DICT[l])) assert.equal(tt(en), v, `${l}: ${en}`); }
});

test('why a miner cannot be read is said in every language, whatever the code', () => {
  const all = new Set([NO_API_TEXT, 'Aligned with LoneStrike', 'LoneStrike is backup', 'Not on LoneStrike', 'Can’t verify pool', '5 min', '1 hour', '24 hours', '7 days']);
  for (const [status, error] of [['unreachable', 'timeout'], ['disabled', 'http_401'], ['disabled', 'ECONNREFUSED'], ['disabled', 'http_404']]) {
    const p = minerReadProblem({ status, error });
    all.add(p.label); all.add(p.text);
  }
  for (const t of all) for (const l of others) assert.ok(PAGES_DICT[l][t] || makeTT(l)(t) !== t, `${l}: ${t.slice(0, 60)}`);      // ("5 min" is "5 min" in Spanish)
});

test('a choice of two texts is translated, too', () => {
  for (const t of ['{n} worker', '{n} workers', '{n} strike', '{n} strikes']) for (const l of others) assert.ok(PAGES_DICT[l][t], `${l}: ${t}`);
});

test('the pop-ups and banners hold no words of their own: they go through the translator', () => {
  // what may stand there as it is: units, protocols and names
  const fine = /^(?:TH\/s|GH\/s|MHz|rpm|mV|sat\/v?B|kWh|TLS|SSL|SV2|NiceHash|ASIC|Hobby|°C|W|J\/TH|BTC|BCH|SOLO|STRIKER|stratum\+tcp:\/\/|cat ~\/umbrel\/app-data\/|\/api-key|x|%|v|\W)*$/;
  for (const name of ['HotMinerBanner', 'OfflineToasts', 'ShareStatsModal', 'SetupForm', 'HealthDetailModal', 'DisplayTab', 'ReckoningModal', 'PoolAlignmentBlock', 'WorkerDetailModal', 'TuningControls']) {
    const src = bare(part(name));
    // JSX text: what stands between a > or } and the next < or {, on its own line or after a tag
    const own = [...src.matchAll(/^\s*([A-Z][A-Za-z'’ ]{3,}[A-Za-z.!…])\s*$/gm)].map((m) => m[1]);
    const inline = [...src.matchAll(/<\w+(?:\s[^<>]*?(?:\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}[^<>{}]*)*)?>([^<>{}\n]*[A-Za-z]{3}[^<>{}\n]*)[<{]/g)].map((m) => m[1].trim());
    const left = [...own, ...inline].filter((t) => !/^\w+\($/.test(t) && !fine.test(t.replace(/\s+/g, '')) && !fine.test(t));
    assert.deepEqual(left, [], name);
  }
});

// every table of words there is: { name: { language: { English: translation } } }
async function allTables() {
  const line = read('i18n.js').split('\n').find((l) => l.startsWith('const DICT = '));
  const tables = { DICT: JSON.parse(line.slice('const DICT = '.length).replace(/;\s*$/, '')) };
  for (const f of ['i18n-mine.js', 'i18n-cash.js', 'i18n-cards.js', 'i18n-pages.js']) for (const [k, v] of Object.entries(await load(f))) if (v && v.uk && typeof v.uk === 'object') tables[k] = v;
  assert.ok(Object.keys(tables).length >= 5, Object.keys(tables).join(' '));
  return tables;
}

// Gavin's list, June 9, 2026: these stay English in every language, miners everywhere say them so.
// (Share, difficulty and worker are translated.) Until 3.9.46 some never did: The Hunt was La Caza,
// Strikers were "the hitters" in Arabic, and hashrate had a word of its own in eight languages.
test("the words that stay English in every language, by Gavin's list", async () => {
  const list = {
    Bitcoin: /\bbitcoin\b/i, BTC: /\bBTC\b/, LoneStrike: /LoneStrike/, Pulse: /\b(?:Pulse|PULSE)\b/, Hunt: /\b(?:Hunt|HUNT)\b/, Strike: /\bstrikes?\b/i, Striker: /\bstrikers?\b/i,
    hashrate: /\bhashrate\b/i, stratum: /\bstratum\b/i, nonce: /\bnonces?\b/i, nostr: /\bnostr\b/i, ckpool: /\bckpool\b/i, ZMQ: /\bZMQ\b/i, TLS: /\bTLS\b/i, RPC: /\bRPC\b/i, ASIC: /\bASICs?\b/i, 'J/TH': /J\/TH/i, sats: /\bsats?\b/i,
  };
  const has = (word, v) => new RegExp(word === 'sats' ? 'sats?' : word.replace('/', '\\/'), 'i').test(v);
  const bad = [];
  let n = 0;
  for (const [name, t] of Object.entries(await allTables())) for (const l of others) for (const [en, v] of Object.entries(t[l] || {})) {
    if (typeof v !== 'string') continue;
    for (const [word, re] of Object.entries(list)) if (re.test(en)) { n++; if (!has(word, v)) bad.push(`${name} ${l}: "${en.slice(0, 50)}" says ${word}: ${v.slice(0, 50)}`); }
  }
  // and nothing else does: Strike Gold and The Reckoning have a name of their own in each language, used wherever they are named
  for (const l of others) {
    const tt = makeTT(l), low = (t) => tt(t).toLocaleLowerCase(l);
    assert.notEqual(tt('Strike Gold'), 'Strike Gold', l); assert.notEqual(tt('The Reckoning'), 'The Reckoning', l);
    assert.equal(low('THE RECKONING'), low('The Reckoning'), l);
    assert.ok(tt('Use the same ports as your own miners and name the worker braiins, nicehash or rental. The pool gives it a difficulty made for big hashrate, and the Strike Gold card opens while it mines.').includes(tt('Strike Gold')), `${l}: Strike Gold by its name`);
    for (const en of ['Best share', 'Workers', 'Difficulty', 'Share Stats', 'Best Diff']) assert.notEqual(tt(en), en, `${l}: ${en}`);
  }
  assert.ok(n > 3000, `${n} places`);
  assert.deepEqual(bad, []);
  // and the Language tab says so, with examples that are English indeed
  for (const l of others) assert.match(makeTT(l)('Choose the display language. Mining terms (hashrate, stratum…) stay in English on purpose — they read correctly to miners everywhere. Auto-detected from your browser on first run; unsupported languages fall back to English.'), /\(hashrate(?:, |、| و)stratum…\)/i, l);
});

// Three of the oldest entries stood under the wrong languages: a German read "Hobby Port" in
// Arabic, somebody in Poland "Best Share" in Russian.
test("each language has its own letters, not another one's", async () => {
  const tables = await allTables();
  const script = { cyrillic: /[\u0400-\u04ff]/, arabic: /[\u0600-\u06ff]/, devanagari: /[\u0900-\u097f]/, thai: /[\u0e00-\u0e7f]/, kana: /[\u3040-\u30ff]/, hangul: /[\uac00-\ud7af]/, han: /[\u4e00-\u9fff]/ };
  const has = { ru: ['cyrillic'], uk: ['cyrillic'], ar: ['arabic'], hi: ['devanagari'], th: ['thai'], ja: ['kana', 'han'], ko: ['hangul', 'han'], zh: ['han'] };
  // and the accents of those that write Latin
  const latin = { es: 'áéíóúüñ', pt: 'áâãàçéêíóôõúü', fr: 'àâçéèêëîïôûùüÿœæ', de: 'äöüßéø', it: 'àèéìíîòóùú', id: 'é', nl: 'éëïöüèáó', pl: 'ąćęłńóśźż', tr: 'çğıöşüâîû' };
  const bad = [];
  let n = 0;
  for (const [name, t] of Object.entries(tables)) for (const l of others) for (const [en, v] of Object.entries(t[l] || {})) {
    if (typeof v !== 'string') continue;
    n++;
    for (const [s, re] of Object.entries(script)) if (re.test(v) && !(has[l] || []).includes(s) && !re.test(en)) bad.push(`${name} ${l}: "${en.slice(0, 40)}" is ${s}: ${v.slice(0, 40)}`);
    if (latin[l]) for (const c of v.toLowerCase().normalize('NFC')) if (/[\u00df-\u024f\u1e00-\u1eff]/.test(c) && c !== '÷' && !latin[l].includes(c) && !en.toLowerCase().includes(c)) { bad.push(`${name} ${l}: "${en.slice(0, 40)}" has ${c}: ${v.slice(0, 40)}`); break; }
  }
  assert.ok(n > 15000, `${n} texts`);
  assert.deepEqual(bad, []);
});
