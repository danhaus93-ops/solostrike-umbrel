// Tests for found and lost blocks (api/src/block-watcher.js, 3.9.0).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_block_watcher.js
//
// Until 3.9.0 the watcher took a found block's hash from a "Block hash:" line
// the engine never writes and its height from the last node poll, so a block
// was saved with no hash, maybe the wrong height and no finder. A block the
// node rejected, or that no node answered for, left no trace at all.
//
// Every log line here is made from the engine's own format strings (ckpool
// c6650dd: stratifier.c, bitcoin.c, generator.c), the way ckpool's logmsg
// writes them, so these tests read exactly what the engine writes. The engine
// test checks the same strings are in the engine binary.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const W = require(path.join(API, 'src', 'block-watcher.js'));
const hooks = require(path.join(API, 'src', 'webhooks.js'));
const shares = require(path.join(API, 'src', 'share-watcher.js'));
const { transformState } = require(path.join(API, 'src', 'state-transform.js'));

// ── the engine's format strings, as in its source ─────────────────────────────
const F = {
  possible: 'Possible %sblock solve diff %lf !',
  ntime: 'Not submitting block solve with out of range ntime %u vs workbase %u !',
  submitting: 'Submitting block data!',
  returned: 'SUBMIT BLOCK RETURNED: %s',
  noResponse: '%s:%s Failed to get valid json response to submitblock',
  noAnswer: 'No bitcoind answered block submission, retrying in %d seconds',
  failed: 'FAILED TO SUBMIT BLOCK: no bitcoind answered for %d seconds',
  saved: 'Saved unsubmitted block %d %s to %s',
  forced: 'Hash for forced possibly stale block, height %d confirms block was %s',
  accepted: 'BLOCK ACCEPTED!',
  solved: 'Solved and confirmed block %d by %s%s',
  solvedAnon: 'Solved and confirmed block!',
  user: 'User %s:%s',
  worker: 'Worker %s:%s',
  effort: 'Block solved after %.0lf shares at %.1f%% diff',
  rejected: 'Submitted, but had block %d rejected',
  ipcRejected: 'Mining IPC rejected block %d: %s %s',
  ipcFailed: 'Failed to submit block %d on the mining IPC',
  overRpc: 'Submitting block %d over RPC',
  jdSolved: 'Block %d solved by %s accepted on SV2/JD',
  jdSolvedAnon: 'Block %d solved (SV2/JD) accepted',
  jdHash: 'SV2/JD block hash %s network_diff %.1f',
  jdRejected: 'SV2/JD block submit rejected/error height %d hash %s by %s',
  hashChanged: 'Block hash changed to %s',
};

// printf for the conversions those strings use
function printf(fmt, ...args) {
  let i = 0;
  return fmt.replace(/%(%|\.(\d+)l?f|lf|d|u|s)/g, (m, c, prec) => {
    if (c === '%') return '%';
    const v = args[i++];
    if (c === 'd' || c === 'u') return String(Math.trunc(v));
    if (c === 's') return String(v);
    return Number(v).toFixed(prec !== undefined ? Number(prec) : 6);   // %lf is %.6f
  });
}
// ckpool's logmsg: "[YYYY-MM-DD HH:MM:SS.mmm] message"
const stamp = () => '[2026-12-13 17:05:12.345] ';
const L = (name, ...args) => stamp() + printf(F[name], ...args);

const ADDR = 'bc1qexampleexampleexampleexampleexample0';
const RIG = `${ADDR}.rig1`;
const HASH = '00000000000000000001b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f607';
const HASH2 = '0000000000000000000aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const SIG_HEX = Buffer.from('LoneStrike on Umbrel/').toString('hex');
const T = 1_765_600_000_000;

// A node with one block of ours at 912345.
function fakeNode({ coinbaseScript = `03d9eb0d${SIG_HEX}` } = {}) {
  const calls = [];
  const rpc = async (method, params = []) => {
    calls.push([method, ...params]);
    if (method === 'getblockcount') return 912345;
    if (method === 'getblockhash') return params[0] === 912345 ? HASH : HASH2;
    if (method === 'getblock') return { height: params[0] === HASH ? 912345 : 912346, time: 1765600000, difficulty: 145.09e12, tx: ['cbtx', 'tx2'] };
    if (method === 'getrawtransaction') {
      return { vin: [{ coinbase: coinbaseScript }], vout: [{ value: 3.125 }, { value: 0.04321 }, { value: 0 }] };
    }
    throw new Error(`unexpected ${method}`);
  };
  return { rpc, calls };
}

