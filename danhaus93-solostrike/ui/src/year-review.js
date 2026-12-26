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

// the stats, in the order they read; wide ones take a whole row on a phone.
// 3.9.50: a year the engine's own totals tell (r.whole: 2026, whose daily records
// begin in late December) has the days since the start instead of those mined, the
// peak with the day it is known from (`day` writes that date), and how much of a
// block's work it was in place of the longest streak.
export function yearStats(r, netDiff, tt = (x) => x, day = (d) => d) {
  const pct = pctOfBlock(r.bestShare, netDiff);
  return [
    { k: 'hashes', wide: true, v: fmtHashes(r.hashes), l: tt('hashes made') },
    r.whole ? { k: 'days', v: fmtNum(r.days), l: tt('days since the start') } : { k: 'days', v: fmtNum(r.daysMined), l: tt('days mining') },
    { k: 'avg', v: fmtHr(r.avgHashrate), l: tt('average hashrate') },
    { k: 'best', wide: true, v: fmtDiff(r.bestShare), l: tt('best share') + (pct ? ` · ${pct} ${tt('of a block')}` : '') },
    { k: 'peak', v: fmtHr(r.peakHashrate), l: r.whole && r.peakFrom ? tt('peak since {date}').replace('{date}', day(r.peakFrom)) : tt('peak hashrate') },
    r.whole ? { k: 'work', v: pctOfBlock(r.hashes / 2 ** 32, netDiff) || '—', l: tt('of the work a block takes') } : { k: 'streak', v: fmtNum(r.streak), l: tt('longest streak (days)') },
    { k: 'blocks', v: fmtNum(r.blocks), l: tt('blocks found') },
    { k: 'miners', v: fmtNum(r.miners), l: tt('miners in the crew') },
  ];
}
