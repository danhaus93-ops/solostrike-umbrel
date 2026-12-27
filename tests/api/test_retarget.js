'use strict';
// The next change of the difficulty (api/src/retarget.js, 3.9.54), as mempool.space works it out. Gavin, on December
// 27th 2026 with 74 blocks of a new period: "Is our difficulty retarget accurate? … Comparing with Gobrrr they are
// different!" LoneStrike said +12.67% from those 74 blocks alone; Go Brrr Pool shows mempool.space's number, +0.69%,
// which counts the blocks before the change, too, until a quarter of the period has passed.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { forecast, WINDOW } = require(path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src', 'retarget.js'));

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what || ''} ${a}, not ${b}`);

test('what mempool.space said that morning, from the same blocks', () => {
  // api/v1/difficulty-adjustment, 44 blocks in: progressPercent 2.1825396825396823, difficultyChange -2.133773182559595,
  // remainingBlocks 1972, remainingTime 1211399600, previousRetarget -5.9446802082045735, previousTime 1798348127,
  // timeAvg 644681, adjustedTimeAvg 614300. The time of the block its window begins with follows from these
  const start = 1798348127, now = start + 28366, last = -5.9446802082045735, before = start - (614.3 * 503 - 28366) / (1 + last / 100);
  const f = forecast({ height: 981792 + 44, start, before, last, now });
  near(f.difficultyChange, -2.133773182559595, .001);
  assert.equal(f.remainingBlocks, 1972);
  near(f.progressPercent, 2.1825396825396823, 1e-9);
  near(f.remainingTime / 1211399600, 1, 1e-5, 'when it comes');
  // the period's own 44 blocks say something else altogether, and that is what LoneStrike used to say
  near((600 / (28366 / 44) - 1) * 100, -6.93, .01);
});

test('Gavin\'s two screens: +12.7% from 74 quick blocks, and hardly any change with those before them', () => {
  const start = 1798348127, spent = 74 * 600 / 1.127, last = -5.94;
  // the 429 blocks before the change took 647 seconds each, at 6% more difficulty than now
  const f = forecast({ height: 981866, start, before: start - (WINDOW - 74) * 646.6, last, now: start + spent });
  near(f.difficultyChange, .69, .05);
  assert.equal(f.remainingBlocks, 1942);
});

test('after the first quarter the period speaks for itself', () => {
  const start = 1.8e9, at = (done, each, more = {}) => forecast({ height: 2016 * 480 + done, start, before: start - 3e5, last: 9, now: start + done * each, ...more });
  near(at(503, 540).difficultyChange, (600 / (503 * 540 / 504) - 1) * 100, 1e-9);
  near(at(1500, 660).difficultyChange, (600 / (1500 * 660 / 1501) - 1) * 100, 1e-9);
  near(at(1500, 660).remainingTime, 516 * 660e3, 1e-3);
  // with its last block the change is settled: the time since then no longer counts
  near(at(2015, 600, { now: start + 2015 * 600 + 3000, tip: start + 2015 * 600 }).difficultyChange, (2016 / 2015 - 1) * 100, 1e-9);
  // and it goes over from the one to the other without a jump, if nothing changed on the way
  const even = (done) => forecast({ height: 2016 * 480 + done, start, before: start - (WINDOW - done) * 600, last: 0, now: start + done * 600 }).difficultyChange;
  near(even(502), even(503), .01);
});

test('luck moves it by 4% in the beginning, where it was 12%', () => {
  let seed = 981866; const random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (((t ^ (t >>> 14)) >>> 0) + .5) / 4294967296; };
  const now = [], was = [], sd = (l) => Math.sqrt(l.reduce((s, x) => s + x * x, 0) / l.length);
  for (let k = 0; k < 3000; k++) {
    const last = (random() - .5) * 16, slow = 1 / (1 + last / 100), start = 1.8e9;      // the same miners before and after: the blocks came slower or faster at the old difficulty
    let spent = 0, then = 0; for (let i = 0; i < 74; i++) spent += -600 * Math.log(random()); for (let i = 0; i < WINDOW - 74; i++) then += -600 * slow * Math.log(random());
    now.push(forecast({ height: 2016 * 480 + 74, start, before: start - then, last, now: start + spent }).difficultyChange); was.push((600 / (spent / 74) - 1) * 100);
  }
  assert.ok(sd(was) > 10.5 && sd(was) < 13.5, `was ${sd(was).toFixed(1)}%`);
  assert.ok(sd(now) < 5, `now ${sd(now).toFixed(1)}%`);
});

test('whatever the node says, it stays within what the network allows', () => {
  const start = 1.8e9, all = [];
  for (const done of [0, 1, 2, 74, 502, 503, 2015]) for (const spent of [-5000, 0, 1, 60, 1e5, 1e9]) for (const [before, last] of [[null, null], [start - 3e5, -6], [start - 3e5, null], [start + 5, -6], [NaN, 3], [start - 1, 0]]) {
    const f = forecast({ height: 2016 * 480 + done, start, before, last, tip: start + spent, now: start + spent });
    if (!(f.difficultyChange >= -75 && f.difficultyChange <= 300 && f.remainingTime > 0 && Number.isFinite(f.remainingTime) && f.remainingBlocks === 2016 - done)) all.push([done, spent, before, last, f]);
  }
  assert.deepEqual(all, []);
  assert.equal(forecast({ height: 2016 * 480, start, now: start + 30 }).difficultyChange, 0, 'the change has just been made, and the node tells no more');
});