function rig({ node = fakeNode(), finder = () => null, state = {} } = {}) {
  const st = { blocks: [], blockIssues: [], blockSubmit: null, network: { height: 912340, difficulty: 145.09e12 },
               shares: { accepted: 0 }, mempool: { totalFeesBtc: 0.02 }, snapshots: { blockEffort: [] }, ...state };
  const out = { hooks: [], sent: [], saves: 0, node };
  let t = T;
  out.advance = (ms) => { t += ms; };
  out.tracker = W.createBlockTracker({
    state: st,
    now: () => t,
    sleep: async (ms) => { t += ms; },
    broadcast: (m) => out.sent.push(m),
    fireHooks: (ev, payload) => out.hooks.push([ev, JSON.parse(JSON.stringify(payload))]),
    savePersist: () => { out.saves++; },
    lookupBlock: W.makeLookupBlock(node.rpc, 'LoneStrike on Umbrel/'),
    findFinder: finder,
  });
  out.state = st;
  out.feed = async (...lines) => { for (const l of lines) out.tracker.handleLine(l); await out.tracker.settled(); };
  return out;
}

// ── the lines ─────────────────────────────────────────────────────────────────
test('every block line the engine writes is read', () => {
  const P = W.parseLine;
  assert.deepEqual(P(L('possible', '', 145.1e12)), { type: 'possible', stale: false, diff: 145.1e12 });
  assert.deepEqual(P(L('possible', 'stale share ', 2.5)), { type: 'possible', stale: true, diff: 2.5 });
  assert.deepEqual(P(L('ntime', 1765600000, 1765590000)), { type: 'ntime', ntime: 1765600000, workbaseNtime: 1765590000 });
  assert.deepEqual(P(L('returned', 'inconclusive')), { type: 'returned', reason: 'inconclusive' });
  assert.deepEqual(P(L('noAnswer', 4)), { type: 'noAnswer', retryIn: 4 });
  assert.deepEqual(P(L('failed', 300)), { type: 'failed', secs: 300 });
  assert.deepEqual(P(L('saved', 912345, HASH, `/var/log/ckpool/block-912345-${HASH}.hex`)),
    { type: 'saved', height: 912345, hash: HASH, file: `/var/log/ckpool/block-912345-${HASH}.hex` });
  assert.deepEqual(P(L('forced', 912345, 'REJECTED')), { type: 'forced', height: 912345, accepted: false });
  assert.deepEqual(P(L('accepted')), { type: 'accepted' });
  assert.deepEqual(P(L('solved', 912345, RIG, ' on SV2')), { type: 'solved', height: 912345, worker: RIG, protocol: 'SV2' });
  assert.deepEqual(P(L('solved', 1, RIG, '')), { type: 'solved', height: 1, worker: RIG, protocol: null });
  assert.deepEqual(P(L('solvedAnon')), { type: 'solved', height: null, worker: null, protocol: null });
  assert.deepEqual(P(L('effort', 98765432109876, 68.1)), { type: 'effort', shares: 98765432109876, pct: 68.1 });
  assert.deepEqual(P(L('rejected', 912345)), { type: 'rejected', height: 912345 });
  assert.deepEqual(P(L('ipcRejected', 912345, 'bad-cb-amount', '')), { type: 'ipcRejected', height: 912345, reason: 'bad-cb-amount', debug: '' });
  assert.deepEqual(P(L('ipcFailed', 912345)), { type: 'ipcFailed', height: 912345 });
  assert.deepEqual(P(L('jdSolved', 912345, RIG)), { type: 'jdSolved', height: 912345, worker: RIG });
  assert.deepEqual(P(L('jdSolvedAnon', 912345)), { type: 'jdSolved', height: 912345, worker: null });
  assert.deepEqual(P(L('jdHash', HASH, 145.09e12)), { type: 'jdHash', hash: HASH });
  assert.deepEqual(P(L('jdRejected', 912345, HASH, '(unknown)')), { type: 'jdRejected', height: 912345, hash: HASH, worker: null });
  // lines that look alike but aren't block outcomes
  for (const other of [L('submitting'), L('noResponse', '10.21.21.8', '8332'), L('overRpc', 912345),
    L('user', ADDR, '{}'), L('worker', RIG, '{}'), L('hashChanged', HASH), '', '   ', 'Block hash: ' + HASH]) {
    assert.equal(P(other), null, other);
  }
});

