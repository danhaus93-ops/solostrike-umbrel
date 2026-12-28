// The vault on LoneStrike Cash's "Crack the Vault" card (3.9.31): the scene,
// drawn on a canvas. No React in here; VaultCard.jsx feeds it.
//
// 3.9.34: the wall, the door, its wheel, the bolts and the cash are paintings of
// Gavin's (public/vault); what moves or lights up is drawn on them here. Until
// they have come, or if they don't, the same vault stands in plain shapes.
//
// Every share a rental sends is a try at the combination: the wheel turns, and
// light races up both sides of the ring to how hard that share was. The ring
// stays lit up to the best try. Five locks hold the door, each 10x harder than
// the one below it, and the best try has opened the ones under it. A block
// opens the last lock, at the top: the door swings open and the cash pours out.
// Then the door shuts, the locks close again and a new combination is set,
// because the rental is still running and the next block is a new vault. A
// stack of cash stays beside the door for every vault this rental has cracked.
import { TAU, clamp, mix, EASE, rng, rgba, lerpC, drawMark, rr, glow, tween, at, go, moving, shortDiff, FD, FM } from '../rental/draw.js';

export { shortDiff };
export const LOCK_COUNT = 5;

// How near a share came to a block, on the ring: 0 at a 100,000th of the
// block's difficulty (or less), 1 at a block. A lock every tenfold.
export function nearBlock(sd, net) {
  if (!(sd > 0) || !(net > 0)) return 0;
  return clamp(1 + Math.log10(sd / net) / LOCK_COUNT, 0, 1);
}
// How many locks a share of this difficulty opens
export function locksOpened(sd, net) {
  if (!(sd > 0) || !(net > 0)) return 0;
  let n = 0;
  for (let j = 0; j < LOCK_COUNT; j++) if (sd >= net / Math.pow(10, LOCK_COUNT - 1 - j)) n++;
  return n;
}
// The difficulty that opens lock j (0 is the first, at the bottom)
export const lockAt = (j, net) => net / Math.pow(10, LOCK_COUNT - 1 - j);

const MINT = [95, 240, 192], GREEN = [52, 211, 153], GOLD = [252, 211, 77], RED = [251, 113, 133];

// The ring's sizes, in the vault's own units (it is drawn round 0,0 and scaled). They
// are the painted wall's: its brass ring is 435 pixels from the middle of the vault,
// at 661.5, 662.5; the groove round the door, where the lights run, 349 to 366; the
// door's dark middle 293.
const FO = 150, PX = 435 / FO, MID = [661.5, 662.5];
const FI = 120.6, DR = 120, LED = 123.3, DISC = 100.5, WH = 70, NLED = 34, DEEP = 760, THICK = 30;
// The door hangs on two hinges at its left: a pin that a plate holds on the frame, and an
// arm from the pin over the frame, bolted on the door's rim. The door turns round the pins
// and takes the arms with it. HX, HY: where the pins stand; SWING: how far it opens. The
// arms cover whole studs of the painting, and pass between the sockets of the bolts
const HX = -FO - 8.5, HY = 63, SWING = 1.33;
const ARM = { x: 0, y: -17.1, w: 80, h: 34.2, thick: 4.2 }, LEAF = { x: -2, y: -15.5, w: 34, h: 31 }, PIN = { w: 16.1, h: 46 };
// a bolt: how long and high, where its inner end is when shut and when open, and the
// lamp on it: how far along, and its glass
const BOLT = { len: 47, high: 12.9, shut: 94, open: 71.5, lamp: 0.699, glass: 0.077 };
const LOCKS = Array.from({ length: LOCK_COUNT }, (_, j) => (j + 1) / LOCK_COUNT);
const angL = (f) => Math.PI / 2 + f * Math.PI, angR = (f) => Math.PI / 2 - f * Math.PI;
// where lock j's bolts are, round the ring: two of each, and one at the top
const boltsAt = (j) => (j === LOCK_COUNT - 1 ? [angL(1)] : [angL(LOCKS[j]), angR(LOCKS[j])]);

const LOOT = { w: 37, h: 22.9 };     // a stack of cash beside the door

// How a block plays out, in seconds after it lands
export const CRACK = { unlock: 0.5, open: 1.15, bills: 2.05, title: 3.0, shut: 8.8, closed: 9.95, end: 11.9 };

