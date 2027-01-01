// Tests for the 3.8.0 memory fixes and the SV2 key lookup in the dashboard API.
//
//   cd danhaus93-solostrike/api && npm ci && node --test ../../tests/api/test_memory_fixes.js
//
// share log walk  reads only the newest block folders, whatever the number of
//                 old ones, and finds the same files the full walk did
// price estimate  a saved estimate is reused for the same price day (no block
//                 reads after a restart) and replaced when the day moves on
// SV2 key         the authority key's address matches what ckpool prints
// heartbeat       a dashboard that stops answering pings is dropped; a live
//                 one stays connected
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const { findRecentSharelogs } = require(path.join(API, 'src', 'share-watcher.js'));
const { createOracle } = require(path.join(API, 'src', 'utxoracle.js'));
const sv2 = require(path.join(API, 'src', 'sv2-pubkey.js'));

const tmp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `ls-${name}-`));
const setTime = (p, ms) => fs.utimesSync(p, ms / 1000, ms / 1000);
const HOUR = 3600 * 1000;

// ── share log walk ──────────────────────────────────────────────────────────

function makeLogDir({ oldDirs, filesPerOldDir, now }) {
  const root = tmp('logs');
  const old = now - 3 * 24 * HOUR;
  for (let i = 0; i < oldDirs; i++) {
    const d = path.join(root, (0xe0000 + i).toString(16).padStart(8, '0'));
    fs.mkdirSync(d);
    for (let j = 0; j < filesPerOldDir; j++) {
      const f = path.join(d, `${j.toString(16).padStart(16, '0')}.${j % 2 ? 'workinfo' : 'sharelog'}`);
      fs.writeFileSync(f, '{}\n');
      setTime(f, old);
    }
    setTime(d, old);
  }
  // ckpool's own folders, and things that only look like block folders
  for (const d of ['pool', 'users', 'zzzzzzzz']) {
    fs.mkdirSync(path.join(root, d));
    fs.writeFileSync(path.join(root, d, 'x.sharelog'), '{}\n');
  }
  fs.writeFileSync(path.join(root, '000fffff'), 'a file, not a folder');
  return root;
}

test('share log walk: finds the recent files and skips everything else', () => {
  const now = Date.now();
  const root = makeLogDir({ oldDirs: 40, filesPerOldDir: 4, now });
  const want = [];
  for (const [n, age] of [['000f0001', 90 * 60e3], ['000f0002', 30 * 60e3], ['000f0003', 60e3]]) {
    const d = path.join(root, n);
    fs.mkdirSync(d);
    for (const f of ['00000000000000a1.sharelog', '00000000000000a2.sharelog', '00000000000000a3.workinfo']) {
      fs.writeFileSync(path.join(d, f), '{}\n');
      setTime(path.join(d, f), now - age);
      if (f.endsWith('.sharelog')) want.push(path.join(d, f));
    }
    setTime(d, now - age);
  }
  // a recent folder with one file from before the cutoff
  const stale = path.join(root, '000f0002', '00000000000000a0.sharelog');
  fs.writeFileSync(stale, '{}\n');
  setTime(stale, now - 3 * HOUR);
  setTime(path.join(root, '000f0002'), now - 30 * 60e3);

  const got = findRecentSharelogs(root, now).sort();
  assert.deepEqual(got, want.sort());
});

test('share log walk: work stays small however many old folders there are', () => {
  const now = Date.now();
  const root = makeLogDir({ oldDirs: 3000, filesPerOldDir: 6, now });   // 18,000 old files
  const cur = path.join(root, '000f0000');
  fs.mkdirSync(cur);
  fs.writeFileSync(path.join(cur, '0000000000000001.sharelog'), '{}\n');

  let stats = 0;
  const orig = fs.statSync;
  fs.statSync = function (...a) { stats++; return orig.apply(this, a); };
  try {
    assert.deepEqual(findRecentSharelogs(root, now), [path.join(cur, '0000000000000001.sharelog')]);
  } finally { fs.statSync = orig; }
  // the current folder and its file, then 3 old folders before it stops
  assert.ok(stats <= 6, `statSync called ${stats} times`);
});

