// The rental card's scene in each of LoneStrike Cash's looks (3.9.40): Tip the Scales, Crack the
// Vault, Royal Flush, Break the Seals, and Steampunk's Make It Rain; and Break the Block (3.9.55), the green
// look's and that of all of LoneStrike's themes but Steampunk. A share and a block do the same in all of them.
// The card itself, in a browser, is test_rental_card_browser.py's (--look).
//
//   node --test tests/ui/test_look_rentals.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// a canvas that draws nothing, but says when it is handed something that is no number
const bad = [], calls = [], gradient = { addColorStop: (q) => { if (!(q >= 0 && q <= 1)) bad.push(`addColorStop ${q}`); } };
let keep = false;
const NUMS = new Set(['moveTo', 'lineTo', 'arc', 'translate', 'scale', 'rotate', 'fillRect', 'strokeRect', 'bezierCurveTo', 'quadraticCurveTo', 'ellipse', 'rect', 'arcTo', 'transform', 'setTransform', 'createLinearGradient', 'createRadialGradient']);
const ctx = new Proxy({}, {
  get: (o, k) => (k in o ? o[k] : (...a) => {
    if (keep) calls.push(`${String(k)}(${a.map((v) => (typeof v === 'number' ? v.toFixed(3) : typeof v)).join()})`);
    if (NUMS.has(k) && a.some((v) => typeof v === 'number' && !Number.isFinite(v))) bad.push(`${String(k)} ${a.join(' ')}`);
    if (k === 'arc' && a[2] < 0) bad.push(`arc of radius ${a[2]}`);
    if (k === 'ellipse' && (a[2] < 0 || a[3] < 0)) bad.push(`ellipse ${a.slice(2, 4)}`);
    return k === 'measureText' ? { width: String(a[0]).length * 6 } : k === 'getImageData' ? { data: new Uint8ClampedArray(64) } : gradient;
  }),
  set: (o, k, v) => { if (k === 'globalAlpha' && !Number.isFinite(v)) bad.push(`globalAlpha ${v}`); if (keep) calls.push(`${String(k)}=${typeof v === 'object' ? '' : v}`); o[k] = v; return true; },
});
globalThis.Path2D = class { addPath() {} moveTo() {} lineTo() {} arc() {} rect() {} closePath() {} bezierCurveTo() {} quadraticCurveTo() {} ellipse() {} };
globalThis.DOMMatrix = class { scale() { return this; } translate() { return this; } };
const root = { theme: '', getAttribute: () => root.theme, dataset: {} };
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }), documentElement: root };

const SRC = '../../danhaus93-solostrike/ui/src/', L = `${SRC}components/looks/rental/`;
const { createScales, aim } = await import(`${L}scales.js`), { createRoundVault } = await import(`${L}roundvault.js`), { createFlush } = await import(`${L}flush.js`), { createSeals } = await import(`${L}seals.js`), { createStorm } = await import(`${L}storm.js`);
const { CRACK } = await import(`${SRC}components/vault/scene.js`), B = await import(`${SRC}components/block/scene.js`), { makeTT, SUPPORTED } = await import(`${SRC}i18n.js`);
const { CASH_DICT } = await import(`${SRC}i18n-cash.js`);
const NET = 559.11e9, SCENES = { 'Tip the Scales': createScales, 'The Vault\'s Crack the Vault': createRoundVault, 'Royal Flush': createFlush, 'Break the Seals': createSeals, 'Make It Rain': createStorm, 'Break the Block': B.blockOf('cash').create };
const ALIVE = ['Make It Rain', 'Tip the Scales'];      // the storm turns all the time, and the scales hang in the air; the others rest when nothing happens

const scene = (create, o = {}) => {
  const V = create({ text: { open: 'OPEN', block: 'BLOCK', vault: 'ROUND', fresh: 'NEW', sum: '3.13' }, ...o }); let t = 50; bad.length = 0;
  V.resize({ w: 360, h: 300, dpr: 2, box: { l: 4, t: 4, r: 350, b: 280, labels: o.labels ?? true } }); V.setNet(NET);
  return { ...V, now: () => t, run: (secs) => { for (let i = 0; i < secs * 30; i++) { t += 1 / 30; V.frame(ctx, t); } assert.deepEqual(bad.slice(0, 3), []); return V.state(t); } };
};

