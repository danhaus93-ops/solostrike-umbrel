// Money in each country's own (3.9.47): ui/src/money.js, its table and the pool's list of prices.
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_money.mjs
//
// Gavin: "should we have it say exactly how much in fiat on the reckoning like BTC does? But in each countries
// amounts?" and "how will the price display know which country a user is in?"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const M = await import(pathToFileURL(path.join(ROOT, 'ui', 'src', 'money.js')).href);
const pool = createRequire(import.meta.url)(path.join(ROOT, 'api', 'src', 'prices.js'));
const plain = (s) => s.replace(/[\u00a0\u202f]/g, ' ');

test('the country is the time zone\'s, by its old name or its new one', () => {
  for (const [zone, want] of Object.entries({
    'America/Chicago': 'USD', 'America/Indiana/Knox': 'USD', 'America/Toronto': 'CAD', 'America/Sao_Paulo': 'BRL', 'America/Mexico_City': 'MXN',
    'America/Argentina/Buenos_Aires': 'ARS', 'America/Buenos_Aires': 'ARS', 'Europe/Berlin': 'EUR', 'Europe/Sofia': 'EUR', 'Europe/Zagreb': 'EUR', 'Europe/London': 'GBP',
    'Europe/Zurich': 'CHF', 'Europe/Kiev': 'UAH', 'Europe/Kyiv': 'UAH', 'Europe/Istanbul': 'TRY', 'Asia/Tokyo': 'JPY', 'Asia/Kolkata': 'INR', 'Asia/Calcutta': 'INR',
    'Asia/Saigon': 'VND', 'Asia/Ho_Chi_Minh': 'VND', 'Asia/Jerusalem': 'ILS', 'Africa/Lagos': 'NGN', 'Africa/Johannesburg': 'ZAR', 'Australia/Sydney': 'AUD', 'Pacific/Auckland': 'NZD',
    'Atlantic/Reykjavik': 'ISK', 'Atlantic/Canary': 'EUR', 'Pacific/Honolulu': 'USD',
  })) assert.equal(M.zoneMoney(zone), want, zone);
  for (const none of ['UTC', 'Etc/UTC', 'Etc/GMT+5', '', null, undefined, 'constructor/x', '__proto__/x', 'Mars/Olympus']) assert.equal(M.zoneMoney(none), null, String(none));
});

test('every time zone this browser engine knows has a currency there is a price in', () => {
  const all = Intl.supportedValuesOf('timeZone');
  assert.ok(all.length > 400);
  assert.deepEqual(all.filter((z) => z.includes('/') && !z.startsWith('Etc/') && !M.CURRENCIES.includes(M.zoneMoney(z))), []);
});

test('no place, no country: the language\'s, then dollars', () => {
  assert.equal(M.homeCurrency({ zone: 'UTC', languages: ['de-CH', 'en'] }), 'CHF');
  assert.equal(M.homeCurrency({ zone: 'UTC', languages: ['sv'] }), 'SEK');
  assert.equal(M.homeCurrency({ zone: 'UTC', languages: ['es-419', 'pt-BR'] }), 'BRL', 'all of Latin America is no country');
  assert.equal(M.homeCurrency({ zone: 'UTC', languages: ['en-US'] }), 'USD');
  assert.equal(M.homeCurrency({ zone: 'UTC', languages: ['', null, 'not a language'] }), 'USD');
  assert.equal(M.homeCurrency({}), 'USD');
  assert.equal(M.homeCurrency({ zone: 'Europe/Berlin', languages: ['en-US'] }), 'EUR', 'where the device is, not what it speaks');
});

test('decided once: a pick stays, and so does the first one on a trip', () => {
  const store = (o) => ({ o, getItem: (k) => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = v; } });
  assert.equal(M.startCurrency(store({ k: 'JPY' }), 'k'), 'JPY');
  const s = store({}), first = M.startCurrency(s, 'k');
  assert.ok(M.CURRENCIES.includes(first)); assert.equal(s.o.k, first, 'kept');
  assert.ok(M.CURRENCIES.includes(M.startCurrency(store({ k: 'DOGE' }), 'k')), 'nothing the app has no name for');
  assert.ok(M.CURRENCIES.includes(M.startCurrency({ getItem() { throw new Error('private'); }, setItem() { throw new Error('private'); } }, 'k')));
});

test('an amount is called what it is: dollars stay dollars while the other price is missing', () => {
  // (until 3.9.46 a dollar price from the chain stood there as euros, for anybody who had picked euros)
  assert.deepEqual(M.priceIn({ USD: 100, EUR: 90 }, 'EUR'), [90, 'EUR']);
  assert.deepEqual(M.priceIn({ USD: 100 }, 'EUR'), [100, 'USD']);
  assert.deepEqual(M.priceIn({}, 'EUR'), [0, 'EUR']);
  assert.deepEqual(M.priceIn(undefined, 'EUR'), [0, 'EUR']);
});

test('how an amount is written', () => {
  assert.equal(M.fmtFiat(195312.5, 'USD'), '$195,312.50');
  assert.equal(M.fmtFiat(-12.5, 'USD'), '-$12.50');
  assert.equal(M.fmtFiat(581.4371, 'EUR'), '€581.44');
  assert.equal(M.fmtFiat(1234.5, 'JPY'), '¥1,235');
  assert.equal(plain(M.fmtFiat(1105.25, 'SEK')), 'SEK 1,105.25');
  assert.equal(M.fmtFiat(1054688.2, 'BRL'), 'R$1,054,688', 'from a million on without cents');
  assert.equal(M.fmtFiat(581.44, 'USD', { whole: true }), '$581');
  for (const v of [null, undefined, NaN]) assert.equal(M.fmtFiat(v, 'USD'), '—');
  assert.equal(M.fmtFiat(3, 'nonsense'), '3.00 nonsense', 'never an error');
  // a price for a kilowatt hour, with the digits it was typed with
  assert.equal(M.fiatOf(0.1184, 'USD'), '$0.1184'); assert.equal(M.fiatOf(0.1, 'EUR'), '€0.10'); assert.equal(plain(M.fiatOf(1500, 'IDR')), 'IDR 1,500'); assert.equal(M.fiatOf(null, 'USD'), '$0');
  assert.equal(M.moneySign('USD'), '$'); assert.equal(M.moneySign('EUR'), '€');
  // every one of them can be written, and has a name
  for (const c of M.CURRENCIES) { assert.match(M.fmtFiat(12.34, c), /12/, c); assert.notEqual(M.currencyName(c, 'en'), c, c); }
  assert.equal(M.currencyName('BRL', 'de'), 'Brasilianischer Real');
});

test('the dashboard and the pool have the same list; the pool is only told about one it doesn\'t read yet', () => {
  assert.deepEqual([...M.CURRENCIES].sort(), [...pool.MAIN, ...pool.MORE].sort());
  assert.equal(new Set(M.CURRENCIES).size, M.CURRENCIES.length);
  assert.equal(M.tellCurrency({ currency: 'BRL', have: ['USD', 'EUR'] }), true);
  assert.equal(M.tellCurrency({ currency: 'EUR', have: ['USD', 'EUR'] }), false);
  assert.equal(M.tellCurrency({ currency: 'BRL', have: undefined }), false, 'an API before 3.9.47');
  assert.equal(M.tellCurrency({ currency: 'DOGE', have: ['USD'] }), false);
});
