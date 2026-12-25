// Hot Streak's gauge, Expected and Streak come from the work the pool has counted (3.9.47): api/src/state-transform.js.
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_luck.js
//
// Gavin's screenshots: a gauge at 0.000000015% and "Expected 1.5e-10" over a bar that said 0.043%. Both were the
// hashrate added up since the API had started, so every update put them back to nothing.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { transformState } = require(path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src', 'state-transform.js'));

const D = 134.68e12;
const luck = (o) => transformState({ status: 'running', hashrate: { current: 5e12, history: [], week: [] }, workers: {}, shares: {}, blocks: [], network: { difficulty: D }, networkStats: {}, snapshots: {}, ...o }).luck;
const block = (h) => ({ height: h, hash: 'x' + h, ts: 1 });

test('the gauge is this round: the work since the last block, over the difficulty', () => {
  const l = luck({ shares: { accepted: D * 0.5 + D * 0.000432 }, _sharesAtLastBlock: D * 0.5 });
  assert.ok(Math.abs(l.progress - 0.0432) < 1e-9, String(l.progress));
  assert.ok(Math.abs(l.blocksExpected - 0.000432) < 1e-12);
  assert.equal(l.blocksFound, 0); assert.equal(l.luck, null);
});

test('a restart changes nothing: only what is kept on disk counts', () => {
  const kept = { shares: { accepted: D * 0.7 }, _sharesAtLastBlock: D * 0.2, snapshots: { blockEffort: [{ height: 2, effortPct: 60 }] }, blocks: [block(2)] };
  assert.deepEqual(luck(kept), luck({ ...kept, _avgState: { totalHashTime: 1e30 }, hashrate: { current: 0, history: [], week: [] } }));
  assert.ok(Math.abs(luck(kept).blocksExpected - 1.1) < 1e-9);
});

test('Streak: blocks against the work they took', () => {
  const e = (h, p) => ({ height: h, effortPct: p });
  // two blocks for 40% and 60% of the work one takes, and 25% so far since: 2 found where 1.25 were due
  const l = luck({ shares: { accepted: D * 0.25 }, snapshots: { blockEffort: [e(3, 40), e(2, 60)] }, blocks: [block(3), block(2)] });
  assert.ok(Math.abs(l.luck - 160) < 1e-6, String(l.luck)); assert.ok(Math.abs(l.blocksExpected - 1.25) < 1e-9); assert.equal(l.blocksFound, 2);
  // a block from before the pool noted the work behind them is found, and says nothing about luck
  const old = luck({ shares: { accepted: D * 0.25 }, snapshots: { blockEffort: [e(3, 40), { height: 2, effortPct: null }] }, blocks: [block(3), block(2), block(1)] });
  assert.equal(old.blocksFound, 3); assert.ok(Math.abs(old.luck - 100 / 0.65) < 1e-6, String(old.luck));
  assert.equal(luck({ shares: { accepted: D * 0.25 }, blocks: [block(1)] }).luck, null, 'nothing noted: no guess');
  // a block out of thin air is not "luck 1,000,000%"
  assert.equal(luck({ snapshots: { blockEffort: [e(3, 0.0001)] }, blocks: [block(3)] }).luck, null);
});

test('before the node answers, and with odd numbers: zeros, never NaN', () => {
  for (const o of [{ network: {} }, { network: { difficulty: 0 } }, { shares: undefined }, { shares: { accepted: 5 }, _sharesAtLastBlock: 90 }, { snapshots: undefined }, { snapshots: { blockEffort: [null, {}, { effortPct: 'x' }] } }]) {
    const l = luck(o);
    assert.equal(l.progress, 0, JSON.stringify(o)); assert.equal(l.blocksExpected, 0); assert.equal(l.luck, null);
  }
});
