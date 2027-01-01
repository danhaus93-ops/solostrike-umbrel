// The dashboard's News pop-up: which news an install shows, and that a device
// that closed it doesn't see it again (ui/src/news.js, 3.9.25).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_news.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { NEWS, newsFor, firstVisit, pendingNews, readSeen, markSeen } from '../../danhaus93-solostrike/ui/src/news.js';
import { STORY_WORDS } from '../../danhaus93-solostrike/ui/src/i18n-news.js';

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
  assert.deepEqual(ids(pending({ coin: 'btc', store: 'community', seen: [] })), ['app-store-btc-2026-12', 'plugs-and-reports-2026-12', 'real-hunt-btc-2026-12', 'miner-photos-btc-2026-12', 'trophies-btc-2026-12', 'steampunk-btc-2026-12', 'town-btc-2026-12', 'pulse-full-hashrate-2026-12', 'crew-pictures-2026-12', 'year-review-2026-12', 'strike-gold-2026-12', 'pulse-join-2026-12']);
  assert.deepEqual(ids(pending({ coin: 'bch', store: 'community', seen: [] })), ['cash-dev-ports-2026-12', 'app-store-bch-2026-12', 'plugs-and-reports-2026-12', 'miner-photos-bch-2026-12', 'trophies-bch-2026-12', 'steampunk-bch-2026-12', 'barebones-bch-2027-01', 'four-looks-bch-2026-12', 'pulse-full-hashrate-2026-12', 'crack-the-vault-2026-12', 'crew-pictures-2026-12', 'pulse-join-2026-12']);
  // 3.9.28: Pulse past 10 PH/s is news for every install
  // 3.9.30: and so is the invite to join Pulse
  assert.deepEqual(ids(pending({ coin: 'btc', store: undefined, seen: [] })), ['plugs-and-reports-2026-12', 'real-hunt-btc-2026-12', 'miner-photos-btc-2026-12', 'trophies-btc-2026-12', 'steampunk-btc-2026-12', 'town-btc-2026-12', 'pulse-full-hashrate-2026-12', 'crew-pictures-2026-12', 'year-review-2026-12', 'strike-gold-2026-12', 'pulse-join-2026-12']);
  // 3.9.31: and Crack the Vault, for every LoneStrike Cash
  assert.deepEqual(ids(pending({ coin: 'bch', store: 'official', seen: [] })), ['plugs-and-reports-2026-12', 'miner-photos-bch-2026-12', 'trophies-bch-2026-12', 'steampunk-bch-2026-12', 'barebones-bch-2027-01', 'four-looks-bch-2026-12', 'pulse-full-hashrate-2026-12', 'crack-the-vault-2026-12', 'crew-pictures-2026-12', 'pulse-join-2026-12']);
});

// 3.9.40, Gavin: "it seems the news feeds are piled up for anyone new that installs and opens the app!"
const at = (o) => { const r = newsFor({ now: new Date(2026, 11, 25, 12), seen: [], ...o }); return { ...r, items: ids(r.items), more: ids(r.more) }; };
test('every item says which release it came with, and when; at most one for newcomers in each app and store', () => {
  for (const n of NEWS) { assert.match(n.v || '', /^\d+\.\d+\.\d+$/, n.id); assert.match(n.on || '', /^\d{4}-\d\d-\d\d$/, n.id); }
  for (const coin of ['btc', 'bch']) for (const store of ['community', undefined]) assert.ok(pending({ coin, store, seen: [] }).filter((n) => n.welcome).length <= 1, coin + store);
});

test('a brand-new install gets no old news: only what was written for newcomers, and the rest counts as read', () => {
  for (const coin of ['btc', 'bch']) {
    const all = ids(pending({ coin, store: 'community', seen: [] })), a = at({ coin, store: 'community', first: true, fresh: true });
    assert.deepEqual([a.items, a.more], [[`app-store-${coin}-2026-12`], []]); assert.deepEqual([...a.skip, ...a.items].sort(), [...all].sort());
    const b = at({ coin, first: true, fresh: true }); assert.deepEqual([b.items, b.more], [[], []]); assert.deepEqual(b.skip.sort(), ids(pending({ coin, seen: [] })).sort());
  }
});

test('a new phone on an app that has been running gets the newest story and no other; after two months, none', () => {
  for (const coin of ['btc', 'bch']) for (const store of ['community', undefined]) {
    const newest = pending({ coin, store, seen: [] }).reduce((a, b) => (b.v.split('.').at(-1) - a.v.split('.').at(-1) > 0 ? b : a)).id, a = at({ coin, store, first: true });
    assert.deepEqual([a.items, a.more], [[newest], []], coin + store); assert.ok(a.skip.length >= 4 && !a.skip.includes(newest));
    assert.deepEqual(at({ coin, store, first: true, now: new Date(2027, 5, 1) }).items, []);
  }
});

