// The miners LoneStrike knows (3.9.34): one line each. To add one, add a line, and a
// picture to public/crew if it looks like none of them.
//
//   id     never changes: a model picked by hand is saved by it (the API's minerModels)
//   name   what it is called
//   art    its picture, in CREW_ART
//   says   how to tell it by what the miner says of itself (its model, read from it),
//          or by the type the API made of its software or its name (miner-detect.js)
//   named  how to tell it by its worker name alone. A name is anything its owner likes,
//          so only what hardly means anything else
//   look   its color or build, where there are photos of more than one; and in also, the
//          others: [key, look, art]. No miner tells its color, so those are picked by hand
//
// The first line that fits is the one, so the more particular come first. No React in
// here: tests/ui/test_miner_art.mjs runs it on its own.

import { ownName } from './workerName.js';

// Each picture under its own address when it changes: the browser keeps them
export const CREW_ART = {
  // photos of the real thing: Gavin's own miners, and since 3.9.52 his and his friends'
  bitaxe: '/crew/bitaxe.webp?v=d67af4b8',      // his Bitaxe 601
  nerdqaxe: '/crew/nerdqaxe.webp?v=11f882d0',  // his NerdQAxe++
  octaxe: '/crew/nerdoctaxe.webp?v=cb6de422',  // his NerdOctaxe
  s19: '/crew/s19.webp?v=bc37356a',            // his Antminer S19 XP: every Antminer of its kind
  nano3s: '/crew/nano-3s.webp?v=dad853ec',     // his Avalon Nano 3S
  avalonq: '/crew/avalon-q.webp?v=86a12727',   // his Avalon Q
  rack: '/crew/rack.webp?v=cfd77333',          // rented hashrate: a mining farm's rack, built in 3D (3.9.52)
  bitaxeorange: '/crew/bitaxe-orange.webp?v=801237c6',  // a Bitaxe on an orange stand
  nerdaxe: '/crew/nerdaxe.webp?v=fb8fa888',             // NerdAxe
  nerdqblack: '/crew/nerdqaxe-black.webp?v=de3fa7f3',   // NerdQAxe++, black
  nerdqwhite: '/crew/nerdqaxe-white.webp?v=4772be96',   // NerdQAxe++, white
  nerdqx: '/crew/nerdqx.webp?v=30e76a26',               // NerdQX
  octaxepipes: '/crew/nerdoctaxe-pipes.webp?v=66a8c20f',// NerdOctaxe, its coolers with heat pipes
  bc01: '/crew/hammer-bc01.webp?v=a9f879b4',            // Hammer BC01
  bc04: '/crew/hammer-bc04.webp?v=6ab14ec0',            // Hammer BC04
  bc08: '/crew/hammer-bc08.webp?v=0c399aec',            // Hammer BC08
  thor: '/crew/hammer-thor.webp?v=d3561c20',            // Hammer Thor X1
  btcsolo: '/crew/btc-solo.webp?v=05b1e095',            // Jingle Miner
  lucky: '/crew/lucky-orange.webp?v=0f172622',          // Lucky Miner, orange
  luckygray: '/crew/lucky-gray.webp?v=9ef0da4e',        // gray
  luckyblue: '/crew/lucky-blue.webp?v=d6bb346f',        // blue
  nanoblack: '/crew/nano-3s-black.webp?v=622df19e',     // Avalon Nano 3S, black
  avalonmini: '/crew/avalon-mini-3.webp?v=f420c88f',    // Avalon Mini 3
  bmm: '/crew/braiins-mini.webp?v=da96c84e',            // Braiins Mini Miner
  apollo: '/crew/apollo.webp?v=889283ca',               // FutureBit Apollo
  s9: '/crew/s9.webp?v=f67ff612',                       // Antminer S9
  s21: '/crew/s21.webp?v=c4465fa3',                     // Antminer S21
  slim: '/crew/antminer-slim.webp?v=5b260231',          // an Antminer in a slim case
  whatsminer: '/crew/whatsminer.webp?v=a75b9913',       // Whatsminer
  // and painted, for those there is no photo of yet
  board: '/crew/board.webp?v=b3f0bb99',      // a single-chip board with a fan
  quad: '/crew/quad.webp?v=73f4e67d',        // several chips, two fans
  stick: '/crew/stick.webp?v=5b134a8d',      // a USB stick
  pocket: '/crew/pocket.webp?v=10fc2424',    // a pocket gadget: a NerdMiner
  box: '/crew/box.webp?v=66665dd8',          // a big fan-cooled box whose make isn't told
  heater: '/crew/heater.webp?v=8f311c5a',    // a quiet one for the desk
  crate: '/crew/crate.webp?v=eba5f713',      // no telling
};
// the photos once more, sharper: on the wall (components/WallMode.jsx) a miner stands large
export const CREW_BIG = {
  bitaxe: '/crew/big/bitaxe.webp?v=cafccdd5',
  nerdqaxe: '/crew/big/nerdqaxe.webp?v=c78badf4',
  octaxe: '/crew/big/nerdoctaxe.webp?v=e000f208',
  s19: '/crew/big/s19.webp?v=7f94f314',
  nano3s: '/crew/big/nano-3s.webp?v=98247a13',
  avalonq: '/crew/big/avalon-q.webp?v=03a109ab',
  rack: '/crew/big/rack.webp?v=4a81679e',
  bitaxeorange: '/crew/big/bitaxe-orange.webp?v=7adf2b13',
  nerdaxe: '/crew/big/nerdaxe.webp?v=c9946c75',
  nerdqblack: '/crew/big/nerdqaxe-black.webp?v=92337735',
  nerdqwhite: '/crew/big/nerdqaxe-white.webp?v=aed5bb8e',
  nerdqx: '/crew/big/nerdqx.webp?v=36ba7b47',
  octaxepipes: '/crew/big/nerdoctaxe-pipes.webp?v=42d97670',
  bc01: '/crew/big/hammer-bc01.webp?v=15db076f',
  bc04: '/crew/big/hammer-bc04.webp?v=57bbcc6b',
  bc08: '/crew/big/hammer-bc08.webp?v=c10634ec',
  thor: '/crew/big/hammer-thor.webp?v=ee263d09',
  btcsolo: '/crew/big/btc-solo.webp?v=6f8a19f9',
  lucky: '/crew/big/lucky-orange.webp?v=79530bfc',
  luckygray: '/crew/big/lucky-gray.webp?v=5ed53167',
  luckyblue: '/crew/big/lucky-blue.webp?v=215f21fa',
  nanoblack: '/crew/big/nano-3s-black.webp?v=60e03e3e',
  avalonmini: '/crew/big/avalon-mini-3.webp?v=2424d9a2',
  bmm: '/crew/big/braiins-mini.webp?v=006b3de0',
  apollo: '/crew/big/apollo.webp?v=24f4745f',
  s9: '/crew/big/s9.webp?v=9c236233',
  s21: '/crew/big/s21.webp?v=4991ee68',
  slim: '/crew/big/antminer-slim.webp?v=099587e7',
  whatsminer: '/crew/big/whatsminer.webp?v=aa87415c',
};
// the narrow and the flat ones a little larger than their square, or they look small in it
export const ART_SCALE = { bitaxe: 1.15, nerdqaxe: 1.15, octaxe: 1.1, s19: 1.12, avalonq: 1.18, nano3s: 1.06, rack: 1.12,
  bitaxeorange: 1.15, nerdaxe: 1.08, nerdqblack: 1.14, nerdqwhite: 1.16, nerdqx: 1.16, octaxepipes: 1.06, bc01: 1.14, bc04: 1.14, bc08: 1.04, thor: 1.14, btcsolo: 1.15,
  apollo: 1.1, s9: 1.04, s21: 1.06, slim: 1.03, whatsminer: 1.04 };
