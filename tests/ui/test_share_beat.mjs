// One strike, one share (3.9.54): the page's side of the beat (ui/src/share-beat.js), what rises from a strike
// (hunt-said.js), and "Last share", which keeps to the same moment (share-clock.js)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { GOLD, MEGA, beatFeed, heardBeats, onBeat, onBeatSoon, strength, strikesWith, struckWith } from '../../danhaus93-solostrike/ui/src/share-beat.js';
import { clearOfOthers, short, wordsFor } from '../../danhaus93-solostrike/ui/src/hunt-said.js';
import { heardShares, lastShare } from '../../danhaus93-solostrike/ui/src/share-clock.js';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui', 'src'), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), T32 = 2 ** 32;

test('a beat is known ahead, and told when it is due', async () => {
  const soon = [], due = [], a = onBeatSoon((b) => soon.push(b)), z = onBeat((b) => due.push([b.id, performance.now() - b.at])), feed = beatFeed();
  heardBeats([[250, 1, 4e6, 0], [600, 9, 2.4e9, 1]]); assert.deepEqual([soon.length, due.length], [2, 0]); assert.deepEqual([soon[1].n, soon[1].d, soon[1].best], [9, 2.4e9, true]);
  assert.deepEqual(feed().map((b) => b.id), soon.map((b) => b.id)); assert.deepEqual(feed(), [], 'each once');
  await sleep(330); assert.equal(due.length, 1); await sleep(360); assert.equal(due.length, 2); assert.ok(due.every(([, late]) => late > -3 && late < 90), JSON.stringify(due)); a(); z();
  heardBeats([[0, 1, 1, 0]]); await sleep(30); assert.equal(due.length + soon.length, 4, 'nobody listens any more');
  for (const bad of [null, {}, [null], [[1]], [['x', 'y']], [[100, 0, 5]]]) heardBeats(bad); assert.deepEqual(feed().filter((b) => b.n > 1), []);
});
test('a picture that stood still for a while doesn’t catch up on what it missed', async () => {
  const feed = beatFeed(); heardBeats([[0, 1, 5, 0]]); await sleep(260); heardBeats([[400, 2, 6, 0]]); assert.deepEqual(feed().map((b) => b.n), [2]);
});
test('how strong: by how long this pool takes to find one like it, so a great one is as rare for a Bitaxe as for a farm', () => {
  for (const hr of [1.2e12, 140e12, 70.5e15]) {
    const s = (secs) => strength({ d: (secs * hr) / T32 }, hr); assert.equal(s(1), 0); assert.ok(s(5) < 0.12); assert.ok(s(60) > 0.35 && s(60) < GOLD); assert.ok(s(150) > GOLD && s(150) < MEGA); assert.ok(s(2700) > MEGA); assert.equal(s(1e6), 1);
  }
  assert.equal(strength({ d: 5, best: true }, 1e12), 1); assert.deepEqual([strength({ d: 0 }, 1e12), strength({ d: 9e9 }, 0), strength({ d: NaN }, NaN)], [0, 0, 0]);
});
test('what it was worth, in three figures, and how many came with it', () => {
  assert.deepEqual([7, 930, 1234, 9100, 27512, 310000, 4090000, 2.4e9, 1.248e12].map(short), ['7', '930', '1.23K', '9.1K', '27.5K', '310K', '4.09M', '2.4G', '1.25T']);
  assert.deepEqual([{ d: 7.2e6, n: 9 }, { d: 7.2e6, n: 1 }, { d: 0, n: 1 }, { d: 0, n: 4 }].map(wordsFor), [['7.2M', '+8'], ['7.2M', ''], ['', ''], ['×4', '']]);
});
test('one number doesn’t rise through another', () => {
  const at = (x, age, more = {}) => ({ x, y: 100, w: 50, h: 18, age, ...more }), put = (all, x = 100, great = false) => clearOfOthers(all, x, 100, 25, 18, 340, 300, great); assert.deepEqual(put([]), { x: 100, y: 100, over: [] }); assert.equal(put([], 5).x, 25, 'never over the edge'); assert.deepEqual(put([at(100, 1500)]).over, [], 'that one is as good as gone');
  assert.deepEqual(put([at(100, 345, { y: 220 })]), { x: 100, y: 100, over: [] }, 'far below'); const a = put([at(125, 345)]); assert.ok(a.x < 100 && a.x >= 60 && !a.over.length, 'a little to the side');
  // two still there on both sides of it: a little below, or the older ones go; a great one never does, but for another
  const crowd = [at(100, 345), at(62, 690), at(138, 690)], b = put(crowd); assert.ok(Math.abs(b.x - 100) <= 38 && b.y <= 120, JSON.stringify(b)); const full = (more) => [100, 110, 120].flatMap((y) => Array.from({ length: 9 }, (_, i) => at(20 + i * 40, 0, { y, ...more }))); assert.ok(put(full()).over.length >= 1);
  assert.deepEqual(put(full({ great: true })).over, []); assert.ok(put(full({ great: true }), 100, true).over.length >= 1);
});
test('which of a beat’s shares are a rental’s', () => {
  const got = [], stop = onBeatSoon((b) => got.push(b)); heardBeats([[900, 5, 7e6, 0, [['bc1q.braiins', 4, 7e6], ['bc1q.mrr', 1, 3e5]]], [1300, 1, 9000, 0], [1700, 1, 9000, 0, 'x'], [2100, 1, 9000, 0, [null, ['a', 0, 1], ['', 3, 1]]]]); stop();
  assert.deepEqual(got.map((b) => b.rented), [[['bc1q.braiins', 4, 7e6], ['bc1q.mrr', 1, 3e5]], [], [], []]);
});
test('a share sounds like what is seen, while it is seen', () => {
  assert.equal(struckWith(1000), ''); strikesWith('bolt', 5000); assert.deepEqual([struckWith(5100), struckWith(5600)], ['bolt', '']); strikesWith('', 6000); assert.equal(struckWith(6001), '');
});
test('"Last share" starts over on the beat, not before it', async () => {
  const t = Date.now(), w = { name: 'b.rig', lastSeen: t - 46000 }; heardShares({ now: t, lag: 300, w: [['b.rig', t]] });
  assert.equal(lastShare(w), '45s', 'by the beat of the one before'); await sleep(360); assert.equal(lastShare(w), '0s');
  // the pool's own numbers can be here first: they wait for the beat as well, unless nothing else is known
  heardShares({ now: Date.now(), lag: 1800, w: [] }); assert.equal(lastShare({ ...w, lastSeen: Date.now() }), '0s'); await sleep(1100); assert.equal(lastShare({ ...w, lastSeen: Date.now() }), '1s'); assert.equal(lastShare({ name: 'b.new', lastSeen: Date.now() }), '0s');
});
test('nothing strikes in The Hunt by chance any more, and in every one of its animations a share does', () => {
  const app = fs.readFileSync(path.join(SRC, 'App.jsx'), 'utf8'), hunt = app.slice(app.indexOf('function NonceField('), app.indexOf('function HuntPanel(')), looks = fs.readFileSync(path.join(SRC, 'components', 'looks', 'strikes.js'), 'utf8');
  for (const gone of ['spawnRate', 'winnerRate', 'strikeRate']) assert.ok(!hunt.includes(gone), `${gone} is back`); assert.ok(!/while \(t >= next\)/.test(looks));
  assert.equal((hunt.match(/landing\(/g) || []).length >= 7, true, 'the nonce field (landInField), the lightning twice and the looks’ own, the pickaxe twice, the ticker'); assert.ok(/step\(dt, 0, false, \{ flicker: true \}\)/.test(hunt));
});
