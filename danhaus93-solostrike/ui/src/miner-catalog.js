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
//
// The first line that fits is the one, so the more particular come first. No React in
// here: tests/ui/test_miner_art.mjs runs it on its own.

// Each picture under its own address when it changes: the browser keeps them
export const CREW_ART = {
  // photos of the real thing: Gavin's own miners
  bitaxe: '/crew/bitaxe.webp?v=d67af4b8',      // his Bitaxe 601
  nerdqaxe: '/crew/nerdqaxe.webp?v=11f882d0',  // his NerdQAxe++
  octaxe: '/crew/nerdoctaxe.webp?v=cb6de422',  // his NerdOctaxe
  s19: '/crew/s19.webp?v=bc37356a',            // his Antminer S19 XP: every Antminer of its kind
  nano3s: '/crew/nano-3s.webp?v=dad853ec',     // his Avalon Nano 3S
  avalonq: '/crew/avalon-q.webp?v=86a12727',   // his Avalon Q
  rack: '/crew/rack.webp?v=c2683adc',          // rented hashrate: a mining farm's shelves, made of his S19 photo
  // and painted, for those there is no photo of yet
  board: '/crew/board.webp?v=b3f0bb99',      // a single-chip board with a fan
  quad: '/crew/quad.webp?v=73f4e67d',        // several chips, two fans
  stick: '/crew/stick.webp?v=5b134a8d',      // a USB stick
  pocket: '/crew/pocket.webp?v=10fc2424',    // a pocket gadget: a NerdMiner
  box: '/crew/box.webp?v=66665dd8',          // a big fan-cooled box: a Whatsminer, or one whose make isn't told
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
  rack: '/crew/big/rack.webp?v=be5674c1',
};
// the narrow and the flat ones a little larger than their square, or they look small in it
export const ART_SCALE = { bitaxe: 1.15, nerdqaxe: 1.15, octaxe: 1.1, s19: 1.12, avalonq: 1.18, nano3s: 1.06, rack: 1.12 };