for (const [name, create] of Object.entries(SCENES)) {
  const alive = ALIVE.includes(name);
  test(`${name}: a share takes the steps it has earned, and they stay taken`, () => {
    const V = scene(create); V.load({ best: 0, cracked: 0 }); V.run(0.1);
    V.share(2e7, V.now()); assert.equal(V.run(2.5).open, 0);
    V.share(6e9, V.now()); assert.equal(V.run(3).open, 3);
    V.share(1e8, V.now()); assert.equal(V.run(3).open, 3);
    V.setNet(NET * 1.2); assert.equal(V.run(1).open, 3);
    V.share(NET * 0.999, V.now()); assert.equal(V.run(3).open, 4);     // the last one is for a block
    assert.equal(V.run(3).best, NET * 0.999);
    assert.equal(V.busy(V.now()), alive);                              // and then it is still
  });

  test(`${name}: a block opens it, pays out, and the next round starts with what came meanwhile`, () => {
    const V = scene(create); V.load({ best: 2e10, cracked: 0 }); assert.equal(V.run(0.1).open, 3);
    V.block(V.now(), '+3.13 BCH');
    let s = V.run(1.6); assert.equal(s.open, 5); assert.equal(s.paying, true); assert.equal(s.cracked, 0);
    V.share(7e8, V.now());
    s = V.run(5); assert.equal(s.paying, true); assert.equal(s.cracked, 0);
    s = V.run(CRACK.closed - 6.6 + 0.2); assert.equal(s.paying, false); assert.equal(s.cracked, 1);
    s = V.run(CRACK.end - CRACK.closed + 1.5);
    assert.equal(s.celebrating, false); assert.equal(s.best, 7e8); assert.equal(s.open, 2);
    assert.equal(V.run(3).cracked, 1); assert.equal(V.busy(V.now()), alive);
  });

  test(`${name}: two blocks at once, one after the other; and a round with a dozen behind it`, () => {
    const V = scene(create); V.load({ best: 2e10, cracked: 12 }); V.run(0.1);
    V.block(V.now(), 'a'); V.block(V.now(), 'b');
    assert.equal(V.run(CRACK.end + 0.2).cracked, 13);
    assert.equal(V.state(V.now()).paying, true);
    assert.equal(V.run(CRACK.end + 4).cracked, 14);
    assert.equal(V.busy(V.now()), alive);
  });

  test(`${name}: Static Mode, open for eight seconds with nothing moving, then the next round`, () => {
    const V = scene(create, { calm: true }); V.load({ best: 2e10, cracked: 0 }); V.run(0.1);
    V.block(V.now(), 'x');
    let s = V.run(1); assert.equal(s.open, 5); assert.equal(V.busy(V.now()), false); assert.equal(s.paying, true);
    const picture = (t) => { calls.length = 0; keep = true; V.frame(ctx, t); keep = false; return calls.join(); }, a = picture(V.now());
    assert.ok(a.length > 200); assert.equal(picture(V.now() + 0.7), a, 'drawn again later, it is the same picture');
    s = V.run(7.2); assert.equal(s.cracked, 1); assert.equal(s.paying, false); assert.equal(s.open, 0);
  });

  test(`${name}: another rental shows as it stands; and nothing goes wrong before the network's difficulty is known`, () => {
    const V = scene(create); V.load({ best: 2e10, cracked: 2 }); V.run(0.1); V.block(V.now(), 'x'); V.run(3);
    V.load({ best: 1e8, cracked: 0 });
    const s = V.run(0.1); assert.equal(s.celebrating, false); assert.equal(s.cracked, 0); assert.equal(s.open, 1);
    const W = create({}); bad.length = 0; W.resize({ w: 120, h: 90, dpr: 1, box: { l: 0, t: 0, r: 110, b: 80, labels: false } }); W.load({}); W.frame(ctx, 1); W.share(5e8, 2); for (let t = 2; t < 5; t += 0.05) W.frame(ctx, t);
    assert.deepEqual(bad.slice(0, 3), []);
  });
}

