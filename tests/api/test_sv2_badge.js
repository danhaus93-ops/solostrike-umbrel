// Tests for the 3.8.1 SV2 badge: the dashboard API tags each worker with the
// protocol its latest share came in over, read from the engine's share log.
//
//   cd danhaus93-solostrike/api && npm ci && node --test ../../tests/api/test_sv2_badge.js
//
// The share watcher runs its own timers, so it runs in a child process that
// prints the counters it built and exits.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');

function countersFor(lines) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-badge-'));
  const logs = path.join(root, 'logs');
  const cfg = path.join(root, 'config');
  fs.mkdirSync(path.join(logs, '000ef0ea'), { recursive: true });
  fs.mkdirSync(cfg);
  fs.writeFileSync(path.join(logs, '000ef0ea', '00000000000001a2.sharelog'),
    lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  const script = `
    const { startShareWatcher } = require(${JSON.stringify(path.join(API, 'src', 'share-watcher.js'))});
    const state = {};
    startShareWatcher({ state, logDir: ${JSON.stringify(logs)}, savePersist: () => {}, broadcast: () => {} });
    setTimeout(() => { console.log('RESULT ' + JSON.stringify(state.shareCounters)); process.exit(0); }, 3500);`;
  const r = spawnSync(process.execPath, ['-e', script],
    { env: { ...process.env, CONFIG_DIR: cfg }, encoding: 'utf8', timeout: 30000 });
  const line = (r.stdout || '').split('\n').find((l) => l.startsWith('RESULT '));
  assert.ok(line, `share watcher printed no result: ${r.stdout}\n${r.stderr}`);
  return JSON.parse(line.slice(7));
}

const share = (workername, createcode, port, extra = {}) => ({
  workinfoid: 418, clientid: 7, enonce1: '50ee166b', nonce2: '0000000000000001', nonce: 'aa71a105',
  ntime: '6916f29c', diff: 11642, sdiff: 23000, hash: '00'.repeat(32), result: true, error: 'Valid',
  createdate: `${Math.floor(Date.now() / 1000)},0`, createby: 'code', createcode,
  createinet: `0.0.0.0:${port}`, workername, username: 'bc1qtest', address: '192.168.50.95', agent: '',
  ...extra,
});

test('SV2 badge: workers are tagged with the protocol of their latest share', () => {
  const c = countersFor([
    share('bc1qtest.nerd1', 'stratifier_sv2_submit_share', 3336),
    share('bc1qtest.bitaxe', 'parse_submit', 3334),
    // a miner that falls back from SV2 to V1 under the same worker name
    share('bc1qtest.flip', 'stratifier_sv2_submit_share', 3336),
    share('bc1qtest.flip', 'parse_submit', 3333),
    // engines older than the share-log createcode leave the tag unset
    { ...share('bc1qtest.old', 'parse_submit', 3333), createcode: undefined },
    // a rejected SV2 share still says how the miner connects
    share('bc1qtest.rej', 'stratifier_sv2_submit_share', 3336, { result: false, error: 'Stale' }),
  ]);
  assert.equal(c['bc1qtest.nerd1'].protocol, 'sv2');
  assert.equal(c['bc1qtest.nerd1'].port, 3336);
  assert.equal(c['bc1qtest.nerd1'].accepted, 1);
  assert.equal(c['bc1qtest.bitaxe'].protocol, 'sv1');
  assert.equal(c['bc1qtest.flip'].protocol, 'sv1');
  assert.equal(c['bc1qtest.flip'].accepted, 2);
  assert.equal(c['bc1qtest.old'].protocol, undefined);
  assert.equal(c['bc1qtest.rej'].protocol, 'sv2');
  assert.equal(c['bc1qtest.rej'].stale, 1);
});

// 3.8.3: the miner panel's shares/min divides the hashrate by the current
// share difficulty, so the counters carry the latest accepted share's diff.
test('shares/min: counters keep the difficulty of the latest accepted share', () => {
  const c = countersFor([
    share('bc1qtest.nerd1', 'stratifier_sv2_submit_share', 3336, { diff: 4200 }),
    share('bc1qtest.nerd1', 'stratifier_sv2_submit_share', 3336, { diff: 4545 }),
    // a reject does not move it
    share('bc1qtest.nerd1', 'stratifier_sv2_submit_share', 3336, { diff: 9000, result: false, error: 'Above target' }),
  ]);
  assert.equal(c['bc1qtest.nerd1'].lastDiff, 4545);
  assert.equal(c['bc1qtest.nerd1'].accepted, 2);
});
