// What the next block pays comes from the engine's own job (3.9.58), not from a whole template the node builds for it.
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_block_reward.js
//
// Until 3.9.57 the dashboard asked the node for a block template every 15 seconds, 3 to 4 MB on mainnet, only to add up
// its fees. The engine leaves the same figure in the .workinfo of each of its jobs. LoneStrike Cash still asks, as its card
// shows how full the next block is: at every new block and once a minute (3.9.59).
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const { createNextBlock, createReward, engineJob, fromTemplate, subsidy } = require(path.join(API, 'src', 'block-reward.js'));
const HEIGHT = 928001, folder = (h) => h.toString(16).padStart(8, '0'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ls-reward-'));
// as ckpool 1.9.2 writes it: the transactions' hashes first, and the reward after them
const workinfo = (sats, txs = 3200) => JSON.stringify({ workinfoid: 7724411889156882451, poolinstance: 'ckpool', transactiontree: 'ab'.repeat(32 * txs), prevhash: 'f1'.repeat(32), coinbase1: '01'.repeat(58),
  coinbase2: '0a'.repeat(42), version: '20000000', ntime: '6b32a1d1', bits: '17023a04', reward: sats, merklehash: Array(12).fill('cd'.repeat(32)), createdate: '1798480337,741171428', createby: 'code',
  createcode: 'add_base', createinet: '0.0.0.0:3333' }) + '\n';
let id = 0x6b329fb000000000n;
function job(dir, height, text, ageMs = 0) {
  const d = path.join(dir, folder(height)), f = path.join(d, (id++).toString(16).padStart(16, '0') + '.workinfo');
  fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(f, text); const t = (Date.now() - ageMs) / 1000; fs.utimesSync(f, t, t); return f;
}

test('the newest job of the newest block says what it pays', async () => {
  const d = tmp();
  assert.equal(await engineJob(d), null, 'no job yet');
  assert.equal(await engineJob(path.join(d, 'missing')), null, 'no logs at all');
  job(d, HEIGHT - 1, workinfo(399000000), 40000); job(d, HEIGHT, workinfo(327000001), 30000); job(d, HEIGHT, workinfo(327095703), 1000);
  for (const x of ['pool', 'users', 'zzzzzzzz']) { fs.mkdirSync(path.join(d, x)); fs.writeFileSync(path.join(d, x, 'f.workinfo'), workinfo(1)); }
  assert.deepEqual(await engineJob(d), { sats: 327095703, height: HEIGHT });
  // the engine is just writing the next one: the one before it counts
  const half = job(d, HEIGHT, workinfo(329000000).slice(0, 90000)); assert.deepEqual(await engineJob(d), { sats: 327095703, height: HEIGHT });
  fs.writeFileSync(half, ''); assert.deepEqual(await engineJob(d), { sats: 327095703, height: HEIGHT });
  // a new block's folder is there before its first job
  fs.mkdirSync(path.join(d, folder(HEIGHT + 1))); assert.deepEqual(await engineJob(d), { sats: 327095703, height: HEIGHT });
  job(d, HEIGHT + 1, workinfo(312500000, 0)); assert.deepEqual(await engineJob(d), { sats: 312500000, height: HEIGHT + 1 }, 'an empty block: no transactions, no fees');
  // an engine that stopped a while ago has nothing to say
  assert.equal(await engineJob(d, Date.now() + 11 * 60000), null);
  fs.rmSync(d, { recursive: true, force: true });
});

test('subsidy and fees', async () => {
  assert.deepEqual([0, 209999, 210000, 839999, 840000, 928001, 1050000].map((h) => subsidy(h, 'main') / 1e8), [50, 50, 25, 6.25, 3.125, 3.125, 1.5625]);
  assert.equal(subsidy(150, 'regtest'), 25e8); assert.equal(subsidy(64 * 210000, 'main'), 0);
  const d = tmp(), never = () => assert.fail('the node was asked'), next = createReward(d, never);
  job(d, HEIGHT, workinfo(327095703)); assert.deepEqual(await next('main'), { totalBtc: 3.27095703, base: 3.125, fees: 0.14595703 });
  job(d, HEIGHT, workinfo(300000000)); assert.deepEqual(await next('main'), { totalBtc: 3, base: 3, fees: 0 }, 'never less than no fees');
  assert.deepEqual(fromTemplate({ coinbasevalue: 315000000, transactions: [{ fee: 2000000 }, { fee: 500000 }, {}] }), { totalBtc: 3.15, base: 3.125, fees: 0.025 });
  fs.rmSync(d, { recursive: true, force: true });
});

test('without the engine the node is asked, once in ten minutes, and again at once if it did not answer', async () => {
  const d = tmp(); let asked = 0, up = false;
  const next = createReward(d, async () => { asked++; if (!up) throw new Error('warming up'); return { coinbasevalue: 315000000 + asked, transactions: [{ fee: 2500000 + asked }] }; }), t = Date.now();
  await assert.rejects(next('main', t)); await assert.rejects(next('main', t + 15000)); assert.equal(asked, 2);
  up = true; const first = await next('main', t + 30000); assert.equal(first.base, 3.125); assert.equal(asked, 3);
  for (let i = 3; i < 40; i++) assert.deepEqual(await next('main', t + i * 15000), first);
  assert.equal(asked, 3, 'and not every 15 seconds');
  await next('main', t + 30000 + 10 * 60000); assert.equal(asked, 4);
  job(d, HEIGHT, workinfo(327095703)); assert.equal((await next('main')).totalBtc, 3.27095703); assert.equal(asked, 4);
  fs.rmSync(d, { recursive: true, force: true });
});

test('LoneStrike Cash: a template at every new block and every minute', async () => {
  let asked = 0, up = true; const next = createNextBlock(async () => { asked++; if (!up) throw new Error('busy'); return { n: asked }; }), t = 1e12;
  assert.deepEqual(await next(900000, t), { n: 1 });
  for (let i = 1; i < 4; i++) assert.equal(await next(900000, t + i * 15000), null);
  assert.deepEqual(await next(900000, t + 60000), { n: 2 }, 'after a minute');
  assert.deepEqual(await next(900001, t + 75000), { n: 3 }, 'at once at a new block');
  up = false; await assert.rejects(next(900002, t + 90000)); up = true; assert.deepEqual(await next(900002, t + 105000), { n: 5 }, 'no answer: at the next look');
});

// ── the real server, against a node that counts what it is asked ────────────
function node() {
  const srv = http.createServer((req, res) => {
    let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => {
      const { id: n, method, params } = JSON.parse(body), now = Math.floor(Date.now() / 1000); srv.asked[method] = (srv.asked[method] || 0) + 1;
      const result = { getblockchaininfo: { chain: 'main', blocks: HEIGHT - 1, headers: HEIGHT - 1, bestblockhash: 'ab'.repeat(32), difficulty: 1.2e14, verificationprogress: 1, initialblockdownload: false, mediantime: now },
        getmininginfo: { blocks: HEIGHT - 1, difficulty: 1.2e14, networkhashps: 9e20 }, getmempoolinfo: { size: 1000, bytes: 500000, usage: 1000000 }, getnetworkhashps: 9e20,
        getnetworkinfo: { version: 320000, subversion: '/Satoshi:32.0.0/', connections: 8, connections_in: 0, connections_out: 8, relayfee: 0.00001 }, getblockcount: HEIGHT - 1, getblockhash: 'ab'.repeat(32),
        getblockheader: { hash: 'ab'.repeat(32), height: HEIGHT - 1, time: now, difficulty: 1.2e14 },
        getblocktemplate: { height: HEIGHT, coinbasevalue: 315000000, transactions: [{ fee: 2500000, data: '00'.repeat(250) }], sizelimit: 32000000, bits: '17025ced', curtime: now } }[method];
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(result === undefined ? { result: null, error: { code: -32601, message: 'Method not found' }, id: n } : { result, error: null, id: n }));
      void params;
    });
  });
  srv.asked = {}; return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}
