// News (3.9.25): a pop-up the dashboard shows when it opens, with news written
// into the release. It shows once on each phone or computer: the reader taps
// GOT IT to close it, and it stays closed until a release brings news it
// hasn't shown. Nothing is fetched: what's here is all there is, so it works in
// Private mode and adds no outside connection.
//
// Each item:
//   id     never reused: a device that has seen it doesn't see it again
//   coin   'btc' (LoneStrike), 'bch' (LoneStrike Cash), or absent for both
//   store  'community' (installed from the LoneStrike community app store),
//          'official' (the Umbrel App Store, or anywhere else), or absent
//          for every install. The API says which (LS_STORE, /api/ports).
//   title, lines   what it says; lines are paragraphs
//   link   optional { label, href }

export const NEWS = [
  {
    id: 'app-store-btc-2026-12',
    coin: 'btc',
    store: 'community',
    tag: 'News',
    title: 'LoneStrike is in the Umbrel App Store',
    lines: [
      'This LoneStrike comes from the LoneStrike Test app store: test builds of each new version arrive there first, before Umbrel reviews them for its App Store.',
      'Happy testing? Nothing to do. Prefer the reviewed version? Save your history in Settings → Main → Backup & Migrate, uninstall this one, then install LoneStrike from the Umbrel App Store and restore your history there.',
    ],
  },
  {
    id: 'app-store-bch-2026-12',
    coin: 'bch',
    store: 'community',
    tag: 'News',
    title: 'LoneStrike Cash is in the Umbrel App Store',
    lines: [
      'This LoneStrike Cash comes from the LoneStrike Labs app store, now its test channel: each new version arrives there first, before Umbrel reviews it for its App Store.',
      "Happy testing? Nothing to do. Prefer the reviewed version? It runs on the App Store's own Bitcoin Cash Node, which downloads the chain again. Save your history first in Settings → Main → Backup & Migrate.",
    ],
  },
];

const SEEN_KEY = 'ls_news_seen_v1';

// The ids this device has closed. "all" (tests, screenshots) closes everything.
export function readSeen(storage = globalThis.localStorage) {
  try {
    const raw = storage && storage.getItem(SEEN_KEY);
    if (raw === 'all') return 'all';
    const ids = JSON.parse(raw || '[]');
    return Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : [];
  } catch (_) { return []; }
}

export function markSeen(ids, storage = globalThis.localStorage) {
  try {
    const seen = readSeen(storage);
    if (seen === 'all') return;
    const next = [...new Set([...seen, ...ids])].slice(-200);
    storage.setItem(SEEN_KEY, JSON.stringify(next));
  } catch (_) {}
}

// The items this install shows now, in order. store: 'community' or anything
// else (official); coin: 'btc' or 'bch'.
export function pendingNews({ coin, store, seen, items = NEWS }) {
  if (seen === 'all') return [];
  const done = new Set(Array.isArray(seen) ? seen : []);
  const mine = store === 'community' ? 'community' : 'official';
  return items.filter((n) => n && n.id && !done.has(n.id)
    && (!n.coin || n.coin === coin)
    && (!n.store || n.store === mine));
}
