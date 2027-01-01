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

// asicseer-pool logs no IP or miner software when a miner connects (only its
// numeric client id), so the miner poller would never find Cash's miners. Both
// are in every share the engine writes. Same share-log fields as ckpool.
test('a miner\'s IP and software come from its shares when the engine logs neither', () => {
  const { spawnSync } = require('child_process');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-cash-meta-'));
  const logs = path.join(root, 'logs'), cfg = path.join(root, 'config');
  fs.mkdirSync(path.join(logs, '000eff12'), { recursive: true });
  fs.mkdirSync(cfg);
  const addr = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt';
  const share = (worker, ip, agent) => ({
    workinfoid: 77, clientid: 3, enonce1: '1a2b3c4d', nonce2: '0000000000000001', nonce: 'aa71a105', ntime: '6916f29c',
    diff: 65536, sdiff: 81234, hash: '00'.repeat(32), result: true, 'reject-reason': null, error: null, errn: 0,
    createdate: `${Math.floor(Date.now() / 1000)},0`, createby: 'code', createcode: 'parse_submit', createinet: '0.0.0.0:3333',
    workername: worker, username: addr, address: ip, agent });
  fs.writeFileSync(path.join(logs, '000eff12', '0000000000000077.sharelog'), [
    share(addr + '.S19XP', '192.168.50.100', 'cgminer/4.12.1'),
    share(addr + '.bitaxe1', '::ffff:192.168.50.128', 'bitaxe/BM1370/v2.14.0'),
    share(addr + '.sv2rig', '172.18.0.9', 'translator'),
  ].map((l) => JSON.stringify(l)).join('\n') + '\n');
  const script = `
    const ua = require(${JSON.stringify(path.join(SRC, 'ua-tailer.js'))});
    // what the SV2 bridge already knows about one miner: its real device IP
    ua.upsertMetaForWorker(${JSON.stringify(addr + '.sv2rig')}, { ip: '192.168.50.140' });
    const { startShareWatcher } = require(${JSON.stringify(path.join(SRC, 'share-watcher.js'))});
    startShareWatcher({ state: {}, logDir: ${JSON.stringify(logs)}, savePersist: () => {}, broadcast: () => {} });
    setTimeout(() => {
      const out = {};
      for (const w of ['S19XP', 'bitaxe1', 'sv2rig']) { const m = ua.getMetaForWorker(${JSON.stringify(addr + '.')} + w) || {}; out[w] = { ip: m.ip, ua: m.userAgent }; }
      console.log('RESULT ' + JSON.stringify(out)); process.exit(0);
    }, 3500);`;
  const r = spawnSync(process.execPath, ['-e', script], { env: { ...process.env, CONFIG_DIR: cfg }, encoding: 'utf8', timeout: 30000 });
  const line = (r.stdout || '').split('\n').find((l) => l.startsWith('RESULT '));
  assert.ok(line, `no result: ${r.stdout}\n${r.stderr}`);
  const m = JSON.parse(line.slice(7));
  assert.deepEqual(m.S19XP, { ip: '192.168.50.100', ua: 'cgminer/4.12.1' });
  assert.deepEqual(m.bitaxe1, { ip: '192.168.50.128', ua: 'bitaxe/BM1370/v2.14.0' }, 'an IPv4-mapped address reads as plain IPv4');
  assert.equal(m.sv2rig.ip, '192.168.50.140', 'the bridge\'s device IP is kept, not the proxy\'s');
});

// Pulse: two networks on the same relays. Each app only listens for, and only
// accepts, its own coin's broadcasts, so Cash pools never show up in
// LoneStrike's Pulse or the other way round.
test('Pulse: each app accepts only its own coin\'s broadcasts', () => {
  const { spawnSync } = require('child_process');
  const API = path.join(SRC, '..');
  const script = `
    const { finalizeEvent, generateSecretKey } = require(require.resolve('nostr-tools/pure', { paths: [${JSON.stringify(API)}] }));
    const { validateAndExtractEvent } = require(${JSON.stringify(path.join(SRC, 'network-stats.js'))});
    const ev = (tag) => finalizeEvent({ kind: 30078, created_at: Math.floor(Date.now() / 1000),
      tags: [['t', tag], ['d', 'x' + Math.random().toString(16).slice(2)]],
      content: JSON.stringify({ hashrate: 1.2e12, workers: 1, version: '3.10.0', blocks: 0 }) }, generateSecretKey());
    const r = {};
    for (const tag of ['solostrike-stats', 'lonestrike-cash-stats']) r[tag] = validateAndExtractEvent(ev(tag), 'f'.repeat(64)).ok;
    console.log('RESULT ' + JSON.stringify(r));`;
  const run = (coin) => {
    const env = { ...process.env }; delete env.LS_COIN; if (coin) env.LS_COIN = coin;
    const r = spawnSync(process.execPath, ['-e', script], { env, encoding: 'utf8', timeout: 30000 });
    const line = (r.stdout || '').split('\n').find((l) => l.startsWith('RESULT '));
    assert.ok(line, `no result: ${r.stdout}\n${r.stderr}`);
    return JSON.parse(line.slice(7));
  };
  assert.deepEqual(run(null), { 'solostrike-stats': true, 'lonestrike-cash-stats': false }, 'LoneStrike: its own network only, as before');
  assert.deepEqual(run('bch'), { 'solostrike-stats': false, 'lonestrike-cash-stats': true }, 'LoneStrike Cash: its own network only');
});

// The Latest Block pill, Claim Jumpers and Top Finders read the recent blocks.
// LoneStrike gets them from mempool.space; Cash reads them from its own node.
test('recent blocks and their finders come from the node, naming each pool by its coinbase tag', async () => {
  const { createNetBlocks, poolFor, isSoloPool } = require(path.join(SRC, 'cash', 'net-blocks.js'));
  const hex = (s) => Buffer.from(s, 'latin1').toString('hex');
  const chain = [];
  const tags = ['\x03\x12\x34\x0f/ViaBTC/Mined by bob/', '\x03/LoneStrike Cash/', 'no tag here', '\x03Mining-Dutch/', '/ViaBTC/'];
  for (let i = 0; i < 20; i++) {
    chain.push({ height: 982900 + i, hash: (982900 + i).toString(16).padStart(64, '0'), time: 1765990000 + i * 600,
      nTx: 100 + i, size: 4000 + i, coinbase: hex(tags[i % tags.length]) });
  }
  let calls = 0;
  const rpc = async (m, p) => {
    calls++;
    if (m === 'getblockcount') return chain[chain.length - 1].height;
    if (m === 'getblockhash') return chain.find((b) => b.height === p[0]).hash;
    const b = chain.find((x) => x.hash === (m === 'getblock' ? p[0] : p[2]));
    if (m === 'getblock') return { hash: b.hash, height: b.height, time: b.time, nTx: b.nTx, size: b.size, tx: ['cb' + b.height] };
    if (m === 'getrawtransaction') return { vin: [{ coinbase: b.coinbase }],
      vout: [{ value: 3.125, scriptPubKey: { addresses: ['bitcoincash:qtest'] } }, { value: 0.00212, scriptPubKey: {} }] };
    throw new Error('unexpected ' + m);
  };
  const nb = createNetBlocks({ rpc, count: 15 });
  const r = await nb.poll();
  assert.equal(r.netBlocks.length, 15);
  assert.equal(r.netBlocks[0].height, 982919, 'newest first');
  assert.equal(r.netBlocks[14].height, 982905, 'the latest 15 only');
  const b = r.netBlocks.find((x) => x.height === 982906);
  assert.deepEqual(b, { id: chain[6].hash, height: 982906, timestamp: chain[6].time, pool: 'LoneStrike Cash', isSolo: true,
    tx_count: 106, size: 4006, reward: 312712000 }, 'one of ours: a solo strike, with the coinbase total in sats');
  assert.equal(r.netBlocks.find((x) => x.height === 982905).pool, 'ViaBTC');
  assert.equal(r.netBlocks.find((x) => x.height === 982907).pool, 'unknown');
  assert.equal(r.topFinders[0].name, 'ViaBTC', 'most blocks first');
  assert.ok(r.topFinders.find((f) => f.name === 'LoneStrike Cash').isSolo);
  // a new block: only it is read again (hash, block, coinbase), plus the tip and the hashes
  chain.push({ height: 982920, hash: (982920).toString(16).padStart(64, '0'), time: 1766002000, nTx: 5, size: 900, coinbase: hex('/ViaBTC/') });
  calls = 0;
  const r2 = await nb.poll();
  assert.equal(r2.netBlocks[0].height, 982920);
  assert.equal(calls, 1 + 15 + 2, 'tip + 15 hashes + the new block\'s header and coinbase');
  assert.equal(poolFor(hex('/solo.ckpool.org/')), 'Solo CK');
  assert.ok(isSoloPool('Solo CK') && !isSoloPool('ViaBTC'));
});

