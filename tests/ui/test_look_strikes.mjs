// The Hunt's "The Strike" in LoneStrike Cash's own looks and in Steampunk (3.9.40): the lightning
// strikes something of the look's own. Gavin: "What about in hunt he lightening strike? Should it
// also match the overall theme of each?"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const UI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../danhaus93-solostrike/ui');
const at = (f) => pathToFileURL(path.join(UI, 'src', f)).href, src = (f) => fs.readFileSync(path.join(UI, 'src', f), 'utf8');

let theme = 'cash-note', seen = []; const asked = new Set();
const good = (v) => typeof v !== 'number' || Number.isFinite(v);
const context = () => { const o = { globalAlpha: 1 }; return new Proxy(o, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 10 }) : /^getImageData$/.test(String(k)) ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : /Gradient$/.test(String(k)) ? (...a) => { assert.ok(a.every(good), `${String(k)}(${a})`); return { addColorStop(q, v) { assert.ok(q >= 0 && q <= 1 && !/NaN|undefined/.test(v), `${q} ${v}`); } }; } : (...a) => { assert.ok(a.every(good), `${String(k)}(${a})`); seen.push([String(k), ...a.map((v) => (typeof v === 'object' ? 'x' : typeof v === 'number' ? v.toFixed(3) : v))].join(' ')); }), set: (t, k, v) => { assert.ok(good(v), `${String(k)} = ${v}`); t[k] = v; return true; } }); };
const canvas = () => { const c = context(); return { width: 0, height: 0, getContext: () => c }; };
globalThis.window = { __LS_COIN: 'bch' };
globalThis.document = { createElement: canvas, documentElement: { getAttribute: () => theme } };
globalThis.localStorage = { getItem: () => null };
globalThis.Image = class { constructor() { this.complete = true; this.naturalWidth = 400; this.naturalHeight = 400; } set src(v) { this.at = v; asked.add(`${theme} ${v}`); } get src() { return this.at; } addEventListener() {} };
const S = await import(at('components/looks/strikes.js'));
const LOOKS = ['cash-note', 'cash-vault', 'cash-roll', 'cash-jade', 'cash-steam', 'steampunk'], SIZES = [[338, 330], [318, 190], [338, 540], [300, 150], [900, 300], [1180, 420]];

test('the four looks and Steampunk have a Strike of their own, the other themes the lightning they had', () => {
  for (const t of LOOKS) { theme = t; assert.ok(S.ownStrikes(), t); assert.ok(S.createStrikes(), t); }
  for (const t of ['classic', 'emerald', 'cash', 'christmas', '']) { theme = t; assert.ok(!S.ownStrikes(), t); assert.equal(S.createStrikes(), null, t); }
  const app = src('App.jsx'); assert.ok(app.includes('useMemo(ownStrikes, [])') && app.includes('lightning'), 'the Hunt asks for it');
});

test('on every card, small or wide, there is something to strike, and nothing is drawn at a place that is none', () => {
  for (const t of LOOKS) for (const [W, H] of SIZES) { theme = t; const s = S.createStrikes(t), c = context(); for (let i = 0; i < 240; i++) for (const p of s.step(c, W, H, 2, 1 / 30, i % 12 ? [] : [{ f: (i % 60) / 60, gold: i % 48 === 0 }])) assert.ok(p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H, `${t} ${W}x${H}: at ${p.x}, ${p.y}`); const q = s.look(); assert.ok(q.targets >= 3, `${t} ${W}x${H}: ${q.targets}`); assert.ok(q.fired >= 6, `${t} ${W}x${H}: ${q.fired} strikes in eight seconds`); assert.ok(q.bolts < 8 && q.chips < 160, JSON.stringify(q)); }
});

// Gavin, Dec 27: "Should we have the pick axe strike and bolts match the actual shares?"
test('it strikes when a share lands, once for each, and never by itself', () => {
  for (const t of LOOKS) {
    theme = t; const s = S.createStrikes(t), c = context(); for (let i = 0; i < 900; i++) assert.deepEqual(s.step(c, 338, 330, 1, 1 / 30), []); assert.equal(s.look().fired, 0, `${t}: half a minute without a share`);
    let n = 0; for (let i = 0; i < 600; i++) { const k = i % 9 ? 0 : 1; n += k; assert.equal(s.step(c, 338, 330, 1, 1 / 30, k ? [{ f: 0.1 }] : []).length, k); } assert.equal(s.look().fired, n, t);
    // more at once than there are things to strike: none goes without
    assert.equal(s.step(c, 338, 330, 1, 1 / 30, Array.from({ length: 40 }, () => ({ f: 0.5 }))).length, 40); assert.equal(s.look().fired, n + 40, t);
  }
});

