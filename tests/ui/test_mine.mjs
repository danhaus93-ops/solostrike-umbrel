// Strike Gold, LoneStrike's card for a hashrate rental (3.9.32): the numbers on
// it, and what the mine does with a share and with a block; and the Iron Mole, which
// it is in Steampunk (3.9.40): another picture that does the same. The card itself, in
// a browser, is test_rental_card_browser.py's.
//
//   node --test tests/ui/test_mine.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// a canvas that draws nothing: the mine's timing runs off its frames
const gradient = { addColorStop() {} };
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...a) => (k === 'measureText' ? { width: String(a[0]).length * 6 } : k === 'createImageData' ? { data: new Uint8ClampedArray(a[0] * a[1] * 4) } : gradient)), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.Path2D = class { addPath() {} };
globalThis.DOMMatrix = class { scale() { return this; } translate() { return this; } };
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

const { createMine, STRIKE, LAYER_COUNT, surfaceOf, depthOf, goalPlate, layerAt, layersDown, throughLayers, timesToGo, ART: GROUND } = await import('../../danhaus93-solostrike/ui/src/components/mine/scene.js');
const { SHEET } = await import('../../danhaus93-solostrike/ui/src/components/mine/drill.js');
const { oneDecimal } = await import('../../danhaus93-solostrike/ui/src/components/rental/draw.js');
const { createMole, mineTitle, isMole, ART } = await import('../../danhaus93-solostrike/ui/src/components/mine/mole.js');
const { mineStats, short1in } = await import('../../danhaus93-solostrike/ui/src/components/mine/stats.js');

const NET = 134.68e12, T232 = 4294967296;

test('seven layers, each 10 times harder, at round numbers, with the gold under the last', () => {
  assert.equal(LAYER_COUNT, 7);
  assert.equal(surfaceOf(NET), 1e7);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((i) => Math.round(layerAt(i, NET))), [1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14]);
  assert.deepEqual([0, 9.9e7, 1e8, 48.7e9, 1e12, 1.92e12, 1.2e14, NET].map((d) => layersDown(d, NET)), [0, 0, 1, 3, 5, 5, 7, 7]);
  assert.equal(depthOf(NET, NET), 1); assert.equal(depthOf(3e6, NET), 0); assert.equal(depthOf(1e10, 0), 0);
  let was = -1; for (let d = 1e6; d < 1e15; d *= 1.9) { const f = depthOf(d, NET); assert.ok(f >= was && f <= 1); was = f; }
  // whatever the network's difficulty becomes: always seven, and the last one never below the gold
  for (const net of [1, 3e9, 9.99e13, 1e14, 1.0001e14, 4.2e14, 9.9e14, 1e15, 3e17]) {
    const last = layerAt(6, net); assert.ok(last <= net * 1.0000001 && last > net / 10.001, String(net));
    assert.ok(depthOf(last, net) > 0.87, String(net));
  }
});