test('Bitcoin Cash payout addresses, checked the way Cash 1.4.x checked them', () => {
  const { isValidBchAddress, isValidBtcAddress } = require(path.join(SRC, 'validators.js'));
  const good = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt';
  assert.ok(isValidBchAddress(good));
  assert.ok(isValidBchAddress(good.slice('bitcoincash:'.length)), 'without the prefix');
  assert.ok(isValidBchAddress(good.toUpperCase()), 'cashaddr is case-insensitive');
  assert.ok(isValidBchAddress('1BpEi6DfDAUFd7GtittLSdBeYJvcoaVggu'), 'legacy');
  assert.ok(!isValidBchAddress('bitcoincash:pvqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq'), 'a P2SH32 the pool cannot pay to');
  assert.ok(!isValidBchAddress('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'), 'a Bitcoin address');
  assert.ok(!isValidBtcAddress(good), 'and LoneStrike still refuses a Cash one');
});

test('Cash\'s engine settings files: same names and formats as Cash 1.4.x', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-cash-pool-'));
  process.env.CASH_POOL_DIR = path.join(root, 'pool');
  process.env.CASH_SV2_DIR = path.join(root, 'sv2');
  const ec = require(path.join(SRC, 'cash', 'engine-config.js'));
  const addr = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt';
  assert.equal(ec.readAddress(), '', 'none yet');
  assert.equal(ec.writeAddress(addr), true);
  assert.equal(fs.readFileSync(path.join(root, 'pool', 'config', 'bch_address'), 'utf8'), addr, 'the file the pool supervisor reads');
  assert.equal(ec.writeAddress(' ' + addr + ' '), false, 'unchanged: no write, so the pool is not restarted for nothing');
  assert.throws(() => ec.writeAddress('bc1qnope'), /invalid/);
  assert.equal(ec.readAddress(), addr);
  assert.deepEqual(ec.readDiff(), { min: 1, start: 42, max: 0 }, 'Cash\'s defaults');
  assert.deepEqual(ec.writeDiff({ min: 8, start: 4, max: 2 }), { min: 8, start: 8, max: 0 }, 'start never below min; a max below start means none');
  assert.equal(fs.readFileSync(path.join(root, 'pool', 'config', 'diff'), 'utf8'), '8 8 0');
  assert.equal(ec.logSharesOn(), false);
  assert.equal(ec.ensureLogShares(), true);
  assert.equal(ec.ensureLogShares(), false, 'once');
  assert.ok(fs.existsSync(path.join(root, 'pool', 'config', 'logshares')), 'the flag the supervisor turns into -L');
});

// Cash's engine service (the 1.4.x dashboard server) stays the one owner of
// the SV2 accounting and the block record; the shared API reads its status.
// The snapshot below has the exact field set of Cash 1.4.82's /api/status.
function cashStatus(extra = {}) {
  const now = Math.floor(Date.now() / 1000);
  return {
    poolUp: true, nodeUp: true, hashrate: { val: '157.41', unit: 'TH/s' }, workers: 4, users: 2,
    accepted: 5120000, rejected: 2048, bestShare: 9840000000, blocks: 3, netDiff: 4.33e11, height: 982914, chain: 'main',
    stratum: 'stratum+tcp://umbrel.local:3335', version: 'v1.4.82', address: 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt',
    diff: { min: 1, start: 42, max: 0 }, roundShares: 812000000, poolHs: 157.4e12, poolHs1h: 156e12, logShares: true,
    sv2: { enabled: true, workers: 2, xn: 16, hashrate: '6.21 TH/s', accepted: 9120, rejected: 3, best: 2310000000 },
    workerList: [
      { name: 'S19XP', proto: 'SV1', conns: 1, accepted: 4000000, rejected: null, hashrate: '134.0 TH/s',
        hs: { '1m': 134e12, '5m': 133e12, '1h': 132e12, '1d': 131e12 }, trend: [1, 2, 3, 4, 5], best: 9840000000, last: now - 4, firstSeen: 0, idle: false },
      { name: 'nano3s', proto: 'SV2', conns: 1, accepted: 6100, rejected: 2, rejectReasons: { 'stale-share': 2 }, hashrate: '6.10 TH/s',
        hs: { '1m': 6.1e12, '5m': 6.0e12, '1h': 5.9e12, '1d': 5.8e12 }, trend: [1, 2, 3, 4, 5], best: 2310000000, last: now - 3, firstSeen: now - 3600, idle: false },
      { name: 'rental', proto: 'SV2', conns: 132, accepted: 3020, rejected: 1, hashrate: '110.0 GH/s',
        best: 410000000, last: now - 600, firstSeen: now - 7200, idle: true },
    ],
    blockList: [
      { height: 982899, hash: 'bb'.repeat(32), time: now - 40, best: 512345678901, solveDiff: 512345678901, netdiff: 4.3e11, worker: 'nerdqaxe1', effort: 21.4, effortSrc: 'pool', state: 'confirmed' },
      { height: 954947, hash: 'aa'.repeat(32), time: 1760000000, best: 1972695353385, solveDiff: 1972695353385, netdiff: 4.1e11, worker: 'S19XP', effort: 48.2, effortSrc: 'pool' },
      { height: 982901, hash: 'cc'.repeat(32), time: now - 20, best: 0, solveDiff: null, netdiff: null, worker: 'SV2', state: 'confirmed', healed: true, source: 'sv2-bridge' },
      { height: 982897, hash: 'dd'.repeat(32), time: now - 900, best: 0, solveDiff: null, netdiff: 4.33e11, worker: null, reward: 312712000, external: true },
    ],
    ...extra,
  };
}

