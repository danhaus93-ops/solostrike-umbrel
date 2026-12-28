// The Nonce Field and the Hash Ticker show real shares (3.9.55): ui/src/hunt-shares.js, and the strands of hash-rain.js.
// Gavin: "They almost appear to be just for visual looks", and: "Everything needs to be accurate, real and functional!"
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { NONCES, cellOf, fieldOf, forgetShares, hashOf, huntRate, knownShares, lifeOf, lightMap, lightOf, noteShare, passesOf, shareAt, sharesStale, sharesTaken, spotOf, startOf, takeShares, zerosIn, zerosOf } from '../../danhaus93-solostrike/ui/src/hunt-shares.js';
import { LARGE, RAIN, createRain, placeRain } from '../../danhaus93-solostrike/ui/src/hash-rain.js';
import { GOLD, heardBeats, onBeatSoon } from '../../danhaus93-solostrike/ui/src/share-beat.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike'), api = createRequire(import.meta.url)(path.join(ROOT, 'api', 'src', 'hunt-shares.js')), none = () => new Promise(() => {}), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chance = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
beforeEach(() => { forgetShares(); huntRate(1.2e12); });

test('a difficulty and the hash it comes from: the page and the server say the same, and the zeros are right', () => {
  // the difficulty that all blocks had to have in late December 2026, and that of the first ones
  assert.equal(zerosOf(134.68e12), 19); assert.equal(startOf(134.68e12).slice(0, 19), '0'.repeat(19)); assert.deepEqual([zerosOf(1), startOf(1).slice(0, 14)], [8, '00000000ffff00']); assert.deepEqual([zerosOf(0), startOf(0)], [0, '']);
  const rnd = chance(5); for (let i = 0; i < 2000; i++) { const d = 10 ** (rnd() * 18 - 3), h = startOf(d); assert.equal(h, api.startOf(d)); assert.equal(h.length, 28); assert.equal(zerosIn(h), zerosOf(d), `${d}: ${h}`); }
  for (let z = 6; z < 24; z++) { const d = (65535 / 16 ** (12 - z)); assert.ok(zerosOf(d * 1.0001) === zerosIn(startOf(d * 1.0001)) && zerosOf(d * 0.9999) === zerosIn(startOf(d * 0.9999)), `at ${z} zeros`); }
  assert.equal(hashOf({ hash: '00000000000000ab12cd', d: 9 }), '00000000000000ab12cd'); assert.equal(hashOf({ hash: '', d: 134.68e12 }).length, 24, 'only what is certain of it'); assert.equal(hashOf({ d: 0 }), '');
});
test('the field: every nonce has its place, in reading order, and all blocks have as many', () => {
  for (const [W, H] of [[326, 356], [326, 178], [256, 162], [376, 145], [360, 127], [674, 492], [540, 190], [1100, 700], [1800, 1300], [330, 94]]) {
    const f = fieldOf(W, H), [cols, rows] = f, w = W / cols, h = H / rows; assert.ok([cols, rows].every((n) => Number.isInteger(Math.log2(n))), 'a power of two'); assert.ok(w / h > 0.55 && w / h < 1.8, `${W} × ${H}: blocks of ${w.toFixed(1)} × ${h.toFixed(1)}`); assert.ok(Math.min(w, h) > 3.4, 'large enough to be seen');
    assert.deepEqual([cellOf(0, f), cellOf(NONCES - 1, f), cellOf(NONCES / 2, f)], [0, cols * rows - 1, (cols * rows) / 2]); const rnd = chance(9), seen = new Map(); let last = -1;
    for (let i = 0; i < 4000; i++) { const c = cellOf(Math.floor(rnd() * NONCES), f); seen.set(c, (seen.get(c) || 0) + 1); } assert.ok(Math.max(...seen.keys()) < cols * rows);
    for (let k = 0; k < 500; k++) { const c = cellOf((NONCES / 500) * k, f); assert.ok(c >= last); last = c; }
    const p = spotOf(0x9546a142, W, H), c = cellOf(0x9546a142, f); assert.ok(p.x > 0 && p.x < W && p.y > 0 && p.y < H); assert.deepEqual([Math.floor(p.x / w), Math.floor(p.y / h)], [c % cols, Math.floor(c / cols)]);
  }
  assert.equal(passesOf(1.2e12).toFixed(0), '279', 'a Bitaxe goes through all of them so often in a second'); assert.equal(passesOf(0), 0);
});
test('a light is where its share’s nonce was, golden if it is a great one, and it fades until its time is over', () => {
  const now = 1e12, f = [64, 64], at = (n, o = {}) => ({ at: now, nonce: n, d: 1000, f: 0, best: false, ...o }), px = (m, n) => [...m.slice(cellOf(n, f) * 4, cellOf(n, f) * 4 + 4)];
  const m = lightMap([at(5e8, { at: now - 60e3 }), at(3e9, { f: 0.9, at: now - 60e3 }), at(1e9, { at: now - lifeOf(0) }), at(null)], f, now, GOLD); const [a, ag] = px(m, 5e8), [b, bg] = px(m, 3e9); assert.ok(a > 60 && !ag, `${a}`); assert.ok(b > a && bg === 255); assert.deepEqual(px(m, 1e9), [0, 0, 0, 0], 'its time is over'); assert.deepEqual(px(m, 2e9), [0, 0, 0, 0]);
  let lit = 0; for (let i = 0; i < m.length; i += 4) if (m[i]) lit++; assert.equal(lit, 2, 'and nowhere else is one lit');
  let was = 2; for (let k = 0; k < 200; k++) { const l = lightOf({ at: now - (lifeOf(0.3) * k) / 200, f: 0.3 }, now); assert.ok(l < was && l > 0); was = l; } assert.ok(was < 0.03, `${was}: it goes out gently`); assert.equal(lightOf({ at: now - lifeOf(0.3) - 1, f: 0.3 }, now), 0);
  assert.deepEqual([lifeOf(0) / 60e3, Math.round(lifeOf(0.5) / 60e3), lifeOf(1) / 3600e3], [10, 120, 24]); for (const x of [0, 0.2, 0.55, 1]) assert.equal(lifeOf(x), api.lifeOf(x));
});
test('a finger finds the share under it', () => {
  const now = 1e12, W = 326, H = 178, all = [5e8, 1.7e9, 3.9e9].map((nonce, i) => ({ at: now - 5e3, nonce, d: i + 1, f: 0 }));
  for (const s of all) { const p = spotOf(s.nonce, W, H), hit = shareAt(all, p.x + 6, p.y - 5, W, H, now); assert.equal(hit.share, s); assert.deepEqual([hit.x, hit.y], [p.x, p.y]); }
  const p = spotOf(all[0].nonce, W, H); assert.equal(shareAt(all, p.x, p.y + 40, W, H, now), null); assert.equal(shareAt([{ ...all[0], at: now - 700e3 }], p.x, p.y, W, H, now), null, 'one that is out can’t be found'); assert.equal(shareAt([], 5, 5, W, H, now), null);
});
test('the server’s list and the beats make one list, in which none is twice', () => {
  const t = Date.now(), from = { now: t + 7e6, names: ['a.rig', 'b.rig'], shares: [[t + 7e6 - 5000, 1000, 11, '00000000000a11', 0, 0.1, 0], [t + 7e6 - 900, 5e9, 12, '00000000000000b2', 1, 0.8, 1], null, [0, 1, 1, 'ff', 0, 0, 0]] };
  noteShare({ id: 51, d: 5e9, n: 1, best: true, nonce: 12, hash: '00000000000000b2', who: 'b.rig' }, t - 880); noteShare({ id: 52, d: 700, n: 3, best: false, nonce: 13, hash: '', who: 'a.rig' }, t - 100);
  const was = sharesTaken(); takeShares(from, t); assert.equal(sharesTaken(), was + 1); const l = knownShares(t, null); assert.deepEqual(l.map((s) => [s.nonce, s.who, s.best]), [[11, 'a.rig', false], [12, 'b.rig', true], [13, 'a.rig', false]]);
  assert.ok(Math.abs(l[0].at - (t - 5000)) < 2, 'the server’s clock may be another'); assert.equal(l[2].hash, startOf(700).slice(0, zerosOf(700) + 5)); assert.equal(noteShare({ id: 52, d: 700, nonce: 13 }, t), l[2], 'a beat is noted once'); assert.equal(noteShare({ id: 53, d: 700, nonce: null, hash: '' }, t), null, 'the log told nothing of it');
  for (const bad of [null, {}, { shares: 5 }, { names: [], shares: 'x' }]) takeShares(bad, t); assert.equal(knownShares(t, null).length, 3);
  assert.equal(knownShares(t + 601e3, null).some((s) => s.f < 0.05), false, 'ordinary ones go after ten minutes');
});
test('the list is asked for once, again when the line was down, and not all the time when there is no answer', async () => {
  let asked = 0; const t = Date.now(), get = () => { asked++; return Promise.resolve({ ok: true, json: () => Promise.resolve({ now: t, names: ['a'], shares: [[t - 1000, 9000, 5, '0000000000071111', 0, 0, 0]] }) }); };
  knownShares(t, get); knownShares(t, get); await sleep(5); knownShares(t, get); assert.equal(asked, 1); assert.equal(knownShares(t, get).length, 1); sharesStale(); knownShares(t, get); await sleep(5); assert.equal(asked, 2); assert.equal(knownShares(t, get).length, 1);
  forgetShares(); let n = 0; const dead = () => { n++; return Promise.reject(new Error('no')); }; for (let i = 0; i < 50; i++) { knownShares(t + i * 1000, dead); await null; await null; await null; await null; } assert.ok(n >= 3 && n <= 5, `${n} times in fifty seconds`);
});
test('what comes with a beat', () => {
  const got = [], stop = onBeatSoon((b) => got.push(b)); heardBeats([[900, 5, 7e6, 0, [['r', 4, 7e6]], [4294967295, '0000000000001f2b3c4d5e6f7081', 'x.r']], [1300, 1, 9000, 0, 0, [0, '', 'x.y']], [1700, 1, 9000, 0], [2100, 1, 9000, 0, 0, 'x'], [2500, 1, 9000, 0, 0, [-1, 'zz', 5]]]); stop();
  assert.deepEqual(got.map((b) => [b.nonce, b.hash, b.who]), [[4294967295, '0000000000001f2b3c4d5e6f7081', 'x.r'], [0, '', 'x.y'], [null, '', ''], [null, '', ''], [null, '', '']]);
});

