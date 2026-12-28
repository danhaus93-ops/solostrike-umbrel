// What the dashboard lets be heard, and when (3.9.51, sounds.js). The sounds themselves are test_sounds_browser.py's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const UI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui');
const kept = {}; globalThis.localStorage = { getItem: (k) => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); } };
const { KINDS, createEar, heard, loadSounds, quiet, saveSounds, setOf } = await import(path.join(UI, 'src', 'sounds.js'));

const MIN = 60e3, T = Date.UTC(2026, 11, 26, 18), TH = 1e12;
const state = (o = {}) => ({ _loaded: true, shares: { acceptedCount: 100 }, bestshare: 4e10, hashrate: { current: 140 * TH }, workers: [{ name: 'a.s19', status: 'online' }, { name: 'a.axe', status: 'online' }], blocks: [], ...o });
const kinds = (l) => l.map((x) => x[0]);

test('off until they are switched on, and a share only when it is picked', () => {
  const s = loadSounds(); assert.equal(s.on, false); assert.equal(s.hit, false); for (const k of KINDS.filter((x) => x !== 'hit')) assert.equal(s[k], true, k);
  saveSounds({ on: true, vol: 30, lost: false }); assert.deepEqual([loadSounds().on, loadSounds().vol, loadSounds().lost, loadSounds().best], [true, 30, false, true]);
  for (const bad of ['', '{', 'null', '[]', '7', '{"on":"yes","vol":"loud","best":1}']) { kept.ls_sounds_v1 = bad; const b = loadSounds(); assert.deepEqual([b.on, b.vol, b.best], [false, 70, true], bad); }
  kept.ls_sounds_v1 = '{"vol":900}'; assert.equal(loadSounds().vol, 100); kept.ls_sounds_v1 = '{"vol":-4}'; assert.equal(loadSounds().vol, 0);
});

test('each look has its own set', () => {
  assert.equal(setOf('classic', false), 'btc'); assert.equal(setOf('steampunk', false), 'steam'); assert.equal(setOf('cash-steam', true), 'steam'); assert.equal(setOf('cash-vault', true), 'cash'); assert.equal(setOf(null, false), 'btc'); assert.equal(setOf(null, true), 'cash');
});

test('nothing goes silent by itself: the quiet at night has to be picked (3.9.56), and who has it keeps it', () => {
  delete kept.ls_sounds_v1; assert.equal(loadSounds().night, false); const s = saveSounds({ on: true }), late = new Date(2026, 11, 27, 22, 33); assert.equal(s.night, false); assert.equal(quiet(s, late), false); assert.equal(heard('best', s, late), true);
  kept.ls_sounds_v1 = '{"on":true,"night":true}'; assert.equal(loadSounds().night, true); assert.equal(quiet(loadSounds(), late), true); assert.equal(quiet({ ...loadSounds(), on: false }, late), false); assert.equal(saveSounds({ night: false }).night, false); assert.equal(heard('best', loadSounds(), late), true);
});

test('at night only your own block', () => {
  const s = { on: true, night: true, hit: true, best: true, block: true, lost: false }, at = (h) => new Date(2026, 11, 26, h, 30);
  assert.equal(heard('best', s, at(12)), true); assert.equal(heard('best', s, at(22)), false); assert.equal(heard('best', s, at(6)), false); assert.equal(heard('best', s, at(7)), true);
  assert.deepEqual([21, 22, 0, 6, 7].map((h) => quiet(s, at(h))), [false, true, true, true, false]);
  assert.equal(heard('block', s, at(3)), true); assert.equal(heard('best', { ...s, night: false }, at(3)), true); assert.equal(heard('lost', s, at(12)), false); assert.equal(heard('block', { ...s, on: false }, at(12)), false);
});

test('what was there when the page came is no news', () => {
  const ear = createEar(); assert.deepEqual(ear({ shares: {} }, { now: T }), [], 'nothing is loaded yet');
  assert.deepEqual(ear(state(), { now: T }), []); assert.deepEqual(ear(state(), { now: T + 5e3 }), []);
  // the connection was gone: it begins anew
  assert.deepEqual(ear(state(), { now: T + 9e3, connected: false }), []); assert.deepEqual(ear(state({ bestshare: 9e11 }), { now: T + 20e3 }), []);
  assert.deepEqual(kinds(ear(state({ bestshare: 9e12 }), { now: T + 25e3 })), ['best']);
});

test('a share is heard on its own beat (3.9.54): what the pool’s numbers say is not one', () => {
  const ear = createEar(); ear(state(), { now: T }); assert.deepEqual(ear(state({ shares: { acceptedCount: 160 } }), { now: T + 5e3 }), []);
});

test('the bells for a new best share come with its beat, once, whichever is here first', () => {
  const hr = 140 * TH, at = (ear, best, t) => ear(state({ bestshare: best }), { now: T + t });
  // the beat first: the numbers that come after it say nothing any more
  const a = createEar(); at(a, 4e10, 0); assert.equal(a.best(9e11, hr, T + 4e3), true); assert.deepEqual(at(a, 9e11, 5e3), []); assert.equal(a.due(), false);
  // the numbers first: they wait for it, and it takes the bells
  const b = createEar(); at(b, 4e10, 0); const [[kind, wait]] = at(b, 9e11, 5e3); assert.equal(kind, 'best'); assert.ok(wait > 1800, 'a share is told 1.8 s after it landed'); assert.equal(b.best(9e11, hr, T + 6e3), true); assert.equal(b.due(), false);
  // no beat comes: they are heard all the same
  const c = createEar(); at(c, 4e10, 0); at(c, 9e11, 5e3); assert.equal(c.due(), true); assert.equal(c.due(), false);
  // none that any hour brings, none within a minute, none before the pool is known
  const d = createEar(); assert.equal(d.best(9e11, hr, T), false); at(d, 4e7, 0); assert.equal(d.best(9e7, hr, T + 1e3), false); assert.equal(d.best(3e11, hr, T + 2e3), true); assert.equal(d.best(4e11, hr, T + 9e3), false);
});