test('a device that missed some: the newest in full, the others by title, newest first', () => {
  const items = [['a', '3.9.9'], ['b', '3.10.0'], ['c', '3.9.40'], ['d', '3.9.40']].map(([id, v]) => ({ id, v, on: '2026-12-01', title: id, lines: ['x'] }));
  assert.deepEqual(at({ coin: 'btc', items }), { items: ['b'], more: ['c', 'd', 'a'], skip: [] });
  assert.deepEqual(at({ coin: 'btc', items, seen: ['b', 'c'] }), { items: ['d'], more: ['a'], skip: [] });
  assert.deepEqual(at({ coin: 'btc', items, seen: 'all' }), { items: [], more: [], skip: [] });
  const s = mem(); assert.equal(firstVisit(s), true); markSeen([], s); assert.equal(firstVisit(s), false); assert.equal(firstVisit(undefined), true);
  assert.equal(firstVisit({ getItem: () => { throw new Error('no storage'); } }), true);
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
  assert.deepEqual(ids(pending({ coin: 'btc', store: 'community', seen: readSeen(store) })), ['plugs-and-reports-2026-12', 'real-hunt-btc-2026-12', 'miner-photos-btc-2026-12', 'trophies-btc-2026-12', 'steampunk-btc-2026-12', 'town-btc-2026-12', 'pulse-full-hashrate-2026-12', 'crew-pictures-2026-12', 'year-review-2026-12', 'strike-gold-2026-12', 'pulse-join-2026-12']);
  const items = [...NEWS, { id: 'next', title: 't', lines: ['x'] }];
  assert.deepEqual(ids(pending({ coin: 'btc', store: 'community', seen: readSeen(store), items })), ['plugs-and-reports-2026-12', 'real-hunt-btc-2026-12', 'miner-photos-btc-2026-12', 'trophies-btc-2026-12', 'steampunk-btc-2026-12', 'town-btc-2026-12', 'pulse-full-hashrate-2026-12', 'crew-pictures-2026-12', 'year-review-2026-12', 'strike-gold-2026-12', 'pulse-join-2026-12', 'next']);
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
  const old = ['plugs-and-reports-2026-12', 'app-store-btc-2026-12', 'cash-dev-ports-2026-12', 'app-store-bch-2026-12', 'real-hunt-btc-2026-12', 'miner-photos-btc-2026-12', 'miner-photos-bch-2026-12', 'trophies-btc-2026-12', 'steampunk-btc-2026-12', 'town-btc-2026-12', 'trophies-bch-2026-12', 'steampunk-bch-2026-12', 'barebones-bch-2027-01', 'four-looks-bch-2026-12', 'pulse-full-hashrate-2026-12', 'crack-the-vault-2026-12', 'strike-gold-2026-12', 'year-review-2026-12', 'crew-pictures-2026-12'];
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

test('3.9.32: LoneStrike\'s rental card, for every install of LoneStrike and no LoneStrike Cash; the drill it had until 3.9.54 is in no story any more', () => {
  const v = NEWS.find((n) => n.id === 'strike-gold-2026-12');
  assert.ok(v && v.coin === 'btc' && !v.store);
  const text = v.title + ' ' + v.lines.join(' ');
  for (const name of ['braiins', 'nicehash', 'rental', 'NiceHash port', 'Settings → Hunt']) assert.ok(text.includes(name), name);
  // the App Store's LoneStrike has other ports: news for both names none of LoneStrike Test's
  for (const n of NEWS) if (n.store !== 'community') assert.ok(!/\b(3333|3334|4333|4334|3336|3335|33335)\b/.test([n.title, ...n.lines].join(' ')), n.id);
  assert.ok(!/vault|BCH|Cash/i.test(text), text); assert.ok(text.includes('Break the Block'));
  assert.equal(NEWS.find((n) => n.id === 'crack-the-vault-2026-12').lines[0], v.lines[0], 'the same card in both apps, in the same words');
  for (const n of NEWS) assert.ok(!/drill|gold mine|five locks|Strike Gold|Crack the Vault/i.test([n.title, ...n.lines].join(' ')), n.id);
});

test('3.9.37: Steampunk, each app with its own picture and words, for every install', () => {
  for (const coin of ['btc', 'bch']) {
    const v = NEWS.find((n) => n.id === `steampunk-${coin}-2026-12`);
    assert.ok(v && v.coin === coin && !v.store, coin);
    const text = v.title + ' ' + v.lines.join(' ');
    assert.ok(text.includes('Settings → Themes → Steampunk') && /yours to pick: until you do, .+ stays? as (they are|it is)\.$/.test(text), text);
    assert.match(text, /the cards use all of their room now/, 'and that the cards are not the same ones in any look');
    assert.equal(text.includes('green copper'), coin === 'bch');
  }
  // what 3.9.36 said was coming is here, and says nothing twice
  assert.ok(!NEWS.some((n) => n.id.startsWith('themes-soon')));
});

test('a picture in the news is a real file, asked for by its own hash, and small', () => {
  const PUB = new URL('../../danhaus93-solostrike/ui/public', import.meta.url), withOne = NEWS.filter((n) => n.picture);
  assert.ok(withOne.length >= 2);
  for (const n of withOne) {
    const [path, v] = n.picture.src.split('?v='), file = fs.readFileSync(new URL('./public' + path, PUB));
    assert.equal(createHash('md5').update(file).digest('hex').slice(0, 8), v, n.id);
    assert.ok(file.length < 80000, n.id);
    assert.ok(n.picture.alt && !/\.webp/.test(n.picture.alt), n.id);
  }
  // every picture in the folder belongs to a news item
  const used = withOne.map((n) => n.picture.src.split('?')[0].split('/').pop()).sort();
  assert.deepEqual(fs.readdirSync(new URL('./public/news', PUB)).sort(), used);
});

test('3.9.40: the four looks, for every install of LoneStrike Cash and no LoneStrike', () => {
  const v = NEWS.find((n) => n.id === 'four-looks-bch-2026-12'); assert.ok(v && v.coin === 'bch' && !v.store && v.picture);
  const text = v.lines.join(' '), themes = fs.readFileSync(new URL('../../danhaus93-solostrike/ui/src/themes.js', import.meta.url), 'utf8');
  for (const name of ['Greenback', 'The Vault', 'High Roller', 'Jade Temple']) { assert.ok(text.includes(name) && v.picture.alt.includes(name), name); assert.ok(themes.includes(`'${name}'`), `${name} is what Settings calls it`); }
  assert.ok(text.includes('Settings → Themes')); assert.equal(newsFor({ coin: 'bch', seen: ['barebones-bch-2027-01', 'plugs-and-reports-2026-12', 'miner-photos-bch-2026-12', 'trophies-bch-2026-12'], first: true, now: new Date(2026, 11, 26) }).items[0].id, v.id, 'the newest but one');
});

test('3.9.51: the trophies, the race, the wall and the sounds, in both apps, each with its own picture', () => {
  const src = (f) => fs.readFileSync(new URL(`../../danhaus93-solostrike/ui/src/${f}`, import.meta.url), 'utf8');
  for (const coin of ['btc', 'bch']) {
    const v = NEWS.find((n) => n.id === `trophies-${coin}-2026-12`), text = v.lines.join(' '); assert.ok(v.coin === coin && !v.store && v.picture);
    assert.equal(newsFor({ coin, seen: ['barebones-bch-2027-01', 'plugs-and-reports-2026-12', 'real-hunt-btc-2026-12', `miner-photos-${coin}-2026-12`], first: true, now: new Date(2026, 11, 27) }).items[0].id, v.id, 'the newest but one');
    // it names the places as the app does
    assert.ok(text.includes('Settings → Display → Wall mode') && src('components/WallSection.jsx').includes("tt('Wall mode')")); assert.ok(text.includes('Settings → My miners') && src('App.jsx').includes("['aliases','My miners']"));
  }
  const [b, c] = ['btc', 'bch'].map((coin) => NEWS.find((n) => n.id === `trophies-${coin}-2026-12`)); assert.deepEqual(b.lines, c.lines); assert.notEqual(b.picture.src, c.picture.src);
});

test('3.9.52: the photos of more miners, in both apps, each with its own picture', async () => {
  const { CATALOG, TO_PICK } = await import(new URL('../../danhaus93-solostrike/ui/src/miner-catalog.js', import.meta.url));
  const [b, c] = ['btc', 'bch'].map((coin) => { const v = NEWS.find((n) => n.id === `miner-photos-${coin}-2026-12`); assert.ok(v.coin === coin && !v.store && v.picture); assert.equal(newsFor({ coin, seen: ['barebones-bch-2027-01', 'plugs-and-reports-2026-12', 'real-hunt-btc-2026-12'], first: true, now: new Date(2026, 11, 28) }).items[0].id, v.id, 'the newest but one, in LoneStrike Cash the newest'); return v; });
  assert.deepEqual(b.lines, c.lines); assert.notEqual(b.picture.src, c.picture.src);
  // it calls them what the list calls them, and those it says have colors have some
  for (const name of b.lines[0].split(':')[0].replace(' and S21', ', Antminer S21').split(', ')) assert.ok(CATALOG.some((m) => m.name === name || m.name.startsWith(name + ' ')), name);
  for (const name of ['Lucky Miner', 'Avalon Nano 3S']) { assert.ok(b.lines[2].includes(name)); assert.ok(TO_PICK.filter((m) => m.name === name).length >= 2, name); }
});

test('3.9.55: the Nonce Field and the Hash Ticker with real shares, for every install of LoneStrike and no LoneStrike Cash, which has neither', () => {
  const app = fs.readFileSync(new URL('../../danhaus93-solostrike/ui/src/App.jsx', import.meta.url), 'utf8'), v = NEWS.find((n) => n.id === 'real-hunt-btc-2026-12'), text = v.lines.join(' '); assert.ok(v.coin === 'btc' && !v.store && v.picture);
  for (const name of ['Nonce Field', 'Hash Ticker']) assert.ok(text.includes(name) && app.includes(`label: '${name}'`), `${name} is what Settings calls it`); assert.ok(text.includes('Settings → Hunt'));
  assert.equal(newsFor({ coin: 'btc', seen: ['plugs-and-reports-2026-12'], first: true, now: new Date(2026, 11, 28) }).items[0].id, v.id, 'the newest but one');
  // the number of nonces is the right one in every language, as each writes it
  for (const said of STORY_WORDS[v.lines[0]]) assert.ok(/4[.,]29|42[.,]9|4290/.test(said) && (said.match(/nonce/gi) || []).length === 2, said);
});

test('3.9.64: smart plugs, and Report a problem, for every install of both apps, with the names Settings has for them', () => {
  const U = '../../danhaus93-solostrike/ui/src/', read = (f) => fs.readFileSync(new URL(U + f, import.meta.url), 'utf8'), v = NEWS.find((n) => n.id === 'plugs-and-reports-2026-12'), text = [v.title, ...v.lines].join(' ');
  assert.ok(!v.coin && !v.store && !/LoneStrike|BTC|BCH|Cash/.test(text), 'shown as written in both, so it names neither');
  const plugs = read('components/SmartPlugs.jsx'); for (const brand of ['Kasa', 'Tapo', 'Govee', 'Shelly', 'Tasmota', 'Home Assistant']) assert.ok(v.lines[1].includes(brand) && plugs.includes(brand), brand);
  for (const coin of ['btc', 'bch']) assert.equal(newsFor({ coin, seen: ['barebones-bch-2027-01'], first: true, now: new Date(2026, 11, 31) }).items[0].id, v.id, 'what a new phone gets, but for the old page');
  // the way there, as each language's Settings call it
  const pages = read('i18n-pages.js'), inAll = (k) => { const m = pages.match(new RegExp(`^  '${k}': (\\[.*\\]),$`, 'm')); return (0, eval)(m[1]); }, has = (l, w, k) => l.forEach((said, i) => assert.ok(said.toLowerCase().includes(w[i].toLowerCase()), `${k} ${i}: ${said}`));
  has(STORY_WORDS[v.lines[0]], inAll('My miners'), 'My miners'); for (const k of ['Help', 'Report a problem', 'Send']) has(STORY_WORDS[v.lines[2]], inAll(k), k);
  for (const l of v.lines.slice(0, 2)) assert.equal(new Set(STORY_WORDS[l]).size, 18);
});

test('3.9.71: BareBones, for every LoneStrike Cash and no LoneStrike, by the names Settings has for it', () => {
  const v = NEWS.find((n) => n.id === 'barebones-bch-2027-01'), src = (f) => fs.readFileSync(new URL(`../../danhaus93-solostrike/ui/src/${f}`, import.meta.url), 'utf8');
  assert.ok(v.coin === 'bch' && !v.store && v.picture); assert.equal(newsFor({ coin: 'bch', seen: [], first: true, now: new Date(2027, 0, 2) }).items[0].id, v.id, 'what a new phone gets');
  assert.ok(v.lines[1].startsWith('Settings → Themes → BareBones') && src('themes.js').includes("label: 'BareBones'"));
  const pages = src('i18n-pages.js') + src('i18n-cards.js') + src('i18n.js'); for (const l of STORY_WORDS[v.lines[1]]) assert.ok(l.includes('BareBones') && /[→←]/.test(l) && pages.includes(l.split(/ [→←] /)[1]), l);
});
