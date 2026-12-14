// v3.9.4: what it means when LoneStrike can't read a miner, by the code its
// last read got. Until 3.9.3 every failure said the miner "didn't speak the
// cgminer JSON protocol" and to turn its API on, which sent Bitaxe and Nerd
// owners looking for a setting their firmware doesn't have.
//
// The API's codes (miner-poller.js):
//   unreachable  no answer at all: a timeout, no route, a reset
//   disabled     something answered, but not with miner data:
//     ECONNREFUSED   nothing takes connections on 80 (AxeOS) or 4028 (cgminer)
//     http_401/403   the miner turned the request away
//     http_<other>   a web server without the miner's API (404 and the like)
//     invalid_json   a web page, not the miner's JSON
//     pools_not_array  cgminer answered without a pool list
//   no-api       the miner's firmware has no API to read (NerdMiner, NerdNOS)

const HOME_RANGES = '192.168.x.x, 10.x.x.x or 172.16–31.x.x';
const BEHIND_A_ROUTER = 'Or this address isn’t the miner itself: a miner behind an extender or a second router shows that router’s address.';

// { label, text } for a failed read, or null when the read didn't fail.
export function minerReadProblem(pa) {
  if (!pa || (pa.status !== 'unreachable' && pa.status !== 'disabled')) return null;
  const code = String(pa.error || '');
  if (pa.status === 'unreachable') {
    return {
      label: 'Can’t reach miner',
      text: 'LoneStrike got no answer from this miner’s address, on port 80 (AxeOS) or 4028 (cgminer). Check the miner is on, and on the same network as LoneStrike.',
    };
  }
  if (code === 'http_401' || code === 'http_403') {
    return {
      label: 'Miner refused LoneStrike',
      text: `The miner refused LoneStrike’s request. AxeOS and Nerd firmware only answer requests from a home-network address (${HOME_RANGES}), so LoneStrike may be reaching this miner from another network, such as over Tailscale.`,
    };
  }
  if (code === 'ECONNREFUSED') {
    return {
      label: 'Miner API disabled',
      text: `Nothing at this address takes connections on the miner API ports, 80 (AxeOS) and 4028 (cgminer). Some firmware ships with its API turned off: turn it on in the miner’s settings. ${BEHIND_A_ROUTER}`,
    };
  }
  return {
    label: 'Can’t read miner',
    text: `Something answered at this address, but not with miner data LoneStrike can read. The miner’s firmware may have no API. ${BEHIND_A_ROUTER}`,
  };
}

// The miner's firmware has no API at all, so there is nothing to fix.
export function minerHasNoApi(pa) {
  return !!pa && pa.status === 'no-api';
}

export const NO_API_TEXT = 'This miner’s firmware has no API for LoneStrike to read, so LoneStrike shows what the pool sees: its hashrate, shares and best share. Temperatures, fans and tuning need firmware with an AxeOS or cgminer API.';
