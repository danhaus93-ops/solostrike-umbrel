// What the Pulse card (App.jsx) draws its Strike Mesh and its Solo Strike Map with, by theme:
// the Steampunk coils and brass globe; the globes of LoneStrike Cash's own looks, and the cubes
// every theme has made of what the look is made of (mesh.js; cube: true); or null for the cubes
// and the plain globe of every other theme
import { isSteam } from '../steam/calm.js';
import { createCoilDeck, whenPainted, places } from '../steam/CoilDeck.js';
import { globeSkin, globePlace, drawStand, drawLamp, drawBolt, drawAirship } from '../steam/OldGlobe.js';
import { createConstellationCube } from '../../constellation-cube.js';
import { jadeGlobe, noteGlobe, rollGlobe, vaultGlobe, wakeLookGlobe, worldSkin } from './globes.js';
import { look as lookId } from './look.js';
import { meshLook, whenMeshPainted } from './mesh.js';

const STEAM = { deck: createCoilDeck, painted: whenPainted, place: globePlace, stand: drawStand, lamp: drawLamp, bolt: drawBolt, ship: drawAirship, skin: globeSkin, long: 520, most: 4, dim: 'rgba(12,5,1,0.6)' };
const art = (id, G) => ({ deck: (canvas, opts) => createConstellationCube(canvas, { ...opts, look: meshLook(id) }), painted: whenMeshPainted, cube: true, ...G, skin: (r) => { wakeLookGlobe(G); return worldSkin(r); } });
const LOOKS = { note: art('note', noteGlobe), vault: art('vault', vaultGlobe), roll: art('roll', rollGlobe), jade: art('jade', jadeGlobe) };
export const pulseArt = () => (isSteam() ? STEAM : LOOKS[lookId()] || null);
export const floorsOf = (n) => places(n).floors;
