'use strict';
// Eight relays that work, from a longer list, by themselves (3.9.66; api/src/relays.js, network-stats.js). Gavin: "is it possible to
// have a bigger relay database that auto tries multiple until it finds 8 working ones?", "Have it automatically renew itself" and
// "Make sure to test this new relay feature before we release?" Real relays are tried by a job of ours; here they break on demand.
//   PULSE_EIGHT_API=<api folder of 3.9.65> tries an older version against this one, too
const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { relay, pool, stopAll, API } = require('./relay_rig');
const { LIST, WANT, KEY: KEY_OURS, clean, readList, createRelays } = require(path.join(API, 'src', 'relays.js'));
const { finalizeEvent, generateSecretKey, getPublicKey, verifyEvent } = require(path.join(API, 'node_modules', 'nostr-tools', 'lib', 'cjs', 'pure.js'));
afterEach(stopAll);
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), HOUR = 3600e3, names = (n, a = 'r') => Array.from({ length: n }, (_, i) => `wss://${a}${i + 1}.example.org`);
const until = async (f, what, ms = 15000) => { const end = Date.now() + ms; let x; while (Date.now() < end) { x = await f(); if (x) return x; await wait(40); } return assert.fail(`never: ${what()}`); };
const heard = (...u) => Object.fromEntries(u.map((x) => [x, { ok: true, why: '', heard: true }]));

test('the list: public addresses, no two alike, and the four at the front that the versions before this one use, too', () => {
  assert.ok(LIST.length >= 16 && WANT === 8); assert.equal(new Set(LIST).size, LIST.length); assert.deepEqual(LIST.map(clean), LIST);
  assert.deepEqual(LIST.slice(0, 4), ['wss://nos.lol', 'wss://relay.primal.net', 'wss://nostr.mom', 'wss://nostr.bitcoiner.social']);
  for (const bad of ['ws://a.example.org', 'https://a.example.org', 'wss://192.168.1.5', 'wss://10.0.0.1:4848', 'wss://[fe80::1]', 'wss://umbrel.local', 'wss://nas.lan', 'wss://localhost', 'wss://router', 'wss://a.example.org:8080', 'wss://u:p@a.example.org', 'wss://a.example.org/?x=1', 'wss://x.onion', 'wss://127.0.0.1.', 'wss://0x7f.1', 'wss://2130706433', '', null, 7, 'x'.repeat(200)]) assert.equal(clean(bad), null, String(bad));
  assert.equal(clean('wss://Relay.Example.org:443/'), 'wss://relay.example.org'); assert.equal(clean('wss://a.example.org/inbox/'), 'wss://a.example.org/inbox');
});

test('everybody takes the first eight, and who drops out is replaced by the next one, in the same order', () => {
  let t = 1.8e12, kept = null; const l = names(12), make = (saved) => createRelays({ list: l, saved, save: (o) => { kept = JSON.parse(JSON.stringify(o)); }, now: () => t }), p = make();
  assert.deepEqual(p.active(), l.slice(0, 8)); assert.equal(p.want, 8);
  // a refusal for good: out at once, for a day. The ones that work are what it is measured by
  assert.deepEqual(p.judged({ ...heard(l[0], l[1]), [l[2]]: { ok: false, why: 'restricted: Pay on https://x for access.', heard: false } }), [l[2]]); assert.deepEqual(p.active(), [...l.slice(0, 2), ...l.slice(3, 9)]); assert.ok(p.proven(l[0]) && !p.proven(l[3]));
  // a refusal that may pass: the second time, for an hour. Silence the same, taken but not passed on the third time
  const round = () => p.judged({ ...heard(l[0]), [l[3]]: { ok: false, why: 'rate-limited: slow down', heard: false }, [l[4]]: { ok: undefined, heard: false }, [l[5]]: { ok: true, heard: false } });
  assert.deepEqual([round(), round(), round()], [[], [l[3], l[4]], [l[5]]]); assert.deepEqual(p.active(), [l[0], l[1], l[6], l[7], l[8], l[9], l[10], l[11]]);
  // after an hour they get another chance, at their old place; the next time it takes four hours
  t += HOUR + 1; assert.ok(p.active().includes(l[3]) && !p.active().includes(l[2]) && !p.active().includes(l[11])); round(); round(); assert.ok(p.benched(l[3])); t += 2 * HOUR; assert.ok(p.benched(l[3])); t += 3 * HOUR; assert.ok(!p.benched(l[3]));
  // one good message, and all is forgotten
  p.judged(heard(l[3])); round(); assert.ok(!p.benched(l[3])); round(); assert.ok(p.benched(l[3])); t += HOUR + 1; assert.ok(!p.benched(l[3]), 'an hour again, not a day');
  // the next start knows it all
  p.judged(heard(l[0])); const q = make(kept); assert.deepEqual(q.active(), p.active()); assert.ok(q.proven(l[0]) && q.benched(l[2])); for (const odd of [null, 5, {}, { list: 5, notes: 7 }, { notes: { direct: { x: null, [l[0]]: { until: 9e99 } } } }]) assert.equal(make(odd).active().length, 8);
});