// ── found ─────────────────────────────────────────────────────────────────────
test('a V1 block: real hash, height, finder, protocol, reward and ckpool\'s effort', async () => {
  const r = rig();
  await r.feed(L('possible', '', 145.12e12), L('submitting'), L('accepted'),
               L('solved', 912345, RIG, ' on SV1'), L('user', ADDR, '{}'), L('worker', RIG, '{}'),
               L('effort', 98818765432100, 68.1));
  assert.equal(r.state.blocks.length, 1);
  const b = r.state.blocks[0];
  assert.equal(b.hash, HASH);
  assert.equal(b.height, 912345);
  assert.equal(b.finder, RIG);
  assert.equal(b.protocol, 'SV1');
  assert.equal(b.reward, 3.16821);              // what the coinbase pays, not 3.125 + an estimate
  assert.equal(b.rewardSource, 'coinbase');
  assert.equal(b.verified, true);
  assert.equal(b.ts, b.timestamp);
  assert.equal(b.effortPct, 68.1);
  assert.equal(b.effortSource, 'ckpool');
  assert.equal(b.shareDiff, 145.12e12);
  assert.deepEqual(r.node.calls.map(c => c[0]), ['getblockhash', 'getblock', 'getrawtransaction']);
  assert.deepEqual(r.hooks.map(h => h[0]), ['block_found']);
  assert.equal(r.hooks[0][1].block.hash, HASH);
  assert.equal(r.sent.filter(m => m.type === 'BLOCK_FOUND').length, 1);
  assert.equal(r.state.blockIssues.length, 0);
  assert.equal(r.state.blockEffortHistory[0].effortPct, 68.1);
  assert.ok(r.saves >= 1);
});

test('an SV2 block (standard channel) is the same line with " on SV2"', async () => {
  const r = rig();
  await r.feed(L('possible', '', 146e12), L('accepted'), L('solved', 912345, RIG, ' on SV2'), L('effort', 1e14, 70.0));
  assert.equal(r.state.blocks[0].protocol, 'SV2');
  assert.equal(r.state.blocks[0].hash, HASH);
});

test('one block once: a solve logged twice, or replayed (duplicate), is one block and one webhook', async () => {
  const r = rig();
  await r.feed(L('possible', '', 146e12), L('accepted'), L('solved', 912345, RIG, ' on SV1'));
  r.advance(30000);
  // a replayed share: the node says duplicate, which ckpool counts as accepted
  await r.feed(L('possible', '', 146e12), L('returned', 'duplicate'), L('accepted'), L('solved', 912345, RIG, ' on SV1'));
  assert.equal(r.state.blocks.length, 1);
  assert.equal(r.hooks.filter(h => h[0] === 'block_found').length, 1);
  assert.equal(r.state.blockIssues.length, 0, 'duplicate is not a rejection');
});

test('a stale-looking block the node took anyway (forced ACCEPTED) is found, not lost', async () => {
  const r = rig();
  await r.feed(L('possible', 'stale share ', 146e12), L('returned', 'inconclusive'), L('forced', 912345, 'ACCEPTED'),
               L('solved', 912345, RIG, ' on SV1'));
  assert.equal(r.state.blocks.length, 1);
  assert.equal(r.state.blockIssues.length, 0);
});

test('the IPC said no and RPC took it: found, not lost', async () => {
  const r = rig();
  await r.feed(L('possible', '', 146e12), L('ipcRejected', 912345, 'bad-witness-nonce-size', ''), L('overRpc', 912345),
               L('accepted'), L('solved', 912345, RIG, ' on SV1'));
  assert.equal(r.state.blocks.length, 1);
  assert.equal(r.state.blockIssues.length, 0);
});