test('the engine bridge folds SV2 workers, effort and blocks into the shared state', async () => {
  const http = require('http');
  let body = cashStatus();
  const srv = http.createServer((req, res) => {
    if (req.url !== '/api/status') { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const { createEngineBridge } = require(path.join(SRC, 'cash', 'engine-bridge.js'));
    const bridge = createEngineBridge({ url: `http://127.0.0.1:${srv.address().port}` });
    assert.equal(bridge.blocks(), null, 'nothing before the first read');
    await bridge.poll();
    assert.equal(bridge.health().ok, true);
    const addr = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt';
    const state = { workers: { [addr + '.S19XP']: { name: addr + '.S19XP', hashrate: 134e12, status: 'online' } }, shares: { accepted: 5120000 }, _sharesAtLastBlock: 77 };
    assert.equal(bridge.apply(state, { address: addr }), true);
    const nano = state.workers[addr + '.nano3s'];
    assert.ok(nano, 'an SV2 worker joins the crew under the payout address, like SV1 workers');
    assert.equal(nano.protocol, 'sv2');
    assert.equal(nano.hashrate5m, 6.0e12);
    assert.equal(nano.hashrate24h, 5.8e12);
    assert.equal(nano.sharesCount, 6100);
    assert.equal(nano.status, 'online');
    assert.equal(state.shareCounters[addr + '.nano3s'].protocol, 'sv2', 'the crew card\'s SV2 tag');
    assert.deepEqual([state.shareCounters[addr + '.nano3s'].accepted, state.shareCounters[addr + '.nano3s'].rejectReasons], [6100, { Stale: 2 }], 'its shares, and why some were refused, in the words the pages know');
    const rental = state.workers[addr + '.rental'];
    assert.equal(rental.status, 'offline', 'idle for 10 minutes');
    assert.equal(rental.connections, 132);
    assert.equal(rental.hashrate5m, 110e9, 'no windows: its rate string');
    assert.equal(state.workers[addr + '.S19XP'].protocol, undefined, 'SV1 rows stay the engine files\' own');
    assert.equal(state.shares.accepted, 812000000, 'effort: the round since our last block, SV1 and SV2');
    assert.equal(state._sharesAtLastBlock, 0);
    assert.equal(state.cashEngine.sv2.workers, 2);
    const ex = bridge.sv2Hashrate();
    assert.equal(ex.hr5m, 6.0e12 + 110e9, 'the SV2 part of the pool hashrate');
    assert.equal(ex.hr1h, 5.9e12);
    // a miner on SV1 under the same name keeps its own row
    body = cashStatus({ workerList: [...cashStatus().workerList, { name: 'S19XP', proto: 'SV2', accepted: 5, best: 1, last: Math.floor(Date.now() / 1000), hs: { '5m': 1e9 } }] });
    await bridge.poll();
    bridge.apply(state, { address: addr });
    assert.ok(state.workers[addr + '.S19XP (SV2)'], 'SV2 twin of an SV1 name');
    assert.equal(state.workers[addr + '.S19XP'].hashrate, 134e12, 'the SV1 row is untouched');
    // an SV2 worker the engine stops listing leaves the crew
    body = cashStatus({ workerList: cashStatus().workerList.filter((w) => w.name !== 'rental') });
    await bridge.poll();
    bridge.apply(state, { address: addr });
    assert.equal(state.workers[addr + '.rental'], undefined);
    assert.equal(state.shareCounters[addr + '.rental'].bestSinceReset, 0, 'its shares stay counted (3.9.54), its best is the engine\'s to say');
    const blocks = bridge.blocks();
    assert.deepEqual(blocks.map((b) => b.height), [982901, 982899, 982897, 954947], 'newest first');
  } finally {
    srv.close();
  }
});

test('an SV2 miner\'s IP reaches its Miner IP and the miner poller (Cash 1.5.6)', async () => {
  const http = require('http');
  const now = () => Math.floor(Date.now() / 1000);
  const row = (name, ip) => ({ name, proto: 'SV2', ip, conns: 1, accepted: 10, rejected: 0, hashrate: '1.20 TH/s',
    hs: { '1m': 1.2e12, '5m': 1.2e12 }, best: 1000, last: now() - 2, firstSeen: now() - 60, idle: false });
  let list = [row('white1', '192.168.50.41'), row('wan', '203.0.113.9'), row('tail', '100.101.102.103'), row('odd', '192.168.1.999'), row('old', undefined)];
  let body = () => cashStatus({ workerList: list });
  const srv = http.createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body())); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const { createEngineBridge, minerIp } = require(path.join(SRC, 'cash', 'engine-bridge.js'));
    const seen = {};
    const bridge = createEngineBridge({ url: `http://127.0.0.1:${srv.address().port}`, onIp: (k, ip) => { seen[k] = ip; } });
    await bridge.poll();
    const addr = 'bitcoincash:qqfms97qs68c4aeqsynaakzgv678r9866vcxtjmzsm';
    const state = { workers: {} };
    bridge.apply(state, { address: addr });
    assert.equal(state.workers[addr + '.white1'].ip, '192.168.50.41', 'the Miner IP row shows it, not "waiting for auth"');
    assert.equal(seen[addr + '.white1'], '192.168.50.41', 'the miner poller gets it under the worker\'s own name');
    assert.equal(state.workers[addr + '.wan'].ip, null, 'a public address is no miner page');
    assert.equal(seen[addr + '.wan'], undefined);
    assert.equal(state.workers[addr + '.tail'].ip, '100.101.102.103', 'Tailscale');
    assert.equal(state.workers[addr + '.odd'].ip, null, 'not an address');
    assert.equal(state.workers[addr + '.old'].ip, null, 'an engine before 1.5.6 sends none');
    // the engine stops sending it for a while (its log rotated): keep the last one
    list = [row('white1', null)];
    await bridge.poll();
    bridge.apply(state, { address: addr });
    assert.equal(state.workers[addr + '.white1'].ip, '192.168.50.41');
    // a new address (DHCP) replaces it
    list = [row('white1', '192.168.50.52')];
    await bridge.poll();
    bridge.apply(state, { address: addr });
    assert.equal(state.workers[addr + '.white1'].ip, '192.168.50.52');
    assert.equal(seen[addr + '.white1'], '192.168.50.52');
    assert.equal(minerIp('::ffff:10.0.0.1'), null, 'the engine sends IPv4 plainly');
    assert.equal(minerIp('fd7a:115c:a1e0::1'), 'fd7a:115c:a1e0::1', 'Tailscale IPv6');
    assert.equal(minerIp('127.0.0.1'), null);
  } finally {
    srv.close();
  }
});

test('Cash blocks in the shared shape, and which ones get a celebration', () => {
  const { toSharedBlock, createBlockAnnouncer } = require(path.join(SRC, 'cash', 'blocks.js'));
  const [recent, old, sv2, ext] = cashStatus().blockList;
  const s = toSharedBlock(recent);
  assert.equal(s.miner, 'LoneStrike Cash');
  assert.equal(s.finder, 'nerdqaxe1');
  assert.equal(s.protocol, 'sv1');
  assert.equal(s.shareDiff, 512345678901);
  assert.equal(s.effortPct, 21.4);
  assert.equal(s.timestamp, recent.time * 1000);
  assert.equal(toSharedBlock(sv2).protocol, 'sv2');
  assert.equal(toSharedBlock(sv2).finder, null);
  assert.equal(toSharedBlock(ext).external, true);
  assert.equal(toSharedBlock(ext).reward, 3.12712);
  const announce = createBlockAnnouncer();
  const first = announce([recent, old, sv2, ext]);
  assert.deepEqual(first.map((b) => b.height).sort(), [982899, 982901], 'found in the last 90 s: announced even right after a start');
  assert.deepEqual(announce([recent, old, sv2, ext]), [], 'once');
  const next = { height: 982915, hash: 'ee'.repeat(32), time: Math.floor(Date.now() / 1000), worker: 'bitaxe1' };
  const paid = { height: 982916, hash: 'ff'.repeat(32), time: Math.floor(Date.now() / 1000), external: true };
  assert.deepEqual(announce([next, paid, recent, old]).map((b) => b.height), [982915], 'a block that only paid us gets no party');
});

// 3.9.62: it counted under STRIKES and stood in Solo Strikes as found, though it paid nothing
test('a block that another one beat to its height is not found but lost', () => {
  const { keptAndLost } = require(path.join(SRC, 'cash', 'blocks.js'));
  const [recent, old, sv2, ext] = cashStatus().blockList, now = Date.now(), at = Math.floor(now / 1000) - 3600;
  const orphan = { ...sv2, time: at, state: 'orphaned', finder: 'bitaxe1' };
  const a = keptAndLost([recent, orphan, old, ext], [], now);
  assert.deepEqual(a.kept.map((b) => b.height), [recent.height, old.height, ext.height]);
  assert.equal(a.lost.length, 1);
  const n = orphan.height.toLocaleString('en-US'), i = a.lost[0];
  assert.deepEqual([i.title, i.finder, i.ack, i.ts, i.kind, i.height], [`Block ${n} lost the race`, 'bitaxe1', false, at * 1000, 'orphaned', orphan.height]);
  assert.match(i.message, new RegExp(`^LoneStrike found block ${n}, but the network kept another block at that height, so yours pays nothing`));
  assert.deepEqual(a.fresh, [i], 'it is told once');
  // the next look: the same one, dismissed or not, and nothing to tell
  i.ack = true;
  const b = keptAndLost([recent, orphan, old, ext], a.lost, now + 5000);
  assert.deepEqual([b.fresh, b.lost[0].ack], [[], true]);
  // after an update: one from days ago is listed, and nobody is woken for it
  const c = keptAndLost([{ ...orphan, time: at - 3 * 86400 }], [], now);
  assert.deepEqual([c.lost.length, c.lost[0].ack, c.fresh], [1, true, []]);
  assert.deepEqual(keptAndLost([{ ...ext, time: at, state: 'orphaned' }], [], now).fresh, [], 'nor for one solved elsewhere');
  assert.deepEqual(keptAndLost([recent, sv2], a.lost, now).lost, [], 'back on the chain: nothing is lost');
});

test('the SV2 pool\'s hashrate is added to every pool window', async () => {
  const realSetInterval = global.setInterval;
  global.setInterval = (fn, ms) => { const t = realSetInterval(fn, ms); t.unref(); return t; };
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-cash-extra-'));
    fs.mkdirSync(path.join(dir, 'pool'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'pool', 'pool.status'), ASICSEER_STATUS);
    delete require.cache[require.resolve(path.join(SRC, 'status-poller.js'))];
    const { startStatusPoller } = require(path.join(SRC, 'status-poller.js'));
    const state = { hashrate: { current: 0, history: [], week: [], averages: {} }, workers: {}, pool: {},
      shares: { accepted: 0, rejected: 0, spsHistory: [] }, bestshare: 0, bestHistory: [] };
    let polled = 0;
    startStatusPoller(state, () => {}, dir, () => { polled++; }, { extraHashrate: () => ({ hr1m: 6e12, hr5m: 6e12, hr1h: 5e12, hr1d: 4e12 }) });
    for (let i = 0; i < 40 && !polled; i++) await new Promise((r) => setTimeout(r, 25));
    assert.equal(state.hashrate.current, 151e12 + 6e12);
    assert.equal(state.pool.hashrateWindows.hr5m, 149e12 + 6e12);
    assert.equal(state.pool.hashrateWindows.hr1h, 148e12 + 5e12);
    assert.equal(state.pool.hashrateWindows.hr7d, 145e12 + 4e12);
  } finally {
    global.setInterval = realSetInterval;
  }
});

