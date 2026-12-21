// The fill under the Firepower chart's line (ui/src/firepower-fill.js, 3.9.29).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_firepower_fill.mjs
//
// Gavin, 2026-12-21: "Why does my hash rate line not look like in your demo
// clip?" The clip was filmed on the wide-screen layout, whose chart had a
// strong fill under the line; the phone's chart had its own, fading from 28%
// to 2%, which all but vanished on the holiday looks. Both draw this one now.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const SRC = path.join(APP, 'ui', 'src');
const { FP_FILL_STOPS } = await import(pathToFileURL(path.join(SRC, 'firepower-fill.js')).href);
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

test('strong right under the line, fading to nothing at the bottom', () => {
  assert.deepEqual(FP_FILL_STOPS.map((s) => s.offset), ['0%', '35%', '100%']);
  assert.deepEqual(FP_FILL_STOPS.map((s) => s.opacity), [0.55, 0.34, 0.015]);
  for (const s of FP_FILL_STOPS) assert.match(s.color, /^var\(--amber/, 'the look\'s own accent');
  // a look without --amber-hot would turn an unresolved color black
  assert.equal(FP_FILL_STOPS[0].color, 'var(--amber-hot, var(--amber))');
});

test('the phone chart and the wide-screen chart draw the same fill', () => {
  const draws = /<linearGradient id="hrG" x1="0" y1="0" x2="0" y2="1">\s*\{FP_FILL_STOPS\.map\(s ?=> ?<stop key=\{s\.offset\} offset=\{s\.offset\} stopColor=\{s\.color\} stopOpacity=\{s\.opacity\}\/>\)\}\s*<\/linearGradient>/;
  for (const f of ['App.jsx', 'components/DesktopPages.jsx']) {
    const src = read(f);
    assert.match(src, /import \{ FP_FILL_STOPS \} from '\.{1,2}\/firepower-fill\.js';/, f);
    assert.match(src, draws, `${f} draws its fill from FP_FILL_STOPS`);
  }
  // the phone's old faint fill is gone
  assert.doesNotMatch(read('App.jsx'), /stopOpacity=\{0\.28\}/);
});