const strands = (r) => r.columns.flatMap((c) => c.drops), some = (n, rnd = chance(3)) => Array.from({ length: n }, (_, i) => { const d = 1000 / Math.max(1e-7, rnd()); return { at: i, d, hash: startOf(d), nonce: i }; });
test('every strand of the Hash Ticker is the beginning of a share’s hash, of the latest ones', () => {
  const rnd = chance(21), r = createRain(rnd), all = some(200); let told = 0;
  for (let i = 0; i < 1500; i++) {
    r.step(1 / 30, 326, 200, 1.2, all); if (i % 25) continue;
    for (const d of strands(r)) { assert.ok(d.of.hash.startsWith(d.chars), `${d.chars} of ${d.of.hash}`); assert.ok(d.chars.length > zerosIn(d.of.hash) + 1, 'its zeros and what comes after them'); assert.ok(all.indexOf(d.of) >= 140, 'one of the last sixty'); told++; }
    for (const c of r.columns) for (let k = 1; k < c.drops.length; k++) assert.ok(c.drops[k].y > c.drops[k - 1].y + c.drops[k - 1].chars.length * RAIN.h, 'none runs through another');
  }
  assert.ok(told > 500, `${told}`); assert.ok(r.columns.length >= 10);
});
test('it is full from the first moment on, and with no shares nothing falls', () => {
  const r = createRain(chance(4)); r.step(0, 326, 200, 1.2, []); assert.equal(strands(r).length, 0); for (let i = 0; i < 200; i++) r.step(0.05, 326, 200, 1.2, []); assert.equal(strands(r).length, 0);
  r.step(0.016, 326, 200, 1.2, some(3)); assert.ok(strands(r).length >= 10, `${strands(r).length}`); const low = strands(r).filter((d) => d.y + d.chars.length * RAIN.h > 80).length; assert.ok(low >= 6, 'and not only at the upper edge');
});
test('a share that lands comes with its own hash, the better the larger, and a finger finds it, and every other strand', () => {
  const r = createRain(chance(8)), W = 326, H = 200, all = some(5), share = (f, d) => ({ f, d, hash: startOf(d), nonce: 1 }); r.step(0.016, W, H, 1.2, all);
  const s = [share(0.1, 5e3), share(0.3, 5e6), share(0.9, 5e9)], at = s.map((o) => r.land({ hash: o.hash, f: o.f, share: o }, W, 160)); assert.deepEqual(r.fresh.map((f) => LARGE[f.size]), LARGE); for (const f of r.fresh) assert.ok(f.share.hash.startsWith(f.chars) && f.zeros === zerosIn(f.share.hash) && f.chars.length === f.zeros + 6);
  assert.ok(at.every((p) => p.x > 0 && p.x < W && p.y > 40 && p.y < 160)); s.forEach((o, i) => { const hit = r.at(at[i].x + 3, at[i].y - 20); assert.ok(hit && s.includes(hit.of)); if (at.every((q, k) => k === i || Math.abs(q.x - at[i].x) > 24)) assert.equal(hit.of, o); });
  const c = r.columns.find((q) => r.fresh.every((f) => Math.abs(f.x - q.x) > 40) && q.drops.some((d) => d.y + 30 > 0)), d = c.drops.find((q) => q.y + 30 > 0); const hit = r.at(c.x + 4, d.y + 30); assert.equal(hit.of, d.of); assert.equal(hit.x, c.x);
  assert.equal(r.land({ hash: '', f: 1 }, W, 160), null); assert.equal(createRain().at(5, 5), null);
  for (let i = 0; i < 40; i++) r.land({ hash: startOf(1e4), f: 0, share: null }, W, 160); assert.ok(r.fresh.filter((f) => !f.gone).length <= 9, 'never so many that they can’t be read'); assert.ok(r.fresh.some((f) => f.share === s[2] && !f.gone), 'the ordinary ones make room first');
  for (let i = 0; i < 1200; i++) r.step(1 / 30, W, H, 1.2, all); assert.equal(r.fresh.length, 0, 'they fall out at the foot');
});
test('nothing is drawn that isn’t one of the sixteen digits', () => {
  const r = createRain(chance(2)), put = []; r.step(0.5, 326, 200, 140, some(80)); r.land({ hash: startOf(2.4e9), f: 0.7, share: null }, 326, 160, { shown: 1 });
  const row = (y, w = 9, h = 14, m = 1) => ({ y, w, h, m }), large = LARGE.map((size, i) => ({ size, step: size * 1.02, w: 10, cw: 12, gold: row(50 + i * 60, 20), rest: row(80 + i * 60, 12), coin: { x: 400, y: 50, w: 20, h: 20, m: 3 } }));
  placeRain(r.columns, r.fresh, 200, { at: [row(4), row(20)], w: 9, dpr: 1, large }, (...a) => put.push(a)); assert.ok(put.length > 200); assert.ok(put.every((a) => a.slice(0, 7).every(Number.isFinite)), 'every one has a place on the sheet'); assert.equal(put.filter((a) => a[0] === 400).length, 1, 'one coin, at the new share’s end');
});
test('in both pictures nothing is made up any more', () => {
  const src = (f) => fs.readFileSync(path.join(ROOT, 'ui', 'src', f), 'utf8'), app = src('App.jsx'), hunt = app.slice(app.indexOf('function NonceField('), app.indexOf('function HuntPanel('));
  for (const [name, text] of [['nonce-field-webgl.js', src('nonce-field-webgl.js')], ['hunt-shares.js', src('hunt-shares.js')], ['HuntLines.jsx', src('components/hunt/HuntLines.jsx')]]) assert.ok(!/Math\.random/.test(text), `${name} has something by chance`);
  assert.equal((src('hash-rain.js').match(/Math\.random/g) || []).length, 1, 'where a strand falls and which share’s it is, nothing else'); assert.ok(!/goldIdx|isWinner|nonceBlocks/.test(hunt + src('hash-rain.js')));
  const plain = hunt.slice(hunt.indexOf('// ─── Nonce Field'), hunt.indexOf('// ─── Lightning Strike Field')); assert.ok(plain.length > 1500 && /drawNonceField = /.test(plain)); assert.ok(!/Math\.random/.test(plain), 'the plain canvas has only the shares, too');
});