test('it is not the relays when nobody gets through, and nobody goes without a replacement', () => {
  const l = names(10), p = createRelays({ list: l }), no = Object.fromEntries(l.slice(0, 5).map((u) => [u, { ok: false, why: 'invalid: created_at too far in the future', heard: false }]));
  for (let i = 0; i < 9; i++) assert.deepEqual(p.judged(no), [], 'a wrong clock is ours'); for (let i = 0; i < 9; i++) assert.equal(p.failed(l[0], 'ENOTFOUND', 0), false, 'no internet'); assert.deepEqual(p.active(), l.slice(0, 8));
  const q = createRelays({ list: l }); assert.deepEqual([1, 2, 3].map(() => q.failed(l[0], 'ECONNREFUSED', 5)), [false, false, true]); q.held(l[1]); assert.equal(q.failed(l[1], 'x', 5), false);
  for (const u of l.slice(1)) for (let i = 0; i < 4; i++) q.failed(u, 'x', 5); assert.equal(q.active().length, 8); assert.equal(q.all().filter(q.benched).length, 2, 'two could step in, so two went');
  const small = createRelays({ list: l.slice(0, 2) }); for (let i = 0; i < 9; i++) small.failed(l[0], 'x', 1); assert.deepEqual(small.active(), l.slice(0, 2)); assert.equal(small.want, 2);
  // Tor is another way: what doesn't let Tor in is fine without it
  const w = createRelays({ list: l }); w.route('tor'); for (let i = 0; i < 3; i++) w.failed(l[0], 'x', 5); assert.ok(!w.active().includes(l[0])); w.route('direct'); assert.ok(w.active().includes(l[0])); w.route('tor'); assert.ok(!w.active().includes(l[0]));
});

test('whom a message goes to: five, new ones first, and two that are known to work among them', () => {
  const l = names(8), p = createRelays({ list: l }), same = (x) => x; assert.equal(p.choose(l, 5, same).length, 5); p.judged(heard(l[6], l[7], l[5]));
  assert.deepEqual(p.choose(l, 5, same), [l[0], l[1], l[2], l[5], l[6]]); p.judged(heard(...l)); assert.equal(new Set(p.choose(l, 5, same)).size, 5); assert.deepEqual(p.choose(l.slice(0, 2), 5, same), l.slice(0, 2)); assert.deepEqual(p.choose([], 5, same), []);
  // a report: those that work, then the rest, and the ones on the bench at the very end
  const m = names(12), r = createRelays({ list: m }); r.judged({ ...heard(m[3]), [m[0]]: { ok: false, why: 'blocked: no' } }); assert.equal(r.inOrder().length, 12); assert.equal(r.inOrder()[0], m[3]); assert.equal(r.inOrder().at(-1), m[0]);
});

