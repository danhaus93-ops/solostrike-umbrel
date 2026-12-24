// Colours for a list of names (the pools on Claim Jumpers and in the computer's ledger) out of
// what each look is made of: the inks of a banknote, the metals of a vault, the chips of a
// casino, the stones of a temple. The first is the look's own; null in every other theme.
import { look } from './look.js';

const TONES = {
  note: ['#164a35', '#b0761a', '#a5341f', '#3f7489', '#7d9a86'],
  vault: ['#6fe3ab', '#dcb25a', '#86a9b8', '#c98455', '#8d9a93'],
  roll: ['#f0cf86', '#2fa56b', '#cf4a50', '#f4ecd8', '#8b9a8c'],
  jade: ['#7fe89f', '#e9bf63', '#d98257', '#5fc4c0', '#9aa892'],
};
export const tones = () => TONES[look()] || null;

// a name keeps the colour it was first given; the sixth and later ones get them again, paler
const given = new Map();
export function toneOf(name) {
  const T = tones(), key = String(name || '').toLowerCase().slice(0, 12);
  if (!T) return null;
  if (!given.has(key)) given.set(key, given.size);
  const n = given.get(key), c = T[n % T.length];
  return n < T.length ? c : `color-mix(in srgb, ${c} 55%, var(--bg-raised))`;
}
