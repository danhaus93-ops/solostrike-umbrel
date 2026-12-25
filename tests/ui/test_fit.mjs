// 3.9.46: what fills its room and keeps its shape: The Crew's tiles on a computer
// (components/crew-fit.js), and Performance Mode's map of the world (flat-map.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { crewFit } from '../../danhaus93-solostrike/ui/src/components/crew-fit.js';
import { flatMapAt } from '../../danhaus93-solostrike/ui/src/flat-map.js';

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
// the map on the screen, in its view of W by H, with the reader's zoom and pan
const boxIn = (W, H, zoom, pan) => {
  const w = Math.min(W, H * Math.SQRT2) * zoom, h = w / Math.SQRT2;
  return { left: 100 + W / 2 + pan.x - w / 2, top: 60 + H / 2 + pan.y - h / 2, width: w, height: h };
};

test('a tap on the flat map finds the place that is drawn there', () => {
  for (const [W, H] of [[674, 620], [356, 251], [900, 300], [320, 320]]) {
    for (const [zoom, pan] of [[1, { x: 0, y: 0 }], [2.4, { x: 40, y: -25 }], [4, { x: -300, y: 120 }]]) {
      const box = boxIn(W, H, zoom, pan);
      for (const [lat, lon] of PLACES) {
        // as StaticPulseStrikes lays a pin
        const at = flatMapAt(box.left + ((lon + 180) / 360) * box.width, box.top + ((90 - lat) / 180) * box.height, box);
        if (!at) { assert.equal(Math.abs(lat), 90, `${lat}, ${lon} in ${W}x${H}`); continue; }      // (the map's very corner can fall a hair outside)
        assert.ok(Math.abs(at.lat - lat) < 1e-6 && Math.abs(at.lon - lon) < 1e-6, `${lat}, ${lon} in ${W}x${H} at ${zoom}: ${at.lat}, ${at.lon}`);
      }
    }
  }
});

test('beside the map there is no place, and without a map none either', () => {
  const box = boxIn(674, 620, 1, { x: 0, y: 0 });
  assert.ok(flatMapAt(box.left + 5, box.top + 5, box));
  for (const [x, y] of [[box.left + 5, box.top - 2], [box.left - 2, box.top + 5], [box.left + box.width + 2, box.top + 5]]) assert.equal(flatMapAt(x, y, box), null);
  assert.equal(flatMapAt(5, 5, null), null);
  assert.equal(flatMapAt(5, 5, { left: 0, top: 0, width: 0, height: 0 }), null);
});
