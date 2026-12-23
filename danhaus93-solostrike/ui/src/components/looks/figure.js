// The hashrate as Greenback and The Vault write it: three figures below 100 (6.51, 65.1), and
// from there on a tenth as well. Gavin: "what if its say 100.1 or 200.52?" The rest of the app
// rounds those to 100 and 201; here the last wheel is the one that keeps turning. A hundredth
// of 200 TH/s would be nothing but the luck of the last shares.
import { fmtHr } from '../../utils.js';
export function figure(hr) {
  const [n, unit] = fmtHr(hr || 0).split(' ');
  if (n.includes('.') || Number(n) < 100) return { text: n, unit };
  const scale = { 'H/s': 1, 'KH/s': 1e3, 'MH/s': 1e6, 'GH/s': 1e9, 'TH/s': 1e12, 'PH/s': 1e15, 'EH/s': 1e18 }[unit];
  return { text: scale ? (hr / scale).toFixed(1) : n, unit };
}
