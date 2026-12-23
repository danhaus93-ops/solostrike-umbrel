// What the Pulse card (App.jsx) draws its Strike Mesh and its Solo Strike Map with, by theme:
// the Steampunk coils and brass globe, those of LoneStrike Cash's own looks, or null for the
// cubes and the plain globe of every other theme
import { isSteam } from '../steam/calm.js';
import { createCoilDeck, whenPainted, places } from '../steam/CoilDeck.js';
import { globeSkin, globePlace, drawStand, drawLamp, drawBolt, drawAirship } from '../steam/OldGlobe.js';
import { createBankDeck, createCasinoDeck, createHouseDeck, createRuinDeck, whenBankPainted, whenCasinoPainted, whenHousePainted, whenRuinPainted } from './decks.js';
import { jadeGlobe, noteGlobe, rollGlobe, vaultGlobe, wakeLookGlobe, worldSkin } from './globes.js';
import { look as lookId } from './look.js';

const STEAM = { deck: createCoilDeck, painted: whenPainted, place: globePlace, stand: drawStand, lamp: drawLamp, bolt: drawBolt, ship: drawAirship, skin: globeSkin, long: 520, most: 4, dim: 'rgba(12,5,1,0.6)' };
const art = (G, deck, painted) => ({ deck, painted, ...G, skin: (r) => { wakeLookGlobe(G); return worldSkin(r); } });
const LOOKS = { note: art(noteGlobe, createHouseDeck, whenHousePainted), vault: art(vaultGlobe, createBankDeck, whenBankPainted), roll: art(rollGlobe, createCasinoDeck, whenCasinoPainted), jade: art(jadeGlobe, createRuinDeck, whenRuinPainted) };
export const pulseArt = () => (isSteam() ? STEAM : LOOKS[lookId()] || null);
export const floorsOf = (n) => places(n).floors;
