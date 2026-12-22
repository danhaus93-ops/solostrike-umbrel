'use strict';
// 3.9.34: the model picked by hand for a miner the app can't tell (api/src/miner-models.js).
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_miner_models.js
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { mergeMinerModels, MAX } = require(path.join(__dirname, '../../danhaus93-solostrike/api/src/miner-models.js'));

const TAPROOT = 'bc1p' + 'q'.repeat(58), CASH = 'bitcoincash:q' + 'z'.repeat(41);

test('one is set, changed, and given back to the app', () => {
  let m = mergeMinerModels(undefined, { [TAPROOT + '.garage-miner-number-2']: 'antminer-s9' });
  m = mergeMinerModels(m, { [CASH + '.white1']: 'nerdqaxe' });
  assert.deepEqual(m, { [TAPROOT + '.garage-miner-number-2']: 'antminer-s9', [CASH + '.white1']: 'nerdqaxe' });
  m = mergeMinerModels(m, { [CASH + '.white1']: 'bitaxe' });
  assert.equal(m[CASH + '.white1'], 'bitaxe');
  m = mergeMinerModels(m, { [CASH + '.white1']: null });
  assert.deepEqual(Object.keys(m), [TAPROOT + '.garage-miner-number-2']);
});

test('only ids, and not without end', () => {
  const was = { a: 'bitaxe' };
  for (const bad of [null, 5, 'x', [], { a: 7 }, { a: 'Not An Id' }, { a: '../x' }, { a: 'x'.repeat(41) }, { a: {} }]) assert.deepEqual(mergeMinerModels(was, bad), was, JSON.stringify(bad));
  assert.deepEqual(was, { a: 'bitaxe' }, 'the one before is not changed in place');
  const many = mergeMinerModels({}, Object.fromEntries(Array.from({ length: 300 }, (_, i) => ['w' + i, 'bitaxe'])));
  assert.equal(Object.keys(many).length, MAX);
  assert.equal(mergeMinerModels(many, { w0: 'nerdqaxe', new: 'bitaxe' }).w0, 'nerdqaxe', 'full: the ones there can still change');
  assert.ok(!('new' in mergeMinerModels(many, { new: 'bitaxe' })));
});
