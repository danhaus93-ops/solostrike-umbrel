// Year in Review (3.9.23): the numbers the card and its picture show, from the
// API's yearReview. Kept apart from the card (components/YearReview.jsx) so
// the tests can run them.
import { fmtHr, fmtDiff, fmtNum } from './utils.js';

// shown from December 26th to January 15th (the API sends the review from Dec 15)
export function yearReviewShows(date = new Date()) {
  const m = date.getMonth(), d = date.getDate();
  return (m === 11 && d >= 26) || (m === 0 && d <= 15);
}

// 1.27e21 → "1.27 ZH": the hashes, in the units hashrate already uses
export function fmtHashes(h) {
  if (!(h > 0)) return '0';
  const u = ['', 'K', 'M', 'G', 'T', 'P', 'E', 'Z', 'Y'];
  let v = h, i = 0;
  while (v >= 1000 && i < u.length - 1) { v /= 1000; i++; }
  return `${v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : v.toFixed(0)} ${u[i]}H`;
}

// the best share as a percent of a block, short
export function pctOfBlock(best, diff) {
  if (!(best > 0) || !(diff > 0)) return null;
  const p = (best / diff) * 100;
  if (p < 0.0001) return '<0.0001%';
  return (p >= 1 ? p.toFixed(1) : p >= 0.01 ? p.toFixed(3) : p.toFixed(1 - Math.floor(Math.log10(p)))) + '%';
}

// the stats, in the order they read; wide ones take a whole row on a phone
export function yearStats(r, netDiff, tt = (x) => x) {
  const pct = pctOfBlock(r.bestShare, netDiff);
  return [
    { k: 'hashes', wide: true, v: fmtHashes(r.hashes), l: tt('hashes made') },
    { k: 'days', v: fmtNum(r.daysMined), l: tt('days mining') },
    { k: 'avg', v: fmtHr(r.avgHashrate), l: tt('average hashrate') },
    { k: 'best', wide: true, v: fmtDiff(r.bestShare), l: tt('best share') + (pct ? ` · ${pct} ${tt('of a block')}` : '') },
    { k: 'peak', v: fmtHr(r.peakHashrate), l: tt('peak hashrate') },
    { k: 'streak', v: fmtNum(r.streak), l: tt('longest streak (days)') },
    { k: 'blocks', v: fmtNum(r.blocks), l: tt('blocks found') },
    { k: 'miners', v: fmtNum(r.miners), l: tt('miners in the crew') },
  ];
}
