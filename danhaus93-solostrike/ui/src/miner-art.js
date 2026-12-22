// The Crew's pictures (3.9.33): one painting per kind of miner, chosen from what
// the app knows of it: its own model where it is read (AxeOS, an ASIC's API), the
// type its software or its worker name told the API (api/src/miner-detect.js),
// and at last the worker name itself. Kept apart from the component
// (components/MinerArt.jsx) so the tests can run it.

// Each picture under its own address when it changes: the browser keeps them
export const CREW_ART = {
  board: '/crew/board.webp?v=b3f0bb99',      // a single-chip board with a fan: a Bitaxe
  quad: '/crew/quad.webp?v=73f4e67d',        // four chips, two fans: a NerdQAxe
  stick: '/crew/stick.webp?v=5b134a8d',      // a USB stick
  pocket: '/crew/pocket.webp?v=10fc2424',    // a pocket gadget: a NerdMiner
  box: '/crew/box.webp?v=66665dd8',          // a big fan-cooled box: an Antminer, a Whatsminer
  heater: '/crew/heater.webp?v=8f311c5a',    // a quiet one for the desk: an Avalon Nano
  rack: '/crew/rack.webp?v=1ffc9a1a',        // rented hashrate
  crate: '/crew/crate.webp?v=eba5f713',      // no telling
};

// in this order: the first that matches
const KINDS = [
  [/nerd\s*(?:q|oct)|hex\b|octaxe/, 'quad'],
  [/nerd\s*miner|esp32|cyd\b/, 'pocket'],
  [/compac|newpac|2pac|moonlander|\busb\b|\bstick\b|gekko(?!\s*axe)/, 'stick'],
  [/axe|nerd\s*nos|\bgamma|\bsupra|\bultra\b/, 'board'],
  [/avalon\s*(?:nano|mini|q\b)|nano\s*3|mini\s*3|heatbit|heater/, 'heater'],
  [/antminer|whatsminer|avalon|innosilicon|iceriver|goldshell|ebang|vnish|luxos|braiins\s*os|hiveos/, 'box'],
];
// a worker name is anything its owner likes: only what hardly means anything else
const BY_NAME = [
  [/nerd[\s_-]*(?:q|oct)|octaxe/, 'quad'],
  [/nerd[\s_-]*miner|nerdminer/, 'pocket'],
  [/compac|newpac/, 'stick'],
  [/bitaxe|nerdaxe|gekkoaxe/, 'board'],
  [/avalon[\s_-]*(?:nano|mini|q\b)|nano[\s_-]*3s/, 'heater'],
  [/antminer|whatsminer|avalon|\b[st](?:9|17|19|21)(?:[a-z+]|\b)|\bm(?:3|5|6)\d(?:s|\b)/, 'box'],
];
// rented, by the tags the API and the pool know (api/src/rentals.js)
const RENTED = /(?:^|\.)(?:braiins|hashpower|nicehash|mrr|rental)/i;

export function minerKind(w) {
  if (!w) return 'crate';
  const full = String(w.name || ''), dot = full.indexOf('.'), own = (dot >= 0 ? full.slice(dot + 1) : full).replace(/ \(SV2\)$/, '');
  if (w.minerVendor === 'Rented' || RENTED.test(dot >= 0 ? full.slice(dot) : full)) return 'rack';
  for (const said of [w.live && w.live.model, w.minerType]) {
    const s = String(said || '').toLowerCase();
    if (s) for (const [re, kind] of KINDS) if (re.test(s)) return kind;
  }
  const n = own.toLowerCase();
  for (const [re, kind] of BY_NAME) if (re.test(n)) return kind;
  return 'crate';
}
