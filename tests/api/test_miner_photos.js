// 3.9.52: a user's own photos of their miners (api/src/miner-photos.js): what is taken for a picture, how each is
// kept and named, that one no miner shows is thrown away, and the way into a backup and back.
// Run: cd danhaus93-solostrike/api && node --test ../../tests/api/test_miner_photos.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createMinerPhotos, mergeMinerPhotos, kindOf, LARGEST, MOST, NAMES } = require(path.join(__dirname, '../../danhaus93-solostrike/api/src/miner-photos.js'));

const jpg = (n = 1, size = 5000) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size, n)]);
const png = (n = 1, size = 5000) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(size, n)]);
const webp = (n = 1) => Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1'), Buffer.alloc(3000, n)]);
const box = () => { const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ls-photos-')), 'miner-photos'); return { dir, p: createMinerPhotos(dir), files: () => (fs.existsSync(dir) ? fs.readdirSync(dir) : []) }; };

test('a picture is told by how it begins, whatever it is called', () => {
  assert.deepEqual([kindOf(jpg()), kindOf(png()), kindOf(webp())], ['jpg', 'png', 'webp']);
  for (const no of [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">'.padEnd(400)), Buffer.from('<html>'.padEnd(400)), Buffer.from('GIF89a'.padEnd(400)), Buffer.alloc(400), Buffer.alloc(3), Buffer.alloc(0), null, undefined, 'x'.repeat(500), {}]) assert.equal(kindOf(no), null);
});

test('one is kept in a file named after what is in it, once, and read back as it was', () => {
  const { p, files } = box(), a = p.add(jpg()), b = p.add(png(2), true);
  assert.match(a.id, /^photo-[0-9a-f]{16}$/); assert.match(b.id, /^cut-[0-9a-f]{16}$/);
  assert.deepEqual(p.add(jpg()), a, 'the same one again is the same one'); assert.equal(files().length, 2);
  assert.deepEqual(p.read(a.id), { type: 'image/jpeg', buf: jpg() }); assert.equal(p.read(b.id).type, 'image/png');
  for (const no of ['photo-0000000000000000', '../../config', 'photo-../../persist', '', null, a.id + '.jpg', a.id.toUpperCase()]) { assert.equal(p.read(no), null, String(no)); assert.equal(p.has(no), false); }
});

test('what is no picture, or too large, or one too many, is not kept', () => {
  const { p, files } = box();
  assert.deepEqual(p.add(Buffer.from('hello'.repeat(100))), { error: 'not-a-picture' }); assert.deepEqual(p.add({}), { error: 'not-a-picture' });
  assert.deepEqual(p.add(jpg(1, LARGEST)), { error: 'too-large' }); assert.equal(files().length, 0);
  for (let i = 0; i < MOST; i++) assert.ok(p.add(jpg(i + 1)).id);
  assert.deepEqual(p.add(jpg(200)), { error: 'too-many' }); assert.ok(p.add(jpg(3)).id, 'one that is there already still is');
});

test('which miner shows which: only one that is there, and what no miner shows is thrown away', () => {
  const { p, files } = box(), a = p.add(jpg(1)).id, b = p.add(jpg(2)).id;
  let map = mergeMinerPhotos({}, { 'addr.one': a, 'addr.two': a, 'addr.three': b, 'addr.no': 'photo-0000000000000000', 'addr.model': 'whatsminer', __proto__: a, '': a }, p.has);
  assert.deepEqual(map, { 'addr.one': a, 'addr.two': a, 'addr.three': b });
  p.keep(map); assert.equal(files().length, 2);
  map = mergeMinerPhotos(map, { 'addr.three': null }, p.has); p.keep(map); assert.deepEqual(files(), [a + '.jpg']);
  map = mergeMinerPhotos(map, { 'addr.one': null }, p.has); p.keep(map); assert.equal(files().length, 1, 'the other one shows it still');
  p.keep(mergeMinerPhotos(map, { 'addr.two': null }, p.has)); assert.equal(files().length, 0);
  for (const no of [null, undefined, 'x', [], 5]) assert.deepEqual(mergeMinerPhotos({ x: a }, no, p.has), { x: a });
  const many = Object.fromEntries(Array.from({ length: NAMES }, (_, i) => ['w' + i, a])); assert.equal(Object.keys(mergeMinerPhotos(many, { more: a }, () => true)).length, NAMES);
});

test('into a backup and back; what is not one of ours is left out', () => {
  const from = box(), to = box(), a = from.p.add(jpg(1)).id, b = from.p.add(webp(2), true).id, all = JSON.parse(JSON.stringify(from.p.all()));
  assert.deepEqual(Object.keys(all).sort(), [a, b].sort());
  assert.equal(to.p.load({ ...all, 'photo-0000000000000000': all[a], '../evil': all[a], 'photo-1111111111111111': 'AAAA', x: 5 }), 2);
  assert.deepEqual(to.p.read(a), from.p.read(a)); assert.deepEqual(to.p.read(b), from.p.read(b));
  for (const no of [null, undefined, 'x', 7, []]) assert.equal(to.p.load(no), 0);
});
