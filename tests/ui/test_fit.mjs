// 3.9.46: what fills its room and keeps its shape: The Crew's tiles on a computer
// (components/crew-fit.js), and Performance Mode's map of the world (flat-map.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { crewFit } from '../../danhaus93-solostrike/ui/src/components/crew-fit.js';
import { FLAT_MAP, flatMapAt } from '../../danhaus93-solostrike/ui/src/flat-map.js';

const TILE_H = 51;                                                   // a tile as it is, 168 px wide

test('a few miners fill the panel, and never run out of it', () => {
  for (const [W, H] of [[430, 480], [573, 700], [760, 640], [980, 900], [300, 700]]) {
    for (let n = 1; n <= 60; n++) {
      const f = crewFit(n, W, H, TILE_H);
      if (!f) continue;                                              // they fill it already
      const rows = Math.ceil(n / f.cols), w = (W - 12 * (f.cols - 1)) / f.cols;
      assert.ok(f.k >= 1.12 && f.k <= 2.4, `${n} in ${W}x${H}: ${f.k}`);
      assert.ok(f.cols <= n && rows * TILE_H * f.k + 6 * (rows - 1) <= H, `${n} in ${W}x${H}: ${rows} rows of ${f.k} are too high`);
      assert.ok(168 * f.k <= w + 1, `${n} in ${W}x${H}: a tile of ${f.k} in ${w} px`);
    }
  }
});

test('one miner stands large, sixty keep the size they had', () => {
  assert.equal(crewFit(1, 573, 700, TILE_H).k, 2.4);
  assert.equal(crewFit(60, 573, 700, TILE_H), null);
  const six = crewFit(6, 573, 700, TILE_H);
  assert.ok(six.k >= 1.6, `six: ${six.k}`);
  // more miners never make the tiles larger
  let last = Infinity;
  for (let n = 1; n <= 60; n++) { const f = crewFit(n, 573, 700, TILE_H), k = f ? f.k : 1; assert.ok(k <= last + 0.021, `${n}: ${k} after ${last}`); last = Math.min(last, k); }
});

test('nothing to measure, nothing changed', () => {
  for (const a of [[0, 500, 500, 51], [3, 0, 500, 51], [3, 500, 0, 51], [3, 500, 500, 0], [NaN, 500, 500, 51]]) assert.equal(crewFit(...a), null);
});

const PLACES = [[38.95, -92.33], [51.5, 0], [-33.9, 151.2], [90, 180], [-90, -180], [0, 0]];
const pan0 = { x: 0, y: 0 };
// where the map draws a place (StaticPulseStrikes in .ls-flatmap, in its zoomed and moved view)
const drawn = ([lat, lon], W, H, zoom, pan) => {
  const w = Math.min(W, H * FLAT_MAP), h = w / FLAT_MAP;
  const x = (W - w) / 2 + ((lon + 180) / 360) * w, y = (H - h) / 2 + ((90 - lat) / 180) * h;
  return [(x - W / 2) * zoom + W / 2 + pan.x, (y - H / 2) * zoom + H / 2 + pan.y];
};

test('a tap on the flat map finds the place that is drawn there', () => {
  for (const [W, H] of [[674, 620], [356, 251], [900, 300], [320, 320]]) {
    for (const [zoom, pan] of [[1, pan0], [2.4, { x: 40, y: -25 }], [4, { x: -300, y: 120 }]]) {
      for (const p of PLACES) {
        const [x, y] = drawn(p, W, H, zoom, pan), at = flatMapAt(x, y, W, H, zoom, pan);
        // (the map's very corner can fall a hair outside)
        if (!at) { assert.ok(Math.abs(p[0]) === 90, `${p} in ${W}x${H}`); continue; }
        assert.ok(Math.abs(at.lat - p[0]) < 1e-6 && Math.abs(at.lon - p[1]) < 1e-6, `${p} in ${W}x${H} at ${zoom}: ${at.lat}, ${at.lon}`);
      }
    }
  }
});

test('beside the map there is no place', () => {
  assert.equal(flatMapAt(337, 20, 674, 620), null);                  // the room over it
  assert.equal(flatMapAt(5, 150, 900, 300), null);                   // and beside it
  assert.ok(flatMapAt(337, 310, 674, 620));
});