const sk = generateSecretKey(), KEY = getPublicKey(sk), signed = (relays, { at = Math.floor(Date.now() / 1000), key = sk, d = 'lonestrike-relays', content, kind = 30078 } = {}) => finalizeEvent({ kind, created_at: at, tags: [['d', d], ['t', 'lonestrike-relays']], content: content || JSON.stringify({ v: 1, relays }) }, key);
test('a renewed list: only with our signature, only public addresses, only a newer one', () => {
  const l = names(10), fresh = names(10, 'n'), p = createRelays({ list: l, key: KEY, verify: verifyEvent }), sec = Math.floor(Date.now() / 1000), other = generateSecretKey(), good = signed(fresh, { at: sec - 100 });
  for (const bad of [null, {}, 'x', signed(fresh, { key: other }), { ...good, content: good.content.replace('n1', 'evil') }, { ...signed(fresh, { key: other }), pubkey: KEY }, { ...good, sig: '0'.repeat(128) }, signed(fresh, { d: 'other' }), signed(fresh, { kind: 1 }), signed(fresh, { at: sec + 3 * 86400 }), signed(fresh.slice(0, 7)), signed(fresh, { content: 'x' }), signed(fresh, { content: '{"v":2}' }), signed(Array(20).fill('wss://192.168.1.1')), signed([...names(5), 'wss://10.0.0.1', 'wss://a.local', 'ws://b.example.org'])]) assert.equal(p.renew(bad), false, JSON.stringify(bad).slice(0, 200));
  assert.deepEqual(p.active(), l.slice(0, 8)); assert.equal(p.renew(good), true); assert.deepEqual(p.active(), fresh.slice(0, 8)); assert.deepEqual(p.all(), [...fresh, ...l], 'and behind it the ones of the beginning');
  assert.equal(p.renew(signed(l, { at: sec - 200 })), false, 'an older one'); assert.equal(p.renew(good), false); assert.equal(p.renew(signed(fresh, { at: sec - 50 })), false, 'the same relays again: nothing to do'); assert.equal(p.listAt, sec - 50);
  assert.equal(readList(good, { key: '', verify: verifyEvent }), null); assert.equal(readList(good, { key: KEY }), null, 'without a way to check it'); assert.equal(createRelays({ list: l, verify: verifyEvent }).renew(good), false, 'not signed by us'); assert.match(KEY_OURS, /^[0-9a-f]{64}$/); assert.deepEqual(createRelays({ list: l, verify: verifyEvent }).filter(), { kinds: [30078], authors: [KEY_OURS], '#d': ['lonestrike-relays'], limit: 1 }); assert.equal(createRelays({ list: l, key: '' }).filter(), null);
  let kept; const a = createRelays({ list: l, key: KEY, verify: verifyEvent, save: (o) => { kept = JSON.parse(JSON.stringify(o)); } }); a.renew(good); assert.deepEqual(createRelays({ list: l, key: KEY, verify: verifyEvent, saved: kept }).active(), fresh.slice(0, 8), 'after a restart, too');
});

