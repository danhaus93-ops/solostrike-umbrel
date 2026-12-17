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

// Cash's block finding, ported from Cash 1.4.82 with every fix in it: the
// chain scan, the engine's solve files, the SV2 bridge's records, and the
// engine's effort declarations. Same store, so an update keeps every block.
test('Cash blocks: kept from 1.4.x, found three ways, and a block that only paid us is external', async () => {
  const { createCashBlocks, toSharedBlock } = require(path.join(SRC, 'cash', 'blocks.js'));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-cash-blocks-'));
  const poolDir = path.join(root, 'pool'), logs = path.join(poolDir, 'logs'), sv2Dir = path.join(root, 'sv2');
  fs.mkdirSync(path.join(poolDir, 'config'), { recursive: true });
  fs.mkdirSync(path.join(logs, 'pool', 'blocks'), { recursive: true });
  fs.mkdirSync(sv2Dir, { recursive: true });
  const addr = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt';
  const legacy = '1BpEi6DfDAUFd7GtittLSdBeYJvcoaVggu';   // the same destination, as a user might have pasted it
  // what Cash 1.4.x already found
  fs.writeFileSync(path.join(poolDir, 'config', 'blocks.json'), JSON.stringify({ lastScanned: 982890, blocks: [
    { height: 954947, hash: 'aa'.repeat(32), time: 1760000000, best: 1972695353385, solveDiff: 1972695353385, netdiff: 4.1e11, worker: 'S19XP', effort: 48.2, effortSrc: 'pool' }] }));
  // the engine's solve file for a block the chain scan hasn't reached
  fs.writeFileSync(path.join(logs, 'pool', 'blocks', '982899.confirmed'), JSON.stringify({ hash: 'bb'.repeat(32),
    solution_difficulty: 512345678901, solvedby: addr + '.nerdqaxe1', time: Date.now(), network_difficulty: 4.3e11 }));
  // the SV2 bridge's record of an accepted block
  fs.writeFileSync(path.join(sv2Dir, 'sv2_blocks.jsonl'), JSON.stringify({ height: 982901, hash: 'cc'.repeat(32), time: 1766000000, result: 'accepted' }) + '\n');
  // the engine's declaration for the block at 982895 (log time in UTC)
  const t895 = 1765999000;
  const iso = new Date(t895 * 1000).toISOString().replace('T', ' ').slice(0, 19);
  fs.writeFileSync(path.join(logs, 'pool', 'pool.log'), `[${iso}.123] Block solved after 47520286401 shares at 11.1% effort\n`);
  const chain = {};
  const add = (h, payTo, time) => { chain[h] = { hash: h.toString(16).padStart(64, '0'), time, payTo }; };
  for (let h = 982891; h <= 982905; h++) add(h, 'bitcoincash:qother000000000000000000000000000000000000', 1765990000 + (h - 982891) * 600);
  add(982895, addr, t895 + 2);                 // ours, the engine declared it
  add(982897, addr, 1766001000);               // paid us, but no local evidence: another pool mining to our address
  const rpc = async (m, p) => {
    if (m === 'validateaddress') return { isvalid: true, address: p[0] === legacy ? addr : p[0] };
    if (m === 'getblockcount') return 982905;
    if (m === 'getblockchaininfo') return { initialblockdownload: false, pruned: false };
    if (m === 'getblockhash') return chain[p[0]].hash;
    const h = Object.keys(chain).find((k) => chain[k].hash === (m === 'getblock' ? p[0] : p[2]));
    if (m === 'getblock') return { hash: chain[h].hash, height: Number(h), time: chain[h].time, difficulty: 4.33e11, tx: ['cb' + h] };
    if (m === 'getrawtransaction') return { vout: [{ value: 3.12712, scriptPubKey: { addresses: [chain[h].payTo] } }] };
    throw new Error(m);
  };
  const cb = createCashBlocks({ rpc, poolLogDir: logs, poolDir, sv2Dir, getAddress: () => legacy, getSv2Address: () => '', log: () => {} });
  cb.sv1DeclScan();
  await cb.scanBlocks();
  const byH = Object.fromEntries(cb.blocks().map((b) => [b.height, b]));
  assert.ok(byH[954947], 'Cash 1.4.x\'s block is kept');
  assert.equal(byH[982895].external, undefined, 'ours: the engine declared the solve');
  assert.equal(byH[982895].effort, 11.1, 'with the engine\'s own effort');
  assert.equal(byH[982895].reward, 312712000);
  assert.equal(byH[982897].external, true, 'paid our address with no local evidence: not ours to celebrate');
  assert.equal(byH[982899].worker, 'nerdqaxe1', 'from the engine\'s solve file');
  assert.equal(byH[982899].solveDiff, 512345678901);
  assert.equal(byH[982901].worker, 'SV2', 'from the SV2 bridge');
  assert.equal(Object.keys(byH).length, 5);
  // the next start reads the same store
  const again = createCashBlocks({ rpc, poolLogDir: logs, poolDir, sv2Dir, getAddress: () => addr, getSv2Address: () => '', log: () => {} });
  assert.equal(again.blocks().length, 5);
  const s = toSharedBlock(byH[982899]);
  assert.equal(s.finder, 'nerdqaxe1');
  assert.equal(s.protocol, 'sv1');
  assert.equal(s.shareDiff, 512345678901);
  assert.equal(toSharedBlock(byH[982901]).protocol, 'sv2');
  assert.equal(toSharedBlock(byH[982895]).effortPct, 11.1);
  assert.equal(toSharedBlock(byH[982895]).reward, 3.12712);
  assert.equal(toSharedBlock(byH[982897]).external, true);
});