test('a best share: a real one, and not each of a run', () => {
  const ear = createEar(), at = (best, t, o = {}) => kinds(ear(state({ bestshare: best, ...o }), { now: T + t }));
  at(4e7, 0); assert.deepEqual(at(9e7, 5e3), []);                    // 140 TH/s bring 1.2e8 in any hour
  assert.deepEqual(at(3e11, 10e3), ['best']); assert.deepEqual(at(4e11, 15e3), [], 'within a minute'); assert.deepEqual(at(5e11, 80e3), ['best']);
  assert.deepEqual(at(0, 200e3), []); assert.deepEqual(at(9e11, 300e3), [], 'the first after a reset'); assert.deepEqual(at(9e12, 400e3), ['best']);
  // a small miner: what it takes is little, too
  const small = createEar(); small(state({ bestshare: 1e8, hashrate: { current: 1.2 * TH } }), { now: T }); assert.deepEqual(kinds(small(state({ bestshare: 2e9, hashrate: { current: 1.2 * TH } }), { now: T + 5e3 })), ['best']);
});

test('miners that go and come back; not while the pool has just started, and no rental', () => {
  const ear = createEar(), w = (a, b, more = []) => ({ workers: [{ name: 'a.s19', status: a }, { name: 'a.axe', status: b }, ...more] }), at = (o, t) => ear(state(o), { now: T + t });
  at(w('online', 'online'), 0); assert.deepEqual(at(w('offline', 'online'), 30e3), []); assert.deepEqual(at(w('online', 'online'), 60e3), []);
  assert.deepEqual(at(w('offline', 'online'), 100e3), [['lost', 0]]); assert.deepEqual(at(w('offline', 'online'), 105e3), []); assert.deepEqual(at(w('online', 'online'), 200e3), [['back', 0]]);
  assert.deepEqual(at(w('offline', 'offline'), 300e3), [['lost', 0]], 'two at once are heard once'); assert.deepEqual(at(w('online', 'offline'), 400e3), [['back', 0]]); assert.deepEqual(at(w('offline', 'online'), 500e3), [['lost', 0], ['back', 1600]]);
  // a new miner is told of; one that is taken off the list is not
  assert.deepEqual(at(w('offline', 'online', [{ name: 'a.new', status: 'online' }]), 600e3), [['back', 0]]); assert.deepEqual(at(w('offline', 'online'), 700e3), []);
  // a rental comes and goes as it was booked
  const r = [{ name: 'a.braiins', status: 'online' }], R = { rentals: [{ name: 'a.braiins' }] };
  assert.deepEqual(at({ ...w('offline', 'online', r), ...R }, 800e3), []); assert.deepEqual(at(w('offline', 'online', [{ name: 'a.braiins', status: 'offline' }]), 900e3), []);
});

test('a block on Pulse: just now, once, and not your own', () => {
  const secs = (t) => Math.round((T + t) / 1000), ear = createEar(), peer = (k, height, t, o = {}) => ({ pubkey: k, lastStrike: height ? { height, ts: secs(t) } : null, ...o });
  const at = (peers, t, o = {}) => kinds(ear(state({ networkStats: { enabled: true, peers }, ...o }), { now: T + t }));
  at([peer('a', 900, -5 * 3600e3), peer('b', null)], 0); assert.deepEqual(at([peer('a', 900, -5 * 3600e3), peer('b', null)], 5e3), []);
  assert.deepEqual(at([peer('a', 900, 0), peer('b', 950, 60e3)], 90e3), ['pulse']); assert.deepEqual(at([peer('a', 900, 0), peer('b', 950, 60e3)], 95e3), []);
  assert.deepEqual(at([peer('b', 950, 60e3), peer('c', 700, -9 * 86400e3)], 100e3), [], 'somebody joined who found one last week');
  assert.deepEqual(at([peer('d', 951, 100e3, { isOwn: true })], 110e3), []); assert.deepEqual(at([peer('e', 952, 100e3, { filtered: true })], 120e3), []);
  assert.deepEqual(at([peer('f', 953, 120e3)], 130e3, { blocks: [{ height: 953 }] }), [], 'the same block as yours'); assert.deepEqual(kinds(ear(state({ networkStats: { enabled: false, peers: [peer('g', 960, 130e3)] } }), { now: T + 140e3 })), []);
});

test('whatever the pool sends, it does not break', () => {
  const ear = createEar(); for (const s of [null, {}, { _loaded: true }, { _loaded: true, workers: null, shares: null, networkStats: null }, { _loaded: true, workers: [null, {}], shares: { acceptedCount: 'x' }, bestshare: NaN, networkStats: { enabled: true, peers: [null, {}] }, rentals: [null], blocks: [null] }]) assert.deepEqual(ear(s, { now: T }), []);
});