test('share log walk: an idle pool or a reorg is handled', () => {
  const now = Date.now();
  const idle = makeLogDir({ oldDirs: 500, filesPerOldDir: 2, now });
  assert.deepEqual(findRecentSharelogs(idle, now), []);

  // the newest folder is old (a reorg back to a lower height left it behind),
  // the live one is just below it
  const reorg = makeLogDir({ oldDirs: 10, filesPerOldDir: 2, now });
  const live = path.join(reorg, '000f0000');
  fs.mkdirSync(live);
  fs.writeFileSync(path.join(live, '0000000000000001.sharelog'), '{}\n');
  const ahead = path.join(reorg, '000f0001');
  fs.mkdirSync(ahead);
  setTime(ahead, now - 5 * HOUR);
  assert.deepEqual(findRecentSharelogs(reorg, now), [path.join(live, '0000000000000001.sharelog')]);

  assert.deepEqual(findRecentSharelogs(path.join(idle, 'missing'), now), []);
});

// ── saved price estimate ────────────────────────────────────────────────────

// The synthetic day from utxoracle.js's self-test (price 90603), put into one
// block of a fake chain: a block every 10 minutes from 2026-12-01 00:00 UTC.
function selftestTxs() {
  let seed = 0xC0FFEE;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const P = 91000;
  const mkOut = (v) => ({ value: v, scriptPubKey: { type: 'witness_v0_keyhash', asm: '0 ab' } });
  const usdSpots = [[10, 16], [20, 15], [50, 26], [100, 28], [200, 18], [500, 17], [1000, 16]];
  const txs = [];
  let id = 0;
  for (const [usd, cnt] of usdSpots) {
    for (let i = 0; i < cnt * 4; i++) {
      txs.push({ txid: 't' + (id++), vin: [{ txid: 'p' + id, vout: 0 }], vout: [mkOut(usd / P * (1 + (rnd() - 0.5) * 0.004)), mkOut(Math.pow(10, -4 + rnd() * 4))] });
    }
  }
  for (let i = 0; i < 400; i++) {
    txs.push({ txid: 'n' + (id++), vin: [{ txid: 'q' + id, vout: 0 }], vout: [mkOut(Math.pow(10, -4.5 + rnd() * 5)), mkOut(Math.pow(10, -4.5 + rnd() * 5))] });
  }
  return txs;
}

function fakeChain(tip) {
  const DAY0 = Date.UTC(2026, 11, 1) / 1000;
  const txs = selftestTxs();
  const calls = [];
  const rpc = async (method, params) => {
    calls.push(method);
    const h = (x) => Number(String(x).slice(1));
    switch (method) {
      case 'getblockcount': return tip;
      case 'getblockhash': return 'h' + params[0];
      case 'getblockheader': return { time: DAY0 + h(params[0]) * 600 };
      case 'getblockchaininfo': return { pruned: false };
      case 'getblock': return { time: DAY0 + h(params[0]) * 600, tx: h(params[0]) === 150 ? txs : [] };
      default: throw new Error('unexpected rpc ' + method);
    }
  };
  return { rpc, calls };
}

test('price estimate: computed once, saved, and reused after a restart', async () => {
  const file = path.join(tmp('oracle'), 'utxoracle.json');
  const a = fakeChain(300);                       // tip on 2026-12-03, price day 2026-12-02
  const first = await createOracle({ rpc: a.rpc, file, blockDelayMs: 0 }).run();
  assert.equal(first.price, 90603);
  assert.equal(first.priceDate, '2026-12-02');
  assert.equal(a.calls.filter((m) => m === 'getblock').length, 145);   // 144 blocks + the next day's first
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).price, 90603);

  const b = fakeChain(301);                       // a restart, same price day
  const oracle = createOracle({ rpc: b.rpc, file, blockDelayMs: 0 });
  assert.equal(oracle.last().price, 90603);       // shown straight away
  const again = await oracle.run();
  assert.equal(again.price, 90603);
  assert.ok(!b.calls.includes('getblock'), 'no blocks re-read');
});

