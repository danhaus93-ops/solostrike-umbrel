// LoneStrike Cash on the shared code: reading Cash's mining engine.
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_cash_engine.js
//
// Cash runs asicseer-pool, a ckpool descendant that writes the same folders
// and share logs but a pool.status of four lines instead of three, and names a
// worker's lifetime best bestshare_alltime instead of bestever. The fixtures
// below are the exact shapes each engine writes (ckpool's stratifier.c and
// asicseer-pool's stratifier.c, field for field).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { parsePoolStatus, workerBestEver } = require(path.join(SRC, 'pool-status.js'));
const { coinId, COINS } = require(path.join(SRC, 'coin.js'));

const CKPOOL_STATUS = [
  '{"runtime": 86400, "lastupdate": 1765990000, "Users": 1, "Workers": 3, "Idle": 0, "Disconnected": 1}',
  '{"hashrate1m": "151T", "hashrate5m": "149T", "hashrate15m": "150T", "hashrate1hr": "148T", "hashrate6hr": "147T", "hashrate1d": "146T", "hashrate7d": "145T"}',
  '{"diff": 0.3, "accepted": 5120000, "rejected": 2048, "bestshare": 9840000000, "SPS1m": 1.37, "SPS5m": 1.35, "SPS15m": 1.38, "SPS1h": 1.36}',
].join('\n') + '\n';

const ASICSEER_STATUS = [
  '{"runtime":86400,"lastupdate":1765990000,"Users":1,"Workers":3,"Idle":0,"Disconnected":1}',
  '{"hashrate1m":"151T","hashrate5m":"149T","hashrate15m":"150T","hashrate1hr":"148T","hashrate6hr":"147T","hashrate1d":"146T","hashrate7d":"145T"}',
  '{"SPS1m":1.37,"SPS5m":1.35,"SPS15m":1.38,"SPS1h":1.36}',
  '{"diff":"0.30","accepted":5120000,"rejected":2048,"bestshare":9840000000.0,"bestshare_alltime":14700000000.0,"lns":1.5,"herp":1.2,"reward":3.125}',
].join('\n') + '\n';

test('both engines\' pool.status read the same way', () => {
  for (const [name, text] of [['ckpool', CKPOOL_STATUS], ['asicseer-pool', ASICSEER_STATUS]]) {
    const p = parsePoolStatus(text);
    assert.ok(p, name);
    assert.equal(p.summary.Users, 1, name);
    assert.equal(p.summary.Workers, 3, name);
    assert.equal(p.rates.hashrate1m, '151T', name);
    assert.equal(p.shares.accepted, 5120000, name);
    assert.equal(p.shares.rejected, 2048, name);
    assert.equal(p.shares.bestshare, 9840000000, name);
    assert.equal(p.shares.SPS1m, 1.37, name + ': shares-per-second, on its own line in asicseer');
    assert.equal(p.shares.SPS1h, 1.36, name);
  }
});

test('a file the engine is still writing reads as not ready, not as zeros', () => {
  assert.equal(parsePoolStatus(''), null);
  assert.equal(parsePoolStatus(ASICSEER_STATUS.split('\n').slice(0, 2).join('\n')), null);
  assert.throws(() => parsePoolStatus(ASICSEER_STATUS.slice(0, -20)), 'a cut-off last line is an error the poller logs');
});

test('a worker\'s lifetime best, under either engine\'s name', () => {
  assert.equal(workerBestEver({ bestever: 5e9 }), 5e9, 'ckpool');
  assert.equal(workerBestEver({ bestshare_alltime: 7e9 }), 7e9, 'asicseer-pool');
  assert.equal(workerBestEver({ bestshare: 1e9 }), 0, 'neither: the poller keeps its running max');
  assert.equal(workerBestEver(null), 0);
});

test('each app knows its coin; anything but bch is LoneStrike', () => {
  assert.equal(coinId({ LS_COIN: 'bch' }), 'bch');
  assert.equal(coinId({ LS_COIN: ' BCH ' }), 'bch');
  assert.equal(coinId({}), 'btc');
  assert.equal(coinId({ LS_COIN: 'btc' }), 'btc');
  assert.equal(coinId({ LS_COIN: 'doge' }), 'btc');
  assert.notEqual(COINS.btc.pulseTag, COINS.bch.pulseTag, 'Pulse: two separate networks');
  assert.equal(COINS.btc.pulseTag, 'solostrike-stats', 'BTC keeps the tag every pool already uses');
});

test('the status poller reads a live asicseer-pool logdir', async () => {
  // the poller runs on intervals: let the test process end anyway
  const realSetInterval = global.setInterval;
  global.setInterval = (fn, ms) => { const t = realSetInterval(fn, ms); t.unref(); return t; };
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-cash-logs-'));
    fs.mkdirSync(path.join(dir, 'pool'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'users'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'pool', 'pool.status'), ASICSEER_STATUS);
    const now = Math.floor(Date.now() / 1000);
    const addr = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt';
    // asicseer writes user files indented (JSON_INDENT(2)); same fields per worker as its stratifier.c
    fs.writeFileSync(path.join(dir, 'users', addr), JSON.stringify({
      hashrate1m: '151T', hashrate5m: '149T', hashrate1hr: '148T', hashrate1d: '146T', hashrate7d: '145T',
      lastshare: now, workers: 1, shares: 5120000, bestshare: 9840000000, bestshare_alltime: 14700000000,
      worker: [{ workername: addr + '.S19XP', hashrate1m: '134T', hashrate5m: '133T', hashrate1hr: '132T', hashrate1d: '131T',
        hashrate7d: '130T', lastshare: now, shares: 4000000, bestshare: 9840000000, bestshare_alltime: 14700000000,
        lns: 1.5, luck: 0.8, herp: 1.2 }],
    }, null, 2));
    const { startStatusPoller } = require(path.join(SRC, 'status-poller.js'));
    const state = { hashrate: { current: 0, history: [], week: [], averages: {} }, workers: {}, pool: {},
      shares: { accepted: 0, rejected: 0, spsHistory: [] }, bestshare: 0, bestHistory: [] };
    startStatusPoller(state, () => {}, dir, () => {});
    for (let i = 0; i < 40 && !state.workers[addr + '.S19XP']; i++) await new Promise((r) => setTimeout(r, 25));
    assert.equal(state.pool.users, 1);
    assert.equal(state.pool.workers, 3);
    assert.deepEqual(state.pool.spsWindows, { sps1m: 1.37, sps5m: 1.35, sps15m: 1.38, sps1h: 1.36 });
    assert.equal(state.shares.accepted, 5120000);
    const wk = state.workers[addr + '.S19XP'];
    assert.ok(wk, 'the worker is read from its user file');
    assert.equal(wk.bestever, 14700000000, 'lifetime best from bestshare_alltime');
    assert.equal(wk.status, 'online');
  } finally {
    global.setInterval = realSetInterval;
  }
});