test('Cash\'s port checks: its one V1 port and its SV2 pool', () => {
  const { healthChecks } = require(path.join(SRC, 'stratum-health.js'));
  const cash = healthChecks({ LS_COIN: 'bch' });
  assert.deepEqual(cash.map((c) => [c.host, c.port, c.label, !!c.tcpOnly]), [
    ['sslabs-solostrike-cash_pool_1', '3333', '3335', false],
    ['sslabs-solostrike-cash_sv2-pool_1', '33333', '33333', true],
  ]);
  assert.equal(healthChecks({}).length, 5, 'LoneStrike keeps its five');
});

test('Cash\'s SV2 key is shown only while SV2 is on', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-cash-sv2-'));
  const keyfile = path.join(root, 'keys', 'authority.pub');
  const env = { ...process.env, CASH_POOL_DIR: path.join(root, 'pool'), CASH_SV2_DIR: root };
  const read = () => JSON.parse(require('child_process').execFileSync(process.execPath,
    ['-e', `console.log(JSON.stringify(require(${JSON.stringify(path.join(SRC, 'cash', 'engine-config.js'))}).sv2PubkeyIfOn()))`], { env }).toString());
  const pub = '9bZBweHhn6px2Quf1hADVUTrWxX65vtRBweWHP66kfkKGFTQRHs';
  assert.equal(read(), null, 'nothing yet');
  fs.mkdirSync(path.dirname(keyfile), { recursive: true });
  fs.writeFileSync(keyfile, pub + '\n');
  assert.equal(read(), null, 'a key, but SV2 is off (no payout address)');
  fs.writeFileSync(path.join(root, 'payout_address'), 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt');
  assert.equal(read(), pub);
  fs.writeFileSync(keyfile, 'not a key\n');
  assert.equal(read(), null, 'a damaged key file shows nothing');
});