test('each look has its own card, the green one Break the Block', async () => {
  const src = fs.readFileSync(new URL(`${L}index.js`, import.meta.url), 'utf8'), { rentalLook, rentalTitle } = await import(`${L}index.js`);
  const looks = fs.readFileSync(new URL(`${SRC}components/looks/look.js`, import.meta.url), 'utf8');
  assert.match(looks, /data-theme/);
  for (const [theme, title] of [['cash-note', 'Tip the Scales'], ['cash-vault', 'Crack the Vault'], ['cash-roll', 'Royal Flush'], ['cash-jade', 'Break the Seals'], ['cash-steam', 'Make It Rain'], ['cash', 'Break the Block'], ['', 'Break the Block']]) {
    root.theme = root.dataset.theme = theme; const own = rentalLook();
    assert.equal(rentalTitle(), title, theme); assert.equal(own.words.title, title, theme); assert.equal(typeof own.create, 'function', theme); assert.ok(own.sound, theme);
    assert.deepEqual(Object.keys(own.words).filter((k) => k !== 'each').sort(), ['fresh', 'name', 'open', 'prize', 'steps', 'tip', 'title', 'won'], theme);
    assert.equal(typeof own.place, title === 'Break the Block' ? 'function' : 'undefined', theme);      // only the block fills the card
  }
  // every word of theirs in the eighteen other languages
  const words = new Set([...src.matchAll(/(?:title|steps|won|prize|open|name|fresh): '([^']+)'/g)].map((m) => m[1]).concat([...src.matchAll(/(?:TIP =|tip:) '([^']+)'/g)].map((m) => m[1])));
  assert.ok(words.size > 25, `${words.size}`);
  assert.equal(Object.keys(CASH_DICT).length, 18);
  for (const [lang, dict] of Object.entries(CASH_DICT)) for (const w of words) assert.ok(dict[w] && dict[w].trim(), `${lang}: ${w}`);
});

test('the hint on how to rent can name each look\'s card, in every language: the vault\'s name stands in it as it is on the card', () => {
  const hint = 'Use the same ports as your own miners and name the worker braiins, nicehash or rental. The pool gives it a difficulty made for big hashrate, and the Crack the Vault card opens while it mines.';
  for (const [lang, dict] of Object.entries(CASH_DICT)) assert.ok(dict[hint] && dict[hint].includes(dict['Crack the Vault']), lang);
  for (const f of ['App.jsx', 'components/OnboardingWizard.jsx']) assert.ok(fs.readFileSync(new URL(SRC + f, import.meta.url), 'utf8').includes(`tt('${hint}').replace(tt('Crack the Vault'), tt(rentalTitle()))`), f);
});

// Gavin, Dec 24: "what makes the weights fall off??? Need to have the shares flowing in and trying to knock off the
// weigjts?  The better the share the bigger the weight it moves???"
test('Tip the Scales: a share goes for the weights it is good for, and rocks the first it is not', () => {
  const all = [0, 1, 2, 3, 4], what = (f, up = all) => { const a = aim(f, up); return [a.take, a.at]; };
  assert.deepEqual(what(0.17), [[], 0]); assert.deepEqual(what(0.36), [[0], 1]); assert.deepEqual(what(0.93), [[0, 1, 2, 3], 4]); assert.deepEqual(what(1), [all, undefined]);
  assert.deepEqual(what(0.17, [3, 4]), [[], 3]); assert.deepEqual(what(0.36, [3, 4]), [[], 3]); assert.deepEqual(what(0.85, [3, 4]), [[3], 4]); assert.deepEqual(what(0.5, [4]), [[], 4]);
  // the nearer it came the harder it hits, and the better it is the larger the pickaxe
  assert.ok(aim(0.39, all).part > aim(0.25, all).part); let was = 0; for (const f of [0.05, 0.2, 0.5, 0.8, 0.99, 1]) { const { L } = aim(f, all); assert.ok(L > was, f); was = L; }
});

