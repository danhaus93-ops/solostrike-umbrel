// Wall mode (3.9.51, wall.js): what there is to show and in what order, when it is night, the day's hashrate as a line,
// how near a share came, and whether the page on the wall is an old one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const UI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui');
const kept = {}; globalThis.localStorage = { getItem: (k) => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } };
globalThis.window = { location: { hash: '' } };
const { EVERY, dayLine, isNight, lastBlock, linePath, loadWall, newerPage, saveWall, scenes, startsOnWall, step, strikeAt } = await import(path.join(UI, 'src', 'wall.js'));

const HOUR = 3600e3, NOW = Date.UTC(2026, 11, 26, 18);
const peers = (n) => Array.from({ length: n }, (_, i) => ({ pubkey: `p${i}`, hashrate: 1e12, wl: { w: 1, l: i + 1 }, isOwn: i === 0 }));
const ids = (l) => l.map((x) => x.id);

test('its settings: what is broken or out of range is the usual', () => {
  assert.deepEqual(loadWall(), { on: false, every: 15, night: true });
  saveWall({ every: 30 }); assert.deepEqual(loadWall(), { on: false, every: 30, night: true });
  saveWall({ on: true, night: false }); assert.deepEqual(loadWall(), { on: true, every: 30, night: false });
  for (const bad of ['', '{', 'null', '7', '"x"', '{"every":3,"on":1,"night":0}']) { kept.ls_wall_v1 = bad; assert.deepEqual(loadWall(), { on: false, every: 15, night: true }, bad); }
  assert.ok(EVERY.includes(loadWall().every)); delete kept.ls_wall_v1;
});

test('it comes up on the wall when it was left there, or by its address', () => {
  assert.equal(startsOnWall(), false); window.location.hash = '#wall'; assert.equal(startsOnWall(), true);
  window.location.hash = '#wallet'; assert.equal(startsOnWall(), false); window.location.hash = '';
  saveWall({ on: true }); assert.equal(startsOnWall(), true); saveWall({ on: false }); assert.equal(startsOnWall(), false);
});

test('night is from ten to seven', () => {
  const at = (h, m = 0) => isNight(new Date(2026, 11, 26, h, m));
  assert.deepEqual([at(21, 59), at(22), at(23, 59), at(0), at(6, 59), at(7), at(12)], [false, true, true, true, true, false, false]);
});

test('only what there is', () => {
  assert.deepEqual(ids(scenes(null)), ['power']);
  assert.deepEqual(ids(scenes({})), ['power']);
  const all = { networkStats: { enabled: true, peers: peers(4) }, trophies: { got: { pick: { at: 1 } } }, network: { height: 9 }, blocks: [{ height: 5, ts: NOW - 2 * HOUR }] };
  const o = { rental: true, best: 1e9, need: 1e14, crew: 7, now: NOW }, full = ids(scenes(all, o));
  assert.deepEqual(full.filter((x) => x !== 'race'), ['block', 'rental', 'power', 'strike', 'crew', 'crew', 'pulse', 'trophies', 'network']);
  // a block is shown for a day; one of the network's or a lost one never
  assert.ok(!ids(scenes(all, { ...o, now: NOW + 23 * HOUR })).includes('block'));
  for (const b of [{ height: 5, ts: NOW, external: true }, { height: 5, ts: NOW, state: 'orphaned' }]) assert.ok(!ids(scenes({ blocks: [b] }, { now: NOW })).includes('block'));
  // Pulse only while it is on and somebody else is there; no trophy room without a trophy
  assert.ok(!ids(scenes({ networkStats: { enabled: false, peers: peers(4) } })).includes('pulse')); assert.ok(!ids(scenes({ networkStats: { enabled: true, peers: peers(1) } })).includes('pulse'));
  assert.ok(!ids(scenes({ trophies: { got: {} } })).includes('trophies'));
  // a large crew: three pictures of it, no more, and every one has a key of its own
  const l = scenes(all, { ...o, crew: 100 }); assert.equal(l.filter((x) => x.id === 'crew').length, 3); assert.equal(new Set(l.map((x) => x.key)).size, l.length);
});