test('effort that arrives a poll after the block still lands on it', async () => {
  const r = rig();
  await r.feed(L('possible', '', 146e12), L('accepted'), L('solved', 912345, RIG, ' on SV1'));
  assert.equal(r.state.blocks[0].effortSource, 'estimate');
  r.advance(2000);
  await r.feed(L('effort', 5e13, 34.5));
  assert.equal(r.state.blocks[0].effortPct, 34.5);
  assert.equal(r.state.blocks[0].effortSource, 'ckpool');
  assert.equal(r.state.blockEffortHistory[0].effortPct, 34.5);
});

test('SV2/JD: the hash comes from ckpool\'s next line, no lookup by height', async () => {
  const r = rig();
  await r.feed(L('effort', 7e13, 48.2), L('jdSolved', 912345, RIG), L('jdHash', HASH, 145.09e12));
  const b = r.state.blocks[0];
  assert.equal(b.hash, HASH);
  assert.equal(b.protocol, 'SV2/JD');
  assert.equal(b.finder, RIG);
  assert.equal(b.effortPct, 48.2);
  assert.equal(r.node.calls.some(c => c[0] === 'getblockhash'), false);
});

test('SV2/JD without its hash line: looked up by height after a moment', async () => {
  const r = rig();
  await r.feed(L('jdSolvedAnon', 912345));
  assert.equal(r.state.blocks.length, 0);
  r.advance(6000);
  r.tracker.tick();
  await r.tracker.settled();
  assert.equal(r.state.blocks[0].hash, HASH);
});

test('a hash whose coinbase is not ours is not recorded as ours', async () => {
  const r = rig({ node: fakeNode({ coinbaseScript: '03d9eb0d2f466f756e6472792055534120506f6f6c' }) });
  await r.feed(L('accepted'), L('solved', 912345, RIG, ' on SV1'));
  assert.equal(r.state.blocks[0].hash, null);
  assert.equal(r.state.blocks[0].verified, false);
});

test('the node down for the lookup: the block is still recorded, from the log alone', async () => {
  const r = rig({ node: { rpc: async () => { throw new Error('RPC getblockhash 500'); }, calls: [] } });
  await r.feed(L('accepted'), L('solved', 912345, RIG, ' on SV1'));
  const b = r.state.blocks[0];
  assert.equal(b.height, 912345);
  assert.equal(b.finder, RIG);
  assert.equal(b.hash, null);
  assert.equal(b.rewardSource, 'estimate');
  assert.deepEqual(r.hooks.map(h => h[0]), ['block_found']);
});

// ── lost ──────────────────────────────────────────────────────────────────────
test('lost the race: stale share, node says inconclusive, ckpool confirms REJECTED', async () => {
  const r = rig({ finder: (d) => (Math.abs(d - 146.5e12) < 1 ? RIG : null) });
  await r.feed(L('possible', 'stale share ', 146.5e12), L('submitting'), L('returned', 'inconclusive'),
               L('forced', 912345, 'REJECTED'), L('rejected', 912345));
  assert.equal(r.state.blocks.length, 0);
  const i = r.state.blockIssues[0];
  assert.equal(i.kind, 'rejected');
  assert.equal(i.height, 912345);
  assert.equal(i.stale, true);
  assert.equal(i.reason, 'inconclusive');
  assert.equal(i.finder, RIG);
  assert.equal(i.ack, false);
  assert.equal(i.title, 'Block 912,345 lost the race');
  assert.match(i.message, /another block at that height reached your node first/);
  assert.deepEqual(r.hooks.map(h => h[0]), ['block_rejected']);
  assert.equal(r.hooks[0][1].issue.finder, RIG);
});

test('rejected by the node: the reason is kept', async () => {
  const r = rig();
  await r.feed(L('possible', '', 146.5e12), L('returned', 'bad-txnmrklroot'), L('rejected', 912345));
  const i = r.state.blockIssues[0];
  assert.equal(i.kind, 'rejected');
  assert.equal(i.stale, false);
  assert.equal(i.reason, 'bad-txnmrklroot');
  assert.equal(i.title, 'Block 912,345 was rejected');
  assert.equal(i.message, 'LoneStrike found block 912,345, but your Bitcoin node rejected it: bad-txnmrklroot.');
  assert.equal(i.finder, null);
});

