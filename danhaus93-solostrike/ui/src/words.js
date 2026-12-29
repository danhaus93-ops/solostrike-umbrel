// The reader's language for the parts of the app that aren't handed the translator (3.9.46):
// small pieces, tooltips, dates, and the sentences the API writes. App sets it on every render,
// before anything it draws asks for a word; until then, and in the tests, it is English.
import { IS_CASH, cashWords } from './coin.js';

let tt = (s) => s, lang = 'en';
export const setWords = (f, l) => { tt = typeof f === 'function' ? f : (s) => s; lang = l || 'en'; };

// fill('{n} ago', { n: '3m' }) -> '3m ago'; word() translates first
export const fill = (text, vars) => (vars ? String(text).replace(/\{([a-z]+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m)) : text);
export const word = (text, vars) => fill(tt(text), vars);
export const langNow = () => lang;

// ── Dates and times, as the reader's language writes them ──────────────────────
// The phone's own region counts when it speaks the app's language (Spanish as in Mexico on a
// Mexican phone), else the language's usual way. Digits stay the ones the rest of the app has.
const HOME = { zh: 'zh-CN', pt: 'pt-BR' }, kept = {};
export function localeOf(l = lang) {
  if (kept[l]) return kept[l];
  let own = null;
  try { own = [...(navigator.languages || []), navigator.language].find((x) => String(x || '').toLowerCase().split('-')[0] === l) || null; } catch (_) { /* no navigator */ }
  let out = own || HOME[l] || l;
  if (l === 'ar') out = `${out.split('-u-')[0]}-u-nu-latn`;
  try { new Intl.DateTimeFormat(out); } catch (_) { out = l === 'en' ? 'en' : HOME[l] || l; }
  return (kept[l] = out);
}
const dates = {};
// when(ts, { month: 'short', day: 'numeric' }) -> 'Dec 25', '25 dic', '12月25日'
export function when(at, how, l = lang) {
  const d = at instanceof Date ? at : new Date(at);
  const key = `${localeOf(l)} ${JSON.stringify(how)}`;      // each made once (3.9.55): some hundred of them were made a second
  try { return (dates[key] = dates[key] || new Intl.DateTimeFormat(localeOf(l), how)).format(d); } catch (_) { return d.toLocaleString('en', how); }
}
// The header's clock: '9:53 AM' over 'FRI DEC 25 2026' in English, its own order elsewhere
export function clockTime(d, l = lang) {
  if (l !== 'en') return when(d, { hour: 'numeric', minute: '2-digit' }, l);
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}
// Wall mode's date over its clock (3.9.54): 'Sunday, December 27, 2026', and 'Sun, Dec 27, 2026' where there is less room
export function fullDate(d, short = false, l = lang) {
  const how = short ? 'short' : 'long', t = when(d, { weekday: how, month: how, day: 'numeric', year: 'numeric' }, l);
  return short ? t.replace(/ de /g, ' ').replace(/ [гр]\.$/, '') : t;
}
export function clockDate(d, l = lang) {
  const p = (how) => when(d, how, l);
  if (l === 'en') return `${p({ weekday: 'short' })} ${p({ month: 'short' })} ${d.getDate()} ${d.getFullYear()}`.toUpperCase();
  // three that need a second line in words: T6 25/12/2026, 2026.12.25 (금), الجمعة 25/12/2026
  if (l === 'ko') return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} (${p({ weekday: 'short' })})`;
  if (l === 'vi' || l === 'ar') return `${p({ weekday: l === 'vi' ? 'narrow' : 'long' })} ${p({ day: 'numeric', month: 'numeric', year: 'numeric' })}`;
  const t = p({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).toLocaleUpperCase(localeOf(l));
  // the small words and dots go where they only make it longer: SEX 25 DEZ 2026
  return /^(?:ja|zh|ko|th|hi|vi)$/.test(l) ? t : t.replace(/[.,،]/g, '').replace(/ DE /g, ' ').replace(/ [ГР]$/, '');
}

// ── Sentences that come with their numbers in them ─────────────────────────────
// From the API: System Health's six checks, what became of a lost block, why a setting was
// refused. Each is found again by its shape and said in the reader's language. A sentence
// added there needs its line here (tests/ui/test_said.mjs reads the API's code for them).
export const SAID = [
  // /api/health/detailed
  'API + {pool} OK', 'API OK · {pool} quiet', 'API up · status: {status}', 'Healthy · {n} error', 'Healthy · {n} errors',
  '{n} samples · {h}h', 'Share {t} ago', 'Live · last block {t} ago', 'Missed block {n}', '{n}% free',
  // a lost block (block-watcher.js, issueText)
  'Block {n} was not submitted', 'Block {n} lost the race', 'Block {n} was rejected', 'block {n}',
  'LoneStrike found {at}, but your Bitcoin node did not answer for {s} seconds, so it never reached the network.',
  'ckpool saved it as {file} in its log folder.',
  'LoneStrike found {at}, but another block at that height reached your node first, so yours did not make the chain.',
  'LoneStrike found {at}, but the network kept another block at that height, so yours pays nothing.',
  'LoneStrike found {at}, but your Bitcoin node rejected it.',
  // a setting that was refused
  'Invalid {coin} address', '{field} must be a whole number', 'Max {n} webhooks',
  'frequency must be {a}–{b} MHz', 'coreVoltage must be {a}–{b} mV for this device',
  // how an Avalon is running
  'mode {a} · level {b}', 'mode {a}',
];
let made = null;
const shapes = () => made || (made = SAID.flatMap((key) => [...new Set([key, IS_CASH ? cashWords(key) : key])].map((s) => {
  const names = [];
  const re = new RegExp(`^${s.split(/(\{[a-z]+\})/).map((p) => (/^\{[a-z]+\}$/.test(p) ? (names.push(p.slice(1, -1)), '(.+?)') : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`);
  return [re, key, names];
})));
export function said(text) {
  if (typeof text !== 'string' || !text) return text;
  if (lang === 'en') return IS_CASH ? cashWords(text) : text;
  // (in LoneStrike Cash the translator gives back LoneStrike Cash's name in English, too: no translation)
  const own = tt(text);
  if (own !== text && own !== (IS_CASH ? cashWords(text) : text)) return own;
  for (const [re, key, names] of shapes()) {
    const m = re.exec(text);
    if (m) return fill(tt(key), Object.fromEntries(names.map((n, i) => [n, said(m[i + 1])])));
  }
  // "…, but your Bitcoin node rejected it: high-hash." The reason is the node's own code
  const why = /^(LoneStrike found .+?)(?:: | \()([\w :-]+)\)?\.$/.exec(text);
  if (why) return said(`${why[1]}.`).replace(/([.。।]?)$/, ` (${why[2]})$1`);
  // several sentences in one: each on its own, if every one of them is known
  const parts = text.replace(/([.!?]) (?=[A-Za-z])/g, '$1\n').split('\n');
  if (parts.length > 1) { const out = parts.map(said); if (out.some((s, i) => s !== parts[i])) return out.join(/^(?:zh|ja)$/.test(lang) ? '' : ' '); }
  return own;
}
