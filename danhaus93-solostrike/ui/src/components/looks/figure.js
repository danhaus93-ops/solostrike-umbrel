// The hashrate where it is shown large, in every theme: two numbers after the point. Gavin: "But what if the
// hash power is 100.11?" and "2 numbers after the point.", and of the bulbs: "So if hash rate goes above 100.9 will
// steam punk add another 2 light bulbs?" It does.
// 3.9.47: but not two zeros. "hide the .00 on the hash rate until its at least .01 or greater": 973.00 GH/s, which
// is all an engine that reports three digits can say, is 973 GH/s, and 1.10 TH/s stays 1.10.
// The rest of the app keeps to three figures (6.51, 65.1, 100).
import { fmtHr } from '../../utils.js';
const UNITS = ['H/s', 'KH/s', 'MH/s', 'GH/s', 'TH/s', 'PH/s', 'EH/s'];
function exact(hr) {
  const [n, unit] = fmtHr(hr || 0).split(' ');
  let i = UNITS.indexOf(unit); if (i < 1) return { text: n, unit };
  // 999.997 TH/s is 1.00 PH/s, not 1000.00
  if (hr / 1000 ** i >= 999.995 && UNITS[i + 1]) i++;
  return { text: (hr / 1000 ** i).toFixed(2), unit: UNITS[i] };
}
// `to`: where a number that is counting up will stop. It decides about the zeros, or they would come and go on the way.
export function figure(hr, to = hr) {
  const now = exact(hr), end = to === hr ? now : exact(to);
  return end.unit === now.unit && /\.00$/.test(end.text) ? { text: now.text.replace(/\.\d\d$/, ''), unit: now.unit } : now;
}
