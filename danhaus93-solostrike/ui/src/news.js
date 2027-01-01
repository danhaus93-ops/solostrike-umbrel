// News (3.9.25): a pop-up the dashboard shows when it opens, with news written
// into the release. It shows once on each phone or computer: the reader taps
// GOT IT to close it, and it stays closed until a release brings news it
// hasn't shown. Nothing is fetched: what's here is all there is, so it works in
// Private mode and adds no outside connection.
//
// Each item:
//   id     never reused: a device that has seen it doesn't see it again
//   v, on  the release it came with and that day, 'YYYY-MM-DD' (3.9.40): the newest is shown first
//   welcome  true: for a brand-new install too, which gets no other old news (3.9.40)
//   coin   'btc' (LoneStrike), 'bch' (LoneStrike Cash), or absent for both
//   store  'community' (installed from the LoneStrike community app store),
//          'official' (the Umbrel App Store, or anywhere else), or absent
//          for every install. The API says which (LS_STORE, /api/ports).
//   until  optional 'YYYY-MM-DD', its last day: nothing old for a new install (3.9.33)
//   title, lines   what it says; lines are paragraphs
//   picture optional { src, alt }: a wide picture over the title (3.9.36), 2 to 1
//   link   optional { label, href }
//   action optional { kind, label }: a button that does something here.
//          'join-pulse' turns on Pulse broadcasting, as Settings -> Pulse does,
//          and says "You're on Pulse" once it's on.

