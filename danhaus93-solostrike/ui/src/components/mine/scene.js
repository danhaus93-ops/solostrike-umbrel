// The gold mine on LoneStrike's "Strike Gold" card (3.9.32): the scene, drawn on
// a canvas. No React in here; MineCard.jsx feeds it.
//
// A drilling rig over a cut-away of the ground. Every rock layer is 10x harder
// than the one above it, and every share a rental sends is a shot down the
// shaft, as deep as it was hard; the bit sits at the best one. The block is the
// gold at the bottom. Hit it, and it blows out of the top of the rig. Then the
// ground moves on and the drill starts a new shaft, because the rental is still
// running and the next block is a new one. A bar of gold stays beside the rig
// for every block this rental has found.
//
// All of it is painted, from Gavin's pictures (public/mine/): the rig and the gold
// (3.9.32), the rock, the desert behind and the drill, which turns (3.9.55, drill.js).
// At Christmas the rig wears lights and a star, the pipe is a candy cane and it snows.
import { TAU, clamp, mix, EASE, rng, rgba, MARK_D, rr, glow, tween, at, go, moving, shortDiff, oneDecimal, FD, FM } from '../rental/draw.js';
import { createDrill } from './drill.js';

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

const CYAN = [0, 255, 209], AMBER = [245, 166, 35], GOLD = [255, 209, 92], RED = [255, 59, 59], GREEN = [43, 227, 107];
const W = 369, SX = W / 2;                               // one stretch of ground, and the shaft in the middle of it
// public/mine/rock.webp, in its own pixels: where the sand begins under the grass, where that and each
// of the seven layers ends, the middle of the cave's roof, and all of it
const ROCK = { sand: 38.7, ends: [71.4, 127.7, 182.1, 240.1, 294.3, 348, 407.8, 461.9], roof: 493.4, h: 530, thick: 56 };
// public/mine/sky.webp: where the rig stands in it, the mesas' own part of it, the sun; snow.webp lies on it from the mesas down
const SKY = { ground: 600, mesas: 470, h: 640, sun: 925 };
export const ART = { rock: ROCK, sky: SKY };
const ABOVE = -0.045;                                    // where the bit waits for the first share

let bitcoin = null;                                      // the Bitcoin sign, centered on 0,0 in a box 1 high
const sign = () => { if (!bitcoin) { bitcoin = new Path2D(); bitcoin.addPath(new Path2D(MARK_D), new DOMMatrix().scale(1 / 1879, -1 / 1879).translate(-856, -699)); } return bitcoin; };

