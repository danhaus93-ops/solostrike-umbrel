// Tests for what the dashboard shows about found and lost blocks
// (ui/src/blockIssues.js, 3.9.0).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_block_issues.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const B = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'blockIssues.js')).href);

const T = 1_765_600_000_000;
const HASH = '00000000000000000001b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f607';
const issue = (id, ts, over = {}) => ({ id, ts, ack: false, kind: 'rejected', height: 912345,
                                        title: `Block ${id} was rejected`, message: 'm', finder: 'bc1q.rig1', ...over });

test('no alert when nothing is wrong', () => {
  assert.equal(B.blockAlertFor({ blockIssues: [], blockSubmit: null }, T), null);
  assert.equal(B.blockAlertFor({}, T), null);
  assert.equal(B.blockAlertFor(null, T), null);
  assert.equal(B.blockAlertFor({ blockIssues: [issue('a', T, { ack: true })] }, T), null, 'dismissed');
});

test('a block being retried comes first, with how long, and can\'t be dismissed', () => {
  const a = B.blockAlertFor({ blockSubmit: { status: 'retrying', since: T - 42000 }, blockIssues: [issue('a', T)] }, T);
  assert.equal(a.tone, 'retrying');
  assert.equal(a.id, null);
  assert.match(a.message, /for 42 s/);
  assert.match(a.title, /your node isn’t answering/);
});

test('the newest lost block not dismissed, and how many more', () => {
  const a = B.blockAlertFor({ blockIssues: [issue('c', T), issue('b', T - 1000, { ack: true }), issue('a', T - 2000)] }, T);
  assert.equal(a.tone, 'lost');
  assert.equal(a.id, 'c');
  assert.equal(a.title, 'Block c was rejected');
  assert.equal(a.finder, 'bc1q.rig1');
  assert.equal(a.more, 1);
});

test('Solo Strikes: found and lost blocks together, newest first, by their real time', () => {
  const blocks = [{ height: 3, hash: HASH, timestamp: T - 1000 }, { height: 1, hash: null, ts: T - 9000 }];
  const rows = B.blockFeedRows(blocks, [issue('x', T - 5000)]);
  assert.deepEqual(rows.map(r => r.kind), ['found', 'lost', 'found']);
  assert.deepEqual(rows.map(r => r.ts), [T - 1000, T - 5000, T - 9000]);
  assert.equal(new Set(rows.map(r => r.key)).size, 3, 'unique keys even without hashes');
  assert.deepEqual(B.blockFeedRows(null, undefined), []);
});

test('a block time from either field, and links only for a real hash', () => {
  assert.equal(B.blockTime({ timestamp: 5 }), 5);
  assert.equal(B.blockTime({ ts: 6, timestamp: 5 }), 6);
  assert.equal(B.blockTime({}), 0);
  assert.equal(B.linkableHash(HASH), true);
  assert.equal(B.linkableHash(null), false);
  assert.equal(B.linkableHash('null'), false);
  assert.equal(B.linkableHash('abc'), false);
});

test('the celebration: not for what was there at load, yes for the first block ever', () => {
  const S = B.celebrationStep;
  // before the state loads: nothing (the default state has an empty list)
  assert.deepEqual(S(null, [], false), { lastHeight: null, celebrate: null });
  // loads with no blocks, then the first block ever arrives
  let st = S(null, [], true);
  assert.equal(st.lastHeight, 0);
  st = S(st.lastHeight, [{ height: 912345 }], true);
  assert.equal(st.celebrate.height, 912345, 'the first block is celebrated (it wasn\'t before 3.9.0)');
  // loads with blocks already there: those are not celebrated, the next one is
  st = S(null, [{ height: 900000 }], true);
  assert.equal(st.celebrate, null);
  st = S(st.lastHeight, [{ height: 900000 }], true);
  assert.equal(st.celebrate, null, 'the same list again');
  st = S(st.lastHeight, [{ height: 912345 }, { height: 900000 }], true);
  assert.equal(st.celebrate.height, 912345);
});
