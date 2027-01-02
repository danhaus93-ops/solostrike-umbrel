// The miners LoneStrike knows (3.9.33, 3.9.34: danhaus93-solostrike/ui/src/miner-catalog.js):
// the picture each miner gets, for every type the API can name and for the workers' own
// names, and the picture files themselves: there, and under an address that changes
// with them (nginx tells browsers to keep them).
// Run: node --test tests/ui/test_miner_art.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const APP = new URL('../../danhaus93-solostrike/', import.meta.url).pathname, UI = path.join(APP, 'ui');
const { CREW_ART, CREW_BIG, ART_SCALE, ART_FEET, CATALOG, TO_PICK, minerKind, minerModel, guessModel, pickedModel, setMinerModels, setMinerModel } = await import(path.join(UI, 'src/miner-catalog.js'));
const ADDR = 'bc1qtest0000000000000000000000000000000000.';

test('every type the API can name has its picture', () => {
  const src = fs.readFileSync(path.join(APP, 'api/src/miner-detect.js'), 'utf8');
  const types = [...src.matchAll(/type:\s*'([^']+)'(?:[^}]*?vendor:\s*'([^']*)')?/g)].map((m) => [m[1], m[2]]);
  assert.ok(types.length >= 25, 'read the list: ' + types.length);
  const PHOTO = [[/zyber/i, 'quad'], [/apollo/i, 'apollo'], [/heatbit/i, 'heater'], [/nerdqx/i, 'nerdqx'], [/nerdhaxe|q1370/i, 'nerdqaxe'], [/nerdeko/i, 'octaxe'], [/nerdq/i, 'nerdqaxe'], [/nerdminer/i, 'pocket'], [/octaxe/i, 'octaxe'], [/nerdaxe/i, 'nerdaxe'], [/hex/i, 'quad'], [/bc08/i, 'bc08'], [/bc04/i, 'bc04'], [/bc01/i, 'bc01'], [/thor/i, 'thor'], [/jingle/i, 'btcsolo'], [/lucky/i, 'lucky'],
    [/gekko/i, 'board'], [/axe/i, 'bitaxe'], [/nano/i, 'nano3s'], [/avalon q/i, 'avalonq'], [/cgminer/i, 'crate'], [/antminer s21/i, 's21'], [/antminer/i, 's19'], [/whatsminer/i, 'whatsminer']];
  const want = (type, vendor) => vendor === 'Rented' ? 'rack' : (PHOTO.find(([re]) => re.test(type)) || [0, 'box'])[1];
  for (const [type, vendor] of types) assert.equal(minerKind({ name: ADDR + 'one', minerType: type, minerVendor: vendor }), want(type, vendor), type);
});

test('what the miner says of itself comes first, then its type, then its name', () => {
  assert.equal(minerKind({ name: ADDR + 'nerdminer', minerType: 'BitAxe Gamma', live: { model: 'NerdQAxe++' } }), 'nerdqaxe');
  assert.equal(minerKind({ name: ADDR + 'nerdminer', minerType: 'BitAxe Gamma' }), 'bitaxe');
  assert.equal(minerKind({ name: ADDR + 'nerdminer' }), 'pocket');
});

test('from a name alone, only what hardly means anything else', () => {
  for (const [name, kind] of Object.entries({ white1: 'crate', garage: 'crate', pay: 'crate', starbase19: 'crate', m1: 'crate', s19xp: 's19', 'S21-hydro': 's21', s9j: 's9', 'bitaxe-desk': 'bitaxe',
    nerdqaxe2: 'nerdqaxe', 'nerd_octaxe': 'octaxe', 'bitaxe-hex': 'quad', 'my-nerdminer': 'pocket', compacf: 'stick', 'avalon-nano3': 'nano3s', nano_3s: 'nano3s', 'avalon-q': 'avalonq', 'avalon-mini3': 'avalonmini', m30s: 'whatsminer', s17e: 's19', 'white1 (SV2)': 'crate' })) {
    assert.equal(minerKind({ name: ADDR + name }), kind, name);
  }
  assert.equal(minerKind({ name: 'bitaxe' }), 'bitaxe', 'without an address before it');
  assert.equal(minerKind(null), 'crate'); assert.equal(minerKind({}), 'crate');
});

test('rented hashrate, however it is named', () => {
  for (const n of ['braiins', 'Braiins2', 'nicehash', 'mrr1', 'rental', 'hashpower.7']) assert.equal(minerKind({ name: ADDR + n }), 'rack', n);
  for (const n of ['MrRobot', 'mrrabbit2']) assert.notEqual(minerKind({ name: ADDR + n }), 'rack', n);
  assert.equal(minerKind({ name: ADDR + 'x', minerVendor: 'Rented' }), 'rack');
});

