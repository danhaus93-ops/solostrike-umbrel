// Which picture the rental card has, and what it calls things. Crack the Vault belongs to
// Steampunk and to LoneStrike Cash's own green look; each of the four others has a scene of
// its own, with the same five steps and the same numbers (steps.js).
import { paintings } from '../../rental/paintings.js';
import { look } from '../look.js';
import { createFlush, flushPictures } from './flush.js';
import { createPrint, printPictures } from './print.js';
import { createSafe, safePictures } from './safe.js';
import { createSeals, sealPictures } from './seals.js';
import { createSteam, steamPictures, steamWords } from './steam.js';

// title: the card's name; steps, won, prize: over its three big numbers; open: what a block says; name and fresh: the next round
export const VAULT_WORDS = { title: 'Crack the Vault', steps: 'Locks open', won: 'Cracked', prize: 'In the vault', open: 'Vault open', name: 'Vault', fresh: 'New combination', tip: 'For this vault, from the work done on it' };
const TIP = 'For this round, from the work done on it';
const SCENES = {
  note: { create: createPrint, pictures: printPictures, fonts: ["400 20px 'Abril Fatface'", "700 20px 'Old Standard TT'", "400 20px 'Old Standard TT'", "700 20px 'Courier Prime'"], words: { title: 'Print the Note', steps: 'Plates printed', won: 'Notes printed', prize: 'On the note', open: 'Note printed', name: 'Note', fresh: 'New sheet', tip: TIP } },
  vault: { create: createSafe, pictures: safePictures, fonts: ["500 20px 'Oswald'", "700 20px 'Josefin Sans'"], words: { title: 'Crack the Safe', steps: 'Rings in line', won: 'Cracked', prize: 'In the safe', open: 'Safe open', name: 'Safe no.', fresh: 'New combination', tip: TIP } },
  roll: { create: createFlush, pictures: flushPictures, fonts: ["400 20px 'Limelight'", "700 20px 'Josefin Sans'"], words: { title: 'Royal Flush', steps: 'Cards turned', won: 'Hands won', prize: 'In the pot', open: 'Royal flush', name: 'Hand', fresh: 'New deal', tip: TIP } },
  jade: { create: createSeals, pictures: sealPictures, fonts: ["700 20px 'Cinzel'", "700 20px 'Philosopher'"], words: { title: 'Break the Seals', steps: 'Seals broken', won: 'Doors opened', prize: 'Behind the door', open: 'Seals broken', name: 'Door', fresh: 'New seals', tip: TIP } },
};
// Full Steam, a boiler in the vault's place in Steampunk: only tried out so far, on the preview page, which asks for it
SCENES.steam = { create: createSteam, pictures: steamPictures, fonts: ["700 20px 'Chakra Petch'"], words: steamWords };
const which = () => look() || (typeof window !== 'undefined' && window.__LS_BOILER && typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'cash-steam' ? 'steam' : '');
const ready = {};
// null in every theme that has the vault; load(): its pictures, once its lettering is here too
export function rentalLook() {
  const k = which(), S = SCENES[k]; if (!S) return null;
  if (!ready[k]) { const pics = paintings(S.pictures), letters = () => Promise.all(typeof document !== 'undefined' && document.fonts ? S.fonts.map((f) => document.fonts.load(f).catch(() => null)) : []); ready[k] = { create: S.create, words: S.words, load: () => Promise.all([pics(), letters()]).then(([art]) => art) }; }
  return ready[k];
}
export const rentalTitle = () => (SCENES[which()] || { words: VAULT_WORDS }).words.title;