test('Tip the Scales: the weight is off when the pickaxe is there, not before', () => {
  const V = scene(createScales); V.load({ best: 0, cracked: 0 }); V.run(0.2); V.share(6e9, V.now());
  assert.equal(V.run(0.6).open, 0); assert.equal(V.run(2.4).open, 3);
  V.share(NET * 0.9, V.now()); assert.equal(V.run(0.6).open, 3); assert.equal(V.run(2.4).open, 4);
  // nothing flies in Static Mode: they are just off
  const W = scene(createScales, { calm: true }); W.load({ best: 0, cracked: 0 }); W.run(0.1); W.share(6e9, W.now()); assert.equal(W.run(0.05).open, 3); assert.equal(W.busy(W.now()), false);
});

// ── Break the Block (3.9.55). Gavin: "replace the drill that we just made with this???", and then of the drill: "completely remove"
const COLORS = ['classic', 'galaxy', 'matrix', 'synth', 'arctic', 'blood', 'paper', 'emerald', 'sapphire'];
const DAYS = ['newyear', 'valentines', 'stpatricks', 'easter', 'memorial', 'july4', 'laborday', 'halloween', 'thanksgiving', 'christmas', 'lunarnewyear', 'pizzaday', 'diwali', 'muertos', 'midautumn', 'beach', 'tropical', 'fireflies'];
test('Break the Block: the green look and all of LoneStrike\'s themes have it, each in its own color; Steampunk and the other looks keep their own', async () => {
  const { HOLIDAY_THEMES } = await import(`${SRC}holiday-themes.js`); assert.deepEqual(Object.keys(HOLIDAY_THEMES).sort(), [...DAYS].sort(), 'every holiday there is');
  for (const id of [...COLORS, ...DAYS]) { const q = B.blockOf(id); assert.ok(q && q.coins, id); assert.equal(q, B.blockOf(id), 'made once'); }
  assert.equal(B.blockOf('cash').coins, false, 'bills, not coins'); assert.deepEqual([...B.BLOCK_THEMES].sort(), ['cash', ...COLORS, ...DAYS].sort());
  for (const id of ['steampunk', 'cash-steam', 'cash-vault', '', 'constructor']) assert.equal(B.blockOf(id), null, id);
  assert.equal(new Set(B.BLOCK_THEMES.map((id) => JSON.stringify([B.blockOf(id).light, B.blockOf(id).lamp, B.blockOf(id).dark]))).size, 28, 'no two alike');
  // what is written on the card in those colors can be read on its ground: 4.5 to 1 and more
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return r * 0.2126 + g * 0.7152 + b * 0.0722; }, of = (s) => s.match(/\d+/g).map(Number);
  for (const id of [...COLORS, ...DAYS]) { const { css } = B.blockOf(id), back = lum(of(css['--ground'])); for (const k of ['--ink', '--mut', '--a1', '--a2', '--cy']) { const f = (lum(of(css[k])) + 0.05) / (back + 0.05); assert.ok(f > 6, `${id} ${k}: ${f.toFixed(1)}`); } }
});

// one of LoneStrike's blocks, with pictures of the right size and nothing on them; drew: what was drawn of picture `im`, as [x, y, w, h]
// (the pickaxe is on a sheet of its own, which has its size and no name)
const pics = (id) => Object.fromEntries(Object.keys(B.blockPictures(true, id)).map((k) => [k, { width: 412, height: 480, is: k }]));
const block = (id, o = {}) => {
  const V = scene(B.blockOf(id).create, o); V.setNet(134.68e12); V.setArt(pics(id)); V.load({ best: 1e9, cracked: 0 }); V.run(0.1);
  return { ...V, drew: (im) => { const all = []; ctx.drawImage = (i, ...a) => { if (i && (i.is || (i.width === 412 && i.height === 480 ? 'pick' : '')) === im) all.push(a.slice(-4)); }; V.frame(ctx, V.now()); delete ctx.drawImage; return all; } };
};

