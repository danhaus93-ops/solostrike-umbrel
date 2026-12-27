// Which picture the rental card has, and what it calls things. The green vault (vault/scene.js)
// belongs to LoneStrike Cash's own look and the holidays; Steampunk and the four others each have a
// scene of their own, with the same five steps and the same numbers (steps.js). The Vault's is a
// vault too, in steel and brass, and has the same name.
import { paintings } from '../../rental/paintings.js';
import { look } from '../look.js';
import { createFlush, flushPictures } from './flush.js';
import { createRoundVault, roundVaultPictures } from './roundvault.js';
import { createScales, scalesPictures } from './scales.js';
import { createSeals, sealPictures } from './seals.js';
import { createStorm, stormPictures } from './storm.js';

// sound: what its shares sound like (sound-box.js); title: the card's name; steps, won, prize: over its three big numbers; open: what a block says; name and fresh: the next round
export const VAULT_WORDS = { title: 'Crack the Vault', steps: 'Locks open', won: 'Cracked', prize: 'In the vault', open: 'Vault open', name: 'Vault', fresh: 'New combination', tip: 'For this vault, from the work done on it' };
const TIP = 'For this round, from the work done on it';
const SCENES = {
  note: { sound: 'iron', create: createScales, pictures: scalesPictures, fonts: ["400 20px 'Abril Fatface'", "700 20px 'Old Standard TT'"], words: { title: 'Tip the Scales', steps: 'Weights off', won: 'Tipped', prize: 'On the scales', open: 'Scales tipped', name: 'Round', fresh: 'Back on the scales', tip: TIP } },
  vault: { sound: 'tumbler', create: createRoundVault, pictures: roundVaultPictures, fonts: ["500 20px 'Oswald'", "700 20px 'Josefin Sans'"], words: { title: 'Crack the Vault', steps: 'Rings in line', won: 'Cracked', prize: 'In the vault', open: 'Vault open', name: 'Vault', fresh: 'New combination', tip: VAULT_WORDS.tip } },
  roll: { sound: 'chips', create: createFlush, pictures: flushPictures, fonts: ["400 20px 'Limelight'", "700 20px 'Josefin Sans'"], words: { title: 'Royal Flush', steps: 'Cards turned', won: 'Hands won', prize: 'In the pot', open: 'Royal flush', name: 'Hand', fresh: 'New deal', tip: TIP } },
  jade: { sound: 'stone', create: createSeals, pictures: sealPictures, fonts: ["700 20px 'Cinzel'", "700 20px 'Philosopher'"], words: { title: 'Break the Seals', steps: 'Seals broken', won: 'Doors opened', prize: 'Behind the door', open: 'Seals broken', name: 'Door', fresh: 'New seals', tip: TIP } },
  steam: { sound: 'zap', create: createStorm, pictures: stormPictures, fonts: ["700 20px 'Chakra Petch'"], words: { title: 'Make It Rain', steps: 'Lamps lit', won: 'Storms caught', prize: 'In the storm', open: 'Lightning caught', name: 'Storm no.', fresh: 'A new storm', tip: TIP } },
};
const which = () => look() || (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'cash-steam' ? 'steam' : '');
const ready = {};
// null in every theme that has the vault; load(): its pictures, once its lettering is here too
export function rentalLook() {
  const k = which(), S = SCENES[k]; if (!S) return null;
  if (!ready[k]) { const pics = paintings(S.pictures), letters = () => Promise.all(typeof document !== 'undefined' && document.fonts ? S.fonts.map((f) => document.fonts.load(f).catch(() => null)) : []); ready[k] = { create: S.create, words: S.words, sound: S.sound, load: () => Promise.all([pics(), letters()]).then(([art]) => art) }; }
  return ready[k];
}
export const rentalTitle = () => (SCENES[which()] || { words: VAULT_WORDS }).words.title;