// the flat ones hang in the middle of their square: this much of it is empty below their feet. On a
// podium, or alone on a card, they come down and stand on it (MinerArt's stand)
export const ART_FEET = { nanoblack: 0.255, bmm: 0.22, nano3s: 0.18, avalonmini: 0.145, board: 0.14, box: 0.11, quad: 0.1, stick: 0.095, whatsminer: 0.09, s9: 0.075, bc08: 0.035, crate: 0.025 };

export const CATALOG = [
  // boards with open plans
  { id: 'bitaxe-hex', name: 'Bitaxe Hex', art: 'quad', says: /bitaxe\s*(?:supra\s*)?hex|\bhex\b/, named: /bitaxe[\s_-]*hex/ },
  { id: 'nerdoctaxe', name: 'NerdOctaxe', art: 'octaxe', look: 'Two fans', also: [['pipes', 'Heat pipes', 'octaxepipes']], says: /octaxe/, named: /octaxe|nerd[\s_-]*oct/ },
  { id: 'nerdqx', name: 'NerdQX', art: 'nerdqx', says: /nerd\s*qx/, named: /nerd[\s_-]*qx/ },
  { id: 'nerdqaxe', name: 'NerdQAxe', art: 'nerdqaxe', look: 'Green', also: [['black', 'Black', 'nerdqblack'], ['white', 'White', 'nerdqwhite']], says: /nerd\s*q/, named: /nerd[\s_-]*q/ },
  // 3.9.58: the rest of the family, as its firmware names them: six chips, twelve, and four on Q boards
  { id: 'nerdhaxe', name: 'NerdHaxe', art: 'nerdqaxe', says: /nerd\s*haxe/, named: /nerd[\s_-]*haxe/ },
  { id: 'nerdeko', name: 'NerdEKO', art: 'octaxe', says: /nerd\s*eko/, named: /nerd[\s_-]*eko/ },
  { id: 'q1370', name: 'Q1370', art: 'nerdqaxe', says: /\bq137[03]/, named: /\bq137[03]/ },
  // 3.9.75: TinyChipHub's, with eight chips. No photo yet
  { id: 'zyber', name: 'Zyber 8S / 8G', art: 'quad', says: /zyber/, named: /zyber/ },
  { id: 'nerdaxe', name: 'NerdAxe', art: 'nerdaxe', says: /nerd\s*axe/, named: /nerd[\s_-]*axe/ },
  // what their own software calls them isn't known: by their names, or picked by hand
  { id: 'hammer-bc08', name: 'Hammer BC08', art: 'bc08', says: /hammer.*bc\s*08|\bbc08\b/, named: /\bbc[\s_-]*08\b/ },
  { id: 'hammer-bc04', name: 'Hammer BC04', art: 'bc04', says: /hammer.*bc\s*04|\bbc04\b/, named: /\bbc[\s_-]*04\b/ },
  { id: 'hammer-thor', name: 'Hammer Thor', art: 'thor', says: /hammer.*thor|thor\s*(?:x1|p2)\b/, named: /hammer[\s_-]*thor|\bthor[\s_-]*(?:x1|p2)\b/ },
  { id: 'hammer-bc01', name: 'Hammer BC01', art: 'bc01', says: /hammer|\bbc01\b/, named: /\bbc[\s_-]*01\b|hammer[\s_-]*miner/ },
  { id: 'jingle-solo', name: 'Jingle Miner', art: 'btcsolo', says: /jingle/, named: /jingle/ },
  { id: 'nerdminer', name: 'NerdMiner', art: 'pocket', says: /nerd\s*miner|esp32|cyd\b/, named: /nerd[\s_-]*miner/ },
  { id: 'gekko-axe', name: 'GekkoAxe', art: 'board', says: /gekko\s*axe/, named: /gekko[\s_-]*axe/ },
  { id: 'usb-stick', name: 'USB stick', art: 'stick', says: /compac|newpac|2pac|moonlander|\busb\b|\bstick\b|gekko/, named: /compac|newpac/ },
  { id: 'lucky-miner', name: 'Lucky Miner', art: 'lucky', look: 'Orange', also: [['gray', 'Gray', 'luckygray'], ['blue', 'Blue', 'luckyblue']], says: /lucky\s*miner|\blv0[678]\b/, named: /lucky[\s_-]*miner|\blv0[678]\b/ },
  { id: 'bitaxe', name: 'Bitaxe', art: 'bitaxe', look: 'Black', also: [['orange', 'Orange', 'bitaxeorange']], says: /axe|nerd\s*nos|\bgamma|\bsupra|\bultra\b/, named: /bitaxe/ },
  // for a desk or a living room
  { id: 'avalon-nano', name: 'Avalon Nano 3S', art: 'nano3s', look: 'White', also: [['black', 'Black', 'nanoblack']], says: /avalon\s*nano|nano\s*3/, named: /avalon[\s_-]*nano|nano[\s_-]*3s/ },
  { id: 'avalon-mini', name: 'Avalon Mini 3', art: 'avalonmini', says: /avalon\s*mini|mini\s*3/, named: /avalon[\s_-]*mini/ },
  { id: 'avalon-q', name: 'Avalon Q', art: 'avalonq', says: /avalon\s*q\b/, named: /avalon[\s_-]*q\b/ },
  { id: 'apollo', name: 'FutureBit Apollo', art: 'apollo', says: /apollo|futurebit/, named: /apollo|futurebit/ },
  { id: 'braiins-mini', name: 'Braiins Mini Miner', art: 'bmm', says: /\bbmm\d*\b|braiins\s*mini/, named: /\bbmm\d*\b/ },
  { id: 'bitdsk', name: 'BitDSK', art: 'heater', says: /bitdsk/, named: /bitdsk/ },
  { id: 'heatbit', name: 'Heatbit', art: 'heater', says: /heatbit|heater/, named: /heatbit|bitair/ },
  // the big ones
  { id: 'antminer-s9', name: 'Antminer S9', art: 's9', says: /antminer\s*[st]9\b/, named: /\b[st]9[ijk]?\b/ },
  // one board of an S19 or S21 in a slim case, for a household outlet: it says it is an S19, so it is picked by hand
  { id: 'antminer-slim', name: 'Antminer Slim / Loki', art: 'slim' },
  { id: 'antminer-s17', name: 'Antminer S17', art: 's19', says: /antminer\s*[st]17/, named: /\b[st]17(?:[a-z+]|\b)/ },
  { id: 'antminer-s21', name: 'Antminer S21', art: 's21', says: /antminer\s*[st]21/, named: /\b[st]21(?:[a-z+]|\b)/ },
  { id: 'antminer-s19', name: 'Antminer S19', art: 's19', says: /antminer/, named: /antminer|\b[st]19(?:[a-z+]|\b)/ },
  { id: 'whatsminer', name: 'Whatsminer', art: 'whatsminer', says: /whatsminer/, named: /whatsminer|\bm(?:3|5|6)\d(?:s|\b)/ },
  { id: 'avalon', name: 'Avalon', art: 'box', says: /avalon/, named: /avalon/ },
  { id: 'asic', name: 'ASIC', art: 'box', says: /innosilicon|iceriver|goldshell|ebang|vnish|luxos|braiins\s*os|hiveos/ },
  // and what is no miner of yours, or can't be told
  { id: 'rental', name: 'Rented hashrate', art: 'rack' },
  { id: 'unknown', name: 'Unknown miner', art: 'crate' },
];
// its other colors and builds, by the id they are picked and kept by: "lucky-miner--blue". A version
// that doesn't know one shows what it makes of the miner by itself
const looks = (m) => (m.also || []).map(([key, look, art]) => ({ id: `${m.id}--${key}`, name: m.name, look, art }));
const BY_ID = Object.fromEntries(CATALOG.flatMap((m) => [m, ...looks(m)]).map((m) => [m.id, m]));
// the same, in the order to pick from: the common ones first
const FIRST = ['bitaxe', 'nerdaxe', 'nerdqaxe', 'nerdqx', 'nerdoctaxe', 'zyber', 'bitaxe-hex', 'hammer-bc01', 'hammer-bc04', 'hammer-bc08', 'hammer-thor', 'jingle-solo', 'gekko-axe', 'lucky-miner', 'nerdminer', 'usb-stick', 'avalon-nano', 'avalon-mini', 'avalon-q', 'braiins-mini', 'apollo', 'bitdsk', 'heatbit', 'antminer-s21', 'antminer-s19', 'antminer-slim', 'antminer-s17', 'antminer-s9'];
export const TO_PICK = [...FIRST.map((id) => BY_ID[id]), ...CATALOG.filter((m) => !FIRST.includes(m.id))].flatMap((m) => [m, ...looks(m)]);
// rented, by the tags the API and the pool know (api/src/rentals.js)
const RENTED = /(?:^|\.)(?:braiins|hashpower|nicehash|mrr(?![a-z])|rental)/i;