export const NEWS = [
  {
    id: 'app-store-btc-2026-12',
    v: '3.9.25', on: '2026-12-20', welcome: true,
    coin: 'btc',
    store: 'community',
    tag: 'News',
    title: 'LoneStrike is in the Umbrel App Store',
    lines: [
      'This LoneStrike comes from the LoneStrike Test app store: test builds of each new version arrive there first, before Umbrel reviews them for its App Store.',
      'Happy testing? Nothing to do. Prefer the reviewed version? Save your history in Settings → Main → Backup & Migrate, uninstall this one, then install LoneStrike from the Umbrel App Store and restore your history there.',
    ],
  },
  // 3.9.27 (LoneStrike Cash Dev 1.5.15): the SV2 port moved, so the App
  // Store's LoneStrike Cash can run next to this one
  {
    id: 'cash-dev-ports-2026-12',
    v: '3.9.27', on: '2026-12-20',
    coin: 'bch',
    store: 'community',
    tag: 'Update',
    title: 'Stratum V2 miners: use port 33335',
    lines: [
      'This app is now LoneStrike Cash Dev, the dev and test version of LoneStrike Cash. It can run next to LoneStrike Cash from the Umbrel App Store, so two of its ports moved.',
      'Stratum V2 miners: connect to port 33335 instead of 33333 (the Stratum card shows it). Stratum V1 miners stay on 3335. The Umbrel icon opens the dashboard as before; a bookmark needs port 3028 now.',
    ],
  },
  {
    id: 'app-store-bch-2026-12',
    v: '3.9.25', on: '2026-12-20', welcome: true,
    coin: 'bch',
    store: 'community',
    tag: 'News',
    title: 'LoneStrike Cash is in the Umbrel App Store',
    // 3.9.27: both can run at once now, on one node: reworded for those who
    // haven't seen it (the id is unchanged, so no one sees it twice)
    lines: [
      'This LoneStrike Cash Dev comes from the LoneStrike Labs app store, its test channel: each new version arrives there first, before Umbrel reviews it for its App Store.',
      "Happy testing? Nothing to do. Want the reviewed version too? Install LoneStrike Cash from the Umbrel App Store: it runs next to this one, and umbrelOS offers it this store's Bitcoin Cash Node (29.1.49 or newer), so nothing downloads the chain again. To bring your history over, save it first in Settings → Main → Backup & Migrate.",
    ],
  },
  // 3.9.64 (LoneStrike Cash Dev 1.5.46): on Reddit somebody had asked whether a miner that hangs can be cut off at the wall
  {
    id: 'plugs-and-reports-2026-12',
    v: '3.9.64', on: '2026-12-30',
    tag: 'New',
    title: 'Smart plugs, and a way to report a problem',
    lines: [
      'Some miners hang so badly that a restart over the network does not help. Put such a miner on a smart plug, and the app can switch its power off and on again. Set it up in Settings → My miners.',
      'It works with Kasa, Tapo, Govee, Shelly, Tasmota and Home Assistant. It is off until you switch it on, and it steps in only when the miner’s own restart did not help.',
      'Something not right? Settings → Help → Report a problem: write it down, add a picture, press Send. You can read everything that goes along before you do.',
    ],
  },
  // 3.9.55: "Everything needs to be accurate, real and functional!" (LoneStrike Cash has neither of the two)
  {
    id: 'real-hunt-btc-2026-12',
    v: '3.9.55', on: '2026-12-27',
    coin: 'btc',
    tag: 'New',
    title: 'The Hunt shows your real shares',
    picture: { src: '/news/hunt.webp?v=8118b470', alt: 'The Nonce Field with its lights, and the Hash Ticker with its strands' },
    lines: [
      'In the Nonce Field, every light is one of your shares, where its nonce lies among all 4.29 billion. In the Hash Ticker, every strand is the hash of one. Tap any of them to see which miner it came from.',
      'Below the Hash Ticker stand your last share, your best share and what a block takes, digit under digit. So you can see how many zeros are still missing.',
      'Pick one in Settings → Hunt.',
    ],
  },
  // 3.9.52 (LoneStrike Cash Dev 1.5.34): Gavin's and his friends' photos of their miners
  {
    id: 'miner-photos-btc-2026-12',
    v: '3.9.52', on: '2026-12-26',
    coin: 'btc',
    tag: 'New',
    title: 'Photos of 22 more miners, and your own',
    picture: { src: '/news/miners.webp?v=64025159', alt: 'A mining rack, and in front of it miners of all kinds, large and small' },
    lines: [
      'Hammer, NerdAxe, NerdQX, Lucky Miner, Jingle Miner, Avalon Mini 3, Braiins Mini Miner, FutureBit Apollo, Whatsminer, Antminer S9 and S21: The Crew now shows them as they really look. Rented hashrate is a whole rack, in 3D.',
      'Is one of yours shown as something else? Tap it, then tap its picture, and pick the right one from the list. Every device you use shows the same.',
      'Some miners come in more than one color, like the Lucky Miner and the Avalon Nano 3S. No miner tells its color, so pick yours there, too.',
      'Or show your own: tap the + there, and take a photo of your miner or choose one. It stays on your node, and all your devices show it.',
    ],
  },
  {
    id: 'miner-photos-bch-2026-12',
    v: '3.9.52', on: '2026-12-26',
    coin: 'bch',
    tag: 'New',
    title: 'Photos of 22 more miners, and your own',
    picture: { src: '/news/miners-cash.webp?v=c28043de', alt: 'A mining rack, and in front of it miners of all kinds, large and small' },
    lines: [
      'Hammer, NerdAxe, NerdQX, Lucky Miner, Jingle Miner, Avalon Mini 3, Braiins Mini Miner, FutureBit Apollo, Whatsminer, Antminer S9 and S21: The Crew now shows them as they really look. Rented hashrate is a whole rack, in 3D.',
      'Is one of yours shown as something else? Tap it, then tap its picture, and pick the right one from the list. Every device you use shows the same.',
      'Some miners come in more than one color, like the Lucky Miner and the Avalon Nano 3S. No miner tells its color, so pick yours there, too.',
      'Or show your own: tap the + there, and take a photo of your miner or choose one. It stays on your node, and all your devices show it.',
    ],
  },
  // 3.9.51 (LoneStrike Cash Dev 1.5.33): Gavin's "probably all of them"
  {
    id: 'trophies-btc-2026-12',
    v: '3.9.51', on: '2026-12-26',
    coin: 'btc',
    tag: 'New',
    title: 'Trophies, a race, and a screen for your wall',
    picture: { src: '/news/trophies.webp?v=0bab985c', alt: 'Seven trophies on a lit shelf, a block of gold and glass in the middle' },
    lines: [
      'Your trophy room is open. There are twelve trophies, from your first share to your own block, and what you have already reached is on the shelf.',
      'Every Monday a race starts on Pulse: who is the Luckiest Striker? Luck is your best share compared to your work, so a Bitaxe has the same chance as a farm. The winner wears the crown for a week.',
      'Have an old tablet? Settings → Display → Wall mode makes it your pool’s own screen. The sounds are right below, a set for each theme.',
      'The pool looks after your miners now. It tells you when one runs hot, and it can restart one that hangs, if you switch that on: Settings → My miners.',
      'Share makes a picture of your best moments to send, and a webhook can bring you a report of your week every Sunday evening.',
    ],
  },
  {
    id: 'trophies-bch-2026-12',
    v: '3.9.51', on: '2026-12-26',
    coin: 'bch',
    tag: 'New',
    title: 'Trophies, a race, and a screen for your wall',
    picture: { src: '/news/trophies-cash.webp?v=0ec42755', alt: 'Seven trophies on a lit shelf, a block of gold and glass in the middle' },
    lines: [
      'Your trophy room is open. There are twelve trophies, from your first share to your own block, and what you have already reached is on the shelf.',
      'Every Monday a race starts on Pulse: who is the Luckiest Striker? Luck is your best share compared to your work, so a Bitaxe has the same chance as a farm. The winner wears the crown for a week.',
      'Have an old tablet? Settings → Display → Wall mode makes it your pool’s own screen. The sounds are right below, a set for each theme.',
      'The pool looks after your miners now. It tells you when one runs hot, and it can restart one that hangs, if you switch that on: Settings → My miners.',
      'Share makes a picture of your best moments to send, and a webhook can bring you a report of your week every Sunday evening.',
    ],
  },
  // 3.9.37: the Steampunk theme (3.9.36 said it was on the way)
  {
    id: 'steampunk-btc-2026-12',
    v: '3.9.37', on: '2026-12-23',
    coin: 'btc',
    tag: 'New',
    title: 'Steampunk is here',
    picture: { src: '/news/steampunk.webp?v=7e3628e1', alt: 'Steampunk: the machine hall that opens when you find a block' },
    lines: [
      'A new look for the whole app: Settings → Themes → Steampunk. Your hashrate glows on Edison bulbs beside a furnace that burns as hot as you mine, a steam engine runs while your node answers, every pool on Pulse is a Tesla coil, and a block you find opens this hall.',
      'In every look the cards use all of their room now. The 25 became 19, with new ones like your week hour by hour, when each miner was off, and why shares get refused.',
      'The Holidays look is richer too, with a painted centerpiece for each holiday.',
      'Steampunk is yours to pick: until you do, your colors stay as they are.',
    ],
  },
  {
    id: 'steampunk-bch-2026-12',
    v: '3.9.37', on: '2026-12-23',
    coin: 'bch',
    tag: 'New',
    title: 'Steampunk is here',
    picture: { src: '/news/steampunk-cash.webp?v=c4c69a08', alt: 'Steampunk: the machine hall that opens when you find a block' },
    lines: [
      'There is a second look to pick now: Settings → Themes → Steampunk, all in green copper. Your hashrate glows on Edison bulbs beside a furnace that burns as hot as you mine, a steam engine runs while your node answers, every pool on Pulse is a Tesla coil, and a block you find opens this hall, with banknotes blowing out of its pipes.',
      'In both looks the cards use all of their room now. Some that had the same numbers became one, and there are new ones, like your week hour by hour, when each miner was off, and why shares get refused.',
      'Steampunk is yours to pick: until you do, the green you know stays as it is.',
    ],
  },
  // 3.9.41: the Hunt card celebrates a block, and Steampunk's lightning hits a town. LoneStrike
  // Cash has both, too: the story of its four looks says so
  {
    id: 'town-btc-2026-12',
    v: '3.9.41', on: '2026-12-24',
    coin: 'btc',
    tag: 'New',
    title: 'Find a block, light up the town',
    picture: { src: '/news/town.webp?v=79544e69', alt: 'Steampunk: every light in town is on under a golden bolt' },
    lines: [
      'The Hunt card celebrates your blocks now. When the full-screen party closes, one great golden bolt strikes, everything on the card lights up, and for 24 hours it says BLOCK FOUND with the number of your block. Every theme does it its own way.',
      'In Steampunk, The Strike hits a town around a clock tower. A building that is hit lights up, so the more hashrate you have, the more of the town is lit. The clock shows your own time.',
      'Want to see it now? Settings → Hunt → Preview Celebration.',
    ],
  },
  // 3.9.71 (LoneStrike Cash Dev 1.5.54): the page LoneStrike Cash had until 1.4.82, as a theme (components/bare)
  {
    id: 'barebones-bch-2027-01',
    v: '3.9.71', on: '2027-01-01',
    coin: 'bch',
    tag: 'New',
    title: 'BareBones: the old page is back',
    picture: { src: '/news/barebones.webp?v=3f499ec5', alt: 'BareBones on a phone: one plain page' },
    lines: [
      'You asked for it: one plain page with every setting of the pool right on it, the way LoneStrike Cash started out.',
      'Settings → Themes → BareBones. The small gear at the top brings you back to the other themes.',
    ],
  },
  // 3.9.40 (LoneStrike Cash Dev 1.5.25): the four looks only LoneStrike Cash has
  {
    id: 'four-looks-bch-2026-12',
    v: '3.9.40', on: '2026-12-24',
    coin: 'bch',
    tag: 'New',
    title: 'Four new looks',
    picture: { src: '/news/four-looks.webp?v=cac49156', alt: 'Greenback, The Vault, High Roller and Jade Temple' },
    lines: [
      'Settings → Themes has four looks that only LoneStrike Cash has: Greenback, an engraved banknote; The Vault, in steel and brass; High Roller, a casino in the twenties; and Jade Temple, deep in the jungle.',
      'Each has its own counter and gauges, its own lightning and Pulse, a scene of its own for a block you find, and its own card while you rent hashrate.',
      'Find a block, and the Hunt card lights up too: for 24 hours it says BLOCK FOUND with the number of your block.',
      'They are yours to pick: until you do, the green you know stays as it is.',
    ],
  },
  // 3.9.28: Pulse past 10 PH/s (network-stats.js, censusHashrate). For every
  // install, both apps, both stores.
  {
    id: 'pulse-full-hashrate-2026-12',
    v: '3.9.28', on: '2026-12-20',
    tag: 'Update',
    title: 'Pulse shows big pools in full',
    lines: [
      'Pulse used to stop every pool at 10 PH/s, so a pool running a hashrate rental showed 10 PH/s however much more it had. From this update, Pulse shows each pool at its full hashrate, up to 1 EH/s.',
      'Pools still on older versions keep seeing the big ones at 10 PH/s, so Pulse grows more accurate as more pools update.',
    ],
  },
  // 3.9.31: hashrate rentals on LoneStrike Cash, and their card
  {
    id: 'crack-the-vault-2026-12',
    v: '3.9.31', on: '2026-12-22',
    coin: 'bch',
    tag: 'New',
    title: 'Renting hashrate? Break the Block',
    lines: [
      'While a hashrate rental mines here, a new card comes up: Break the Block. Every share is a blow of the pickaxe, a better one brings a larger pickaxe, and each crack takes a share 10× harder than the last. A real block breaks it open, and then the next one comes down. No rental? Settings → Hunt shows it for a minute. Some themes have a picture of their own for it.',
      'There is no new port. Rent on the ports you already use and name the worker braiins, nicehash or rental: the pool gives it a difficulty made for big hashrate. Your own miners can keep mining next to it.',
    ],
  },
  // 3.9.34: the miners as they look, and the list to pick from. For both apps:
  // written without either one's name
  {
    id: 'crew-pictures-2026-12',
    v: '3.9.34', on: '2026-12-22',
    tag: 'New',
    title: 'Your miners, as they look',
    lines: [
      'The Crew now shows each miner as what it is. A Bitaxe, a NerdQAxe, a NerdOctaxe, an Avalon Nano, an Avalon Q and an Antminer are photos of the real thing. The others are painted until a photo of one comes in.',
      'Is one of yours shown as something else? Tap it, then tap its picture, and pick the right one from the list. Every device you use shows the same.',
    ],
  },
  // 3.9.33: Year in Review, on Gavin's paintings
  {
    id: 'year-review-2026-12',
    v: '3.9.33', on: '2026-12-22',
    coin: 'btc',
    until: '2027-01-15',
    tag: 'New',
    title: 'Your 2026 in mining',
    lines: [
      'From December 26th to January 15th, with the Holidays look on, the first card is your year in mining: the hashes you made, the days you mined, your best share and how close it came to a block. Share makes a picture of it to send.',
      'Want to see it now? Settings → Themes → Holidays · Preview → New Year.',
    ],
  },
  // 3.9.32: hashrate rentals on any of LoneStrike's ports, and their new card
  {
    id: 'strike-gold-2026-12',
    v: '3.9.32', on: '2026-12-22',
    coin: 'btc',
    tag: 'New',
    title: 'Renting hashrate? Break the Block',
    lines: [
      'While a hashrate rental mines here, a new card comes up: Break the Block. Every share is a blow of the pickaxe, a better one brings a larger pickaxe, and each crack takes a share 10× harder than the last. A real block breaks it open, and then the next one comes down. No rental? Settings → Hunt shows it for a minute. Some themes have a picture of their own for it.',
      'There is no special port any more. Rent on the ports you already use and name the worker braiins, nicehash or rental: the pool gives it a difficulty made for big hashrate. Your own miners can keep mining next to it. A rental on the NiceHash port keeps working as it is.',
    ],
  },
  // 3.9.30: Pulse broadcasting is opt-in, and few pools have opted in. For every
  // install, both apps: written without either app's name, and shown as written
  {
    id: 'pulse-join-2026-12',
    v: '3.9.30', on: '2026-12-21',
    tag: 'Pulse',
    title: 'Put your pool on the Pulse map',
    lines: [
      'Pulse is the anonymous census of solo pools. Join it, and your Pulse card shows how many pools are hunting, their combined hashrate and miners, and roughly where they are.',
      'It takes one tap. Your pool shares its stats with no names, no IPs and no pool affiliation, your blocks stay 100% yours, and you can turn it off any time in Settings → Pulse.',
    ],
    action: { kind: 'join-pulse', label: 'Join Pulse' },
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

// This device has never been shown any news here. Without storage it is always the first time.
export function firstVisit(storage = globalThis.localStorage) { try { return storage.getItem(SEEN_KEY) == null; } catch (_) { return true; } }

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
export function pendingNews({ coin, store, seen, items = NEWS, now = new Date() }) {
  if (seen === 'all') return [];
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const done = new Set(Array.isArray(seen) ? seen : []);
  const mine = store === 'community' ? 'community' : 'official';
  return items.filter((n) => n && n.id && !done.has(n.id)
    && (!n.coin || n.coin === coin)
    && (!n.store || n.store === mine)
    && (!n.until || today <= n.until));
}

// What a device opens with (3.9.40). Gavin, Dec 24 2026: "it seems the news feeds are piled up for anyone new that
// installs and opens the app!" It was shown all it hadn't closed, and someone new has closed nothing. So now it is one
// story, the newest; the others it hasn't read are titles under it (more), to open or not.
// A device that is here for the first time (first) hasn't read any, but old stories are no news to it: it gets the
// newest alone, and that only while it is one. On a brand-new install (fresh: not set up yet) there is no news at all,
// except what was written for newcomers (welcome). What it isn't shown counts as read (skip).
const FRESH_DAYS = 60;
const rank = (v) => String(v || '0').split('.').reduce((n, q) => n * 1000 + (parseInt(q, 10) || 0), 0);
export function newsFor({ first = false, fresh = false, now = new Date(), ...which }) {
  const all = pendingNews({ now, ...which }).sort((a, b) => rank(b.v) - rank(a.v));
  if (!first) return { items: all.slice(0, 1), more: all.slice(1), skip: [] };
  const items = all.filter((n) => (fresh ? n.welcome : !n.on || now - new Date(`${n.on}T00:00:00`) < FRESH_DAYS * 864e5)).slice(0, 1);
  return { items, more: [], skip: all.filter((n) => !items.includes(n)).map((n) => n.id) };
}
