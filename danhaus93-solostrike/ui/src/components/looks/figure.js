// The hashrate as Greenback and The Vault write it: always two numbers after the point. Gavin:
// "But what if the hash power is 100.11?" and "2 numbers after the point." The rest of the app
// keeps to three figures (6.51, 65.1, 100), and so does Steampunk with its bulbs.
import { fmtHr } from '../../utils.js';
const UNITS = ['H/s', 'KH/s', 'MH/s', 'GH/s', 'TH/s', 'PH/s', 'EH/s'];
export function figure(hr) {
  const [n, unit] = fmtHr(hr || 0).split(' ');
  let i = UNITS.indexOf(unit); if (i < 1) return { text: n, unit };
  // 999.997 TH/s is 1.00 PH/s, not 1000.00
  if (hr / 1000 ** i >= 999.995 && UNITS[i + 1]) i++;
  return { text: (hr / 1000 ** i).toFixed(2), unit: UNITS[i] };
}
