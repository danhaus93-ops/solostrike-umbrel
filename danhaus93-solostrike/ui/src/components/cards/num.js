// The app's numbers as the cards write them. In a language that runs from right to left
// "244 TH/s" came out as "TH/s 244": here a number and its unit are one piece, set from
// left to right wherever it stands.
import * as U from '../../utils.js';
import * as M from '../../money.js';

export const ltr = (s) => (typeof document !== 'undefined' && document.documentElement.dir === 'rtl' && s != null && s !== '' ? `\u2066${s}\u2069` : s);
export const fmtHr = (v) => ltr(U.fmtHr(v));
export const fmtDiff = (v) => ltr(U.fmtDiff(v));
export const fmtBtc = (v, d) => ltr(U.fmtBtc(v, d));
export const fmtFiat = (v, c, how) => ltr(M.fmtFiat(v, c, how));
export const fiatOf = (v, c) => ltr(M.fiatOf(v, c));
export const { priceIn } = M;
export const { fmtNum, fmtDurationMs, fmtAgoShort, fmtOddsInverse, timeAgo } = U;
// "244 TH/s" as its number and its unit
export const parts = (s) => { const t = String(s).replace(/[\u2066\u2069]/g, ''), i = t.lastIndexOf(' '); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1)]; };
