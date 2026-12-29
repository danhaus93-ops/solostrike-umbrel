// LoneStrike's hashrate rentals (3.9.32), for the "Strike Gold" card: which
// workers are one, on which port and protocol, and what the card is told about
// it, from the real share watcher's lines to a block found ten minutes in and an
// update of the app. The rules both apps share are in test_cash_rentals.js.
//
//   cd danhaus93-solostrike/api && npm ci && node --test ../../tests/api/test_rental.js
//
// The share watcher runs its own timers, so it runs in a child process that
// prints what it built and exits (as in test_sv2_badge.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const { createRentals, kindByName, RENTAL_NAME } = require(path.join(API, 'src', 'rentals.js'));

const ADDR = 'bc1qtestaddress', V1 = 'parse_submit', SV2 = 'stratifier_sv2_submit_share';
const T0 = Date.UTC(2026, 11, 22, 12, 0, 0), MIN = 60e3, PH = 1e15, NET = 134.68e12;
const tmp = (n) => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ls-rental-')), n);
const line = (workername, createcode, port, sdiff, { agent = '', at = Date.now(), diff = 500000, ok = true } = {}) => ({
  workinfoid: 418, clientid: 7, enonce1: '50ee166b', nonce2: '0000000000000001', nonce: 'aa71a105',
  ntime: '6916f29c', diff, sdiff, hash: '00'.repeat(32), result: ok, error: ok ? 'Valid' : 'Stale',
  createdate: `${Math.floor(at / 1000)},${(at % 1000) * 1e6}`, createby: 'code', createcode,
  createinet: `0.0.0.0:${port}`, workername, username: ADDR, address: '192.168.50.95', agent,
});

