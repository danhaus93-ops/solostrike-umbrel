// What the dashboard API keeps across a restart (3.9.24).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_restarts.js
//
// Every update restarts the API, so whatever it loses in a restart is lost
// every few days. These run the real server.js against a ckpool log folder and
// a Bitcoin node made up here, stop it the way Docker does (SIGTERM) and start
// it again. Each one failed on 3.9.23:
//
//   - every start replaced the saved snapshots with an empty set: the Year in
//     Review's days, Near Strikes, block effort and the best-share trend
//   - the hashrate charts started over
//   - the Pulse Best Diff record was never saved
//   - a block ckpool found while the API was stopped never showed
//   - Reset share stats, then a restart within the minute, counted the shares
//     from before the reset again
//   - a save cut short (a full disk) left persist.json broken, and the next
//     start lost everything in it
//   - a stopped engine's last hashrate stayed on the dashboard as if it were
//     still mining
//
// LS_SERVER runs another server.js (the one released before, to see these
// fail); it has to sit in its own api/src folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const SERVER = process.env.LS_SERVER || path.join(API, 'src', 'server.js');
const PASSWORD = 'restart-test-password-0123456789';
const ADDR = 'bc1qexampleexampleexampleexampleexample0';
const RIG = `${ADDR}.rig1`;
const SIG_HEX = Buffer.from('LoneStrike on Umbrel/').toString('hex');
const HEIGHT = 927000;
const hashAt = (h) => h.toString(16).padStart(64, '0').replace(/^0{8}/, 'abcdef00');
const BLOCK_DIR = HEIGHT.toString(16).padStart(8, '0');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, cond, ms = 20000) => {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try { last = await cond(); if (last) return last; } catch (e) { last = e; }
    await sleep(200);
  }
  assert.fail(`${what} (last: ${last instanceof Error ? last.message : JSON.stringify(last)})`);
};
const utcDay = (t) => new Date(t).toISOString().slice(0, 10);
// ckpool's log line: "[YYYY-MM-DD HH:MM:SS.mmm] message", in UTC on Umbrel
const stamp = (t) => '[' + new Date(t).toISOString().replace('T', ' ').slice(0, 23) + '] ';

// ── a Bitcoin node: just the calls the API makes ────────────────────────────
function fakeNode() {
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      let id = null, result, error = null;
      try {
        const j = JSON.parse(body);
        id = j.id;
        const p = j.params || [];
        switch (j.method) {
          case 'getblockchaininfo': result = { chain: 'main', blocks: srv.tip || HEIGHT + 2, headers: srv.tip || HEIGHT + 2, bestblockhash: hashAt(srv.tip || HEIGHT + 2),
            difficulty: 1.2e14, verificationprogress: 1, initialblockdownload: false, pruned: false, size_on_disk: 7e11, mediantime: Math.floor(Date.now() / 1000) }; break;
          case 'getmininginfo': result = { blocks: HEIGHT + 2, difficulty: 1.2e14, networkhashps: 9e20 }; break;
          case 'getnetworkhashps': if (srv.over) result = srv.over[p[0]]; else error = { code: -32601, message: 'Method not found' }; break;
          case 'getmempoolinfo': result = { size: 1000, bytes: 500000, usage: 1000000, total_fee: 0.05 }; break;
          case 'getnetworkinfo': result = { version: 290000, subversion: '/Satoshi:29.0.0/', connections: 8, connections_in: 0, connections_out: 8 }; break;
          case 'getblocktemplate': result = { height: HEIGHT + 3, coinbasevalue: 315000000, transactions: [], bits: '17025ced', curtime: Math.floor(Date.now() / 1000) }; break;
          case 'getblockcount': result = HEIGHT + 2; break;
          case 'getblockhash': result = hashAt(p[0]); break;
          case 'getblockheader': result = { hash: p[0], height: HEIGHT + 2, time: Math.floor(Date.now() / 1000), difficulty: 1.2e14, nTx: 1, ...(srv.header ? srv.header(Number.parseInt(String(p[0]).slice(8), 16)) : null) }; break;
          case 'getblock': {
            const h = Number.parseInt(String(p[0]).slice(8), 16);
            result = { hash: p[0], height: h, time: Math.floor(Date.now() / 1000), difficulty: 1.2e14, tx: ['cb' + h] };
            break;
          }
          case 'getrawtransaction': result = { vin: [{ coinbase: '03' + SIG_HEX }], vout: [{ value: 3.125 }, { value: 0.025 }] }; break;
          default: error = { code: -32601, message: 'Method not found' };
        }
      } catch (e) { error = { code: -32700, message: 'Parse error' }; }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ result: error ? null : result, error, id }));
    });
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}

const free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