test('no node answered: retrying shows at once, then the block is lost and its file named', async () => {
  const r = rig({ finder: () => RIG });
  await r.feed(L('possible', '', 146.5e12), L('submitting'), L('noResponse', '10.21.21.8', '8332'), L('noAnswer', 1));
  assert.equal(r.state.blockSubmit.status, 'retrying');
  assert.equal(r.state.blockSubmit.since, T);
  r.advance(1000);
  await r.feed(L('noAnswer', 2));
  assert.equal(r.state.blockSubmit.since, T, 'retrying since the first try');
  r.advance(299000);
  await r.feed(L('failed', 300), L('saved', 912345, HASH, `/var/log/ckpool/block-912345-${HASH}.hex`),
               L('rejected', 912345));
  assert.equal(r.state.blockSubmit, null);
  const i = r.state.blockIssues[0];
  assert.equal(i.kind, 'unsubmitted');
  assert.equal(i.hash, HASH);
  assert.equal(i.savedFile, `block-912345-${HASH}.hex`);
  assert.equal(i.noAnswerSecs, 300);
  assert.equal(i.title, 'Block 912,345 was not submitted');
  assert.match(i.message, /did not answer for 300 seconds/);
  assert.match(i.message, new RegExp(`saved it as block-912345-${HASH}\\.hex`));
  assert.deepEqual(r.hooks.map(h => h[0]), ['block_rejected']);
});

test('no node answered for a moment, then it took the block: found, and the retry alert clears', async () => {
  const r = rig();
  await r.feed(L('possible', '', 146.5e12), L('noAnswer', 1));
  assert.equal(r.state.blockSubmit.status, 'retrying');
  await r.feed(L('accepted'), L('solved', 912345, RIG, ' on SV1'));
  assert.equal(r.state.blockSubmit, null);
  assert.equal(r.state.blocks.length, 1);
  assert.equal(r.state.blockIssues.length, 0);
});

test('SV2/JD rejected: hash and worker from the line', async () => {
  const r = rig();
  await r.feed(L('returned', 'high-hash'), L('jdRejected', 912345, HASH, RIG));
  const i = r.state.blockIssues[0];
  assert.equal(i.hash, HASH);
  assert.equal(i.finder, RIG);
  assert.equal(i.protocol, 'SV2/JD');
  assert.equal(i.reason, 'high-hash');
});

test('a winning share ckpool would not submit (time out of range)', async () => {
  const r = rig();
  await r.feed(L('ntime', 1765900000, 1765600000));
  const i = r.state.blockIssues[0];
  assert.equal(i.kind, 'not-submitted');
  assert.equal(i.height, null);
  assert.equal(i.title, 'Block-winning share not submitted');
  assert.deepEqual(r.hooks.map(h => h[0]), ['block_rejected']);
});

test('the finder of a lost block is found when its share reaches the share log a poll later', async () => {
  let shareLogged = false;
  const r = rig({ finder: () => (shareLogged ? RIG : null) });
  r.tracker.handleLine(L('possible', '', 146.5e12));
  r.tracker.handleLine(L('returned', 'bad-cb-amount'));
  r.tracker.handleLine(L('rejected', 912345));
  shareLogged = true;
  await r.tracker.settled();
  assert.equal(r.state.blockIssues[0].finder, RIG);
  assert.equal(r.hooks[0][1].issue.finder, RIG, 'the webhook waits for it');
});

test('a lost block is one issue and one webhook', async () => {
  const r = rig();
  await r.feed(L('possible', '', 146.5e12), L('rejected', 912345), L('rejected', 912345));
  assert.equal(r.state.blockIssues.length, 1);
  assert.equal(r.hooks.length, 1);
});

