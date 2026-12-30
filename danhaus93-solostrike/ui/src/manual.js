// Where the manual is, and which edition a device gets (3.9.62). Gavin: "add a down load link in the apps", and then: "Can we make
// the manual button open the phone version when it is tapped on a phone or tablet? And the pc version open on pc when clicked?"
//
// Two editions of the same text: one column with big words for a phone or a tablet, Letter pages for a computer and for printing.
// They lie on LoneStrike's own page at GitHub, which hands a PDF out to be read at once (a file of a release is only downloaded),
// under links that never change, so a newer manual needs no new version of the app.
const AT = 'https://danhaus93-ops.github.io/solostrike-umbrel/';
export const manualUrl = (cash, handheld) => `${AT}LoneStrike${cash ? '-Cash' : ''}-Manual${handheld ? '-Phone' : ''}.pdf`;

// A phone or a tablet, whatever its size: the finger comes first there. On a laptop with a touch screen the mouse does. An iPad
// calls itself a Mac, and with a keyboard case it can have a pointer of its own.
export function isHandheld(w = typeof window === 'undefined' ? null : window) {
  if (!w) return false;
  const n = w.navigator || {};
  return /iPhone|iPad|iPod|Android/i.test(n.userAgent || '') || (n.platform === 'MacIntel' && n.maxTouchPoints > 1)
    || !!(w.matchMedia && w.matchMedia('(pointer:coarse)').matches);
}