// Steampunk's was a row of Tesla coils. Gavin, Dec 24: "It looks cool however seems redundant with the pulse mesh?"
test('Steampunk has a town with a clock tower, not the coils of its Pulse; golden bolts go into the tower only', () => {
  const file = src('components/looks/strikes.js'); assert.ok(/steam\/clock\.webp/.test(file) && /steam\/town\.webp/.test(file)); assert.ok(!/steam\/coil/.test(file));
  for (const t of ['steampunk', 'cash-steam']) for (const [W, H] of [SIZES[0], SIZES[5]]) { theme = t; const s = S.createStrikes(t), c = context(), at = new Set(); for (let i = 0; i < 900; i++) { s.step(c, W, H, 1, 1 / 10, i % 4 ? [] : [{ f: 0.7, gold: i % 8 === 0 }]); s.look().golden.forEach((q) => at.add(q)); } assert.deepEqual([...at], [s.look().targets - 1], `${t} ${W}x${H}`); }
  theme = 'cash-vault'; const v = S.createStrikes(theme), c = context(), at = new Set(); for (let i = 0; i < 900; i++) { v.step(c, 338, 330, 1, 1 / 10, i % 4 ? [] : [{ f: 0.7, gold: i % 8 === 0 }]); v.look().golden.forEach((q) => at.add(q)); } assert.ok(at.size > 1, 'elsewhere they go anywhere');
});

test('in Performance Mode it is one picture, the same every time; Steampunk\'s clock goes on by the minute', () => {
  const Real = Date; let now = 1798148000000; globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } };
  try {
    const shot = (t) => { const s = S.createStrikes(t), c = context(); s.pose(c, 338, 330, 2); seen = []; s.pose(c, 338, 330, 2); return seen.join('|'); };
    for (const t of LOOKS) { theme = t; now = 1798148000000; const a = shot(t); assert.ok(a.length > 300, t); now += 5000; assert.equal(shot(t), a, t); now += 60000; if (/steam/.test(t)) assert.notEqual(shot(t), a, t); else assert.equal(shot(t), a, t); }
  } finally { globalThis.Date = Real; }
});

test('each strikes with its own things', () => {
  const own = { 'cash-note': /^\/note\//, 'cash-vault': /^\/(vault\/|steam\/storm-valley)/, 'cash-roll': /^\/(roll\/|steam\/storm-valley)/, 'cash-jade': /^\/(jade\/|steam\/storm-valley)/, 'cash-steam': /^\/steam\//, steampunk: /^\/steam\// };
  assert.ok(asked.size > 8); for (const q of asked) { const [t, f] = q.split(' '); if (own[t]) assert.match(f, own[t], q); assert.ok(fs.existsSync(path.join(UI, 'public', f.split('?')[0])), f); }
});

// Gavin, Dec 24: "For the Hunt card. Should remove the other animations [...] I mean for the BCH app",
// "Lets keep the lightining strike and pick axe."
test('LoneStrike Cash has the pickaxe and the lightning to choose from, LoneStrike all four; the pickaxe is Cash\'s first', () => {
  const app = src('App.jsx'), i = app.indexOf('const HUNT_ANIM_OPTIONS = '), j = app.indexOf('function saveHuntAnim'); assert.ok(i > 0 && j > i);
  const of = (cash, saved) => { let kept = saved; const store = { getItem: () => kept, setItem: (k, v) => { kept = v; } }; return new Function('IS_CASH', 'localStorage', 'LS_HUNT_ANIM', app.slice(i, j) + '; return [HUNT_ANIM_OPTIONS.map((o) => o.id), loadHuntAnim()];')(cash, store, 'x'); };
  assert.deepEqual(of(true, null), [['pickaxe', 'lightning'], 'pickaxe']); assert.equal(of(true, 'lightning')[1], 'lightning');
  for (const gone of ['noncefield', 'ticker', 'what']) assert.equal(of(true, gone)[1], 'pickaxe', gone);
  assert.deepEqual(of(false, null)[0].sort(), ['lightning', 'noncefield', 'pickaxe', 'ticker']); for (const v of of(false, null)[0]) assert.equal(of(false, v)[1], v); assert.equal(of(false, 'sonar')[1], 'lightning');
});