test('the list: every line has its picture, and an id the API takes', () => {
  assert.equal(new Set(CATALOG.map((m) => m.id)).size, CATALOG.length);
  for (const m of CATALOG) assert.doesNotMatch(m.name, /BTC|Bitcoin/, m.name + ': LoneStrike Cash would say BCH');
  for (const m of CATALOG) { assert.ok(CREW_ART[m.art], m.id); assert.match(m.id, /^[a-z0-9][a-z0-9-]{0,39}$/); assert.ok(m.name); }
  const ids = [...TO_PICK].map((m) => m.id), looks = ids.filter((id) => id.includes('--'));
  assert.deepEqual(ids.filter((id) => !looks.includes(id)).sort(), CATALOG.map((m) => m.id).sort(), 'all of them can be picked, once');
  for (const k of Object.keys(CREW_ART)) assert.ok(TO_PICK.some((m) => m.art === k), k + ': a picture nothing uses');
  for (const [k, v] of Object.entries(ART_FEET)) assert.ok(CREW_ART[k] && v > 0 && v < 0.3, k);
  for (const k of Object.keys(ART_SCALE)) assert.ok(CREW_ART[k] && ART_SCALE[k] > 1 && ART_SCALE[k] <= 1.2, k);
});

test('a miner in more than one color: each can be picked, right after its own, and stays', () => {
  const looks = TO_PICK.filter((m) => m.id.includes('--')); assert.ok(looks.length >= 7, String(looks.length));
  const all = fs.readFileSync(path.join(UI, 'src/i18n-cards.js'), 'utf8');
  for (const m of looks) {
    const [of, key] = m.id.split('--'), own = CATALOG.find((x) => x.id === of), near = TO_PICK.slice(0, TO_PICK.indexOf(m)).reverse().find((x) => !x.id.includes('--'));
    assert.equal(near && near.id, of, m.id + ' stands with its own'); assert.match(m.id, /^[a-z0-9][a-z0-9-]{0,39}$/, m.id); assert.ok(key && CREW_ART[m.art] && CREW_BIG[m.art], m.id + ' has its photo, small and large');
    assert.equal(m.name, own.name); assert.ok(own.look && m.look && own.look !== m.look && own.art !== m.art, m.id); assert.ok(!m.says && !m.named, m.id + ': no miner tells its color');
    for (const word of [own.look, m.look]) assert.ok(all.includes(`\n  '${word}': [`), word + ' in every language');
  }
  const w = { name: ADDR + 'shelf', minerType: 'Lucky Miner' };
  setMinerModels({}); assert.equal(minerKind(w), 'lucky');
  setMinerModels({ [w.name]: 'lucky-miner--blue' }); assert.equal(minerKind(w), 'luckyblue'); assert.equal(pickedModel(w).name, 'Lucky Miner'); assert.equal(guessModel(w).id, 'lucky-miner');
  setMinerModels({ [w.name]: 'lucky-miner--pink' }); assert.equal(minerKind(w), 'lucky', 'one a later version knows'); setMinerModels({});
});

test('told apart by model, not only by kind', () => {
  const of = (o) => minerModel({ name: ADDR + 'x', ...o }).id;
  for (const [type, id] of Object.entries({ 'Antminer S19 XP': 'antminer-s19', 'Antminer S21': 'antminer-s21', 'Antminer T21': 'antminer-s21', 'Antminer S9': 'antminer-s9', 'Avalon Nano 3S': 'avalon-nano', 'Avalon Q': 'avalon-q', Avalon: 'avalon',
    'NerdQaxe++': 'nerdqaxe', NerdHaxe: 'nerdhaxe', NerdEKO: 'nerdeko', Q1370: 'q1370', 'BitAxe Gamma': 'bitaxe', 'BitAxe Hex': 'bitaxe-hex', GekkoAxe: 'gekko-axe', NerdMiner: 'nerdminer', Whatsminer: 'whatsminer' })) assert.equal(of({ minerType: type }), id, type);
  // the ones of 3.9.52, by what they say or by their name; a name that may mean anything stays what it is
  for (const [type, id] of Object.entries({ NerdAxe: 'nerdaxe', NerdQX: 'nerdqx', NerdOctaxe: 'nerdoctaxe', 'Hammer BC01': 'hammer-bc01', 'Hammer BC04': 'hammer-bc04', 'Hammer BC08': 'hammer-bc08', 'Hammer Thor': 'hammer-thor', 'Lucky Miner': 'lucky-miner', 'Jingle Miner': 'jingle-solo' })) assert.equal(of({ minerType: type }), id, type);
  for (const [name, id] of Object.entries({ nerdaxe1: 'nerdaxe', 'nerd-qx': 'nerdqx', nerdqaxe: 'nerdqaxe', 'hammer-bc04': 'hammer-bc04', bc08: 'hammer-bc08', 'thor-x1': 'hammer-thor', lv07: 'lucky-miner', thor: 'unknown', loki: 'unknown', hammer: 'unknown' })) assert.equal(minerModel({ name: ADDR + name }).id, id, name);
  assert.equal(of({ live: { model: 'BMM 101' } }), 'braiins-mini'); assert.equal(of({ live: { model: 'BMM101' } }), 'braiins-mini'); assert.equal(of({ live: { model: 'NerdOCTAXE-γ' } }), 'nerdoctaxe');
});