// The shared API in Cash mode, end to end: a fake of Cash's engine service
// that records what it is sent, and the real server.
test('Cash mode end to end: ports, SV2 workers, resets and Cash\'s own settings', async () => {
  const http = require('http');
  const net = require('net');
  const { spawn } = require('child_process');
  const PASSWORD = 'cash-app-password-' + 'x'.repeat(24);
  const ADDR = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt';
  const PUB = '9bZBweHhn6px2Quf1hADVUTrWxX65vtRBweWHP66kfkKGFTQRHs';
  const got = [];
  const SV2 = { ok: true, enabled: true, address: ADDR, authorityPub: PUB, savedSpm: 6, activeSpm: 6, savedXn: 8, activeXn: 8, workerTtlMin: 30, endpoint: 'umbrel.local:33333' };
  let sent = 0;      // shares nano3s has sent since the test began
  let lostOne = null; const told = [];      // the height of a block that is lost later on, and what the webhook hears
  const ear = http.createServer((req, res) => { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => { told.push(JSON.parse(b)); res.end('ok'); }); });
  await new Promise((r) => ear.listen(0, '127.0.0.1', r));
  const engine = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const url = new URL(req.url, 'http://x');
      if (req.method === 'GET' && url.pathname === '/api/status') { res.setHeader('content-type', 'application/json'); const j = cashStatus(); j.workerList.find((w) => w.name === 'nano3s').accepted += sent; for (const b of j.blockList) if (b.height === lostOne) { b.state = 'orphaned'; b.time = Math.floor(Date.now() / 1000) - 3600; } return res.end(JSON.stringify(j)); }
      got.push({ method: req.method, path: url.pathname, query: url.search, key: req.headers['x-api-key'] || null, body: body ? JSON.parse(body) : null });
      if (req.method !== 'GET' && req.headers['x-api-key'] !== PASSWORD) { res.statusCode = 401; return res.end('{"ok":false}'); }
      if (url.pathname === '/api/sv2/log') {
        res.setHeader('content-type', 'text/plain; charset=utf-8');
        res.setHeader('content-disposition', 'attachment; filename="sv2-log-redacted.txt"');
        return res.end('# LoneStrike Cash SV2 log (redacted)\n');
      }
      res.setHeader('content-type', 'application/json');
      if (url.pathname === '/api/sv2' && req.method === 'POST') {      // the engine keeps the address in a file, and none of it means off
        const f = path.join(sv2Dir, 'payout_address'), a = JSON.parse(body).address; if (a) fs.writeFileSync(f, a); else fs.rmSync(f, { force: true });
        return res.end(JSON.stringify({ ok: true, enabled: !!a, address: a }));
      }
      if (url.pathname === '/api/sv2') return res.end(JSON.stringify(SV2));
      res.end(JSON.stringify({ ok: true }));
    });
  });
  await new Promise((r) => engine.listen(0, '127.0.0.1', r));
  const free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 'ls-cash-e2e-' + n + '-'));
  const cfg = tmp('cfg'), logs = tmp('logs'), poolDir = tmp('pool'), sv2Dir = tmp('sv2');
  fs.writeFileSync(path.join(cfg, 'config.json'), '{"privacy":{"pulse":false,"registry":false}}');
  fs.writeFileSync(path.join(cfg, 'webhooks.json'), JSON.stringify([{ id: 'h1', name: 'ear', url: `http://127.0.0.1:${ear.address().port}/`, events: ['block_rejected'], allowInternal: true }]));
  fs.mkdirSync(path.join(logs, 'pool'), { recursive: true });
  fs.mkdirSync(path.join(logs, 'users'), { recursive: true });
  fs.writeFileSync(path.join(logs, 'pool', 'pool.status'), ASICSEER_STATUS);
  const now = Math.floor(Date.now() / 1000);
  fs.writeFileSync(path.join(logs, 'users', ADDR), JSON.stringify({ hashrate1m: '134T', lastshare: now, workers: 1, shares: 4000000,
    worker: [{ workername: ADDR + '.S19XP', hashrate1m: '134T', hashrate5m: '133T', hashrate1hr: '132T', hashrate1d: '131T', hashrate7d: '130T',
      lastshare: now, shares: 4000000, bestshare: 9840000000, bestshare_alltime: 14700000000 }] }, null, 2));
  fs.mkdirSync(path.join(poolDir, 'config'), { recursive: true });
  fs.writeFileSync(path.join(poolDir, 'config', 'bch_address'), ADDR);
  fs.mkdirSync(path.join(sv2Dir, 'keys'), { recursive: true });
  fs.writeFileSync(path.join(sv2Dir, 'keys', 'authority.pub'), PUB + '\n');
  fs.writeFileSync(path.join(sv2Dir, 'payout_address'), ADDR);
  const start = async (env) => {
    const port = await free();
    const proc = spawn(process.execPath, [path.join(SRC, 'server.js')], {
      stdio: 'ignore',
      env: { ...process.env, PORT: String(port), CONFIG_DIR: env.cfg, CKPOOL_LOG_DIR: logs, CKPOOL_CONFIG_DIR: logs,
             BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', NODE_ENV: 'production',
             STRATUM_CHECK_HOST: '127.0.0.1', STRATUM_SV2_CHECK_HOST: '127.0.0.1', ...env.extra },
    });
    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 100));
      try { const r = await fetch(`http://127.0.0.1:${port}/api/health`); if (r.ok) return { proc, port }; } catch (_) {}
    }
    proc.kill();
    throw new Error('API did not start');
  };
  const { proc, port } = await start({ cfg, extra: { LS_COIN: 'bch', APP_PASSWORD: PASSWORD,
    CASH_ENGINE_URL: `http://127.0.0.1:${engine.address().port}`, CASH_POOL_DIR: poolDir, CASH_SV2_DIR: sv2Dir } });
  const base = `http://127.0.0.1:${port}`;
  let btc = null;
  try {
    const mode = await (await fetch(base + '/api/auth/mode')).json();
    assert.deepEqual([mode.mode, mode.coin], ['password', 'bch'], 'app-password pairing, like Cash 1.4.x');
    const { key } = await (await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: PASSWORD }) })).json();
    assert.ok(key);
    const call = (method, p, body) => fetch(base + p, { method, headers: { 'x-api-key': key, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body) });

    const ports = await (await fetch(base + '/api/ports')).json();
    assert.equal(ports.coin, 'bch');
    assert.equal(ports.main, '3335');
    assert.equal(ports.sv2, '33333');
    assert.equal(ports.sv2Pubkey, PUB, 'the SV2 pool\'s own key');
    for (const k of ['hobby', 'tls', 'nicehash']) assert.equal(ports[k], undefined, 'Cash has no ' + k + ' port');

    let st = null;
    for (let i = 0; i < 80; i++) {
      st = await (await call('GET', '/api/state')).json();
      if (st.workers && st.workers.some((w) => w.name === ADDR + '.nano3s') && st.workers.some((w) => w.name === ADDR + '.S19XP')) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.equal(st.coin, 'bch');
    const nano = st.workers.find((w) => w.name === ADDR + '.nano3s');
    assert.ok(nano, 'the SV2 worker from the engine, under the payout address adopted from the pool\'s file');
    assert.equal(nano.protocol, 'sv2');
    assert.ok(st.workers.find((w) => w.name === ADDR + '.S19XP'), 'the SV1 worker from asicseer-pool\'s own file');
    assert.deepEqual(st.blocks.map((b) => b.height), [982901, 982899, 982897, 954947], 'the engine\'s block record');
    // 3.9.54: the SV2 miner's shares are in the pool's own count, which the sound of a share landing listens to
    const before = st.shares.acceptedCount; sent = 3;
    for (let i = 0; i < 80 && st.shares.acceptedCount === before; i++) { await new Promise((r) => setTimeout(r, 150)); st = await (await call('GET', '/api/state')).json(); }
    assert.equal(st.shares.acceptedCount, before + 3);
    assert.match(await (await call('GET', '/metrics')).text(), new RegExp(`^solostrike_shares_accepted ${before + 3}$`, 'm'));

    // 3.9.62: a found block that another one beat to its height is lost, and said so
    lostOne = 982899;
    for (let i = 0; i < 80 && !(st.blockIssues || []).length; i++) { await new Promise((r) => setTimeout(r, 150)); st = await (await call('GET', '/api/state')).json(); }
    assert.deepEqual(st.blocks.map((b) => b.height), [982901, 982897, 954947]);
    assert.deepEqual(st.blockIssues.map((i) => [i.title, i.ack]), [['Block 982,899 lost the race', false]]);
    for (let i = 0; i < 40 && !told.length; i++) await new Promise((r) => setTimeout(r, 100));
    assert.equal(told.length, 1); assert.equal(told[0].event, 'block_rejected'); assert.match(JSON.stringify(told[0]), /982899/);
    assert.equal((await (await call('POST', '/api/block-issues/ack', { id: st.blockIssues[0].id })).json()).open, 0);
    await new Promise((r) => setTimeout(r, 5600)); st = await (await call('GET', '/api/state')).json();
    assert.deepEqual([st.blockIssues.map((i) => i.ack), told.length], [[true], 1], 'dismissed it stays, and the webhook heard it once');

    got.length = 0;
    let r = await (await call('POST', '/api/reset-best-diff', {})).json();
    assert.equal(r.engine, true);
    assert.deepEqual(got.map((g) => [g.method, g.path, g.key, g.body]), [['POST', '/api/reset', PASSWORD, { scope: 'all', kind: 'best' }]],
      'a best reset of everyone also resets the SV2 workers, with the app password, and without restarting the pool');
    got.length = 0;
    r = await (await call('POST', '/api/reset-best-diff', { worker: ADDR + '.nano3s' })).json();
    assert.deepEqual(got.map((g) => g.body), [{ scope: 'nano3s', kind: 'best' }], 'the engine knows the worker by its own name');
    got.length = 0;
    r = await (await call('POST', '/api/reset-best-diff', { worker: ADDR + '.S19XP' })).json();
    assert.deepEqual(got, [], 'an SV1 worker\'s best is the shared API\'s own');
    assert.equal(r.engine, undefined);
    got.length = 0;
    r = await (await call('POST', '/api/reset-share-stats', {})).json();
    assert.deepEqual(got.map((g) => g.body), [{ scope: 'all', kind: 'counts' }]);

    assert.deepEqual(await (await call('GET', '/api/cash/sv2')).json(), SV2, 'SV2 settings as the engine has them');
    got.length = 0;
    let res = await call('POST', '/api/cash/sv2', { address: 'bitcoincash:nope' });
    assert.equal(res.status, 400);
    res = await call('POST', '/api/cash/sv2', { address: ADDR, workerTtlMin: 3 });
    assert.equal(res.status, 400);
    res = await call('POST', '/api/cash/sv2', { address: ADDR, sharesPerMinute: 700 });
    assert.equal(res.status, 400);
    assert.deepEqual(got, [], 'nothing bad reaches the engine');
    res = await call('POST', '/api/cash/sv2', { address: ADDR, sharesPerMinute: '6', workerTtlMin: 30, extranonce2Bytes: 8, extra: 'dropped' });
    assert.equal(res.status, 200);
    assert.deepEqual(got.map((g) => [g.path, g.key, g.body]), [['/api/sv2', PASSWORD, { address: ADDR, sharesPerMinute: 6, workerTtlMin: 30, extranonce2Bytes: 8 }]]);
    got.length = 0;
    res = await call('POST', '/api/cash/sv2', { address: '' });
    assert.deepEqual(got.map((g) => g.body), [{ address: '' }], 'an empty address turns SV2 off, as in Cash 1.4.x');

    // 3.9.74: one payout address for both pools. Gavin, who had put a new one into Settings → Pool: "Why do the stratum cards have
    // the pay address hard coded??? This should change when it is entered/updated through the pool setting menu???"
    const files = () => [path.join(poolDir, 'config', 'bch_address'), path.join(sv2Dir, 'payout_address')].map((f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null));
    const says = async () => { const c = await (await call('GET', '/api/config')).json(); return [c.payoutAddress, c.sv2Address]; };
    const NEW = 'qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a', THIRD = 'bitcoincash:qr95sy3j9xwd2ap32xkykttr4cvcu7as4y0qverfuy', plain = (a) => a.replace('bitcoincash:', '');
    assert.deepEqual([files(), await says()], [[ADDR, null], [ADDR, null]], 'SV2 is off');
    assert.equal((await call('POST', '/api/config', { payoutAddress: NEW })).status, 200);
    assert.deepEqual([files(), await says()], [[NEW, null], [NEW, null]], 'a new one in Settings → Main never switches SV2 on');
    assert.equal((await call('POST', '/api/cash/sv2', { address: NEW })).status, 200);
    assert.deepEqual([files(), await says()], [[NEW, NEW], [NEW, NEW]], 'on, with the same');
    assert.equal((await call('POST', '/api/cash/sv2', { address: THIRD })).status, 200);
    assert.deepEqual([files(), await says()], [[THIRD, THIRD], [THIRD, THIRD]], 'a new one in Settings → Pool is the one on the Stratum card');
    assert.equal((await call('POST', '/api/config', { payoutAddress: NEW })).status, 200);
    assert.deepEqual([files(), await says()], [[NEW, NEW], [NEW, NEW]], 'and one in Settings → Main the SV2 pool\'s');
    await call('POST', '/api/cash/sv2', { address: 'bitcoincash:' + NEW });
    assert.deepEqual((await says())[0], NEW, 'the same one in its other spelling changes nothing');
    // two different ones, from before: where blocks pay is not changed unasked
    fs.writeFileSync(path.join(sv2Dir, 'payout_address'), THIRD);
    assert.deepEqual(await says(), [NEW, THIRD], 'the page is told of both');
    await call('POST', '/api/config', { payoutAddress: NEW, privateMode: true });
    assert.deepEqual(files(), [NEW, THIRD], 'another page that is saved');
    await call('POST', '/api/cash/sv2', { address: THIRD, sharesPerMinute: 20 });
    assert.deepEqual(files(), [NEW, THIRD], 'another setting of the pool that is saved');
    await call('POST', '/api/config', { payoutAddress: NEW, everywhere: true });
    assert.deepEqual([files(), await says()], [[NEW, NEW], [NEW, NEW]], 'saved by the page that shows them both');
    fs.writeFileSync(path.join(sv2Dir, 'payout_address'), THIRD);
    await call('POST', '/api/cash/sv2', { address: THIRD, everywhere: true });
    assert.deepEqual([files(), await says()], [[THIRD, THIRD], [THIRD, THIRD]], 'and from the other side');
    assert.equal((await call('POST', '/api/cash/sv2', { address: '' })).status, 200);
    assert.deepEqual(files(), [THIRD, null], 'switched off, the V1 pool keeps its address'); assert.equal(plain((await says())[0]), plain(THIRD));

    assert.deepEqual(await (await call('GET', '/api/cash/diff')).json(), { ok: true, min: 1, start: 42, max: 0 });
    assert.equal((await call('POST', '/api/cash/diff', { min: 'lots' })).status, 400);
    assert.deepEqual(await (await call('POST', '/api/cash/diff', { min: 4, start: 64, max: 0 })).json(), { ok: true, min: 4, start: 64, max: 0 });
    assert.equal(fs.readFileSync(path.join(poolDir, 'config', 'diff'), 'utf8'), '4 64 0', 'the file the pool supervisor watches');

    got.length = 0;
    res = await call('GET', '/api/cash/sv2/log?raw=1&tail=200');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-disposition') || '', /attachment/);
    assert.match(await res.text(), /SV2 log/);
    assert.equal(got[0].query, '?raw=1&tail=200');

    assert.equal((await fetch(base + '/api/cash/sv2', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 401,
      'Cash\'s settings need the key like every other change');

    // LoneStrike on the same code: its own ports, and none of Cash's routes
    const cfg2 = tmp('cfg-btc');
    fs.writeFileSync(path.join(cfg2, 'config.json'), '{"privacy":{"pulse":false,"registry":false}}');
    btc = await start({ cfg: cfg2, extra: {} });
    const bports = await (await fetch(`http://127.0.0.1:${btc.port}/api/ports`)).json();
    assert.equal(bports.coin, 'btc');
    assert.equal(bports.hobby, '3334');
    const bkey = fs.readFileSync(path.join(cfg2, 'api-key'), 'utf8').trim();
    assert.equal((await fetch(`http://127.0.0.1:${btc.port}/api/cash/diff`, { headers: { 'x-api-key': bkey } })).status, 404);
  } finally {
    proc.kill();
    if (btc) btc.proc.kill();
    engine.close();
    ear.close();
  }
});

