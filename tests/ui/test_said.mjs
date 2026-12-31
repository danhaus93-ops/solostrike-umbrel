// The sentences the API writes, in the reader's language (3.9.46, ui/src/words.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_said.mjs
//
// System Health said "Healthy · 0 errors" and a lost block "your Bitcoin node rejected it" to
// somebody reading Korean: the API writes those with their numbers in them, so no table of
// words could ever hold them. words.js knows each by its shape. A sentence added to the API
// without one stays English for everybody, so this reads the API's code for them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const API = path.join(APP, 'api', 'src');
const load = (f) => import(pathToFileURL(path.join(APP, 'ui', 'src', f)).href);
const { makeTT, SUPPORTED } = await load('i18n.js');
const { setWords, said, word, when, clockTime, clockDate, fullDate, localeOf, SAID } = await load('words.js');
const others = SUPPORTED.filter((l) => l !== 'en');
const inLang = (l, f) => { setWords(makeTT(l), l); try { return f(); } finally { setWords(null, 'en'); } };

// every message in the API's code: a text of its own after error:, message:, note:, title: or value:
function messages() {
  const S = String.raw`(?:'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|` + '`(?:[^`\\\\]|\\\\.)*`)';
  const out = new Map();
  for (const f of fs.readdirSync(API).filter((x) => x.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(API, f), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    for (const m of src.matchAll(new RegExp(String.raw`\b(?:error|message|note|title|value|lastTestError):\s*(${S}(?:\s*\+\s*${S})*)|\? (${S})\s*:\s*(${S})`, 'g'))) for (const lit of [m[1], m[2], m[3]]) {
      if (!lit) continue;
      const text = [...lit.matchAll(new RegExp(S, 'g'))].map((x) => x[0].slice(1, -1).replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\(.)/g, '$1')).join('');
      if (/[A-Za-z]{2,}[^A-Za-z]* [A-Za-z]/.test(text)) out.set(text, f);     // a sentence, not a code like 'no_ip'
    }
  }
  return out;
}
// files whose texts go elsewhere: to Discord and the like (say.js: tests/api/test_pool_language.js), to a gadget (say.js, too), to the log, to us
// in a report (3.9.64; and why Pulse leaves a relay out, 3.9.66);
// and the lost blocks, whole, in a test of their own below
const ELSEWHERE = new Set(['webhooks.js', 'device-api.js', 'status-poller.js', 'share-watcher.js', 'block-watcher.js', 'problem-report.js', 'relays.js']);
// what the app never shows as it is
const NOT_SHOWN = [
  /not supported in this API version/, /not initialized yet/, /^op must be|^id or all required|^No such block issue|^Unknown op|^payoutAddress required/,   // only a program sees these
  /^No LAN IP harvested|^could not reach the registry|^Set SS_REGISTRY|^1–24 chars|^proof-of-work took too long|^Privacy settings block/,                 // the app has words of its own for the code beside them
  /^HTTP |^unreadable reply|^socks-proxy-agent|^ZMQ library|^Identity regenerated|^bad-url|^rate limited|^export-backup requires|^Coordinates out of|^lat and lon|^Invalid region/,
  /^level must be 0|^unknown action|^key (?:created|replaced)| \(still failing/, /^BitAxe /, /^API \+ /,      // the app's own mistakes, the log, a name, and what is the same in every language
];

test('every sentence of the API is said in every language', () => {
  const all = messages();
  assert.ok(all.size > 40, `${all.size} sentences`);
  const left = [];
  for (const [text, f] of all) {
    if (ELSEWHERE.has(f) || NOT_SHOWN.some((r) => r.test(text))) continue;
    // with a number, an age or a plural where the code puts one
    const t = text.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, (x) => (/'s'/.test(x) ? 's' : /age/i.test(x) ? '3m ago' : '7'));
    const no = others.filter((l) => inLang(l, () => said(t)) === t);
    if (no.length) left.push(`${f}: ${t}   (${no.join(' ')})`);
  }
  assert.deepEqual(left, []);
});

