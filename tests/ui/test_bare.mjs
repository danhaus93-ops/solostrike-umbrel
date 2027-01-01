// The numbers of the BareBones theme (danhaus93-solostrike/ui/src/components/bare/bare.js, 3.9.71)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { addresses, closeness, diffSays, effort, effortSays, effortTone, electricity, nodeSays, onFor, shortHash, sparkPoints } from '../../danhaus93-solostrike/ui/src/components/bare/bare.js';

const DAY = 86400e3, A = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt', B = 'qrnn5cc0fs7t3chwtgp7vnchxuafk2ad2vmu9aetpt';

test('a difficulty is written as the old page wrote it', () => {
  for (const [v, want] of [[2.41e9, '2.41G'], [528.4e9, '528G'], [94e6, '94.00M'], [1.9e12, '1.90T'], [999, '999'], [0, '0'], [null, '0'], ['x', '0'], [3.2e18, '3.20E']]) assert.equal(diffSays(v), want);
});

test('how near to a block: as many digits as it takes, and never 1e-7', () => {
  assert.equal(closeness(2.41e9, 528.4e9), '0.456%'); assert.equal(closeness(702e9, 528.4e9), '132.9%'); assert.equal(closeness(0, 528e9), '0%'); assert.equal(closeness(5, 0), '0%');
  assert.match(closeness(300, 528.4e9), /^0\.0{7}\d+%$/); assert.doesNotMatch(closeness(1, 1e15), /e/);
});

test('the round: percent, words and color', () => {
  assert.equal(effortSays(effort(166e9, 528.4e9)), '31.4%'); assert.equal(effortSays(effort(1, 0)), '0.0%'); assert.equal(effortSays(effort(-5, 10)), '0.0%');
  assert.equal(effortSays(148.2), '148%'); assert.equal(effortSays(0.0123), '0.012%');
  assert.deepEqual([99, 100, 249, 250].map((p) => effortTone(p).slice(9, -1)), ['mint', 'gold', 'gold', 'red']);
});

test('the small line goes from the week to now, and is none without a hashrate', () => {
  const p = sparkPoints({ hashrate7d: 1, hashrate24h: 1, hashrate1h: 1, hashrate5m: 1, hashrate1m: 0.5 }).split(' ').map((x) => x.split(',').map(Number));
  assert.equal(p.length, 5); assert.ok(p[4][1] > p[3][1], 'half the speed now: it falls'); assert.ok(p.every(([x, y]) => x >= 2 && x <= 44.1 && y >= 2 && y <= 18));
  assert.equal(sparkPoints({}), null); assert.equal(sparkPoints(null), null);
});

test('how long a miner has been on: since it came back, and no more than the record of it goes back', () => {
  const now = 1.8e12, w = { name: 'a', status: 'online', shareEvents: { firstSeen: now - 40 * DAY } };
  assert.deepEqual(onFor(w, [{ w: 'a', from: now - 3 * DAY, to: now - 2 * DAY }, { w: 'b', from: 1, to: now - 1 }, { w: 'a', from: now - 5 * DAY, to: now - 4 * DAY }], now), { ms: 2 * DAY, more: false });
  assert.deepEqual(onFor(w, [], now), { ms: 7 * DAY, more: true });
  assert.deepEqual(onFor({ ...w, shareEvents: { firstSeen: now - 3600e3 } }, null, now), { ms: 3600e3, more: false });
  assert.equal(onFor({ ...w, status: 'offline' }, [], now), null); assert.equal(onFor({ name: 'x', status: 'online' }, [], now), null);
});

test('addresses: each once, with or without its prefix, and only of miners that are on', () => {
  const w = (name, status = 'online') => ({ name, status });
  assert.equal(addresses([w(`${A}.one`), w(`${A.slice(12)}_two`), w(`${A}.three`)]), 1); assert.equal(addresses([w(`${A}.one`), w(`${B}.x`)]), 2);
  assert.equal(addresses([w(`${A}.one`), w(`${B}.x`, 'offline')]), 1); assert.equal(addresses([w('living_room')]), 0); assert.equal(addresses(null), 0);
});

test('electricity: what was typed comes before what the miners report', () => {
  const e = electricity({ price: 0.12, typed: 0, measured: 1156, days: 500 });
  assert.equal(e.watts, 1156); assert.equal(e.day.toFixed(2), '3.33'); assert.equal(e.week.toFixed(2), '23.30'); assert.equal(Math.round(e.month), 101); assert.equal(Math.round(e.block), 1665);
  assert.equal(electricity({ price: 0.12, typed: 905, measured: 1156, days: 500 }).watts, 905);
  assert.equal(electricity({ price: null, typed: null, measured: 900, days: 500 }).block, 0); assert.equal(electricity({ price: 0.1, typed: 100, measured: 0, days: null }).block, 0);
});

test('a hash is only linked when it is one; the node says its version, not its block size', () => {
  assert.equal(shortHash(`${'0'.repeat(20)}${'ab'.repeat(22)}`), '00000000…ababab'); assert.equal(shortHash('javascript:alert(1)'), ''); assert.equal(shortHash(null), '');
  assert.equal(nodeSays({ name: 'Bitcoin Cash Node', version: '29.1.0(EB32.0)' }), 'Bitcoin Cash Node 29.1.0'); assert.equal(nodeSays({ name: '—', version: '' }), '—'); assert.equal(nodeSays(), '');
});

test('what opens over the page has the colors of the green look', () => {
  const css = readFileSync(new URL('../../danhaus93-solostrike/ui/src/styles/global.css', import.meta.url), 'utf8');
  const vars = (id) => Object.fromEntries([...css.match(new RegExp(`:root\\[data-theme="${id}"\\] \\{\\n([^}]*)\\}`))[1].matchAll(/(--[a-z0-9-]+):([^;]+);/g)].map((m) => [m[1], m[2]]));
  assert.ok(Object.keys(vars('cash')).length > 20); assert.deepEqual(vars('cash-bare'), vars('cash'));
});

test('the donation address is a real one: its checksum is right', () => {
  const src = readFileSync(new URL('../../danhaus93-solostrike/ui/src/components/bare/BareBones.jsx', import.meta.url), 'utf8'), a = src.match(/DONATE = '([^']+)'/)[1], C = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
  const sum = (x) => { let c = 1n; for (const d of [...[...'bitcoincash'].map((q) => q.charCodeAt(0) & 31), 0, ...[...x].map((q) => C.indexOf(q))]) { const t = c >> 35n; c = ((c & 0x07ffffffffn) << 5n) ^ BigInt(d); [0x98f2bc8e61n, 0x79b76d99e2n, 0xf33e5fb3c4n, 0xae2eabe2a8n, 0x1e4f43e470n].forEach((g, i) => { if ((t >> BigInt(i)) & 1n) c ^= g; }); } return c ^ 1n; };
  assert.equal(a.length, 42); assert.equal(sum(a), 0n); assert.notEqual(sum(a.replace('9', '8')), 0n);
});
