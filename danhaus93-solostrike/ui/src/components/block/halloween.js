// Break the Block at Halloween (3.9.55): bats fly round the block, and two spiders hang in the cavern. The other holidays give the
// block and its cavern their colors and nothing more (scene.js, THEMES), because their decorations are all over the card as it is.
// Gavin: "Yes but have bats flying around in the cave for halloween?", and of all the rest that had been put round the block: "Do we
// really need to dress up the rental cards? Maybe leave the bats and spiders for halloween? It seems like alot now or too much?"
// The pictures are the holiday look's own (holiday-sheets.js); they are there while its decorations are on.
import { SHEETS } from '../../holiday-sheets.js';

const TAU = Math.PI * 2, v = (n) => `/holiday/${n}.webp?v=${SHEETS[n].v}`;
export const haunted = (id) => id === 'halloween';
export const hauntedPictures = (id) => (haunted(id) ? { bat: v('bat'), spider: v('spider') } : {});

// each bat on a ring of its own round the block, tilted, so that it comes by in front, larger, and goes on behind
// [how wide the ring is, how high its middle, how far it goes up and down, turns a minute (- the other way), where it starts, how large]
const BATS = [[150, -92, 22, 9.5, 0, 44], [128, -48, 34, -7.4, 2.2, 35], [166, -112, 14, -11, 4.1, 29], [108, -118, 12, 13, 5.3, 23], [172, -20, 40, 6.2, 1.1, 40], [140, -76, 30, -8.6, 3.4, 26], [118, -104, 20, 10.4, 6.0, 20]];
// near: those in front of the block, or those behind it
export function drawBats(x, im, t, near) {
  if (!im) return; for (const [rx, cy, ry, turns, start, size] of BATS) {
    const a = start + (t * turns * TAU) / 60, by = Math.cos(a); if (by > 0 !== near) continue; const beat = Math.sin(t * (15 - size * 0.16) + start * 3), r = SHEETS.bat.r[beat > 0 ? 0 : 1], w = size * (1 + 0.34 * by), h = (w * r[3]) / r[2];
    x.save(); x.globalAlpha = 0.72 + 0.28 * Math.min(1, by + 1); x.translate(rx * Math.sin(a), cy + ry * Math.sin(a * 2.3 + start) + by * 15 - beat * size * 0.07); x.rotate(-0.22 * by * Math.sign(turns)); x.drawImage(im, r[0], r[1], r[2], r[3], -w / 2, -h / 2, w, h); x.restore();
  }
}
// the spiders: [how far from the middle, how far down, how large, how long it takes to go down and up again, where in that it is]
const SPIDERS = [[134, -84, 22, 13, 0], [-118, -112, 15, 17, 2.4]];
export function drawSpiders(x, im, t, view) {
  if (!im) return; const r = SHEETS.spider.r[0]; for (const [far, down, w, every, start] of SPIDERS) {
    const cx = Math.max(view.l + 24, Math.min(view.r - 26, far)), y = down + 13 * Math.sin((t * TAU) / every + start), h = (w * r[3]) / r[2]; x.strokeStyle = 'rgba(220,214,235,.5)'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(cx, view.y0); x.lineTo(cx, y - h / 2 + 2); x.stroke(); x.drawImage(im, r[0], r[1], r[2], r[3], cx - w / 2, y - h / 2, w, h);
  }
}