// 3.9.19: a miner on Cash's SV2 pool sends asicseer-pool (the V1 pool) no
// shares, so its SPS1m was 0: every Strike Velocity bar sat at 0, and the
// headline fell back to an estimate from hashrate (Gavin's 1521.8 shares/s).
test('the SV2 pool\'s shares a second, from the engine\'s counts', async () => {
  const realNow = Date.now;
  let T = 1_800_000_000_000;
  Date.now = () => T;
  let rows = [];
  const body = () => cashStatus({ workerList: rows });
  try {
    const { createEngineBridge } = require(path.join(SRC, 'cash', 'engine-bridge.js'));
    const bridge = createEngineBridge({ url: 'http://engine.test', fetchImpl: async () => ({ ok: true, json: async () => body() }) });
    const sv2 = (name, accepted) => ({ name, proto: 'SV2', accepted, hs: { '1m': 1e12 }, last: Math.floor(T / 1000) });
    assert.deepEqual(bridge.sv2Sps(), { sps1m: 0, sps5m: 0, sps15m: 0, sps1h: 0 }, 'nothing before the first reads');
    // two miners, polled every 5 s: white1 sends 3 shares a second, white2 1
    for (let i = 0; i <= 24; i++) {
      rows = [sv2('white1', 1000 + 15 * i), sv2('white2', 50 + 5 * i), { name: 'S19XP', proto: 'SV1', accepted: 9e6 + 999 * i }];
      await bridge.poll();
      T += 5000;
    }
    T -= 5000;
    const s = bridge.sv2Sps();
    assert.ok(Math.abs(s.sps1m - 4) < 1e-9, `4 shares a second over the last minute (${s.sps1m})`);
    assert.ok(Math.abs(s.sps5m - 4) < 1e-9 && Math.abs(s.sps1h - 4) < 1e-9, 'and over the time it has seen of longer windows');
    // a reset (the counts start over) and a new miner add nothing for that read
    T += 5000;
    rows = [sv2('white1', 0), sv2('white2', 50 + 5 * 25), sv2('nerd', 777)];
    await bridge.poll();
    const r = bridge.sv2Sps();
    assert.ok(r.sps1m > 0 && r.sps1m < 4, `a reset doesn't count as a burst of shares (${r.sps1m.toFixed(2)})`);
    // the engine stops answering: no SV2 rate after a minute
    T += 61000;
    assert.deepEqual(bridge.sv2Sps(), { sps1m: 0, sps5m: 0, sps15m: 0, sps1h: 0 });
  } finally {
    Date.now = realNow;
  }
});

test('the Strike Velocity bars count the SV2 pool\'s shares too', async () => {
  const realSetInterval = global.setInterval;
  global.setInterval = (fn, ms) => { const t = realSetInterval(fn, ms); t.unref(); return t; };
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-cash-sps-'));
    fs.mkdirSync(path.join(dir, 'pool'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'users'), { recursive: true });
    // the V1 pool idle (SV2 miners only), as on Gavin's dashboard
    fs.writeFileSync(path.join(dir, 'pool', 'pool.status'),
      ASICSEER_STATUS.replace(/"SPS1m":[0-9.]+,"SPS5m":[0-9.]+,"SPS15m":[0-9.]+,"SPS1h":[0-9.]+/, '"SPS1m":0.0,"SPS5m":0.0,"SPS15m":0.0,"SPS1h":0.0'));
    const { startStatusPoller } = require(path.join(SRC, 'status-poller.js'));
    const state = { hashrate: { current: 0, history: [], week: [], averages: {} }, workers: {}, pool: {},
      shares: { accepted: 0, rejected: 0, spsHistory: [] }, bestshare: 0, bestHistory: [] };
    startStatusPoller(state, () => {}, dir, () => {}, {
      extraHashrate: () => ({ hr1m: 6.5e12, hr5m: 6.5e12, hr1h: 6.4e12, hr1d: 6.3e12, sps1m: 0.35, sps5m: 0.34, sps15m: 0.33, sps1h: 0.32 }) });
    for (let i = 0; i < 40 && !state.shares.spsHistory.length; i++) await new Promise((r) => setTimeout(r, 25));
    assert.equal(state.shares.sps1m, 0.35, 'the headline: the SV2 pool\'s rate');
    const last = state.shares.spsHistory[state.shares.spsHistory.length - 1];
    assert.ok(last && last.sps === 0.35, `and each bar (${JSON.stringify(last)})`);
    assert.deepEqual(state.pool.spsWindows, { sps1m: 0.35, sps5m: 0.34, sps15m: 0.33, sps1h: 0.32 });
  } finally {
    global.setInterval = realSetInterval;
  }
});

// 3.9.19: the Crew's 24 h uptime sparkline was always empty for an SV2 worker:
// the status poller samples SV1 workers every 15 minutes, the bridge didn't.
test('an SV2 worker keeps its uptime sparkline, across a restart too', async () => {
  const realNow = Date.now;
  let T = 1_800_000_000_000;
  Date.now = () => T;
  const addr = 'bitcoincash:qqfms97qs68c4aeqsynaakzgv678r9866vcxtjmzsm';
  const row = () => ({ name: 'white1', proto: 'SV2', accepted: 10, hs: { '1m': 1e12, '5m': 1e12 }, last: Math.floor(T / 1000) - 2, idle: false });
  try {
    const { createEngineBridge } = require(path.join(SRC, 'cash', 'engine-bridge.js'));
    const bridge = createEngineBridge({ url: 'http://engine.test', fetchImpl: async () => ({ ok: true, json: async () => cashStatus({ workerList: [row()] }) }) });
    // what server.js restored from before a restart: SV2 workers' histories apart
    const before = [{ ts: T - 30 * 60000, status: 'online' }, { ts: T - 15 * 60000, status: 'offline' }];
    const state = { workers: {}, sv2StatusHistory: { [addr + '.white1']: before } };
    await bridge.poll();
    bridge.apply(state, { address: addr });
    const w = state.workers[addr + '.white1'];
    assert.ok(w && !state.workers[addr + '.white1 (SV2)'], 'one row for the worker');
    assert.deepEqual(w.statusHistory.slice(0, 2), before, 'its sparkline from before the restart');
    assert.equal(w.statusHistory.length, 3, 'and a sample now');
    assert.equal(w.statusHistory[2].status, 'online');
    assert.ok(w.shares === 10 && w.rejected === 0, 'the Crew\'s accepted-work bar has something to show (it read 0 on SV2)');
    assert.equal(state.sv2StatusHistory[addr + '.white1'], undefined, 'handed over once');
    // every 5 s for 13 minutes: no new sample; by 15 minutes, one (the status
    // poller's slack: a sample once 14 minutes have gone by)
    for (let i = 0; i < 156; i++) { T += 5000; await bridge.poll(); bridge.apply(state, { address: addr }); }
    assert.equal(w.statusHistory.length, 3, 'one sample per 15 minutes');
    T += 120000; await bridge.poll(); bridge.apply(state, { address: addr });
    assert.equal(w.statusHistory.length, 4);
    // a day of samples at most
    for (let i = 0; i < 120; i++) { T += 15 * 60000; await bridge.poll(); bridge.apply(state, { address: addr }); }
    assert.equal(w.statusHistory.length, 96, '24 h of 15-minute samples');
  } finally {
    Date.now = realNow;
  }
});