// picked by hand: { worker name: id }, from the API with every state. One just picked
// here stays until the API's own list has changed: its next state may still be the old one
let picked = {}, told = '{}';
export function setMinerModels(map) {
  const now = JSON.stringify(map && typeof map === 'object' ? map : {});
  if (now !== told) { told = now; picked = JSON.parse(now); }
}
// its pictures on screen change at once
const pictures = new Set();
export const onMinerPick = (fn) => { pictures.add(fn); return () => pictures.delete(fn); };
export const tellPictures = () => pictures.forEach((fn) => fn());
export function setMinerModel(name, id) { picked = { ...picked }; if (id) picked[name] = id; else delete picked[name]; tellPictures(); }
// 3.9.52: and its owner's own photo of it, { worker name: id }, the same way. It is the picture only: what the miner
// is called stays. miner-photos.js has the photos themselves
let photos = {}, toldPhotos = '{}';
export function setMinerPhotos(map) {
  const now = JSON.stringify(map && typeof map === 'object' ? map : {});
  if (now !== toldPhotos) { toldPhotos = now; photos = JSON.parse(now); }
}
export function setMinerPhoto(name, id) { photos = { ...photos }; if (id) photos[name] = id; else delete photos[name]; tellPictures(); }
export const minerPhoto = (w) => (w && w.name && Object.prototype.hasOwnProperty.call(photos, w.name) && photos[w.name]) || null;
export const photosInUse = () => [...new Set(Object.values(photos))];
export const pickedModel = (w) => (w && w.name && Object.prototype.hasOwnProperty.call(picked, w.name) && BY_ID[picked[w.name]]) || null;

// what the app makes of a miner by itself
export function guessModel(w) {
  if (!w) return BY_ID.unknown;
  const full = String(w.name || ''), dot = full.indexOf('.'), own = ownName(full).replace(/ \(SV2\)$/, '');
  if (w.minerVendor === 'Rented' || RENTED.test(dot >= 0 ? full.slice(dot) : full)) return BY_ID.rental;
  for (const said of [w.live && w.live.model, w.minerType]) {
    const s = String(said || '').toLowerCase(), m = s && CATALOG.find((x) => x.says && x.says.test(s));
    if (m) return m;
  }
  const n = own.toLowerCase();
  return CATALOG.find((x) => x.named && x.named.test(n)) || BY_ID.unknown;
}
export const minerModel = (w) => pickedModel(w) || guessModel(w);
// A model's name where there is little room: without its maker, "Nano 3S" for "Avalon Nano 3S", if what is left still
// says which it is ('' if it doesn't: "Lucky Miner", "Avalon Q"). 3.9.53
export function shortModel(name) { const rest = String(name || '').trim().split(/\s+/).slice(1).join(' '); return /\d/.test(rest) || (rest.length > 3 && !/^miner$/i.test(rest)) ? rest : ''; }
export const minerKind = (w) => minerModel(w).art;
