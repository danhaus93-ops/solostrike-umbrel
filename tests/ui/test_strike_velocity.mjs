// Strike Velocity's scale and colors (ui/src/strike-velocity.js, 3.9.27).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_strike_velocity.mjs
//
// Gavin, 2026-12-20, LoneStrike Cash 1.5.14: one minute's burst after the
// miners reconnected (about 40x the usual rate) set the scale, and every other
// bar lay flat along the bottom; and the legend's Normal and Anomaly dots were
// the same green.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const { rateNow, rateText, svScale, svKind, svKinds, SV_COLORS } = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'strike-velocity.js')).href);

// shares a second for an hour of 1-minute bars around ~30 shares a minute
const usual = Array.from({ length: 60 }, (_, i) => (30 + ((i * 7) % 9) - 4) / 60);
const median = [...usual].sort((a, b) => a - b)[30];
const heightOf = (v, s) => (v > s.top ? 100 : (v / s.yMax) * 100);

test('one burst no longer flattens the hour: the usual bars keep their height', () => {
  const bars = [...usual];
  bars[30] = 1350 / 60;                       // the burst in Gavin's screenshot
  const s = svScale(bars);
  assert.equal(s.capped, 1, 'the burst is the one bar above the scale');
  assert.equal(heightOf(bars[30], s), 100, 'it reaches the top');
  for (const v of usual) assert.ok(heightOf(v, s) > 20, `a usual bar is drawn at ${heightOf(v, s).toFixed(1)}%, not flat`);
  // through 3.9.26 the top was the tallest bar: the usual ones were ~2% tall
  const old = Math.max(...bars) * 1.1;
  assert.ok((usual[0] / old) * 100 < 3);
});

test('a few bursts (every miner reconnecting over a few minutes) are capped too', () => {
  const bars = [...usual];
  for (const i of [20, 21, 22, 40]) bars[i] = (900 + i) / 60;
  const s = svScale(bars);
  assert.equal(s.capped, 4);
  for (const v of usual.filter((_, i) => ![20, 21, 22, 40].includes(i))) assert.ok(heightOf(v, s) > 20);
});

test('without a burst the tallest bar sets the top, as before', () => {
  const s = svScale(usual);
  assert.equal(s.capped, 0);
  assert.equal(s.top, Math.max(...usual));
  assert.ok(Math.abs(s.yMax - Math.max(...usual) * 1.1) < 1e-12);
});

test('a real change in rate (a miner added halfway) is drawn in full, not capped', () => {
  const bars = usual.map((v, i) => (i < 30 ? v : v * 2.5));
  const s = svScale(bars);
  assert.equal(s.capped, 0, 'the higher half is the new usual rate');
  assert.equal(s.top, Math.max(...bars));
});

// Gavin's picture of Jan 1, 2027: 42 minutes of his own two miners, then 30 with a rental of 9 PH/s, all of them "Anomaly", and the
// tallest cut off. "Why are the yellow bars topped out? All these are not blocks. None are."
const RENTAL = [...Array.from({ length: 42 }, (_, i) => (38 + ((i * 7) % 15) - 7) / 60), .16, 2.9, 4.5, 6.9, ...Array.from({ length: 26 }, (_, i) => 8.6 + [2, 1.8, 2.2, .1, 0, -.4, 1.7, 1.9, -1.1, -.8, -.6, 0, -.2, 2.1, 1.6, -.7, -.6, -.5, 1.9, -.4, -1.5, -1.5, -1.8, -2, -1.5, -1.2][i])];

test('a rental is no burst: none of its minutes is cut off, and they are normal once they are the usual (3.9.74)', () => {
  const s = svScale(RENTAL), kinds = svKinds(RENTAL), odd = kinds.map((k, i) => (k === 'anomaly' ? i : -1)).filter((i) => i >= 0);
  assert.equal(s.capped, 0); assert.equal(s.top, Math.max(...RENTAL));
  assert.deepEqual(odd, [42], 'only the minute in which his own two were away');
  // while it is new it is unusual: after five minutes all of them, after thirteen none any more
  const after = (n) => svKinds(RENTAL.slice(0, 43 + n)).slice(43);
  assert.ok(after(5).every((k) => k === 'anomaly'), after(5).join()); assert.deepEqual([...new Set(after(13))], ['normal'], after(13).join());
  // and it is drawn in full from its fourth minute on
  assert.ok(svScale([...RENTAL.slice(0, 42), 9, 9, 9]).capped === 3 && svScale([...RENTAL.slice(0, 42), 9, 9, 9, 9]).capped === 0);
  // when it has ended, the minutes after it are the usual ones again
  const over = svKinds([...RENTAL, ...RENTAL.slice(0, 30)]); assert.deepEqual([...new Set(over.slice(72))], ['normal']);
});

