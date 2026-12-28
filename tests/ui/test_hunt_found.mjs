// A block you found, on the Hunt card for a day (3.9.41). Gavin: "Do any of the hunt strike
// cards show something when a block is found?"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const UI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../danhaus93-solostrike/ui');
const at = (f) => pathToFileURL(path.join(UI, 'src', f)).href, src = (f) => fs.readFileSync(path.join(UI, 'src', f), 'utf8');
const { FOR_A_DAY, foundLately, huntFound, inTheWay } = await import(at('huntFound.js'));

const NOW = 1798150000000, HOUR = 3600000;
const block = (height, hours, more = {}) => ({ height, ts: NOW - hours * HOUR, hash: 'ab', ...more });

test('the newest block of your own from the last 24 hours', () => {
  assert.equal(FOR_A_DAY, 24 * HOUR);
  assert.equal(foundLately([block(900001, 2)], NOW).height, 900001);
  assert.equal(foundLately([block(900002, 5), block(900009, 1), block(900001, 20)], NOW).height, 900009, 'whatever order they come in');
  assert.equal(foundLately([block(900001, 23.99)], NOW).height, 900001);
  assert.equal(foundLately([block(900001, 24)], NOW), null, 'a day, no longer');
  assert.equal(foundLately([block(900001, -3)], NOW).height, 900001, 'a phone whose clock is behind still shows it');
  assert.equal(foundLately([{ height: 900001, timestamp: NOW - HOUR }], NOW).ts, NOW - HOUR, 'older versions wrote timestamp only');
  for (const none of [undefined, null, [], {}, [null], [{ height: 'x', ts: NOW }], [{ height: 900001 }]]) assert.equal(foundLately(none, NOW), null);
});

test('not one that was lost again, nor one solved elsewhere that paid you', () => {
  assert.equal(foundLately([block(900001, 1, { state: 'orphaned' })], NOW), null);
  assert.equal(foundLately([block(900001, 1, { external: true })], NOW), null);
  assert.equal(foundLately([block(900003, 1, { state: 'orphaned' }), block(900001, 3, { state: 'mature' })], NOW).height, 900001, 'the one before it stays');
});

test('it waits for the party to be closed; a preview goes first, for its minute', () => {
  const blocks = [block(900001, 1)], preview = { height: 947128, ts: NOW, until: NOW + 60000 };
  assert.equal(huntFound({ blocks, party: true, now: NOW }), null);
  assert.equal(huntFound({ blocks, now: NOW }).height, 900001);
  assert.equal(huntFound({ blocks, preview, party: true, now: NOW }), null);
  assert.equal(huntFound({ blocks, preview, now: NOW + 59000 }).height, 947128);
  assert.equal(huntFound({ blocks, preview, now: NOW + 60000 }).height, 900001);
  assert.equal(huntFound({ blocks: [], preview, now: NOW + 60000 }), null);
  const a = huntFound({ blocks, now: NOW }).key, b = huntFound({ blocks, now: NOW + HOUR }).key; assert.equal(a, b, 'the same block is the same celebration'); assert.equal(a, huntFound({ blocks: [block(900001, 1.2)], now: NOW }).key, 'its time set right, too');
  assert.notEqual(a, huntFound({ blocks: [block(900005, 0), ...blocks], now: NOW }).key);
});

test('strikes land beside what stands there', () => {
  const box = { x: 100, y: 200, w: 120, h: 150 };
  assert.ok(inTheWay(box, 150, 250)); assert.ok(inTheWay(box, 90, 250), 'with some room'); assert.ok(!inTheWay(box, 40, 250)); assert.ok(!inTheWay(box, 150, 120)); assert.ok(!inTheWay(null, 150, 250));
});

test('its words are there in every language, and the Hunt is given the block', () => {
  const words = src('i18n-cards.js').split('\n').find((l) => l.trim().startsWith("'BLOCK FOUND':")); assert.equal((words.match(/'[^']+'/g) || []).length, 19, 'eighteen languages and the English');
  const app = src('App.jsx'); assert.ok(app.includes('found={foundOnHunt}') && /<NonceField [^>]*found=\{found\}/.test(app)); assert.ok(/party: !!blockFoundCelebration/.test(app));
});

// The storms of the themes that have one of their own
let theme = ''; const good = () => { const o = { globalAlpha: 1 }; return new Proxy(o, { get: (t, k) => (k in t ? t[k] : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } }); };
globalThis.window = { __LS_COIN: 'bch' };
globalThis.document = { createElement: () => { const c = good(); return { width: 0, height: 0, getContext: () => c }; }, documentElement: { getAttribute: () => theme } };
globalThis.localStorage = { getItem: () => null };
globalThis.Image = class { constructor() { this.complete = true; this.naturalWidth = 400; this.naturalHeight = 400; } addEventListener() {} };
const S = await import(at('components/looks/strikes.js'));
const LOOKS = ['cash-note', 'cash-vault', 'cash-roll', 'cash-jade', 'cash-steam', 'steampunk'];

test('everything there lights up after one great strike, stays lit, and goes back when the day is over', () => {
  for (const t of LOOKS) for (const [W, H] of [[338, 330], [1180, 420]]) {
    theme = t; const s = S.createStrikes(t), c = good(), run = (secs) => { for (let i = 0; i < secs * 30; i++) s.step(c, W, H, 1, 1 / 30, i % 20 === 7 ? [{ f: 0.2 }] : []); };      // a share now and then
    run(2); assert.equal(s.look().lit, 0, t);
    const fired = s.look().fired; s.found(true); run(0.1); const q = s.look(); assert.ok(q.fired > fired && q.golden.length >= 1, `${t}: one great golden strike`);
    run(2); assert.equal(s.look().lit, s.look().targets, `${t} ${W}x${H}: all of it`);
    run(60); assert.equal(s.look().lit, s.look().targets, `${t}: for good`);
    s.found(true); run(0.1); assert.equal(s.look().lit, s.look().targets, 'told twice, it starts once');
    s.found(false); run(0.1); assert.equal(s.look().lit, 0, t);
  }
});

test('it lights up on the very first frame, too, whose clock can run a little backwards', () => {
  for (const t of LOOKS) { theme = t; const s = S.createStrikes(t), c = good(); s.found(true); s.step(c, 338, 330, 1, -0.012); for (let i = 0; i < 90; i++) s.step(c, 338, 330, 1, 1 / 30); assert.equal(s.look().lit, s.look().targets, t); }
});

test('Performance Mode\'s one picture has every light on', () => {
  for (const t of LOOKS) { theme = t; const s = S.createStrikes(t), c = good(); s.pose(c, 338, 330, 2); assert.equal(s.look().lit, 0, t); s.found(true); s.pose(c, 338, 330, 2); assert.equal(s.look().lit, s.look().targets, t); s.pose(c, 338, 330, 2); assert.equal(s.look().lit, s.look().targets, t); s.found(false); s.pose(c, 338, 330, 2); assert.equal(s.look().lit, 0, t); }
});