test('the newest of your own blocks, whichever way they came', () => {
  assert.equal(lastBlock(null), null); assert.equal(lastBlock([]), null);
  assert.equal(lastBlock([{ height: 1, ts: 5 }, { height: 3, timestamp: 9 }, { height: 2, ts: 7 }, { height: 9, ts: 99, external: true }]).height, 3);
});

test('one after the other, and round again, while the list changes', () => {
  const l = ['a', 'b', 'c'].map((key) => ({ key }));
  assert.deepEqual([step(l, 'a'), step(l, 'c'), step(l, 'a', -1), step(l, 'b', -1)], ['b', 'a', 'c', 'a']);
  assert.equal(step(l, 'gone'), 'a'); assert.equal(step(l, null), 'a'); assert.equal(step([], 'a'), null); assert.equal(step([{ key: 'a' }], 'a'), 'a');
});

test('the last day as a line', () => {
  const day = Array.from({ length: 1440 }, (_, i) => ({ ts: NOW - (1440 - i) * 60e3, hr: 1e12 * (1 + 0.1 * Math.sin(i / 90)) })), v = dayLine(day, 144, NOW);
  assert.equal(v.length, 144); assert.ok(v.every((x) => x >= 0 && x <= 1)); assert.ok(Math.max(...v) > 0.999); assert.ok(Math.min(...v) < 0.7, 'its ups and downs can be seen');
  // a pool that stands still for hours: a hole, and nought where it stood still
  const hole = dayLine(day.filter((p) => p.ts < NOW - 12 * HOUR || p.ts > NOW - 6 * HOUR), 144, NOW); assert.ok(hole.slice(75, 105).every((x) => x === null)); assert.ok(hole[0] !== null && hole[143] !== null);
  const off = dayLine(day.map((p) => (p.ts > NOW - 6 * HOUR ? { ...p, hr: 0 } : p)), 144, NOW); assert.equal(off[143], 0);
  assert.deepEqual(dayLine([], 144, NOW), []); assert.deepEqual(dayLine(null, 144, NOW), []); assert.deepEqual(dayLine([{ ts: NOW - 1e3, hr: 0 }], 144, NOW), []);
  const d = linePath([0, 0.5, null, 1, 1], 100, 50); assert.equal(d.match(/M/g).length, 2, 'the hole stays open'); assert.ok(!/NaN|undefined/.test(d)); assert.equal(linePath([], 100, 50), '');
});

test('how near a share came', () => {
  assert.equal(strikeAt(0, 1e14), 0); assert.equal(strikeAt(1e9, 0), 0); assert.equal(strikeAt(1e14, 1e14), 1); assert.equal(strikeAt(9e14, 1e14), 1);
  assert.ok(strikeAt(1e9, 1e14) < strikeAt(1e11, 1e14)); assert.ok(strikeAt(5, 1e14) > 0);
});

test('the page is an old one when the pool hands out another script', async () => {
  const says = (html, ok = true) => { globalThis.fetch = async () => { if (!ok) throw new Error('no answer'); return { text: async () => html }; }; };
  globalThis.document = { querySelector: () => ({ getAttribute: () => '/assets/index-old1.js' }) };
  says('<script type="module" crossorigin src="/assets/index-old1.js"></script>'); assert.equal(await newerPage(), false);
  says('<html><script type="module" crossorigin src="/assets/index-new2.js"></script></html>'); assert.equal(await newerPage(), true);
  says('<html>Umbrel: please log in</html>'); assert.equal(await newerPage(), false); says('', false); assert.equal(await newerPage(), false);
  // as the build writes it
  const page = fs.readFileSync(path.join(UI, 'index.html'), 'utf8'); assert.match(page, /<script type="module" src=/);
  globalThis.document = { querySelector: () => null }; says('x'); assert.equal(await newerPage(), false);
});
