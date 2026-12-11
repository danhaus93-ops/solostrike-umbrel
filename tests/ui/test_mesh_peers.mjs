// Tests for the 3.8.6 Pulse mesh order (ui/src/meshPeers.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_mesh_peers.mjs
//
// The mesh renderer draws pool 0 as yours (the gold cube; Find Me flies to
// it). The census sends pools sorted by hashrate, so before 3.8.6 the gold
// cube showed whichever pool had the most hashrate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const { meshPeers, onlineWorkerCount } = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'meshPeers.js')).href);

// Four pools as the census sends them, most hashrate first; yours is the
// smallest (about 16.5 TH/s of 238), as on Gavin's dashboard.
const CENSUS = [
  { pubkey: 'a', hashrate: 120e12, workers: 0, isOwn: false },
  { pubkey: 'b', hashrate: 60e12, workers: 9, isOwn: false },
  { pubkey: 'c', hashrate: 41e12, workers: 7, isOwn: false },
  { pubkey: 'me', hashrate: 16.5e12, workers: 5, isOwn: true },
];

test('your pool comes first, so the gold cube shows your miners', () => {
  const list = meshPeers(CENSUS, 5);
  assert.equal(list[0].pubkey, 'me');
  assert.equal(list[0].workers, 5);
  assert.deepEqual(list.map((p) => p.pubkey), ['me', 'a', 'b', 'c']);
});

test('3.8.5 put the biggest pool in the gold spot', () => {
  const old = CENSUS.filter((p) => p && !p.filtered);
  assert.equal(old[0].pubkey, 'a');
  assert.equal(old[0].workers, 0);   // the empty gold cube in the screenshot
});

test('the census list itself is left alone', () => {
  const before = CENSUS.map((p) => p.pubkey);
  meshPeers(CENSUS, 5);
  assert.deepEqual(CENSUS.map((p) => p.pubkey), before);
});

test('already first stays as is', () => {
  const list = meshPeers([CENSUS[3], CENSUS[0]], 5);
  assert.deepEqual(list.map((p) => p.pubkey), ['me', 'a']);
});

test('pools the census filtered out stay out', () => {
  const list = meshPeers([{ ...CENSUS[0], filtered: true }, CENSUS[1], CENSUS[3]], 5);
  assert.deepEqual(list.map((p) => p.pubkey), ['me', 'b']);
});

test('with no entry for you, a stand-in with your live count takes the gold spot', () => {
  const list = meshPeers(CENSUS.slice(0, 3), 4);
  assert.equal(list.length, 4);
  assert.deepEqual(list[0], { isOwn: true, pubkey: null, workers: 4, standIn: true });
  assert.deepEqual(list.slice(1).map((p) => p.pubkey), ['a', 'b', 'c']);
});

test('your own entry, if filtered out as an outlier, is replaced by the stand-in', () => {
  const list = meshPeers([CENSUS[0], { ...CENSUS[3], filtered: true }], 5);
  assert.equal(list[0].standIn, true);
  assert.equal(list[0].workers, 5);
});

test('with no pools at all the list stays empty', () => {
  assert.deepEqual(meshPeers([], 5), []);
  assert.deepEqual(meshPeers(undefined, 5), []);
});

test('the live count is your miners that are not offline', () => {
  const workers = [{ status: 'online' }, { status: 'idle' }, { status: 'offline' }, null, { status: 'online' }];
  assert.equal(onlineWorkerCount(workers), 3);
  assert.equal(onlineWorkerCount(undefined), 0);
});
