// The trophy room and the Luckiest Striker race as the dashboard reads them (3.9.51): trophies.js,
// race.js and the colours of trophy-art.js. The cards themselves, in a browser, are
// test_trophies_browser.py's; what the pool keeps is in tests/api/test_trophies.js and test_week_luck.js.
//
//   node --test tests/ui/test_trophies.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike'), at = (f) => pathToFileURL(path.join(ROOT, 'ui', 'src', f)).href, require = createRequire(import.meta.url);
const store = new Map(); globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
const T = await import(at('trophies.js')), R = await import(at('race.js')), A = await import(at('trophy-art.js')), { makeTT, LANG_CODES } = await import(at('i18n.js')).then((m) => ({ makeTT: m.makeTT, LANG_CODES: m.SUPPORTED }));
const API = path.join(ROOT, 'api', 'src'), pool = require(path.join(API, 'trophies.js')), hooks = require(path.join(API, 'webhooks.js'));
const DAY = 86400e3, G = 1e9, NOW = Date.UTC(2026, 11, 26, 16);

test('the same twelve as the pool\'s, at the same steps, called the same in its messages', () => {
  assert.deepEqual(T.IDS, pool.IDS); assert.deepEqual(Object.entries(T.STEP), pool.steps(false));
  for (const lang of ['en', 'de', 'ja', 'ar', 'th']) for (const id of T.IDS) {
    if (id === 'block') continue;        // a block has its own message
    const said = JSON.parse(hooks.buildRequest('https://discord.com/api/webhooks/1/x', 'trophy', { trophies: [{ id, at: 1 }], workers: [] }, { lang }).body).content;
    assert.ok(said.includes(T.trophyName(id, makeTT(lang))), `${lang} ${id}: ${said}`);
  }
  // and in LoneStrike Cash, where the largest is 500 G
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `globalThis.window = { __LS_COIN: 'bch' }; const T = await import(${JSON.stringify(at('trophies.js'))}); console.log(JSON.stringify([T.STEP.grand, T.trophyName('grand'), T.plate('grand')]));`], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(out), [pool.steps(true).at(-1)[1], '500 G share', '500 G']);
});

test('the shelf: every trophy in its place, reached or how far it is', () => {
  const s = T.shelf({ got: { pick: { at: NOW - 130 * DAY, early: true }, gold: { at: NOW - 40 * DAY, by: true, early: true }, bolt: { at: null, early: true }, block: { at: NOW, n: 2, who: 'x.s19' } }, now: { best: 121 * G, work: 4e20, first: NOW - 130 * DAY, crew: 3 } }, undefined, NOW);
  assert.deepEqual(s.map((x) => x.id), T.IDS); const of = (id) => s.find((x) => x.id === id);
  assert.deepEqual([of('pick').got, of('gold').by, of('bolt').at, of('block').n, of('block').who], [true, true, null, 2, 'x.s19']); assert.ok(!('p' in of('pick')));
  assert.deepEqual([of('grand').got, of('grand').p, of('grand').text], [false, 0.121, '121.00 G of 1 T']);
  assert.deepEqual([of('lantern').text, of('shield').text, of('shield').p], ['130 of 365', '3 of 5', 0.6]); assert.equal(of('medal').p, 1);
  assert.deepEqual([of('crown').text, of('target').text], ['win a week', 'not yet']);
  // nothing of it yet, and a pool before 3.9.51
  for (const st of [null, {}, { got: {}, now: null }]) { const e = T.shelf(st); assert.equal(e.length, 12); assert.ok(e.every((x) => !x.got && x.p >= 0 && x.p <= 1 && x.text)); }
});

test('every word on it fits its plate and is there in every language', () => {
  assert.equal(LANG_CODES.length, 19);
  for (const lang of LANG_CODES) { const tt = makeTT(lang); for (const x of T.shelf(null, tt)) { assert.ok(x.name && x.plate && x.text, `${lang} ${x.id}`); assert.ok([...x.plate].length <= 13, `${lang} ${x.id}: ${x.plate}`); assert.ok(!/[{}]/.test(x.name + x.plate + x.text)); } }
});

