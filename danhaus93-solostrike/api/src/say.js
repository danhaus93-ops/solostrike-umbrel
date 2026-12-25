// What the pool writes itself, in the language its dashboard is set to (3.9.46): messages to Discord,
// Slack, ntfy and other webhooks, the tiles on Umbrel's home screen, and the sentence a gadget speaks.
//
// A pool has no language: the dashboard tells it which one it speaks (POST /api/config { lang }). With
// several screens on one pool the language picked last counts, and until one tells it, it is English.
'use strict';
const { COIN, isCash } = require('./coin');
const { LANGS, TEXTS, SHARED } = require('./say-words');

const langOf = (v) => (v === 'en' || LANGS.includes(v) ? v : null);

// Shared code says LoneStrike and Bitcoin; in LoneStrike Cash it means that app and that coin
const inCoin = (s) => (isCash ? s.replace(/\bLoneStrike\b(?! Cash)/g, COIN.app).replace(/\bBitcoin\b(?![ -]?Cash)/g, COIN.name) : s);

const fill = (text, vars) => (vars ? text.replace(/\{([a-z]+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m)) : text);

// say('es', '{n} days', { n: 3 }) -> '3 días'; a text that isn't in the tables comes back as it is
function say(lang, text, vars) {
  const row = TEXTS[text] || SHARED[text], i = LANGS.indexOf(lang);
  const out = inCoin((row && i >= 0 && row[i]) || text);
  return fill(out, vars);
}

// Sentences one after another: Chinese and Japanese ones end in 。 and need no blank between them
const inARow = (...parts) => parts.filter(Boolean).reduce((a, b) => (a ? a + (/[。！？]$/.test(a) ? '' : ' ') + b : b), '');

// numIn('de')(927181) -> 927.181, always with the digits 0-9; how: what Intl.NumberFormat takes
function numIn(lang, how) {
  const at = lang === 'en' || !langOf(lang) ? 'en-US' : `${lang}-u-nu-latn`;
  return (n) => {
    try { return new Intl.NumberFormat(at, how).format(Number(n)); } catch (_) { return Number(n).toLocaleString('en-US'); }
  };
}

module.exports = { say, fill, langOf, inARow, numIn, LANGS };
