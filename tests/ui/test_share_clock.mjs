// "Last share" on the page (ui/src/share-clock.js, 3.9.54): it counts by the second and starts over with each share
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eachSecond, heardShares, lastShare } from '../../danhaus93-solostrike/ui/src/share-clock.js';

test('the seconds since the last share, starting over when the pool tells of one', () => {
  const t = 1767000000000, w = { name: 'a.rig', lastSeen: t - 47000 };
  assert.deepEqual([0, 3000, 14000].map((d) => lastShare(w, t + d)), ['47s', '50s', '1m']);
  heardShares({ now: t + 100, w: [['a.rig', t], ['a.other', t - 9000]] }, t + 100);
  assert.deepEqual([100, 999, 1000, 5400].map((d) => lastShare(w, t + d)), ['0s', '0s', '1s', '5s']);
  assert.equal(lastShare({ name: 'a.other', lastSeen: 0 }, t + 1000), '10s');
  assert.equal(lastShare({ ...w, lastSeen: t + 4000 }, t + 6000), '2s', 'what the next state says is newer');
  assert.deepEqual([lastShare({ name: 'x' }, t), lastShare(null, t)], ['—', '—']);
});
test('a tablet whose clock is wrong counts the same', () => {
  const t = 1767000100000;
  for (const wrong of [-90000, 0, 3600000]) { heardShares({ now: t, w: [['a.rig', t - 2000]] }, t + wrong); assert.equal(lastShare({ name: 'a.rig', lastSeen: t - 30000 }, t + wrong + 1000), '3s', `${wrong}`); }
  for (const bad of [null, {}, { now: 1 }, { now: 0, w: [] }, { now: t, w: [[null, 1], ['b', 0]] }]) heardShares(bad, t);
});
test('it ticks once a second for as long as somebody looks, and with every share', async () => {
  let a = 0, b = 0; const stop = eachSecond(() => a++), off = eachSecond(() => b++);
  heardShares({ now: Date.now(), w: [['a.rig', Date.now()]] }); assert.deepEqual([a, b], [1, 1]);
  await new Promise((r) => setTimeout(r, 1150)); assert.deepEqual([a, b], [2, 2]); off(); await new Promise((r) => setTimeout(r, 1000)); assert.deepEqual([a, b], [3, 2]); stop();
  await new Promise((r) => setTimeout(r, 1100)); assert.equal(a, 3);
});
