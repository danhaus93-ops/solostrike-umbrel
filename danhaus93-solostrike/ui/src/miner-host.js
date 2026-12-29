// The address a miner needs (3.9.62). Few miners can look up umbrel.local, and most people open the app by that name: the
// setup assistant put it into every address it showed, and the miner never came. An address of the home network that this
// page was opened with is what to show instead. Not one of Tailscale's (100.64 and up): a miner at home can't reach that.
const HOME = /^(?:10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})$/;
export const homeAddress = (host) => (HOME.test(String(host || '')) ? String(host) : '');

// a name that many miners can't find: umbrel.local, or one without a dot
export const hardToFind = (host) => /\.local\.?$/i.test(String(host || '')) || !/[.:]/.test(String(host || ''));