test('what this browser has seen: old ones say nothing, a new one is shown once, a second block is new again', () => {
  store.clear(); const st = { got: { pick: { at: NOW - 200 * DAY, early: true }, gold: { at: NOW - 3 * DAY }, shield: { at: NOW - DAY }, medal: { at: NOW - 60 * DAY } } };
  assert.deepEqual(T.unseen(st, T.loadSeen(), NOW), ['shield', 'gold'], 'the newest first; what is a month old is no news to a browser that never looked');
  T.markSeen(st, ['shield']); assert.deepEqual(T.unseen(st, T.loadSeen(), NOW), ['gold']); T.markSeen(st, ['gold']); assert.deepEqual(T.unseen(st, T.loadSeen(), NOW), []);
  const b = { got: { block: { at: NOW - DAY, n: 1 } } }; T.saveSeen(b); assert.deepEqual(T.unseen(b, T.loadSeen(), NOW), []); assert.deepEqual(T.unseen({ got: { block: { at: NOW, n: 2 } } }, T.loadSeen(), NOW), ['block']);
  // a browser that keeps nothing, or something broken
  for (const x of ['', 'x', '[1', '5', 'null']) { store.set('ls_trophies_seen_v1', x); assert.ok(T.loadSeen() === null); assert.deepEqual(T.unseen(st, T.loadSeen(), NOW), ['shield', 'gold']); }
  assert.deepEqual(T.unseen(null), []);
});

const peer = (k, luck, o = {}) => ({ pubkey: k, hashrate: 1e12, alias: null, aliasState: null, week: luck == null ? null : { luck, best: luck * G, h: 90, in: true }, ...o });
test('the race: by luck, yourself with your own numbers, and only who mined half of the week', () => {
  const mine = { w: 2972, luck: 2.5, best: 9 * G, h: 100, in: true, ends: NOW + DAY };
  const ns = { enabled: true, race: { w: 2972, ends: NOW + DAY, last: null }, peers: [peer('aaaa1', 1.2), peer('me', 9, { isOwn: true }), peer('bbbb2', 5, { alias: 'Rocky', aliasState: 'verified' }), peer('cccc3', 50, { week: { luck: 50, best: G, h: 2, in: false } }), peer('dddd4', null), peer('eeee5', 7, { filtered: true })] };
  const r = R.race(ns, mine, 'classic'); assert.deepEqual(r.list.map((x) => [x.name, x.luck, x.own]), [['Rocky', 5, false], [null, 2.5, true], ['striker-aaaa', 1.2, false]]);
  assert.equal(r.racing, true); assert.equal(r.inIt, true); assert.equal(r.own.luck, 2.5); assert.equal(r.ends, NOW + DAY); assert.equal(r.last, null);
  // not yet half of the week, or no share yet
  const out = R.race(ns, { ...mine, in: false }, 'classic'); assert.equal(out.inIt, false); assert.equal(out.own.luck, 2.5); assert.equal(out.racing, false); assert.equal(R.race(ns, { luck: 0 }, 'classic').own, null);
  // Pulse off: your own luck, and when the week is over
  const off = R.race({ enabled: false }, mine); assert.deepEqual([off.list, off.own.luck, off.ends], [[], 2.5, NOW + DAY]); assert.deepEqual(R.race(null, null).list, []);
});

test('a name is said only if it is really that pool\'s', () => {
  const p = (o) => R.poolName({ pubkey: 'abcd1234', ...o }); assert.equal(p({ alias: 'Rocky', aliasState: 'verified' }), 'Rocky');
  for (const s of ['impostor', 'unverified', null]) assert.equal(p({ alias: 'Rocky', aliasState: s }), 'striker-abcd'); assert.equal(R.poolName(null), 'striker-????');
});

