// The Iron Mole: the rental's card in LoneStrike's Steampunk theme (3.9.40). Gavin, of four ideas
// Gemini had painted for it: "I kinda like the drill!"
//
// The ground has seven layers (scene.js), as the crack in the other themes' block has seven steps: each layer
// is 10x harder than the one above it, and the card (MineCard.jsx) reads the same numbers. Here a
// steam engine with a brass screw digs its own way down. Its point stands at the best share; the
// shaft it leaves behind gets its iron frame, and a gas lamp for every layer it is through. A share
// is a spark down the pipes, as deep as it was hard; a better one, and it digs on. A block: it breaks
// through the roof of the cave, the gold comes up round it, and it starts again in new ground.
//
// All of it is painted (public/mine/mole-*.webp, tools/mole_art.py); without the paintings it is
// drawn in plain shapes. In Static Mode, and once the shares stop, nothing moves.
import { BLOCK_WORDS } from '../block/scene.js';
import { paintings } from '../rental/paintings.js';
import { TAU, clamp, mix, EASE, rng, rgba, MARK_D, rr, glow, tween, at, go, moving, shortDiff, oneDecimal, FD, FM } from '../rental/draw.js';
import { LAYER_COUNT, STRIKE, depthOf, goalPlate, layerAt, layersDown, surfaceOf, throughLayers, timesToGo } from './scene.js';

const SPARK = [150, 205, 255], GOLD = [255, 209, 92], LAMP = [255, 186, 84], EMBER = [255, 138, 40];
const W = 369, SX = W / 2, TW = 43;                      // one stretch of ground, the shaft's middle, and half its width
// stones that lie between the screw and the rock: which side, how high up the screw, how far out, how large, which one, how it lies
const RUBBLE = [[-1, 0.05, 6, 0.40, 0, 0.4], [1, 0.09, 6.5, 0.52, 1, 2.2], [-1, 0.17, 7.5, 0.62, 2, 1.1], [1, 0.25, 7, 0.36, 0, 4.1], [1, 0.33, 8.5, 0.58, 2, 0.2], [-1, 0.36, 8, 0.42, 1, 5.0], [-1, 0.49, 9.5, 0.55, 0, 2.9], [1, 0.55, 9, 0.40, 1, 3.6], [1, 0.66, 9.5, 0.50, 2, 1.7], [-1, 0.69, 9, 0.34, 2, 4.4]];
const ABOVE = -0.16;                                     // before the first share only its point looks in
// The paintings' own measures (tools/mole_art.py): the rock's layers, the engine and its screw
export const ART = {
  rock: [0, 140, 270, 408, 545, 678, 805, 925],           // where a layer ends and the next one begins, and the cave's roof
  engine: { w: 64.2, h: 99.7, on: 91.5, window: [0.462, 0.532] },      // on: from its top to the top of the ring it stands on
  screw: { w: 63.6, h: 101, point: 100 }, turns: 16, frame: { beam: 97, bar: 26, all: 234, w: 282 },
};

// The Iron Mole's paintings (their own address when they change: the browser keeps them)
export const loadMole = paintings({ rock: '/mine/mole-rock.webp?v=a61bfdbe', mole: '/mine/mole-engine.webp?v=8a52d1f3', screw: '/mine/mole-screw.webp?v=c9569622', frame: '/mine/mole-frame.webp?v=1bea0f2a', lamp: '/mine/mole-lamp.webp?v=274ce384', pail: '/mine/mole-pail.webp?v=eb83f59b', chunks: '/mine/mole-chunks.webp?v=9f73626c' });

// which of the two LoneStrike's rental card is, and what it is called
export const isMole = () => typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'steampunk';
export const mineTitle = () => (isMole() ? 'The Iron Mole' : BLOCK_WORDS.title);

let bitcoin = null;                                      // the Bitcoin sign, centered on 0,0 in a box 1 high
const sign = () => { if (!bitcoin) { bitcoin = new Path2D(); bitcoin.addPath(new Path2D(MARK_D), new DOMMatrix().scale(1 / 1879, -1 / 1879).translate(-856, -699)); } return bitcoin; };