test('a burst is still one, wherever it is, and an hour with the pool down is no scale for it', () => {
  for (const at of [[0], [59], [30], [58, 59], [20, 21, 22]]) {
    const bars = usual.map((v, i) => (at.includes(i) ? 22 : v)), s = svScale(bars); assert.equal(s.capped, at.length, String(at));
    assert.deepEqual(svKinds(bars).map((k, i) => (k === 'normal' ? -1 : i)).filter((i) => i >= 0), at);
  }
  const down = [...usual.slice(0, 30), ...Array(20).fill(0), 22, ...usual.slice(0, 9)], s = svScale(down), k = svKinds(down);
  assert.equal(s.capped, 1); assert.deepEqual([k[29], k[30], k[49], k[50], k[51]], ['normal', 'offline', 'offline', 'anomaly', 'normal']);
  assert.deepEqual([svKinds([]), svKinds(undefined), svKinds([0]), svKinds([3])], [[], [], ['offline'], ['normal']]);
});

test('no bars, or only offline minutes: a scale that draws nothing tall', () => {
  for (const bars of [[], [0, 0, 0], undefined]) {
    const s = svScale(bars);
    assert.equal(s.capped, 0);
    assert.ok(s.yMax > 0);
  }
  const one = svScale([0.5]);
  assert.equal(one.top, 0.5);
});

test('each minute is normal, an anomaly or offline', () => {
  assert.equal(svKind(median, median), 'normal');
  assert.equal(svKind(median * 1.4, median), 'normal');
  assert.equal(svKind(median * 1.6, median), 'anomaly');
  assert.equal(svKind(median * 0.4, median), 'anomaly');
  assert.equal(svKind(1350 / 60, median), 'anomaly', 'a burst is an anomaly');
  assert.equal(svKind(0, median), 'offline');
  assert.equal(svKind(0.5, 0), 'anomaly');
});

