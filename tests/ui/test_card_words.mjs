// The words on the cards, in every language, and in LoneStrike Cash (3.9.35).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_card_words.mjs
//
// Until 3.9.35 the phone's cards had their words written into them: someone who
// chose German read "Remaining Blocks" and "tap to copy", and LoneStrike Cash said
// "BTC" in five places.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui', 'src');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const load = (f) => import(pathToFileURL(path.join(SRC, f)).href);
const { makeTT, SUPPORTED } = await load('i18n.js');
const { CARDS_DICT } = await load('i18n-cards.js');
const { fmtOdds, fmtOddsInverse, timeAgo, setTimeWords } = await load('utils.js');

const app = read('App.jsx');
const CARDS = fs.readdirSync(path.join(SRC, 'components', 'cards')).filter((f) => f.endsWith('.jsx')).map((f) => [f, read(`components/cards/${f}`)]);
const others = SUPPORTED.filter((l) => l !== 'en');
const slots = (s) => (String(s).match(/\{[a-z]+\}/g) || []).sort().join(' ');
// the source of a component: from its line to the next one that starts a function
const part = (name) => {
  const at = app.search(new RegExp(`^(?:function|const) ${name}\\b`, 'm'));
  assert.ok(at >= 0, name);
  const rest = app.slice(at + 10), end = rest.search(/^(?:function|const [A-Z]\w* = React\.memo)/m);
  return app.slice(at, at + 10 + (end < 0 ? rest.length : end));
};
// every text a piece of source hands the translator
const texts = (src) => [...src.matchAll(/\b_?tt\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\s*\)/g)].map((m) => (m[1] ?? m[2]).replace(/\\'/g, "'"));

test('every text of the cards has its 18 translations, with the same numbers to fill in', () => {
  assert.equal(Object.keys(CARDS_DICT).length, 18);
  assert.deepEqual(Object.keys(CARDS_DICT).sort(), [...others].sort());
  for (const [lang, words] of Object.entries(CARDS_DICT)) for (const [en, v] of Object.entries(words)) {
    assert.ok(v && String(v).trim(), `${lang}: ${en}`);
    assert.equal(slots(v), slots(en), `${lang}: ${en} -> ${v}`);
  }
});

test('nothing on a card is left without a translation', () => {
  // the same in every language: names, units, and what a miner's own screen calls it
  const same = new Set(['bc1q...', 'SOLO', 'Relay Fee', 'ZMQ', 'API', 'nostr', 'WebGL', '⬇ CSV', 'Solostrike Pulse']);
  const de = makeTT('de'), have = (t) => others.every((l) => makeTT(l)(t) !== t || CARDS_DICT[l][t] != null || inTables(t));
  const tables = ['i18n.js', 'i18n-cash.js', 'i18n-mine.js'].map(read).join('\n');
  const inTables = (t) => tables.includes(JSON.stringify(t) + ':') || tables.includes(JSON.stringify(t) + ' :') || tables.includes(`'${t.replace(/'/g, "\\'")}':`);
  for (const [name, src] of [...['HashrateChart', 'StrikeVelocityChart', 'WorkerGrid', 'BitcoinNodePanel', 'HealthStatusCard'].map((n) => [n, part(n)]), ...CARDS]) {
    for (const t of texts(src)) if (!same.has(t) && /[A-Za-z]{2}/.test(t)) assert.ok(have(t) || de(t) !== t, `${name}: "${t}"`);
  }
  // and what a card keeps in a table: why a share is refused, the lamps, the headline, the cards' names
  const src = Object.fromEntries(CARDS), quoted = (s) => [...s.matchAll(/'((?:[^'\\]|\\.)+)'/g)].map((m) => m[1]);
  const table = read('reject-reasons.js'), why = table.slice(table.indexOf('export const WHY = {'), table.indexOf('// a matter of time'));
  const reasons = [...why.matchAll(/^\s+(?:'([^']+)'|(\w+)): '([^']+)',$/gm)];
  assert.equal(reasons.length, 6);
  const health = src['HealthCard.jsx'].slice(src['HealthCard.jsx'].indexOf('const ROWS'), src['HealthCard.jsx'].indexOf('const COL ='));
  for (const t of [...reasons.flatMap((m) => [m[1] || m[2], m[3]]), ...quoted(health).filter((x) => /^[A-Z][A-Z ]+$/.test(x) && x !== 'CKPOOL'), ...[...read('card-ids.js').matchAll(/label:'([^']+)'/g)].map((m) => m[1])]) if (!same.has(t)) assert.ok(have(t), `"${t}"`);
});

test('the cards hold no words of their own: a title or a label goes through the translator', () => {
  for (const [name, code] of [...['HashrateChart', 'StrikeVelocityChart', 'WorkerGrid', 'BitcoinNodePanel', 'HealthStatusCard'].map((n) => [n, part(n)]), ...CARDS]) {
    const src = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(src, />▸ (?!\{tt\(|\{title\})/, `${name}: its title`);
    assert.doesNotMatch(src, /style=\{label\}>[A-Z]/, `${name}: a label`);
    if (name.endsWith('.jsx')) assert.doesNotMatch(src, /title="[A-Z]/, `${name}: a card's title`);
  }
});

test('no text holds an HTML entity: React shows it as it is written', () => {
  for (const f of ['i18n.js', 'i18n-cash.js', 'i18n-mine.js', 'i18n-cards.js']) assert.doesNotMatch(read(f), /&(?:lt|gt|amp|nbsp|quot|#\d+);/, f);
  for (const f of ['App.jsx', 'components/DesktopPages.jsx', ...CARDS.map(([f]) => `components/cards/${f}`)]) for (const t of texts(read(f))) assert.doesNotMatch(t, /&[a-z]+;/, `${f}: ${t}`);
});

test('the coin is never written out as BTC: LoneStrike Cash shows the same cards', () => {
  const bare = app.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(bare, /\btt\('BTC'\)/);
  assert.doesNotMatch(bare, /\}\s*BTC\s*</, 'an amount followed by BTC');
  assert.doesNotMatch(bare, />BTC Price/);
});

test('times and odds are said in the reader\'s language', () => {
  const now = Date.now();
  assert.equal(timeAgo(now - 3 * 60000), '3m ago');
  assert.equal(fmtOdds(82.1 * 365), '82.1 yrs');
  assert.equal(fmtOddsInverse(1 / 47500), '1 in 47.5K');
  setTimeWords(makeTT('de'));
  try {
    assert.equal(timeAgo(now - 3 * 60000), 'vor 3m');
    assert.equal(fmtOdds(82.1 * 365), '82.1 Jahre');
    assert.equal(fmtOddsInverse(1 / 47500), '1 zu 47.5K');
  } finally { setTimeWords(null); }
  assert.equal(timeAgo(now - 3 * 60000), '3m ago');
});

test('3.9.56: a refused share is explained wherever it is named, and one of its color is no fault of the miner’s', async () => {
  const { WHY, toneOf } = await load('reject-reasons.js');
  assert.deepEqual(['Above target', 'Stale', 'Invalid JobID', 'Duplicate', 'Ntime out of range', 'Invalid version mask'].map(toneOf), ['var(--amber)', 'var(--amber)', 'var(--amber)', 'var(--text-2)', 'var(--red)', 'var(--red)']);
  assert.equal(makeTT('en')('Above target'), 'Low difficulty', 'the engine’s name for it reads like a good thing'); for (const l of others) assert.notEqual(makeTT(l)('Above target'), 'Above target', l);
  // the card, the pool's window and a miner's
  assert.equal((app.match(/\{WHY\[reason\] && <div style=\{whyRow\}>\{tt\(WHY\[reason\]\)\}<\/div>\}/g) || []).length, 2); assert.match(read('components/cards/ShareCard.jsx'), /tt\(WHY\[r\.name\]\)/); assert.equal(Object.keys(WHY).length, 6);
});
