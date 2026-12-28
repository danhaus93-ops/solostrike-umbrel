// LoneStrike Cash's card for a hashrate rental (3.9.31; Crack the Vault until 3.9.54): its five steps and
// the numbers on it. What its pictures do with a share and with a block is test_look_rentals.mjs's, and
// the card itself, in a browser, test_rental_card_browser.py's.
//
//   node --test tests/ui/test_vault.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { nearBlock, locksOpened, lockAt, LOCK_COUNT } = await import('../../danhaus93-solostrike/ui/src/components/vault/scene.js');
const { shortDiff } = await import('../../danhaus93-solostrike/ui/src/components/rental/draw.js');
const { vaultStats, pct, short1in, every, howLong, withUnit } = await import('../../danhaus93-solostrike/ui/src/components/vault/stats.js');

const NET = 559.11e9, T232 = 4294967296;

test('five locks, each 10 times harder, and the last one is the block', () => {
  assert.equal(LOCK_COUNT, 5);
  assert.deepEqual([0, 1, 2, 3, 4].map((j) => Math.round(lockAt(j, NET) / 1e6)), [56, 559, 5591, 55911, 559110]);
  assert.equal(locksOpened(0, NET), 0);
  assert.equal(locksOpened(NET / 1e4 * 0.99, NET), 0);
  for (let j = 0; j < 5; j++) assert.equal(locksOpened(lockAt(j, NET) * 1.0001, NET), j + 1);
  assert.equal(locksOpened(NET * 0.98, NET), 4);
  assert.equal(locksOpened(1e9, 0), 0);
  // how far round the light has come: a lock opens as it gets there
  for (let j = 0; j < 5; j++) assert.ok(Math.abs(nearBlock(lockAt(j, NET), NET) - (j + 1) / 5) < 1e-9);
  let was = -1;
  for (let d = 1e4; d < 1e13; d *= 1.7) { const f = nearBlock(d, NET); assert.ok(f >= was && f >= 0 && f <= 1); was = f; }
  assert.deepEqual([55.9e6, 559e6, 5.59e9, 55.9e9, 559.11e9, 1.2e12].map(shortDiff), ['56 M', '559 M', '5.6 G', '56 G', '559 G', '1.2 T']);
});

const rental = (o = {}) => {
  const secs = o.secs ?? 22320, hr = o.hr ?? 10.2e15, since = 1.7979e12, w = hr * secs / T232;
  return { name: 'a.braiins', kind: 'braiins', proto: 'sv2', since, last: since + secs * 1000, hashrate: hr, average: hr * 0.99, accepted: o.acc ?? 4810, rejected: o.rej ?? 4,
    work: w, share: o.share ?? 0.986, vault: { since, work: o.vaultWork ?? w, top: o.top ?? [41.2e9, 18.9e9, 12e9] }, blocks: o.blocks ?? [], tries: [] };
};
const stats = (o, x = {}) => { const r = rental(o); return vaultStats({ rental: r, net: NET, reward: 3.1312, price: 184.01, now: r.last, ...x }); };

test('the numbers for 10.2 PH/s after 6 h 12 m', () => {
  const s = stats();
  // work = 10.2e15 * 22320 / 2^32 = 53.0e9 of difficulty: 9.48 % of a block's worth
  // 1 - e^-0.0948; e^-(10.2e15*3600/(net*2^32)): 1 in 65.9; a day
  assert.deepEqual(s.chances.map((c) => c.oneIn || c.pct), ['9.0%', '66', '31%']);
  assert.deepEqual(s.every, ['~2.7', 'days']);
  assert.equal(s.locks, 3);
  assert.deepEqual(s.top, [['41.2', 'G'], ['18.9', 'G'], ['12.0', 'G']]);
  assert.equal(s.ofBlock, '7.4%');
  assert.deepEqual(s.speed, ['10.2', 'PH/s']);
  assert.deepEqual(s.average, ['10.1', 'PH/s']);
  assert.equal(s.rejected, '<0.1%');
  assert.equal(s.rejectLevel, 'good');
  assert.equal(s.tries, '4,810');
  assert.equal(s.perMin, '13');
  assert.deepEqual(s.work, ['228', 'EH']);
  assert.ok(Math.abs(s.pays - 0.0948 * 3.1312) < 0.001);      // BCH, on average
  assert.ok(Math.abs(s.paysFiat - 54.6) < 0.2);
  assert.equal(s.share, '99%');
  assert.equal(s.time, '6h 12m');
});

test('a block: the chance and the tries are the new vault\'s, the pay is the whole rental\'s', () => {
  const s = stats({ vaultWork: 0.03 * NET, top: [4.4e7], blocks: [{ height: 1, amount: 3.1312 }, { height: 2, amount: null }] });
  assert.equal(s.chances[0].oneIn, '34');             // 3.0%
  assert.equal(s.cracked, 2);
  assert.ok(Math.abs(s.won - 6.2624) < 1e-9);          // one with no amount counts as a block now
  assert.equal(s.locks, 0);
  assert.deepEqual(s.top, [['44.0', 'M'], ['–', ''], ['–', '']]);
  assert.ok(Math.abs(s.pays - 0.0948 * 3.1312) < 0.001);
});

test('a try harder than the block is never five locks: the last opens on a block only', () => {
  assert.equal(stats({ top: [NET * 1.3] }).locks, 4);
});

test('nothing is made up where there is nothing to go on', () => {
  const s = stats({ secs: 20, acc: 0, rej: 0, top: [] , hr: 0 }, { net: 0, reward: 0, price: 0 });
  assert.deepEqual(s.chances.map((c) => c.oneIn ?? c.pct), ['–', '–', '–']); assert.deepEqual(s.every, ['–', '']);
  assert.equal(s.rejected, '–'); assert.equal(s.perMin, '–'); assert.equal(s.paysFiat, null); assert.equal(s.ofBlock, null);
  for (const v of Object.values(s)) assert.ok(!/NaN|Infinity|undefined/.test(JSON.stringify(v) || ''), JSON.stringify(s));
});

test('numbers as they are written', () => {
  assert.deepEqual([0, 0.00001, 0.0004, 0.0123, 0.123, 0.99123, 0.9999].map(pct), ['0%', '<0.01%', '0.04%', '1.2%', '12%', '99.1%', '>99.9%']);
  assert.deepEqual([0, 0.9, 0.06, 1 / 66, 1 / 12345.6, 1 / 2.5e6].map(short1in), [null, null, null, '66', '12.3K', '2.5M']);
  assert.deepEqual([0, 600, 9000, 86400 * 2.7, 86400 * 45, 86400 * 4000].map((s) => every(s).join(' ')), ['– ', '~10 min', '~2.5 hours', '~2.7 days', '~45 days', '~11 years']);
  assert.deepEqual([0, 59e3, 754e3, 22320e3, 9 * 864e5].map(howLong), ['0m', '0m', '12m', '6h 12m', '9d 0h']);
  // three figures, and the next unit rather than "1000"
  const SI = [[1e15, 'P'], [1e12, 'T'], [1e9, 'G']];
  assert.deepEqual([999.96e9, 1e12, 10.24e12, 102.4e12, 123.4e15].map((v) => withUnit(v, SI).join('')), ['1.00T', '1.00T', '10.2T', '102T', '123P']);
});