// ── the real thing, over relays of ours ──────────────────────────────────────
const show = (...p) => () => p.map((x) => JSON.stringify(x.last && { pools: x.last.pools, of: x.last.of, out: x.last.out.map((o) => [o.url.slice(-5), o.why]), relays: x.last.relays })).join('\n');
const all8 = (p) => p.last && p.last.of && p.last.of[0] === 8 && Object.values(p.last.relays).filter((s) => s === 'connected').length >= 8;
test('half of the first eight are no good: eight that work are found, and the others are seen', { timeout: 60000 }, async () => {
  const how = ['good', 'blocked', 'good', 'mute', 'deaf', 'good', 'dead', 'shut', ...Array(8).fill('good')], r = []; for (const h of how) r.push(await relay(h)); const list = r.map((x) => x.url), fine = list.filter((_, i) => how[i] === 'good').slice(0, 8);
  const a = pool({ list, hr: 1e12 }), b = pool({ list, hr: 2e12 });
  for (const p of [a, b]) { await until(() => all8(p) && fine.every((u) => p.last.relays[u] === 'connected') && Object.keys(p.last.relays).length === 8, show(a, b), 30000); assert.deepEqual(Object.keys(p.last.relays).sort(), fine.slice().sort(), 'both sit at the same eight'); assert.equal(p.last.out.length, 5, JSON.stringify(p.last.out)); }
  await until(() => a.last.count === 2 && b.last.count === 2, show(a, b)); assert.match(a.last.out.find((o) => o.url === list[1]).why, /pay first/);
});
test('relays die one after another, and come back; the internet goes, and comes back', { timeout: 90000 }, async () => {
  const r = []; for (let i = 0; i < 14; i++) r.push(await relay()); const list = r.map((x) => x.url), a = pool({ list, hr: 1e12 }), b = pool({ list, hr: 2e12 }), on = (p, ...i) => i.every((k) => p.last.relays[list[k]] === 'connected');
  await until(() => all8(a) && all8(b) && a.last.count === 2 && b.last.count === 2, show(a, b));
  for (const k of [0, 3, 5]) { await r[k].stop(); await until(() => all8(a) && all8(b) && !(list[k] in a.last.relays) && !(list[k] in b.last.relays), show(a, b), 20000); assert.equal(a.last.count, 2, 'and the other pool was there all the time'); }
  assert.ok(on(a, 1, 2, 4, 6, 7, 8, 9, 10) && on(b, 1, 2, 4, 6, 7, 8, 9, 10), show(a, b)());
  // everything gone at once: nobody is thrown out for it
  const out = a.last.out.length; for (const x of r) await x.stop(); await until(() => a.last.of[0] === 0 && a.last.status === 'no-relays', show(a)); await wait(4000); assert.equal(a.last.out.length, out, show(a)());
  for (const x of r) await x.start(); await until(() => all8(a) && all8(b) && a.last.count === 2, show(a, b), 20000); assert.ok(on(a, 1, 2, 4, 6, 7, 8, 9, 10), 'the same ones as before');
});
test('a list renewed over the relays themselves is taken over while it runs, and a false one is not', { timeout: 60000 }, async () => {
  const r = []; for (let i = 0; i < 18; i++) r.push(await relay()); const list = r.slice(0, 10).map((x) => x.url), next = [...r.slice(0, 4), ...r.slice(10, 18)].map((x) => x.url), sec = Math.floor(Date.now() / 1000), a = pool({ list, key: KEY, hr: 1e12 }), b = pool({ list, key: KEY, hr: 2e12 });
  await until(() => all8(a) && all8(b), show(a, b)); for (const x of r.slice(0, 8)) x.put(signed(next, { at: sec - 5, key: generateSecretKey() })); await wait(1500); assert.equal(a.last.renewed, null);
  r[2].put(signed(next, { at: sec })); await until(() => next.slice(0, 8).every((u) => a.last.relays[u] === 'connected') && Object.keys(a.last.relays).length === 8, show(a), 20000); assert.equal(a.last.renewed, sec);
  // the other one hears of it, too: it is told when it asks, or by those it is connected to
  await until(() => b.last.renewed === sec, show(b)); await until(() => a.last.count === 2 && b.last.count === 2, show(a, b));
  const c = pool({ list, key: KEY, hr: 3e12, saved: a.last.saved }); await until(() => all8(c) && c.last.count === 3, show(c)); assert.equal(c.last.renewed, sec, 'a restart remembers it'); assert.deepEqual(c.last.order.slice(0, 8).sort(), next.slice(0, 8).sort());
});
test('one that only looks on finds its eight as well', { timeout: 60000 }, async () => {
  const r = []; for (const h of ['dead', 'shut', ...Array(9).fill('good')]) r.push(await relay(h)); const list = r.map((x) => x.url), a = pool({ list, joins: false }), b = pool({ list, hr: 2e12 });
  await until(() => all8(a) && a.last.count === 1 && !(list[0] in a.last.relays) && !(list[1] in a.last.relays), show(a, b), 20000); assert.deepEqual(a.last.pools, [2e12]);
});
test('a version with the old eight and this one see each other', { skip: !process.env.PULSE_EIGHT_API && 'set PULSE_EIGHT_API to the api folder of 3.9.65', timeout: 90000 }, async () => {
  // as it is on Dec 30: of the old eight four work, one takes everything and passes nothing on, three are no good
  const good = []; for (let i = 0; i < 14; i++) good.push(await relay()); const bad = []; for (const h of ['deaf', 'blocked', 'blocked', 'dead']) bad.push(await relay(h));
  const old = [bad[0], good[0], good[1], good[2], bad[1], good[3], bad[2], bad[3]].map((x) => x.url), list = [...good, bad[0]].map((x) => x.url);
  const a = pool({ api: process.env.PULSE_EIGHT_API, list: old, hr: 1e12, version: '3.9.65' }), b = pool({ api: process.env.PULSE_EIGHT_API, list: old, hr: 2e12, version: '3.9.65' }), c = pool({ list, hr: 3e12 }), d = pool({ list, hr: 4e12 });
  await until(() => [a, b, c, d].every((p) => p.last && p.last.count === 4), show(a, b, c, d), 30000); assert.ok(all8(c) && all8(d));
  // and when one of the four they share goes, too
  await good[0].stop(); await good[1].stop(); await until(() => !(list[0] in c.last.relays) && !(list[1] in c.last.relays) && all8(c), show(c), 20000); await wait(2500); assert.ok([a, b, c, d].every((p) => p.last.count === 4), show(a, b, c, d)());
});
