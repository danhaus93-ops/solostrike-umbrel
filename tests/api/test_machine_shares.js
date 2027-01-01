'use strict';
// The shares of an Antminer with a page of its own, in LoneStrike Cash (3.9.74, api/src/machine-shares.js). Its engine throws its files away
// after two minutes, so they are kept as they land: for six hours, for such a miner only.
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_machine_shares.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { createMachineShares } = require(path.join(SRC, 'machine-shares.js')), { createSv2Shares } = require(path.join(SRC, 'cash', 'sv2-shares.js')), M = require(path.join(SRC, 'machine.js'));
const HOUR = 3600e3, T0 = 1_800_000_000_000;

test('kept for six hours, and only of a miner that has such a page', () => {
  let t = T0; const k = createMachineShares({ wants: (n) => n === 'S19XP', now: () => t }); k.good('bitaxe', t, 1, 1000); assert.deepEqual(k.get('bitaxe'), { good: [], bad: [], hours: 1 });
  k.good('S19XP', t, 0xffffffff, 45041); k.good('S19XP', t, NaN, 45041); k.good('S19XP', t, 5, 0); k.good('', t, 5, 9); k.bad('S19XP', t, 'Stale'); assert.deepEqual(k.get('S19XP'), { good: [[T0 / 1000, 0xffffffff, 45041], [T0 / 1000, null, 45041]], bad: [[T0 / 1000, 'Stale']], hours: 1 });
  t += 3.4 * HOUR; k.good('S19XP', t, 7, 45041); assert.deepEqual([k.get('S19XP').good.length, k.get('S19XP').hours], [3, 3]); t += 3 * HOUR; assert.deepEqual([k.get('S19XP').good, k.get('S19XP').bad, k.get('S19XP').hours], [[[(T0 + 3.4 * HOUR) / 1000, 7, 45041]], [], 6], 'the oldest have gone');
  k.renamed('S19XP', 'S19XP-1'); assert.equal(k.get('S19XP-1').good.length, 1); assert.equal(k.get('S19XP').good.length, 0);
  // nobody looks for days: it doesn't grow on and on
  for (let i = 0; i < 20000; i++) { t += 3333; k.good('S19XP-1', t, i, 45041); } assert.ok(k.get('S19XP-1').good.length < 6490, String(k.get('S19XP-1').good.length));
});

test('what it makes of them: how much arrives, and which chip found what', () => {
  let t = T0; const k = createMachineShares({ now: () => t }), swap = (n) => (((n & 255) << 24) | ((n >>> 8 & 255) << 16) | ((n >>> 16 & 255) << 8) | (n >>> 24)) >>> 0;
  for (let i = 0; i < 1300; i++) { t += 3900; k.good('S19XP', t, swap((((i * 7919) % 112) * 2 ** 25 + Math.floor((i % 110 + (i * 0.618034 % 1)) / 200 * 2 ** 25)) >>> 0), 41000); }
  const { good, hours } = k.get('S19XP'), rate = 41000 * 2 ** 32 / 3.9; assert.equal(hours, 1); assert.ok(Math.abs(M.hourOf(good, t) / rate - 1) < 0.01); assert.equal(M.arrived(good, t).length, 12);
  const f = M.chipsFrom(good.map((s) => s[1]), 'BM1366', 110); assert.equal(f.length, 110); assert.ok(Math.min(...f) >= 11, String(f));
});

test("out of the log of its Stratum V2 pool: with the work of each, and the number it was found with, from the line before", () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ls-msh-')), 'pool_sv2.log'), got = [], stamp = (ms) => new Date(ms).toISOString().replace('Z', '000Z'); let t = Date.now();
  const came = (ms, seq, nonce, kind = 'Extended') => `${stamp(ms)}  INFO pool_sv2::channel_manager::mining_message_handler: Received SubmitShares${kind}: SubmitShares${kind}(channel_id=1, sequence_number=${seq}, job_id=41, nonce=0x${nonce}, ntime=1798837207, version=0x20c58000, extranonce=B032(00000000000000000000000000000000))\n`;
  const line = (ms, id, more) => `${stamp(ms)}  INFO pool_sv2::channel_manager::mining_message_handler: SubmitSharesExtended: valid share | downstream_id: ${id}, channel_id: 1, sequence_number: 9, share_hash: ${'0'.repeat(12)}${'f'.repeat(52)}${more} ✅\n`;
  fs.writeFileSync(file, ''); const s = createSv2Shares({ file, now: () => t, onShare: (at, d, name, x) => got.push([name, x]) }); s.look();
  fs.appendFileSync(file, came(t - 900, 9, '1a2b3c4d')); s.look();      // the two lines may be read one by one
  fs.appendFileSync(file, line(t - 900, 3, ', share_work: 45041.25')); s.look(); s.whose('S19XP', Math.floor((t - 900) / 1000));
  // a small miner's on a standard channel; one whose line belongs to another share; and one without any
  fs.appendFileSync(file, came(t - 500, 9, 'ffffffff', 'Standard') + line(t - 500, 3, ', share_work: 45041.25') + came(t - 400, 8, '00000001') + line(t - 400, 3, ', share_work: 65536') + line(t - 300, 3, '')); s.look();
  assert.deepEqual(got, [['', { work: 45041.25, nonce: 0x1a2b3c4d }], ['S19XP', { work: 45041.25, nonce: 0xffffffff }], ['S19XP', { work: 65536, nonce: null }], ['S19XP', { work: 0, nonce: null }]]);
});