// The share watcher and the rentals as server.js puts them together
function watched(lines, workers, persist = null) {
  const cfg = tmp('config'), logs = tmp('logs');
  fs.mkdirSync(path.join(logs, '000ef0ea'), { recursive: true }); fs.mkdirSync(cfg);
  if (persist) fs.writeFileSync(path.join(cfg, 'persist.json'), JSON.stringify(persist));
  fs.writeFileSync(path.join(logs, '000ef0ea', '00000000000001a2.sharelog'), lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  const script = `
    const { startShareWatcher } = require(${JSON.stringify(path.join(API, 'src', 'share-watcher.js'))});
    const rentals = require(${JSON.stringify(path.join(API, 'src', 'rentals.js'))}).createRentals({ highPort: 4000 });
    const state = { workers: ${JSON.stringify(workers)}, hashrate: { current: 2e16 } };
    startShareWatcher({ state, logDir: ${JSON.stringify(logs)}, savePersist: () => {}, broadcast: () => {}, onShare: (w, l) => rentals.share(w, l) });
    setTimeout(() => { console.log('RESULT ' + JSON.stringify({ rentals: rentals.list(state), counters: state.shareCounters })); process.exit(0); }, 3500);`;
  const r = spawnSync(process.execPath, ['-e', script], { env: { ...process.env, CONFIG_DIR: cfg }, encoding: 'utf8', timeout: 30000 });
  const out = (r.stdout || '').split('\n').find((l) => l.startsWith('RESULT '));
  assert.ok(out, `share watcher printed no result: ${r.stdout}\n${r.stderr}`);
  return JSON.parse(out.slice(7));
}

test('from the share log: a rental on any port and either protocol, and no home miner', () => {
  const w = (name, hashrate) => [`${ADDR}.${name}`, { name: `${ADDR}.${name}`, status: 'online', hashrate, hashrate5m: hashrate }];
  const { rentals, counters } = watched([
    line(`${ADDR}.old`, V1, 4334, 623000), line(`${ADDR}.old`, V1, 4334, 41e9),    // the high port, whatever the name
    line(`${ADDR}.bitaxe`, V1, 3333, 23000), line(`${ADDR}.nerd`, SV2, 3336, 70000),
    line(`${ADDR}.braiins`, V1, 3333, 510000), line(`${ADDR}.nicehash`, SV2, 3336, 61000),
    line(`${ADDR}.x`, V1, 3334, 520000, { agent: 'NiceHash/1.0.0' }),
    line(`${ADDR}.farm`, V1, 3333, 530000), line(`${ADDR}.farm`, V1, 3333, 1, { ok: false }),
  ], Object.fromEntries([w('old', 3 * PH), w('bitaxe', 1.2e12), w('nerd', 5e12), w('braiins', 9 * PH), w('nicehash', 2 * PH), w('x', 4e14), w('farm', 1.2 * PH)]));
  assert.deepEqual(rentals.map((r) => [r.name.slice(ADDR.length + 1), r.kind, r.proto, r.accepted, r.rejected]), [
    ['braiins', 'braiins', 'sv1', 1, 0], ['old', 'rental', 'sv1', 2, 0], ['nicehash', 'nicehash', 'sv2', 1, 0],
    ['x', 'nicehash', 'sv1', 1, 0],
  ], 'and not the home farm, though it has 1.2 PH/s');
  assert.deepEqual(rentals[1].vault.top, [41e9, 623000]);
  assert.equal(counters[`${ADDR}.farm`].accepted, 1, 'and every worker is counted as before');
});

test('the list of shares Strike Force kept with the counts goes with the update', () => {
  const { counters } = watched([line(`${ADDR}.braiins`, V1, 3333, 7e5)], {}, {
    shareStatsStartedAt: Date.now() - 1000,
    shareCounters: { [`${ADDR}.braiins`]: { accepted: 9, rejected: 0, stale: 0, sdiffSum: 4.5e6, recentSdiffs: Array(512).fill(1e6), lastShareAt: Date.now() } },
  });
  assert.deepEqual([counters[`${ADDR}.braiins`].accepted, 'recentSdiffs' in counters[`${ADDR}.braiins`]], [10, false]);
});

// ---- the rules, on a clock of their own ----------------------------------------
function setup(file) {
  const clock = { t: T0 }, workers = {};
  const r = createRentals({ file, now: () => clock.t, highPort: 4000 });
  const see = (name, hr) => { workers[`${ADDR}.${name}`] = { name: `${ADDR}.${name}`, status: 'online', hashrate: hr, hashrate5m: hr }; };
  const share = (name, at, sdiff, { port = 3333, code = V1, ...more } = {}) => { clock.t = T0 + at; r.share(`${ADDR}.${name}`, line(`${ADDR}.${name}`, code, port, sdiff, { at: T0 + at, ...more })); };
  return { r, clock, workers, see, share, list: () => r.list({ workers, hashrate: { current: Object.values(workers).reduce((a, w) => a + w.hashrate, 0) } }) };
}

test('moved from V1 to V2 under the same name: one rental, not two', () => {
  const { see, share, list } = setup();
  see('braiins', 10 * PH);
  share('braiins', 0, 7e5); share('braiins', 3000, 9e5, { code: SV2, port: 3336 }); share('braiins', 6000, 8e5); share('braiins', 9000, 8e5, { code: SV2, port: 3336 });
  const l = list();
  assert.deepEqual([l.length, l[0].proto, l[0].accepted, l[0].since], [1, 'sv2', 4, T0]);
});

test('a home miner that is moved off the high port is one no more', () => {
  const { see, share, list } = setup();
  see('s19', 1.4e14); share('s19', 0, 6e5, { port: 4334 }); assert.equal(list().length, 1);
  share('s19', 60e3, 6e5); assert.equal(list().length, 0);
  share('s19', 120e3, 6e5, { port: 4334 }); assert.equal(list()[0].accepted, 1, 'and starts over if it goes back');
});

test('how many shares got how deep: a count for every tenfold', () => {
  const { r, see, share, list } = setup();
  see('braiins', 10 * PH);
  [7.7e6, 9.99e6, 1e7, 3.4e7, 1e8, 6.6e8, 1e9, 48.7e9, 1.9e12].forEach((d, i) => share('braiins', i * 1000, d));
  assert.deepEqual(list()[0].vault.deep, { 6: 2, 7: 2, 8: 2, 9: 1, 10: 1, 12: 1 });
  r.reset('best'); assert.deepEqual(list()[0].vault.deep, {});
});

test('a block ten minutes in: its reward, and the next one starts from nothing', () => {
  const { r, see, share, list } = setup();
  see('braiins', 10 * PH); see('bitaxe', 1.2e12);
  for (let i = 0; i < 200; i++) share('braiins', i * 3000, i === 90 ? 48.7e9 : 2e7);
  share('bitaxe', 9 * MIN, 5000);
  share('braiins', 10 * MIN, 171e12);
  // as block-watcher.js keeps it: the whole worker name, and what the block paid
  const b = { height: 962201, hash: 'ab'.repeat(32), ts: T0 + 10 * MIN + 400, timestamp: T0 + 10 * MIN + 400, finder: `${ADDR}.braiins`, protocol: 'SV1', reward: 3.1584, difficulty: NET };
  r.blocks([b]); r.blocks([b]);
  share('braiins', 10 * MIN + 3000, 3.1e8);
  const x = list()[0];
  assert.deepEqual(x.blocks, [{ height: 962201, ts: b.ts, amount: 3.1584 }]);
  assert.deepEqual([x.vault.top, x.vault.deep, x.vault.since, x.vault.work], [[3.1e8], { 8: 1 }, b.ts, 500000], 'the share that solved it is not a try at the next one');
  assert.deepEqual([x.accepted, x.since], [202, T0], 'the rental goes on counting');
  // a block by someone else, one from yesterday, or one with nobody's name on it
  r.blocks([{ ...b, height: 962202, finder: `${ADDR}.bitaxe` }, { ...b, height: 962100, ts: T0 - 864e5 }, { ...b, height: 962203, finder: null }]);
  assert.equal(list()[0].blocks.length, 1);
  // 3.9.62: the network kept another block in its place (chain-check.js): server.js hands it in like this
  r.blocks([{ height: 962201, state: 'orphaned' }]);
  assert.deepEqual(list()[0].blocks, []);
});

test("Cash's own record gives its reward in satoshis", () => {
  const { r, see, share, list } = setup();
  see('braiins', 10 * PH); share('braiins', 0, 7e5); share('braiins', MIN, 9e11);
  r.blocks([{ height: 942201, worker: 'braiins', time: Math.floor((T0 + MIN) / 1000), reward: 313000000 }], 3.125);
  assert.equal(list()[0].blocks[0].amount, 3.13);
});

test('only rentals are kept on disk, with no more than the card needs', () => {
  const file = tmp('rentals.json'), { r, see, share, list } = setup(file);
  for (let i = 0; i < 20; i++) see('home' + i, 5e12);
  see('braiins', 10 * PH); see('x', 2 * PH);
  for (let i = 0; i < 400; i++) for (let k = 0; k < 20; k++) share('home' + k, i * 3000 + k, 2e4);
  assert.equal(r.save(), false, 'a home fleet alone writes nothing');
  for (let i = 0; i < 400; i++) { share('braiins', 1200e3 + i * 1000, 7e7, { port: 3336, code: SV2 }); share('x', 1200e3 + i * 1000 + 5, 9e7, { port: 4334 }); }
  assert.equal(r.save(), true); assert.equal(r.save(), false, 'nor does nothing new');
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(j.runs.map((s) => s.key.slice(ADDR.length + 1)).sort(), ['braiins', 'x']);
  assert.ok(fs.statSync(file).size < 16000, String(fs.statSync(file).size));
  // and read back after an update
  const b = setup(file); b.clock.t = T0 + 1601e3; assert.equal(b.r.load(), 2); b.see('braiins', 10 * PH); b.see('x', 2 * PH);
  assert.deepEqual(b.list().map((s) => [s.kind, s.proto, s.accepted, s.tries.length, s.vault.deep]), [['braiins', 'sv2', 400, 120, { 7: 400 }], ['rental', 'sv1', 400, 120, { 7: 400 }]]);
  // what 3.9.31 (LoneStrike Cash) saved had every worker in it
  fs.writeFileSync(file, JSON.stringify({ v: 1, runs: [...j.runs, { ...j.runs[0], key: `${ADDR}.home1`, port: undefined }] }));
  const c = setup(file); c.clock.t = T0 + 1601e3; assert.equal(c.r.load(), 2);
});

test('miner detection labels every rental name as rented, by its marketplace', () => {
  const { detectMinerBest } = require(path.join(API, 'src', 'miner-detect.js'));
  for (const [name, type] of [['braiins', 'Braiins Rental'], ['hashpower', 'Braiins Rental'], ['rental', 'Braiins Rental'], ['nicehash', 'NiceHash'], ['mrr', 'MiningRigRentals']]) {
    assert.equal(RENTAL_NAME.test(`${ADDR}.${name}`), true, name);
    const d = detectMinerBest(`${ADDR}.${name}`, '');
    assert.deepEqual([d.type, d.vendor], [type, 'Rented'], name);
  }
  // 3.9.46: .mrr begins other names, too, and such a miner at home got a rental's difficulty and its card
  for (const n of ['bitaxe', 'mybraiins', 'myrental', 'MrRobot', 'mrrabbit2']) { assert.notEqual(detectMinerBest(`${ADDR}.${n}`, '').vendor, 'Rented', n); assert.equal(RENTAL_NAME.test(`${ADDR}.${n}`), false, n); assert.equal(kindByName(`${ADDR}.${n}`), null, n); }
});

test('the engine starts the same names high (lonestrike-ckpool, rental-difficulty.patch)', () => {
  // its list, matched with strcasestr() on the whole worker name
  const tags = ['.braiins', '.hashpower', '.nicehash', '.rental', '.mrr'];
  for (const tag of tags) assert.ok(kindByName(ADDR + tag), tag);
  assert.equal(RENTAL_NAME.source.replace(/[()?:]/g, '').split('|').length, tags.length);
});
