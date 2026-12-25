// What a coin is worth, in the money of whoever looks (3.9.47): api/src/prices.js, and the pool that uses it.
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_prices.js
//
// LoneStrike Cash had no amounts at all (mempool.space has no price of Bitcoin Cash), and LoneStrike seven currencies.
// Nobody but the two price lists is asked, for nothing but the list, and neither with the price switched off.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { createPrices, currencyOf, cleanCurrencies, addCurrency, MAIN, MORE } = require(path.join(SRC, 'prices.js'));
const MEMPOOL = 'https://mempool.space/api/v1/prices', COINBASE = 'https://api.coinbase.com/v2/exchange-rates?currency=';
const seven = { time: 1798227938, USD: 88000, EUR: 82000, GBP: 70000, CAD: 121000, CHF: 77000, AUD: 133000, JPY: 13800000 };
const list = (currency, usd) => ({ data: { currency, rates: { USD: String(usd), EUR: String(usd * 0.93), GBP: String(usd * 0.8), CAD: String(usd * 1.4), CHF: String(usd * 0.88), AUD: String(usd * 1.5), JPY: String(usd * 157), BRL: String(usd * 5.5), SEK: String(usd * 10.4), VND: '4832369.09447733', KWD: '0', ISK: 'none', BTC: '1' } } });

const rig = (answers, ticker, t = { now: 1e12 }) => {
  const asked = [];
  return { asked, t, answers, prices: createPrices({ ticker, now: () => t.now, getJson: async (u) => { asked.push(u); return answers[u] ?? null; } }) };
};

test('LoneStrike asks mempool.space for its seven, and nobody else', async () => {
  const r = rig({ [MEMPOOL]: seven, [COINBASE + 'BTC']: list('BTC', 88100) }, 'BTC');
  const got = await r.prices.read();
  assert.deepEqual(got, Object.fromEntries(MAIN.map((c) => [c, seven[c]])), 'and nothing that is no price');
  assert.deepEqual(r.asked, [MEMPOOL]);
});

test('and Coinbase, only once a dashboard uses money mempool.space has no price in', async () => {
  const r = rig({ [MEMPOOL]: seven, [COINBASE + 'BTC']: list('BTC', 88100) }, 'BTC');
  const got = await r.prices.read(['BRL', 'SEK']);
  assert.deepEqual(r.asked, [MEMPOOL, COINBASE + 'BTC']);
  assert.equal(got.USD, 88000, "the seven stay mempool.space's");
  assert.equal(got.BRL, 88100 * 5.5); assert.equal(got.SEK, 88100 * 10.4);
  assert.equal(Object.keys(got).length, 9, 'only what was asked for: this goes to every dashboard every few seconds');
});

test('LoneStrike Cash asks Coinbase for the price of BCH, never mempool.space', async () => {
  const r = rig({ [MEMPOOL]: seven, [COINBASE + 'BCH']: list('BCH', 186.06) }, 'BCH');
  const got = await r.prices.read(['VND', 'KWD', 'ISK']);
  assert.deepEqual(r.asked, [COINBASE + 'BCH']);
  assert.equal(got.USD, 186.06); assert.equal(got.VND, 4832369.09447733);
  assert.ok(!('KWD' in got) && !('ISK' in got), 'no price is no zero');
  assert.deepEqual(Object.keys(got).sort(), [...MAIN, 'VND'].sort());
});

test('a list for another coin is not taken', async () => {
  const r = rig({ [COINBASE + 'BCH']: list('BTC', 88000) }, 'BCH');
  assert.deepEqual(await r.prices.read(), {});
});

test('without an answer the last price stays, for six hours', async () => {
  const r = rig({ [MEMPOOL]: seven, [COINBASE + 'BTC']: list('BTC', 88100) }, 'BTC');
  await r.prices.read(['BRL']);
  r.answers[COINBASE + 'BTC'] = null; r.t.now += 5 * 60e3; r.answers[MEMPOOL] = { ...seven, USD: 88500 };
  let got = await r.prices.read(['BRL']);
  assert.equal(got.USD, 88500); assert.equal(got.BRL, 88100 * 5.5, 'the other list is still down');
  r.answers[MEMPOOL] = null; r.t.now += 5.95 * 3600e3;
  got = await r.prices.read(['BRL']);
  assert.equal(got.USD, 88500); assert.ok(!('BRL' in got), 'too old');
  r.t.now += 3600e3;
  assert.deepEqual(await r.prices.read(['BRL']), {}, "no amount rather than yesterday's");
  r.answers[MEMPOOL] = seven;
  assert.equal((await r.prices.read()).USD, 88000);
});

test('the currencies a pool keeps', () => {
  assert.equal(currencyOf('BRL'), 'BRL');
  for (const v of ['brl', 'BTC', 'DOGE', '', null, undefined, 5, {}, ['BRL'], '__proto__', 'constructor']) assert.equal(currencyOf(v), null, String(v));
  assert.deepEqual(cleanCurrencies(['BRL', 'USD', 'nope', 'BRL', 'SEK', null]), ['BRL', 'SEK']);
  for (const v of [undefined, null, 'BRL', { a: 1 }]) assert.deepEqual(cleanCurrencies(v), []);
  assert.deepEqual(addCurrency(['BRL', 'SEK'], 'SEK'), ['SEK', 'BRL']);
  let l = []; for (const c of MORE) l = addCurrency(l, c);
  assert.deepEqual(l, MORE.slice(-12).reverse(), 'the last twelve');
});