const free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
async function server(more, logs) {
  const cfg = tmp(), ck = tmp(), bitcoin = await node(), port = await free();
  fs.writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ payoutAddress: 'bc1qexampleexampleexampleexampleexample0', privateMode: true, privacy: { pulse: false, registry: false }, minerPolling: false }));
  for (const x of ['pool', 'users']) fs.mkdirSync(path.join(logs, x), { recursive: true });
  const p = spawn(process.execPath, [path.join(API, 'src', 'server.js')], { stdio: 'ignore', env: { ...process.env, PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: logs, CKPOOL_CONFIG_DIR: ck, BITCOIN_RPC_HOST: '127.0.0.1',
    BITCOIN_RPC_PORT: String(bitcoin.address().port), BITCOIN_RPC_USER: 'u', BITCOIN_RPC_PASS: 'p', NODE_ENV: 'production', APP_PASSWORD: 'reward-test-password-0123456789', STRATUM_CHECK_HOST: '127.0.0.1', TPROXY_MONITOR_HOST: '127.0.0.1', ...more } });
  const base = `http://127.0.0.1:${port}`; let key;
  for (const end = Date.now() + 25000; !key; await sleep(200)) {
    assert.ok(Date.now() < end, 'the server answers');
    try { key = (await (await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"reward-test-password-0123456789"}' })).json()).key; } catch (_) { /* not yet */ }
  }
  return { asked: bitcoin.asked, state: async () => (await fetch(base + '/api/state', { headers: { 'x-api-key': key } })).json(),
    close: async () => { const done = new Promise((r) => p.once('exit', r)); p.kill('SIGTERM'); await Promise.race([done, sleep(8000)]); p.kill('SIGKILL'); bitcoin.closeAllConnections(); bitcoin.close(); for (const d of [cfg, ck, logs]) fs.rmSync(d, { recursive: true, force: true }); } };
}
async function polls(s, n) { for (const end = Date.now() + 60000; (s.asked.getmempoolinfo || 0) < n; await sleep(200)) assert.ok(Date.now() < end, `${n} looks at the node`); await sleep(600); }

test('LoneStrike never asks the node for a template while its engine works', { timeout: 90000 }, async () => {
  const logs = tmp(); job(logs, HEIGHT, workinfo(327095703)); const s = await server({}, logs);
  try {
    await polls(s, 1); assert.deepEqual((({ totalBtc, base, fees, totalSats }) => ({ totalBtc, base, fees, totalSats }))((await s.state()).blockReward), { totalBtc: 3.27095703, base: 3.125, fees: 0.14595703, totalSats: 327095703 });
    job(logs, HEIGHT + 1, workinfo(312600000)); await polls(s, 2);
    assert.equal((await s.state()).blockReward.totalBtc, 3.126, 'the next job\'s reward at the next look'); assert.equal(s.asked.getblocktemplate, undefined, JSON.stringify(s.asked));
  } finally { await s.close(); }
});

test('without a job it asks once, LoneStrike Cash too for this minute, and shows how full the next block is', { timeout: 90000 }, async () => {
  const a = await server({}, tmp()), b = await server({ LS_COIN: 'bch' }, tmp());
  try {
    await Promise.all([polls(a, 2), polls(b, 2)]);
    const [x, y] = [await a.state(), await b.state()];
    assert.equal(a.asked.getblocktemplate, 1, 'once, not at every look'); assert.equal(x.blockReward.totalBtc, 3.15); assert.equal(x.blockReward.fees, 0.025);
    assert.equal(b.asked.getblocktemplate, 1, 'once a minute, not at every look'); assert.equal(y.blockReward.totalBtc, 3.15); assert.deepEqual(y.nextBlock, { txs: 1, bytes: 250, limit: 32000000 });
  } finally { await a.close(); await b.close(); }
});
