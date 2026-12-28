// Which picture LoneStrike Cash's rental card has, and what it calls things: a scene for each look, with the same five steps
// and the same numbers (steps.js). The green one has Break the Block, as LoneStrike's color themes have (block/scene.js, 3.9.55);
// until then it was a green vault. The Vault's is a vault, too, in steel and brass.
import { paintings } from '../../rental/paintings.js';
import { BLOCK_WORDS, blockOf, placeBlock } from '../../block/scene.js';
import { look } from '../look.js';
import { createFlush, flushPictures } from './flush.js';
import { createRoundVault, roundVaultPictures } from './roundvault.js';
import { createScales, scalesPictures } from './scales.js';
import { createSeals, sealPictures } from './seals.js';
import { createStorm, stormPictures } from './storm.js';

// sound: what its shares sound like (sound-box.js); place: where it stands on the card, if it fills it; title: the card's name; steps, won, prize: over its three big numbers; open: what a block says; name and fresh: the next round
const TIP = 'For this round, from the work done on it';
const SCENES = {
  cash: { sound: 'crystal', create: (o) => blockOf('cash').create(o), place: placeBlock, load: () => blockOf('cash').load(), fonts: ["700 20px 'Chakra Petch'"], words: BLOCK_WORDS },
  note: { sound: 'iron', create: createScales, pictures: scalesPictures, fonts: ["400 20px 'Abril Fatface'", "700 20px 'Old Standard TT'"], words: { title: 'Tip the Scales', steps: 'Weights off', won: 'Tipped', prize: 'On the scales', open: 'Scales tipped', name: 'Round', fresh: 'Back on the scales', tip: TIP } },
  vault: { sound: 'tumbler', create: createRoundVault, pictures: roundVaultPictures, fonts: ["500 20px 'Oswald'", "700 20px 'Josefin Sans'"], words: { title: 'Crack the Vault', steps: 'Rings in line', won: 'Cracked', prize: 'In the vault', open: 'Vault open', name: 'Vault', fresh: 'New combination', tip: 'For this vault, from the work done on it' } },
  roll: { sound: 'chips', create: createFlush, pictures: flushPictures, fonts: ["400 20px 'Limelight'", "700 20px 'Josefin Sans'"], words: { title: 'Royal Flush', steps: 'Cards turned', won: 'Hands won', prize: 'In the pot', open: 'Royal flush', name: 'Hand', fresh: 'New deal', tip: TIP } },
  jade: { sound: 'stone', create: createSeals, pictures: sealPictures, fonts: ["700 20px 'Cinzel'", "700 20px 'Philosopher'"], words: { title: 'Break the Seals', steps: 'Seals broken', won: 'Doors opened', prize: 'Behind the door', open: 'Seals broken', name: 'Door', fresh: 'New seals', tip: TIP } },
  steam: { sound: 'zap', create: createStorm, pictures: stormPictures, fonts: ["700 20px 'Chakra Petch'"], words: { title: 'Make It Rain', steps: 'Lamps lit', won: 'Storms caught', prize: 'In the storm', open: 'Lightning caught', name: 'Storm no.', fresh: 'A new storm', tip: TIP } },
};
const which = () => look() || (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'cash-steam' ? 'steam' : 'cash');      // the green one, if it is none of the others
const ready = {};
// load(): its pictures, once its lettering is here too
export function rentalLook() {
  const k = which(), S = SCENES[k];
  if (!ready[k]) { const pics = S.load || paintings(S.pictures), letters = () => Promise.all(typeof document !== 'undefined' && document.fonts ? S.fonts.map((f) => document.fonts.load(f).catch(() => null)) : []); ready[k] = { create: S.create, words: S.words, sound: S.sound, place: S.place, load: () => Promise.all([pics(), letters()]).then(([art]) => art) }; }
  return ready[k];
}
export const rentalTitle = () => SCENES[which()].words.title;