// ---- the colors, in every look --------------------------------------------------
// global.css: :root sets the defaults, and each :root[data-theme="..."] block
// overrides some. SV_COLORS names CSS variables, with --sv-anomaly falling back
// to --amber.
const css = fs.readFileSync(path.join(APP, 'ui', 'src', 'styles', 'global.css'), 'utf8');
const vars = (block) => Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
const root = vars(css.match(/:root\s*\{([\s\S]*?)\}/)[1]);
const looks = [['classic', root]];
for (const m of css.matchAll(/:root\[data-theme="([a-z0-9]+)"\]\s*\{([\s\S]*?)\}/g)) {
  const v = vars(m[2]);
  if (v.amber || v.green || v.red || v['sv-anomaly']) looks.push([m[1], { ...root, ...v }]);
}
// LoneStrike Cash's own looks (3.9.40) keep theirs in files of their own. Greenback has two sets:
// the page's, and the paper's, where the card is. Until then its Anomaly and Offline were one red,
// and High Roller's very nearly.
for (const file of ['looks.css', 'looks-roll.css', 'looks-jade.css']) {
  const own = fs.readFileSync(path.join(APP, 'ui', 'src', 'styles', file), 'utf8');
  for (const m of own.matchAll(/\n(:root\[data-theme="(cash-[a-z]+)"\][^{}]*)\{([^{}]*--sv-anomaly[^{}]*)\}/g)) looks.push([m[2] + (/ss-card-chrome/.test(m[1]) ? ' (paper)' : ''), { ...root, ...vars(m[3]) }]);
}
function resolve(expr, v) {      // 'var(--a, var(--b))' -> v.a ?? v.b
  const names = [...expr.matchAll(/--([a-z-]+)/g)].map((m) => m[1]);
  for (const n of names) if (v[n]) return v[n];
  return null;
}
function lab(hex) {               // CIE L*a*b*, D65
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x > 0.04045 ? ((x + 0.055) / 1.055) ** 2.4 : x / 12.92));
  const [x, y, z] = [(0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.95047,
    0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], (0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.08883];
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
const dE = (a, b) => Math.hypot(...lab(a).map((p, i) => p - lab(b)[i]));

test('every look has its three colors', () => {
  assert.ok(looks.length >= 25, `${looks.length} looks`);
  for (const id of ['cash-note', 'cash-note (paper)', 'cash-vault', 'cash-roll', 'cash-jade']) assert.ok(looks.some(([k]) => k === id), id);
  for (const [id, v] of looks) {
    for (const kind of ['normal', 'anomaly', 'offline']) assert.ok(resolve(SV_COLORS[kind], v), `${id}: ${kind}`);
  }
});

// dE 40 apart (CIE76): side by side, plainly different colors. Through 3.9.26
// Cash and Matrix had dE 0 (the same green), and Synth, Valentine's Day,
// Christmas and Tropical 31 to 39 between Anomaly and Offline.
const APART = 40;
test('in every look, Anomaly is plainly not Normal and not Offline (Cash and Matrix were the same green)', () => {
  for (const [id, v] of looks) {
    const [n, a, o] = ['normal', 'anomaly', 'offline'].map((k) => resolve(SV_COLORS[k], v));
    assert.ok(dE(a, n) >= APART, `${id}: Anomaly ${a} vs Normal ${n}: dE ${dE(a, n).toFixed(1)}`);
    assert.ok(dE(a, o) >= APART, `${id}: Anomaly ${a} vs Offline ${o}: dE ${dE(a, o).toFixed(1)}`);
    assert.ok(dE(n, o) >= APART, `${id}: Normal ${n} vs Offline ${o}: dE ${dE(n, o).toFixed(1)}`);
  }
  const cash = Object.fromEntries(looks)['cash'];
  assert.equal(resolve(SV_COLORS.anomaly, cash), '#FCD34D', "Cash's Anomaly is gold");
  assert.equal(resolve(SV_COLORS.normal, cash), '#34D399');
});

test('a look that kept its accent as Anomaly keeps it (Classic is unchanged)', () => {
  assert.equal(resolve(SV_COLORS.anomaly, root), root.amber);
});

// 3.9.29: the wide-screen pages draw their own Strike Velocity, and 3.9.27
// fixed only the phone's: there one burst still flattened every other bar, and
// Anomaly was still the look's accent (Gavin's Christmas clip, 2026-12-21).
// Both now draw from strike-velocity.js; the browser test checks the bars.
test('the wide-screen chart uses the same scale and colors as the phone chart', () => {
  const desk = fs.readFileSync(path.join(APP, 'ui', 'src', 'components', 'DesktopPages.jsx'), 'utf8');
  assert.match(desk, /import \{ rateNow, rateText, svScale, svKinds, SV_COLORS \} from '\.\.\/strike-velocity\.js';/);
  assert.doesNotMatch(desk, /spsMax/, 'no bar is scaled to the tallest one any more');
  assert.match(desk, /const svSc=svScale\(spsHist\.map/);
  assert.match(desk, /const svKs=svKinds\(spsHist\.map/); assert.match(desk, /data-kind=\{svKs\[i\]\}/); assert.match(desk, /background:SV_COLORS\[svKs\[i\]\]/);
  for (const kind of ['normal', 'anomaly', 'offline'])
    assert.match(desk, new RegExp(`<b data-kind="${kind}" style=\\{\\{background:SV_COLORS\\.${kind}\\}\\}/>`), `the legend's ${kind} dot`);
  assert.doesNotMatch(desk.slice(desk.indexOf('className="sv-leg"')).split('</div>')[0], /var\(--amber\)/);
});

// 3.9.53: with no rate from the pool yet, the hashrate over 2^32 stood there: "56994.6 shares/s" above bars of 0.6
test('the big number is the pool\'s own rate, else the newest bar\'s, and nobody makes one up', () => {
  const now = 1e12, bars = [{ ts: now - 120e3, sps: 0.7 }, { ts: now - 60e3, sps: 0.55 }];
  assert.equal(rateNow(0.6, bars, now), 0.6); assert.equal(rateNow(0, bars, now), 0.55, 'the pool has just started again'); assert.equal(rateNow(undefined, bars, now), 0.55);
  assert.equal(rateNow(0, [{ ts: now - 60e3, sps: 0 }], now), 0); assert.equal(rateNow(0, [{ ts: now - 3600e3, sps: 5 }], now), 0, 'an old bar is no news');
  for (const none of [[], null, undefined]) assert.equal(rateNow(0, none, now), null, 'nobody knows');
  const app = fs.readFileSync(path.join(APP, 'ui', 'src', 'App.jsx'), 'utf8'), desk = fs.readFileSync(path.join(APP, 'ui', 'src', 'components', 'DesktopPages.jsx'), 'utf8'), card = fs.readFileSync(path.join(APP, 'ui', 'src', 'components', 'cards', 'ShareCard.jsx'), 'utf8');
  assert.match(app, /const liveSps = rateNow\(currentSps, all\);/); assert.match(desk, /spsNow=rateNow\(shares\.sps1m,shares\.spsHistory\)/);
  assert.equal(rateNow(0, [...bars].reverse(), now), 0.55, 'whichever end is the newest'); assert.equal(rateNow(0, [null, bars[1]], now), 0.55);
  // both screens write it alike
  assert.deepEqual([0.575, 0.0167, 0, 1, 12.34, 2500, null].map((r) => rateText(r).join(' ')), ['34.5 shares/m', '1.0 shares/m', '0.0 shares/m', '1.0 shares/s', '12.3 shares/s', '2.50k shares/s', '— shares/m']);
  assert.match(app, /= rateText\(liveSps\);/); assert.match(desk, /=rateText\(spsNow\);/); for (const s of [card, desk]) assert.doesNotMatch(s, /4294967296/);
});
