// The Crew's painted miners (3.9.33, danhaus93-solostrike/ui/src/miner-art.js): the
// picture each miner gets, for every type the API can name and for the workers' own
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
const { CREW_ART, minerKind } = await import(path.join(UI, 'src/miner-art.js'));
const ADDR = 'bc1qtest0000000000000000000000000000000000.';

test('every type the API can name has its picture', () => {
  const src = fs.readFileSync(path.join(APP, 'api/src/miner-detect.js'), 'utf8');
  const types = [...src.matchAll(/type:\s*'([^']+)'(?:[^}]*?vendor:\s*'([^']*)')?/g)].map((m) => [m[1], m[2]]);
  assert.ok(types.length >= 25, 'read the list: ' + types.length);
  const want = (type, vendor) => vendor === 'Rented' ? 'rack'
    : /nerdq/i.test(type) ? 'quad' : /nerdminer/i.test(type) ? 'pocket' : /axe/i.test(type) ? 'board'
      : /nano|avalon q/i.test(type) ? 'heater' : /cgminer/i.test(type) ? 'crate' : 'box';
  for (const [type, vendor] of types) assert.equal(minerKind({ name: ADDR + 'one', minerType: type, minerVendor: vendor }), want(type, vendor), type);
});

test('what the miner says of itself comes first, then its type, then its name', () => {
  assert.equal(minerKind({ name: ADDR + 'nerdminer', minerType: 'BitAxe Gamma', live: { model: 'NerdQAxe++' } }), 'quad');
  assert.equal(minerKind({ name: ADDR + 'nerdminer', minerType: 'BitAxe Gamma' }), 'board');
  assert.equal(minerKind({ name: ADDR + 'nerdminer' }), 'pocket');
});

test('from a name alone, only what hardly means anything else', () => {
  for (const [name, kind] of Object.entries({ white1: 'crate', garage: 'crate', pay: 'crate', starbase19: 'crate', m1: 'crate', s19xp: 'box', 'S21-hydro': 'box', 'bitaxe-desk': 'board',
    nerdqaxe2: 'quad', 'nerd_octaxe': 'quad', 'my-nerdminer': 'pocket', compacf: 'stick', 'avalon-nano3': 'heater', nano_3s: 'heater', m30s: 'box', 'white1 (SV2)': 'crate' })) {
    assert.equal(minerKind({ name: ADDR + name }), kind, name);
  }
  assert.equal(minerKind({ name: 'bitaxe' }), 'board', 'without an address before it');
  assert.equal(minerKind(null), 'crate'); assert.equal(minerKind({}), 'crate');
});

test('rented hashrate, however it is named', () => {
  for (const n of ['braiins', 'Braiins2', 'nicehash', 'mrr1', 'rental', 'hashpower.7']) assert.equal(minerKind({ name: ADDR + n }), 'rack', n);
  assert.equal(minerKind({ name: ADDR + 'x', minerVendor: 'Rented' }), 'rack');
});

test('each picture the app shows is there, under an address that changes with it', () => {
  const files = [], walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (f.isDirectory()) walk(path.join(d, f.name)); else if (/\.(jsx?|css|html)$/.test(f.name)) files.push(path.join(d, f.name)); } };
  walk(path.join(UI, 'src'));
  const named = new Map();
  for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/['"`(]\/(crew|badges|year|mine)\/([a-z0-9-]+\.(?:webp|png|jpg))(?:\?v=([0-9a-f]+))?/g)) named.set(m[1] + '/' + m[2], m[3] || '');
  for (const v of Object.values(CREW_ART)) assert.ok(named.has(v.slice(1).split('?')[0]), v);
  assert.ok(named.size >= 15, [...named.keys()].join(' '));
  for (const [file, v] of named) {
    const at = path.join(UI, 'public', file);
    assert.ok(fs.existsSync(at), file + ' is there');
    const md5 = crypto.createHash('md5').update(fs.readFileSync(at)).digest('hex');
    assert.ok(v.length >= 8 && md5.startsWith(v), `${file}?v=${v}: its file begins ${md5.slice(0, 8)}`);
  }
  // and none that nothing shows
  for (const dir of ['crew', 'badges', 'year', 'mine']) for (const f of fs.readdirSync(path.join(UI, 'public', dir))) assert.ok(named.has(dir + '/' + f), dir + '/' + f + ' is used');
});