test('how many shares got through each layer, from the API\'s count for every tenfold', () => {
  assert.deepEqual(throughLayers({ 6: 3680, 7: 605, 8: 474, 9: 48, 10: 5 }, NET), [527, 53, 5, 0, 0, 0, 0]);
  assert.deepEqual(throughLayers({}, NET), [0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(throughLayers({ 8: 3 }, 0), [0, 0, 0, 0, 0, 0, 0]);
});

test('numbers as they are written', () => {
  assert.deepEqual([2765.5, 9999.4, 9999.6, 396118, 1.7e6, 13.4e6, 9.94, 1].map(timesToGo), ['2,766', '9,999', '10K', '396K', '1.7M', '13M', '9.9', '1.0']);
  assert.deepEqual([1 / 657, 1 / 2541, 1 / 15800, 1 / 123456, 1 / 1.7e6, 1 / 135e6, 0.05, 0.2, 0].map(short1in), ['657', '2,541', '15.8K', '123K', '1.7M', '135M', '20', null, null]);
});

test('what a block takes, on its plate: a digit after the point, and clear of the numbers under it', () => {
  assert.deepEqual([NET, 97.6e9, 99.96e12, 1.0042e15, 559.11e9, 8.5e6].map((d) => oneDecimal(d, true)), ['134.7 T', '97.6 G', '100.0 T', '1.0 P', '559.1 G', '8.5 M']);
  assert.deepEqual([NET, 97.6e9, 1.92e12].map((d) => oneDecimal(d)), ['135 T', '97.6 G', '1.9 T']);      // the best share's sign, as before
  for (const under of [60, 36, 27, 21, 18, 12]) for (const px of [1, 1.8]) {
    let box = null; const said = [], P = goalPlate(ctx, { CY: 300, under, px }, 'BLOCK', NET), was = ctx.fillText; ctx.fillText = (w) => said.push(w); P.draw((r) => { box = r; }); ctx.fillText = was;
    assert.deepEqual(said, ['BLOCK', '134.7 T']); assert.equal(box.y, P.top); assert.ok(box.y + box.h <= 300 + under - 4 + 1e-9, `${under}: ${box.y + box.h}`); assert.ok(box.y <= 312, `${box.y}`);
    assert.ok(Math.abs(box.x + box.w / 2 - 369 / 2) < 1e-9);       // under the shaft
  }
});

const rental = (o = {}) => {
  const secs = o.secs ?? 22320, hr = o.hr ?? 10.2e15, since = 1.7979e12, w = (hr * secs) / T232;
  return { name: 'a.braiins', kind: 'braiins', proto: 'sv2', since, last: since + secs * 1000, hashrate: hr, average: hr * 0.99, accepted: 4812, rejected: 4,
    work: w, share: 0.986, vault: { since, work: o.roundWork ?? w, top: o.top ?? [48.7e9, 21.3e9, 14.8e9] }, blocks: o.blocks ?? [], tries: [] };
};
const stats = (o, x = {}) => { const r = rental(o); return mineStats({ rental: r, net: NET, reward: 3.16, price: 46700, now: r.last, ...x }); };

test('the numbers for 10.2 PH/s after 6 h 12 m', () => {
  const s = stats();
  assert.equal(s.layers, 3);
  // 10.2e15 * 22320 / (134.68e12 * 2^32) = 0.0394 % of a block's work
  assert.deepEqual(s.chances.map((c) => c.oneIn), ['2,541', '15.8K', '657']);
  assert.deepEqual(s.every, ['~1.8', 'years']);
  assert.deepEqual(s.top, [['48.7', 'G'], ['21.3', 'G'], ['14.8', 'G']]);
  assert.deepEqual([s.speed, s.average, s.work], [['10.2', 'PH/s'], ['10.1', 'PH/s'], ['228', 'EH']]);
  assert.ok(Math.abs(s.paysFiat - 58) < 0.6, String(s.paysFiat));
  assert.deepEqual([s.found, s.won, s.share, s.time], [0, 0, '99%', '6h 12m']);
});

test('a big one, near a block: percentages where "1 in" says less', () => {
  const s = stats({ hr: 40e18, secs: 86400 });
  assert.deepEqual(s.chances.map((c) => [c.oneIn, c.pct]), [[null, '99.7%'], [null, '22%'], [null, '99.7%']]);
  assert.equal(s.every[1], 'hours');
});

test('after a block: the round\'s own chance and best, the whole rental\'s pay', () => {
  const s = stats({ roundWork: 5e6, top: [3.1e8], blocks: [{ height: 1, amount: 3.1584 }, { height: 2, amount: null }] });
  assert.equal(s.layers, 1); assert.equal(s.found, 2); assert.ok(Math.abs(s.won - 6.3184) < 1e-9);
  assert.equal(s.chances[0].oneIn, '26.9M'); assert.ok(Math.abs(s.paysFiat - 58) < 0.6);
  assert.deepEqual(s.top.map((x) => x.join('')), ['310M', '–', '–']);
});

test('nothing is made up where there is nothing to go on', () => {
  const s = mineStats({ rental: { ...rental({ top: [] }), hashrate: 0, average: null, accepted: 0, rejected: 0, work: 0, vault: { since: 0, work: 0, top: [] }, share: null }, net: 0, reward: 3.125, price: 0 });
  assert.equal(s.layers, 0); assert.deepEqual(s.chances.map((c) => c.oneIn ?? c.pct), ['–', '–', '–']);
  assert.deepEqual([s.every[0], s.speed[0], s.average[0], s.rejected, s.share, s.paysFiat], ['–', '–', '–', '–', '–', null]);
});

// ---- the mine ----------------------------------------------------------------------
const BOX = { ground: 369, sy: 186, cy: 344, top: 30, dim: { down: 352 }, words: { x: 184, y: 268, k: 1 } };
const SCENES = { 'Strike Gold': createMine, 'the Iron Mole': createMole };
function mine(make, o = {}) {
  const V = make(o); V.setNet(NET); V.resize({ w: 369, h: 682, dpr: 1, box: BOX });
  let t = 100; V.run = (secs) => { const end = t + secs; while (t < end) { t += 1 / 30; V.frame(ctx, t); } return V.state(t); };
  V.now = () => t;
  return V;
}

for (const [name, make] of Object.entries(SCENES)) test(`${name}: it stands as it is found: the bit at the best share, a bar for every block`, () => {
  const V = mine(make); V.load({ best: 48.7e9, cracked: 2, deep: { 8: 474, 9: 48, 10: 5 }, tries: [[1, 3e8], [2, 48.7e9]] });
  const s = V.run(0.2);
  assert.ok(Math.abs(s.depth - depthOf(48.7e9, NET)) < 1e-6); assert.equal(s.have, 2); assert.equal(s.down, 3);
  assert.deepEqual(s.counts, [527, 53, 5, 0, 0, 0, 0]);
});

for (const [name, make] of Object.entries(SCENES)) test(`${name}: a share is a shot down the shaft; only a better one moves the bit`, () => {
  const V = mine(make); V.load({ best: 48.7e9, deep: {} }); const at = V.run(0.1).depth;
  V.share(3e9, V.now()); let s = V.run(2);
  assert.equal(s.depth, at); assert.deepEqual(s.counts, [1, 1, 0, 0, 0, 0, 0], 'it got through two layers');
  V.share(1.92e12, V.now()); s = V.run(3);
  assert.ok(Math.abs(s.depth - depthOf(1.92e12, NET)) < 1e-6); assert.equal(s.down, 5); assert.deepEqual(s.counts, [2, 2, 1, 1, 1, 0, 0]);
  // the API's count is the one that holds, less what is still on its way down
  V.setDeep({ 8: 1, 9: 1, 12: 1 }, [2e9]); assert.deepEqual(V.state(V.now()).counts, [2, 1, 1, 1, 1, 0, 0]);
  // a retarget moves the layers, not the share
  V.setNet(NET * 1.06); s = V.run(0.2); assert.ok(Math.abs(s.depth - depthOf(1.92e12, NET * 1.06)) < 1e-6);
});

for (const [name, make] of Object.entries(SCENES)) test(`${name}: a block: through to the gold, then a new shaft with what came meanwhile`, () => {
  const V = mine(make); V.load({ best: 48.7e9, cracked: 0, deep: { 10: 5 } }); V.run(0.1);
  V.block(V.now(), '+3.16 BTC');
  let s = V.run(2); assert.equal(s.paying, true); assert.equal(s.cracked, 0); assert.equal(s.mirror, false);
  V.share(7e8, V.now()); V.setDeep({ 8: 1 });                          // while the gold comes down: for the next shaft
  s = V.run(4); assert.equal(s.paying, true); assert.deepEqual(s.counts, [5, 5, 5, 0, 0, 0, 0]);
  s = V.run(STRIKE.moved - 6 + 0.1); assert.equal(s.paying, false); assert.equal(s.cracked, 1); assert.equal(s.mirror, true, 'on other ground'); assert.deepEqual(s.counts, [1, 0, 0, 0, 0, 0, 0]);
  s = V.run(STRIKE.end - STRIKE.moved + 1.5); assert.equal(s.celebrating, false); assert.equal(s.best, 7e8); assert.ok(Math.abs(s.depth - depthOf(7e8, NET)) < 1e-6); assert.equal(s.have, 1);
});

for (const [name, make] of Object.entries(SCENES)) test(`${name}: two blocks at once: one after the other`, () => {
  const V = mine(make); V.load({ best: 2e10, cracked: 3 }); V.run(0.1);
  V.block(V.now(), 'a'); V.block(V.now(), 'b');
  assert.equal(V.run(STRIKE.end + 0.2).cracked, 4); assert.equal(V.state(V.now()).paying, true);
  const s = V.run(STRIKE.end + 1); assert.equal(s.cracked, 5); assert.equal(s.celebrating, false); assert.equal(s.have, 5);
});

for (const [name, make] of Object.entries(SCENES)) test(`${name}: the drill turns while shares come in, and stops when they do`, () => {
  const V = mine(make); V.load({ best: 2e10 }); V.run(1); assert.equal(V.busy(V.now()), true);
  V.setActive(false); V.run(1); assert.equal(V.busy(V.now()), false);
  V.share(5e8, V.now()); assert.equal(V.busy(V.now()), true); V.run(4); assert.equal(V.busy(V.now()), false);
  V.setActive(true); V.run(1); assert.equal(V.busy(V.now()), true);
});

for (const [name, make] of Object.entries(SCENES)) test(`${name}: Static Mode: eight seconds of gold, nothing moving, then the next shaft`, () => {
  const V = mine(make, { calm: true }); V.load({ best: 2e10, cracked: 0 }); V.run(0.1); assert.equal(V.busy(V.now()), false);
  V.share(3e11, V.now()); assert.equal(V.run(0.1).depth, depthOf(3e11, NET)); assert.equal(V.busy(V.now()), false);
  V.block(V.now(), 'x');
  let s = V.run(1); assert.equal(V.busy(V.now()), false); assert.equal(s.paying, true);
  s = V.run(7.2); assert.equal(s.cracked, 1); assert.equal(s.paying, false); assert.equal(s.down, 0); assert.equal(s.have, 1);
});

test('at Christmas it snows, unless the decorations say not to; a quiet mine still snows', () => {
  const V = mine(createMine); V.load({ best: 2e10 }); V.setActive(false); V.run(0.5); assert.equal(V.busy(V.now()), false);
  V.setLook({ xmas: true, snow: 1 }); V.run(0.5); assert.equal(V.busy(V.now()), true);
  V.setLook({ xmas: true, snow: 0 }); V.run(0.5); assert.equal(V.busy(V.now()), false);
  V.setLook({ xmas: true, snow: 1 }); V.setCalm(true); V.run(0.5); assert.equal(V.busy(V.now()), false);
});

for (const [name, make] of Object.entries(SCENES)) test(`${name}: a share that lands before the card has been measured`, () => {
  const V = make(); V.setNet(NET); V.load({ best: 2e10 }); assert.equal(V.share(3e9, 1), null, 'nowhere to say how good it was yet'); assert.equal(V.share(4e11, 1.2), null);
  V.resize({ w: 369, h: 682, dpr: 1, box: BOX }); assert.ok(V.share(5e9, 1.4).x > 0); for (let t = 1.4; t < 6; t += 0.05) V.frame(ctx, t); assert.equal(V.state(6).best, 4e11);
});

test('Strike Gold: the bit gets to its speed and comes to rest like something heavy, and digs faster', () => {
  const V = mine(createMine); V.load({ best: 2e10 }); V.run(2); const a = V.state(V.now()).drill, b = V.run(3).drill;
  assert.ok(Math.abs(b.pace - 0.95) < 0.01, String(b.pace)); assert.ok(Math.abs(b.turned - a.turned - 3 * 0.95) < 0.1, 'a turn in a little over three seconds');
  let was = b.pace; V.share(4e12, V.now()); let top = 0; for (let i = 0; i < 90; i++) { const p = V.run(1 / 30).drill.pace; assert.ok(Math.abs(p - was) < 0.35, 'no jerk'); was = p; top = Math.max(top, p); } assert.ok(top > 2.1, String(top));
  V.run(2); V.setActive(false); was = 9; for (let i = 0; i < 60; i++) { const p = V.run(1 / 30).drill.pace; assert.ok(p <= was); was = p; } assert.equal(was, 0);
  const still = mine(createMine, { calm: true }); still.load({ best: 2e10 }); assert.equal(still.run(3).drill.turned, 0);
});

test('Strike Gold: how good a share was stands beside the shaft, not in it; the bit is as big as the ground is deep', () => {
  for (const [cy, wide] of [[344, 37.1], [250, 26], [600, 42]]) {
    const V = createMine(); V.setNet(NET); V.resize({ w: 369, h: 682, dpr: 1, box: { ...BOX, cy } }); V.load({ best: 48.7e9 }); V.frame(ctx, 1); assert.ok(Math.abs(V.state(1).drill.wide - wide) < 0.1, String(V.state(1).drill.wide));
    const sides = new Set(); for (let i = 0; i < 24; i++) { const to = V.share(1.2e8 + i, 2 + i); sides.add(to.side); assert.ok(Math.abs(Math.abs(to.x - 184.5) - (wide / 2 + 7.6)) < 0.2, String(to.x)); assert.equal(Math.sign(to.x - 184.5), to.side); V.frame(ctx, 2.5 + i); } assert.deepEqual([...sides].sort(), cy > 300 ? [-1, 1] : [-1], 'on the right only where it is clear of the best one\'s sign');
    assert.equal(V.share(6e11, 40).side, -1, 'a new best has its sign on the right');
    V.load({ best: 0 }); assert.equal(V.share(1.4e7, 50).side, 1, 'near the top the sign is on the left'); V.frame(ctx, 53); assert.equal(V.share(1.2e7, 54).side, 1);
  }
});

for (const [name, make] of Object.entries(SCENES)) test(`${name}: another rental: as it stands, with no animation`, () => {
  const V = mine(make); V.load({ best: 2e10, cracked: 2 }); V.run(0.1); V.block(V.now(), 'x'); V.run(3);
  V.load({ best: 1e8, cracked: 0 }); const s = V.run(0.1);
  assert.deepEqual([s.celebrating, s.cracked, s.have, s.down], [false, 0, 0, 1]);
});

for (const [name, make] of Object.entries(SCENES)) test(`${name}: before the paintings are in, and with none at all, it draws`, () => {
  const V = make(); assert.equal(V.frame(ctx, 1), false, 'nothing to draw on yet');
  V.resize({ w: 200, h: 140, dpr: 2, box: { ground: 138, sy: 60, cy: 125, top: 5, labels: false, dim: { right: 110 }, words: { x: 69, y: 90, k: 0.42 } } });
  V.load({ best: 0, cracked: 9, deep: {}, tries: [] }); V.frame(ctx, 2);          // no network difficulty known either
  V.setArt({ rig: null, heap: null, sky: null, drill: null, rock: null, mole: null }); V.frame(ctx, 3);
  V.setNet(NET); V.share(1e9, 4); V.frame(ctx, 5); V.block(6, '+3.16 BTC'); for (let t = 6; t < 20; t += 0.2) V.frame(ctx, t);
  assert.equal(V.state(20).cracked, 10);
});

// ---- the Iron Mole -----------------------------------------------------------------
const UI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../danhaus93-solostrike/ui');
// how large a WebP picture is, from its first bytes
const size = (f) => { const b = fs.readFileSync(path.join(UI, 'public', f)), k = b.toString('latin1', 12, 16); return k === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : k === 'VP8 ' ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : null; };

test('Strike Gold\'s pictures are there, and measure what the scene thinks they do', () => {
  const card = fs.readFileSync(path.join(UI, 'src/components/mine/MineCard.jsx'), 'utf8'), files = [...card.matchAll(/(\w+): '(\/mine\/(?!mole)[a-z]+\.webp)\?v=([0-9a-f]{8})'/g)]; assert.deepEqual(files.map((m) => m[1]).sort(), ['drill', 'heap', 'rig', 'rock', 'sky', 'snow']);
  let bytes = 0; for (const [, , f] of files) bytes += fs.statSync(path.join(UI, 'public', f)).size; assert.ok(bytes < 800e3, `${bytes} bytes`);
  const share = fs.readFileSync(path.join(UI, 'src/share-picture.js'), 'utf8'); for (const [, , f, v] of files) if (share.includes(f)) assert.ok(share.includes(`${f}?v=${v}`), `${f}: the picture to share has the same one`);
  const rock = size('/mine/rock.webp'), sky = size('/mine/sky.webp'), snow = size('/mine/snow.webp'), drill = size('/mine/drill.webp'), R = GROUND.rock, K = GROUND.sky;
  assert.equal(R.ends.length, LAYER_COUNT + 1); assert.equal(rock[1], R.h); assert.ok(R.sand < R.ends[0] && R.roof > R.ends[7] && R.roof < R.h); for (let i = 1; i <= LAYER_COUNT; i++) assert.ok(Math.abs(R.ends[i] - R.ends[i - 1] - R.thick) < 6, 'seven layers alike');
  assert.equal(sky[1], K.h); assert.deepEqual(snow, [sky[0], K.h - K.mesas], 'the snow lies on the sky from the mesas down');
  const rows = (S) => S.y + Math.ceil(SHEET.steps / S.cols) * S.h; assert.ok(SHEET.head.w * SHEET.head.cols <= drill[0] && rows(SHEET.head) <= SHEET.sleeve.y && SHEET.sleeve.w * SHEET.sleeve.cols <= drill[0]);
  for (const [x, y, w, h] of [SHEET.pipe, SHEET.joint, SHEET.dust]) assert.ok(x >= (SHEET.steps - SHEET.sleeve.cols) * SHEET.sleeve.w && y >= SHEET.sleeve.y + SHEET.sleeve.h && x + w <= drill[0] && y + h <= SHEET.chips[1]); assert.equal(SHEET.chips[0] + SHEET.chips[1], drill[1]); assert.ok(drill[0] <= 4096 && drill[1] <= 4096);
});

test('the Iron Mole\'s pictures are there, and measure what the scene thinks they do', () => {
  const card = fs.readFileSync(path.join(UI, 'src/components/mine/MineCard.jsx'), 'utf8'), files = [...card.matchAll(/'(\/mine\/mole-[a-z]+\.webp)\?v=[0-9a-f]{8}'/g)].map((m) => m[1]); assert.equal(files.length, 7); let bytes = 0; for (const f of files) bytes += fs.statSync(path.join(UI, 'public', f)).size; assert.ok(bytes < 600000, `${bytes} bytes`);
  const [w, h] = size('/mine/mole-rock.webp'); assert.equal(ART.rock.length, LAYER_COUNT + 1); for (let i = 1; i < ART.rock.length; i++) assert.ok(ART.rock[i] > ART.rock[i - 1] + 90, 'a layer has room to be seen'); assert.ok(ART.rock[7] < h && h / w > 1.7, `${w}x${h}`);
  const screw = size('/mine/mole-screw.webp'); assert.equal(screw[0] % ART.turns, 0, 'as many turns as it takes'); assert.ok(screw[0] <= 4096, 'an iPhone can hold it'); assert.ok(Math.abs(screw[0] / ART.turns / screw[1] - ART.screw.w / ART.screw.h) < 0.02);
  const engine = size('/mine/mole-engine.webp'); assert.ok(Math.abs(engine[0] / engine[1] - ART.engine.w / ART.engine.h) < 0.02); const frame = size('/mine/mole-frame.webp'); assert.ok(Math.abs(frame[0] / frame[1] - ART.frame.w / ART.frame.all) < 0.02); const chunks = size('/mine/mole-chunks.webp'); assert.equal(chunks[0], chunks[1] * 4);
});

test('it is the card of LoneStrike\'s Steampunk, by name in every language, and of no other theme', async () => {
  const { MINE_DICT } = await import('../../danhaus93-solostrike/ui/src/i18n-mine.js'); let theme = '';
  const was = globalThis.document.documentElement; globalThis.document.documentElement = { getAttribute: () => theme };
  for (const t of ['classic', 'gold', 'holidays', 'cash-steam', '']) { theme = t; assert.equal(isMole(), false, t); assert.equal(mineTitle(), 'Strike Gold'); } theme = 'steampunk'; assert.equal(isMole(), true); assert.equal(mineTitle(), 'The Iron Mole');
  globalThis.document.documentElement = was; const hint = Object.keys(MINE_DICT.es).find((k) => k.startsWith('Use the same ports')); assert.ok(hint.includes('Strike Gold')); assert.equal(Object.keys(MINE_DICT).length, 18);
  for (const [l, d] of Object.entries(MINE_DICT)) { assert.ok(d['The Iron Mole'] && d['The Iron Mole'] !== 'The Iron Mole', l); assert.ok(d[hint].includes(d['Strike Gold']), `${l}: the hint has the card's name in it as it is on the card`); assert.ok(d[hint].replace(d['Strike Gold'], d['The Iron Mole']).includes(d['The Iron Mole'])); }
});