test("System Health's six lines", () => {
  const lines = ['API + ckpool OK', 'API + pool OK', 'API OK · ckpool quiet', 'API up · status: starting', 'Healthy · 0 errors', 'Healthy · 1 error', 'Healthy · 14 errors', 'No samples', '480 samples · 8.0h',
    'No shares yet', 'Share 12s ago', 'Share 3m ago', 'Off · polling for blocks', 'Error · retrying', 'Waiting for a block', 'Live · last block 4m ago', 'Missed block 950,001', '41% free'];
  for (const l of others) for (const t of lines) {
    const v = inLang(l, () => said(t));
    if (!/^API \+/.test(t)) assert.notEqual(v, t, `${l}: ${t}`);
    for (const n of t.match(/\d[\d.,]*/g) || []) assert.ok(v.includes(n), `${l}: ${t} lost its ${n}: ${v}`);
    assert.doesNotMatch(v, /\{[a-z]+\}/, `${l}: ${v}`);
  }
  for (const t of lines) assert.equal(inLang('en', () => said(t)), t);
});

test('what became of a block, whole', () => {
  const { issueText } = createRequire(import.meta.url)(path.join(API, 'block-watcher.js'));
  const cases = [
    { kind: 'not-submitted', height: 950001 }, { kind: 'unsubmitted', height: 950001, noAnswerSecs: 300 }, { kind: 'unsubmitted', height: 950001, savedFile: 'block-950001.hex' },
    { kind: 'rejected', stale: true, height: 950001, reason: 'inconclusive' }, { kind: 'rejected', stale: true, height: 950001 }, { kind: 'rejected', height: 950001, reason: 'high-hash' }, { kind: 'rejected' },
  ];
  for (const c of cases) {
    const { title, message } = issueText(c);
    assert.equal(inLang('en', () => said(message)), message, 'in English as the API wrote it');
    for (const l of others) {
      const T = inLang(l, () => said(title)), M = inLang(l, () => said(message));
      assert.notEqual(T, title, `${l}: ${title}`); assert.notEqual(M, message, `${l}: ${message}`);
      if (c.height) { assert.ok(c.kind === 'not-submitted' || T.includes('950,001'), `${l}: ${T}`); assert.ok(c.kind === 'not-submitted' || M.includes('950,001'), `${l}: ${M}`); }
      if (c.reason) assert.ok(M.includes(c.reason), `${l}: the node's own reason stays: ${M}`);
      if (c.savedFile) assert.ok(M.includes(c.savedFile), `${l}: ${M}`);
      assert.doesNotMatch(M, /but your|another block|LoneStrike found/, `${l}: ${M}`);
    }
  }
});

test('a sentence nobody knows is shown as it came', () => {
  for (const l of SUPPORTED) for (const t of ['Something new happened at 3 o’clock.', 'HTTP 502', 'high-hash', '', null, undefined]) assert.equal(inLang(l, () => said(t)), t);
});

test('every shape has its translations, with the same fields', () => {
  const slots = (s) => (s.match(/\{[a-z]+\}/g) || []).sort().join();
  for (const key of SAID) for (const l of others) { const v = makeTT(l)(key); assert.equal(slots(v), slots(key), `${l}: ${key} -> ${v}`); }
});

test('dates and the clock in the reader’s language, with the digits the rest of the app has', () => {
  const d = new Date(2026, 11, 25, 21, 5);
  assert.equal(clockTime(d, 'en'), '9:05 PM');
  assert.equal(clockDate(d, 'en'), 'FRI DEC 25 2026');
  assert.match(clockDate(d, 'es'), /^VIE 25 DIC 2026$/);
  assert.match(clockDate(d, 'pt'), /^SEX 25 DEZ 2026$/);
  assert.match(clockDate(d, 'de'), /^FR 25 DEZ 2026$/);
  assert.match(clockDate(d, 'ja'), /2026.*12.*25/);
  for (const l of others) {
    const s = `${clockTime(d, l)} ${clockDate(d, l)} ${when(d, { month: 'short', day: 'numeric' }, l)}`;
    assert.doesNotMatch(s, /[٠-٩۰-۹०-९๐-๙]/, `${l}: ${s}`);
    assert.doesNotMatch(s, /\bFRI\b/, `${l}: ${s}`);
    assert.ok(localeOf(l).toLowerCase().startsWith(l), localeOf(l));
  }
  assert.equal(inLang('es', () => word('{n}% free', { n: 41 })), makeTT('es')('{n}% free').replace('{n}', '41'));
});

