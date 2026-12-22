// The dashboard's News pop-up: which news an install shows, and that a device
// that closed it doesn't see it again (ui/src/news.js, 3.9.25).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_news.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { NEWS, pendingNews, readSeen, markSeen } from '../../danhaus93-solostrike/ui/src/news.js';

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const ids = (items) => items.map((n) => n.id);
// on the day 3.9.33 was made: some news has a last day
const pending = (o) => pendingNews({ now: new Date(2026, 11, 22, 12), ...o });

test('every item has a unique id, a title and its paragraphs', () => {
  assert.equal(new Set(NEWS.map((n) => n.id)).size, NEWS.length);
  for (const n of NEWS) {
    assert.ok(n.id && n.title && Array.isArray(n.lines) && n.lines.length, n.id);
    assert.ok(!n.coin || ['btc', 'bch'].includes(n.coin), n.id);
    assert.ok(!n.store || ['community', 'official'].includes(n.store), n.id);
    // 3.9.30: an action the pop-up knows
    assert.ok(!n.action || ['join-pulse'].includes(n.action.kind), n.id);
  }
});

test('a community install of each app gets its own app\'s store news, an App Store install only the news for everyone', () => {
  assert.deepEqual(ids(pending({ coin: 'btc', store: 'community', seen: [] })), ['app-store-btc-2026-12', 'pulse-full-hashrate-2026-12', 'crew-pictures-2026-12', 'year-review-2026-12', 'strike-gold-2026-12', 'pulse-join-2026-12']);
  assert.deepEqual(ids(pending({ coin: 'bch', store: 'community', seen: [] })), ['cash-dev-ports-2026-12', 'app-store-bch-2026-12', 'pulse-full-hashrate-2026-12', 'crack-the-vault-2026-12', 'crew-pictures-2026-12', 'pulse-join-2026-12']);
  // 3.9.28: Pulse past 10 PH/s is news for every install
  // 3.9.30: and so is the invite to join Pulse
  assert.deepEqual(ids(pending({ coin: 'btc', store: undefined, seen: [] })), ['pulse-full-hashrate-2026-12', 'crew-pictures-2026-12', 'year-review-2026-12', 'strike-gold-2026-12', 'pulse-join-2026-12']);
  // 3.9.31: and Crack the Vault, for every LoneStrike Cash
  assert.deepEqual(ids(pending({ coin: 'bch', store: 'official', seen: [] })), ['pulse-full-hashrate-2026-12', 'crack-the-vault-2026-12', 'crew-pictures-2026-12', 'pulse-join-2026-12']);
});

test('items for everyone, or for one coin or store', () => {
  const items = [{ id: 'all', title: 't', lines: ['x'] }, { id: 'cash-only', coin: 'bch', title: 't', lines: ['x'] },
    { id: 'official-only', store: 'official', title: 't', lines: ['x'] }];
  assert.deepEqual(ids(pending({ coin: 'btc', store: 'community', seen: [], items })), ['all']);
  assert.deepEqual(ids(pending({ coin: 'bch', store: null, seen: [], items })), ['all', 'cash-only', 'official-only']);
});

test('closed on this device: not shown again; a new item still is', () => {
  const store = mem();
  assert.deepEqual(readSeen(store), []);
  markSeen(['app-store-btc-2026-12'], store);
  assert.deepEqual(readSeen(store), ['app-store-btc-2026-12']);
  assert.deepEqual(ids(pending({ coin: 'btc', store: 'community', seen: readSeen(store) })), ['pulse-full-hashrate-2026-12', 'crew-pictures-2026-12', 'year-review-2026-12', 'strike-gold-2026-12', 'pulse-join-2026-12']);
  const items = [...NEWS, { id: 'next', title: 't', lines: ['x'] }];
  assert.deepEqual(ids(pending({ coin: 'btc', store: 'community', seen: readSeen(store), items })), ['pulse-full-hashrate-2026-12', 'crew-pictures-2026-12', 'year-review-2026-12', 'strike-gold-2026-12', 'pulse-join-2026-12', 'next']);
  markSeen(['next'], store);
  assert.deepEqual(readSeen(store), ['app-store-btc-2026-12', 'next']);
});