// everything one frame draws, as text: two that are alike are the same picture
const calledBy = (V) => { calls.length = 0; keep = true; V.frame(ctx, V.now()); keep = false; return calls.join('\n'); };

// Gavin: "should pick axe change size with the share diff size?"
test('Break the Block: the harder the share, the larger the pickaxe that brings it', () => {
  const V = block('classic'); let was = 0;
  for (const d of [2e7, 3e8, 6e9, 2e11, 9e12, 1.2e14]) { V.share(d, V.now()); V.run(0.1); const [p] = V.drew('pick'); assert.ok(p, `${d}: it is there`); assert.ok(p[3] > was * 1.04, `${d}: ${p[3].toFixed(1)} after ${was.toFixed(1)}`); was = p[3]; V.run(3); assert.equal(V.drew('pick').length, 0, 'and gone again'); }
  V.share(1.2e14, V.now()); V.run(0.1); const large = V.drew('pick')[0][3]; V.run(3); V.share(2e7, V.now()); V.run(0.1); assert.ok(large > 2 * V.drew('pick')[0][3], 'a great one is more than twice as large as the smallest');
});

// Gavin: "The pick axes have stopped striking the block on the rental card!" Its picture was the only one without a plain shape
test('Break the Block: where the pickaxe\'s picture is missing, a plain one strikes (3.9.71)', () => {
  const V = block('classic'); V.setArt({ ...pics('classic'), pick: null }); V.run(0.1); assert.equal(V.drew('pick').length, 0, 'none without a share'); V.share(3e8, V.now()); V.run(0.1); assert.equal(V.drew('pick').length, 1); V.run(3); assert.equal(V.drew('pick').length, 0);
});

test('where the device asks for less motion a share\'s strike stands there for a moment, and nothing moves (3.9.71)', () => {
  const V = block('classic', { calm: 'less' }); V.run(1); assert.equal(V.busy(V.now()), false); assert.equal(V.after(3e8), 0, 'there as it lands, not before');
  const at = V.share(3e8, V.now()); assert.ok(at && at.x > 0 && at.y > 0, 'where its worth is said'); V.run(0.1); const a = V.drew('pick').join(), one = calledBy(V); V.run(0.25); assert.ok(a); assert.equal(V.drew('pick').join(), a); assert.equal(calledBy(V), one, 'the same picture');
  V.run(0.3); assert.equal(V.drew('pick').length, 0); assert.equal(V.busy(V.now()), false);
  for (const [name, create] of Object.entries(SCENES)) { const S = scene(create, { calm: 'less' }); S.load({ best: 1e9, cracked: 0 }); S.run(0.5); assert.ok(S.share(3e10, S.now()), `${name}: a place for its worth`); S.run(0.1); const was = calledBy(S); S.run(0.2); assert.equal(calledBy(S), was, `${name}: nothing moves`); S.run(1); assert.equal(S.busy(S.now()), false, name); S.setCalm(true); assert.equal(S.share(4e10, S.now()), undefined, `${name}: in Performance Mode there is none`); S.run(0.5); S.setCalm(false); assert.ok(S.after(3e10) > 0, name); }
});

