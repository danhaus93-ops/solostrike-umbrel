// Tests for which workers the Strike Force card shows (ui/src/rental.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_rental.mjs
//
// 3.9.32: a rental can come in on any port, V1 or V2: by a tag in its worker
// name, by NiceHash's software, or by a hashrate of 1 PH/s or more. The rental
// port (4334) says so for everything on it, as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const { isRentalWorker, RENTAL_MIN_HASHRATE } = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'rental.js')).href);

const worker = (name, port, protocol, hashrate, more = {}) =>
  ({ name, status: 'online', hashrate, shareEvents: { port, protocol }, ...more });

test('the rental port decides, whatever the name or hashrate', () => {
  assert.equal(isRentalWorker(worker('bc1qtest.nicehash', 4334, 'sv1', 2e15)), true);
  // NiceHash often sends no user-agent and any worker name
  assert.equal(isRentalWorker(worker('bc1qtest', 4334, 'sv1', 0)), true);
  // engines older than the share-log protocol tag
  assert.equal(isRentalWorker(worker('bc1qtest.x', 4334, undefined, 1e15)), true);
});

test('on any port, V1 or V2, a rental worker name shows the card', () => {
  for (const [port, protocol] of [[3333, 'sv1'], [3334, 'sv1'], [3336, 'sv2']]) {
    for (const name of ['braiins', 'Braiins', 'hashpower', 'nicehash', 'rental', 'rental2', 'mrr', 'big.braiins']) {
      assert.equal(isRentalWorker(worker(`bc1qtest.${name}`, port, protocol, 0)), true, `${name} on ${port}`);
    }
    // names that only look like one are the owner's own miners
    for (const name of ['bitaxe', 'mybraiins', 'myrental', 'nh', 's19']) {
      assert.equal(isRentalWorker(worker(`bc1qtest.${name}`, port, protocol, 1.3e12)), false, `${name} on ${port}`);
    }
  }
});

test('NiceHash shows by its software, whatever the name', () => {
  assert.equal(isRentalWorker(worker('bc1qtest.x', 3333, 'sv1', 3e14, { userAgent: 'NiceHash/1.0.0' })), true);
  assert.equal(isRentalWorker(worker('bc1qtest.x', 3333, 'sv1', 3e14, { userAgent: 'cgminer/4.12.1' })), false);
  assert.equal(isRentalWorker(worker('bc1qtest.x', 3333, 'sv1', 3e14, { userAgent: null })), false);
});

test('1 PH/s or more shows the card on any port, a home miner does not', () => {
  assert.equal(RENTAL_MIN_HASHRATE, 1e15);
  for (const [port, protocol] of [[3333, 'sv1'], [3336, 'sv2']]) {
    assert.equal(isRentalWorker(worker('bc1qtest.anything', port, protocol, 1e15)), true);
    assert.equal(isRentalWorker(worker('bc1qtest.anything', port, protocol, 3.2e15)), true);
    // Gavin's SV2 Bitaxe, a NerdQAxe, an S21 XP and an S23 Hyd
    for (const hr of [1.3e12, 5e12, 270e12, 580e12]) {
      assert.equal(isRentalWorker(worker('bc1qtest.miner', port, protocol, hr)), false, String(hr));
    }
    assert.equal(isRentalWorker(worker('bc1qtest.miner', port, protocol, undefined)), false);
  }
});

test('a rental that went offline drops the card', () => {
  assert.equal(isRentalWorker(worker('bc1qtest.braiins', 3336, 'sv2', 2e15, { status: 'offline' })), false);
  assert.equal(isRentalWorker(worker('bc1qtest.nh', 4334, 'sv1', 2e15, { status: 'offline' })), false);
  assert.equal(isRentalWorker(worker('bc1qtest.nicehash', 3333, 'sv1', 2e15, { status: 'offline' })), false);
});

test('missing data never counts as a rental', () => {
  assert.equal(isRentalWorker(null), false);
  assert.equal(isRentalWorker({}), false);
  assert.equal(isRentalWorker({ name: 'bc1qtest.x', status: 'online' }), false);
});
