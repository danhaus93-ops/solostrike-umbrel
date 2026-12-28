// The ground of LoneStrike's rental card: seven layers, each 10x harder than the one above it, and
// a block's gold under them. Break the Block (block/scene.js) takes them as the steps of its crack, the Iron
// Mole (mole.js) digs through them. No React in here. Until 3.9.54 the drill of "Strike Gold" was here, too;
// Gavin, Dec 27: "I think we should completely remove the drill".
import { TAU, clamp, MARK_D, oneDecimal, FD, FM } from '../rental/draw.js';

export const LAYER_COUNT = 7;

// The rock starts at a round number seven tenfolds or a little more above the
// gold: at 10 M while a block takes 100 T to 1,000 T
export const surfaceOf = (net) => (net > 0 ? Math.pow(10, Math.floor(Math.log10(net) + 1e-9) - LAYER_COUNT) : 0);
// How deep a share gets: 0 at the surface (or not even that), 1 at the gold
export function depthOf(sd, net) {
  const s = surfaceOf(net);
  return sd > 0 && s > 0 ? clamp(Math.log10(sd / s) / Math.log10(net / s), 0, 1) : 0;
}
// How hard a share must be to get through layer i (0 is the top one)
export const layerAt = (i, net) => surfaceOf(net) * Math.pow(10, i + 1);
export function layersDown(sd, net) {
  let n = 0;
  if (sd > 0 && net > 0) for (let i = 0; i < LAYER_COUNT; i++) if (sd >= layerAt(i, net) * 0.999999) n++;
  return n;
}
// How many got through each layer, from the API's count for every tenfold
// ({ 9: 53 }: 53 of 1 G to 10 G)
export function throughLayers(deep, net) {
  return Array.from({ length: LAYER_COUNT }, (_, i) => {
    const from = Math.round(Math.log10(layerAt(i, net) || 1));
    let n = 0;
    if (net > 0) for (const [k, c] of Object.entries(deep || {})) if (Number(k) >= from) n += c;
    return n;
  });
}
// "2,766", "39K", "1.7M": how many times harder the block is than the best share
export function timesToGo(n) {
  if (n >= 999500) return (n / 1e6).toFixed(n >= 9.95e6 ? 0 : 1) + 'M';
  if (n >= 9999.5) return Math.round(n / 1e3) + 'K';
  return n >= 9.95 ? Math.round(n).toLocaleString('en-US') : n.toFixed(1);
}

// "BLOCK 134.7 T" in the mouth of the cave, under the shaft: how hard a share must be to be the
// block (3.9.49; Gavin: "The rental card doesn't show the difficulty needed to hit/solve a block!").
// Where it goes in the room the numbers leave under the roof; draw(frame) draws it, in the scene's own frame.
export function goalPlate(x, view, word, net) {
  const { CY, under, px } = view, f1 = Math.max(12, 10.2 * px), f2 = Math.max(9.4, 8.2 * px), says = oneDecimal(net, true), h = f1 * 1.5, pad = 9, gap = f2 * 0.62;
  x.save(); x.font = `600 ${f2}px ${FD}`; const w2 = x.measureText(word).width; x.font = `700 ${f1}px ${FM}`; const w1 = x.measureText(says).width; x.restore();
  const w = w1 + w2 + gap + pad * 2, top = CY + Math.min((under - h) / 2, 12, under - h - 4), l = SX - w / 2;
  return { top, draw(frame) {
    x.save(); frame({ x: l, y: top, w, h }); x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = `600 ${f2}px ${FD}`; x.fillStyle = '#F3E3CC'; x.fillText(word, l + pad, top + h * 0.53);
    x.font = `700 ${f1}px ${FM}`; x.fillStyle = '#FFC94D'; x.fillText(says, l + pad + w2 + gap, top + h * 0.53); x.restore();
  } };
}

// How a block plays out, in seconds after its share landed
export const STRIKE = { drive: 0.1, hit: 0.78, gush: 1.08, title: 2.2, fade: 7.3, move: 8.3, moved: 9.8, end: 10.2 };

const SX = 369 / 2;                                      // the shaft: the middle of one stretch of ground

let bitcoin = null;                                      // the Bitcoin sign, centered on 0,0 in a box 1 high
const sign = () => { if (!bitcoin) { bitcoin = new Path2D(); bitcoin.addPath(new Path2D(MARK_D), new DOMMatrix().scale(1 / 1879, -1 / 1879).translate(-856, -699)); } return bitcoin; };
// one coin, from the front, in a square of 64: a milled disc with the sign struck into it
export const coinArt = (x) => {
  let gr = x.createLinearGradient(8, 4, 56, 60);
  gr.addColorStop(0, '#fff6cf'); gr.addColorStop(0.28, '#ffd257'); gr.addColorStop(0.55, '#f5a623'); gr.addColorStop(0.8, '#c9730d'); gr.addColorStop(1, '#ffcf6a');
  x.beginPath(); x.arc(32, 32, 30.5, 0, TAU); x.fillStyle = gr; x.fill();
  x.strokeStyle = 'rgba(120,62,6,.55)'; x.lineWidth = 1;
  for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU; x.beginPath(); x.moveTo(32 + Math.cos(a) * 28.4, 32 + Math.sin(a) * 28.4); x.lineTo(32 + Math.cos(a) * 30.4, 32 + Math.sin(a) * 30.4); x.stroke(); }
  gr = x.createLinearGradient(50, 56, 14, 8); gr.addColorStop(0, '#ffe08a'); gr.addColorStop(0.45, '#f7b23a'); gr.addColorStop(1, '#d9820f');
  x.beginPath(); x.arc(32, 32, 25.6, 0, TAU); x.fillStyle = gr; x.fill(); x.strokeStyle = 'rgba(122,62,4,.6)'; x.lineWidth = 1.1; x.stroke();
  x.save(); x.translate(32, 32); x.rotate(0.22);
  for (const [dx, dy, c] of [[1.1, 1.4, 'rgba(110,52,2,.75)'], [-0.9, -1, 'rgba(255,247,214,.95)'], [0, 0, '#ffdc82']]) { x.save(); x.translate(dx, dy); x.scale(37, 37); x.fillStyle = c; x.fill(sign()); x.restore(); }
  x.restore();
  x.beginPath(); x.ellipse(22, 17, 13, 5.4, -0.7, 0, TAU); x.fillStyle = 'rgba(255,255,255,.34)'; x.fill();
};
