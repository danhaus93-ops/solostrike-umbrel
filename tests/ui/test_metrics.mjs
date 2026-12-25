// The ticker's metrics (ui/src/metrics.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_metrics.mjs
//
// SHARES/M (3.9.30): the pool's own share rate, not hashrate / 2^32. Filming
// the Christmas clip, the ticker read 2159737.1 shares a minute at 155 TH/s,
// and 14828983.7 with a 1 PH/s rental on, beside Strike Velocity's ~30.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui', 'src');
const { sharesPerMin, METRICS } = await import(pathToFileURL(path.join(SRC, 'metrics.js')).href);
const metric = (id) => (METRICS || []).find((m) => m.id === id);

test('SHARES/M is the share rate the pool reports, a minute', () => {
  // Gavin's 11.5 TH/s, ckpool at 0.42 shares a second
  assert.equal(sharesPerMin({ hashrate: { current: 11.5e12 }, shares: { sps1m: 0.42 } }), '25.2');
  assert.equal(sharesPerMin({ shares: { sps1m: 2.5 } }), '150');
  // never the difficulty-1 rate: 11.5 TH/s would be 160652.6 a minute
  assert.notEqual(sharesPerMin({ hashrate: { current: 11.5e12 }, shares: { sps1m: 0.42 } }), (11.5e12 / 4294967296 * 60).toFixed(1));
});

test('before the pool reports a rate: a dash, and 0 with nothing hashing', () => {
  assert.equal(sharesPerMin({ hashrate: { current: 11.5e12 }, shares: { sps1m: 0 } }), '—');
  assert.equal(sharesPerMin({ hashrate: { current: 11.5e12 } }), '—');
  assert.equal(sharesPerMin({ hashrate: { current: 0 } }), '0');
  assert.equal(sharesPerMin({}), '0');
});

// 3.9.45: of the steady hashrate the odds use, and of the network's over a week (it was the last minute's of
// yours against the last 120 blocks', and jumped with both)
test('POOL SHARE is the steady hashrate\'s, of the network\'s', () => {
  const share = (s) => metric('pool_share').render(s).value;
  assert.equal(share({ hashrate: { current: 14e12, steady: 10e12 }, network: { hashrate: 1000e18, hashrateDay: 700e18 } }), '0.0000010%');
  assert.equal(share({ hashrate: { current: 10e12 }, network: { hashrate: 1000e18 } }), '0.0000010%', 'an older API');
  assert.equal(share({ hashrate: { current: 0, steady: 0 }, network: { hashrate: 1000e18 } }), '—');
});

test('the ticker pill uses it', () => {
  const m = metric('shares_per_min');
  assert.ok(m, 'the shares_per_min metric');
  assert.deepEqual(m.render({ hashrate: { current: 1.06e15 }, shares: { sps1m: 0.2 } }), { prefix: 'SHARES/M', value: '12.0' });
});