test('price estimate: a new UTC day is computed, not served from the save', async () => {
  const file = path.join(tmp('oracle'), 'utxoracle.json');
  fs.writeFileSync(file, JSON.stringify({ price: 12345, priceDate: '2026-11-30', blocks: 144, at: Date.now() }));
  const c = fakeChain(300);
  const r = await createOracle({ rpc: c.rpc, file, blockDelayMs: 0 }).run();
  assert.equal(r.priceDate, '2026-12-02');
  assert.equal(r.price, 90603);
  assert.ok(c.calls.includes('getblock'));
});

test('price estimate: an unreadable save is ignored', () => {
  for (const junk of ['not json', '{"price":"x","priceDate":"2026-12-02","at":1}', '{"price":5,"priceDate":"yesterday","at":1}']) {
    const file = path.join(tmp('oracle'), 'utxoracle.json');
    fs.writeFileSync(file, junk);
    assert.equal(createOracle({ rpc: async () => { throw new Error('no'); }, file }).last(), null);
  }
  assert.equal(createOracle({ rpc: async () => 0, file: path.join(tmp('oracle'), 'none.json') }).last(), null);
});

// ── SV2 authority key ───────────────────────────────────────────────────────

// ckpool c6650dd printed this for the secret key 1 (x-only key = G.x):
// "SV2 authority URL path (stratum2+tcp://<host>:<port>/9bZBweHhn6px2Quf1hADVUTrWxX65vtRBweWHP66kfkKGFTQRHs)"
const KEY1_B58 = '9bZBweHhn6px2Quf1hADVUTrWxX65vtRBweWHP66kfkKGFTQRHs';

test('SV2 key: matches what ckpool prints, read the way ckpool reads the file', () => {
  const one = '0'.repeat(63) + '1';
  assert.equal(sv2.authorityPubkeyB58(Buffer.from(one, 'hex')), KEY1_B58);
  assert.deepEqual(sv2.seckeyFromFile(`# ckpool SV2 Noise authority seckey\n\n  ${one}\n`), Buffer.from(one, 'hex'));
  assert.equal(sv2.seckeyFromFile('# only a comment\n' + 'ab'.repeat(31) + '\n'), null);
});

test('SV2 key: from ckpool.conf, only while SV2 is on, re-read when it changes', () => {
  const dir = tmp('conf');
  const key = path.join(dir, 'sv2_authority.key');
  const conf = (o) => fs.writeFileSync(path.join(dir, 'ckpool.conf'), JSON.stringify(o));
  conf({ serverurl: ['0.0.0.0:3333'] });
  assert.equal(sv2.getSv2Pubkey(dir), null);                       // SV2 off
  conf({ sv2url: ['0.0.0.0:3336'], sv2_authority_key: key });
  assert.equal(sv2.getSv2Pubkey(dir), null);                       // ckpool hasn't made the key yet
  fs.writeFileSync(key, '0'.repeat(63) + '1\n', { mode: 0o600 });
  assert.equal(sv2.getSv2Pubkey(dir), KEY1_B58);
  const other = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(key, `${other}\n# new key\n`, { mode: 0o600 });
  assert.equal(sv2.getSv2Pubkey(dir), sv2.authorityPubkeyB58(Buffer.from(other, 'hex')));
  assert.equal(sv2.getSv2Pubkey(path.join(dir, 'missing')), null);
});

// ── dashboard heartbeat ─────────────────────────────────────────────────────

