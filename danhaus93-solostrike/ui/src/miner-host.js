// The address a miner needs (3.9.62). Few miners can look up umbrel.local, and most people open the app by that name: the
// setup assistant put it into every address it showed, and the miner never came. An address of the home network that this
// page was opened with is what to show instead. Not one of Tailscale's (100.64 and up): a miner at home can't reach that.
const HOME = /^(?:10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})$/;
export const homeAddress = (host) => (HOME.test(String(host || '')) ? String(host) : '');

// a name that many miners can't find: umbrel.local, or one without a dot
export const hardToFind = (host) => /\.local\.?$/i.test(String(host || '')) || !/[.:]/.test(String(host || ''));

// The address alone, of whatever was typed or pasted (3.9.73). The first tester on StartOS copied his server's from there, with all
// that belongs to a web page ("https://192.168.1.5:62934"), and every QR code of the setup said stratum+tcp://https://192.168.1.5…
// The ports are ours to add, so one that is typed goes, too. An IPv6 address needs its brackets in front of a port
export function hostOnly(text) {
  const t = String(text || '').replace(/\s+/g, '').replace(/^(?:[a-z][a-z0-9+.-]*:\/+|https?[:/]+)/i, '').replace(/[/?#].*$/, '').replace(/^.*@/, '');
  const six = /^\[([0-9a-f:.]+)\]?/i.exec(t) || /^((?:[0-9a-f]*:){2,}[0-9a-f.]*)$/i.exec(t);
  return six ? `[${six[1]}]` : t.replace(/:.*$/, '');
}
// while somebody is still at it: only what was pasted from a browser is cut at once, the rest when the field is left
export const whileTyped = (text) => (/:\/\//.test(text) && hostOnly(text)) || text;
