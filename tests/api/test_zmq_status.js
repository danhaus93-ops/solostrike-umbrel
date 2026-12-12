// Tests for the header's ZMQ badge state (api/src/zmq-status.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_zmq_status.js
//
// Until 3.8.9 the badge went amber ("ZMQ IDLE") whenever no block had been
// heard for 30 minutes, including right after every restart, while ZMQ was
// fine. The state is now judged against the node's best block from the RPC
// poll: waiting after a restart, live once ZMQ reports a block, and missed only
// when the node has a block ZMQ never reported.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const { MISSED_GRACE_MS, noteNodeTip, zmqStatus, withZmqStatus } = require(path.join(API, 'src', 'zmq-status.js'));
const { transformState } = require(path.join(API, 'src', 'state-transform.js'));

const H0 = '00'.repeat(31) + 'a0';
const H1 = '00'.repeat(31) + 'a1';
const H2 = '00'.repeat(31) + 'a2';
const T = 1_765_500_000_000;
const MIN = 60_000;

// what startZmq sets on connect, and what its message handler records
const connected = (at) => ({ enabled: true, endpoint: 'tcp://10.21.21.8:28334', connectedAt: at,
                             lastBlockHeardAt: null, lastBlockHash: null, error: null });
const heard = (z, hash, at) => { z.lastBlockHeardAt = at; z.lastBlockHash = hash; };

test('not configured is off, a failed socket is error', () => {
  assert.equal(zmqStatus({ enabled: false, endpoint: null, lastBlockHeardAt: null }, null, T).status, 'off');
  assert.equal(zmqStatus(null, null, T).status, 'off');
  assert.equal(zmqStatus({ enabled: false, endpoint: 'tcp://x:1', error: 'EADDRNOTAVAIL' }, null, T).status, 'error');
});

test('after a restart: waiting until the next block, then live', () => {
  const state = { zmq: connected(T) };
  noteNodeTip(state, H0, 979726, T + 5000);              // the tip the app started on
  assert.equal(zmqStatus(state.zmq, state.zmqTip, T + 40 * MIN).status, 'waiting');
  // a block: ZMQ reports it, and its handler polls the node at once
  heard(state.zmq, H1, T + 41 * MIN);
  noteNodeTip(state, H1, 979727, T + 41 * MIN + 300);
  assert.equal(zmqStatus(state.zmq, state.zmqTip, T + 41 * MIN + 1000).status, 'live');
});

test('a quiet network stays live: no block for two hours is not a ZMQ problem', () => {
  const state = { zmq: connected(T) };
  noteNodeTip(state, H0, 979726, T);
  heard(state.zmq, H1, T + MIN);
  noteNodeTip(state, H1, 979727, T + MIN);
  assert.equal(zmqStatus(state.zmq, state.zmqTip, T + 121 * MIN).status, 'live');
});

test('a block the node has but ZMQ never reported is missed after the grace', () => {
  const state = { zmq: connected(T) };
  noteNodeTip(state, H0, 979726, T);
  heard(state.zmq, H1, T + MIN);
  noteNodeTip(state, H1, 979727, T + MIN);
  // the 15 s poll sees the next block; ZMQ says nothing
  const seen = T + 20 * MIN;
  noteNodeTip(state, H2, 979728, seen);
  assert.equal(zmqStatus(state.zmq, state.zmqTip, seen + 10_000).status, 'live');        // ZMQ may just be later than the poll
  const missed = zmqStatus(state.zmq, state.zmqTip, seen + MISSED_GRACE_MS + 1);
  assert.deepEqual(missed, { status: 'missed', missedHeight: 979728 });
  // ZMQ catches up: live again
  heard(state.zmq, H2, seen + MISSED_GRACE_MS + 5000);
  assert.equal(zmqStatus(state.zmq, state.zmqTip, seen + MISSED_GRACE_MS + 6000).status, 'live');
});

test('a broken ZMQ after a restart goes from waiting to missed', () => {
  const state = { zmq: connected(T) };
  noteNodeTip(state, H0, 979726, T);
  noteNodeTip(state, H1, 979727, T + 12 * MIN);
  assert.equal(zmqStatus(state.zmq, state.zmqTip, T + 12 * MIN + 60_000).status, 'waiting');
  assert.equal(zmqStatus(state.zmq, state.zmqTip, T + 12 * MIN + MISSED_GRACE_MS + 1).status, 'missed');
});

test('blocks from before a reconnect do not count as missed', () => {
  const state = { zmq: connected(T) };
  noteNodeTip(state, H0, 979726, T);
  noteNodeTip(state, H1, 979727, T + 5 * MIN);            // arrived while the old socket was failing
  state.zmq = connected(T + 6 * MIN);                     // startZmq reconnected
  assert.equal(zmqStatus(state.zmq, state.zmqTip, T + 30 * MIN).status, 'waiting');
});

test('the first tip the app sees never counts as a missed block', () => {
  const state = { zmq: connected(T) };
  noteNodeTip(state, H0, 979726, T + 1000);
  assert.equal(state.zmqTip.seenAt, null);
  noteNodeTip(state, H0, 979726, T + 16_000);             // the same tip on the next poll
  assert.equal(state.zmqTip.seenAt, null);
  noteNodeTip(state, undefined, undefined, T + 31_000);   // a failed poll leaves it alone
  assert.equal(state.zmqTip.hash, H0);
});

test('a hashblock message reaches a handler as server.js reads it', async () => {
  // Bitcoin Core sends three frames: the topic, the 32-byte hash already in
  // display order, and a little-endian sequence number. startZmq's handler
  // takes (topic, body) and keeps body's hex as lastBlockHash.
  const zmq = require(path.join(API, 'node_modules', 'zeromq', 'v5-compat'));
  const pub = zmq.socket('pub');
  const sub = zmq.socket('sub');
  const url = 'tcp://127.0.0.1:28399';
  pub.bindSync(url);
  sub.connect(url);
  sub.subscribe('hashblock');
  const got = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('no hashblock message')), 5000);
    sub.on('message', (topic, body) => { clearTimeout(timer); resolve({ topic: topic.toString(), body }); });
    const seq = Buffer.alloc(4);
    seq.writeUInt32LE(7);
    setTimeout(() => pub.send(['hashblock', Buffer.from(H2, 'hex'), seq]), 300);
  });
  pub.close();
  sub.close();
  assert.equal(got.topic, 'hashblock');
  assert.equal(Buffer.isBuffer(got.body) && got.body.length === 32 ? got.body.toString('hex') : null, H2);
});

test('/api/state sends the status and keeps the tip bookkeeping to itself', () => {
  const state = { zmq: connected(T), network: {}, workers: {}, shareCounters: {} };
  noteNodeTip(state, H0, 979726, T);
  const out = transformState(state);
  assert.equal(out.zmq.status, 'waiting');
  assert.equal(out.zmq.endpoint, 'tcp://10.21.21.8:28334');
  assert.equal('zmqTip' in out, false);
  assert.equal(withZmqStatus(null, null), null);
});