// The pool itself, with a stand-in for the two lists
const PRELOAD = `
  const fs = require('fs'), real = globalThis.fetch, dir = process.env.FAKE_DIR;
  globalThis.fetch = async (u, o) => {
    const url = String(u);
    if (/^https:/.test(url)) {
      fs.appendFileSync(dir + '/asked', url + '\\n');
      const a = JSON.parse(fs.readFileSync(dir + '/answers.json', 'utf8'))[url];
      if (!a) throw new Error('no route to ' + url);
      return { ok: true, json: async () => a };
    }
    return real(u, o);
  };
`;
const free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
async function pool(coin, fn) {
  const cfg = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-price-'));
  fs.writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ privacy: { pulse: false, registry: false, fees: false, blocks: false, mapData: false }, minerPolling: false }));
  fs.writeFileSync(path.join(cfg, 'preload.js'), PRELOAD);
  fs.writeFileSync(path.join(cfg, 'answers.json'), JSON.stringify({ [MEMPOOL]: seven, [COINBASE + 'BTC']: list('BTC', 88100), [COINBASE + 'BCH']: list('BCH', 186.06) }));
  fs.writeFileSync(path.join(cfg, 'asked'), '');
  const port = await free();
  const start = () => spawn(process.execPath, ['-r', path.join(cfg, 'preload.js'), path.join(SRC, 'server.js')], { stdio: 'ignore',
    env: { ...process.env, ...(coin === 'bch' ? { LS_COIN: 'bch' } : {}), FAKE_DIR: cfg, PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: cfg, CKPOOL_CONFIG_DIR: cfg, BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', NODE_ENV: 'production', APP_PASSWORD: 'app-password-1' } });
  let key = '', proc = start();
  const call = async (method, u, b) => (await fetch(`http://127.0.0.1:${port}${u}`, { method, headers: { 'content-type': 'application/json', 'x-api-key': key }, body: b && JSON.stringify(b) })).json();
  const p = {
    get: (u) => call('GET', u), post: (u, b) => call('POST', u, b), state: () => call('GET', '/api/state'),
    asked: () => fs.readFileSync(path.join(cfg, 'asked'), 'utf8').split('\n').filter(Boolean),
    forget: () => fs.writeFileSync(path.join(cfg, 'asked'), ''),
    async up() { for (let i = 0; i < 100; i++) { await new Promise((r) => setTimeout(r, 100)); try { await call('GET', '/api/health'); key = (await call('POST', '/api/auth/login', { password: 'app-password-1' })).key; return; } catch (_) {} } throw new Error('the pool did not start'); },
    async until(ok) { let s; for (let i = 0; i < 60; i++) { s = await p.state(); if (ok(s)) return s; await new Promise((r) => setTimeout(r, 100)); } throw new Error('never: ' + JSON.stringify({ prices: s.prices, currencies: s.currencies })); },
    async restart() { proc.kill('SIGKILL'); await new Promise((r) => proc.once('exit', r)); proc = start(); await p.up(); },
  };
  try { await p.up(); await fn(p); } finally { proc.kill('SIGKILL'); fs.rmSync(cfg, { recursive: true, force: true }); }
}

test('a dashboard in Brazil: the pool learns about reais, and keeps them over a restart', async () => {
  await pool('btc', async (p) => {
    let s = await p.until((x) => x.prices.USD);
    assert.equal(s.prices.USD, 88000); assert.deepEqual(s.currencies, MAIN);
    assert.deepEqual([...new Set(p.asked())], [MEMPOOL], 'Coinbase hears nothing from a pool that needs no other money');
    await p.post('/api/config', { currency: 'EUR' });
    assert.deepEqual((await p.state()).currencies, MAIN, 'it reads that one already');
    await p.post('/api/config', { currency: 'BRL' });
    s = await p.until((x) => x.prices.BRL);
    assert.equal(s.prices.BRL, 88100 * 5.5); assert.deepEqual(s.currencies, [...MAIN, 'BRL']);
    await p.post('/api/config', { currency: 'DOGE' });
    assert.deepEqual((await p.state()).currencies, [...MAIN, 'BRL']);
    await p.restart();
    s = await p.until((x) => x.prices.BRL);
    assert.deepEqual(s.currencies, [...MAIN, 'BRL']);
    // switched off: gone at once, and nobody is asked any more
    await p.post('/api/config', { privacy: { price: false } });
    s = await p.until((x) => !x.prices.USD);
    assert.deepEqual(s.prices, {});
    p.forget(); await p.post('/api/config', { currency: 'SEK' }); await new Promise((r) => setTimeout(r, 400));
    assert.deepEqual(p.asked(), []);
    await p.post('/api/config', { privacy: { price: true } });
    s = await p.until((x) => x.prices.SEK);
    assert.ok(s.prices.USD && s.prices.BRL);
  });
});

test('LoneStrike Cash: a price in dollars and in any other money, none with Complete Privacy on', async () => {
  await pool('bch', async (p) => {
    let s = await p.until((x) => x.prices.USD);
    assert.equal(s.coin, 'bch'); assert.equal(s.prices.USD, 186.06);
    await p.post('/api/config', { currency: 'VND' });
    s = await p.until((x) => x.prices.VND);
    assert.ok(p.asked().every((u) => u === COINBASE + 'BCH'), p.asked().join());
    await p.post('/api/config', { privateMode: true });
    s = await p.until((x) => !x.prices.USD);
    assert.deepEqual(s.prices, {}); assert.equal(s.privateMode, true);
    p.forget(); await p.restart(); await new Promise((r) => setTimeout(r, 1500));
    assert.deepEqual(p.asked(), [], 'also not when it starts');
    assert.deepEqual((await p.state()).prices, {});
    await p.post('/api/config', { privateMode: false });
    await p.until((x) => x.prices.USD && x.prices.VND);
  });
});
