// The numbers people look at longest: no zeros that say nothing, no "1.5e-10" (3.9.47).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_figure.mjs
//
// Gavin, with four screenshots: "Why is there still scientific annotations?" and "I think we should hide the .00 on
// the hash rate until its at least .01 or greater???"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui', 'src');
const load = (f) => import(pathToFileURL(path.join(SRC, f)).href);
const { figure } = await load('components/looks/figure.js');
const { smallPct } = await load('components/cards/stats.js');
const { pctOfBlock } = await load('year-review.js');
const { withUnit, diffParts, pct } = await load('components/rental/numbers.js');
const { shortDiff } = await load('components/rental/draw.js');
const say = (hr, to) => { const f = figure(hr, to); return `${f.text} ${f.unit}`; };

test('the big hashrate: two numbers after the point, but not two zeros', () => {
  for (const [hr, want] of [[973e9, '973 GH/s'], [1e12, '1 TH/s'], [1.1e12, '1.10 TH/s'], [6.51e12, '6.51 TH/s'], [12.3e12, '12.30 TH/s'], [100e12, '100 TH/s'], [100.01e12, '100.01 TH/s'],
    [100.114e12, '100.11 TH/s'], [973.42e9, '973.42 GH/s'], [22.8e15, '22.80 PH/s'], [999.997e12, '1 PH/s'], [999.99e12, '999.99 TH/s'], [100.004e12, '100 TH/s'], [100.006e12, '100.01 TH/s'], [0, '0 H/s']]) assert.equal(say(hr), want, String(hr));
});

test('it doesn\'t flicker on the way there: the number it stops at decides', () => {
  // up to 973.00: never a point; up to 973.42: always one, also when it passes 500.00
  for (let t = 0.6; t <= 1; t += 0.0037) {
    assert.match(say(973e9 * t, 973e9), /^\d+ GH\/s$/);
    assert.match(say(973.42e9 * t, 973.42e9), /^\d+\.\d\d GH\/s$/);
  }
  assert.equal(say(500e9, 973.42e9), '500.00 GH/s');
  // on the way to another unit it says what it says
  assert.equal(say(999.5e9, 1.5e12), '999.50 GH/s');
});

test('no scientific notation, however small the share of the network is', () => {
  const E = /\d(?:\.\d+)?e[-+]?\d/i;
  for (let p = 200; p > 1e-13; p /= 1.7) {
    for (const [name, s] of [['smallPct', smallPct(p)], ['pctOfBlock', pctOfBlock(p, 100)], ['withUnit', withUnit(p, [[1e3, 'K']]).join('')], ['diffParts', diffParts(p).join('')], ['pct', pct(p / 100)], ['shortDiff', shortDiff(p)]]) {
      assert.doesNotMatch(String(s), E, `${name}(${p}) = ${s}`);
      assert.ok(String(s).length <= 10, `${name}(${p}) = ${s}`);
    }
  }
  // Gavin's two screenshots: 1.5e-10 blocks expected, and a gauge full of zeros
  assert.equal(smallPct(1.5e-8), '<0.000001%');
  assert.equal(smallPct(0.0000432), '0.000043%');
  assert.equal(smallPct(0.0432), '0.043%'); assert.equal(smallPct(0), '0%'); assert.equal(smallPct(null), '—');
});
