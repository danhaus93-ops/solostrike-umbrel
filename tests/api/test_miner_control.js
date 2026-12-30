'use strict';
// What LoneStrike writes to a Bitaxe or a NerdQAxe (3.9.62). The names and kinds of their settings, as the firmwares have them
// (bitaxeorg/ESP-Miner v2.10, v2.14.2 and v2.15.4, shufps/ESP-Miner-NerdQAxePlus): what a firmware doesn't know it passes over
// without a word, and one value of the wrong kind makes Bitaxe refuse all of them.
const { test } = require('node:test');
const assert = require('node:assert');
const { poolPatch, fanPatch } = require('../../danhaus93-solostrike/api/src/miner-control.js');

const to = { url: '192.168.1.50', port: 3333, user: 'bc1qexample.bitaxe', pass: 'x' };
const single = { stratumURL: to.url, stratumPort: to.port, stratumUser: to.user, stratumPassword: 'x' };
const pool = (id, more) => ({ id, stratumProtocol: 'SV1', stratumURL: 'other.pool', stratumPort: 21496, stratumUser: 'someone', stratumPassword: '*****', stratumSuggestedDifficulty: 1000,
  stratumExtranonceSubscribe: false, stratumTLS: 0, stratumCert: '', stratumDecodeCoinbase: true, stratumV2ChannelType: 'extended', stratumV2AuthorityPubkey: '', stratumV2RequireAuth: false, ...more });
const V215 = { stratumURL: 'other.pool', stratumTLS: 0, stratumProtocol: 'SV1', primaryPoolIndex: 0, pools: [pool(0), pool(1, { stratumURL: 'second.pool' })], autofanspeed: 1, manualFanSpeed: 100, fanspeed: 44 };

test('Bitaxe from 2.15 on: the first pool of its list, with what else was set for it; the single fields are not read there any more', () => {
  assert.deepStrictEqual(poolPatch(V215, to), { pools: [{ ...pool(0), ...single }] });
});
test('the pool it comes to first may not be the first of the list', () => {
  const p = poolPatch({ ...V215, primaryPoolIndex: 1 }, to); assert.strictEqual(p.pools.length, 1); assert.strictEqual(p.pools[0].id, 1); assert.strictEqual(p.pools[0].stratumURL, to.url);
});
test('one without any pool yet gets its first', () => {
  assert.deepStrictEqual(poolPatch({ pools: [] }, to), { pools: [{ ...single, stratumProtocol: 'SV1', stratumTLS: 0, id: 0 }] });
});
test('from Stratum V2 or an encrypted pool back to a plain port', () => {
  const p = poolPatch({ ...V215, pools: [pool(0, { stratumProtocol: 'SV2', stratumTLS: 1 })] }, to).pools[0]; assert.strictEqual(p.stratumProtocol, 'SV1'); assert.strictEqual(p.stratumTLS, 0);
  assert.deepStrictEqual(poolPatch({ stratumURL: 'a', stratumProtocol: 'SV2', stratumTLS: 1 }, to), { ...single, stratumProtocol: 'SV1', stratumTLS: 0 }, 'Bitaxe 2.14: a word and a number');
  assert.deepStrictEqual(poolPatch({ stratumURL: 'a', stratumProtocol: 1, stratumTLS: true }, to), { ...single, stratumProtocol: 0, stratumTLS: false }, 'NerdQAxe: a number, and a yes or no');
});
test('the port that does speak V2 leaves both as they are', () => {
  assert.deepStrictEqual(poolPatch({ stratumURL: 'a', stratumProtocol: 1, stratumTLS: false }, { ...to, port: 3336 }, '3336'), { ...single, stratumPort: 3336 });
  assert.strictEqual(poolPatch({ pools: [pool(0, { stratumProtocol: 'SV2' })] }, { ...to, port: 3336 }, '3336').pools[0].stratumProtocol, 'SV2');
});
test('an older one, and one that does not answer: the single fields, as before', () => {
  assert.deepStrictEqual(poolPatch({ stratumURL: 'a', autofanspeed: 1 }, to), single); assert.deepStrictEqual(poolPatch(null, to), single);
});
test('the fan by hand: under the name it is set by, and the one older firmwares had for that', () => {
  assert.deepStrictEqual(fanPatch(V215, { auto: false, fan: 62 }), { autofanspeed: false, manualFanSpeed: 62, fanspeed: 62 });
  assert.deepStrictEqual(fanPatch({ autofanspeed: 2, pidTargetTemp: 55, manualFanSpeed: 80 }, { auto: false, fan: 62 }), { autofanspeed: 0, manualFanSpeed: 62, fanspeed: 62 });
});
test('the fan by itself: a yes at Bitaxe, a number at NerdQAxe, which keeps the rule it has', () => {
  assert.deepStrictEqual(fanPatch(V215, { auto: true, fan: 62 }), { autofanspeed: true });
  assert.deepStrictEqual(fanPatch({ autofanspeed: 0, fans: [{ mode: 0 }] }, { auto: true }), { autofanspeed: 2 });
  assert.deepStrictEqual(fanPatch({ autofanspeed: 1, pidTargetTemp: 55 }, { auto: true }), { autofanspeed: 1 });
  assert.deepStrictEqual(fanPatch(null, { auto: true }), { autofanspeed: true });
});
