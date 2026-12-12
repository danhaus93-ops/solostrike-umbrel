// Tests for rentals on the API side (api/src/rental.js): the share watcher
// keeps a rental's per-share history for the Strike Force card's histogram,
// and since 3.8.8 that includes a rental on Stratum V2.
//
//   cd danhaus93-solostrike/api && npm ci && node --test ../../tests/api/test_rental.js
//
// The share watcher runs its own timers, so it runs in a child process that
// prints the counters it built and exits (as in test_sv2_badge.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const APP = path.join(__dirname, '..', '..', 'danhaus93-solostrike');
const API = path.join(APP, 'api');
const { isRental } = require(path.join(API, 'src', 'rental.js'));

function countersFor(lines, workers) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-rental-'));
  const logs = path.join(root, 'logs');
  const cfg = path.join(root, 'config');
  fs.mkdirSync(path.join(logs, '000ef0ea'), { recursive: true });
  fs.mkdirSync(cfg);
  fs.writeFileSync(path.join(logs, '000ef0ea', '00000000000001a2.sharelog'),
    lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  const script = `
    const { startShareWatcher } = require(${JSON.stringify(path.join(API, 'src', 'share-watcher.js'))});
    const state = { workers: ${JSON.stringify(workers)} };
    startShareWatcher({ state, logDir: ${JSON.stringify(logs)}, savePersist: () => {}, broadcast: () => {} });
    setTimeout(() => { console.log('RESULT ' + JSON.stringify(state.shareCounters)); process.exit(0); }, 3500);`;
  const r = spawnSync(process.execPath, ['-e', script],
    { env: { ...process.env, CONFIG_DIR: cfg }, encoding: 'utf8', timeout: 30000 });
  const line = (r.stdout || '').split('\n').find((l) => l.startsWith('RESULT '));
  assert.ok(line, `share watcher printed no result: ${r.stdout}\n${r.stderr}`);
  return JSON.parse(line.slice(7));
}

const V1 = 'parse_submit';
const SV2 = 'stratifier_sv2_submit_share';
const share = (workername, createcode, port, sdiff) => ({
  workinfoid: 418, clientid: 7, enonce1: '50ee166b', nonce2: '0000000000000001', nonce: 'aa71a105',
  ntime: '6916f29c', diff: 11642, sdiff, hash: '00'.repeat(32), result: true, error: 'Valid',
  createdate: `${Math.floor(Date.now() / 1000)},0`, createby: 'code', createcode,
  createinet: `0.0.0.0:${port}`, workername, username: 'bc1qtest', address: '192.168.50.95', agent: '',
});

test('share history: kept for V1 and SV2 rentals, not for owned miners', () => {
  const c = countersFor([
    share('bc1qtest.nh', V1, 4334, 23000),
    share('bc1qtest.nh', V1, 4334, 41000),
    share('bc1qtest.bitaxe', V1, 3333, 23000),
    share('bc1qtest.braiins', SV2, 3336, 52000),
    share('bc1qtest.big', SV2, 3336, 61000),
    share('bc1qtest.nerd', SV2, 3336, 70000),
  ], {
    // hashrates as the API holds them (H/s): a rental bought at 2 PH/s with
    // a plain worker name, and a home NerdQAxe
    'bc1qtest.big': { name: 'bc1qtest.big', hashrate: 2e15 },
    'bc1qtest.nerd': { name: 'bc1qtest.nerd', hashrate: 5e12 },
  });
  assert.deepEqual(c['bc1qtest.nh'].recentSdiffs, [23000, 41000]);
  assert.deepEqual(c['bc1qtest.bitaxe'].recentSdiffs, []);
  assert.deepEqual(c['bc1qtest.braiins'].recentSdiffs, [52000]);
  assert.deepEqual(c['bc1qtest.big'].recentSdiffs, [61000]);
  assert.deepEqual(c['bc1qtest.nerd'].recentSdiffs, []);
});

test('the API and the dashboard agree on which workers are rentals', async () => {
  const { isRentalWorker } = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'rental.js')).href);
  const cases = [
    ['bc1qtest.nh', 4334, 'sv1', 0], ['bc1qtest', 4334, undefined, 0],
    ['bc1qtest.bitaxe', 3333, 'sv1', 1.3e12], ['bc1qtest.braiins', 3334, 'sv1', 5e15],
    ['bc1qtest.braiins', 3336, 'sv2', 0], ['bc1qtest.HashPower', 3336, 'sv2', 0],
    ['bc1qtest.rental', 3336, 'sv2', 0], ['bc1qtest.x', 3336, 'sv2', 1e15],
    ['bc1qtest.x', 3336, 'sv2', 999e12], ['bc1qtest.x', 3336, 'sv2', undefined],
    ['bc1qtest.x', null, 'sv2', 0], ['bc1qtest.x', null, null, 2e15],
  ];
  for (const [name, port, protocol, hashrate] of cases) {
    const api = isRental({ port, protocol, name, hashrate });
    const ui = isRentalWorker({ name, status: 'online', hashrate, shareEvents: { port, protocol } });
    assert.equal(ui, api, JSON.stringify({ name, port, protocol, hashrate }));
  }
});

test('miner detection labels the same rental names', () => {
  const { RENTAL_NAME } = require(path.join(API, 'src', 'rental.js'));
  const src = fs.readFileSync(path.join(API, 'src', 'miner-detect.js'), 'utf8');
  assert.match(src, /match: RENTAL_NAME,\s+type: 'Braiins Rental'/);
  assert.equal(RENTAL_NAME.test('bc1qtest.braiins'), true);
  assert.equal(RENTAL_NAME.test('bc1qtest.bitaxe'), false);
});