export function createVault(options = {}) {
  const text = { open: 'VAULT OPEN', block: 'BLOCK', vault: 'VAULT', fresh: 'NEW COMBINATION', ...(options.text || {}) };
  let calm = !!options.calm;             // reduced motion: no races, no swinging door
  let view = null, art = null, pics = options.pics || null;
  let net = 0, best = 0, cracked = 0, waiting = 0;
  const fill = tween(0), locks = LOCKS.map(() => tween(0)), wheel = tween(0.2), pile = tween(0);
  const runs = [], queue = [];
  let turn = 1, crack = null, steps = [], shakes = [], flash = -1e9, noteT0 = -1e9, dirty = true;

  // ---- drawing, once per size -------------------------------------------------
  // css: { w, h } of the canvas; box: where the ring, its hinges and its labels
  // may go, in CSS pixels. top: room over the ring for the block's difficulty;
  // labels: false leaves out the locks' own; hug: the ring as far left as its
  // hinges let it, not in the middle
  function resize({ w, h, dpr = 1, box }) {
    const b = { l: 0, t: 0, r: w, b: h, top: 20, labels: true, hug: false, ...(box || {}) };
    // beside the ring: hinges need 17 of its units on the left; labels need 9.5
    // and five letters on the right, which are 27px wide or, on a big ring, 30 units
    const W = b.r - b.l, H = b.b - b.t - b.top, D = FO * 2, L = 17, both = b.hug ? 1 : 2;
    const fit = !b.labels ? (b.hug ? W / (D + L + 2) : W / (D + L * 2))
      : Math.min((W - 27 * both) / (D + (b.hug ? L + 9.5 : 19)), W / (D + (b.hug ? L + 39.5 : 79)));
    const s = Math.max(0.2, Math.min(fit, H / D));
    const cx = b.hug ? b.l + (FO + L) * s + Math.max(0, W - (D + L) * s - (b.labels ? Math.max(9.5 * s + 27, 39.5 * s) : 2 * s)) / 2 : (b.l + b.r) / 2, cy = b.t + b.top + H / 2;
    const same = view && view.w === w && view.h === h && view.dpr === dpr && Math.abs(view.s - s) < 0.001 && Math.abs(view.cx - cx) < 0.5 && Math.abs(view.cy - cy) < 0.5;
    if (same && art) return;
    view = { w, h, dpr, s, cx, cy, x0: -cx / s, y0: -cy / s, x1: (w - cx) / s, y1: (h - cy) / s, floor: (b.b - cy) / s, left: (b.l - cx) / s, plate: s > 0.62, labels: b.labels };
    art = paint(view);
    dirty = true;
  }

  function paint(v) {
    const R = v.dpr * v.s, P = pics || {};
    // a picture of part of the scene, drawn once: rect x0,y0..x1,y1 in vault units
    const layer = (x0, y0, x1, y1, draw, k = R) => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil((x1 - x0) * k)); c.height = Math.max(1, Math.ceil((y1 - y0) * k));
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.scale(k, k); x.translate(-x0, -y0); draw(x);
      return { c, x0, y0, w: c.width / k, h: c.height / k };
    };
    const disc = (r, draw) => layer(-r, -r, r, r, draw);
    const circle = (x, r) => { x.beginPath(); x.arc(0, 0, r, 0, TAU); };
    const annulus = (x, r1, r0) => { circle(x, r1); x.arc(0, 0, r0, 0, TAU, true); };
    const brass = (x, t, b) => { const g = x.createLinearGradient(0, t, 0, b); g.addColorStop(0, '#8d6a34'); g.addColorStop(0.3, '#e0ba74'); g.addColorStop(0.62, '#a67c3e'); g.addColorStop(1, '#4f381a'); return g; };
    const ledBar = (x) => rr(x, -4.2, -2, 8.4, 4, 1.5);
    const onRing = (x, a, r, draw) => { x.save(); x.translate(Math.cos(a) * r, Math.sin(a) * r); x.rotate(a + Math.PI / 2); draw(); x.restore(); };
    const INK = '#1b1409';

    // the painted wall, with the vault in it. Where the card is wider or higher than it,
    // the plates along its edge go on, back and forth as in two mirrors
    const pieces = (from, to, start, size) => {
      const out = [[start, 0, size, 1]], E = 74;
      for (let n = 0, p = start + size; p < to; n++, p += E) out.push([p, size - E, E, n % 2 ? 1 : -1]);
      for (let n = 0, p = start; p > from; n++, p -= E) out.push([p - E, 0, E, n % 2 ? 1 : -1]);
      return out;
    };
    const painted = (x) => {
      const W = P.wall.width / PX, H = P.wall.height / PX, cols = pieces(v.x0, v.x1, -MID[0] / PX, W), rows = pieces(v.y0, v.y1, -MID[1] / PX, H);
      for (const [l, sx, w, fx] of cols) for (const [t, sy, h, fy] of rows) {
        x.save(); x.translate(fx < 0 ? l + w : l, fy < 0 ? t + h : t); x.scale(fx, fy); x.drawImage(P.wall, sx * PX, sy * PX, w * PX, h * PX, 0, 0, w + 0.3, h + 0.3); x.restore();
      }
    };
    const plainWall = (x) => {
      const { x0, y0, x1, y1 } = v, g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#123f33'); g.addColorStop(1, '#071d17'); x.fillStyle = g; x.fillRect(x0, y0, x1 - x0, y1 - y0);
      annulus(x, FO, FI); x.fillStyle = '#1d4a3d'; x.fill(); annulus(x, FO, FO - 6.5); x.fillStyle = '#a67c3e'; x.fill(); annulus(x, 126.2, FI); x.fillStyle = '#061510'; x.fill();
      circle(x, DR); x.fillStyle = '#235445'; x.fill(); circle(x, DISC + 2.5); x.fillStyle = '#a67c3e'; x.fill(); circle(x, DISC); x.fillStyle = '#0c1f19'; x.fill();
    };
    const wall = layer(v.x0, v.y0, v.x1, v.y1, (x) => {
      if (P.wall) painted(x); else plainWall(x);
      // the plates that hold the hinges' pins go in under the frame's edge
      x.save(); x.beginPath(); x.rect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0); x.arc(0, 0, FO - 0.3, 0, TAU, true); x.clip();
      for (const dy of [-HY, HY]) {
        x.save(); x.translate(HX, dy); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 5 * R; x.shadowOffsetY = 2 * R;
        if (P.leaf) x.drawImage(P.leaf, LEAF.x, LEAF.y, LEAF.w, LEAF.h);
        else { rr(x, LEAF.x, LEAF.y + 1, LEAF.w, LEAF.h - 2, 2.5); x.fillStyle = '#235445'; x.fill(); x.shadowColor = 'transparent'; x.strokeStyle = '#a67c3e'; x.lineWidth = 2; x.stroke(); }
        x.restore();
        const y = Math.asin((HY + 16) / FO), z = Math.asin((HY - 16) / FO);
        x.beginPath(); x.arc(0, 0, FO + 0.9, dy > 0 ? Math.PI - y : Math.PI + z, dy > 0 ? Math.PI - z : Math.PI + y); x.strokeStyle = 'rgba(4,10,7,.6)'; x.lineWidth = 2.4; x.stroke();
      }
      x.restore();
      for (let i = 0; i < NLED; i++) { const p = (i + 0.5) / NLED; for (const a of [angL(p), angR(p)]) onRing(x, a, LED, () => { ledBar(x); x.fillStyle = 'rgba(20,64,50,.85)'; x.fill(); }); }
      // the sockets the bolts slide out of
      LOCKS.forEach((f, j) => { for (const a of boltsAt(j)) {
        x.save(); x.rotate(a); const flip = Math.cos(a) < -0.001 ? -1 : 1; x.scale(1, flip);
        rr(x, 124.6, -10, 18.2, 20, 3); x.fillStyle = 'rgba(0,0,0,.4)'; x.save(); x.translate(0.6, 1.4); x.fill(); x.restore(); x.fillStyle = brass(x, -10, 10); x.fill(); x.strokeStyle = INK; x.lineWidth = 0.9; x.stroke();
        rr(x, 120.4, -7.7, 21, 15.4, 2.6); const g = x.createLinearGradient(0, -7.7, 0, 7.7); g.addColorStop(0, '#010604'); g.addColorStop(1, '#0b2019'); x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(0,0,0,.8)'; x.lineWidth = 0.8; x.stroke(); x.restore();
      } });
    });
    // a brass strap over each socket: a bolt slides under it
    const strap = layer(133, -12, 145, 12, (x) => {
      x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 3 * R; x.shadowOffsetY = 1.2 * R; rr(x, 136.2, -10.4, 5, 20.8, 1.6); x.fillStyle = brass(x, -10.4, 10.4); x.fill(); x.restore();
      rr(x, 136.2, -10.4, 5, 20.8, 1.6); x.strokeStyle = INK; x.lineWidth = 0.8; x.stroke();
      for (const y of [-8.6, 8.6]) { x.beginPath(); x.arc(138.7, y, 1.15, 0, TAU); x.fillStyle = '#f3d69a'; x.fill(); x.strokeStyle = 'rgba(27,20,9,.8)'; x.lineWidth = 0.5; x.stroke(); }
    }, R * 1.3);
    // the hinges' arms: as they are, all in the dark steel of their sides, and lying on
    // the shut door with the shadow they throw. And the pins, which stay where they are
    const armsArt = (x) => {
      for (const dy of [-HY, HY]) {
        x.save(); x.translate(HX, dy);
        if (P.arm) x.drawImage(P.arm, ARM.x, ARM.y, ARM.w, ARM.h);
        else { x.beginPath(); x.arc(67.5, 0, 11, -2.4, 2.4); x.lineTo(-5, 8.2); x.lineTo(-5, -8.2); x.closePath(); x.fillStyle = '#2b6351'; x.fill(); x.strokeStyle = '#a67c3e'; x.lineWidth = 2; x.stroke(); x.beginPath(); x.arc(67.5, 0, 4.6, 0, TAU); x.fillStyle = '#e0ba74'; x.fill(); }
        x.restore();
      }
    };
    const AX = HX + ARM.x - 1, AY = HY - ARM.y + 1, armBox = [AX, -AY, HX + ARM.x + ARM.w + 1, AY];
    const arms = layer(...armBox, armsArt), armNow = document.createElement('canvas'); armNow.width = arms.c.width; armNow.height = arms.c.height;
    const armSide = layer(...armBox, (x) => { armsArt(x); x.globalCompositeOperation = 'source-in'; const g = x.createLinearGradient(0, -AY, 0, AY); g.addColorStop(0, '#2c3f33'); g.addColorStop(1, '#0c1a14'); x.fillStyle = g; x.fillRect(AX, -AY, ARM.w + 2, AY * 2); });
    const armsFlat = layer(AX - 8, -AY - 8, HX + ARM.x + ARM.w + 12, AY + 14, (x) => { x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 5 * R; x.shadowOffsetX = 1.4 * R; x.shadowOffsetY = 3 * R; put(x, layer(...armBox, armsArt)); });
    const pins = layer(HX - 14, -HY - 32, HX + 16, HY + 36, (x) => {
      x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 5 * R; x.shadowOffsetX = 1.6 * R; x.shadowOffsetY = 2.4 * R;
      for (const dy of [-HY, HY]) {
        if (P.pin) x.drawImage(P.pin, HX - PIN.w / 2, dy - PIN.h / 2, PIN.w, PIN.h);
        else { rr(x, HX - 6.5, dy - 22, 13, 44, 4); const g = x.createLinearGradient(HX - 7, 0, HX + 7, 0); g.addColorStop(0, '#4f381a'); g.addColorStop(0.35, '#e6c481'); g.addColorStop(0.6, '#a67c3e'); g.addColorStop(1, '#3b2912'); x.fillStyle = g; x.fill(); }
      }
    });
    // the frame's inner rim, over the light that leaks round the door
    const rim = disc(FI + 2, (x) => {
      const g = x.createRadialGradient(0, 0, FI - 7, 0, 0, FI + 1);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.62)'); annulus(x, FI + 0.5, FI - 7); x.fillStyle = g; x.fill();
    });
    // inside: shelves of cash in warm light
    const inside = disc(FI, (x) => {
      x.save(); circle(x, FI); x.clip(); x.fillStyle = '#0d2b21'; x.fillRect(-FI, -FI, FI * 2, FI * 2);
      const I = FI * 1.04; if (P.inside) x.drawImage(P.inside, -I, -I, I * 2, I * 2);
      else for (let s = 0; s < 4; s++) { x.fillStyle = '#3f9d74'; x.fillRect(-FI, -100 + s * 56, FI * 2, 34); x.fillStyle = '#4d3c22'; x.fillRect(-FI, -66 + s * 56, FI * 2, 6); }
      x.globalCompositeOperation = 'lighter'; glow(x, 0, -8, 112, [255, 196, 96], 0.17); x.globalCompositeOperation = 'source-over';
      const g = x.createRadialGradient(0, 0, FI * 0.6, 0, 0, FI);
      g.addColorStop(0, 'rgba(3,20,14,0)'); g.addColorStop(1, 'rgba(3,20,14,.82)'); x.fillStyle = g; x.fillRect(-FI, -FI, FI * 2, FI * 2);
      x.restore();
    });
    // the door, cut out of the wall
    const face = disc(DR + 1, (x) => { circle(x, DR); x.save(); x.clip(); if (P.wall) painted(x); else plainWall(x); x.restore(); circle(x, DR - 0.4); x.strokeStyle = 'rgba(4,14,10,.8)'; x.lineWidth = 0.9; x.stroke(); });
    const dial = disc(DISC, (x) => {              // the combination dial turns with the wheel
      for (let i = 0; i < 100; i++) {
        const a = -Math.PI / 2 + (i / 100) * TAU, big = i % 10 === 0, r = big ? 87.5 : i % 5 === 0 ? 90 : 92.2;
        x.beginPath(); x.moveTo(Math.cos(a) * 95.5, Math.sin(a) * 95.5); x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        x.strokeStyle = big ? 'rgba(240,208,142,.9)' : 'rgba(196,160,100,.5)'; x.lineWidth = big ? 1.5 : 0.8; x.stroke();
      }
    });
    const wheelArt = (x) => {
      const w = WH * 1.02 * 2;
      if (P.wheel) { x.drawImage(P.wheel, -w / 2, -w / 2, w, w); return; }
      for (let i = 0; i < 5; i++) { x.save(); x.rotate(-Math.PI / 2 + (i / 5) * TAU); x.fillStyle = '#8b948c'; x.fillRect(14, -4.6, WH - 24, 9.2); x.beginPath(); x.arc(WH - 9, 0, 9, 0, TAU); x.fillStyle = '#c39a55'; x.fill(); x.restore(); }
      circle(x, 19.5); x.fillStyle = '#7d877f'; x.fill(); circle(x, 14); x.fillStyle = '#2f5a45'; x.fill();
    };
    const spokes = disc(WH + 3, wheelArt);
    const spokeShade = disc(WH + 14, (x) => {    // its shadow: the wheel all in black, soft at the edges
      const c = layer(-WH - 3, -WH - 3, WH + 3, WH + 3, (y) => { wheelArt(y); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#02100b'; y.fillRect(-WH - 3, -WH - 3, WH * 2 + 6, WH * 2 + 6); });
      x.shadowColor = 'rgba(0,0,0,.9)'; x.shadowBlur = 6 * R; put(x, c);
    });
    const hub = disc(26, (x) => {               // the mark on it stays upright
      x.save(); x.shadowColor = 'rgba(52,211,153,.95)'; x.shadowBlur = 8 * R; x.scale(20, 20); x.fillStyle = '#34D399'; drawMark(x); x.restore();
      const g = x.createLinearGradient(0, -0.5, 0, 0.5); g.addColorStop(0, '#b8ffe6'); g.addColorStop(1, '#22c993');
      x.save(); x.scale(20, 20); x.fillStyle = g; drawMark(x); x.restore();
    });
    // a bolt, its lamp lit red, or green once it is open. The light falls on it from
    // above: the ones on the left are turned over, or it would come from below
    const B = BOLT, boltPic = (open, over) => layer(-3, -B.high / 2 - 4, B.len + 3, B.high / 2 + 4, (x) => {
      if (over) x.scale(1, -1);
      const h = B.high / 2, bolt = () => { if (P.bolt) x.drawImage(P.bolt, 0, -h, B.len, B.high); else { rr(x, 0, -h * 0.9, B.len, B.high * 0.9, 4); x.fillStyle = '#5d6f66'; x.fill(); } };
      x.save(); x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 3.4 * R; x.shadowOffsetY = 1.8 * R; bolt(); x.restore();
      const lx = B.lamp * B.len, g = B.glass * B.len, c = open ? MINT : RED;
      x.save(); x.beginPath(); x.arc(lx, 0, g, 0, TAU); x.clip();
      const q = x.createRadialGradient(lx, 0.4, 0.2, lx, 0, g); q.addColorStop(0, open ? 'rgba(235,255,247,.98)' : 'rgba(255,226,222,.96)'); q.addColorStop(0.45, rgba(c, 0.82)); q.addColorStop(1, rgba(lerpC(c, [0, 0, 0], 0.45), 0.55));
      x.fillStyle = q; x.fillRect(lx - g, -g, g * 2, g * 2); x.restore();
      x.save(); x.globalCompositeOperation = 'lighter'; glow(x, lx, 0, 10.5, c, open ? 0.62 : 0.42); x.restore();
    }, R * 1.4);
    // one light of the ring, lit
    const led = (c) => layer(-13, -13, 13, 13, (x) => {
      glow(x, 0, 0, 13, c, 0.62);
      ledBar(x); x.fillStyle = rgba(c, 1); x.fill();
      x.globalAlpha = 0.45; rr(x, -2.6, -0.9, 5.2, 1.8, 0.8); x.fillStyle = '#fff'; x.fill();
    }, R * 1.2);
    // one bill, front: the app's own (cash-bill.png's look), sharper at size
    const bill = layer(0, 0, 64, 32, (x) => {
      const gr = x.createLinearGradient(0, 0, 64, 0);
      gr.addColorStop(0, '#15795a'); gr.addColorStop(0.3, '#2aa77e'); gr.addColorStop(0.5, '#34d399'); gr.addColorStop(0.7, '#2aa77e'); gr.addColorStop(1, '#15795a');
      rr(x, 0, 0, 64, 32, 3.4); x.fillStyle = gr; x.fill();
      rr(x, 3.6, 3.4, 56.8, 25.2, 3); x.strokeStyle = 'rgba(214,255,240,.62)'; x.lineWidth = 1.2; x.stroke();
      x.fillStyle = 'rgba(214,255,240,.38)';
      for (const [a, b] of [[8.6, 8.2], [51, 8.2], [8.6, 21.4], [51, 21.4]]) { rr(x, a, b, 4.4, 2.6, 1); x.fill(); }
      x.beginPath(); x.arc(32, 16, 10.2, 0, TAU); x.fillStyle = '#0d5a42'; x.fill();
      x.lineWidth = 0.8; x.strokeStyle = 'rgba(214,255,240,.4)'; x.stroke();
      x.save(); x.translate(32, 16); x.scale(14.6, 14.6); x.fillStyle = '#7ff5cf'; drawMark(x); x.restore();
    }, R * 1.6);
    // a stack of cash, with the mark on its band
    const loot = layer(-2, -3, LOOT.w + 3, LOOT.h + 4, (x) => {
      x.save(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 3 * R; x.shadowOffsetY = 1.2 * R;
      if (P.cash) x.drawImage(P.cash, 0, 0, LOOT.w, LOOT.h); else { rr(x, 0, 2, LOOT.w, LOOT.h - 2, 2); x.fillStyle = '#4fae83'; x.fill(); x.fillStyle = '#e9e0c8'; x.fillRect(LOOT.w * 0.42, 2, LOOT.w * 0.19, LOOT.h - 2); }
      x.restore(); x.save(); x.translate(LOOT.w * 0.525, LOOT.h * 0.655); x.scale(7.6, 7.6); x.fillStyle = '#0d5a42'; drawMark(x); x.restore();
    }, R * 1.3);
    // a flat picture of the whole door, to bend in perspective as it swings
    const door = document.createElement('canvas'); door.width = door.height = Math.ceil((DR + 2) * 2 * R);
    return { wall, strap, arms, armSide, armNow, armsFlat, pins, rim, inside, face, dial, spokes, spokeShade, hub, bolt: [[boltPic(false, false), boltPic(false, true)], [boltPic(true, false), boltPic(true, true)]], mint: led(MINT), gold: led(GOLD), bill, loot, door };
  }

  const billRnd = rng(41);
  const bills = Array.from({ length: 150 }, (_, i) => ({
    at: CRACK.bills + Math.pow(i / 150, 0.9) * 3.2, a: billRnd() * TAU, v: 50 + billRnd() * 130, up: 26 + billRnd() * 66, w: 26 + billRnd() * 36,
    spin: (billRnd() - 0.5) * 3.4, flip: 3 + billRnd() * 7, ph: billRnd() * TAU, life: 2.5 + billRnd() * 1.1,
  }));

  // ---- what happens -------------------------------------------------------------
  const put = (x, L) => x.drawImage(L.c, L.x0, L.y0, L.w, L.h);
  const spin = (t, amount, d, e, t0 = t) => go(wheel, wheel.b + amount, t0, d, e, t);

  // The network's difficulty now: where a block is, and so every lock
  function setNet(d) {
    if (!(d > 0) || d === net) return;
    const first = !net; net = d; dirty = true;
    if (first && best) settle(0);
  }
  // Everything where it belongs for the best try on this vault, at once
  function settle(t) {
    const f = nearBlock(best, net), n = locksOpened(best, net);
    fill.a = fill.b = f; fill.t0 = -1e9;
    locks.forEach((l, j) => { l.a = l.b = j < n && j < LOCK_COUNT - 1 ? 1 : 0; l.t0 = -1e9; });
    void t; dirty = true;
  }
  // First sight of a rental, or a different one: no animation
  function load({ best: b = 0, cracked: c = 0 } = {}) {
    best = b; cracked = c; waiting = 0; crack = null; steps = []; queue.length = 0; runs.length = 0; shakes = [];
    pile.a = pile.b = c; pile.t0 = -1e9;
    settle(0);
  }
  // Open the locks a best try has earned; a lock once open stays open until a
  // new vault, though the difficulty (and so every lock) moves a little
  function earn(t, wait = 0) {
    const n = Math.min(locksOpened(best, net), LOCK_COUNT - 1);
    let k = 0;
    locks.forEach((l, j) => { if (j < n && l.b < 1) { go(l, 1, t + wait + 0.09 * k++, 0.32, EASE.back, t); shakes.push(l.t0); } });
    const f = nearBlock(best, net);
    if (f > fill.b) go(fill, f, t + wait * 0.4, 0.55, EASE.out, t);
  }
  // A share landed: a try at the combination
  function share(sd, t) {
    if (!(sd > 0)) return;
    if (crack) { waiting = Math.max(waiting, sd); return; }   // it counts for the next vault
    const isBest = sd > best;
    if (isBest) best = sd;
    dirty = true;
    if (calm) { if (isBest) settle(t); return; }
    const f = Math.max(nearBlock(sd, net), 0.05), run = 0.14 + 0.36 * f;
    turn = -turn;
    spin(t, turn * (0.5 + f * 1.6), 0.34, EASE.back);
    runs.push({ t0: t, f, run, best: isBest && f > 0.12 });
    if (runs.length > 7) runs.shift();
    if (isBest) earn(t, run);
    return view && { x: view.cx + turn * (26 + 22 * f) * view.s, y: view.cy - 34 * view.s };      // 3.9.54: over the wheel, to the side it was turned: how good it was (useRentalScene.js)
  }
  const after = (sd) => 0.1 + 0.3 * Math.max(nearBlock(sd, net), 0.05);
  // A block: the vault opens, pays out, shuts and sets a new combination
  function block(t, amount) {
    if (crack) { queue.push(amount); return; }
    dirty = true;
    crack = { t0: t, amount: amount || '' };
    noteT0 = -1e9;
    const T = (s) => t + s;
    if (calm) {
      steps = [
        [t, () => { locks.forEach((l) => go(l, 1, t, 0.001, EASE.io)); fill.a = fill.b = 1; }],
        [T(8), () => { cracked++; pile.a = pile.b = cracked; best = waiting; waiting = 0; crack = null; settle(T(8)); next(T(8)); }],
      ];
      return;
    }
    const run = 0.42;
    runs.push({ t0: t, f: 1, run, best: true });
    go(fill, 1, t, 0.5, EASE.out);
    spin(t, turn * 1.2, 0.34, EASE.back);
    steps = [
      [T(0.36), () => spin(T(0.36), 11, 1.3, EASE.io)],
      [T(CRACK.unlock), () => { locks.forEach((l, j) => { if (l.b < 1) go(l, 1, T(CRACK.unlock) + (j === LOCK_COUNT - 1 ? 0 : 0.03 * j), 0.32, EASE.back); }); flash = T(CRACK.unlock); shakes.push(T(CRACK.unlock)); }],
      [T(CRACK.closed - 0.1), () => { cracked++; go(pile, cracked, T(CRACK.closed - 0.1), 0.6, EASE.drop); shakes.push(T(CRACK.closed)); }],
      [T(CRACK.closed), () => {
        const c = T(CRACK.closed);
        best = 0; noteT0 = c;
        go(fill, 0, c, 0.9, EASE.io);
        locks.forEach((l, j) => go(l, 0, c + 0.1 + 0.11 * (LOCK_COUNT - 1 - j), 0.42, EASE.io, c));
        spin(c, -13, 1.6, EASE.io, c + 0.1);
      }],
      [T(CRACK.end), () => { crack = null; best = waiting; waiting = 0; if (best) earn(T(CRACK.end)); next(T(CRACK.end)); }],
    ];
  }
  function next(t) { if (queue.length) block(t, queue.shift()); }

  // ---- one frame ------------------------------------------------------------------
  function drawLocks(x, t) {
    LOCKS.forEach((f, j) => {
      const o = at(locks[j], t);
      for (const a of boltsAt(j)) { x.save(); x.rotate(a); x.translate(mix(BOLT.shut, BOLT.open, o), 0); put(x, art.bolt[o > 0.5 ? 1 : 0][Math.cos(a) < -0.001 ? 1 : 0]); x.restore(); }
    });
  }
  function drawStraps(x) { LOCKS.forEach((f, j) => { for (const a of boltsAt(j)) { x.save(); x.rotate(a); if (Math.cos(a) < -0.001) x.scale(1, -1); put(x, art.strap); x.restore(); } }); }
  function drawDoorFlat(x, t) {
    put(x, art.face);
    const wa = at(wheel, t);
    x.save(); x.rotate(wa); put(x, art.dial); x.restore();
    x.beginPath(); x.moveTo(-5.4, -107); x.lineTo(5.4, -107); x.lineTo(0, -96.5); x.closePath(); x.fillStyle = '#FCD34D'; x.fill(); x.strokeStyle = 'rgba(27,20,9,.8)'; x.lineWidth = 0.8; x.stroke();
    if (view.plate) {                       // which vault this is, on a plate at the bottom
      const label = `${text.vault} ${cracked + 1}`;
      x.font = `700 9.5px ${FD}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      const w = clamp(x.measureText(label).width + 16, 52, 84);
      rr(x, -w / 2, 75.5, w, 16.4, 3); const gr = x.createLinearGradient(0, 75.5, 0, 92);
      gr.addColorStop(0, '#0b2d24'); gr.addColorStop(1, '#071d17'); x.fillStyle = gr; x.fill();
      x.strokeStyle = 'rgba(224,186,116,.8)'; x.lineWidth = 0.9; x.stroke();
      x.fillStyle = '#f3dfb4'; x.fillText(label, 0, 84.4, 74);
    }
    drawLocks(x, t);
    x.save(); x.translate(3.5, 6.5); x.rotate(wa); x.globalAlpha = 0.6; put(x, art.spokeShade); x.restore();
    x.save(); x.rotate(wa); put(x, art.spokes); x.restore();
    put(x, art.hub);
  }
  function drawBill(x, px, py, w, rot, flip, alpha) {
    const c = Math.cos(flip), h = w / 2;
    x.save(); x.globalAlpha = alpha; x.translate(px, py); x.rotate(rot); x.scale(1, Math.max(Math.abs(c), 0.07));
    x.drawImage(art.bill.c, -w / 2, -h / 2, w, h);
    const shade = c < 0 ? 0.34 : 0.26 * (1 - Math.abs(c));
    if (shade > 0.02) { x.globalAlpha = alpha * shade; x.fillStyle = '#03231a'; rr(x, -w / 2, -h / 2, w, h, w * 0.05); x.fill(); }
    x.restore();
  }
  function drawSwinging(x, t, th, open) {
    x.save(); x.globalCompositeOperation = 'lighter'; glow(x, 18, 0, 210, [255, 224, 140], 0.42 * open); x.restore();
    const R = view.dpr * view.s, E = DR + 2, d = art.door, dx = d.getContext('2d');
    dx.setTransform(1, 0, 0, 1, 0, 0); dx.clearRect(0, 0, d.width, d.height); dx.setTransform(R, 0, 0, R, E * R, E * R); drawDoorFlat(dx, t);
    const c = Math.cos(th), s = Math.sin(th);
    // u: how far from the pins, v: how far down, k: how far behind the door's face
    const pt = (u, v, k) => { const X = HX + u * c + k * s, Z = u * s - k * c, q = DEEP / (DEEP - Z); return [X * q, v * q]; };
    const ring = (k, r) => { x.beginPath(); for (let i = 0; i <= 56; i++) { const a = (i / 56) * TAU, p = pt(-HX + Math.cos(a) * r, Math.sin(a) * r, k); if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); } x.closePath(); };
    for (let k = THICK; k >= 0; k -= 1.5) {       // its thick edge, stepped like a real one
      const step = k > THICK * 0.62 ? 0.90 : k > THICK * 0.3 ? 0.95 : 1, v = 0.35 + 0.5 * (1 - k / THICK) + (k % 9 < 1.5 ? -0.22 : 0);
      const eg = x.createLinearGradient(0, -DR, 0, DR), lo = lerpC([8, 26, 20], [44, 74, 58], clamp(v, 0, 1)), hi = lerpC([30, 62, 50], [150, 168, 124], clamp(v, 0, 1));
      eg.addColorStop(0, rgba(lo, 1)); eg.addColorStop(0.32, rgba(hi, 1)); eg.addColorStop(0.62, rgba(lerpC(lo, hi, 0.6), 1)); eg.addColorStop(1, rgba(lerpC([6, 22, 17], lo, 0.5), 1));
      ring(k, DR * step); x.fillStyle = eg; x.fill();
    }
    // a flat picture, bent into place strip by strip. from: how far from the pins it begins
    const bend = (pic, N, from, w, half, k, sx, sy, sw, sh) => {
      for (let i = 0; i < N; i++) {
        const u0 = from + (i / N) * w, u1 = u0 + w / N, a = pt(u0, -half, k), b = pt(u1, -half, k), e = pt((u0 + u1) / 2, -half, k);
        if (b[0] > a[0]) x.drawImage(pic, sx + (i / N) * sw, sy, sw / N + 1, sh, a[0], e[1], b[0] - a[0] + 0.7, -e[1] * 2);
      }
    };
    bend(d, 76, -HX - DR, DR * 2, DR, 0, 2 * R, 2 * R, DR * 2 * R, DR * 2 * R);
    ring(0, DR); x.fillStyle = `rgba(2,14,10,${0.5 * s})`; x.fill();
    ring(0, DR - 0.6); x.strokeStyle = `rgba(255,236,170,${0.75 * open})`; x.lineWidth = 1.4; x.stroke();
    // the hinges' arms on its face, as thick as they are
    const A = art.arms, arm = (pic, k) => bend(pic, 24, A.x0 - HX, A.w, A.h / 2, k, 0, 0, A.c.width - 1, A.c.height);
    for (const k of [0, 0.3, 0.6, 0.9]) arm(art.armSide.c, -ARM.thick * k);
    const n = art.armNow, nx = n.getContext('2d');  // darker as they turn away, like the door
    nx.globalCompositeOperation = 'copy'; nx.globalAlpha = 1; nx.drawImage(A.c, 0, 0);
    nx.globalCompositeOperation = 'source-atop'; nx.globalAlpha = 0.45 * s; nx.drawImage(art.armSide.c, 0, 0);
    arm(n, -ARM.thick);
  }
  // Words over the door, on a dark patch so they read on anything
  function drawWords(x, a, sc, big, small, bigPx, smallPx) {
    if (a <= 0.01) return;
    x.save(); x.globalAlpha = a; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.translate(0, 6); x.scale(sc, sc);
    const gr = x.createRadialGradient(0, 0, 10, 0, 0, 150);
    gr.addColorStop(0, 'rgba(2,20,14,.80)'); gr.addColorStop(0.55, 'rgba(2,20,14,.46)'); gr.addColorStop(1, 'rgba(2,20,14,0)');
    x.save(); x.scale(1, 0.46); x.fillStyle = gr; x.fillRect(-170, -170, 340, 340); x.restore();
    x.lineJoin = 'round'; x.lineWidth = 6; x.strokeStyle = 'rgba(2,20,14,.7)';
    x.font = `700 ${bigPx}px ${FD}`; x.strokeText(big, 0, -2, 300);
    x.fillStyle = '#ECFDF5'; x.shadowColor = 'rgba(52,211,153,.9)'; x.shadowBlur = 14 * view.dpr * view.s; x.fillText(big, 0, -2, 300);
    x.shadowBlur = 0; x.font = `700 ${smallPx}px ${FD}`; x.strokeText(small, 0, smallPx + 4, 280); x.fillStyle = '#FCD34D'; x.fillText(small, 0, smallPx + 4, 280);
    x.restore();
  }

  function frame(x, t) {
    if (!view || !art) return false;
    while (steps.length && steps[0][0] <= t) steps.shift()[1]();
    while (runs.length && t - runs[0].t0 > 1.6) runs.shift();
    shakes = shakes.filter((s) => t - s < 0.5);
    const blk = crack ? t - crack.t0 : -1;
    const calmOpen = calm && crack;
    const th = calmOpen ? SWING : blk > CRACK.shut ? SWING * (1 - EASE.io((blk - CRACK.shut) / (CRACK.closed - CRACK.shut)))
      : blk > CRACK.open ? SWING * EASE.io((blk - CRACK.open) / 1.7) : 0;
    const open = th / SWING, px = 1 / view.s;    // px: one CSS pixel, in vault units
    let shake = 0;
    for (const s of shakes) { const d = t - s; if (d > 0) shake += Math.sin(d * 70) * 2.4 * Math.exp(-d * 9); }

    const k = view.dpr * view.s;
    x.setTransform(k, 0, 0, k, view.cx * view.dpr, view.cy * view.dpr);
    if (shake) put(x, art.wall);
    x.save(); x.translate(shake, shake * 0.4);
    put(x, art.wall);
    LOCKS.forEach((f, j) => {                 // an open lock's socket glows
      const o = clamp(at(locks[j], t), 0, 1); if (o <= 0.4) return;
      for (const a of boltsAt(j)) { x.save(); x.rotate(a); x.globalAlpha = 0.75 * o; rr(x, 126.4, -7.7, 15, 15.4, 2.6); x.strokeStyle = '#34D399'; x.lineWidth = 1.1; x.stroke(); x.restore(); }
    });

    if (th > 0) { x.save(); x.globalAlpha = clamp(open * 3.5, 0, 1); put(x, art.inside); x.restore(); }
    const f = at(fill, t), leak = 0.22 + 0.5 * f * f + (blk > 0 ? 0.6 * EASE.out(blk / 0.6) : 0);
    x.save(); x.globalCompositeOperation = 'lighter'; x.beginPath(); x.arc(0, 0, DR + 0.8, 0, TAU);
    for (const [w, a, c] of [[9, 0.16, GREEN], [4.4, 0.4, [190, 230, 130]], [1.8, 0.9, [255, 240, 180]]]) { x.strokeStyle = rgba(c, a * leak * (1 - open)); x.lineWidth = w; x.stroke(); }
    x.restore();
    put(x, art.rim);

    // the locks' difficulties down the right, the block's at the top
    if (net > 0) {
      const fs = Math.max(9 * px, 10);
      x.textBaseline = 'middle'; x.textAlign = 'left'; x.font = `700 ${fs}px ${FM}`;
      if (view.labels) for (let j = 0; j < LOCK_COUNT - 1; j++) {
        const a = angR(LOCKS[j]), on = at(locks[j], t) > 0.5, c = Math.cos(a), sn = Math.sin(a);
        x.beginPath(); x.moveTo(c * (FO + 0.5), sn * (FO + 0.5)); x.lineTo(c * (FO + 5), sn * (FO + 5)); x.strokeStyle = on ? '#5ff0c0' : 'rgba(134,201,174,.6)'; x.lineWidth = 1.3; x.stroke();
        x.fillStyle = on ? '#a7fbe0' : 'rgba(150,205,183,.9)'; x.fillText(shortDiff(lockAt(j, net)), c * (FO + 7) + 2.5, sn * (FO + 7) + (j === 0 ? 3 : 0));
      }
      x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = `700 ${Math.max(10 * px, 11)}px ${FD}`; x.fillStyle = '#FCD34D';
      x.fillText(`${text.block} ${shortDiff(net)}`, 0, -FO - 7 * Math.max(px, 1));
    }

    // the lights: lit up to the best try, with each share racing up both sides
    for (let i = 0; i < NLED; i++) {
      const p = (i + 0.5) / NLED;
      let b = p - 0.5 / NLED < f ? 0.74 : 0, gold = b && p + 0.5 / NLED >= f ? 1 : 0;
      for (const r of runs) {
        if (p > r.f + 0.5 / NLED) continue;
        const since = t - r.t0 - r.run * (p / r.f); if (since < 0) continue;
        const e = Math.exp(-since / (r.best ? 0.55 : 0.2)); b = Math.max(b, e); if (r.best && e > 0.3) gold = Math.max(gold, e);
      }
      if (blk > (calm ? -0.5 : 0.4) && blk < CRACK.closed) { const w = calm ? 1 : 0.5 + 0.5 * Math.sin(t * 9 - p * 14); b = Math.max(b, 0.45 + 0.55 * w); gold = w; }
      if (b < 0.03) continue;
      for (const a of [angL(p), angR(p)]) {
        x.save(); x.translate(Math.cos(a) * LED, Math.sin(a) * LED); x.rotate(a + Math.PI / 2);
        if (gold < 0.99) { x.globalAlpha = clamp(b, 0, 1) * (1 - gold); put(x, art.mint); }
        if (gold > 0.01) { x.globalAlpha = clamp(b, 0, 1) * gold; put(x, art.gold); }
        x.restore();
      }
    }

    // what this rental has already taken, stacked beside the door
    const have = at(pile, t);
    if (have > 0.01) {
      const n = Math.ceil(have - 1e-6), shown = Math.min(n, 6), w = LOOT.w, h = LOOT.h * 0.785, L = view.left + 17 * px, B = view.floor - 5 * px;
      const spots = [[0, 0], [1, 0], [0.5, 1], [2, 0], [1.5, 1], [1, 2]];
      const sw = (shown < 2 ? 1 : shown < 4 ? 2 : 3) * (w - 1) + 8, sg = x.createLinearGradient(0, B, 0, B + 5);   // the shelf it sits on
      sg.addColorStop(0, '#e0ba74'); sg.addColorStop(0.4, '#a67c3e'); sg.addColorStop(1, '#4f381a');
      x.globalAlpha = clamp(have * 4, 0, 1); x.fillStyle = 'rgba(0,0,0,.4)'; rr(x, L - 4, B + 2.5, sw, 5, 2); x.fill(); x.fillStyle = sg; rr(x, L - 5, B, sw, 4.6, 1.6); x.fill(); x.globalAlpha = 1;
      for (let i = 0; i < shown; i++) {
        const [c, r] = spots[i], fall = i === n - 1 && n <= 6 ? (1 - clamp(have - (n - 1), 0, 1)) * 120 : 0;
        x.save(); x.translate(L + c * (w - 1), B - r * h - LOOT.h + 1 - fall); if (fall > 100) x.globalAlpha = 0; put(x, art.loot); x.restore();
      }
      if (n > 6) { x.font = `700 ${11 * px}px ${FM}`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillStyle = '#FCD34D'; x.fillText('×' + n, L + 3 * w + 4, B - 8); }
    }

    if (th <= 0.001) { drawDoorFlat(x, t); drawStraps(x); put(x, art.armsFlat); }
    else { drawStraps(x); drawSwinging(x, t, th, open); }
    put(x, art.pins);

    if (blk > 1.2 && !calm) {
      const fade = blk > CRACK.shut - 0.6 ? 1 - EASE.io(blk - CRACK.shut + 0.6) : 1;
      if (fade > 0) for (const b of bills) {
        const d = blk - b.at; if (d < 0) continue;
        const age = d % (b.life + 0.5); if (age > b.life) continue;
        const q = age / b.life, z = 0.35 + 1.05 * q;
        drawBill(x, 22 + Math.cos(b.a) * b.v * age * (0.6 + q), Math.sin(b.a) * b.v * 0.55 * age - b.up * age + 46 * age * age,
          b.w * z, b.ph + b.spin * age, b.ph + b.flip * age, clamp(age * 5, 0, 1) * clamp((1 - q) * 4, 0, 1) * fade);
      }
      drawWords(x, EASE.out((blk - CRACK.title) / 0.45) * fade, mix(1.35, 1, EASE.back((blk - CRACK.title) / 0.5)), text.open, crack.amount, 38, 25);
    }
    if (calmOpen) drawWords(x, 1, 1, text.open, crack.amount, 38, 25);
    const n = t - noteT0;                     // the door is shut again: a new vault
    if (n > 0.25 && n < 3.1) drawWords(x, EASE.out((n - 0.25) / 0.3) * (1 - EASE.io((n - 2.5) / 0.6)), 1, `${text.vault} ${cracked + 1}`, text.fresh, 30, 15);
    const fl = t - flash;
    if (fl > -0.08 && fl < 0.8) { x.fillStyle = `rgba(220,255,240,${0.5 * Math.exp(-(fl + 0.08) * 7)})`; x.fillRect(view.x0 - 9, view.y0 - 9, view.x1 - view.x0 + 18, view.y1 - view.y0 + 18); }
    x.restore();

    dirty = false;
    return busy(t);
  }
  // Is anything still moving? When not, the card stops drawing until the next share
  function busy(t) {
    return dirty || !!crack && !calm || steps.length > 0 && !calm || runs.length > 0 || shakes.length > 0 || t - noteT0 < 3.2
      || moving(fill, t) || moving(wheel, t) || moving(pile, t) || locks.some((l) => moving(l, t));
  }
  return {
    resize, setNet, load, share, after, block, frame, busy,
    // the paintings: { wall, inside, wheel, bolt, cash, pin, arm, leaf }, pictures that have loaded
    setArt: (a) => { pics = a || null; if (view) art = paint(view); dirty = true; },
    setCalm: (v) => { calm = !!v; dirty = true; },
    setText: (o) => { Object.assign(text, o || {}); dirty = true; },
    // paying: from a block until the door has shut again
    state: (t) => ({ best, cracked, celebrating: !!crack, paying: !!crack && t - crack.t0 < (calm ? 8 : CRACK.closed), open: locks.filter((l) => at(l, t) > 0.5).length }),
  };
}