// ── the file ──────────────────────────────────────────────────────────────────
test('the watcher: a log that appears late, lines split across reads, a truncated log', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-'));
  const log = path.join(dir, 'ckpool.log');
  const node = fakeNode();
  const state = { blocks: [], network: { height: 1, difficulty: 1 }, shares: {}, snapshots: {} };
  const hooksSeen = [];
  const intervals = [];
  const realSetInterval = global.setInterval;
  global.setInterval = (fn, ms) => { const h = realSetInterval(fn, ms); intervals.push(h); return h; };
  try {
    W.startBlockWatcher({ state, broadcast: () => {}, fireHooks: (e, p) => hooksSeen.push([e, p]), savePersist: () => {},
                          logDir: dir, lookupBlock: W.makeLookupBlock(node.rpc, 'LoneStrike on Umbrel/'),
                          findFinder: () => RIG, pollMs: 20 });
    const until = async (cond, what) => {
      for (let i = 0; i < 200 && !cond(); i++) await new Promise(r => setTimeout(r, 10));
      assert.ok(cond(), what);
    };
    await new Promise(r => setTimeout(r, 60));
    // ckpool creates its log after the API started: read from its start
    fs.writeFileSync(log, L('possible', '', 146e12) + '\n' + L('accepted') + '\n' + L('solved', 912345, RIG, ' on SV1').slice(0, 30));
    await new Promise(r => setTimeout(r, 80));
    assert.equal(state.blocks.length, 0, 'half a line is not read');
    fs.appendFileSync(log, L('solved', 912345, RIG, ' on SV1').slice(30) + '\n');
    await until(() => state.blocks.length === 1, 'the block once its line is whole');
    assert.equal(state.blocks[0].finder, RIG);
    assert.equal(state.blocks[0].hash, HASH);
    // replaced by a shorter file: read from the start again
    fs.writeFileSync(log, L('possible', '', 2) + '\n' + L('returned', 'high-hash') + '\n' + L('rejected', 912346) + '\n');
    await until(() => (state.blockIssues || []).length === 1, 'the lost block in the new file');
    assert.equal(state.blockIssues[0].reason, 'high-hash');
    await until(() => hooksSeen.length === 2, 'both webhooks');
    assert.deepEqual(hooksSeen.map(h => h[0]), ['block_found', 'block_rejected']);
  } finally {
    intervals.forEach(clearInterval);
    global.setInterval = realSetInterval;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the watcher starts at the end of an existing log: old solves are not recorded again', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-'));
  const log = path.join(dir, 'ckpool.log');
  fs.writeFileSync(log, L('accepted') + '\n' + L('solved', 912000, RIG, ' on SV1') + '\n');
  const state = { blocks: [], network: {}, shares: {}, snapshots: {} };
  const intervals = [];
  const realSetInterval = global.setInterval;
  global.setInterval = (fn, ms) => { const h = realSetInterval(fn, ms); intervals.push(h); return h; };
  try {
    W.startBlockWatcher({ state, broadcast: () => {}, fireHooks: () => {}, savePersist: () => {}, logDir: dir,
                          lookupBlock: async () => null, pollMs: 20 });
    await new Promise(r => setTimeout(r, 120));
    assert.equal(state.blocks.length, 0);
  } finally {
    intervals.forEach(clearInterval);
    global.setInterval = realSetInterval;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// 3.9.24: what ckpool logged while the API was stopped
function watchFrom(dir, state) {
  const intervals = [];
  const realSetInterval = global.setInterval;
  global.setInterval = (fn, ms) => { const h = realSetInterval(fn, ms); intervals.push(h); return h; };
  try {
    W.startBlockWatcher({ state, broadcast: () => {}, fireHooks: () => {}, savePersist: () => {}, logDir: dir,
                          lookupBlock: W.makeLookupBlock(fakeNode().rpc, 'LoneStrike on Umbrel/'), pollMs: 20 });
  } finally { global.setInterval = realSetInterval; }
  return () => intervals.forEach(clearInterval);
}
const at = (t) => '[' + new Date(t).toISOString().replace('T', ' ').slice(0, 23) + '] ';

test('the watcher reads what ckpool logged after the place it had read to before it stopped', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-'));
  const log = path.join(dir, 'ckpool.log');
  const t0 = Date.now() - 300e3, t1 = Date.now() - 2000;
  fs.writeFileSync(log, [
    at(t0) + 'Possible block solve diff 146000000000000.000000 !',
    at(t0) + 'BLOCK ACCEPTED!',
    at(t0) + `Solved and confirmed block 912000 by ${RIG} on SV1`,   // read before it stopped
    at(t0) + 'Possible block solve diff 146000000000001.000000 !',   // the same millisecond, not read yet
    at(t1) + 'BLOCK ACCEPTED!',
    at(t1) + `Solved and confirmed block 912345 by ${RIG} on SV1`,
    '',
  ].join('\n'));
  const state = { blocks: [], network: {}, shares: {}, snapshots: {}, blockWatch: { at: at(t0).slice(1, 24), n: 3 } };
  const stop = watchFrom(dir, state);
  try {
    for (let i = 0; i < 100 && state.blocks.length < 1; i++) await new Promise(r => setTimeout(r, 20));
    await new Promise(r => setTimeout(r, 100));
    assert.deepEqual(state.blocks.map(b => b.height), [912345], 'only the block after the saved place');
    assert.equal(state.blocks[0].timestamp, t1, 'dated when ckpool logged it');
    assert.equal(state.blocks[0].shareDiff, 146000000000001, 'with its share, logged in the saved place\'s millisecond');
    assert.deepEqual(state.blockWatch, { at: at(t1).slice(1, 24), n: 2 }, 'the place moves on');
  } finally {
    stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the watcher, after a restart: a log emptied in between is read from its start; a block it already has stays one', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-'));
  const log = path.join(dir, 'ckpool.log');
  const t = Date.now() - 3000;
  // the janitor emptied the log (50 MB) while the API was stopped
  fs.writeFileSync(log, [at(t) + 'BLOCK ACCEPTED!', at(t) + `Solved and confirmed block 912345 by ${RIG} on SV1`,
    at(t + 5) + 'Possible block solve diff 2.000000 !', at(t + 6) + 'SUBMIT BLOCK RETURNED: high-hash',
    at(t + 7) + 'Submitted, but had block 912346 rejected', ''].join('\n'));
  const state = { blocks: [{ hash: HASH, height: 912345, timestamp: t + 900, ts: t + 900 }],
                  blockIssues: [{ id: 'bi_x', ts: t + 7, kind: 'rejected', height: 912346 }],
                  network: {}, shares: {}, snapshots: {}, blockWatch: { at: at(t - 86400e3).slice(1, 24), n: 40 } };
  const stop = watchFrom(dir, state);
  try {
    for (let i = 0; i < 50 && !(state.blockWatch.at > at(t).slice(1, 24)); i++) await new Promise(r => setTimeout(r, 20));
    await new Promise(r => setTimeout(r, 150));
    assert.equal(state.blocks.length, 1, 'the block recorded before the restart, not again');
    assert.equal(state.blockIssues.length, 1, 'the lost block recorded before the restart, not again');
  } finally {
    stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ── finder lookup from the share log ──────────────────────────────────────────
test('a lost block\'s share is found by the difficulty ckpool printed', () => {
  const at = Date.now();
  shares.noteBlockShare(`${ADDR}.small`, 5e9, 145e12, at);              // an ordinary share: not kept
  shares.noteBlockShare(RIG, 146512345678901.234567, 145e12, at);
  const printed = Number(printf('%lf', 146512345678901.234567));        // what "Possible block solve diff" says
  assert.equal(shares.findShareByDiff(printed, { now: at + 5000 }), RIG);
  assert.equal(shares.findShareByDiff(5e9, { now: at + 5000 }), null);
  assert.equal(shares.findShareByDiff(printed, { now: at + 20 * 60 * 1000 }), null, 'too old');
  // on a difficulty-1 test chain every share is near the network difficulty
  shares.noteBlockShare(`${ADDR}.t`, 1.234567, 1, at);
  assert.equal(shares.findShareByDiff(Number(printf('%lf', 1.234567)), { now: at }), `${ADDR}.t`);
});

// ── webhooks ──────────────────────────────────────────────────────────────────
const issue = (over = {}) => Object.assign({ kind: 'rejected', height: 912345, reason: 'bad-txnmrklroot', stale: false,
                                             finder: RIG, ts: T, ack: false }, over);
const withText = (i) => Object.assign(i, W.issueText(i));

test('block_rejected: a readable message everywhere, the reason escaped for Discord', () => {
  const i = withText(issue({ reason: 'bad_cb_*amount*' }));
  const d = JSON.parse(hooks.buildRequest('https://discord.com/api/webhooks/1/x', 'block_rejected', { issue: i }).body);
  assert.match(d.content, /^🚨 Block 912,345 was rejected\. LoneStrike found block 912,345, but your Bitcoin node rejected it: bad\\_cb\\_\\\*amount\\\*\. Found by rig1\.$/);
  const s = JSON.parse(hooks.buildRequest('https://hooks.slack.com/services/x', 'block_rejected', { issue: i }).body);
  assert.match(s.text, /rejected it: bad_cb_\*amount\*\. Found by rig1\./);
  const n = hooks.buildRequest('https://ntfy.sh/topic', 'block_rejected', { issue: i });
  assert.equal(n.headers.Title, 'LoneStrike: Block 912,345 was rejected');
  assert.equal(n.headers.Priority, '5');
  const j = JSON.parse(hooks.buildRequest('https://example.com/hook', 'block_rejected', { issue: i }).body);
  assert.equal(j.event, 'block_rejected');
  assert.equal(j.issue.height, 912345);
  assert.equal(j.issue.kind, 'rejected');
  assert.match(j.text, /^🚨 Block 912,345 was rejected\./);
});

test('block_rejected: a hostile worker name can\'t ping everyone', () => {
  const i = withText(issue({ finder: `${ADDR}.@everyone` }));
  const d = JSON.parse(hooks.buildRequest('https://discord.com/api/webhooks/1/x', 'block_rejected', { issue: i }).body);
  assert.ok(!/(^|[^​])@everyone/.test(d.content), d.content);
  assert.deepEqual(d.allowed_mentions, { parse: [] });
});

test('hooks set up for found blocks get lost blocks too; others only what they chose', () => {
  assert.ok(hooks.EVENTS.includes('block_rejected'));
  assert.equal(hooks.wants({ events: ['block_found'] }, 'block_rejected'), true);
  assert.equal(hooks.wants({ events: ['block_rejected'] }, 'block_rejected'), true);
  assert.equal(hooks.wants({ events: ['worker_offline'] }, 'block_rejected'), false);
  assert.equal(hooks.wants({ events: ['block_rejected'] }, 'block_found'), false);
  assert.equal(hooks.wants({}, 'block_found'), false);
});

test('block_found names the finder and the coinbase reward', () => {
  const block = { height: 912345, hash: HASH, finder: RIG, reward: 3.16821, rewardSource: 'coinbase' };
  const d = JSON.parse(hooks.buildRequest('https://discord.com/api/webhooks/1/x', 'block_found', { block }).body);
  assert.equal(d.content, '🎉 BLOCK FOUND! LoneStrike solved block 912,345. Found by rig1. Reward 3.16821 BTC.');
  const old = JSON.parse(hooks.buildRequest('https://discord.com/api/webhooks/1/x', 'block_found', { block: { height: 912345 } }).body);
  assert.equal(old.content, '🎉 BLOCK FOUND! LoneStrike solved block 912,345.');
});

test('issue texts', () => {
  assert.deepEqual(W.issueText({ kind: 'rejected', height: 5, stale: true, reason: 'inconclusive' }),
    { title: 'Block 5 lost the race',
      message: 'LoneStrike found block 5, but another block at that height reached your node first, so yours did not make the chain (inconclusive).' });
  assert.equal(W.issueText({ kind: 'rejected', height: 5 }).message, 'LoneStrike found block 5, but your Bitcoin node rejected it.');
  assert.equal(W.issueText({ kind: 'unsubmitted', height: 5, noAnswerSecs: 300 }).message,
    'LoneStrike found block 5, but your Bitcoin node did not answer for 300 seconds, so it never reached the network.');
});

// ── to the dashboard ──────────────────────────────────────────────────────────
test('the dashboard gets lost blocks and the retry state, compact or not; idle is an explicit null', () => {
  const i = withText(issue());
  const st = { status: 'running', workers: {}, blocks: [], blockIssues: [i], blockSubmit: null, shares: {}, hashrate: {},
               snapshots: {}, networkStats: {}, pool: {} };
  for (const compact of [false, true]) {
    const out = JSON.parse(JSON.stringify(transformState(st, { compact })));
    assert.equal(out.blockIssues[0].title, 'Block 912,345 was rejected');
    assert.ok('blockSubmit' in out && out.blockSubmit === null, 'a cleared retry clears on the page too');
  }
  st.blockSubmit = { status: 'retrying', since: T };
  assert.equal(JSON.parse(JSON.stringify(transformState(st, { compact: true }))).blockSubmit.status, 'retrying');
});
