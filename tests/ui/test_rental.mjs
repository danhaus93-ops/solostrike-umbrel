// Tests for which workers the Strike Force card shows (ui/src/rental.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_rental.mjs
//
// Since 3.8.8 a rental on Stratum V2 shows the card too. V1 rentals are told
// apart by the rental port (4334); SV2 has one port for every miner, so an SV2
// rental is told apart by its worker name or by a hashrate of 1 PH/s or more.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const { isRentalWorker, SV2_RENTAL_MIN_HASHRATE } = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'rental.js')).href);

const worker = (name, port, protocol, hashrate, status = 'online') =>
  ({ name, status, hashrate, shareEvents: { port, protocol } });

test('V1: the rental port decides, whatever the name or hashrate', () => {
  assert.equal(isRentalWorker(worker('bc1qtest.nicehash', 4334, 'sv1', 2e15)), true);
  // NiceHash often sends no user-agent and any worker name
  assert.equal(isRentalWorker(worker('bc1qtest', 4334, 'sv1', 0)), true);
  // engines older than the share-log protocol tag
  assert.equal(isRentalWorker(worker('bc1qtest.x', 4334, undefined, 1e15)), true);
  // an owned miner on the normal ports, even one named like a rental
  assert.equal(isRentalWorker(worker('bc1qtest.bitaxe', 3333, 'sv1', 1.3e12)), false);
  assert.equal(isRentalWorker(worker('bc1qtest.braiins', 3334, 'sv1', 5e15)), false);
});

test('SV2: a rental worker name shows the card', () => {
  for (const name of ['bc1qtest.braiins', 'bc1qtest.Braiins', 'bc1qtest.hashpower', 'bc1qtest.rental', 'bc1qtest.rental2']) {
    assert.equal(isRentalWorker(worker(name, 3336, 'sv2', 0)), true, name);
  }
});

test('SV2: 1 PH/s or more shows the card, a home miner does not', () => {
  assert.equal(SV2_RENTAL_MIN_HASHRATE, 1e15);
  assert.equal(isRentalWorker(worker('bc1qtest.anything', 3336, 'sv2', 1e15)), true);
  assert.equal(isRentalWorker(worker('bc1qtest.anything', 3336, 'sv2', 3.2e15)), true);
  // Gavin's SV2 Bitaxe, a NerdQAxe, an S21 XP and an S23 Hyd
  for (const hr of [1.3e12, 5e12, 270e12, 580e12]) {
    assert.equal(isRentalWorker(worker('bc1qtest.miner', 3336, 'sv2', hr)), false, String(hr));
  }
  assert.equal(isRentalWorker(worker('bc1qtest.miner', 3336, 'sv2', undefined)), false);
});

test('a rental that went offline drops the card', () => {
  assert.equal(isRentalWorker(worker('bc1qtest.braiins', 3336, 'sv2', 2e15, 'offline')), false);
  assert.equal(isRentalWorker(worker('bc1qtest.nh', 4334, 'sv1', 2e15, 'offline')), false);
});

test('missing data never counts as a rental', () => {
  assert.equal(isRentalWorker(null), false);
  assert.equal(isRentalWorker({}), false);
  assert.equal(isRentalWorker({ name: 'bc1qtest.braiins', status: 'online' }), false);
});
