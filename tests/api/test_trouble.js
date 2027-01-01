// What keeps the miners from mining (3.9.71): the line at the top of the screen, the figures of a node that is far behind,
// and that no miner is started again because the node is gone.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const SRC = path.join(__dirname, '../../danhaus93-solostrike/api/src');
const { troubleOf, farBehind } = require(path.join(SRC, 'trouble.js'));
const { poolOf } = require(path.join(SRC, 'miner-care.js'));
const { transformState } = require(path.join(SRC, 'state-transform.js'));

const NOW = 1798761600000, MIN = 60e3, ok = { payoutAddress: 'bc1qx', startedAt: NOW - 3600e3, pool: { stale: false, statusAgeSec: 12 } };

test('a node that is gone, one that is starting, and a pool that has stopped', () => {
  assert.equal(troubleOf(ok, NOW), null);
  assert.equal(troubleOf({ ...ok, nodeFailingSince: NOW - 60e3 }, NOW), null, 'a node may be busy for a minute');
  assert.deepEqual(troubleOf({ ...ok, nodeFailingSince: NOW - 9 * MIN }, NOW), { what: 'node', sec: 540 });
  assert.deepEqual(troubleOf({ ...ok, nodeFailingSince: NOW - 2 * MIN, nodeStarting: true }, NOW), { what: 'starting', sec: 120 });
  assert.deepEqual(troubleOf({ ...ok, pool: { stale: true, statusAgeSec: 4600 } }, NOW), { what: 'pool', sec: 4600 });
  assert.equal(troubleOf({ ...ok, startedAt: NOW - 20e3, pool: { stale: true, statusAgeSec: 4600 } }, NOW), null, 'just after an update the pool is still starting');
  assert.equal(troubleOf({ ...ok, payoutAddress: null, nodeFailingSince: NOW - 9 * MIN }, NOW), null, 'nothing is running before the setup');
  assert.equal(troubleOf(null, NOW), null);
});

test('the difficulty of a node that is far behind is not the network\'s', () => {
  const H = 983000, all = (sync, more) => transformState({ ...ok, workers: {}, blocks: [], network: { height: sync.blocks, difficulty: 213e9, hashrate: 9e20, hashrateWeek: 9e20, hashrateDay: 9e20 }, retarget: { difficultyChange: -75 },
    hashrate: { current: 46e12, averages: { hr5m: 46e12, hr15m: 46e12, hr1h: 46e12 } }, sync, ...more }, { compact: true });
  const behind = all({ blocks: 412345, headers: H, progress: 0.41, warn: true });
  assert.equal(behind.network.difficulty, 0); assert.equal(behind.network.height, 412345, 'how far it is, it does say'); assert.equal(behind.retarget, null); assert.equal(behind.odds.perYear, 0); assert.equal(behind.sync.warn, true);
  const there = all({ blocks: H - 7, headers: H, progress: 0.99995, warn: true });
  assert.equal(there.network.difficulty, 213e9, 'an hour behind, it is right'); assert.ok(there.odds.perYear > 0); assert.equal(there.retarget.difficultyChange, -75);
  for (const [s, far] of [[null, false], [{}, false], [{ blocks: 0, headers: 0, progress: 0 }, false], [{ blocks: 100, headers: 900, progress: 0.5 }, true], [{ blocks: 982000, headers: 982289, progress: 0.9991 }, true], [{ blocks: 982000, headers: 982200, progress: 0.9995 }, false]]) assert.equal(farBehind(s), far, JSON.stringify(s));
});

test('a silent miner is not started again because the node is gone', () => {
  const st = { pool: { stale: false, runtimeSec: 1e5 }, sync: { warn: false } };
  assert.deepEqual(poolOf(st, NOW), { stale: false, runtimeSec: 1e5, synced: true });
  assert.equal(poolOf({ ...st, nodeFailingSince: NOW - MIN }, NOW).synced, false, 'gone');
  assert.equal(poolOf({ ...st, nodeBackAt: NOW - 5 * MIN }, NOW).synced, false, 'back, but the miners need a moment');
  assert.equal(poolOf({ ...st, nodeBackAt: NOW - 16 * MIN }, NOW).synced, true);
  assert.equal(poolOf({ ...st, sync: { warn: true } }, NOW).synced, false); assert.equal(poolOf({}, NOW).synced, false); assert.equal(poolOf({ ...st, pool: { stale: true } }, NOW).stale, true);
});
