// Money in the app (3.9.47): which currency an amount is in, and how it is written.
//
// Gavin, of The Reckoning in LoneStrike Cash, which had no amounts: "should we have it say exactly how much in fiat
// on the reckoning like BTC does? But in each countries amounts?" And: "how will the price display know which
// country a user is in?" By the time zone the phone or computer is set to: Chicago is dollars, São Paulo reais.
// Nobody is asked where he is, no address is looked up, and the zone itself stays in the browser: the pool only
// hears "BRL", which it needs to read that price (api/src/prices.js).
import { REGIONS, ZONES } from './moneyZones.js';

// the seven LoneStrike has always had, then every other one there is a price in
const MAIN = ['USD', 'EUR', 'GBP', 'CAD', 'CHF', 'AUD', 'JPY'];
const OF_REGION = {}, ALL = REGIONS.split(' ').map((x) => { for (let i = 3; i < x.length; i += 2) OF_REGION[x.slice(i, i + 2)] = x.slice(0, 3); return x.slice(0, 3); });
export const CURRENCIES = [...MAIN, ...ALL.filter((c) => !MAIN.includes(c))];
const KNOWN = new Set(CURRENCIES);

// "America/Sao_Paulo" → BRL. Null for a zone that is no place (UTC) or one this table has never heard of.
export function zoneMoney(zone) {
  const z = String(zone || ''), i = z.indexOf('/'), t = i > 0 && Object.prototype.hasOwnProperty.call(ZONES, z.slice(0, i)) ? ZONES[z.slice(0, i)].split('|') : null;
  if (!t) return null;
  const place = z.slice(i + 1), at = t.slice(1).find((x) => x.slice(4).split(' ').includes(place));
  return (at ? at.slice(0, 3) : t[0]) || null;
}
// without a place: the country in the browser's language, de-CH → CHF, sv → Sweden → SEK
export function languageMoney(languages) {
  for (const l of languages || []) {
    try { const c = OF_REGION[new Intl.Locale(l).maximize().region]; if (c) return c; } catch (e) { /* an old browser, or no language at all */ }
  }
  return null;
}
export function homeCurrency(here) {
  let { zone, languages } = here || {};
  if (!here) {
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { /* USD then */ }
    try { languages = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]; } catch (e) { /* no browser */ }
  }
  return zoneMoney(zone) || languageMoney(languages) || 'USD';
}

// The one to use: what was picked, or this place's. Decided once and kept, so it doesn't change on a trip.
export function startCurrency(store, key) {
  let c = null;
  try { c = store.getItem(key); } catch (e) { /* private window */ }
  if (KNOWN.has(c)) return c;
  c = homeCurrency();
  try { store.setItem(key, c); } catch (e) { /* asked again next time */ }
  return c;
}

// Should this dashboard tell the pool about its currency? have: the ones the pool reads (undefined: an API before 3.9.47)
export const tellCurrency = ({ currency, have }) => Array.isArray(have) && KNOWN.has(currency) && !have.includes(currency);

// What one coin is worth: [price, its currency]. Dollars, called dollars, while the pool has no price in this one: the
// first seconds after picking it, or with the price off, when LoneStrike works a dollar price out of the chain.
export function priceIn(prices, currency) {
  const p = prices || {};
  return p[currency] > 0 ? [p[currency], currency] : p.USD > 0 ? [p.USD, 'USD'] : [0, currency];
}

const made = new Map();
function writer(currency, whole) {
  const k = currency + (whole ? '.' : '');
  if (!made.has(k)) made.set(k, new Intl.NumberFormat(undefined, { style: 'currency', currency, ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}) }));
  return made.get(k);
}
// $195,312.50, 1.054.688,20 R$: the way the browser's own language writes it. From a million on, no cents.
export function fmtFiat(amount, currency = 'USD', { whole = false } = {}) {
  if (amount == null || isNaN(amount)) return '—';
  try { return writer(currency, whole || Math.abs(amount) >= 1e6).format(amount); } catch (e) { return `${Number(amount).toFixed(2)} ${currency}`; }
}
const DIGITS = ['integer', 'group', 'decimal', 'fraction'];
// a price somebody typed, with as many digits as he typed: $0.1184
export function fiatOf(n, currency = 'USD') {
  const v = Number(n) || 0, text = v.toLocaleString(undefined, { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 6 });
  try { let put = false; return writer(currency).formatToParts(0).map((p) => (!DIGITS.includes(p.type) ? p.value : put ? '' : ((put = true), text))).join(''); } catch (e) { return `${text} ${currency}`; }
}
// $, €, R$, kr
export function moneySign(currency = 'USD') {
  try { return writer(currency).formatToParts(0).find((p) => p.type === 'currency').value; } catch (e) { return currency; }
}
// "Brazilian Real", in the dashboard's language
export function currencyName(code, lang = 'en') {
  try { return new Intl.DisplayNames([lang, 'en'], { type: 'currency' }).of(code) || code; } catch (e) { return code; }
}