test('a picture that got lost on its way is asked for again, by another address, and only that one (3.9.71)', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const { paintings, withPaintings } = await import(`${SRC}components/rental/paintings.js`), asked = [], all = [], soon = async () => { for (let i = 0; i < 8; i++) await null; };
  globalThis.Image = class { set src(v) { asked.push(v); all.push(this); this.at = v; } }; const come = (re, ok = true) => { for (const i of all.splice(0)) if (re.test(i.at)) (ok ? i.onload : i.onerror)(); else all.push(i); };
  const load = paintings({ a: '/a.webp?v=1', b: '/b.webp' }), got = [], drawn = []; const stop = withPaintings(load)({ setArt: (x) => got.push(Object.entries(x).filter(([, i]) => i).map(([k]) => k).join()) }, () => drawn.push(1));
  assert.deepEqual(asked, ['/a.webp?v=1', '/b.webp']); come(/^\/b/); come(/^\/a/, false); await soon(); assert.deepEqual(got, ['b'], 'what there is, at once');
  t.mock.timers.tick(1900); await soon(); assert.equal(asked.length, 2); t.mock.timers.tick(200); await soon(); assert.deepEqual(asked.slice(2), ['/a.webp?v=1&again=1']); t.mock.timers.tick(7900); await soon(); assert.deepEqual(got, ['b']);
  t.mock.timers.tick(200); await soon(); t.mock.timers.tick(5100); await soon(); assert.deepEqual(asked.slice(3), ['/a.webp?v=1&again=2'], 'one that says nothing counts as lost after eight seconds');
  come(/again=2/); await soon(); assert.deepEqual(got, ['b', 'a,b']); assert.equal(drawn.length, 2); t.mock.timers.tick(600e3); await soon(); assert.equal(asked.length, 4, 'then it is left alone'); assert.equal(load(), load()); assert.deepEqual(Object.values(await load()).map(Boolean), [true, true]); stop();
  const gone = paintings({ c: '/c.webp' }), end = withPaintings(gone)({ setArt() {} }, () => {}); come(/^\/c/, false); await soon(); end(); t.mock.timers.tick(600e3); await soon(); assert.equal(asked.length, 5, 'nobody asks for a card that is gone'); delete globalThis.Image;
});

// Gavin: "Do we really need to dress up the rental cards? Maybe leave the bats and spiders for halloween?"
test('Break the Block: on the holidays it has their colors and nothing else, but at Halloween bats and spiders', () => {
  for (const id of [...COLORS, ...DAYS]) assert.deepEqual(Object.keys(B.blockPictures(true, id)).filter((k) => !['cavern', 'cube', 'coins', 'stand', 'front', 'chunks', 'pick'].includes(k)), id === 'halloween' ? ['bat', 'spider'] : [], id);
  const V = block('halloween'); assert.equal(V.drew('bat').length, 7); assert.equal(V.drew('spider').length, 2); const a = V.drew('bat').join(); V.run(1); assert.equal(V.busy(V.now()), true, 'they fly on when no share comes'); assert.ok(V.drew('bat').length === 7 && V.now() > 51, a);
  V.setLook({ dress: false }); V.run(0.1); assert.equal(V.drew('bat').length + V.drew('spider').length, 0, 'gone with the decorations'); V.run(3); assert.equal(V.busy(V.now()), false);
  const still = block('halloween', { calm: true }); still.run(1); assert.equal(still.busy(still.now()), false, 'in Static Mode they hang in the air'); assert.equal(still.drew('bat').length, 7);
  const X = block('christmas'); X.run(3); assert.equal(X.busy(X.now()), false, 'the others rest when nothing happens');
});

test('Break the Block after the celebration that fills the screen: it has been seen breaking, so the card says what was in it and goes on', () => {
  const V = block('classic'); V.block(V.now(), '+3.16 BTC', true); let s = V.run(0.2); assert.equal(s.paying, true); s = V.run(CRACK.closed - 7.2); assert.equal(s.paying, false); assert.equal(s.cracked, 1); s = V.run(CRACK.end - CRACK.closed + 1); assert.equal(s.celebrating, false);
  const C = block('classic', { calm: true }); C.block(C.now(), 'x', true); assert.equal(C.run(1).paying, true); assert.equal(C.run(2.2).cracked, 1, 'in Static Mode, too');
});

test('Break the Block over the whole screen: it opens and stays open until it is closed', () => {
  const V = block('blood', { party: true }); V.block(V.now(), ''); let s = V.run(CRACK.open + 0.2); assert.equal(s.open, 7); s = V.run(40); assert.equal(s.celebrating, true); assert.equal(s.cracked, 0); assert.equal(V.busy(V.now()), true);
});