test('one picked by hand stays, on every state the API sends, until it is given back', () => {
  const w = { name: ADDR + 'garage' }, s19 = { name: ADDR + 's19', minerType: 'Antminer S19 XP' };
  setMinerModels({}); assert.equal(minerModel(w).id, 'unknown'); assert.equal(pickedModel(w), null);
  setMinerModel(w.name, 'whatsminer'); assert.equal(minerModel(w).id, 'whatsminer'); assert.equal(minerKind(w), 'whatsminer');
  setMinerModels({}); assert.equal(minerModel(w).id, 'whatsminer', 'the API has not said it yet');
  setMinerModels({ [w.name]: 'whatsminer', [s19.name]: 'antminer-s21' }); assert.equal(minerModel(s19).id, 'antminer-s21'); assert.equal(guessModel(s19).id, 'antminer-s19', 'what the app makes of it is still known');
  setMinerModel(w.name, null); assert.equal(minerModel(w).id, 'unknown');
  setMinerModels({ [s19.name]: 'no-such-miner' }); assert.equal(minerModel(s19).id, 'antminer-s19', 'an id from a newer version');
  assert.equal(minerModel({ name: 'constructor' }).id, 'unknown'); setMinerModels(null); assert.equal(pickedModel(s19), null);
});

test('each picture the app shows is there, under an address that changes with it', () => {
  const files = [], walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (f.isDirectory()) walk(path.join(d, f.name)); else if (/\.(jsx?|css|html)$/.test(f.name)) files.push(path.join(d, f.name)); } };
  walk(path.join(UI, 'src'));
  const named = new Map();
  for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/['"`(]\/(crew\/big|crew|badges|coins|year|mine|vault|ore|gems|steam|note|roll|jade|trophies|share|block)\/([a-z0-9-]+\.(?:webp|png|jpg|svg))(?:\?v=([0-9a-f]+))?/g)) named.set(m[1] + '/' + m[2], m[3] || '');
  for (const v of [...Object.values(CREW_ART), ...Object.values(CREW_BIG)]) assert.ok(named.has(v.slice(1).split('?')[0]), v);
  for (const k of Object.keys(CREW_BIG)) assert.equal(path.basename(CREW_BIG[k]).split('?')[0], path.basename(CREW_ART[k]).split('?')[0], k + ': the same photo, larger');
  assert.ok(named.size >= 15, [...named.keys()].join(' '));
  for (const [file, v] of named) {
    const at = path.join(UI, 'public', file);
    assert.ok(fs.existsSync(at), file + ' is there');
    const md5 = crypto.createHash('md5').update(fs.readFileSync(at)).digest('hex');
    assert.ok(v.length >= 8 && md5.startsWith(v), `${file}?v=${v}: its file begins ${md5.slice(0, 8)}`);
  }
  // and none that nothing shows
  for (const dir of ['crew', 'crew/big', 'badges', 'coins', 'year', 'mine', 'vault', 'ore', 'gems', 'steam', 'note', 'roll', 'jade', 'trophies', 'share', 'block']) for (const f of fs.readdirSync(path.join(UI, 'public', dir), { withFileTypes: true })) assert.ok(f.isDirectory() || named.has(dir + '/' + f.name), dir + '/' + f.name + ' is used');
});

// A user's own photos (miner-photos.js): one that didn't come, because the pool was just starting again, is asked for
// once more; one that is gone is not (3.9.53)
test('an own photo that did not come is asked for again, one that is gone is not', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const was = { fetch: globalThis.fetch, Image: globalThis.Image, make: URL.createObjectURL }; let answer = 502; const asked = [];
  globalThis.fetch = async (u) => { asked.push(u.split('/').pop()); return { ok: answer === 200, status: answer, blob: async () => 'picture' }; };
  URL.createObjectURL = () => 'blob:1'; globalThis.Image = class { set src(v) { queueMicrotask(() => this.onload()); } };
  const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  try {
    const P = await import(path.join(UI, 'src/miner-photos.js')), C = await import(path.join(UI, 'src/miner-catalog.js'));
    C.setMinerPhotos({ 'a.x': 'photo-1111', 'a.y': 'photo-2222' });
    P.askPhoto('photo-1111'); await settle(); assert.equal(P.photoNow('photo-1111'), null, 'the model\'s picture meanwhile'); assert.deepEqual(asked, ['photo-1111']);
    P.askPhoto('photo-1111'); await settle(); assert.equal(asked.length, 1, 'not again at once');
    answer = 200; t.mock.timers.tick(60000); await settle(); assert.equal(asked.length, 2); assert.equal(P.photoNow('photo-1111').url, 'blob:1', 'now it is there');
    answer = 404; P.askPhoto('photo-2222'); await settle(); t.mock.timers.tick(600000); await settle(); assert.equal(asked.length, 3, 'gone is gone');
    answer = 502; P.askPhoto('photo-3333'); await settle(); t.mock.timers.tick(60000); await settle(); assert.equal(asked.length, 4, 'and nobody shows this one any more');
    C.setMinerPhotos({});
  } finally { globalThis.fetch = was.fetch; globalThis.Image = was.Image; URL.createObjectURL = was.make; }
});
