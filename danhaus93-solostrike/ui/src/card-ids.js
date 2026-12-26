// The cards there are, the order they come in, and what a saved choice of them means
// today. The ids are what a browser has saved (Settings, Display; and the order they were
// dragged into), so one never changes its meaning: a card that goes hands its place on.
import { IS_CASH } from './coin.js';

const ALL_CARDS_ALL = [
  { id:'hashrate',      label:'Firepower' },
  { id:'strikevel',     label:'Strike Velocity' },
  { id:'pulse',         label:'Pulse' },
  { id:'workers',       label:'The Crew' },
  { id:'stratum',       label:'Stratum Connection' },
  { id:'hunt',          label:'The Hunt' },
  { id:'network',       label:'Bitcoin Network' },
  { id:'node',          label:'Bitcoin Node' },
  { id:'luck',          label:'Hot Streak' },
  { id:'retarget',      label:'Difficulty Retarget' },
  { id:'shares',        label:'Share Stats' },
  { id:'best',          label:'Top Miners' },
  { id:'closestcalls',  label:'Near Strikes' },
  { id:'trophies',      label:'Trophy room' },
  { id:'luckrace',      label:'Luckiest Striker' },
  { id:'jumpers',       label:'Claim Jumpers + Solo Strikes' },
  { id:'recent',        label:'The Ledger' },
  { id:'health',        label:'System Health' },
  { id:'hashwindows',   label:'Hashrate, 7 days' },
  { id:'connstates',    label:'Connections' },
  { id:'fleeteff',      label:'Fleet Efficiency' },
];
// LoneStrike Cash: no Difficulty Retarget (BCH retargets every block; its
// 24-hour move is in the ticker). The names stay as they are written here: the
// translator knows them so, and puts them in Cash's words itself (3.9.46)
export const ALL_CARDS = ALL_CARDS_ALL
  .filter((c) => !(IS_CASH && c.id === 'retarget'));
export const ALL_CARD_IDS = ALL_CARDS.map((c) => c.id);
export const MINIMAL_PRESET = ['hashrate', 'pulse', 'workers', 'jumpers'];
export const DEFAULT_PRESET = ['hashrate', 'strikevel', 'pulse', 'workers', 'stratum', 'hunt', 'network', 'shares', 'best', 'closestcalls', 'trophies', 'luckrace', 'jumpers', 'health'];
export const EVERYTHING_PRESET = [...ALL_CARD_IDS];
export const DEFAULT_ORDER = ['hashrate','strikevel','pulse','workers','stratum','hunt','network','node','hashwindows','connstates','luck','retarget','fleeteff','shares','best','closestcalls','trophies','luckrace','jumpers','recent','health'];

// What became of a card that is no longer one of its own:
//   'odds', 'vein'          the Hunt's names before v1.11
//   'topfinders', 'blocks'  Claim Jumpers and Gold Strikes, one card since v1.7.22
//   'netstrikes'            unwound in v1.7.22: the network's half and the strikes'
//   'hashpulse'             split back into two in v1.7.22
//   the last six            joined to the card that had the same numbers in 3.9.37
const NOW = {
  odds: ['hunt'], vein: ['hunt'], hashpulse: ['hashrate', 'pulse'], topfinders: ['jumpers'], blocks: ['jumpers'], netstrikes: ['network', 'jumpers'],
  stability: ['hashwindows'], spswindows: ['shares'], rejects: ['shares'], reliability: ['connstates'], effort: ['luck'], besttrend: ['closestcalls'],
};
export function migrateCardIds(arr) {
  if (!Array.isArray(arr)) return arr;
  return [...new Set(arr.flatMap((id) => NOW[id] || [id]))];
}
// the cards shown, from what was saved; everything when nothing was
export function visibleFrom(saved) {
  if (!Array.isArray(saved)) return EVERYTHING_PRESET;
  const m = migrateCardIds(saved);
  return m.length ? m.filter((id) => ALL_CARD_IDS.includes(id)) : EVERYTHING_PRESET;
}
// the order, from what was saved: a card that is new since then goes right after the one
// it follows by default, not to the end
export function orderFrom(saved) {
  if (!Array.isArray(saved)) return DEFAULT_ORDER;
  const known = migrateCardIds(saved).filter((id) => DEFAULT_ORDER.includes(id));
  DEFAULT_ORDER.forEach((id, idx) => {
    if (known.includes(id)) return;
    let at = known.length;
    for (let j = idx - 1; j >= 0; j--) { const p = known.indexOf(DEFAULT_ORDER[j]); if (p >= 0) { at = p + 1; break; } }
    known.splice(at, 0, id);
  });
  return known;
}