test('broken or missing storage: shown, and closing it does not throw', () => {
  const bad = { getItem: () => '{not json', setItem: () => { throw new Error('quota'); } };
  assert.deepEqual(readSeen(bad), []);
  assert.doesNotThrow(() => markSeen(['x'], bad));
  assert.deepEqual(readSeen(undefined), []);
});

test('"all" (tests, screenshots) closes every item', () => {
  const store = mem();
  store.setItem('ls_news_seen_v1', 'all');
  assert.equal(readSeen(store), 'all');
  assert.deepEqual(pending({ coin: 'btc', store: 'community', seen: readSeen(store) }), []);
  markSeen(['x'], store);
  assert.equal(store.getItem('ls_news_seen_v1'), 'all');
});

test('3.9.30: the invite to join Pulse, for every install of both apps', () => {
  const j = NEWS.find((n) => n.id === 'pulse-join-2026-12');
  assert.ok(j && !j.coin && !j.store);
  assert.equal(j.action.kind, 'join-pulse');
  const text = j.title + ' ' + j.lines.join(' ');
  // shown as written in both apps, so it names neither
  assert.ok(!/LoneStrike/.test(text), text);
  assert.ok(text.includes('Settings → Pulse') && text.includes('100% yours'));
  // an install that has seen all the old news gets it alone
  const old = ['app-store-btc-2026-12', 'cash-dev-ports-2026-12', 'app-store-bch-2026-12', 'pulse-full-hashrate-2026-12', 'crack-the-vault-2026-12', 'strike-gold-2026-12', 'year-review-2026-12', 'crew-pictures-2026-12'];
  for (const coin of ['btc', 'bch']) for (const store of ['community', undefined]) {
    assert.deepEqual(ids(pending({ coin, store, seen: old })), ['pulse-join-2026-12'], coin + ' ' + store);
  }
});

test('3.9.31: Crack the Vault, for every install of LoneStrike Cash and no LoneStrike', () => {
  const v = NEWS.find((n) => n.id === 'crack-the-vault-2026-12');
  assert.ok(v && v.coin === 'bch' && !v.store);
  const text = v.title + ' ' + v.lines.join(' ');
  // the names the pool and the API know a rental by (umbrel-bch-apps rental-difficulty.patch, api/src/rentals.js)
  for (const name of ['braiins', 'nicehash', 'rental']) assert.ok(text.includes(name), name);
  assert.ok(!/Strike Force|bitcoin(?! cash)|BTC/i.test(text), text);
});

test('3.9.34: the pictures of the miners and the list to pick from, for every install of both apps', () => {
  const v = NEWS.find((n) => n.id === 'crew-pictures-2026-12');
  assert.ok(v && !v.coin && !v.store);
  const text = v.title + ' ' + v.lines.join(' ');
  assert.ok(!/LoneStrike|BTC|BCH|Cash/.test(text), text);
  assert.ok(text.includes('tap its picture'));
});

test('3.9.33: Year in Review, for every install of LoneStrike, until the card itself goes', () => {
  const v = NEWS.find((n) => n.id === 'year-review-2026-12');
  assert.ok(v && v.coin === 'btc' && !v.store);
  const text = v.lines.join(' ');
  for (const said of ['December 26th to January 15th', 'Settings → Themes', 'New Year']) assert.ok(text.includes(said), said);
  const on = (...d) => ids(pending({ coin: 'btc', store: 'community', seen: [], now: new Date(...d) })).includes(v.id);
  assert.deepEqual([on(2026, 11, 22), on(2027, 0, 15, 23, 59), on(2027, 0, 16), on(2027, 5, 1)], [true, true, false, false]);
});

test('3.9.32: Strike Gold, for every install of LoneStrike and no LoneStrike Cash', () => {
  const v = NEWS.find((n) => n.id === 'strike-gold-2026-12');
  assert.ok(v && v.coin === 'btc' && !v.store);
  const text = v.title + ' ' + v.lines.join(' ');
  for (const name of ['braiins', 'nicehash', 'rental', 'port 4334', 'Settings → Hunt']) assert.ok(text.includes(name), name);
  assert.ok(!/vault|BCH|Cash/i.test(text), text);
});