export function createMine(options = {}) {
  const text = { deep: 'SHARES THIS DEEP', togo: '{n}× to go', block: 'BLOCK', strike: 'GOLD STRIKE!', ...(options.text || {}) };
  let calm = !!options.calm;                             // reduced motion: nothing turns, falls or slides
  let look = { xmas: false, snow: 1 }, active = true;    // active: shares keep coming
  let view = null, art = null, parts = null; const drill = createDrill(); let dig = null;
  let net = 0, best = 0, found = 0, waiting = 0, turned = false;   // turned: this stretch of ground is the mirror image
  const depth = tween(ABOVE), bars = tween(0);
  const runs = [], queue = []; let live = false;      // live: the pool's own count has each share already before it is seen (3.9.54)
  let strike = null, steps = [], dirty = true, stale = true;
  let counts = Array(LAYER_COUNT).fill(0), later = null, labelled = '', shot = 0, veil = null;
  const dice = rng(1897);

  // ---- where things are ----------------------------------------------------------
  // css: { w, h } of the canvas. box, in CSS pixels: ground (how wide one stretch of
  // ground is), sy (the surface), cy (the cave's roof), top (how high the rig may
  // reach), dim ({ down: y, right: x }, either or both: where the numbers lie on it),
  // labels: false leaves out the layers' own, words: { x, y, k } where a strike says so
  function resize({ w, h, dpr = 1, box }) {
    const s = box.ground / W, u = (v) => v / s;
    const v = { w, h, dpr, s, W0: u(w), H: u(h), SY: u(box.sy), CY: u(box.cy), labels: box.labels !== false, dim: box.dim || null, under: u(box.under || 0), px: 1 / s };
    v.RW = Math.min((v.SY + 3 - u(box.top)) / 1.134, box.rig ? u(box.rig) : 1e9); v.TOP = v.SY + 3 - v.RW * 1.134;
    v.DRILL = clamp((v.CY - v.SY) * 0.235, 26, 42); v.HW = v.DRILL / 2 + 2.6;      // how wide the bit is, and half the shaft
    v.words = { x: u(box.words.x), y: u(box.words.y), k: box.words.k / s };
    const old = view;
    if (old && parts && ['w', 'h', 'dpr', 'labels'].every((k) => old[k] === v[k]) && ['s', 'SY', 'CY', 'RW'].every((k) => Math.abs(old[k] - v[k]) < 0.01)
      && JSON.stringify([old.dim, old.words]) === JSON.stringify([v.dim, v.words])) return;
    view = v; paint();
  }
  const span = () => (net > 0 ? Math.log10(net / surfaceOf(net)) : 7.13);
  const yOf = (f) => view.SY + 7 + f * (view.CY - view.SY - 7);
  const edge = (i) => yOf(Math.min((i + 1) / span(), 1));                 // the bottom of layer i

  // a picture of part of the scene, drawn once
  function layer(x0, y0, w, h, draw, k = view.dpr * view.s) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h * k));
    const x = c.getContext('2d'); x.scale(k, k); x.translate(-x0, -y0); draw(x);
    return { c, x0, y0, w: c.width / k, h: c.height / k };
  }
  const put = (x, L) => x.drawImage(L.c, L.x0, L.y0, L.w, L.h);
  // a wavy line that is the same every time
  const wave = (() => { const g = rng(77), P = Array.from({ length: 512 }, () => g()); return (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return mix(P[i & 511], P[(i + 1) & 511], u); }; })();
  const surface = () => view.SY + 0.8;
  const signSide = (y) => (y < edge(0) + 8 ? -1 : 1);     // which side of the shaft the best one's sign is on: near the top the right side has the counts' heading

  // the northern lights at Christmas, over the sky and down to y
  function lightsOf(x, f, down) {
    x.save(); x.beginPath(); x.rect(0, 0, view.W0, down); x.clip();
    for (const [l, w, c, a] of [[-20, 120, GREEN, 0.20], [70, 90, RED, 0.17], [150, 130, GREEN, 0.22], [255, 100, RED, 0.17], [330, 120, GREEN, 0.18], [440, 110, RED, 0.15], [540, 140, GREEN, 0.17], [680, 110, RED, 0.14]]) {   // the northern lights
      if (l > view.W0) continue;
      x.save(); x.globalCompositeOperation = 'lighter';
      for (let q = 0; q < w; q += 1.5) {                 // in thin rays, each as high and as bright as it happens to be
        const y0 = (6 + 22 * wave(q * 0.045 + l)) * f, y1 = (78 + 26 * wave(q * 0.05 + l + 40)) * f, b = a * Math.sin((q / w) * Math.PI) * (0.55 + 0.75 * wave(q * 0.32 + l * 3));
        const cv = x.createLinearGradient(0, y0, 0, y1); cv.addColorStop(0, rgba(c, 0)); cv.addColorStop(0.62, rgba(c, b)); cv.addColorStop(1, rgba(c, 0)); x.fillStyle = cv; x.fillRect(l + q, y0, 1.6, y1 - y0);
      }
      x.restore();
    }
    x.restore();
  }

  // ---- drawing, once per size ----------------------------------------------------
  function paint() {
    if (!view) return;
    const { W0, H, SY, CY, RW, TOP } = view, k = view.dpr * view.s;
    // one coin, from the front: a milled disc with the sign struck into it
    const coin = layer(0, 0, 64, 64, (x) => {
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
    }, Math.min(k * 1.5, 3));

    // the sky: the sun has just gone behind the mesas
    const sky = layer(0, 0, W0, SY + 9, (x) => {
      const f = clamp(SY / 186, 0.45, 1.15), A = art && art.sky;
      if (A) {
        // the painting as wide as it takes, the sun to the right of the rig; past its end it goes on as its own mirror image.
        // The mesas keep their shape; the sky over them gets the height there is
        const u = Math.min(3.1, A.width / W0), off = clamp(SKY.sun - 285 * u, 0, A.width * 0.5), low = (SKY.ground - SKY.mesas) / u, high = Math.max(SY - low, 1), from = Math.max(0, SKY.mesas - high * u * 2.2), w = A.width / u;
        const across = (draw) => { for (let i = 0; i * w - off / u < W0; i++) { x.save(); x.translate(i * w - off / u, 0); if (i % 2) { x.translate(w, 0); x.scale(-1, 1); } draw(); x.restore(); } };
        x.imageSmoothingQuality = 'high';
        across(() => { x.drawImage(A, 0, from, A.width, SKY.mesas - from, 0, 0, w, high + 0.4); x.drawImage(A, 0, SKY.mesas, A.width, SKY.h - SKY.mesas, 0, high, w, (SKY.h - SKY.mesas) / u); });
        if (look.xmas) { lightsOf(x, f, SY - 104 / u); if (art.snow) across(() => x.drawImage(art.snow, 0, high, w, (SKY.h - SKY.mesas) / u)); }
      } else {
        const gr = x.createLinearGradient(0, 0, 0, SY + 6);
        gr.addColorStop(0, '#0a0a10'); gr.addColorStop(0.36, '#1d1218'); gr.addColorStop(0.62, '#5a2714'); gr.addColorStop(0.84, '#c9641a'); gr.addColorStop(1, '#ffbe62');
        x.fillStyle = gr; x.fillRect(0, 0, W0, SY + 9); if (look.xmas) lightsOf(x, f, SY);
      }
    });

    // one stretch of ground with the cave under it, from just over the grass down
    const land = layer(0, SY - 17, W, H - SY + 17, (x) => {
      const deep = H - CY > 90, gy = deep ? CY + 44 : H - 4;
      let gr = x.createRadialGradient(SX, gy, 6, SX, gy, deep ? 230 : 190);
      gr.addColorStop(0, '#fffbe6'); gr.addColorStop(0.2, '#ffe08a'); gr.addColorStop(0.46, '#e2941c'); gr.addColorStop(0.75, '#6d3606'); gr.addColorStop(1, '#241003');
      x.fillStyle = gr; x.fillRect(0, CY - 8, W, H - CY + 8);
      if (art && art.heap) {
        const heap = (cx, top, w, turn, tint) => {
          const h = (w * art.heap.height) / art.heap.width;
          const c = layer(0, 0, w, h, (y) => {
            y.save(); if (turn) { y.translate(w, 0); y.scale(-1, 1); } y.imageSmoothingQuality = 'high'; y.drawImage(art.heap, 0, 0, w, h); y.restore();
            y.globalCompositeOperation = 'source-atop'; const q = y.createLinearGradient(0, 0, 0, h); q.addColorStop(0, `rgba(255,186,64,${tint * 0.35})`); q.addColorStop(1, `rgba(150,62,0,${tint})`); y.fillStyle = q; y.fillRect(0, 0, w, h);
          });
          x.drawImage(c.c, cx - w / 2, top, w, h);
        };
        heap(SX - 151, CY + 21, 262, true, 0.42); heap(SX + 153, CY + 22, 262, false, 0.42);
        gr = x.createRadialGradient(SX, CY + 48, 10, SX, CY + 44, 150); gr.addColorStop(0, 'rgba(255,226,140,.75)'); gr.addColorStop(1, 'rgba(255,180,70,0)'); x.fillStyle = gr; x.fillRect(0, CY - 8, W, H - CY + 8);
        heap(SX - 1, CY + 5, 352, false, 0.3);
        for (let i = 0, y = CY + 62; y < H; i++, y += 33) {     // heap in front of heap, down to the bottom of the card
          if (i % 2) heap(SX + (i % 4 === 1 ? 22 : -26), y, 400, i % 4 === 1, 0.4); else { heap(SX - 142, y, 330, i % 4 === 0, 0.44); heap(SX + 146, y + 5, 330, i % 4 !== 0, 0.44); }
        }
      }
      if (art && art.rock) {
        // the painted rock, stretched layer by layer to where each one ends now; where the layers are thick, less of its width, so that its stones keep their shape
        const A = art.rock, thick = (CY - SY - 7) / span(), c = clamp((ROCK.thick * 1.2 * W) / (A.width * Math.max(thick, 1)), 0.62, 1), q = A.width * c, l = (A.width - q) / 2, r = W / q;
        const from = [0, ROCK.sand, ...ROCK.ends, ROCK.roof, ROCK.h], to = [SY - ROCK.sand * r, SY, SY + 7];
        for (let i = 0; i < LAYER_COUNT; i++) to.push(edge(i));
        to.push(CY, CY + (ROCK.h - ROCK.roof) * r); x.imageSmoothingQuality = 'high';
        for (let i = 0; i + 1 < from.length; i++) { const h = to[i + 1] - to[i]; if (h > 0.05) x.drawImage(A, l, from[i], q, from[i + 1] - from[i], 0, to[i], W, h + (i + 2 < from.length ? 0.4 : 0)); }
      } else {
        const flat = ['#5c3c22', '#8a3e20', '#ac703a', '#684c2e', '#423432', '#584c4a', '#282022'];
        for (let i = 0; i < LAYER_COUNT; i++) { const t = i ? edge(i - 1) : SY; x.fillStyle = flat[i]; x.fillRect(0, t, W, edge(i) - t + 0.5); }
      }
      if (look.xmas) {                                     // snow on the desert
        x.beginPath(); x.moveTo(0, SY + 3.4); for (let px = 0; px <= W; px += 3) x.lineTo(px, SY - 1.7 - 2.6 * wave(px * 0.11 + 9) * Math.sin((px / W) * Math.PI));
        for (let px = W; px >= 0; px -= 3) x.lineTo(px, SY + 1.8 + 2.4 * wave(px * 0.2 + 60));
        x.closePath(); gr = x.createLinearGradient(0, SY - 5, 0, SY + 5); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#b9cbe6'); x.fillStyle = gr; x.fill();
      }
    });

    // the rig: its feet on the ground, light in its windows
    const kr = RW / 560, l = SX - RW / 2;
    const rig = layer(l - 8, TOP - 12, RW + 16, RW * 1.134 + 18, (x) => {
      if (!art || !art.rig) return;
      x.save(); x.globalAlpha = 0.5; x.fillStyle = '#0a0502'; for (const f of [65, 190, 371, 497]) { x.beginPath(); x.ellipse(l + f * kr, SY + 2.6, 5.4, 1.7, 0, 0, TAU); x.fill(); } x.restore();
      x.imageSmoothingQuality = 'high'; x.drawImage(art.rig, l, TOP, RW, RW * art.rig.height / art.rig.width);
      x.save(); x.globalCompositeOperation = 'lighter'; glow(x, l + 434 * kr, TOP + 487 * kr, 64 * kr, [255, 170, 60], 0.5); glow(x, l + 479 * kr, TOP + 487 * kr, 48 * kr, [255, 170, 60], 0.32); x.restore();
      if (look.xmas) {                                     // snow where it would lie
        x.lineCap = 'round'; x.lineJoin = 'round';
        for (const [w, c] of [[9, '#aebfd8'], [7, '#ffffff']]) for (const line of [[230, 11, 328, 11], [205, 204, 355, 204], [376, 430, 520, 451], [80, 436, 113, 428, 146, 436], [10, 509, 243, 509], [318, 509, 396, 509], [422, 509, 549, 509]]) {
          x.beginPath(); for (let i = 0; i < line.length; i += 2) x.lineTo(l + line[i] * kr, TOP + (line[i + 1] + (w === 9 ? 1.6 : 0)) * kr); x.strokeStyle = c; x.lineWidth = w * kr; x.stroke();
        }
      }
    });
    // what the shares have done to the shaft's walls
    const HW = view.HW, scars = layer(SX - HW - 26, SY, (HW + 26) * 2, CY - SY + 6, () => {});
    // the shaft, all of it: broken walls, and the same rock behind it in the dark. A frame shows it as deep as the bit is
    const shaft = layer(SX - HW - 4, SY - 3, HW * 2 + 8, CY - SY + 16, (x) => {
      const end = CY + 13, wall = (side, y) => SX + side * (HW + 2.6 * (wave(y * 0.3 + (side > 0 ? 11 : 140)) - 0.5) + 1.1 * (wave(y * 1.1 + (side > 0 ? 300 : 50)) - 0.5));
      const outline = () => { x.beginPath(); for (let y = SY - 0.4; y <= end; y += 1.5) x.lineTo(wall(-1, y), y); for (let y = end; y >= SY - 0.4; y -= 1.5) x.lineTo(wall(1, y), y); x.closePath(); };
      x.save(); outline(); x.clip(); x.fillStyle = '#160a06'; x.fillRect(SX - HW - 4, SY - 3, HW * 2 + 8, end - SY + 3); put(x, land); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#a08478'; x.fillRect(SX - HW - 4, SY - 3, HW * 2 + 8, end - SY + 3); x.globalCompositeOperation = 'source-over';
      const g = x.createLinearGradient(SX - HW, 0, SX + HW, 0); g.addColorStop(0, 'rgba(10,4,3,.86)'); g.addColorStop(0.26, 'rgba(10,4,3,.42)'); g.addColorStop(0.64, 'rgba(10,4,3,.30)'); g.addColorStop(1, 'rgba(10,4,3,.74)'); x.fillStyle = g; x.fillRect(SX - HW - 4, SY - 3, HW * 2 + 8, end - SY + 3); x.restore();
      outline(); x.strokeStyle = 'rgba(18,8,5,.95)'; x.lineWidth = 1.5; x.stroke();
      x.beginPath(); for (let y = SY; y <= end; y += 1.5) x.lineTo(wall(1, y) + 1.1, y); x.strokeStyle = 'rgba(255,206,140,.30)'; x.lineWidth = 0.8; x.stroke();
    });
    drill.fit(art && art.drill, view.DRILL, k);
    // one bar of gold, end on
    const bar = layer(0, 0, 17, 9, (x) => {
      x.fillStyle = 'rgba(0,0,0,.4)'; rr(x, 0.6, 6.6, 15.8, 2.2, 1); x.fill();
      x.beginPath(); x.moveTo(3, 0.6); x.lineTo(14, 0.6); x.lineTo(13, 3); x.lineTo(4, 3); x.closePath(); x.fillStyle = '#fff0b0'; x.fill();
      const gr = x.createLinearGradient(0, 3, 0, 8); gr.addColorStop(0, '#ffd257'); gr.addColorStop(0.5, '#f0a01e'); gr.addColorStop(1, '#a45a08');
      x.beginPath(); x.moveTo(4, 3); x.lineTo(13, 3); x.lineTo(15.4, 8); x.lineTo(1.6, 8); x.closePath(); x.fillStyle = gr; x.fill(); x.strokeStyle = 'rgba(80,38,0,.55)'; x.lineWidth = 0.5; x.stroke();
      x.beginPath(); x.moveTo(3, 0.6); x.lineTo(1.6, 8); x.lineTo(4, 3); x.closePath(); x.fillStyle = '#c47a16'; x.fill();
      x.save(); x.translate(8.5, 5.5); x.scale(3.4, 3.4); x.fillStyle = 'rgba(110,52,2,.7)'; x.fill(sign()); x.restore();
    }, Math.min(k * 1.5, 6));
    parts = { coin, sky, land, rig, scars, shaft, bar, base: null, labels: null };
    for (const m of marks) scar(m);
    stale = true; labelled = ''; dirty = true;
  }

  // How dark it is behind the numbers at a point, 0 to 1 (in CSS pixels): below
  // dim.down, right of dim.right, or whichever of the two is darker there
  function shade(px, py) {
    const d = view.dim, z = Math.max(view.s, 0.7); if (!d) return 0;
    const on = (v, a, b) => (v <= 0 ? 0 : v < a ? (0.3 * v) / a : v < b ? 0.3 + (0.67 * (v - a)) / (b - a) : Math.min(0.97 + (v - b) / 1000, 1));
    const down = d.down != null ? on(py - d.down, 12 * z, 30 * z) : 0;
    return d.right != null ? Math.max(down, on(px - d.right, 28 * z, 58 * z) * (d.much || 1)) : down;
  }
  const clearOf = (px, py) => 1 - 0.7 * shade(px * view.s, py * view.s);
  // There the picture is multiplied down to a dark amber, so the gold keeps its
  // shapes and the numbers read. up (0 to 1): a strike lights it up.
  function dim(x, up) {
    if (!view.dim) return;
    const Q = 4, w = Math.ceil(view.w / Q) + 1, h = Math.ceil(view.h / Q) + 1, key = [w, h, JSON.stringify(view.dim)].join();
    if (!veil || veil.key !== key) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const a = new Float32Array(w * h);
      for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) a[i * w + j] = shade(j * Q, i * Q);
      const y = c.getContext('2d'); veil = { key, c, y, a, im: y.createImageData(w, h), up: -1 };
    }
    if (Math.abs(veil.up - up) > 0.004) {
      const q = view.dim.down != null ? up : up * 0.6, dark = [78 + 44 * q, 53 + 32 * q, 20 + 14 * q], D = veil.im.data;
      for (let i = 0; i < veil.a.length; i++) { const v = veil.a[i]; D[i * 4] = 255 + (dark[0] - 255) * v; D[i * 4 + 1] = 255 + (dark[1] - 255) * v; D[i * 4 + 2] = 255 + (dark[2] - 255) * v; D[i * 4 + 3] = 255; }
      veil.y.putImageData(veil.im, 0, 0); veil.up = up;
    }
    x.save(); x.globalCompositeOperation = 'multiply'; x.imageSmoothingEnabled = true; x.drawImage(veil.c, 0.5, 0.5, w - 1, h - 1, 0, 0, ((w - 1) * Q) / view.s, ((h - 1) * Q) / view.s); x.restore();
  }
  // the ground from l on: this stretch, then its mirror image, and so on
  function lands(x, shift) {
    for (let i = 0; i * W - shift < view.W0; i++) {
      const l = i * W - shift; if (l <= -W) continue;
      x.save(); x.translate(l, 0); if ((i % 2 === 1) !== turned) { x.translate(W, 0); x.scale(-1, 1); } put(x, parts.land); x.restore();
    }
  }
  // Everything that keeps still, in one picture
  function compose() {
    parts.base = layer(0, 0, view.W0, view.H, (x) => { put(x, parts.sky); lands(x, 0); dim(x, 0); });
    stale = false;
  }

  // ---- what the shares do to the shaft -------------------------------------------
  let marks = [];                                        // { f, a, r }: how deep, which way, how far
  function crack(x, m, style, width) {
    const y = yOf(m.f), side = m.a > Math.PI ? 1 : -1, len = 5 + m.r * 15; let px = SX + side * (view.HW - 0.6), py = y;
    const q = rng(Math.floor(m.a * 1e5)); x.beginPath(); x.moveTo(px, py);
    for (let i = 0; i < 4; i++) { px += (side * len) / 4; py += (q() - 0.5) * 6; x.lineTo(px, py); }
    x.strokeStyle = style; x.lineWidth = width; x.stroke();
  }
  function scar(m) {
    if (!parts || m.f < 0.02) return;
    const L = parts.scars, x = L.c.getContext('2d'); x.save(); const t = { ...m, r: m.r * 0.8 };
    crack(x, t, 'rgba(20,9,3,.5)', 1.3); crack(x, t, 'rgba(255,190,110,.2)', 0.6); x.restore();
  }
  function mark(sd) { const m = { f: depthOf(sd, net), a: dice() * TAU, r: dice() }; marks.push(m); if (marks.length > 260) marks.shift(); scar(m); return m; }
  function smooth() { marks = []; if (parts) { const c = parts.scars.c; const x = c.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.restore(); } }

  // ---- what happens --------------------------------------------------------------
  // The network's difficulty now: where the gold is, and so every layer
  function setNet(d) {
    if (!(d > 0) || d === net) return;
    const was = net ? Math.log10(net) : 0; net = d; dirty = true;
    if (!strike) { depth.a = depth.b = best ? depthOf(best, net) : ABOVE; depth.t0 = -1e9; }
    if (Math.abs(Math.log10(net) - was) > 0.002) paint(); // a retarget moves every layer a little
    labelled = '';
  }
  // First sight of a rental, or a different one: as it stands
  function load({ best: b = 0, cracked: c = 0, deep = {}, tries = [] } = {}) {
    best = b; found = c; waiting = 0; dig = null; strike = null; steps = []; queue.length = 0; runs.length = 0; later = null;
    bars.a = bars.b = c; bars.t0 = -1e9; depth.a = depth.b = b > 0 ? depthOf(b, net) : ABOVE; depth.t0 = -1e9;
    counts = throughLayers(deep, net); smooth(); tries.slice(-160).forEach((x) => mark(x[1])); dirty = true;
  }
  // The API's own count, less the shares that are still to be seen landing
  function setDeep(deep, coming = []) {
    if (strike && !strike.fresh) { later = [deep, coming]; return; }
    const all = throughLayers(deep, net); for (const d of [...coming, ...runs.filter((r) => !r.landed).map((r) => r.sd)]) for (let i = 0; i < LAYER_COUNT; i++) if (d >= layerAt(i, net) * 0.999999 && all[i] > 0) all[i]--;
    counts = all; dirty = true;
  }
  const count = (sd) => { for (let i = 0; i < LAYER_COUNT; i++) if (sd >= layerAt(i, net) * 0.999999) counts[i]++; };
  // A share landed: a shot down the shaft, and the bit goes down to a new best
  function share(sd, t) {
    if (!(sd > 0)) return;
    if (strike) { waiting = Math.max(waiting, sd); return; }   // it counts for the next shaft
    const isBest = sd > best;
    if (isBest) best = sd;
    dirty = true;
    const f = depthOf(sd, net);
    if (calm) { count(sd); mark(sd); if (isBest) { depth.a = depth.b = f; depth.t0 = -1e9; } return; }
    const run = 0.13 + 0.46 * f;
    runs.push({ t0: t, sd, f: Math.max(f, 0.012), run, a: dice() * TAU, r: dice(), best: isBest && f > 0.3, n: shot++, landed: false });
    if (runs.length > 9) runs.shift();
    if (isBest) {
      const d = mix(0.6, 1.15, clamp(f - at(depth, t), 0, 0.4) / 0.4);
      go(depth, f, t + run + 0.12, d, EASE.io, t); if (f > 0) dig = { t0: t + run + 0.12, d, n: shot };
    }
    if (!view) return null;                                  // (it isn't measured yet)
    // 3.9.54: beside the shaft, as deep as it got, clear of the best one's sign: how good it was (useRentalScene.js)
    const bit = isBest ? f : at(depth, t), sign = signSide(yOf(bit)), side = runs[runs.length - 1].a > Math.PI && !isBest && Math.abs(yOf(f) - yOf(bit)) * view.s > 44 ? sign : -sign;
    return { x: (SX + side * (view.HW + 5)) * view.s, y: yOf(f) * view.s, side };
  }
  const after = (sd) => 0.13 + 0.46 * depthOf(sd, net);      // until it is there
  // A block: the drill breaks through, the gold blows out, and a new shaft begins
  function block(t, amount) {
    if (strike) { queue.push(amount); return; }
    strike = { t0: t, amount: amount || '', from: at(depth, t), fresh: false }; dirty = true; dig = calm ? null : { t0: t + STRIKE.drive, d: STRIKE.hit - STRIKE.drive, n: 900 + found };
    const T = (s) => t + s;
    const renew = () => {
      best = 0; found++; turned = !turned; stale = true; smooth(); strike.fresh = true;
      counts = Array(LAYER_COUNT).fill(0); if (later) { setDeep(...later); later = null; }
      depth.a = depth.b = ABOVE; depth.t0 = -1e9;
    };
    const next = (s) => {
      strike = null; best = waiting; waiting = 0;
      if (best) { if (calm) depth.a = depth.b = depthOf(best, net); else go(depth, depthOf(best, net), T(s), 0.8, EASE.io); }
      if (queue.length) block(T(s), queue.shift());
    };
    steps = calm ? [[T(8), () => { renew(); bars.a = bars.b = found; next(8); }]]
      : [[T(STRIKE.fade), () => go(bars, found + 1, T(STRIKE.fade), 0.6, EASE.drop)], [T(STRIKE.moved), renew], [T(STRIKE.end), () => next(STRIKE.end)]];
  }

  // the coins that blow out: some come down on the desert and lie there, some fall past you
  const cg = rng(2100);
  const coins = Array.from({ length: 190 }, (_, i) => {
    const near = i % 5 < 2, when = STRIKE.gush + Math.pow(i / 190, 1.35) * 5.2, dir = cg() < 0.5 ? -1 : 1, land = SX + dir * (52 + Math.pow(cg(), 0.8) * 126);
    return { near, when, land, up: near ? 24 + cg() * 34 : 20 + cg() * 38, r: near ? 9 + cg() * 9 : 4.6 + cg() * 2.6, vx: (cg() - 0.5) * 2, rot: cg() * TAU, spin: (cg() - 0.5) * 5, flip: 7 + cg() * 9, ph: cg() * TAU, lift: cg(), fall: 150 + cg() * 90, y: 0 };
  });
  { const piled = new Float32Array(Math.ceil(W / 7) + 1); for (const c of coins) if (!c.near) { const b = clamp(Math.round(c.land / 7), 0, piled.length - 1); c.y = piled[b]; piled[b] += 2.5; } }
  const flakes = Array.from({ length: 64 }, () => ({ x: cg(), y: cg(), z: cg(), w: cg() * TAU }));

  // ---- one frame -------------------------------------------------------------------
  // a coin of radius r in the air: turns over as it goes, and shows its edge
  function drawCoin(x, px, py, r, rot, flip, alpha) {
    const c = Math.cos(flip), k = Math.max(Math.abs(c), 0.05), th = r * 0.2 * Math.abs(Math.sin(flip)) * (c * Math.sin(flip) > 0 ? 1 : -1);
    x.save(); x.globalAlpha = alpha; x.translate(px, py); x.rotate(rot);
    if (Math.abs(th) > 0.25) for (const [d, col] of [[1, '#8a4a08'], [0.5, '#c47a16']]) { x.beginPath(); x.ellipse(0, th * d, r, r * k, 0, 0, TAU); x.fillStyle = col; x.fill(); }
    x.scale(1, k); x.drawImage(parts.coin.c, -r, -r, r * 2, r * 2);
    if (c < 0) { x.globalAlpha = alpha * 0.22; x.fillStyle = '#3a1a00'; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill(); }
    const gl = Math.pow(Math.max(Math.cos(flip * 2 + 0.6), 0), 14); if (gl > 0.04) { x.globalAlpha = alpha * gl * 0.75; x.fillStyle = '#fff8dc'; x.beginPath(); x.arc(0, 0, r * 0.96, 0, TAU); x.fill(); }
    x.restore();
  }
  const lying = (x, px, py, r) => { x.beginPath(); x.ellipse(px, py + r * 0.24, r, r * 0.4, 0, 0, TAU); x.fillStyle = '#7a3e06'; x.fill(); x.save(); x.translate(px, py); x.scale(1, 0.4); x.drawImage(parts.coin.c, -r, -r, r * 2, r * 2); x.restore(); };

  // how hard each layer is, and how many shares got that deep: drawn again only when that changes
  function labels(down) {
    const v = view, key = [counts.join(), down, net, text.deep, v.dpr].join('|');
    if (key === labelled && parts.labels) return parts.labels;
    labelled = key;
    const fs = Math.max(10.5, 8.8 * v.px), fc = Math.max(10, 8.6 * v.px), fh = Math.max(9, 7.6 * v.px), tight = (edge(1) - edge(0)) < fs * 1.05;
    return (parts.labels = layer(0, v.SY - 4, W, v.CY - v.SY + 12, (x) => {
      x.textBaseline = 'middle'; x.shadowColor = 'rgba(12,6,2,.98)';
      const blur = 4 * v.dpr * Math.max(v.s, 0.75);
      for (let i = 0; i < LAYER_COUNT; i++) {
        const y = edge(i), on = down >= i + 1, n = counts[i];
        x.shadowBlur = 0; x.setLineDash([2, 4]); x.strokeStyle = on ? 'rgba(255,220,160,.55)' : 'rgba(255,220,160,.28)'; x.lineWidth = 0.9;
        x.beginPath(); x.moveTo(14 + fs * 3.7, y); x.lineTo(SX - v.HW - 5, y); x.moveTo(SX + v.HW + 5, y); x.lineTo(W - 14, y); x.stroke(); x.setLineDash([]);
        x.shadowBlur = blur;
        if (!tight || i % 2 === 0) { x.textAlign = 'left'; x.font = `700 ${fs}px ${FM}`; x.fillStyle = on ? '#FFE2B0' : '#d6b68a'; x.fillText(shortDiff(layerAt(i, net)).replace('.0', ''), 14, y); }
        if (n && (!tight || i % 2 === 0)) { x.textAlign = 'right'; x.font = `500 ${fc}px ${FM}`; x.fillStyle = n === 1 ? '#FFC94D' : '#EAD9C0'; x.fillText(n.toLocaleString('en-US'), W - 14, y - (tight ? 0 : fc * 0.8)); }
      }
      const top = edge(0) - (tight ? 0 : fc * 0.8) - fh * 1.2;
      if (top - fh * 0.5 > v.SY) { x.textAlign = 'right'; x.font = `600 ${fh}px ${FD}`; x.fillStyle = '#EAD9C0'; x.fillText(text.deep, W - 14, top, SX - 44); }
    }));
  }

  function drawWords(x, a, sc, big, small) {
    if (a <= 0.01) return;
    const { words: { x: cx, y: cy, k }, W0, dim: d } = view, room = (Math.min(cx, (d && d.right != null ? d.right / view.s : W0) - cx) * 2 - 16) / k;
    x.save(); x.globalAlpha = a; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.translate(cx, cy); x.scale(sc * k, sc * k);
    const gr = x.createRadialGradient(0, 0, 10, 0, 0, 170); gr.addColorStop(0, 'rgba(8,5,2,.86)'); gr.addColorStop(0.55, 'rgba(8,5,2,.5)'); gr.addColorStop(1, 'rgba(8,5,2,0)');
    x.save(); x.scale(1, 0.44); x.fillStyle = gr; x.fillRect(-184, -184, 368, 368); x.restore();
    x.lineJoin = 'round'; x.lineWidth = 6; x.strokeStyle = 'rgba(10,5,0,.75)'; x.font = `700 38px ${FD}`;
    const fit = Math.min(1, room / Math.max(x.measureText(big).width, 1)); x.save(); x.scale(fit, fit);
    x.strokeText(big, 0, 0); x.fillStyle = '#FFF3DE'; x.shadowColor = 'rgba(255,140,20,.95)'; x.shadowBlur = 15 * view.dpr; x.fillText(big, 0, 0); x.restore();
    x.shadowBlur = 0; x.font = `700 25px ${FD}`; x.strokeText(small, 0, 31); x.fillStyle = '#FFC94D'; x.fillText(small, 0, 31);
    x.restore();
  }

  function frame(x, t) {
    if (!view || !parts) return false;
    while (steps.length && steps[0][0] <= t) steps.shift()[1]();
    while (runs.length && t - runs[0].t0 > 2.6) runs.shift();
    if (stale || !parts.base) compose();
    const { W0, H, SY, CY, TOP, RW } = view, k = view.dpr * view.s, still = calm;
    const blk = strike ? t - strike.t0 : -1, hit = strike ? (still ? 3 : blk - STRIKE.hit) : -1, moved = !!strike && strike.fresh;
    const paying = hit > 0 && !moved, slide = strike && !still && !moved ? EASE.io((blk - STRIKE.move) / (STRIKE.moved - STRIKE.move)) : 0;
    const fade = strike && !still && blk > STRIKE.fade ? 1 - EASE.io((blk - STRIKE.fade) / 0.9) : 1;
    // where the bit is: at the best share; through to the gold on a block; then up and out of the way
    const again = strike && !still && blk > STRIKE.move - 0.6;
    const bf = strike && !moved ? (again ? ABOVE : still ? 1.02 : mix(strike.from, 1.02, Math.pow(clamp((blk - STRIKE.drive) / 0.7, 0, 1), 3))) : at(depth, t), by = yOf(bf);
    const drive = !still && ((moving(depth, t) && t > depth.t0) || (strike && blk > STRIKE.drive && hit < 0));
    const shake = still ? 0 : (drive ? Math.sin(t * 90) * 0.9 : 0) + (hit > 0 && hit < 0.9 ? Math.sin(hit * 75) * 4 * Math.exp(-hit * 4.5) : 0) + (slide > 0 && slide < 1 ? Math.sin(t * 34) * 0.7 : 0);

    x.setTransform(k, 0, 0, k, 0, 0); x.globalAlpha = 1;
    const up = paying ? (still ? 0.7 : Math.exp(-Math.max(hit - 0.5, 0) * 0.55) * Math.min(hit * 5, 1) * fade) : 0;
    const scene = () => {
      if (!paying && !(slide > 0)) { put(x, parts.base); return; }
      put(x, parts.sky); lands(x, W * slide);
      if (paying) { x.save(); x.globalCompositeOperation = 'lighter'; glow(x, SX - W * slide, CY + 30, 190, [255, 214, 120], 0.5 * Math.min(hit * 6, 1) * fade); x.restore(); }
      dim(x, up);
    };
    if (shake) scene();                                    // so nothing shows at the edges
    x.save(); x.translate(shake * 0.6, shake); scene();
    if (parts.scars && slide < 1) { x.save(); x.translate(-W * slide, 0); put(x, parts.scars); x.restore(); }

    // the shaft, as deep as the bit is, round at its bottom; dx: how far the ground has moved on
    const { HW } = view, hole = (dx, y) => {
      if (y < SY + 1) return;
      const l = SX + dx, w = HW + 4, yb = Math.max(y - HW * 0.62, SY - 2), S = parts.shaft; x.save();
      const bottom = () => { x.lineTo(l - w, yb); x.bezierCurveTo(l - w * 0.94, y + 0.5, l - HW * 0.5, y + 3.2, l, y + 3.2); x.bezierCurveTo(l + HW * 0.5, y + 3.2, l + w * 0.94, y + 0.5, l + w, yb); };
      x.save(); x.beginPath(); x.moveTo(l - w, SY - 3); bottom(); x.lineTo(l + w, SY - 3); x.closePath(); x.clip(); x.translate(dx, 0); if (turned) { x.translate(2 * SX, 0); x.scale(-1, 1); } put(x, S); x.restore();
      x.beginPath(); x.moveTo(l - HW + 0.4, yb - 1); x.bezierCurveTo(l - HW * 0.9, y + 0.5, l - HW * 0.5, y + 3.2, l, y + 3.2); x.bezierCurveTo(l + HW * 0.5, y + 3.2, l + HW * 0.9, y + 0.5, l + HW - 0.4, yb - 1); x.strokeStyle = 'rgba(18,8,5,.9)'; x.lineWidth = 1.6; x.stroke(); x.restore();
    };
    hole(-W * slide, strike && !moved && blk > STRIKE.hit ? yOf(1) : by);

    // light coming up the shaft
    if (paying && fade > 0) {
      const y1 = still ? TOP + 4 : mix(CY + 6, TOP + 4, EASE.out(hit / 0.34)); x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = fade;
      for (const [w, a] of [[HW * 3.4, 0.14], [HW * 1.9, 0.32], [HW * 1.05, 0.9]]) { const lg = x.createLinearGradient(SX - w / 2, 0, SX + w / 2, 0); lg.addColorStop(0, 'rgba(255,170,60,0)'); lg.addColorStop(0.5, `rgba(255,232,168,${a})`); lg.addColorStop(1, 'rgba(255,170,60,0)'); x.fillStyle = lg; x.fillRect(SX - w / 2, y1, w, CY + 10 - y1); }
      x.restore();
    }

    // the drill: it turns while shares come in, and faster on its way down
    drill.run(t, still || (!active && !drive) ? 0 : drive ? 2.4 : 0.95);
    const seen = again && !moved ? clamp((blk - STRIKE.move + 0.5) / 0.4, 0, 1) : hit > 0 && !moved ? (still ? 0 : 1 - hit / 0.25) : 1;
    if (seen > 0) {
      const since = dig ? t - dig.t0 : -1, hot = dig && !still ? clamp(since / 0.2, 0, 1) * clamp((dig.d + 0.9 - since) / 0.9, 0, 1) : 0;
      x.save(); x.globalAlpha = Math.min(seen, 1); drill.shine(x, SX, by, 0.36 + 0.5 * hot, hot); if (hot > 0) drill.dust(x, SX, by + 1.4, since, dig.d);
      drill.draw(x, SX, by + 1.4, TOP + (63.5 * RW) / 560, { cane: look.xmas, hot, shiver: drive ? Math.sin(t * 71) * 0.55 : 0 }); x.restore();
      if (hot > 0 || (dig && since >= 0 && since < dig.d + 1.6)) drill.dig(x, SX, by + 1.4, since, dig.d, Math.min(Math.floor(Math.max(bf, 0) * span() + 0.0001), LAYER_COUNT - 1), dig.n);
    }

    // each share: a shot of light down the pipe, as deep as it was hard
    for (const s of runs) {
      const d = t - s.t0; if (d < 0 || (strike && blk > 0.1)) continue;
      const y1 = yOf(s.f), c = s.best ? GOLD : look.xmas ? (s.n % 2 ? RED : GREEN) : CYAN;
      if (d < s.run) {
        const q = d / s.run, y = mix(SY - 10, y1, Math.pow(q, 3) * 0.5 + q * 0.5); x.save(); x.globalCompositeOperation = 'lighter';
x.save(); x.translate(SX, y - 10); x.scale(1, 2.1); glow(x, 0, 0, HW * 0.62, c, 0.85); x.restore(); glow(x, SX, y, HW * 1.2, c, 0.8); x.restore();
      } else {
        if (!s.landed) { s.landed = true; if (!live) count(s.sd); marks.push({ f: s.f, a: s.a, r: s.r }); scar(marks[marks.length - 1]); }
        const q = Math.exp(-(d - s.run) / (s.best ? 0.9 : 0.38)); if (q < 0.02) continue;
        x.save(); x.globalCompositeOperation = 'lighter'; crack(x, s, rgba(c, 0.95 * q), 1.6); crack(x, { ...s, a: (s.a + Math.PI) % TAU }, rgba(c, 0.6 * q), 1.1); glow(x, SX, y1, s.best ? 48 : 21, c, 0.75 * q); x.restore();
      }
    }

    // a bar beside the rig for every block this rental has found
    const have = at(bars, t);
    if (have > 0.01) {
      const n = Math.ceil(have - 1e-6), shown = Math.min(n, 6), z = clamp(RW / 140, 0.62, 1.15) * 1.4, bw = 15 * z, bh = 6.4 * z, l = Math.min(SX + RW * 0.5 + 6 * z, W - 4 - bw * 3), g = SY + 1;
      for (let i = 0; i < shown; i++) {
        const [c, r] = [[0, 0], [1, 0], [0.5, 1], [2, 0], [1.5, 1], [1, 2]][i], drop = i === n - 1 && n <= 6 ? (1 - clamp(have - (n - 1), 0, 1)) * 60 : 0;
        x.save(); x.globalAlpha = drop > 50 ? 0 : 1; x.drawImage(parts.bar.c, l + c * bw - z, g - (r + 1) * bh - 2 * z - drop, 17 * z, 9 * z); x.restore();
      }
      if (n > 6) { x.font = `700 ${Math.max(11, 9 * view.px)}px ${FM}`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillStyle = '#FFC94D'; x.shadowColor = 'rgba(12,6,2,.98)'; x.shadowBlur = 3 * view.dpr; x.fillText('×' + n, l + bw * 3 + 3, g - bh); x.shadowBlur = 0; }
    }

    // the coins lying on the desert, which leave with it
    if (hit > 0.3 && !moved && slide < 1) {
      x.save(); x.translate(-W * slide, 0);
      for (const b of coins) {
        if (b.near) continue;
        const d = blk - b.when, fly = 1.05 + b.lift * 0.35, gy = surface(b.land) - 1.4 - b.y;
        if (still || d >= fly) lying(x, b.land, gy, b.r);
        else if (d >= 0) { const u = d / fly, y0 = TOP + 2; drawCoin(x, mix(SX, b.land, Math.pow(u, 0.9)), mix(y0, gy, u * u) - b.up * 4 * u * (1 - u), b.r * mix(0.7, 1, Math.min(u * 3, 1)), b.rot, b.ph + b.flip * d, 1); }
      }
      x.restore();
    }
    // the block and hook ride up and down the derrick, inside it
    const hy = TOP + 0.31 * (SY - TOP) + (still || !active || strike ? 0 : (RW / 140) * 9 * Math.sin(t * 1.3)), hz = clamp(RW / 140, 0.55, 1.2);
    x.strokeStyle = 'rgba(255,232,196,.85)'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(SX - 3 * hz, TOP + 5); x.lineTo(SX - 2 * hz, hy); x.moveTo(SX + 3 * hz, TOP + 5); x.lineTo(SX + 2 * hz, hy); x.stroke();
    {
      const g = x.createLinearGradient(SX - 5 * hz, 0, SX + 5 * hz, 0); g.addColorStop(0, '#6b3510'); g.addColorStop(0.32, '#ffd98c'); g.addColorStop(0.6, '#d98a24'); g.addColorStop(1, '#5a2a0c');
      rr(x, SX - 5 * hz, hy, 10 * hz, 12.5 * hz, 2.6 * hz); x.fillStyle = g; x.fill(); x.strokeStyle = '#2a110a'; x.lineWidth = 1.1 * hz; x.stroke();
      x.fillStyle = 'rgba(42,17,10,.8)'; x.fillRect(SX - 5 * hz, hy + 3.4 * hz, 10 * hz, 0.8 * hz); x.fillRect(SX - 5 * hz, hy + 8.4 * hz, 10 * hz, 0.8 * hz);
    }
    put(x, parts.rig);
    if (look.xmas) lights(x, t, still);
    else {                                                 // the light on the crown
      const b = still ? 0.6 : 0.4 + 0.6 * Math.pow(Math.max(Math.sin(t * 2.6), 0), 3), y = TOP + 3;
      glow(x, SX, y, 15 * hz, [255, 80, 60], b * 0.85); x.beginPath(); x.arc(SX, y, 1.8 * hz, 0, TAU); x.fillStyle = '#ffd9cf'; x.fill();
    }

    if (view.labels && net > 0) {
      const a = 1 - Math.min(Math.sin(Math.min(slide, 1) * Math.PI) * 1.4, 1);
      const down = strike && !moved ? (again ? 0 : LAYER_COUNT) : Math.floor(Math.max(at(depth, t), 0) * span() + 0.0001);
      if (a > 0.01) { x.save(); x.globalAlpha = a; put(x, labels(Math.min(down, LAYER_COUNT))); x.restore(); }
      // and one on the gold: what a block takes
      const goal = goalPlate(x, view, text.block, net);
      if (!strike || moved || (blk < 0.3 && !still)) {
        x.save(); x.globalAlpha = Math.max(a, 0);
        goal.draw((r) => { rr(x, r.x, r.y, r.w, r.h, 5); x.fillStyle = 'rgba(14,9,5,.9)'; x.fill(); x.strokeStyle = 'rgba(255,201,77,.95)'; x.lineWidth = 1; x.stroke(); });
        x.restore();
      }
      // the flag on the best share
      if (best > 0 && (!strike || (blk < 0.3 && !still))) {
        const f1 = Math.max(12.5, 10.4 * view.px), f2 = Math.max(9.6, 8.3 * view.px), y = Math.min(Math.max(by, SY + 22), goal.top - 2 - (f1 + f2) * 0.68), go2 = text.togo.replace('{n}', timesToGo(Math.max(net / best, 1)));
        const side = signSide(by), hh = (f1 + f2) * 1.36;
        x.textBaseline = 'middle'; x.textAlign = 'left'; x.font = `500 ${f2}px ${FM}`;
        const ww = Math.min(Math.max(x.measureText(go2).width + 16, 60), SX - view.HW - 20), fx = side > 0 ? SX + view.HW + 8 : SX - view.HW - 8 - ww;
        x.strokeStyle = '#F5A623'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(SX + side * (view.HW - 3), by - 1.5); x.lineTo(SX + side * (view.HW + 8), y); x.stroke();
        rr(x, fx, y - hh / 2, ww, hh, 5); x.fillStyle = 'rgba(14,9,5,.9)'; x.fill(); x.strokeStyle = 'rgba(245,166,35,.8)'; x.lineWidth = 1; x.stroke();
        x.fillStyle = '#F3E3CC'; x.fillText(go2, fx + 8, y + hh * 0.24, ww - 14); x.font = `700 ${f1}px ${FM}`; x.fillStyle = '#FFC94D'; x.fillText(oneDecimal(best), fx + 8, y - hh * 0.18, ww - 14);
      }
    }

    if (look.xmas && look.snow > 0 && !still) {            // snow falling through the sky
      const n = Math.round(flakes.length * Math.min(look.snow, 1) * clamp(W0 / W, 0.6, 2.1) * 0.62);
      x.fillStyle = '#ffffff';
      for (let i = 0; i < n; i++) {
        const f = flakes[i % flakes.length], v = 9 + f.z * 17, span2 = SY + 6, y = ((f.y * span2 + t * v + (i >= flakes.length ? 37 : 0)) % span2) - 3, px = (((f.x + (i >= flakes.length ? 0.5 : 0)) % 1) * W0 + Math.sin(t * 0.7 + f.w) * 6 + W0) % W0;
        x.globalAlpha = (0.4 + f.z * 0.5) * clearOf(px, 0) * clamp((SY - y) / 8, 0, 1); x.beginPath(); x.arc(px, y, (0.6 + f.z * 1.1) * Math.min(Math.max(view.px, 1), 1.5), 0, TAU); x.fill();
      }
      x.globalAlpha = 1;
    }

    // the strike
    if (paying && hit > 0.3 && fade > 0) {
      const a = fade * Math.min((hit - 0.3) * 5, 1);
      x.save(); x.globalCompositeOperation = 'lighter'; glow(x, SX, TOP + 4, 96, [255, 196, 90], 0.6 * a); glow(x, SX, TOP - 12, 42, [255, 246, 214], 0.85 * a); x.restore();
      if (!still) for (const b of coins) {
        if (!b.near) continue; const d = blk - b.when; if (d < 0 || d > 4.2) continue;
        const T1 = 0.42, rise = d < T1 ? -b.up * (1 - Math.pow(1 - d / T1, 2)) : -b.up + Math.min(150 * Math.pow(d - T1, 2), b.fall * (d - T1)), z = 0.4 + 0.75 * Math.min(d / 1.2, 1);
        const px = SX + b.vx * 175 * (1 - Math.exp(-d * 1.2)), py = TOP + 2 + rise; if (py > H + 30) continue;
        drawCoin(x, px, py, b.r * z, b.rot + b.spin * d * 0.4, b.ph + b.flip * d, clamp(d * 9, 0, 1) * fade * clearOf(px, py));
      }
      const say = blk - STRIKE.title;
      if (still) drawWords(x, 1, 1, text.strike, strike.amount); else drawWords(x, EASE.out(say / 0.4) * fade, mix(1.35, 1, EASE.back(say / 0.5)), text.strike, strike.amount);
    }
    if (!still && hit > 0 && hit < 0.8) { x.fillStyle = `rgba(255,240,206,${0.6 * Math.exp(-hit * 6)})`; x.fillRect(-8, -8, W0 + 16, H + 16); }
    x.restore();

    dirty = false;
    return busy(t);
  }

  // Christmas: a string of lights wound up the derrick, and a star on top
  function lights(x, t, still) {
    const { TOP, RW } = view, q = RW / 560, l = SX - RW / 2, P = (px, py) => [l + px * q, TOP + py * q];
    const legL = (y) => 248 - ((y - 55) / 475) * 48, legR = (y) => 312 + ((y - 55) / 475) * 53, rows = [70, 128, 186, 246, 308, 372, 438, 502];
    const COL = [RED, GREEN, GOLD, [90, 170, 255]]; let n = 0;
    for (let i = 0; i + 1 < rows.length; i++) {
      const a = i % 2 ? P(legR(rows[i]), rows[i]) : P(legL(rows[i]), rows[i]), b = i % 2 ? P(legL(rows[i + 1]), rows[i + 1]) : P(legR(rows[i + 1]), rows[i + 1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 16 * q];
      x.beginPath(); x.moveTo(...a); x.quadraticCurveTo(...m, ...b); x.strokeStyle = 'rgba(18,48,24,.9)'; x.lineWidth = Math.max(3 * q, 0.5); x.stroke();
      const c = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (24 * q)));
      for (let j = 0; j < c; j++, n++) {
        const u = (j + 0.5) / c, px = (1 - u) ** 2 * a[0] + 2 * u * (1 - u) * m[0] + u * u * b[0], py = (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * m[1] + u * u * b[1];
        const on = still ? 0.9 : 0.55 + 0.45 * Math.sin(t * 2.4 + n * 1.9), col = COL[n % COL.length]; glow(x, px, py, 15 * q * (0.8 + on * 0.5), col, 0.75 * on);
        x.beginPath(); x.arc(px, py, Math.max(4.4 * q, 0.8), 0, TAU); x.fillStyle = rgba(col.map((v) => Math.round(mix(v, 255, 0.45 * on))), 0.6 + 0.4 * on); x.fill();
      }
    }
    const [sx, sy] = P(280, -4), r = 27 * q, b = still ? 0.8 : 0.7 + 0.3 * Math.sin(t * 1.7);
    glow(x, sx, sy, r * 3, [255, 214, 90], 0.75 * b); x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r * 0.42 : r; x.lineTo(sx + Math.cos(a) * d, sy + Math.sin(a) * d); } x.closePath();
    const sg = x.createLinearGradient(sx, sy - r, sx, sy + r); sg.addColorStop(0, '#fffbe0'); sg.addColorStop(0.5, '#ffd54a'); sg.addColorStop(1, '#f0a01e'); x.fillStyle = sg; x.fill();
  }

  // Is anything still moving? While shares come in the drill turns; when they stop, or
  // in Static Mode, the card draws only when something changes.
  function busy(t) {
    if (dirty || stale) return true;
    if (calm) return false;
    return active || !drill.still() || !!strike || steps.length > 0 || runs.length > 0 || moving(depth, t) || (!!dig && t < dig.t0 + dig.d + 1.6) || moving(bars, t) || (look.xmas && look.snow > 0);
  }
  return {
    resize, setNet, load, share, after, block, frame, busy, setDeep, setLive: (v) => { live = !!v; },
    setArt: (a) => { art = a; paint(); },
    setLook: (o) => { const n = { ...look, ...o }; if (n.xmas !== look.xmas) { look = n; paint(); } else look = n; dirty = true; },
    setActive: (v) => { if (active !== !!v) { active = !!v; dirty = true; } },
    setCalm: (v) => { calm = !!v; dirty = true; },
    setText: (o) => { Object.assign(text, o || {}); labelled = ''; dirty = true; },
    // paying: from a block until the new ground is there
    state: (t) => ({ best, cracked: found, celebrating: !!strike, paying: !!strike && !strike.fresh, down: layersDown(best, net), counts: counts.slice(), depth: at(depth, t), have: at(bars, t), mirror: turned, drill: drill.state() }),
  };
}