export const CATALOG = [
  // boards with open plans
  { id: 'bitaxe-hex', name: 'Bitaxe Hex', art: 'quad', says: /bitaxe\s*(?:supra\s*)?hex|\bhex\b/, named: /bitaxe[\s_-]*hex/ },
  { id: 'nerdoctaxe', name: 'NerdOctaxe', art: 'octaxe', says: /octaxe/, named: /octaxe|nerd[\s_-]*oct/ },
  { id: 'nerdqx', name: 'NerdQX', art: 'nerdqaxe', says: /nerd\s*qx/, named: /nerd[\s_-]*qx/ },
  { id: 'nerdqaxe', name: 'NerdQAxe', art: 'nerdqaxe', says: /nerd\s*q/, named: /nerd[\s_-]*q/ },
  { id: 'nerdaxe', name: 'NerdAxe', art: 'bitaxe', says: /nerd\s*axe/, named: /nerd[\s_-]*axe/ },
  // what their own software calls them isn't known: by their names, or picked by hand
  { id: 'hammer-bc08', name: 'Hammer BC08', art: 'quad', says: /hammer.*bc\s*08|\bbc08\b/, named: /\bbc[\s_-]*08\b/ },
  { id: 'hammer-bc04', name: 'Hammer BC04', art: 'board', says: /hammer.*bc\s*04|\bbc04\b/, named: /\bbc[\s_-]*04\b/ },
  { id: 'hammer-thor', name: 'Hammer Thor', art: 'board', says: /hammer.*thor|thor\s*(?:x1|p2)\b/, named: /hammer[\s_-]*thor|\bthor[\s_-]*(?:x1|p2)\b/ },
  { id: 'hammer-bc01', name: 'Hammer BC01', art: 'board', says: /hammer|\bbc01\b/, named: /\bbc[\s_-]*01\b|hammer[\s_-]*miner/ },
  { id: 'jingle-solo', name: 'Jingle BTC Solo', art: 'board', says: /jingle/, named: /jingle/ },
  { id: 'nerdminer', name: 'NerdMiner', art: 'pocket', says: /nerd\s*miner|esp32|cyd\b/, named: /nerd[\s_-]*miner/ },
  { id: 'gekko-axe', name: 'GekkoAxe', art: 'board', says: /gekko\s*axe/, named: /gekko[\s_-]*axe/ },
  { id: 'usb-stick', name: 'USB stick', art: 'stick', says: /compac|newpac|2pac|moonlander|\busb\b|\bstick\b|gekko/, named: /compac|newpac/ },
  { id: 'lucky-miner', name: 'Lucky Miner', art: 'board', says: /lucky\s*miner|\blv0[678]\b/, named: /lucky[\s_-]*miner|\blv0[678]\b/ },
  { id: 'bitaxe', name: 'Bitaxe', art: 'bitaxe', says: /axe|nerd\s*nos|\bgamma|\bsupra|\bultra\b/, named: /bitaxe/ },
  // for a desk or a living room
  { id: 'avalon-nano', name: 'Avalon Nano', art: 'nano3s', says: /avalon\s*nano|nano\s*3/, named: /avalon[\s_-]*nano|nano[\s_-]*3s/ },
  { id: 'avalon-mini', name: 'Avalon Mini', art: 'heater', says: /avalon\s*mini|mini\s*3/, named: /avalon[\s_-]*mini/ },
  { id: 'avalon-q', name: 'Avalon Q', art: 'avalonq', says: /avalon\s*q\b/, named: /avalon[\s_-]*q\b/ },
  { id: 'apollo', name: 'FutureBit Apollo', art: 'heater', says: /apollo|futurebit/, named: /apollo|futurebit/ },
  { id: 'braiins-mini', name: 'Braiins Mini Miner', art: 'heater', says: /\bbmm\b|braiins\s*mini/, named: /\bbmm\d*\b/ },
  { id: 'bitdsk', name: 'BitDSK', art: 'heater', says: /bitdsk/, named: /bitdsk/ },
  { id: 'heatbit', name: 'Heatbit', art: 'heater', says: /heatbit|heater/, named: /heatbit/ },
  // the big ones
  { id: 'antminer-s9', name: 'Antminer S9', art: 'box', says: /antminer\s*[st]9\b/, named: /\b[st]9[ijk]?\b/ },
  // one board of an S19 or S21 in a slim case, for a household outlet: it says it is an S19, so it is picked by hand
  { id: 'antminer-slim', name: 'Antminer Slim / Loki', art: 's19' },
  { id: 'antminer-s17', name: 'Antminer S17', art: 's19', says: /antminer\s*[st]17/, named: /\b[st]17(?:[a-z+]|\b)/ },
  { id: 'antminer-s21', name: 'Antminer S21', art: 's19', says: /antminer\s*[st]21/, named: /\b[st]21(?:[a-z+]|\b)/ },
  { id: 'antminer-s19', name: 'Antminer S19', art: 's19', says: /antminer/, named: /antminer|\b[st]19(?:[a-z+]|\b)/ },
  { id: 'whatsminer', name: 'Whatsminer', art: 'box', says: /whatsminer/, named: /whatsminer|\bm(?:3|5|6)\d(?:s|\b)/ },
  { id: 'avalon', name: 'Avalon', art: 'box', says: /avalon/, named: /avalon/ },
  { id: 'asic', name: 'ASIC', art: 'box', says: /innosilicon|iceriver|goldshell|ebang|vnish|luxos|braiins\s*os|hiveos/ },
  // and what is no miner of yours, or can't be told
  { id: 'rental', name: 'Rented hashrate', art: 'rack' },
  { id: 'unknown', name: 'Unknown miner', art: 'crate' },
];
const BY_ID = Object.fromEntries(CATALOG.map((m) => [m.id, m]));
// the same, in the order to pick from: the common ones first
const FIRST = ['bitaxe', 'nerdaxe', 'nerdqaxe', 'nerdqx', 'nerdoctaxe', 'bitaxe-hex', 'hammer-bc01', 'hammer-bc04', 'hammer-bc08', 'hammer-thor', 'jingle-solo', 'gekko-axe', 'lucky-miner', 'nerdminer', 'usb-stick', 'avalon-nano', 'avalon-mini', 'avalon-q', 'braiins-mini', 'apollo', 'bitdsk', 'heatbit', 'antminer-s21', 'antminer-s19', 'antminer-slim', 'antminer-s17', 'antminer-s9'];
export const TO_PICK = [...FIRST.map((id) => BY_ID[id]), ...CATALOG.filter((m) => !FIRST.includes(m.id))];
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
export function setMinerModel(name, id) { picked = { ...picked }; if (id) picked[name] = id; else delete picked[name]; pictures.forEach((fn) => fn()); }
export const pickedModel = (w) => (w && w.name && Object.prototype.hasOwnProperty.call(picked, w.name) && BY_ID[picked[w.name]]) || null;

// what the app makes of a miner by itself
export function guessModel(w) {
  if (!w) return BY_ID.unknown;
  const full = String(w.name || ''), dot = full.indexOf('.'), own = (dot >= 0 ? full.slice(dot + 1) : full).replace(/ \(SV2\)$/, '');
  if (w.minerVendor === 'Rented' || RENTED.test(dot >= 0 ? full.slice(dot) : full)) return BY_ID.rental;
  for (const said of [w.live && w.live.model, w.minerType]) {
    const s = String(said || '').toLowerCase(), m = s && CATALOG.find((x) => x.says && x.says.test(s));
    if (m) return m;
  }
  const n = own.toLowerCase();
  return CATALOG.find((x) => x.named && x.named.test(n)) || BY_ID.unknown;
}
export const minerModel = (w) => pickedModel(w) || guessModel(w);
export const minerKind = (w) => minerModel(w).art;