function freePort() {
  return new Promise((resolve) => {
    const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

async function startApi() {
  const port = await freePort();
  const cfg = tmp('cfg');
  fs.writeFileSync(path.join(cfg, 'config.json'), '{"privacy":{"pulse":false,"registry":false}}');
  const logs = tmp('ck');
  const env = {
    ...process.env, PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: logs, CKPOOL_CONFIG_DIR: logs,
    BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', WS_HEARTBEAT_MS: '1000', NODE_ENV: 'production',
  };
  const proc = spawn(process.execPath, [path.join(API, 'src', 'server.js')], { env, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    await new Promise((r) => setTimeout(r, 100));
    try {
      const key = fs.readFileSync(path.join(cfg, 'api-key'), 'utf8').trim();
      await new Promise((res, rej) => net.connect(port, '127.0.0.1', function () { this.end(); res(); }).on('error', rej));
      return { proc, port, key };
    } catch (_) { /* not up yet */ }
  }
  proc.kill();
  throw new Error('API did not start');
}

test('heartbeat: a dashboard that stops answering is dropped, a live one stays', async () => {
  const WebSocket = require(path.join(API, 'node_modules', 'ws'));
  const { proc, port, key } = await startApi();
  try {
    // live: the ws client answers pings by itself, like a browser
    const live = new WebSocket(`ws://127.0.0.1:${port}/api/ws?key=${key}`);
    let liveClosed = false;
    live.on('close', () => { liveClosed = true; });
    live.on('message', () => {});
    await new Promise((r, j) => { live.once('open', r); live.once('error', j); });

    // dead: does the upgrade, then never reads or answers again (a phone asleep)
    const dead = net.connect(port, '127.0.0.1');
    let deadClosedAt = null;
    const opened = Date.now();
    dead.on('close', () => { deadClosedAt = Date.now(); });
    dead.on('error', () => {});
    await new Promise((r) => dead.once('connect', r));
    dead.write(`GET /api/ws?key=${key} HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
               `Sec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
    const head = await new Promise((r) => dead.once('data', (d) => r(d.toString())));
    assert.match(head, /^HTTP\/1\.1 101/);

    await new Promise((r) => setTimeout(r, 4500));
    assert.ok(deadClosedAt, 'the silent connection was dropped');
    assert.ok(deadClosedAt - opened <= 3500, `dropped after ${deadClosedAt - opened} ms`);
    assert.equal(liveClosed, false, 'the live dashboard stayed connected');
    live.close();
  } finally {
    proc.kill();
  }
});

// 3.9.71: a frame that can't be read was an 'error' on the connection that nobody listened to, and Node ends the whole
// process for that: every dashboard lost the server, for one odd packet, even from somebody without the key
test('a broken frame ends its own connection, not the server', async () => {
  const { proc, port, key } = await startApi();
  let gone = null; proc.on('exit', (c) => { gone = c; });
  const shake = (k) => new Promise((r, j) => {
    const s = net.connect(port, '127.0.0.1', () => s.write(`GET /api/ws?key=${k} HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`));
    s.on('error', () => {}); s.once('data', () => r(s)); setTimeout(j, 5000, new Error('no answer')).unref();
  });
  try {
    for (const [what, k, bytes] of [
      ['without its mask, from somebody without the key', 'no', [0x81, 0x02, 0x68, 0x69]],
      ['without its mask', key, [0x81, 0x02, 0x68, 0x69]],
      ['of a kind that does not exist', key, [0x8b, 0x80, 0, 0, 0, 0]],
      ['text that is none', key, [0x81, 0x82, 0, 0, 0, 0, 0xff, 0xff]],
      ['larger than a page ever sends', key, [0x82, 0xff, 0, 0, 0, 0, 0, 0x20, 0, 0, 0, 0, 0, 0]],
    ]) {
      const s = await shake(k), closed = new Promise((r) => s.once('close', r));
      s.write(Buffer.from(bytes));
      await Promise.race([closed, new Promise((r, j) => setTimeout(j, 5000, new Error(`${what}: still open`)).unref())]);
      assert.equal(gone, null, `the server goes on after a frame ${what}`);
      assert.ok((await fetch(`http://127.0.0.1:${port}/api/health`)).ok, what);
    }
  } finally { proc.kill(); }
});
