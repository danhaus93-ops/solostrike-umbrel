// The hashrate where it is shown large, in Steampunk's bulbs and in Greenback, The Vault, High Roller and Jade Temple:
// always two numbers after the point. Gavin: "But what if the hash power is 100.11?" and "2 numbers after the point.",
// and of the bulbs: "So if hash rate goes above 100.9 will steam punk add another 2 light bulbs?" It does.
// The rest of the app keeps to three figures (6.51, 65.1, 100).
import { fmtHr } from '../../utils.js';
const UNITS = ['H/s', 'KH/s', 'MH/s', 'GH/s', 'TH/s', 'PH/s', 'EH/s'];
export function figure(hr) {
  const [n, unit] = fmtHr(hr || 0).split(' ');
  let i = UNITS.indexOf(unit); if (i < 1) return { text: n, unit };
  // 999.997 TH/s is 1.00 PH/s, not 1000.00
  if (hr / 1000 ** i >= 999.995 && UNITS[i + 1]) i++;
  return { text: (hr / 1000 ** i).toFixed(2), unit: UNITS[i] };
}