export function createMole(options = {}) {
  const text = { deep: 'SHARES THIS DEEP', togo: '{n}× to go', block: 'BLOCK', strike: 'GOLD STRIKE!', ...(options.text || {}) };
  let calm = !!options.calm, less = options.calm === 'less', active = true, view = null, art = null, parts = null;
  let net = 0, best = 0, found = 0, waiting = 0, turned = false;
  const depth = tween(ABOVE), bars = tween(0), runs = [], queue = [], bits = [];
  let told = false;      // the pool's own count has each share already before it is seen (3.9.54)
  let strike = null, steps = [], dirty = true, stale = true, counts = Array(LAYER_COUNT).fill(0), later = null, labelled = '', shot = 0, veil = null, marks = [], angle = 0, last = 0, bite = 0;
  const dice = rng(1897);

  // ---- where things are ----------------------------------------------------------
  // box, in CSS pixels, as scene.js has it: ground (how wide one stretch is), sy (where the first
  // layer begins), cy (the cave's roof), dim (where the numbers lie on it), labels, words
  function resize({ w, h, dpr = 1, box }) {
    const s = box.ground / W, u = (v) => v / s, v = { w, h, dpr, s, W0: u(w), H: u(h), SY: u(box.sy), CY: u(box.cy), IN: Math.max(14, u(box.inset || 0)), labels: box.labels !== false, dim: box.dim || null, under: u(box.under || 0), px: 1 / s, words: { x: u(box.words.x), y: u(box.words.y), k: box.words.k / s } };
    // the engine is as large as the layers leave it: about three of them, its screw one and a half
    v.z = clamp((v.CY - v.SY) / 300, 0.42, 1.12);
    const old = view; if (old && parts && ['w', 'h', 'dpr', 'labels'].every((k) => old[k] === v[k]) && ['s', 'SY', 'CY', 'IN'].every((k) => Math.abs(old[k] - v[k]) < 0.01) && JSON.stringify([old.dim, old.words]) === JSON.stringify([v.dim, v.words])) return;
    view = v; paint();
  }
  const span = () => (net > 0 ? Math.log10(net / surfaceOf(net)) : 7.13);
  const yOf = (f) => view.SY + 4 + f * (view.CY - view.SY - 4), edge = (i) => yOf(Math.min((i + 1) / span(), 1));
  const half = () => TW * mix(0.8, 1, clamp((view.z - 0.42) / 0.5, 0, 1));
  function layer(x0, y0, w, h, draw, k = view.dpr * view.s) {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h * k)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.scale(k, k); x.translate(-x0, -y0); draw(x); return { c, x0, y0, w: c.width / k, h: c.height / k };
  }
  const put = (x, L) => x.drawImage(L.c, L.x0, L.y0, L.w, L.h);
  const wave = (() => { const g = rng(77), P = Array.from({ length: 512 }, () => g()); return (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return mix(P[i & 511], P[(i + 1) & 511], u); }; })();

  // ---- drawing, once per size ----------------------------------------------------
  function paint() {
    if (!view) return; const { H, SY, CY, z } = view, k = view.dpr * view.s, A = art || {}, T = half();
    // one stretch of ground, from the card's top to its bottom
    const land = layer(0, 0, W, H, (x) => {
      x.fillStyle = '#140c07'; x.fillRect(0, 0, W, H);
      if (A.rock) {
        // the painted rock, each layer stretched to where it ends now, the first from the top of the card
        const im = A.rock, from = [...ART.rock, im.height], q = im.width / W, tall = (im.height - ART.rock[7]) / q, to = [0, ...Array.from({ length: LAYER_COUNT - 1 }, (_, i) => edge(i)), CY, Math.max(H, CY + tall)];
        for (let i = 0; i + 1 < from.length; i++) { const h = to[i + 1] - to[i]; if (h > 0.05) x.drawImage(im, 0, from[i], im.width, from[i + 1] - from[i], 0, to[i], W, h + (i + 2 < from.length ? 0.5 : 0)); }
      } else { ['#4a3220', '#6e3a24', '#59504a', '#5a4a30', '#3a3432', '#2a2624', '#4a2410'].forEach((c, i) => { const t = i ? edge(i - 1) : 0; x.fillStyle = c; x.fillRect(0, t, W, edge(i) - t + 0.5); }); const g = x.createLinearGradient(0, CY, 0, H); g.addColorStop(0, '#e2941c'); g.addColorStop(1, '#3a1c04'); x.fillStyle = g; x.fillRect(0, CY, W, H - CY); }
    });
    // the frame of the shaft: girders and pipes all the way down, a beam under each layer
    const frame = layer(SX - T - 4, 0, 2 * T + 8, CY + 4, (x) => {
      const l = SX - T, w = 2 * T;
      if (A.frame) {
        const im = A.frame, F = ART.frame, q = im.width / w, beam = (F.beam / F.all) * im.height, bar = ((F.bar / F.all) * im.height) / q, h = (im.height - beam) / q; for (let y = -6; y < CY; y += h) x.drawImage(im, 0, beam, im.width, im.height - beam, l, y, w, h + 0.4);
        for (let i = 0; i < LAYER_COUNT; i++) x.drawImage(im, 0, 0, im.width, beam, l, edge(i) - bar, w, beam / q);
      } else { x.fillStyle = '#2c2622'; for (const d of [0, w - 5]) x.fillRect(l + d, 0, 5, CY); x.fillStyle = '#8a4e2c'; for (const d of [9, w - 13]) x.fillRect(l + d, 0, 4, CY); x.fillStyle = '#332c27'; for (let i = 0; i < LAYER_COUNT; i++) x.fillRect(l, edge(i) - 3, w, 6); }
      const g = x.createLinearGradient(l, 0, l + w, 0); g.addColorStop(0, 'rgba(6,3,1,.62)'); g.addColorStop(0.3, 'rgba(6,3,1,.16)'); g.addColorStop(0.7, 'rgba(6,3,1,.16)'); g.addColorStop(1, 'rgba(6,3,1,.62)'); x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(l - 4, 0, w + 8, CY + 4);
    });
    const M = ART.engine, S = ART.screw, fit = (im, w, h, sharp = 1) => layer(0, 0, w, h, (x) => { if (im) x.drawImage(im, 0, 0, w, h); }, k * sharp);
    const mole = A.mole ? fit(A.mole, M.w * z, M.h * z) : layer(0, 0, M.w * z, M.h * z, (x) => { x.scale(z, z); x.fillStyle = '#8e4a2a'; rr(x, 12, 30, 36, 52, 6); x.fill(); x.fillRect(26, 2, 8, 30); x.fillStyle = '#c79a4b'; rr(x, 0, 84, 60, 14, 3); x.fill(); x.fillStyle = '#ffc163'; x.beginPath(); x.arc(30, 54, 7, 0, TAU); x.fill(); });
    const screw = Array.from({ length: ART.turns }, (_, i) => (A.screw ? layer(0, 0, S.w * z, S.h * z, (x) => { const w = A.screw.width / ART.turns; x.drawImage(A.screw, i * w, 0, w, A.screw.height, 0, 0, S.w * z, S.h * z); })
      : layer(0, 0, S.w * z, S.h * z, (x) => { x.scale(z, z); x.beginPath(); x.moveTo(3, 0); x.lineTo(59, 0); x.lineTo(31, 92); x.closePath(); x.fillStyle = '#b98a3c'; x.fill(); x.save(); x.clip(); x.strokeStyle = '#5d3a10'; x.lineWidth = 2.5; for (let y = -20 - (i / ART.turns) * 18; y < 100; y += 18) { x.beginPath(); x.moveTo(0, y + 12); x.lineTo(62, y); x.stroke(); } x.restore(); })));
    const lh = 21 * Math.max(z, 0.7), lamp = A.lamp ? fit(A.lamp, (lh * A.lamp.width) / A.lamp.height, lh, 1.2) : null;
    const pail = A.pail ? fit(A.pail, 15 * z, (15 * z * A.pail.height) / A.pail.width, 1.2) : null;
    const chunks = (A.chunks ? Array.from({ length: 4 }, (_, i) => layer(0, 0, 13, 13, (x) => { const w = A.chunks.width / 4; x.drawImage(A.chunks, i * w, 0, w, A.chunks.height, 0, 0, 13, 13); }, k * 1.2)) : ['#5a4a3c', '#6e5a48', '#3c332c', '#a87632'].map((c) => layer(0, 0, 13, 13, (x) => { x.fillStyle = c; x.beginPath(); for (let i = 0; i < 6; i++) x.lineTo(6.5 + Math.cos(i * 1.05) * (4 + (i % 3)), 6.5 + Math.sin(i * 1.05) * (4 + ((i * 2) % 3))); x.closePath(); x.fill(); })));
    // a puff of steam; a coin, struck with the sign
    const puff = layer(-32, -32, 64, 64, (x) => { const g = rng(5); for (let i = 0; i < 15; i++) { const a = g() * TAU, d = g() * 15, r = 9 + g() * 9; glow(x, Math.cos(a) * d, Math.sin(a) * d, r, [232, 222, 208], 0.30); } }, Math.min(k, 2));
    const coin = layer(0, 0, 64, 64, (x) => {
      let g = x.createLinearGradient(8, 4, 56, 60); for (const [q, c] of [[0, '#fff6cf'], [0.28, '#ffd257'], [0.55, '#f5a623'], [0.8, '#c9730d'], [1, '#ffcf6a']]) g.addColorStop(q, c); x.beginPath(); x.arc(32, 32, 30.5, 0, TAU); x.fillStyle = g; x.fill();
      x.beginPath(); x.arc(32, 32, 25.6, 0, TAU); g = x.createLinearGradient(50, 56, 14, 8); g.addColorStop(0, '#ffe08a'); g.addColorStop(0.45, '#f7b23a'); g.addColorStop(1, '#d9820f'); x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(122,62,4,.6)'; x.lineWidth = 1.2; x.stroke();
      x.save(); x.translate(32, 32); x.rotate(0.22); for (const [dx, dy, c] of [[1.1, 1.4, 'rgba(110,52,2,.75)'], [-0.9, -1, 'rgba(255,247,214,.95)'], [0, 0, '#ffdc82']]) { x.save(); x.translate(dx, dy); x.scale(37, 37); x.fillStyle = c; x.fill(sign()); x.restore(); } x.restore();
    }, Math.min(k * 1.5, 3));
    parts = { land, frame, mole, screw, lamp, pail, chunks, puff, coin, scars: layer(0, SY, W, CY - SY + 6, () => {}), base: null, labels: null };
    for (const m of marks) scar(m); stale = true; labelled = ''; dirty = true;
  }

  // The ground behind the numbers is multiplied down to a dark amber, as in scene.js: 0 to 1 at a point, in CSS pixels
  function shade(px, py) {
    const d = view.dim, q = Math.max(view.s, 0.7); if (!d) return 0; const on = (v, a, b) => (v <= 0 ? 0 : v < a ? (0.3 * v) / a : v < b ? 0.3 + (0.67 * (v - a)) / (b - a) : Math.min(0.97 + (v - b) / 1000, 1));
    const down = d.down != null ? on(py - d.down, 12 * q, 30 * q) : 0; return d.right != null ? Math.max(down, on(px - d.right, 28 * q, 58 * q) * (d.much || 1)) : down;
  }
  const clearOf = (px, py) => 1 - 0.7 * shade(px * view.s, py * view.s);
  function dim(x, up) {
    if (!view.dim) return; const Q = 4, w = Math.ceil(view.w / Q) + 1, h = Math.ceil(view.h / Q) + 1, key = [w, h, JSON.stringify(view.dim)].join();
    if (!veil || veil.key !== key) { const c = document.createElement('canvas'); c.width = w; c.height = h; const a = new Float32Array(w * h); for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) a[i * w + j] = shade(j * Q, i * Q); const y = c.getContext('2d'); veil = { key, c, y, a, im: y.createImageData(w, h), up: -1 }; }
    if (Math.abs(veil.up - up) > 0.004) { const q = view.dim.down != null ? up : up * 0.6, dark = [92 + 44 * q, 64 + 32 * q, 34 + 14 * q], D = veil.im.data; for (let i = 0; i < veil.a.length; i++) { const v = veil.a[i]; for (let n = 0; n < 3; n++) D[i * 4 + n] = 255 + (dark[n] - 255) * v; D[i * 4 + 3] = 255; } veil.y.putImageData(veil.im, 0, 0); veil.up = up; }
    x.save(); x.globalCompositeOperation = 'multiply'; x.imageSmoothingEnabled = true; x.drawImage(veil.c, 0.5, 0.5, w - 1, h - 1, 0, 0, ((w - 1) * Q) / view.s, ((h - 1) * Q) / view.s); x.restore();
  }
  function lands(x, shift) { for (let i = 0; i * W - shift < view.W0; i++) { const l = i * W - shift; if (l <= -W) continue; x.save(); x.translate(l, 0); if ((i % 2 === 1) !== turned) { x.translate(W, 0); x.scale(-1, 1); } put(x, parts.land); x.restore(); } }
  function compose() { parts.base = layer(0, 0, view.W0, view.H, (x) => { lands(x, 0); dim(x, 0); }); stale = false; }

  // ---- what the shares do to the rock --------------------------------------------
  function crack(x, m, style, width) {
    const y = yOf(m.f), side = m.a > Math.PI ? 1 : -1, len = 8 + m.r * 24, q = rng(Math.floor(m.a * 1e5)); let px = SX + side * (half() + 1), py = y; x.beginPath(); x.moveTo(px, py);
    for (let i = 0; i < 5; i++) { px += (side * len) / 5; py += (q() - 0.5) * 7; x.lineTo(px, py); } x.strokeStyle = style; x.lineWidth = width; x.lineCap = 'round'; x.stroke();
  }
  function scar(m) { if (!parts || m.f < 0.02) return; const x = parts.scars.c.getContext('2d'); x.save(); const t = { ...m, r: m.r * 0.7 }; crack(x, t, 'rgba(12,6,2,.55)', 1.3); crack(x, t, 'rgba(255,196,120,.16)', 0.6); x.restore(); }
  function mark(sd) { const m = { f: depthOf(sd, net), a: dice() * TAU, r: dice() }; marks.push(m); if (marks.length > 200) marks.shift(); scar(m); return m; }
  function smooth() { marks = []; if (parts) { const c = parts.scars.c, x = c.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.restore(); } }

  // ---- what happens: the same as in scene.js -------------------------------------
  function setNet(d) {
    if (!(d > 0) || d === net) return; const was = net ? Math.log10(net) : 0; net = d; dirty = true; if (!strike) { depth.a = depth.b = best ? depthOf(best, net) : ABOVE; depth.t0 = -1e9; }
    if (Math.abs(Math.log10(net) - was) > 0.002) paint(); labelled = '';
  }
  function load({ best: b = 0, cracked: c = 0, deep = {}, tries = [] } = {}) {
    best = b; found = c; waiting = 0; strike = null; steps = []; queue.length = runs.length = bits.length = 0; later = null; bars.a = bars.b = c; bars.t0 = -1e9; depth.a = depth.b = b > 0 ? depthOf(b, net) : ABOVE; depth.t0 = -1e9;
    counts = throughLayers(deep, net); smooth(); tries.slice(-160).forEach((x) => mark(x[1])); dirty = true;
  }
  function setDeep(deep, coming = []) {
    if (strike && !strike.fresh) { later = [deep, coming]; return; }
    const all = throughLayers(deep, net); for (const d of [...coming, ...runs.filter((r) => !r.landed).map((r) => r.sd)]) for (let i = 0; i < LAYER_COUNT; i++) if (d >= layerAt(i, net) * 0.999999 && all[i] > 0) all[i]--; counts = all; dirty = true;
  }
  const count = (sd) => { for (let i = 0; i < LAYER_COUNT; i++) if (sd >= layerAt(i, net) * 0.999999) counts[i]++; };
  function share(sd, t) {
    if (!(sd > 0)) return; if (strike) { waiting = Math.max(waiting, sd); return; } const isBest = sd > best; if (isBest) best = sd; dirty = true; const f = depthOf(sd, net);
    if (calm) { count(sd); mark(sd); if (isBest) { depth.a = depth.b = f; depth.t0 = -1e9; } return less && view ? { x: (SX + half() + 34) * view.s, y: yOf(f) * view.s } : undefined; }      // less motion: only what it was worth (3.9.71)
    const run = 0.13 + 0.46 * f; runs.push({ t0: t, sd, f: Math.max(f, 0.012), run, a: dice() * TAU, r: dice(), best: isBest && f > 0.3, n: shot++, landed: false }); if (runs.length > 9) runs.shift();
    if (isBest) go(depth, f, t + run + 0.12, mix(0.7, 1.7, clamp(f - at(depth, t), 0, 0.5) / 0.5), EASE.io, t);
    return view && { x: (SX + (runs[runs.length - 1].a > Math.PI && !isBest && Math.abs(yOf(f) - yOf(at(depth, t))) * view.s > 44 ? 1 : -1) * (half() + 34)) * view.s, y: yOf(f) * view.s };      // 3.9.54: where it lands (useRentalScene.js)
  }
  const after = (sd) => (calm ? 0 : 0.13 + 0.46 * depthOf(sd, net));
  function block(t, amount) {
    if (strike) { queue.push(amount); return; } strike = { t0: t, amount: amount || '', from: at(depth, t), fresh: false }; dirty = true; const T = (s) => t + s;
    const renew = () => { best = 0; found++; turned = !turned; stale = true; smooth(); strike.fresh = true; counts = Array(LAYER_COUNT).fill(0); if (later) { setDeep(...later); later = null; } depth.a = depth.b = ABOVE; depth.t0 = -1e9; };
    const next = (s) => { strike = null; best = waiting; waiting = 0; if (best) { if (calm) depth.a = depth.b = depthOf(best, net); else go(depth, depthOf(best, net), T(s), 1.6, EASE.io); } if (queue.length) block(T(s), queue.shift()); };
    steps = calm ? [[T(8), () => { renew(); bars.a = bars.b = found; next(8); }]] : [[T(STRIKE.fade), () => go(bars, found + 1, T(STRIKE.fade), 0.6, EASE.drop)], [T(STRIKE.moved), renew], [T(STRIKE.end), () => next(STRIKE.end)]];
  }

  // the coins that come up round the engine when it is through
  const cg = rng(2100), coins = Array.from({ length: 150 }, (_, i) => ({ when: STRIKE.gush + Math.pow(i / 150, 1.3) * 4.6, up: 170 + cg() * 230, r: 4.4 + Math.pow(cg(), 2) * 12, vx: (cg() - 0.5) * 2, rot: cg() * TAU, spin: (cg() - 0.5) * 5, flip: 7 + cg() * 9, ph: cg() * TAU }));
  function drawCoin(x, px, py, r, rot, flip, alpha) {
    const c = Math.cos(flip), q = Math.max(Math.abs(c), 0.05), th = r * 0.2 * Math.abs(Math.sin(flip)) * (c * Math.sin(flip) > 0 ? 1 : -1); x.save(); x.globalAlpha = alpha; x.translate(px, py); x.rotate(rot);
    if (Math.abs(th) > 0.25) for (const [d, col] of [[1, '#8a4a08'], [0.5, '#c47a16']]) { x.beginPath(); x.ellipse(0, th * d, r, r * q, 0, 0, TAU); x.fillStyle = col; x.fill(); }
    x.scale(1, q); x.drawImage(parts.coin.c, -r, -r, r * 2, r * 2); if (c < 0) { x.globalAlpha = alpha * 0.22; x.fillStyle = '#3a1a00'; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill(); } x.restore();
  }

  // how hard each layer is, and how many shares got that deep: drawn again only when that changes
  function labels(down) {
    const v = view, key = [counts.join(), down, net, text.deep, v.dpr].join('|'); if (key === labelled && parts.labels) return parts.labels; labelled = key;
    const fs = Math.max(10.5, 8.8 * v.px), fc = Math.max(10, 8.6 * v.px), fh = Math.max(9, 7.6 * v.px), tight = edge(1) - edge(0) < fs * 1.05, T = half() + 7;
    return (parts.labels = layer(0, Math.max(0, v.SY - 14), W, v.CY - v.SY + 22, (x) => {
      x.textBaseline = 'middle'; x.shadowColor = 'rgba(8,4,1,.98)'; const blur = 4 * v.dpr * Math.max(v.s, 0.75);
      for (let i = 0; i < LAYER_COUNT; i++) {
        const y = edge(i), on = down >= i + 1, n = counts[i]; x.shadowBlur = 0; x.setLineDash([2, 4]); x.strokeStyle = on ? 'rgba(255,220,160,.55)' : 'rgba(255,220,160,.28)'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(v.IN + fs * 3.7, y); x.lineTo(SX - T, y); x.moveTo(SX + T, y); x.lineTo(W - 14, y); x.stroke(); x.setLineDash([]); x.shadowBlur = blur;
        if (!tight || i % 2 === 0) { x.textAlign = 'left'; x.font = `700 ${fs}px ${FM}`; x.fillStyle = on ? '#FFE2B0' : '#d6b68a'; for (let q = 0; q < 2; q++) x.fillText(shortDiff(layerAt(i, net)).replace('.0', ''), v.IN, y); }
        if (n && (!tight || i % 2 === 0)) { x.textAlign = 'right'; x.font = `500 ${fc}px ${FM}`; x.fillStyle = n === 1 ? '#FFC94D' : '#F0E0C6'; for (let q = 0; q < 2; q++) x.fillText(n.toLocaleString('en-US'), W - 14, y - (tight ? 0 : fc * 0.8)); }
      }
      const top = edge(0) - (tight ? 0 : fc * 0.8) - fh * 1.2; if (top - fh * 0.5 > Math.max(0, v.SY - 14)) { x.textAlign = 'right'; x.font = `600 ${fh}px ${FD}`; x.fillStyle = '#F0E0C6'; for (let q = 0; q < 2; q++) x.fillText(text.deep, W - 14, top, SX - T - 18); }
    }));
  }
  function drawWords(x, a, sc, big, small) {
    if (a <= 0.01) return; const { words: { x: cx, y: cy, k }, W0, dim: d } = view, room = (Math.min(cx, (d && d.right != null ? d.right / view.s : W0) - cx) * 2 - 16) / k; x.save(); x.globalAlpha = a; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.translate(cx, cy); x.scale(sc * k, sc * k);
    const g = x.createRadialGradient(0, 0, 10, 0, 0, 170); g.addColorStop(0, 'rgba(8,5,2,.86)'); g.addColorStop(0.55, 'rgba(8,5,2,.5)'); g.addColorStop(1, 'rgba(8,5,2,0)'); x.save(); x.scale(1, 0.44); x.fillStyle = g; x.fillRect(-184, -184, 368, 368); x.restore();
    x.lineJoin = 'round'; x.lineWidth = 6; x.strokeStyle = 'rgba(10,5,0,.75)'; x.font = `700 38px ${FD}`; const fit = Math.min(1, room / Math.max(x.measureText(big).width, 1)); x.save(); x.scale(fit, fit); x.strokeText(big, 0, 0); x.fillStyle = '#FFF3DE'; x.shadowColor = 'rgba(255,140,20,.95)'; x.shadowBlur = 15 * view.dpr; x.fillText(big, 0, 0); x.restore();
    x.shadowBlur = 0; x.font = `700 25px ${FD}`; x.strokeText(small, 0, 31); x.fillStyle = '#FFC94D'; x.fillText(small, 0, 31); x.restore();
  }

  // a small brass plate, held by four rivets
  function brass(x, { x: l, y: t, w, h }) {
    rr(x, l, t, w, h, 3); x.fillStyle = 'rgba(18,11,5,.92)'; x.fill(); const g = x.createLinearGradient(0, t, 0, t + h); g.addColorStop(0, '#f3d08a'); g.addColorStop(0.5, '#a8712c'); g.addColorStop(1, '#e0b060'); x.strokeStyle = g; x.lineWidth = 1.7; x.stroke();
    x.fillStyle = '#e8c078'; for (const [a, b] of [[4, 4], [w - 4, 4], [4, h - 4], [w - 4, h - 4]]) { x.beginPath(); x.arc(l + a, t + b, 0.95, 0, TAU); x.fill(); }
  }

  // ---- one frame -----------------------------------------------------------------
  function frame(x, t) {
    if (!view || !parts) return false; while (steps.length && steps[0][0] <= t) steps.shift()[1](); while (runs.length && t - runs[0].t0 > 2.6) runs.shift(); if (stale || !parts.base) compose();
    const { W0, H, SY, CY, z } = view, k = view.dpr * view.s, still = calm, T = half(), dt = clamp(t - last, 0, 0.1); last = t;
    const blk = strike ? t - strike.t0 : -1, hit = strike ? (still ? 3 : blk - STRIKE.hit) : -1, moved = !!strike && strike.fresh, paying = hit > 0 && !moved;
    const slide = strike && !still && !moved ? EASE.io((blk - STRIKE.move) / (STRIKE.moved - STRIKE.move)) : 0, fade = strike && !still && blk > STRIKE.fade ? 1 - EASE.io((blk - STRIKE.fade) / 0.9) : 1;
    // its point: at the best share; through the cave's roof on a block; then up and away
    const again = strike && !still && blk > STRIKE.move - 1.1, thru = 1 + (26 * z) / (CY - SY);
    const bf = strike && !moved ? (again ? mix(thru, ABOVE - 0.5, EASE.io((blk - STRIKE.move + 1.1) / 1.1)) : still ? thru : hit > 0 ? thru - 0.03 * Math.exp(-hit * 5) * Math.cos(hit * 16) : mix(strike.from, 1, Math.pow(clamp((blk - STRIKE.drive) / 0.68, 0, 1), 2.4))) : at(depth, t);
    const by = yOf(bf), drive = !still && ((moving(depth, t) && t > depth.t0) || (strike && blk > STRIKE.drive && hit < 0)), live = !still && (active || drive || !!strike);
    for (const s of runs) if (!s.bit && t - s.t0 >= s.run) { s.bit = true; bite = Math.max(bite, 0.35 + 0.65 * s.f); }
    bite *= Math.exp(-dt * 2.6); if (live) angle += dt * (again ? -1.6 : (drive ? 4.6 : 0.85) + 2.6 * bite); const turn = ((Math.floor(angle * ART.turns) % ART.turns) + ART.turns) % ART.turns;
    const shake = still ? 0 : (drive ? Math.sin(t * 90) * 0.9 : 0) + (hit > 0 && hit < 0.9 ? Math.sin(hit * 75) * 4 * Math.exp(-hit * 4.5) : 0) + (slide > 0 && slide < 1 ? Math.sin(t * 34) * 0.7 : 0);
    const up = paying ? (still ? 0.7 : Math.exp(-Math.max(hit - 0.5, 0) * 0.55) * Math.min(hit * 5, 1) * fade) : 0;
    x.setTransform(k, 0, 0, k, 0, 0); x.globalAlpha = 1; x.imageSmoothingQuality = 'high';
    const ground = () => { if (!paying && !(slide > 0)) { put(x, parts.base); return; } lands(x, W * slide); if (paying) { x.save(); x.globalCompositeOperation = 'lighter'; glow(x, SX - W * slide, CY + 34, 200, [255, 206, 110], 0.62 * Math.min(hit * 6, 1) * fade); x.restore(); } dim(x, up); };
    if (shake) ground(); x.save(); x.translate(shake * 0.6, shake); ground();
    const l = SX - W * slide; if (slide < 1) { x.save(); x.translate(-W * slide, 0); put(x, parts.scars); x.restore(); }

    // the shaft: as wide as the frame, and round the screw as narrow as that. During a slide the old one leaves empty
    const M = ART.engine, S = ART.screw, deep = strike && !moved && (blk > STRIKE.hit || still) ? CY + 6 : by, sh = S.point * z, mt = by - sh + 1.3 * z - M.on * z;      // mt: the top of its chimney
    const hole = (c, y, cone) => {
      const e = 1.6, y1 = cone ? y - sh * 1.02 : y, P = [], g = S.w * z / 2; for (let q = -4; q < y1; q += 7) P.push([c - T - e * (wave(q * 0.35 + 3) - 0.3), q]); P.push([c - T, y1]); if (cone) { const Q = [0.90, 0.74, 0.58, 0.42, 0.28, 0.14, 0.04].map((f) => [g * f + 5.5 + 4 * wave(f * 31 + 7), y - sh * f + 2]); P.push(...Q.map(([a, b]) => [c - a, b]), [c, y + 4]); for (const [a, b] of [...Q].reverse()) P.push([c + a + 1.5 * wave(b * 0.2), b]); } P.push([c + T, y1]); for (let q = y1; q > -4; q -= 7) P.push([c + T + e * (wave(q * 0.35 + 60) - 0.3), q]);
      x.beginPath(); P.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath();
    };
    if (deep > -10) {
      x.save(); hole(l, deep, deep === by); x.save(); x.shadowColor = 'rgba(0,0,0,.9)'; x.shadowBlur = 9 * view.dpr; x.fillStyle = '#0b0603'; x.fill(); x.restore(); x.clip();
      const g = x.createLinearGradient(l - T, 0, l + T, 0); g.addColorStop(0, '#120a05'); g.addColorStop(0.5, '#2c1c10'); g.addColorStop(1, '#0e0703'); x.fillStyle = g; x.fillRect(l - T - 4, -4, 2 * T + 8, deep + 12);
      // daylight, far up; the frame down to the engine's shoulders, with a lamp for every layer behind it
      const q = x.createLinearGradient(0, 0, 0, Math.max(40, deep * 0.55)); q.addColorStop(0, 'rgba(255,232,196,.20)'); q.addColorStop(1, 'rgba(255,232,196,0)'); x.fillStyle = q; x.fillRect(l - T, 0, 2 * T, deep);
      const fb = strike && !moved && (still || hit > 0 || slide > 0) ? CY : clamp(by - sh - 6 * z, 0, CY); if (fb > 1) { const F = parts.frame, r = F.c.height / F.h; x.drawImage(F.c, 0, 0, F.c.width, Math.max(1, fb * r), F.x0 - W * slide, 0, F.w, fb); }
      x.restore(); x.save(); x.globalCompositeOperation = 'lighter';
      for (let i = 0; i < LAYER_COUNT; i++) { const y = edge(i); if (y > fb - 4) break; const on = clamp((fb - y) / 16, 0, 1), f = still ? 1 : 0.86 + 0.14 * Math.sin(t * (7 + i) + i * 2) * Math.sin(t * 3.1 + i); for (const d of i % 2 ? [-1, 1] : [1, -1]) glow(x, l + d * (T - 9), y + 13 * z, 27 * Math.max(z, 0.7), LAMP, 0.42 * on * f); }
      x.restore(); if (parts.lamp) for (let i = 0; i < LAYER_COUNT; i++) { const y = edge(i); if (y > fb - 4) break; const L = parts.lamp, on = clamp((fb - y) / 16, 0, 1); x.globalAlpha = on; for (const d of [-1, 1]) { x.save(); x.translate(l + d * (T - 9), y + 1.5); x.scale(-d, 1); x.drawImage(L.c, -L.w / 2, 0, L.w, L.h); x.restore(); } x.globalAlpha = 1; }
    }

    // each share: a spark down the pipes, as deep as it was hard, and cracks in the rock where it lands
    for (const s of runs) {
      const d = t - s.t0; if (d < 0 || (strike && blk > 0.1)) continue; const y1 = yOf(s.f), c = s.best ? GOLD : SPARK;
      if (d < s.run) { const q = d / s.run, y = mix(-4, y1, Math.pow(q, 3) * 0.5 + q * 0.5); x.save(); x.globalCompositeOperation = 'lighter'; for (const e of [-1, 1]) { const px = SX + e * (T - 10), g = x.createLinearGradient(0, y - 34, 0, y + 3); g.addColorStop(0, rgba(c, 0)); g.addColorStop(1, rgba(c, 0.95)); x.fillStyle = g; x.fillRect(px - 1.6, y - 34, 3.2, 37); glow(x, px, y, 12, c, 0.9); } x.restore(); }
      else {
        if (!s.landed) { s.landed = true; if (!told) count(s.sd); marks.push({ f: s.f, a: s.a, r: s.r }); scar(marks[marks.length - 1]); }
        const q = Math.exp(-(d - s.run) / (s.best ? 0.9 : 0.42)); if (q < 0.02) continue; x.save(); x.globalCompositeOperation = 'lighter'; for (const e of [0, Math.PI]) { crack(x, { ...s, a: (s.a + e) % TAU }, rgba(c, 0.9 * q), 1.7); glow(x, SX + ((s.a + e) % TAU > Math.PI ? 1 : -1) * T, y1, s.best ? 34 : 17, c, 0.7 * q); } x.restore();
      }
    }

    // the bucket, up with the ore and down again, while shares come in
    if (parts.pail && by > SY && (!strike || moved)) { const lift = still || !active ? 0.42 : 0.5 - 0.5 * Math.cos(((t % 11) / 11) * TAU), y = mix(Math.max(mt + 34 * z, 8), -24, lift), px = SX + T - 14 * z, P = parts.pail; x.strokeStyle = 'rgba(180,150,110,.7)'; x.lineWidth = 0.9; x.setLineDash([2.2, 1.2]); x.beginPath(); x.moveTo(px, 0); x.lineTo(px, Math.max(0, y)); x.stroke(); x.setLineDash([]); x.drawImage(P.c, px - P.w / 2, y, P.w, P.h); }

    // light and gold from below, round the engine
    if (paying && fade > 0) { x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = fade; const y1 = still ? 0 : mix(CY + 6, 0, EASE.out(hit / 0.4)); for (const [w, a] of [[2 * T + 10, 0.26], [2 * T * 0.7, 0.34], [2 * T * 0.32, 0.5]]) { const g = x.createLinearGradient(l - w / 2, 0, l + w / 2, 0); g.addColorStop(0, 'rgba(255,170,60,0)'); g.addColorStop(0.5, `rgba(255,220,140,${a})`); g.addColorStop(1, 'rgba(255,170,60,0)'); x.fillStyle = g; x.fillRect(l - w / 2, y1, w, CY + 12 - y1); } x.restore(); }

    // steam: out of its chimney all the time, from its sides when it bites
    const gone = slide > 0 && !moved ? 0 : 1, busyAir = live && gone, cx = SX, puffs = (n, life, from) => { for (let i = 0; i < n; i++) { const q = ((t / life + i / n) % 1), [px, py, r, a] = from(q, i); if (a > 0.01) { x.globalAlpha = a; x.drawImage(parts.puff.c, px - r, py - r, r * 2, r * 2); } } x.globalAlpha = 1; };
    if (busyAir && mt > -30) { x.save(); x.beginPath(); x.rect(cx - T, 0, 2 * T, Math.max(0, by)); x.clip(); puffs(drive || paying ? 9 : 6, drive || paying ? 1.4 : 2.6, (q, i) => [cx - 1 * z + Math.sin(i * 2.4 + q * 5) * 9 * q * z, mt + 3 * z - q * (drive || paying ? 74 : 52) * z, (5 + 19 * q) * z, (drive || paying ? 1 : 0.85) * Math.min(q * 8, 1) * (1 - q)]); x.restore(); }

    // rubble between the screw and the rock
    if (gone && by > 0 && (!strike || hit < 0 || moved)) for (const [e, f, d, r0, n, a0] of RUBBLE) { const r = r0 * Math.max(z, 0.6), C = parts.chunks[n], px = cx + e * (S.w * z * 0.42 * f + d * Math.max(z, 0.7)), py = by - sh * f + 2; if (py < 2) continue; x.save(); x.translate(px, py); x.rotate(a0); x.scale(r, r); x.drawImage(C.c, -6.5, -6.5, 13, 13); x.restore(); }
    // the engine
    if (gone && by > -20) {
      const jy = still || !live ? 0 : Math.sin(t * 31) * (drive ? 0.7 : 0.16 + 0.3 * bite), K = parts.screw[turn], P = parts.mole; x.save(); x.translate(0, jy);
      x.save(); x.globalCompositeOperation = 'lighter'; glow(x, cx, by + 2, (drive ? 40 : 15 + 16 * bite) * z, drive ? [255, 190, 90] : EMBER, drive ? 0.85 : 0.24 + 0.5 * bite); x.restore();
      x.drawImage(P.c, cx - P.w / 2, mt, P.w, P.h); x.drawImage(K.c, cx - K.w / 2, by - sh, K.w, K.h);
      const f = still ? 0.8 : 0.72 + 0.28 * Math.sin(t * 9) * Math.sin(t * 5.3) + 0.5 * bite, [wx, wy] = M.window; x.save(); x.globalCompositeOperation = 'lighter'; glow(x, cx + (wx - 0.5) * P.w, mt + wy * P.h, 13 * z, paying ? [255, 226, 140] : [255, 160, 60], clamp(0.5 * f + (drive ? 0.3 : 0), 0, 1)); x.restore(); x.restore();
    }
    if (busyAir && (drive || bite > 0.12 || (paying && hit < 5))) { const a = drive ? 0.8 : paying ? 0.8 * fade : bite * 0.7, y = by - sh - 4 * z; puffs(8, 0.85, (q, i) => { const e = i % 2 ? 1 : -1; return [cx + e * (M.w * 0.46 + 15 * q) * z, y - (6 + 20 * q) * z, (3.5 + 11 * q) * z, a * Math.min(q * 9, 1) * (1 - q)]; }); }

    // what it breaks out: chips of rock and sparks at its point
    if (!still) {
      if ((drive || bite > 0.3) && by > 0 && !again && bits.length < 34 && (drive || dice() < bite * dt * 16)) for (let i = 0; i < (drive ? 2 : 1); i++) { const e = dice() < 0.5 ? -1 : 1; bits.push({ t0: t, x: cx + e * (4 + dice() * 15) * z, y: by - dice() * 22 * z, vx: e * (12 + dice() * 44) * z, vy: -(26 + dice() * 66) * z, n: Math.floor(dice() * 4), r: (0.32 + dice() * 0.5) * z, rot: dice() * TAU, spin: (dice() - 0.5) * 11, life: 0.55 + dice() * 0.45 }); }
      for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i], d = t - b.t0; if (d > b.life || d < 0) { bits.splice(i, 1); continue; } const C = parts.chunks[b.n]; x.save(); x.globalAlpha = Math.min(1, (1 - d / b.life) * 3); x.translate(b.x + b.vx * d, b.y + b.vy * d + 210 * z * d * d); x.rotate(b.rot + b.spin * d); x.scale(b.r, b.r); x.drawImage(C.c, -6.5, -6.5, 13, 13); x.restore(); }
      if (drive || bite > 0.25) for (let i = 0; i < (drive ? 14 : 6); i++) { const q = rng(i * 77 + Math.floor(t * 24)), a = Math.PI + q() * Math.PI, r = (4 + q() * 21) * z; x.fillStyle = `rgba(255,${180 + Math.floor(q() * 70)},90,${(0.95 - r / 32) * (drive ? 1 : bite)})`; x.fillRect(cx + Math.cos(a) * r, by - 1 + Math.sin(a) * r * 0.6, 1.4, 1.4); }
    }

    // a bar of gold in the corner for every block this rental has found
    const have = at(bars, t); if (have > 0.01 && view.labels) { const n = Math.ceil(have - 1e-6), q = Math.max(1, view.px), y0 = Math.max(SY + 5, 8); for (let i = 0; i < Math.min(n, 4); i++) { const drop = i === n - 1 ? (1 - clamp(have - (n - 1), 0, 1)) * 26 : 0; x.save(); x.globalAlpha = drop > 22 ? 0 : 1; x.translate(view.IN + i * 15 * q, y0 - drop); x.scale(q, q); const g = x.createLinearGradient(0, 0, 0, 8); g.addColorStop(0, '#fff0b0'); g.addColorStop(0.35, '#ffd257'); g.addColorStop(1, '#a45a08'); x.fillStyle = g; x.beginPath(); x.moveTo(2.4, 0); x.lineTo(10.6, 0); x.lineTo(13, 7.6); x.lineTo(0, 7.6); x.closePath(); x.fill(); x.strokeStyle = 'rgba(60,28,0,.7)'; x.lineWidth = 0.6; x.stroke(); x.restore(); } if (n > 4) { x.font = `700 ${11 * q}px ${FM}`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillStyle = '#FFC94D'; x.fillText('×' + n, view.IN + 62 * q, y0 + 4 * q); } }

    if (view.labels && net > 0) {
      const a = 1 - Math.min(Math.sin(Math.min(slide, 1) * Math.PI) * 1.4, 1), down = strike && !moved ? (again ? 0 : LAYER_COUNT) : Math.floor(Math.max(at(depth, t), 0) * span() + 0.0001); if (a > 0.01) { x.save(); x.globalAlpha = a; put(x, labels(Math.min(down, LAYER_COUNT))); x.restore(); }
      // a brass plate at the roof of the cave: what a block takes, as far as it has to dig
      const goal = goalPlate(x, view, text.block, net); if (!strike || moved || (blk < 0.3 && !still)) { x.save(); x.globalAlpha = Math.max(a, 0); goal.draw((r) => { brass(x, r); }); x.restore(); }
      // the brass plate at its point: the best share
      if (best > 0 && (!strike || (blk < 0.3 && !still))) {
        const f1 = Math.max(12.5, 10.4 * view.px), f2 = Math.max(9.6, 8.3 * view.px), y = Math.min(Math.max(by, SY + 20), goal.top - 2 - (f1 + f2) * 0.68), says = text.togo.replace('{n}', timesToGo(Math.max(net / best, 1))), side = by < edge(0) + 8 ? -1 : 1, hh = (f1 + f2) * 1.36;
        x.textBaseline = 'middle'; x.textAlign = 'left'; x.font = `500 ${f2}px ${FM}`; const ww = Math.min(Math.max(x.measureText(says).width + 16, 60), SX - 40), fx = side > 0 ? SX + 32 : SX - 32 - ww; x.strokeStyle = '#d9a550'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(SX + side * 7, by); x.lineTo(SX + side * 32, y); x.stroke();
        brass(x, { x: fx, y: y - hh / 2, w: ww, h: hh });
        x.fillStyle = '#F3E3CC'; x.fillText(says, fx + 8, y + hh * 0.24, ww - 14); x.font = `700 ${f1}px ${FM}`; x.fillStyle = '#FFC94D'; x.fillText(oneDecimal(best), fx + 8, y - hh * 0.18, ww - 14);
      }
    }

    // the strike
    if (paying && fade > 0) {
      if (!still) for (const b of coins) { const d = blk - b.when; if (d < 0 || d > 3.4) continue; const px = l + b.vx * 165 * (1 - Math.exp(-d * 1.3)), py = CY - 6 - b.up * d + 165 * d * d; if (py > H + 30) continue; drawCoin(x, px, py, b.r * (0.55 + 0.5 * Math.min(d, 1)), b.rot + b.spin * d * 0.4, b.ph + b.flip * d, clamp(d * 9, 0, 1) * fade * clearOf(px, py)); }
      const say = blk - STRIKE.title; if (still) drawWords(x, 1, 1, text.strike, strike.amount); else drawWords(x, EASE.out(say / 0.4) * fade, mix(1.35, 1, EASE.back(say / 0.5)), text.strike, strike.amount);
    }
    if (!still && hit > 0 && hit < 0.8) { x.fillStyle = `rgba(255,240,206,${0.6 * Math.exp(-hit * 6)})`; x.fillRect(-8, -8, W0 + 16, H + 16); }
    x.restore(); dirty = false; return busy(t);
  }

  function busy(t) { if (dirty || stale) return true; if (calm) return false; return active || !!strike || steps.length > 0 || runs.length > 0 || bits.length > 0 || moving(depth, t) || moving(bars, t); }
  return {
    resize, setNet, load, share, after, block, frame, busy, setDeep, setLive: (v) => { told = !!v; }, setArt: (a) => { art = a; paint(); }, setLook: () => { dirty = true; }, setActive: (v) => { if (active !== !!v) { active = !!v; dirty = true; } }, setCalm: (v) => { calm = !!v; less = v === 'less'; dirty = true; }, setText: (o) => { Object.assign(text, o || {}); labelled = ''; dirty = true; },
    state: (t) => ({ best, cracked: found, celebrating: !!strike, paying: !!strike && !strike.fresh, down: layersDown(best, net), counts: counts.slice(), depth: at(depth, t), have: at(bars, t), mirror: turned }),
  };
}
