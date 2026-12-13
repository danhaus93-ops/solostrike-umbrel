// What the Pulse card's badge and note say (3.9.1), from the health the API
// reports (api/src/network-stats.js, pulseHealth). Until 3.9.1 the badge said
// LIVE whenever the pool had joined, even with every relay out of reach, so a
// pool whose Tor got nowhere showed LIVE and 0 pools with nothing to say why.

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
  const relays = `${h.relaysConnected || 0} of ${h.relaysConfigured || 8}`;
  const tor = h.tor || null;
  switch (h.status) {
    case 'live':
      return { status: 'live', badge: 'LIVE', color: GREEN, noteColor: AMBER,
        note: tor && tor.state === 'fallback'
          ? `Tor isn't getting through, so Pulse is connected directly (${relays} relays). It tries Tor again every 5 minutes.`
          : null };
    case 'connecting':
      return { status: 'connecting', badge: 'CONNECTING', color: AMBER, noteColor: 'var(--text-2)',
        note: tor && tor.state === 'ready' ? 'Connecting to the Pulse relays through Tor…' : 'Connecting to the Pulse relays…' };
    case 'no-relays':
      return { status: 'no-relays', badge: 'NO RELAYS', color: RED, noteColor: RED,
        note: `Can't reach any Pulse relay (${relays}). Check that your Umbrel is online, and for a firewall or DNS blocker that stops it reaching Nostr relays.` };
    case 'clock':
      return { status: 'clock', badge: 'CLOCK OFF', color: RED, noteColor: RED,
        note: `Your Umbrel's clock is ${minutes(h.clockSkewSec)} min ${h.clockSkewSec > 0 ? 'fast' : 'slow'}, so Pulse throws away other pools' broadcasts. Set your Umbrel's time right and Pulse fills in.` };
    case 'blocked':
      return { status: 'blocked', badge: 'OFF', color: GREY, noteColor: 'var(--text-2)',
        note: h.reason === 'lockdown'
          ? 'Complete Privacy is on: nothing leaves your node, Pulse included.'
          : 'Pulse network is off in Settings → Privacy.' };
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
