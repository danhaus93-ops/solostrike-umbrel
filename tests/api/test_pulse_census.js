// Tests for what this install tells the Pulse census about itself (3.8.6).
//
//   cd danhaus93-solostrike/api && npm ci && node --test ../../tests/api/test_pulse_census.js
//
// Right after the app restarts, every miner starts out offline until the
// status check finds it again, while the saved hashrate is already back. A
// broadcast in those first moments went out with hashrate and 0 miners, and
// every Pulse drew the pool empty for up to 15 minutes. ownCensusCounts now
// skips the broadcast while no miners are online.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { ownCensusCounts } = require(path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src', 'network-stats.js'));

const TH = 1e12;
const miner = (name, status) => ({ name, status, hashrate: 1 * TH });

// The rule before 3.8.6, kept here to show what the census used to receive.
function before386(state) {
  const hashrate = (state.hashrate && state.hashrate.current) || 0;
  const list = Array.isArray(state.workers) ? state.workers : Object.values(state.workers || {});
  const workers = list.filter(w => w && w.status !== 'offline').length;
  if (hashrate === 0 && workers === 0) return null;
  return { hashrate, workers };
}

test('right after a restart (hashrate back, miners still offline) nothing is broadcast', () => {
  const state = {
    hashrate: { current: 16.5 * TH },
    workers: { Rev6: miner('Rev6', 'offline'), white2: miner('white2', 'offline'), bitaxe2: miner('bitaxe2', 'offline') },
  };
  assert.equal(ownCensusCounts(state), null);
  assert.deepEqual(before386(state), { hashrate: 16.5 * TH, workers: 0 }, 'before 3.8.6 this went out as 0 miners');
});

test('a running pool sends its hashrate and the miners that are not offline', () => {
  const state = {
    hashrate: { current: 16.5 * TH },
    workers: [miner('Rev6', 'online'), miner('white2', 'online'), miner('bitaxe2', 'online'),
      miner('bitaxe3', 'idle'), miner('bitaxe602_2', 'online'), miner('bitaxe7', 'offline')],
  };
  assert.deepEqual(ownCensusCounts(state), { hashrate: 16.5 * TH, workers: 5 });
});

test('workers kept as an object by name count the same as a list', () => {
  const state = { hashrate: { current: 2 * TH }, workers: { a: miner('a', 'online'), b: miner('b', 'offline') } };
  assert.deepEqual(ownCensusCounts(state), { hashrate: 2 * TH, workers: 1 });
});

test('miners online before the hashrate catches up are still broadcast', () => {
  const state = { hashrate: { current: 0 }, workers: [miner('Rev6', 'online')] };
  assert.deepEqual(ownCensusCounts(state), { hashrate: 0, workers: 1 });
});

test('an empty or missing state sends nothing', () => {
  assert.equal(ownCensusCounts({}), null);
  assert.equal(ownCensusCounts({ hashrate: { current: 0 }, workers: [] }), null);
  assert.equal(ownCensusCounts(undefined), null);
});