// Gavin, 2026-12-22: Closest Strike read 114M between two rentals of the same name, and the first
// one's 6.27G when the second came
test("Closest Strike keeps the best of an SV2 miner that has left, until it is reset", async () => {
  const { createEngineBridge } = require(path.join(SRC, 'cash', 'engine-bridge.js'));
  const { transformState } = require(path.join(SRC, 'state-transform.js'));
  const { sampleBestTrend } = require(path.join(SRC, 'snapshots.js'));
  const addr = 'bitcoincash:qqfms97qs68c4aeqsynaakzgv678r9866vcxtjmzsm', now = Math.floor(Date.now() / 1000);
  const row = (name, best) => ({ name, proto: 'SV2', accepted: 10, best, hs: { '1m': 1e12 }, last: now - 2, idle: false });
  let body = cashStatus({ workerList: [row('white1', 1.14e8), row('Braiins', 6.27e9)], sv2: { enabled: true, workers: 2, best: 6.27e9, bestBy: { name: 'Braiins', ts: 1797819572 } } });
  const bridge = createEngineBridge({ url: 'http://engine.test', fetchImpl: async () => ({ ok: true, json: async () => body }) });
  const state = { workers: {}, shareCounters: {} };
  const look = async () => { await bridge.poll(); bridge.apply(state, { address: addr }); return transformState(state).bestshare; };
  assert.equal(await look(), 6.27e9);
  // it left: off the engine's list, which still has its best
  body = cashStatus({ workerList: [row('white1', 1.14e8)], sv2: { enabled: true, workers: 1, best: 6.27e9, bestBy: { name: 'Braiins', ts: 1797819572 } } });
  assert.equal(await look(), 6.27e9, 'the best since the reset, whoever made it');
  assert.deepEqual(transformState(state).bestshareBy, { name: addr + '.Braiins', at: 1797819572000 }, 'whose it was, and when: Sunday 8:19 PM');
  assert.equal(state.workers[addr + '.Braiins'], undefined);
  const snapshots = {}; sampleBestTrend(snapshots, state);
  assert.equal(snapshots.bestTrend[0].best, 6.27e9, 'the Best Share Trend too');
  // a miner on SV1 that beats it
  state.shareCounters[addr + '.s19'] = { bestSinceReset: 9e9 };
  state.snapshots = { closestCalls: [{ workerName: addr + '.s19', diff: 9e9, ts: 1797900000000 }] };
  assert.equal(await look(), 9e9);
  assert.deepEqual(transformState(state).bestshareBy, { name: addr + '.s19', at: 1797900000000 }, 'its time is in Near Strikes');
  state.snapshots.closestCalls[0].diff = 8e9;                 // not taken there yet
  assert.deepEqual(transformState(state).bestshareBy, { name: addr + '.s19', at: null });
  delete state.shareCounters[addr + '.s19'];
  // Reset best: the engine has none for it any more
  body = cashStatus({ workerList: [row('white1', 2e6)], sv2: { enabled: true, workers: 1, best: 2e6 } });
  assert.equal(await look(), 2e6);
  // LoneStrike, and an engine from before 1.5.20, which says the best of the miners it lists
  assert.equal(transformState({ workers: {}, shareCounters: { a: { bestSinceReset: 5 }, b: { bestSinceReset: 7 } } }).bestshare, 7);
  assert.equal(transformState({ workers: {}, shareCounters: {} }).bestshareBy, null);
});

// 3.9.60: Gavin's own list, seven lines with white1 three times and bitaxe602_2 three times: "Are these duplicates?"
test('Near Strikes: one miner, one line, under whatever names it came', async () => {
  const { updateClosestCalls } = require(path.join(SRC, 'snapshots.js')), { createEngineBridge } = require(path.join(SRC, 'cash', 'engine-bridge.js'));
  const bare = 'qqfms97qs68c4aeqsynaakzgv678r9866vcxtjmzsm', A = `bitcoincash:${bare}`, friend = 'bitcoincash:qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a', now = Date.now(), DAY = 86400000;
  const one = (workerName, diff, ago, minerType = null) => ({ workerName, minerType, diff, ts: now - ago * DAY }), on = (name, ago = 0) => ({ name, lastSeen: now - ago * DAY });
  const lines = (snaps) => snaps.closestCalls.map((c) => [c.workerName, c.diff, Math.abs(Math.round((now - c.ts) / DAY * 10) / 10)]);
  // as it stands on his Umbrel: white1 is mining, the others left
  const his = { closestCalls: [one(`${A}.Braiins`, 666.74e9, 8.1), one(`${A}.white1`, 6.83e9, 6), one(`${bare}.white1`, 242.8e6, 8.2), one(`${A}.white1 (SV2)`, 242.8e6, 8.1), one(`${bare}.bitaxe602_2`, 29.17e6, 8.3, 'Bitaxe'), one('bitaxe602_2', 29.17e6, 8.2), one(`${A}.bitaxe602_2`, 29.17e6, 8.1)] };
  const st = { workers: { [`${A}.white1`]: on(`${A}.white1`) }, shareCounters: { [`${A}.white1`]: { bestSinceReset: 6.83e9, lastShareAt: now } } };
  assert.equal(updateClosestCalls(his, st), true, 'to be saved');
  assert.deepEqual(lines(his), [[`${A}.Braiins`, 666.74e9, 8.1], [`${A}.white1`, 6.83e9, 6], [`${A}.bitaxe602_2`, 29.17e6, 8.3]], 'with the day each share came in');
  assert.equal(his.closestCalls[2].minerType, 'Bitaxe');
  assert.equal(updateClosestCalls(his, st), false, 'and nothing more to save');

  // the way they came to be: the address in its other spelling, and a miner of the same name on V1
  const at = Math.floor(now / 1000) - 7200; let bests = [242.8e6, 29.17e6];
  const row = (name, best) => ({ name, proto: 'SV2', accepted: 10, best, hs: { '1m': 1e12 }, last: Math.floor(now / 1000) - 2, firstSeen: at - 900, idle: false });
  const bridge = createEngineBridge({ url: 'http://engine.test', fetchImpl: async () => ({ ok: true, json: async () => cashStatus({ workerList: [row('white1', bests[0]), row('bitaxe602_2', bests[1])], sv2: { enabled: true, best: bests[0], bestBy: { name: 'white1', ts: at } } }) }) });
  const state = { workers: {}, shareCounters: {} }, snaps = {}, look = async (address) => { await bridge.poll(); bridge.apply(state, { address }); updateClosestCalls(snaps, state); return snaps.closestCalls.map((c) => [c.workerName, c.diff, c.ts]); };
  // (white1's best is the pool's: the engine has its time. bitaxe602_2 had its own before anyone looked: it has none)
  assert.deepEqual(await look(bare), [[`${bare}.white1`, 242.8e6, at * 1000], [`${bare}.bitaxe602_2`, 29.17e6, null]]);
  assert.deepEqual(await look(A), [[`${A}.white1`, 242.8e6, at * 1000], [`${A}.bitaxe602_2`, 29.17e6, null]]);
  state.workers[`${A}.white1`] = on(`${A}.white1`); bests = [242.8e6, 31e6];                     // and a better one, as it is seen
  assert.deepEqual(await look(A), [[`${A}.white1 (SV2)`, 242.8e6, at * 1000], [`${A}.bitaxe602_2`, 31e6, (Math.floor(now / 1000) - 2) * 1000]]);

  // two of one name that are both around are two: a friend's and yours, one on V1 and one on V2
  const two = {}, both = { workers: { a: on(`${A}.bitaxe`), b: on(`${friend}.bitaxe`), c: on(`${A}.bitaxe (SV2)`) }, shareCounters: {} };
  for (const [k, d] of [[`${A}.bitaxe`, 5e9], [`${friend}.bitaxe`, 3e9], [`${A}.bitaxe (SV2)`, 4e9]]) both.shareCounters[k] = { bestSinceReset: d, lastShareAt: now };
  both.workers = Object.fromEntries(Object.values(both.workers).map((w) => [w.name, w])); updateClosestCalls(two, both);
  assert.deepEqual(two.closestCalls.map((c) => [c.workerName, c.diff]), [[`${A}.bitaxe`, 5e9], [`${A}.bitaxe (SV2)`, 4e9], [`${friend}.bitaxe`, 3e9]]);
  // a friend's better share isn't given to your miner once his is gone; your own from before is
  const gone = { closestCalls: [one(`${friend}.bitaxe`, 7e9, 9), one(`${bare}.nerd`, 2e9, 12)] }, yours = { workers: { [`${A}.bitaxe`]: on(`${A}.bitaxe`), [`${A}.nerd`]: on(`${A}.nerd`) }, shareCounters: { [`${A}.bitaxe`]: { bestSinceReset: 1e9, bestAt: now - 2 * DAY, lastShareAt: now }, [`${A}.nerd`]: { bestSinceReset: 1e8, lastShareAt: now } } };
  updateClosestCalls(gone, yours);
  assert.deepEqual(lines(gone), [[`${friend}.bitaxe`, 7e9, 9], [`${A}.nerd`, 2e9, 12], [`${A}.bitaxe`, 1e9, 2]]);
  // LoneStrike: more miners than lines, and nothing new: nothing to save, as often as it looks
  const many = {}, crew = { workers: {}, shareCounters: {} }; for (let i = 0; i < 14; i++) { const n = `bc1qexampleexampleexampleexampleexample0.rig${i}`; crew.workers[n] = on(n); crew.shareCounters[n] = { bestSinceReset: (i + 1) * 1e6, lastShareAt: now }; }
  assert.equal(updateClosestCalls(many, crew), true); assert.equal(many.closestCalls.length, 10); assert.equal(updateClosestCalls(many, crew), false);
});

