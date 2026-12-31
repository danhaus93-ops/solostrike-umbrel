// What a miner can be set to on its own page (ui/src/tune-range.js, 3.9.69). Gavin's S19 XP showed "safe 1100–1200" under its
// 12,940 mV, which is a Bitaxe's, and nobody could go below 400 MHz.
//   node --test tests/ui/test_tune_range.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tuneRange } from '../../danhaus93-solostrike/ui/src/tune-range.js';

const S19 = { coreVoltageMv: 12500, coreVoltageSetMv: 12940, minVoltageMv: 11880, maxVoltageMv: 15120, defaultCoreVoltageMv: 12940, voltageFixed: true };      // as his says, on a power supply of another kind
const inside = ([a, b], [lo, hi]) => a >= lo && b <= hi && a < b;

test('an Antminer: its own bounds, twelve and thirteen volts as usual, and slow enough', () => {
  const r = tuneRange(S19); assert.deepEqual([r.big, r.fixed, r.volt.full], [true, true, [11880, 15120]]);
  assert.ok(r.volt.safe[0] >= 12000 && r.volt.safe[1] <= 13500 && inside(r.volt.safe, r.volt.full), String(r.volt.safe));
  assert.ok(r.freq.full[0] <= 110 && r.freq.full[0] >= 100, 'the pool refuses less than 100'); assert.ok(395 > r.freq.safe[0] && 485 <= r.freq.safe[1]);
  const quiet = tuneRange({ coreVoltageMv: 13330 }); assert.deepEqual([quiet.fixed, quiet.volt.full], [false, [11000, 15200]]); assert.ok(inside(quiet.volt.safe, [12000, 13600]));
});

test('a Bitaxe: around what its maker gives it, and no power supply’s volts', () => {
  const r = tuneRange({ coreVoltageMv: 1145, coreVoltageSetMv: 1150, defaultCoreVoltageMv: 1150 }); assert.deepEqual([r.big, r.fixed, r.volt.full, r.freq], [false, false, [900, 1400], { full: [400, 700], safe: [450, 600] }]);
  assert.ok(r.volt.safe[0] < 1100 && r.volt.safe[1] >= 1175 && r.volt.safe[1] <= 1200, String(r.volt.safe));
  // a NerdQAxe tells the volts of its power supply as its bounds
  assert.deepEqual(tuneRange({ coreVoltageMv: 1150, minVoltageMv: 11000, maxVoltageMv: 13000 }).volt, { full: [900, 1400], safe: [1100, 1200] });
});

test('an Avalon Nano with TNA-OS, and one that says nothing yet', () => {
  assert.deepEqual(tuneRange({ coreVoltageMv: 3400 }).volt, { full: [3100, 3900], safe: [3100, 3900] });
  for (const L of [undefined, {}, { coreVoltageMv: null, defaultCoreVoltageMv: 'x' }]) assert.deepEqual(tuneRange(L), { big: false, fixed: false, volt: { full: [900, 1400], safe: [1100, 1200] }, freq: { full: [400, 700], safe: [450, 600] } });
  // a default from another world is passed over
  assert.deepEqual(tuneRange({ coreVoltageMv: 1150, defaultCoreVoltageMv: 12940 }).volt.safe, [1100, 1200]);
});
