'use strict';
// What a coin is worth, in the money of whoever looks at the dashboard (3.9.47).
//
// LoneStrike reads mempool.space, as it always has: dollars, euros, pounds, Canadian and Australian dollars, francs
// and yen. A dashboard that uses any other money says which (POST /api/config {currency}), and from then on the pool
// also reads Coinbase's public list, for that money only. mempool.space has no price of Bitcoin Cash, so LoneStrike
// Cash reads that list for all of them: until now it had no amounts at all.
//
// Both are plain requests for a public list: no key, no account, nothing about the pool or its owner in them. Neither
// is made with Complete Privacy on, or with the price switched off (server.js asks first).
//
// The dashboard's own list of currencies is ui/src/money.js; tests/api/test_prices.js holds the two together.

const MAIN = ['USD', 'EUR', 'GBP', 'CAD', 'CHF', 'AUD', 'JPY'];
const MORE = ('AED AFN ALL AMD AOA ARS AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CDF CLP CNY COP CRC CUP '
  + 'CVE CZK DJF DKK DOP DZD EGP ERN ETB FJD FKP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK '
  + 'JMD JOD KES KGS KHR KMF KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN '
  + 'MYR MZN NAD NGN NIO NOK NPR NZD OMR PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SOS '
  + 'SRD SSP SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW').split(' ');
const KNOWN = new Set([...MAIN, ...MORE]);
const MEMPOOL = 'https://mempool.space/api/v1/prices';
const COINBASE = 'https://api.coinbase.com/v2/exchange-rates?currency=';
const TOO_OLD_MS = 6 * 60 * 60 * 1000;   // better no amount than yesterday's
const MOST = 12;                         // currencies besides the seven, one for each dashboard that wants its own

const currencyOf = (v) => (typeof v === 'string' && KNOWN.has(v) ? v : null);
// the list as it is kept in config.json: known ones, none of the seven, the newest first
const cleanCurrencies = (list) => [...new Set((Array.isArray(list) ? list : []).filter((c) => currencyOf(c) && !MAIN.includes(c)))].slice(0, MOST);
const addCurrency = (list, c) => cleanCurrencies([c, ...(Array.isArray(list) ? list : [])]);

// getJson: a GET that answers with the parsed body, or null (server.js tryFetchJson)
function createPrices({ ticker = 'BTC', getJson, now = Date.now }) {
  const seen = {};   // currency -> { v, at }
  const take = (from, want) => { for (const c of want) { const v = Number(from && from[c]); if (Number.isFinite(v) && v > 0) seen[c] = { v, at: now() }; } };
  return {
    // more: what the dashboards asked for besides the seven
    async read(more = []) {
      const want = [...MAIN, ...cleanCurrencies(more)];
      let rest = want;
      if (ticker === 'BTC') { take(await getJson(MEMPOOL), MAIN); rest = want.slice(MAIN.length); }
      if (rest.length) { const d = await getJson(COINBASE + ticker); take(d && d.data && d.data.currency === ticker ? d.data.rates : null, rest); }
      const out = {};
      for (const c of want) if (seen[c] && now() - seen[c].at < TOO_OLD_MS) out[c] = seen[c].v;
      return out;
    },
  };
}

module.exports = { createPrices, currencyOf, cleanCurrencies, addCurrency, MAIN, MORE };