test('a payout address in another spelling is the one that is saved', () => {
  const { asSaved } = require(path.join(SRC, 'validators.js')), q = 'qqfms97qs68c4aeqsynaakzgv678r9866vcxtjmzsm', other = 'qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a';
  for (const saved of [q, `bitcoincash:${q}`]) for (const typed of [q, `bitcoincash:${q}`, `BITCOINCASH:${q.toUpperCase()}`]) assert.equal(asSaved(typed, saved), saved);
  assert.equal(asSaved(other, q), other); assert.equal(asSaved(q, null), q); assert.equal(asSaved(q, ''), q);
  // an old kind of address, and Bitcoin's: capitals tell them apart
  assert.equal(asSaved('1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2', '1bvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2'), '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2');
  assert.equal(asSaved('bc1qexampleexampleexampleexampleexample0', 'bc1qexampleexampleexampleexampleexample1'), 'bc1qexampleexampleexampleexampleexample0');
});

test('a miner whose username has another address than the one in Settings is known by it, in both apps', () => {
  // in a process of its own: what is an address depends on the app
  const ask = (coin, list) => JSON.parse(require('child_process').execFileSync(process.execPath, ['-e', `const { paysOther } = require(${JSON.stringify(path.join(SRC, 'validators.js'))}); console.log(JSON.stringify(${JSON.stringify(list)}.map(([n, s]) => paysOther(n, s))))`], { env: { ...process.env, LS_COIN: coin } }).toString());
  const a = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', b = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', old = '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2';
  assert.deepEqual(ask('btc', [[`${a}.rig`, a], [a, a], [`${a}_rig`, a], [`${b}.rig`, a], [`${b}_my.rig`, a], [`${old}.rig`, a], ['rig', a], ['living_room', a], ['', a], [`${b}.rig`, null], [null, a]]),
    [null, null, null, b, b, old, null, null, null, null, null]);
  const q = 'qqfms97qs68c4aeqsynaakzgv678r9866vcxtjmzsm', o = 'qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a';
  assert.deepEqual(ask('bch', [[`bitcoincash:${q}.rig`, q], [`${q}.rig (SV2)`, `bitcoincash:${q}`], [`BITCOINCASH:${q.toUpperCase()}.rig`, q], [`bitcoincash:${o}.rig`, q], [`${o}.rig`, `bitcoincash:${q}`],
    // an old spelling beside a new one may be the same address: nothing is said. Two old ones can be told apart
    [`${old}.rig`, q], [`${q}.rig`, old], [`${old}.rig`, '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'], [`${old}.rig`, old]]), [null, null, null, `bitcoincash:${o}`, o, null, null, old, null]);
});

test('server.js saves SV2 workers\' sparklines apart and gives them to the bridge', () => {
  const server = fs.readFileSync(path.join(SRC, 'server.js'), 'utf8');
  assert.ok(server.includes("(w.protocol === 'sv2' ? sv2StatusHistory : workersStatusHistory)[name] = w.statusHistory;"),
    'an SV2 worker\'s history is not restored as an SV1 stub (which would make the bridge add a second "(SV2)" row)');
  assert.ok(server.includes('state.sv2StatusHistory = Object.create(null);'), 'restored for the bridge');
});

// 3.9.21: the port light's probe of Cash's SV2 port. The SV2 pool logs every
// connection that closes before its Noise handshake as a new miner and an
// ERROR; a probe every 30 s filled its log (Gavin's Umbrel: 58 in 29 minutes).
// While the port answers it's probed every 5 minutes; down, every 30 s.
test("Cash's SV2 port: probed every 5 minutes while it answers, every 30 s once it doesn't", async () => {
  const net = require('net');
  const health = require(path.join(SRC, 'stratum-health.js'));
  let conns = 0;
  const srv = net.createServer((c) => { conns++; c.on('error', () => {}); c.end(); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const env = { LS_COIN: 'bch', STRATUM_CHECK_HOST: '127.0.0.1', STRATUM_SV2_CHECK_HOST: '127.0.0.1',
                STRATUM_SV2_CHECK_PORT: String(port), STRATUM_PORT_SV2: '33333' };
  health._forgetProbes();
  const t0 = 1e12, S = 1000;
  const sv2 = async (t) => { await health.runHealthCheck(t0 + t * S, env); return health.getStratumHealth().ports['33333'].status; };
  try {
    assert.equal(await sv2(0), 'healthy');
    assert.equal(conns, 1);
    for (let t = 30; t < 300; t += 30) assert.equal(await sv2(t), 'healthy');
    assert.equal(conns, 1, 'no new probe inside 5 minutes');
    assert.equal(await sv2(300), 'healthy');
    assert.equal(conns, 2, 'probed again after 5 minutes');
    await new Promise((r) => srv.close(r));            // the SV2 pool goes away
    assert.equal(await sv2(600), 'down', 'seen at the next 5-minute probe');
    assert.equal(await sv2(630), 'down');              // down: every 30 s, not quiet
    const reopened = net.createServer((c) => { conns++; c.on('error', () => {}); c.end(); });
    await new Promise((r) => reopened.listen(port, '127.0.0.1', r));
    try {
      assert.equal(await sv2(660), 'healthy', 'back within 30 s of returning');
      assert.equal(conns, 3);
    } finally { await new Promise((r) => reopened.close(r)); }
  } finally {
    if (srv.listening) await new Promise((r) => srv.close(r));
    health._forgetProbes();
  }
  // BTC's checks have no quiet period
  assert.ok(health.healthChecks({}).every((c) => !c.quietMs));
  assert.ok(health.healthChecks(env).some((c) => c.label === '33333' && c.quietMs === health.SV2_QUIET_MS));
});

// 3.9.21: the pool's last share counts SV2 ones. The diagnostics' pool check
// (and the device API) read state.shares.lastShareAt, which only the SV1 share
// watcher set: with SV2 miners only, "No shares yet" and DEGRADED (Gavin,
// 2026-12-18) while they mined.
test("an SV2 miner's share is the pool's last share", async () => {
  const realNow = Date.now;
  let T = 1_800_000_000_000;
  Date.now = () => T;
  let rows = [];
  try {
    const { createEngineBridge } = require(path.join(SRC, 'cash', 'engine-bridge.js'));
    const bridge = createEngineBridge({ url: 'http://engine.test', fetchImpl: async () => ({ ok: true, json: async () => cashStatus({ workerList: rows }) }) });
    const state = { workers: {}, shareCounters: {}, shares: { lastShareAt: null } };
    rows = [{ name: 'bitaxe', proto: 'SV2', accepted: 10, hs: { '1m': 1e12 }, last: Math.floor((T - 7000) / 1000) }];
    await bridge.poll();
    assert.ok(bridge.apply(state, { address: 'bitcoincash:qtest' }));
    assert.equal(state.shares.lastShareAt, Math.floor((T - 7000) / 1000) * 1000, 'the SV2 share, 7 s ago');
    // a newer SV1 share stays (the bridge never moves it back)
    state.shares.lastShareAt = T - 1000;
    await bridge.poll();
    bridge.apply(state, { address: 'bitcoincash:qtest' });
    assert.equal(state.shares.lastShareAt, T - 1000);
    // a miner whose clock is ahead can't put the last share in the future
    rows = [{ name: 'bitaxe', proto: 'SV2', accepted: 11, hs: { '1m': 1e12 }, last: Math.floor((T + 60000) / 1000) }];
    await bridge.poll();
    bridge.apply(state, { address: 'bitcoincash:qtest' });
    assert.equal(state.shares.lastShareAt, T);
  } finally {
    Date.now = realNow;
  }
});
