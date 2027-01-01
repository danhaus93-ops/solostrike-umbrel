// Figures nobody makes up for a picture (3.9.71): one NerdMiner's chance, a Bitaxe's, the word at the top of the screen, and
// the day in a file's name.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ = 'America/Chicago';
const { fmtOdds, fmtPct, manyYears } = await import('../../danhaus93-solostrike/ui/src/utils.js');
const { fileDay } = await import('../../danhaus93-solostrike/ui/src/download.js');
const { TROUBLE, stateWord, troubleSays } = await import('../../danhaus93-solostrike/ui/src/trouble.js');
const { makeTT, LANG_META } = await import('../../danhaus93-solostrike/ui/src/i18n.js');

test('a small chance is never "0%"', () => {
  const at = (x, d = 3) => fmtPct(x, d);
  assert.deepEqual([at(1.9e-5), at(0.0014), at(0.176), at(47.38, 2), at(0), at(null), at(1.9e-9), at(100, 2)], ['0.000019%', '0.0014%', '0.176%', '47.38%', '0%', '—', '<0.000001%', '100.00%']);
  for (let e = -14; e <= 2; e += 0.25) for (const d of [2, 3, 4]) { const s = fmtPct(10 ** e, d); assert.ok(/[1-9]/.test(s) && s.length <= 10, `${10 ** e}: ${s}`); }
});

test('a long wait is said in short', () => {
  const y = (n) => fmtOdds(n * 365);
  assert.deepEqual([y(0.0008), y(0.5), y(12.34), y(999.4), y(999.96), y(14376), y(999600), y(278250104020.6), y(5e15)], ['7.0 hrs', '6.1 mo', '12.3 yrs', '999.4 yrs', '1.0K yrs', '14.4K yrs', '1.0M yrs', '278B yrs', '5000T yrs']);
  assert.equal(manyYears(12), ''); assert.equal(fmtOdds(0), '—');
});

test('the day in a file\'s name is the one on the wall', () => {
  assert.equal(fileDay(new Date('2027-01-01T02:10:00Z')), '2026-12-31');
  assert.equal(fileDay(new Date('2026-03-05T18:00:00Z')), '2026-03-05');
});

test('the word at the top: MINING only while somebody does', () => {
  const on = { payoutAddress: 'x', status: 'running', workers: [{ status: 'offline' }, { status: 'online' }] }, say = (s) => stateWord(s)[0];
  assert.equal(say(on), 'Mining'); assert.equal(say({ ...on, workers: [{ status: 'offline' }] }), 'Idle'); assert.equal(say({ ...on, workers: [] }), 'Idle'); assert.equal(say({ ...on, payoutAddress: null }), 'Setup'); assert.equal(say(null), '...');
  assert.equal(say({ ...on, trouble: { what: 'node' } }), 'Offline'); assert.equal(say({ ...on, trouble: { what: 'pool' } }), 'Offline'); assert.equal(say({ ...on, trouble: { what: 'starting' } }), 'Starting'); assert.equal(say({ ...on, status: 'starting' }), 'Starting');
  assert.equal(troubleSays(on), ''); assert.equal(troubleSays({ trouble: { what: 'pool' } }), 'The pool isn’t running'); assert.equal(troubleSays({ trouble: { what: 'something new' } }), '');
});

test('and what is wrong, in every language', () => {
  const all = Object.keys(LANG_META).filter((l) => l !== 'en'); assert.ok(all.length >= 18);
  for (const l of all) { const t = makeTT(l); for (const s of [...Object.values(TROUBLE).flat(), 'Offline', 'Idle', 'Starting', 'Mining']) if (!(s === 'Offline' || s === 'Mining')) assert.notEqual(t(s), s, `${l}: ${s}`); }
});