test('wall mode’s date (3.9.54): the day of the week, the month, the day and the year, long and short', () => {
  const d = new Date(2026, 11, 27, 11, 5), all = Array.from({ length: 365 }, (_, i) => new Date(2026, 0, 1 + i, 12));
  assert.deepEqual([fullDate(d, false, 'en'), fullDate(d, true, 'en')], ['Sunday, December 27, 2026', 'Sun, Dec 27, 2026']);
  assert.deepEqual([fullDate(d, false, 'es'), fullDate(d, true, 'es')], ['domingo, 27 de diciembre de 2026', 'dom, 27 dic 2026']);
  assert.match(fullDate(d, true, 'pt'), /^dom\.?, 27 dez\.? 2026$/); assert.match(fullDate(d, true, 'ru'), /2026$/);
  for (const l of ['en', ...others]) for (const day of all) for (const short of [false, true]) {
    const s = fullDate(day, short, l);
    assert.match(s, l === 'th' ? /2569/ : /2026/, `${l}: ${s}`); assert.match(s, new RegExp(`(?<!\\d)${day.getDate()}(?!\\d)`), `${l}: ${s}`);
    assert.doesNotMatch(s, /[٠-٩۰-۹०-९๐-๙]/, `${l}: ${s}`); assert.ok(s.length <= (short ? 26 : 40), `${l}: ${s}`);
    if (l !== 'en') assert.doesNotMatch(s, /day\b|\bSun\b/, `${l}: ${s}`);
  }
});

// ── What the pool writes itself (api/src/say.js) ──────────────────────────────
test('the pool and the dashboard say the same thing in the same words', () => {
  const { LANGS, SHARED } = createRequire(import.meta.url)(path.join(API, 'say-words.js'));
  assert.deepEqual([...LANGS].sort(), [...others].sort());
  const differ = [];
  for (const [en, row] of Object.entries(SHARED)) LANGS.forEach((l, i) => { const t = makeTT(l)(en); if (t !== row[i]) differ.push(`${l} ${en}: the pool says ${row[i]}, the dashboard ${t}`); });
  assert.deepEqual(differ, []);
});

test('a dashboard tells the pool its language: when it is picked, or while the pool has none', async () => {
  const { tellLang } = await load('poolLang.js');
  const t = (o) => tellLang({ lang: 'de', picked: false, told: null, poolHas: null, ...o });
  assert.equal(t({}), true, 'taken from the browser, and nobody told the pool yet');
  assert.equal(t({ lang: 'en' }), false, 'English is what it has anyway');
  assert.equal(t({ poolHas: 'es' }), false, 'opening the dashboard on another phone changes nothing');
  assert.equal(t({ picked: true, poolHas: 'es' }), true, 'picking a language does');
  assert.equal(t({ picked: true, told: 'de', poolHas: 'es' }), false, 'once: another screen has picked since');
  assert.equal(t({ picked: true, told: 'de', poolHas: null }), true, 'a new pool, or one set up again');
  assert.equal(t({ lang: 'en', picked: true, told: 'de', poolHas: 'de' }), true, 'back to English');
  assert.equal(t({ picked: true, poolHas: undefined }), false, 'an API before 3.9.46 has no such setting');
});

// 3.9.51: the weekly report comes at 6 pm where the pool's owner lives, and says what the power cost in
// the owner's money: a dashboard tells the pool both
test('which dashboard tells the pool where it is', async () => {
  const { tellHome, homeHere, homeKey } = await load('poolHome.js'), here = { zone: 'America/Chicago', currency: 'USD' }, t = (o) => tellHome({ here, told: null, poolHas: null, ...o });
  assert.equal(t({}), true, 'the first one'); assert.equal(t({ poolHas: undefined }), false, 'an API before 3.9.51 does not know it');
  assert.equal(t({ poolHas: { zone: 'Europe/Berlin', currency: 'EUR' } }), false, 'a second one, somewhere else, leaves it as it is');
  assert.equal(t({ poolHas: here, told: homeKey(here) }), false); assert.equal(t({ poolHas: here, told: 'America/New_York USD' }), true, 'the one that told it has moved'); assert.equal(t({ poolHas: here, told: 'America/Chicago EUR' }), true);
  assert.equal(t({ here: null }), false); const now = homeHere('EUR'); assert.ok(now.zone && now.currency === 'EUR');
});