// ── one install: its folders, and the API started and stopped ────────────────
async function install({ persist = null, hashrate = null, conf = null } = {}) {
  const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), `ls-restart-${n}-`));
  const cfg = tmp('cfg'), logs = tmp('logs'), ck = tmp('ck');
  fs.writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ payoutAddress: ADDR, privateMode: true,
    privacy: { pulse: false, registry: false }, minerPolling: false }));
  if (persist) fs.writeFileSync(path.join(cfg, 'persist.json'), JSON.stringify(persist));
  if (hashrate) fs.writeFileSync(path.join(cfg, 'hashrate.json'), JSON.stringify(hashrate));
  if (conf) { fs.writeFileSync(path.join(ck, 'ckpool.conf'), JSON.stringify(conf)); fs.chmodSync(path.join(ck, 'ckpool.conf'), 0o640); }
  fs.mkdirSync(path.join(logs, 'pool'), { recursive: true });
  fs.mkdirSync(path.join(logs, 'users'), { recursive: true });
  fs.mkdirSync(path.join(logs, BLOCK_DIR), { recursive: true });
  const now = Date.now();
  fs.writeFileSync(path.join(logs, 'pool', 'pool.status'), [
    JSON.stringify({ runtime: 3600, lastupdate: Math.floor(now / 1000), Users: 1, Workers: 1, Idle: 0, Disconnected: 0 }),
    JSON.stringify({ hashrate1m: '1.2T', hashrate5m: '1.2T', hashrate15m: '1.2T', hashrate1hr: '1.2T', hashrate6hr: '1.2T', hashrate1d: '1.2T', hashrate7d: '1.2T' }),
    JSON.stringify({ diff: 0.1, accepted: 5000000, rejected: 0, bestshare: 25000000, SPS1m: 0.4, SPS5m: 0.4, SPS15m: 0.4, SPS1h: 0.4 }),
  ].join('\n') + '\n');
  fs.writeFileSync(path.join(logs, 'users', ADDR), JSON.stringify({ hashrate1m: '1.2T', lastshare: Math.floor(now / 1000), workers: 1,
    worker: [{ workername: RIG, hashrate1m: '1.2T', hashrate5m: '1.2T', hashrate1hr: '1.2T', hashrate1d: '1.2T', hashrate7d: '1.2T',
      lastshare: Math.floor(now / 1000), shares: 5000000, bestshare: 25000000, bestever: 25000000 }] }));
  fs.writeFileSync(path.join(logs, 'ckpool.log'), stamp(now - 600e3) + 'ckpool started\n');
  const sharelog = path.join(logs, BLOCK_DIR, '0000000000000001.sharelog');
  fs.writeFileSync(sharelog, '');
  const node = await fakeNode();
  let proc = null, base = null, key = null;
  const self = {
    cfg, logs, ck, sharelog, node,
    log: (t, msg) => fs.appendFileSync(path.join(logs, 'ckpool.log'), stamp(t) + msg + '\n'),
    shares: (n, sdiff = 12000, more = {}) => {
      const t = Date.now() / 1000;
      fs.appendFileSync(sharelog, Array.from({ length: n }, (_, i) => JSON.stringify({ workinfoid: 1, clientid: 1, enonce1: '00000001',
        nonce2: String(i).padStart(16, '0'), nonce: '00000000', ntime: '6765f000', diff: 10000, sdiff, hash: 'ab'.repeat(32),
        result: true, error: 'Valid', errn: 0, createdate: `${Math.floor(t)},0`, createby: 'code', createcode: 'parse_submit',
        createinet: '0.0.0.0:3333', workername: RIG, username: ADDR, address: '192.168.1.50', agent: 'bitaxe/BM1370/v2.9.0', ...more }) + '\n').join(''));
    },
    persisted: () => JSON.parse(fs.readFileSync(path.join(cfg, 'persist.json'), 'utf8')),
    async start(extraEnv = {}) {
      const port = await free();
      const out = [];
      proc = spawn(process.execPath, [SERVER], {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: logs, CKPOOL_CONFIG_DIR: ck,
               BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: String(node.address().port), BITCOIN_RPC_USER: 'u', BITCOIN_RPC_PASS: 'p',
               NODE_ENV: 'production', APP_PASSWORD: PASSWORD, STRATUM_CHECK_HOST: '127.0.0.1', STRATUM_SV2_CHECK_HOST: '127.0.0.1',
               TPROXY_MONITOR_HOST: '127.0.0.1', ...extraEnv },
      });
      proc.stdout.on('data', (d) => out.push(String(d)));
      proc.stderr.on('data', (d) => out.push(String(d)));
      self.output = out;
      base = `http://127.0.0.1:${port}`;
      await until('the API answers', async () => (await fetch(base + '/api/health')).ok);
      const r = await (await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: PASSWORD }) })).json();
      key = r.key;
      assert.ok(key, 'logged in with the app password');
    },
    async stop() {
      if (!proc) return;
      const p = proc;
      proc = null;
      const done = new Promise((r) => (p.exitCode != null || p.signalCode != null ? r() : p.once('exit', r)));
      p.kill('SIGTERM');
      await Promise.race([done, sleep(10000)]);
      if (p.exitCode == null && p.signalCode == null) p.kill('SIGKILL');
    },
    // its exit code, when it ends by itself
    ends: () => { const p = proc; return Promise.race([p.exitCode != null ? p.exitCode : new Promise((r) => p.once('exit', r)), sleep(10000).then(() => 'still running')]); },
    get: async (p) => (await fetch(base + p, { headers: { 'x-api-key': key } })).json(),
    state: async () => (await fetch(base + '/api/state', { headers: { 'x-api-key': key } })).json(),
    post: async (p, body = {}) => (await fetch(base + p, { method: 'POST', headers: { 'x-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify(body) })).json(),
    raw: (p, opts = {}, withKey = true) => fetch(base + p, { ...opts, headers: { ...(withKey ? { 'x-api-key': key } : {}), ...(opts.headers || {}) } }),
    async close() {
      await self.stop();
      node.close();
      for (const d of [cfg, logs, ck]) fs.rmSync(d, { recursive: true, force: true });
    },
  };
  return self;
}

// what an install has saved after a while of mining
function savedHistory(now) {
  const days = [4, 3, 2, 1].map((n) => utcDay(now - n * 86400e3));
  return {
    days,
    persist: {
      blocks: [{ hash: hashAt(HEIGHT - 50), height: HEIGHT - 50, timestamp: now - 20 * 86400e3, ts: now - 20 * 86400e3, finder: RIG, reward: 3.15 }],
      snapshots: {
        daily: days.map((date) => ({ date, capturedAt: Date.parse(date + 'T23:59:00Z'), avgHashrate: 1.2e12, peakHashrate: 1.3e12, bestShare: 2.5e7, blocksFound: 1, workersTotal: 1 })),
        closestCalls: [{ workerName: RIG, minerType: 'Bitaxe Gamma', diff: 2.5e9, ts: now - 5 * 86400e3 }],
        lastRollupDate: days[3],
        blockEffort: [{ height: HEIGHT - 50, ts: now - 20 * 86400e3, effortPct: 42.5, sharesThisRound: 100, difficulty: 1.1e14 }],
        bestTrend: [{ ts: now - 180e3, best: 2.5e9 }, { ts: now - 120e3, best: 2.5e9 }],
      },
      bestDiffPulse: { d: 2.5e9, ts: Math.floor((now - 5 * 86400e3) / 1000) },
      shareCounters: { [RIG]: { accepted: 0, rejected: 0, stale: 0, bestSdiff: 0, bestSinceReset: 0, sdiffSum: 0, rejectReasons: {},
        firstSeen: now - 30 * 86400e3, lastShareAt: now - 60e3 } },
      shareStatsStartedAt: now - 86400e3,
    },
  };
}

// 3.9.55: The Hunt's Nonce Field and Hash Ticker are made of real shares, and still are after an update
test('the shares of the Nonce Field and the Hash Ticker are those of the log, with their nonces and hashes, and come back after a restart', async () => {
  const box = await install(), hash = '00000000000000001e8d6829a8a21adc5d38d0a473b144b6765798e61f98bd1d', sdiff = Number(((0xffffn << 208n) * 1000000n) / BigInt(`0x${hash}`)) / 1e6;
  const its = async () => (await box.get('/api/hunt-shares')).shares.map(([at, d, nonce, h, who]) => ({ at, d, nonce, h, who }));
  try {
    await box.start(); assert.deepEqual(await its(), []); await sleep(1500);
    box.shares(1, sdiff, { nonce: '9546a142', hash }); const [a] = await until('the share is there', async () => { const l = await its(); return l.length ? l : null; }, 15000);
    assert.deepEqual([a.nonce, a.h, a.who], [0x9546a142, hash.slice(0, 28), 0]); assert.ok(Math.abs(a.d / sdiff - 1) < 1e-4 && Math.abs(a.at - Date.now()) < 15000, JSON.stringify(a));
    assert.deepEqual((await box.get('/api/hunt-shares')).names, [RIG]);
    box.shares(1, 1000, { result: false, nonce: '00000001' }); box.shares(1, 1e4, { nonce: 'ffffffff', hash: 'cd'.repeat(32) }); const l = await until('the next one', async () => { const x = await its(); return x.length > 1 ? x : null; }, 15000);
    assert.deepEqual(l.map((s) => s.nonce), [0x9546a142, 0xffffffff], 'one that was not accepted is not among them'); assert.ok(/^0{11}[0-9a-f]{1,6}$/.test(l[1].h), `a hash that can't be its own: ${l[1].h}`);
    await box.stop(); await box.start(); const back = await its(); assert.deepEqual(back.map((s) => [s.nonce, s.h, s.who]), l.map((s) => [s.nonce, s.h, s.who])); assert.ok(back.every((s, i) => s.at === l[i].at));
    assert.equal((await box.raw('/api/hunt-shares', {}, false)).status, 401, 'like everything else, for those who are let in');
  } finally { await box.close(); }
});

test('saved history, Near Strikes, block effort, best-share trend and the Pulse Best Diff record come back after a restart', async () => {
  const now = Date.now();
  const { days, persist } = savedHistory(now);
  const week = Array.from({ length: 300 }, (_, i) => ({ ts: now - (300 - i) * 60e3, hr: 1.2e12 }));
  // 3.9.53: the best share's and the miners' last day, too. Older points, and what isn't one, are left out
  const best = [[now - 25 * 3600e3, 9], [now - 120e3, 1.1e9], ['x', 1], [now - 60e3, 2.5e9]], workers = [[now - 60e3, 3, 1], [now - 30e3, 3]];
  const box = await install({ persist, hashrate: { savedAt: now - 60e3, week, best, workers } });
  try {
    await box.start();
    let st = await box.state();
    assert.deepEqual(st.shares.bestHistory.slice(0, 2), [{ ts: now - 120e3, best: 1.1e9 }, { ts: now - 60e3, best: 2.5e9 }], 'the best share\'s day');
    assert.deepEqual(st.pool.workersHistory[0], { ts: now - 60e3, workers: 3, users: 1 }, 'and the miners\'');
    assert.equal(st.snapshots.closestCalls.length, 1, 'Near Strikes kept');
    // 3.9.43: by this node's clock all of the epoch's blocks came within a second. The forecast stays within
    // what the network allows, where it said "+60000000%"
    const next = await until('a forecast of the difficulty', async () => (await box.state()).retarget);
    assert.ok(next.difficultyChange <= 300 && next.difficultyChange >= -75 && next.remainingTime > 0, JSON.stringify(next).slice(0, 160));
    assert.equal(st.snapshots.closestCalls[0].ts, persist.snapshots.closestCalls[0].ts, 'with when it was struck');
    assert.deepEqual(st.snapshots.blockEffort.map((e) => e.effortPct), [42.5], 'block effort kept');
    assert.ok(st.snapshots.bestTrend.length >= 2, 'the best-share trend kept');
    assert.ok(st.hashrate.history.length >= 300, `the hashrate chart's saved points are back (${st.hashrate.history.length})`);
    assert.deepEqual(st.bestDiffPulse, persist.bestDiffPulse, 'the Pulse Best Diff record, with when it was struck');
    if (st.yearReview) {                     // December 15th to January 16th
      const mine = days.filter((d) => d.startsWith(String(st.yearReview.year)));
      assert.ok(st.yearReview.daysMined >= mine.length, `the Year in Review keeps its days (${st.yearReview.daysMined} of ${mine.length})`);
    }
    // today's snapshot, under today's date, kept current
    await until('today\'s snapshot is saved', () => {
      const d = box.persisted().snapshots.daily.map((s) => s.date);
      return d.includes(utcDay(Date.now())) && days.every((x) => d.includes(x)) ? d : null;
    }, 15000);

    // a new best share, then a restart: the record is the new one, with its time
    box.shares(1, 7.5e9);
    await until('the new best share reaches the Pulse record', async () => ((await box.state()).bestDiffPulse || {}).d === 7.5e9);
    const struck = (await box.state()).bestDiffPulse.ts;
    await box.stop();
    const saved = box.persisted();
    assert.deepEqual(saved.bestDiffPulse, { d: 7.5e9, ts: struck, who: RIG }, 'saved when the API stops');
    assert.ok(fs.existsSync(path.join(box.cfg, 'hashrate.json')), 'the hashrate history is saved when the API stops');
    const kept = JSON.parse(fs.readFileSync(path.join(box.cfg, 'hashrate.json'), 'utf8'));
    assert.deepEqual([kept.best[1], kept.workers[0]], [best[3], workers[0]], 'the other two charts with it');
    assert.ok(kept.best.length >= 3 && kept.best.length < 6, `with what came since (${kept.best.length})`);

    await box.start();
    st = await box.state();
    assert.deepEqual(st.bestDiffPulse, { d: 7.5e9, ts: struck, who: RIG }, 'the record after the restart');
    assert.equal(st.snapshots.closestCalls.length, 1, 'Near Strikes after a second restart');
    assert.ok(st.hashrate.history.length >= 301, 'the chart keeps its points through the second restart');
    assert.ok(st.shares.bestHistory.length >= kept.best.length && st.pool.workersHistory.length >= kept.workers.length, 'all three do');
    await until('the snapshots are saved again', () => {
      const d = box.persisted().snapshots.daily.map((s) => s.date);
      return days.every((x) => d.includes(x)) && d.includes(utcDay(Date.now()));
    }, 15000);
    // a new start for the best share is one in the file, too: its line isn't back with the next restart
    await box.post('/api/reset-best-diff');
    await until('the old line is out of the file', () => JSON.parse(fs.readFileSync(path.join(box.cfg, 'hashrate.json'), 'utf8')).best.length < 2);
    assert.ok(JSON.parse(fs.readFileSync(path.join(box.cfg, 'hashrate.json'), 'utf8')).week.length >= 300, 'the hashrate stays');
  } finally {
    await box.close();
  }
});

// 3.9.51: the trophy room (api/src/trophies.js) and the luck of the week (week-luck.js)
test('the trophies and the week\'s luck: what was there says nothing, a new one is told once, and a restart keeps them', async () => {
  const now = Date.now(), { persist } = savedHistory(now), it = await install({ persist }), env = { SETTLE_MS: '1500' }, said = () => it.output.join('').split('\n').filter((l) => l.includes('[trophies] new:'));
  try {
    await it.start(env);
    const t0 = (await until('the first look', async () => { const s = await it.state(); return s.trophies && s; })).trophies;
    assert.deepEqual(Object.keys(t0.got).sort(), ['block', 'bronze', 'pick']); assert.ok(Object.values(t0.got).every((g) => g.early)); assert.deepEqual(said(), []);
    assert.equal(t0.got.pick.at, now - 30 * 86400e3); assert.equal(t0.got.block.n, 1); assert.equal(t0.now.best, 2.5e9);
    it.shares(3, 12e9);
    const s1 = await until('a new trophy', async () => { const s = await it.state(); return s.trophies.got.silver && s.weekLuck && s.weekLuck.best > 0 && s; }, 40000);
    assert.equal(s1.trophies.got.silver.early, undefined); assert.equal(s1.trophies.got.silver.who, RIG); assert.equal(said().length, 1); assert.match(said()[0], /new: silver$/);
    assert.equal(s1.weekLuck.best, 12e9); assert.equal(s1.weekLuck.luck, 4e5); assert.ok(s1.weekLuck.h >= 1);
    await it.stop(); await it.start(env);
    const s2 = await until('they are back', async () => { const s = await it.state(); return s.trophies && s.weekLuck && s; });
    assert.deepEqual(s2.trophies.got, s1.trophies.got); assert.equal(s2.weekLuck.best, 12e9); assert.equal(s2.weekLuck.luck, 4e5, 'nothing counted twice');
    await sleep(4000); assert.deepEqual(said(), [], 'nothing is told again'); assert.deepEqual((await it.state()).trophies.got, s1.trophies.got);
  } finally { await it.close(); }
});

test('a block ckpool found while the API was stopped shows when it starts, once; so does a lost one', async () => {
  const box = await install();
  try {
    await box.start();
    await sleep(2500);                       // it notes where the log ends
    await box.stop();

    // found while the API was down (an update, a crash)
    const t = Date.now() - 1500;
    box.log(t, 'Possible block solve diff 130000000000000.000000 !');
    box.log(t + 3, 'Submitting block data!');
    box.log(t + 40, 'BLOCK ACCEPTED!');
    box.log(t + 41, `Solved and confirmed block ${HEIGHT + 1} by ${RIG} on SV1`);
    box.log(t + 41, 'Block solved after 123456789 shares at 98.7% diff');
    await box.start();
    const blk = await until('the block is recorded', async () => (await box.state()).blocks.find((b) => b.height === HEIGHT + 1));
    assert.equal(blk.hash, hashAt(HEIGHT + 1), 'its hash, from the node');
    assert.equal(blk.finder, RIG, 'who found it');
    assert.ok(Math.abs(blk.timestamp - (t + 41)) < 1500, `found when ckpool logged it, not when the API read it (${blk.timestamp - (t + 41)} ms)`);
    assert.equal(blk.effortSource, 'ckpool', 'ckpool\'s effort');
    await box.stop();

    // read again after another restart: still one block; and one lost meanwhile
    const t2 = Date.now() - 1000;
    box.log(t2, 'Possible block solve diff 140000000000000.000000 !');
    box.log(t2 + 30, 'SUBMIT BLOCK RETURNED: high-hash');
    box.log(t2 + 31, `Submitted, but had block ${HEIGHT + 2} rejected`);
    await box.start();
    await until('the lost block', async () => ((await box.state()).blockIssues || []).some((i) => i.height === HEIGHT + 2));
    await sleep(3000);
    let st = await box.state();
    assert.equal(st.blocks.filter((b) => b.height === HEIGHT + 1).length, 1, 'the block once');
    assert.equal(st.blockIssues.filter((i) => i.height === HEIGHT + 2).length, 1, 'the lost block once');
    await box.stop();
    await box.start();
    await sleep(3000);
    st = await box.state();
    assert.equal(st.blocks.filter((b) => b.height === HEIGHT + 1).length, 1, 'still once after another restart');
    assert.equal(st.blockIssues.filter((i) => i.height === HEIGHT + 2).length, 1, 'the lost block still once');
  } finally {
    await box.close();
  }
});

// 3.9.43: Settings -> Main -> Backup & Migrate, the way the store's news tells people to move from the
// community app to the App Store's. The import wrote the files, and the restart it asks for wrote what
// the process still knew over them: blocks, near strikes, the record, the days and the counts were gone.
test('a backup brought to another install is there after the restart it asks for', async () => {
  const now = Date.now(), { days, persist } = savedHistory(now);
  const from = await install({ persist }), to = await install();
  try {
    await from.start();
    from.shares(40);
    await until('40 shares counted', async () => (await from.state()).shares.acceptedCount === 40);
    await from.stop();                       // saved
    await from.start();
    const a = await from.state(), backup = await from.get('/api/backup/export');
    assert.equal(backup.schema, 1);

    await to.start();
    to.shares(7);
    await until('the new install counts its own', async () => (await to.state()).shares.acceptedCount === 7);
    assert.deepEqual(await to.post('/api/backup/import', backup), { ok: true, restartRequired: true });
    to.shares(3);                            // it mines on until the restart
    await to.post('/api/config', { privateMode: true });
    await sleep(3000);
    await to.stop();
    await to.start();
    const b = await until('the shares since the import count too', async () => { const s = await to.state(); return s.shares.acceptedCount === 43 && s; });
    assert.deepEqual(b.blocks.map((x) => x.height), a.blocks.map((x) => x.height), 'the found blocks');
    assert.deepEqual(b.snapshots.closestCalls.map((c) => [c.workerName, c.diff, c.ts]), a.snapshots.closestCalls.map((c) => [c.workerName, c.diff, c.ts]), 'Near Strikes');
    assert.deepEqual(b.snapshots.blockEffort.map((e) => e.effortPct), [42.5], 'block effort');
    assert.deepEqual(b.bestDiffPulse, a.bestDiffPulse, 'the Pulse Best Diff record');
    assert.equal(b.shareStatsStartedAt, a.shareStatsStartedAt, 'counting since');
    assert.ok(days.every((d) => to.persisted().snapshots.daily.some((x) => x.date === d)), 'the days');
    assert.equal((await to.get('/api/config')).payoutAddress, ADDR);
    // and it saves again, as always
    to.shares(5);
    await until('new shares', async () => (await to.state()).shares.acceptedCount === 48);
    await to.stop();
    await to.start();
    await sleep(2500);
    assert.equal((await to.state()).shares.acceptedCount, 48, 'after another restart');
  } finally {
    await from.close();
    await to.close();
  }
});

test('a backup with a long history in it, far over what any other request may carry, is loaded', async () => {
  const now = Date.now(), { persist } = savedHistory(now), from = await install({ persist }), to = await install();
  try {
    await from.start();
    const backup = await from.get('/api/backup/export');
    backup.files.persist.statusHistories = Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`${ADDR}.old${i}`, Array.from({ length: 96 }, () => 'online')]));
    const mb = JSON.stringify(backup).length / 1e6; assert.ok(mb > 0.3 && mb < 8, mb + ' MB');
    await to.start();
    assert.deepEqual(await to.post('/api/backup/import', backup), { ok: true, restartRequired: true }, mb.toFixed(1) + ' MB');
    await to.stop();
    await to.start();
    assert.deepEqual((await to.state()).blocks.map((x) => x.height), [HEIGHT - 50]);
    // every other request stays small
    assert.equal((await to.raw('/api/config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ x: 'y'.repeat(70000) }) })).status, 413);
  } finally {
    await from.close();
    await to.close();
  }
});

test('a backup nobody restarts for is loaded all the same: the API ends by itself, for Docker to start it again', async () => {
  const from = await install({ persist: savedHistory(Date.now()).persist }), to = await install();
  try {
    await from.start();
    const backup = await from.get('/api/backup/export'), blocks = (await from.state()).blocks.map((x) => x.height);
    await to.start({ LS_RESTORE_RESTART_MS: '1500' });
    assert.deepEqual(await to.post('/api/backup/import', backup), { ok: true, restartRequired: true });
    assert.equal(await to.ends(), 1, 'an exit code that restart: on-failure acts on');
    await to.start();
    assert.deepEqual((await to.state()).blocks.map((x) => x.height), blocks);
  } finally {
    await from.close();
    await to.close();
  }
});

test('Reset share stats, then a restart: the shares from before the reset are not counted again', async () => {
  const box = await install();
  try {
    box.shares(50);
    await box.start();
    await until('50 shares counted', async () => (await box.state()).shares.acceptedCount === 50);
    const r = await box.post('/api/reset-share-stats');
    assert.equal(r.ok, true);
    assert.equal((await box.state()).shares.acceptedCount, 0);
    await box.stop();                        // an update right after
    await box.start();
    await sleep(5000);                       // two reads of the share logs
    assert.equal((await box.state()).shares.acceptedCount, 0, 'still zero');
    box.shares(3);
    await until('only the new shares count', async () => (await box.state()).shares.acceptedCount === 3);
  } finally {
    await box.close();
  }
});

// LS_TEST_FAULT_FLAG: while that file exists, every write to persist.json (or
// a file beside it named after it) puts down half its bytes and fails with
// ENOSPC, as a full disk does. Loaded with --require, before the server.
const FAULT = `
const fs = require('fs');
const flag = process.env.LS_TEST_FAULT_FLAG;
const on = () => { try { return fs.existsSync(flag); } catch (_) { return false; } };
const hit = (p) => String(p && p.toString ? p.toString() : p).includes('persist.json');
const full = () => Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC', errno: -28, syscall: 'write' });
const writeFile = fs.writeFile;
fs.writeFile = function (file, data, ...rest) {
  const cb = rest[rest.length - 1];
  if (hit(file) && on() && typeof cb === 'function') {
    const s = String(data);
    return writeFile.call(fs, file, s.slice(0, Math.floor(s.length / 2)), () => cb(full()));
  }
  return writeFile.call(fs, file, data, ...rest);
};
const open = fs.promises.open;
fs.promises.open = async function (p, ...rest) {
  const fh = await open.call(fs.promises, p, ...rest);
  if (hit(p) && on()) {
    const w = fh.writeFile.bind(fh);
    fh.writeFile = async (data, ...r) => { const s = String(data); await w(s.slice(0, Math.floor(s.length / 2)), ...r); throw full(); };
  }
  return fh;
};
`;

test('a save cut short by a full disk leaves persist.json as it was', async () => {
  const now = Date.now();
  const { persist } = savedHistory(now);
  const box = await install({ persist });
  const fault = path.join(os.tmpdir(), `ls-restart-fault-${process.pid}.js`);
  const flag = path.join(box.cfg, '.disk-full');
  fs.writeFileSync(fault, FAULT);
  const env = { NODE_OPTIONS: `--require ${fault}`, LS_TEST_FAULT_FLAG: flag };
  try {
    await box.start(env);
    assert.equal((await box.state()).blocks.length, 1);
    fs.writeFileSync(flag, '');              // the disk fills up
    await box.stop();                        // and the API saves as it stops
    fs.rmSync(flag);                         // space is freed
    assert.doesNotThrow(() => box.persisted(), 'persist.json can still be read');
    await box.start(env);
    const st = await box.state();
    assert.deepEqual(st.blocks.map((b) => b.height), [HEIGHT - 50], 'the found block is still there');
    assert.equal(st.snapshots.blockEffort.length, 1, 'and the history');
    assert.deepEqual(st.bestDiffPulse, persist.bestDiffPulse, 'and the Pulse record');
    // the API may be saving at this very moment, by way of one: gone within a few seconds is not left behind
    const left = () => fs.readdirSync(box.cfg).filter((f) => f.endsWith('.tmp'));
    for (const end = Date.now() + 5000; left().length && Date.now() < end;) await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(left(), [], 'no temporary file left behind');
  } finally {
    await box.close();
    fs.rmSync(fault, { force: true });
  }
});

test('ckpool.conf keeps its 640 mode when the API writes the payout address into it', async () => {
  const box = await install({ conf: { btcaddress: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', sv2url: ['0.0.0.0:3336'], _lonestrike_tpl_version: 3 } });
  try {
    await box.start();
    const file = path.join(box.ck, 'ckpool.conf');
    await until('the address is written', () => JSON.parse(fs.readFileSync(file, 'utf8')).btcaddress === ADDR);
    const conf = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(conf.sv2url, ['0.0.0.0:3336'], 'keys the API does not own are kept');
    assert.equal(fs.statSync(file).mode & 0o777, 0o640, 'still readable only by its owner and group: it holds the RPC password');
  } finally {
    await box.close();
  }
});

test('a stopped engine\'s last hashrate is not shown as current; it is again once the engine writes its status', async () => {
  const box = await install();
  const status = path.join(box.logs, 'pool', 'pool.status');
  const user = path.join(box.logs, 'users', ADDR);
  const old = new Date(Date.now() - 10 * 60e3);
  fs.utimesSync(status, old, old);           // ckpool rewrites it every minute: this one stopped 10 minutes ago
  fs.utimesSync(user, old, old);
  try {
    await box.start();
    await sleep(2500);
    let st = await box.state();
    assert.equal(st.hashrate.current, 0, 'no hashrate from a stopped engine');
    assert.equal(st.pool.hashrateWindows.hr1h, 0, 'nor in its windows');
    assert.equal(st.pool.stale, true, 'the API says the engine is not updating');
    assert.equal(st.pool.workers, 0, 'nothing is connected to it');
    const w = st.workers.find((x) => x.name === RIG);
    assert.ok(w, 'its worker is still listed');
    assert.equal(w.hashrate, 0, 'without a hashrate');
    // the engine starts again and writes its files
    const now = new Date();
    fs.utimesSync(status, now, now);
    fs.utimesSync(user, now, now);
    await until('its hashrate is back', async () => (await box.state()).hashrate.current === 1.2e12);
    st = await box.state();
    assert.equal(st.pool.stale, false);
    assert.equal(st.workers.find((x) => x.name === RIG).hashrate, 1.2e12);
  } finally {
    await box.close();
  }
});

// 3.9.54 (retarget.js): on December 27th, 74 blocks after a change of -5.94%. LoneStrike said +12.67%, mempool.space
// and the pools that show its number +0.69%
test('the forecast of the difficulty counts the blocks before the last change, too, as mempool.space\'s', async () => {
  const box = await install(), now = Math.floor(Date.now() / 1000), start = 981792, began = now - 39397;
  box.node.tip = start + 74;
  box.node.header = (h) => (h >= start ? { time: began + (h - start) * 532, difficulty: 126.67e12 } : { time: Math.round(began - (start - h) * 646.6), difficulty: h >= start - 2016 ? 134.67e12 : 145e12 });
  try {
    await box.start();
    const f = await until('a forecast', async () => (await box.state()).retarget);
    assert.ok(Math.abs(f.difficultyChange - 0.69) < 0.1, `${f.difficultyChange}`);
    assert.equal(f.remainingBlocks, 1942);
    assert.ok(Math.abs(f.prevDifficultyChange + 5.94) < 0.01, `the last one: ${f.prevDifficultyChange}`);
    assert.ok(Math.abs(f.remainingTime / (1942 * 597e3) - 1) < 0.01, `in ${f.remainingTime / 86400e3} days`);
    assert.ok(!Object.keys(await box.state()).some((k) => /retargetFrom/.test(k)));
  } finally {
    await box.close();
  }
});

// 3.9.45 (odds.js): not the node's own estimate over 120 blocks, which luck moves by 9%, and the odds with it
test('the network\'s hashrate is a week\'s, as on mempool.space, with a day\'s beside it; the odds are the difficulty\'s', async () => {
  const box = await install();
  const seen = () => until('the node and the pool were read', async () => { const s = await box.state(); return s.network.hashrate > 0 && s.hashrate.current > 0 ? s : null; });
  const said = (s) => [s.network.hashrate, s.network.hashrateOver, s.network.hashrateWeek, s.network.hashrateDay];
  try {
    box.node.over = { 1008: 8.41e20, 144: 8.34e20 };
    await box.start();
    let st = await seen();
    assert.deepEqual(said(st), [8.41e20, 'week', 8.41e20, 8.34e20]);
    assert.equal(st.hashrate.steady, 1.2e12, 'the hashrate the odds are for');
    const days = 1.2e14 * 2 ** 32 / 1.2e12 / 86400;
    assert.ok(Math.abs(st.odds.expectedDays / days - 1) < 1e-9, `${st.odds.expectedDays} days, not ${days}`);
    await box.stop();

    // half of the network went dark: the last day's says so first, beside it (3.9.54; it used to take its place)
    box.node.over = { 1008: 7.9e20, 144: 4.6e20 };
    await box.start();
    st = await seen();
    assert.deepEqual(said(st), [7.9e20, 'week', 7.9e20, 4.6e20]);
    assert.ok(Math.abs(st.odds.expectedDays / days - 1) < 1e-9, 'and the odds stay what the difficulty makes them');
    await box.stop();

    // a node that doesn't know the call: its own estimate, and nothing said about how long it is over
    box.node.over = null;
    await box.start();
    st = await seen();
    assert.deepEqual(said(st), [9e20, null, 9e20, 9e20]);
    assert.ok(Math.abs(st.odds.expectedDays / days - 1) < 1e-9);
  } finally { await box.close(); }
});

test('a photo of a miner: kept over a restart, taken along in a backup, and gone with the last miner that shows it', async () => {
  const pic = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(90 * 1024, 7)]), other = `${ADDR}.rig2`;       // more than any other request may carry
  const from = await install(), to = await install(), at = (box) => path.join(box.cfg, 'miner-photos'), there = (box) => (fs.existsSync(at(box)) ? fs.readdirSync(at(box)) : []);
  const send = (box, body, type = 'image/jpeg', q = `?miner=${encodeURIComponent(RIG)}`, withKey = true) => box.raw('/api/miner-photos' + q, { method: 'POST', headers: { 'content-type': type }, body }, withKey);
  try {
    await from.start();
    // refused: without the key, what is no picture, one too large, and one for no miner
    assert.equal((await send(from, pic, 'image/jpeg', undefined, false)).status, 401);
    assert.equal((await send(from, Buffer.from('<svg onload=alert(1)>'.padEnd(300)))).status, 400); assert.equal((await send(from, Buffer.from('{}'), 'application/json')).status, 400);
    assert.equal((await send(from, Buffer.concat([pic, Buffer.alloc(500 * 1024)]))).status, 413); assert.equal((await send(from, pic, 'image/jpeg', '')).status, 400);
    assert.deepEqual(there(from), []);
    const { ok, id } = await (await send(from, pic)).json(); assert.ok(ok); assert.match(id, /^photo-[0-9a-f]{16}$/);
    assert.deepEqual((await from.state()).minerPhotos, { [RIG]: id });
    await from.post('/api/config', { minerPhotos: { [other]: id, [`${ADDR}.rig3`]: 'photo-0000000000000000' } });
    await from.stop();
    await from.start();
    assert.deepEqual((await from.state()).minerPhotos, { [RIG]: id, [other]: id }, 'after a restart');
    const r = await from.raw('/api/miner-photos/' + id); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.match(r.headers.get('cache-control'), /private.*immutable/); assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(Buffer.from(await r.arrayBuffer()).equals(pic)); assert.equal((await from.raw('/api/miner-photos/' + id, {}, false)).status, 401); assert.equal((await from.raw('/api/miner-photos/photo-0000000000000000')).status, 404);
    // to another install, with everything else
    const backup = await from.get('/api/backup/export'); assert.deepEqual(Object.keys(backup.files.photos), [id]);
    await to.start();
    await send(to, Buffer.concat([pic, Buffer.from('its own')])); assert.equal(there(to).length, 1);
    assert.deepEqual(await to.post('/api/backup/import', backup), { ok: true, restartRequired: true });
    await to.stop();
    await to.start();
    assert.deepEqual((await to.state()).minerPhotos, { [RIG]: id, [other]: id }); assert.deepEqual(there(to), [id + '.jpg']);
    assert.ok(Buffer.from(await (await to.raw('/api/miner-photos/' + id)).arrayBuffer()).equals(pic));
    // the last miner that shows it lets go of it
    await to.post('/api/config', { minerPhotos: { [RIG]: null } }); assert.equal(there(to).length, 1);
    await to.post('/api/config', { minerPhotos: { [other]: null } }); assert.deepEqual([there(to), (await to.state()).minerPhotos], [[], {}]);
  } finally {
    await from.close();
    await to.close();
  }
});
