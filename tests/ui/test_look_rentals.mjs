// The rental card's own scene in each of LoneStrike Cash's looks (3.9.40): Tip
// the Scales, The Vault's own Crack the Vault, Royal Flush, Break the Seals, and Steampunk's
// Eye of the Storm. They stand in for the green vault, so what a share and a block do there has to be the same here. The
// card itself, in a browser, is test_rental_card_browser.py's (--look).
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
    return k === 'measureText' ? { width: String(a[0]).length * 6 } : gradient;
  }),
  set: (o, k, v) => { if (k === 'globalAlpha' && !Number.isFinite(v)) bad.push(`globalAlpha ${v}`); if (keep) calls.push(`${String(k)}=${typeof v === 'object' ? '' : v}`); o[k] = v; return true; },
});
globalThis.Path2D = class { addPath() {} moveTo() {} lineTo() {} arc() {} rect() {} closePath() {} bezierCurveTo() {} quadraticCurveTo() {} ellipse() {} };
const root = { theme: '', getAttribute: () => root.theme, dataset: {} };
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }), documentElement: root };

const SRC = '../../danhaus93-solostrike/ui/src/', L = `${SRC}components/looks/rental/`;
const { createScales, aim } = await import(`${L}scales.js`), { createRoundVault } = await import(`${L}roundvault.js`), { createFlush } = await import(`${L}flush.js`), { createSeals } = await import(`${L}seals.js`), { createStorm } = await import(`${L}storm.js`);
const { CRACK } = await import(`${SRC}components/vault/scene.js`);
const { CASH_DICT } = await import(`${SRC}i18n-cash.js`);
const NET = 559.11e9, SCENES = { 'Tip the Scales': createScales, 'The Vault\'s Crack the Vault': createRoundVault, 'Royal Flush': createFlush, 'Break the Seals': createSeals, 'Eye of the Storm': createStorm };
const ALIVE = ['Eye of the Storm', 'Tip the Scales'];      // the storm turns all the time, and the scales hang in the air; the others rest when nothing happens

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

test('each look has its own card, and the vault stays the green look\'s', async () => {
  const src = fs.readFileSync(new URL(`${L}index.js`, import.meta.url), 'utf8'), { VAULT_WORDS, rentalLook, rentalTitle } = await import(`${L}index.js`);
  const looks = fs.readFileSync(new URL(`${SRC}components/looks/look.js`, import.meta.url), 'utf8');
  assert.match(looks, /data-theme/);
  const titles = {};
  for (const [theme, title] of [['cash-note', 'Tip the Scales'], ['cash-vault', 'Crack the Vault'], ['cash-roll', 'Royal Flush'], ['cash-jade', 'Break the Seals'], ['cash-steam', 'Eye of the Storm'], ['cash', 'Crack the Vault'], ['', 'Crack the Vault']]) {
    root.theme = root.dataset.theme = theme; titles[theme] = title;
    assert.equal(rentalTitle(), title, theme);
    const own = rentalLook(); assert.equal(own ? own.words.title : VAULT_WORDS.title, title, theme);
    if (own) assert.deepEqual(Object.keys(own.words).sort(), Object.keys(VAULT_WORDS).sort(), theme);
    assert.equal(!!own, !!theme && theme !== 'cash', theme);       // The Vault's has the green one's name, but is a scene of its own
  }
  // every word of theirs in the eighteen other languages
  const words = new Set([...src.matchAll(/(?:title|steps|won|prize|open|name|fresh): '([^']+)'/g)].map((m) => m[1]).concat([...src.matchAll(/TIP = '([^']+)'/g)].map((m) => m[1])));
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
