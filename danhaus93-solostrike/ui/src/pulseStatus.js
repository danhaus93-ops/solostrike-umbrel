// What the Pulse card's badge and note say (3.9.1), from the health the API
// reports (api/src/network-stats.js, pulseHealth). Until 3.9.1 the badge said
// LIVE whenever the pool had joined, even with every relay out of reach, so a
// pool whose Tor got nowhere showed LIVE and 0 pools with nothing to say why.

import { word } from './words.js';

const GREEN = 'var(--green)';
const AMBER = 'var(--amber)';
const RED = 'var(--red)';
const GREY = 'var(--text-3)';

const minutes = (s) => Math.max(1, Math.round(Math.abs(s) / 60));

// ns: state.networkStats. Returns { status, badge, color, note, noteColor }:
// note is null when there's nothing to explain.
export function pulseStatus(ns) {
  const h = ns && ns.health;
  if (!h || typeof h.status !== 'string') {
    return { status: 'live', badge: 'LIVE', color: GREEN, note: null, noteColor: null };   // an API before 3.9.1
  }
  const relays = { n: h.relaysConnected || 0, m: h.relaysConfigured || 8 };
  const tor = h.tor || null;
  switch (h.status) {
    case 'live':
      return { status: 'live', badge: 'LIVE', color: GREEN, noteColor: AMBER,
        note: tor && tor.state === 'fallback'
          ? word('Tor isn’t getting through, so Pulse is connected directly ({n} of {m} relays). It tries Tor again every 5 minutes.', relays)
          : null };
    case 'connecting':
      return { status: 'connecting', badge: 'CONNECTING', color: AMBER, noteColor: 'var(--text-2)',
        note: tor && tor.state === 'ready' ? word('Connecting to the Pulse relays through Tor…') : word('Connecting to the Pulse relays…') };
    case 'no-relays':
      return { status: 'no-relays', badge: 'NO RELAYS', color: RED, noteColor: RED,
        note: word('Can’t reach any Pulse relay ({n} of {m}). Check that your node is online, and for a firewall or DNS blocker that keeps it from Nostr relays.', relays) };
    case 'clock':
      return { status: 'clock', badge: 'CLOCK OFF', color: RED, noteColor: RED,
        note: word(h.clockSkewSec > 0 ? 'Your node’s clock is {n} min fast, so Pulse throws away what other pools send. Set its time right and Pulse fills in.' : 'Your node’s clock is {n} min slow, so Pulse throws away what other pools send. Set its time right and Pulse fills in.', { n: minutes(h.clockSkewSec) }) };
    case 'blocked':
      return { status: 'blocked', badge: 'OFF', color: GREY, noteColor: 'var(--text-2)',
        note: h.reason === 'lockdown'
          ? word('Complete Privacy is on: nothing leaves your node, Pulse included.')
          : word('Pulse network is off in Settings → Privacy.') };
    default:
      return { status: 'live', badge: 'LIVE', color: GREEN, note: null, noteColor: null };
  }
}

// The Tor line under Route via Tor in Settings → Pulse. torMode is what that
// screen already polls ('tor' | 'direct' | 'checking' | 'unreachable' | null).
// "Routing all relays through Tor" only once a relay is actually connected.
export function torLine(ns, torMode, torOn) {
  const h = ns && ns.health;
  const tor = h && h.tor;
  if (tor && tor.state === 'fallback') {
    return { tone: 'warn', text: tor.error === 'no relay connected through Tor'
      ? 'Tor isn’t getting through: no relay connected through it. Pulse is using a direct connection and tries Tor again every 5 minutes.'
      : 'Tor degraded — broadcasts using direct routing. Auto-recovery every 5 min.' };
  }
  if (torMode === 'tor' || (tor && tor.state === 'ready')) {
    if (h && h.status === 'connecting') return { tone: 'wait', text: 'Connecting to the relays through Tor…' };
    if (h && !h.relaysConnected) return { tone: 'wait', text: 'Waiting for a relay to answer through Tor…' };
    return { tone: 'ok', text: 'Routing all relays through Tor. Privacy active.' };
  }
  if (torOn && torMode === 'direct') {
    return { tone: 'warn', text: 'Tor degraded — broadcasts using direct routing. Auto-recovery every 5 min.' };
  }
  return null;
}