test('Break the Block in LoneStrike: the mine\'s seven steps, and what a share and a block do', () => {
  const net = 134.68e12, V = (() => { const v = B.blockOf('galaxy').create({ text: { open: 'OPEN', block: 'BLOCK', vault: 'BLOCK', fresh: 'NEW' } }); let t = 50; bad.length = 0; v.resize({ w: 360, h: 300, dpr: 2, box: { l: 4, t: 4, r: 350, b: 280 } }); v.setNet(net); return { ...v, now: () => t, run: (secs) => { for (let i = 0; i < secs * 30; i++) { t += 1 / 30; v.frame(ctx, t); } assert.deepEqual(bad.slice(0, 3), []); return v.state(t); } }; })();
  V.load({ best: 0, cracked: 0 }); V.run(0.1); V.share(2e7, V.now()); assert.equal(V.run(2).open, 0);
  V.share(4.87e10, V.now()); assert.equal(V.run(3).open, 3); V.share(1.92e12, V.now()); assert.equal(V.run(3).open, 5); V.share(120.4e12, V.now()); assert.equal(V.run(3).open, 7, 'the seventh is 100 T, a block takes more');
  assert.equal(V.busy(V.now()), false, 'and then it is still'); V.block(V.now(), '+3.16 BTC'); let s = V.run(1.6); assert.equal(s.paying, true); assert.equal(s.open, 7); s = V.run(CRACK.end + 1); assert.equal(s.cracked, 1); assert.equal(s.open, 0); assert.equal(V.run(3).best, 0);
});

test('Break the Block: every blow lands with its share, on the block, and says where', () => {
  const V = scene(B.blockOf('cash').create); V.load({ best: 1e9, cracked: 0 }); V.run(0.2);
  for (const d of [2e7, 8e7, 3e8, 5e10, 4e11, 1e8, 6e7]) { const at = V.share(d, V.now()), late = V.after(d); assert.ok(late > 0.05 && late < 0.4, `${late}`); assert.ok(at && at.x > 60 && at.x < 300 && at.y > 60 && at.y < 220, JSON.stringify(at)); V.run(0.6); }
});

test('Break the Block: in every layout of the card it keeps to its room, clear of the numbers', () => {
  for (const [mode, W, H, top, bottom, right] of [['tall', 369, 640, 40, 358, 354], ['side', 357, 420, 36, 262, 200], ['short', 357, 520, 36, 300, 200], ['wide', 900, 420, 14, 406, 414], ['strip', 740, 190, 5, 185, 176]]) {
    const { w, h, box: b, fine } = B.placeBlock({ mode, W, H, top, bottom, right }); assert.deepEqual([w, h, fine], [W, H, true], mode); assert.ok(b.l >= 0 && b.t >= 0 && b.r <= W && b.b <= H && b.r - b.l > 100 && b.b - b.t > 100, `${mode} ${JSON.stringify(b)}`);
    if (mode === 'wide' || mode === 'strip') assert.ok(b.r <= right, mode); if (mode === 'tall' || mode === 'side') assert.ok(b.b <= bottom, mode); assert.equal(b.labels === false, mode === 'side' || mode === 'short' || mode === 'strip', mode);
  }
});

test('Break the Block: its words in every language, and the pickaxe, the crystal and what is in it on the disk', () => {
  for (const l of SUPPORTED) { const tt = makeTT(l); for (const w of Object.values(B.BLOCK_WORDS)) { const v = tt(w); assert.ok(v && (l === 'en' || v !== w || (w === 'Block' && v === 'Block')), `${l}: ${w}`); } }
  for (const u of [...Object.values(B.blockPictures(false, 'cash')), ...[...COLORS, ...DAYS].flatMap((id) => Object.values(B.blockPictures(true, id)))]) assert.ok(fs.existsSync(new URL(`${SRC}../public${u.split('?')[0]}`, import.meta.url)), u);
  assert.ok(!('bills' in B.blockPictures(true, 'classic')) && !('coins' in B.blockPictures(false, 'cash')));
});