test('last week\'s winner wears the crown', () => {
  const ns = { race: { last: { w: 2971, racers: 4, top: [{ id: 'bbbb2', luck: 7 }, { id: 'you', luck: 3 }] } } };
  assert.equal(R.wonLast(ns, { pubkey: 'bbbb2' }), true); assert.equal(R.wonLast(ns, { pubkey: 'me', isOwn: true }), false); assert.equal(R.wonLast({ race: { last: { top: [{ id: 'you' }] } } }, { pubkey: 'me', isOwn: true }), true); assert.equal(R.wonLast({}, { pubkey: 'x' }), false);
});

test('weeks are counted as on a calendar, and the time left in the short way', () => {
  const L = require(path.join(API, 'week-luck.js')), week = (iso) => R.calendarWeek(L.weekOf(Date.parse(iso)));
  assert.deepEqual(['2026-12-26', '2026-12-28', '2027-01-03', '2027-01-04', '2026-01-01', '2024-12-30', '2025-06-18'].map(week), [52, 53, 53, 1, 1, 1, 25]);
  assert.deepEqual([6 * DAY + 5 * 3600e3, 5 * 3600e3 + 61e3, 9 * 60e3, -5].map((ms) => R.left(NOW + ms, NOW)), ['6d 5h', '5h 1m', '9m', '0m']);
  assert.deepEqual([0.42, 1.26, 9.96, 57.7, 1234.5, undefined].map(R.fmtLuck), ['0.4×', '1.3×', '10.0×', '58×', '1,235×', '—']);
});

test('the glass takes the look\'s colour; gold, silver and black stay as they were painted', () => {
  const one = (rgb, to) => [...A.tint(Uint8ClampedArray.from([...rgb, 255]), to)].slice(0, 3), hue = (c) => { const [, a, b] = A.oklab(...c); return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360; };
  const cyan = [40, 170, 205], orange = [247, 147, 26], green = [52, 211, 153], red = [200, 16, 46];
  for (const to of [orange, green, red]) { const c = one(cyan, to), d = Math.abs(hue(c) - hue(to)); assert.ok(Math.min(d, 360 - d) < 20, `${to}: ${c}`); }
  for (const keep of [[212, 175, 55], [200, 200, 200], [12, 12, 14], [255, 244, 200], [120, 70, 30]]) assert.deepEqual(one(keep, green), keep);
  // what is transparent is not touched, a grey look makes grey glass
  assert.deepEqual([...A.tint(Uint8ClampedArray.from([40, 170, 205, 0]), orange)], [40, 170, 205, 0]); const g = one(cyan, [128, 128, 128]); assert.ok(Math.max(...g) - Math.min(...g) < 46, g);
});

test('of the Steampunk set only the block has a second picture, the green one of LoneStrike Cash (3.9.52)', () => {
  const urls = (coin, look) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `globalThis.window = { __LS_COIN: ${JSON.stringify(coin)} }; globalThis.document = { documentElement: { getAttribute: () => ${JSON.stringify(look)} } }; const A = await import(${JSON.stringify(at('trophy-art.js'))}), T = await import(${JSON.stringify(at('trophies.js'))}); console.log(JSON.stringify([...T.IDS, 'crown-alone'].map((id) => { const a = A.trophyArt(id); return [id, a.url.split('?')[0], a.glass]; })));`], { encoding: 'utf8' }));
  const btc = urls('', 'steampunk'), bch = urls('bch', 'cash-steam');
  assert.deepEqual(btc.map(([id, u]) => u), btc.map(([id]) => `/trophies/s-${id}.webp`)); assert.ok([...btc, ...bch].every(([, , g]) => !g));
  assert.deepEqual(bch.filter(([, u], i) => u !== btc[i][1]), [['block', '/trophies/s-block-cash.webp', false]]);
  // every other look has the set whose glass is tinted
  assert.deepEqual(urls('bch', 'cash').find(([id]) => id === 'block'), ['block', '/trophies/m-block.webp', true]);
});
