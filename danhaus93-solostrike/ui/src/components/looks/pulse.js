// What the Pulse card (App.jsx) draws its Strike Mesh and its Solo Strike Map with, by theme:
// the Steampunk coils and brass globe, LoneStrike Cash's Greenback and The Vault, or null for
// the cubes and the plain globe of every other theme
import { isSteam } from '../steam/calm.js';
import { createCoilDeck, whenPainted, places } from '../steam/CoilDeck.js';
import { globeSkin, globePlace, drawStand, drawLamp, drawBolt, drawAirship } from '../steam/OldGlobe.js';
import { createBankDeck, createHouseDeck, whenBankPainted, whenHousePainted } from './decks.js';
import { noteGlobe, vaultGlobe, wakeLookGlobe, worldSkin } from './globes.js';
import { isNote, isVault } from './look.js';

const STEAM = { deck: createCoilDeck, painted: whenPainted, place: globePlace, stand: drawStand, lamp: drawLamp, bolt: drawBolt, ship: drawAirship, skin: globeSkin, long: 520, most: 4, dim: 'rgba(12,5,1,0.6)' };
const look = (G, deck, painted) => ({ deck, painted, ...G, skin: (r) => { wakeLookGlobe(G); return worldSkin(r); } });
const NOTE = look(noteGlobe, createHouseDeck, whenHousePainted), VAULT = look(vaultGlobe, createBankDeck, whenBankPainted);
export const pulseArt = () => (isSteam() ? STEAM : isNote() ? NOTE : isVault() ? VAULT : null);
export const floorsOf = (n) => places(n).floors;
