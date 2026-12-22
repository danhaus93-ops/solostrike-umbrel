// The vault on LoneStrike Cash's "Crack the Vault" card (3.9.31): the scene,
// drawn on a canvas. No React in here; VaultCard.jsx feeds it.
//
// Every share a rental sends is a try at the combination: the wheel turns, and
// light races up both sides of the ring to how hard that share was. The ring
// stays lit up to the best try. Five locks hold the door, each 10x harder than
// the one below it, and the best try has opened the ones under it. A block
// opens the last lock, at the top: the door swings open and the cash pours out.
// Then the door shuts, the locks close again and a new combination is set,
// because the rental is still running and the next block is a new vault. A
// stack of cash stays beside the door for every vault this rental has cracked.

const TAU = Math.PI * 2;
export const LOCK_COUNT = 5;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const EASE = {
  out: (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3),
  io: (t) => { const k = clamp(t, 0, 1); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; },
  back: (t) => { const k = clamp(t, 0, 1), c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
  drop: (t) => { const k = clamp(t, 0, 1); return k < 0.62 ? (k / 0.62) ** 2 : 1 - 0.16 * Math.sin(((k - 0.62) / 0.38) * Math.PI); },
};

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
export function shortDiff(d) {
  for (const [m, u] of [[1e15, 'P'], [1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'K']]) {
    if (d >= m * 0.9995) { const v = d / m; return (v >= 100 ? v.toFixed(0) : v >= 10 ? String(Math.round(v)) : v.toFixed(1)) + ' ' + u; }
  }
  return d >= 1 ? String(Math.round(d)) : d > 0 ? d.toPrecision(2) : '0';
}

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const lerpC = (a, b, t) => [Math.round(mix(a[0], b[0], t)), Math.round(mix(a[1], b[1], t)), Math.round(mix(a[2], b[2], t))];
const MINT = [95, 240, 192], GREEN = [52, 211, 153], GOLD = [252, 211, 77];

// The B of the Cash mark (cash-mark.svg), centered on 0,0 in a box 1 high
const MARK_D = 'M945 1409H972Q1230 1409 1362.5 1319.5Q1495 1230 1495 1055Q1495 935 1428.5 852.5Q1362 770 1226 741Q1397 721 1486.5 633.5Q1576 546 1576 402Q1576 210 1432.0 105.0Q1288 0 1032 0H948V-240H750V0H626V-240H419V0H137V207H327V1216H137V1409H416V1639H619V1409H743V1639H945ZM1198 1015Q1198 1110 1137.5 1150.0Q1077 1190 958 1190H622V841H960Q1085 841 1141.5 884.5Q1198 928 1198 1015ZM1280 425Q1280 623 996 623H622V219H1007Q1149 219 1214.5 270.5Q1280 322 1280 425Z';
let markPath = null;
function drawMark(x) {
  if (!markPath) markPath = new Path2D(MARK_D);
  x.save(); x.scale(1 / 1879, -1 / 1879); x.translate(-856, -699); x.fill(markPath); x.restore();
}

function rr(x, l, t, w, h, r) {
  x.beginPath();
  if (x.roundRect) x.roundRect(l, t, w, h, r); else x.rect(l, t, w, h);   // older Safari: square corners
}
function glow(x, px, py, r, c, a) {
  const gr = x.createRadialGradient(px, py, 0, px, py, r);
  gr.addColorStop(0, rgba(c, a)); gr.addColorStop(0.45, rgba(c, a * 0.35)); gr.addColorStop(1, rgba(c, 0));
  x.fillStyle = gr; x.fillRect(px - r, py - r, r * 2, r * 2);
}

// The ring's sizes, in the vault's own units (it is drawn round 0,0 and scaled)
const FO = 150, FI = 119, LED = 143, DR = 114, WH = 60, NLED = 34, DEEP = 640, THICK = 30;
const LOCKS = Array.from({ length: LOCK_COUNT }, (_, j) => (j + 1) / LOCK_COUNT);
const angL = (f) => Math.PI / 2 + f * Math.PI, angR = (f) => Math.PI / 2 - f * Math.PI;
const FD = "'Chakra Petch','Rajdhani',sans-serif", FM = "'JetBrains Mono',ui-monospace,Menlo,monospace";

// a value on its way somewhere: from a to b, starting at t0, over d seconds
const tween = (v) => ({ a: v, b: v, t0: -1e9, d: 0.001, e: EASE.io });
const at = (w, t) => mix(w.a, w.b, w.e((t - w.t0) / w.d));
const go = (w, v, t0, d, e, now = t0) => { w.a = at(w, now); w.b = v; w.t0 = t0; w.d = d; w.e = e; };
const moving = (w, t) => t < w.t0 + w.d;

// How a block plays out, in seconds after it lands
export const CRACK = { unlock: 0.5, open: 1.15, bills: 2.05, title: 3.0, shut: 8.8, closed: 9.95, end: 11.9 };

export function createVault(options = {}) {
  const text = { open: 'VAULT OPEN', block: 'BLOCK', vault: 'VAULT', fresh: 'NEW COMBINATION', ...(options.text || {}) };
  let calm = !!options.calm;             // reduced motion: no races, no swinging door
  let view = null, art = null;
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
    const R = v.dpr * v.s, noise = rng(77), jitter = Array.from({ length: 97 }, () => noise());
    // a picture of part of the scene, drawn once: rect x0,y0..x1,y1 in vault units
    const layer = (x0, y0, x1, y1, draw, k = R) => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil((x1 - x0) * k)); c.height = Math.max(1, Math.ceil((y1 - y0) * k));
      const x = c.getContext('2d'); x.scale(k, k); x.translate(-x0, -y0); const T0 = performance.now(); draw(x); x.getImageData(0, 0, 1, 1); (window.__vc = window.__vc || []).push([c.width + 'x' + c.height, Math.round(performance.now() - T0)]);
      return { c, x0, y0, w: c.width / k, h: c.height / k };
    };
    const disc = (r, draw) => layer(-r, -r, r, r, draw);
    function brushed(x, dark, light, L1, L2, gain) {
      if (!x.createConicGradient) {        // Safari before 16.1
        const lg = x.createLinearGradient(-90, -110, 90, 110);
        lg.addColorStop(0, rgba(lerpC(dark, light, 0.7 * gain), 1)); lg.addColorStop(0.5, rgba(lerpC(dark, light, 0.3 * gain), 1)); lg.addColorStop(1, rgba(lerpC(dark, light, 0.15 * gain), 1));
        return lg;
      }
      const gr = x.createConicGradient(0, 0, 0), N = 96;
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * TAU;
        const k = 0.2 + 0.62 * Math.pow(Math.abs(Math.cos(a - L1)), 9) + 0.3 * Math.pow(Math.abs(Math.cos(a - L2)), 16) + 0.10 * (jitter[i % 96] - 0.5);
        gr.addColorStop(i / N, rgba(lerpC(dark, light, clamp(k * gain, 0, 1)), 1));
      }
      return gr;
    }
    const annulus = (x, r1, r0) => { x.beginPath(); x.arc(0, 0, r1, 0, TAU); if (r0) x.arc(0, 0, r0, 0, TAU, true); };
    const grooves = (x, r0, r1, step, a) => {
      for (let r = r0; r < r1; r += step) {
        x.beginPath(); x.arc(0, 0, r, 0, TAU);
        x.strokeStyle = noise() < 0.5 ? `rgba(0,0,0,${a * noise()})` : `rgba(236,253,245,${a * 0.7 * noise()})`; x.lineWidth = 0.6; x.stroke();
      }
    };
    const edge = (x, r, w, hi, lo) => {      // a bevel, lit from the upper left
      const gr = x.createLinearGradient(-r * 0.7, -r * 0.8, r * 0.7, r * 0.8);
      gr.addColorStop(0, `rgba(236,253,245,${hi})`); gr.addColorStop(0.5, 'rgba(120,170,152,.10)'); gr.addColorStop(1, `rgba(0,0,0,${lo})`);
      x.beginPath(); x.arc(0, 0, r, 0, TAU); x.strokeStyle = gr; x.lineWidth = w; x.stroke();
    };
    const bolt = (x, px, py, r) => {
      x.beginPath(); x.arc(px + 0.8, py + 1.3, r * 1.12, 0, TAU); x.fillStyle = 'rgba(0,0,0,.5)'; x.fill();
      const gr = x.createRadialGradient(px - r * 0.45, py - r * 0.5, r * 0.1, px, py, r);
      gr.addColorStop(0, '#d5efe4'); gr.addColorStop(0.45, '#5f8f7f'); gr.addColorStop(1, '#17372d');
      x.beginPath(); x.arc(px, py, r, 0, TAU); x.fillStyle = gr; x.fill();
    };
    const ledBar = (x) => rr(x, -4.9, -2.9, 9.8, 5.8, 1.7);
    const onRing = (x, a, r, draw) => { x.save(); x.translate(Math.cos(a) * r, Math.sin(a) * r); x.rotate(a + Math.PI / 2); draw(); x.restore(); };

    // the wall and the door's frame
    const wall = layer(v.x0, v.y0, v.x1, v.y1, (x) => {
      const { x0, y0, x1, y1 } = v, W = x1 - x0, H = y1 - y0;
      let gr = x.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, '#0f3a2f'); gr.addColorStop(0.55, '#0b2b23'); gr.addColorStop(1, '#071d17');
      x.fillStyle = gr; x.fillRect(x0, y0, W, H);
      const z = Math.max(1, 0.947 / v.s), PW = 190 * z, PH = 110 * z;   // steel plates: a small ring's wall isn't made of small ones
      for (let i = Math.floor(x0 / PW); i * PW < x1; i++) for (let j = Math.floor(y0 / PH); j * PH < y1; j++) {
        const l = i * PW + 1.5, t = j * PH + 1.5, w = PW - 3, h = PH - 3;
        gr = x.createLinearGradient(l, t, l + w * 0.5, t + h);
        gr.addColorStop(0, 'rgba(110,190,162,.13)'); gr.addColorStop(0.5, 'rgba(110,190,162,.03)'); gr.addColorStop(1, 'rgba(0,0,0,.20)');
        rr(x, l, t, w, h, 3); x.fillStyle = gr; x.fill();
        x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 1.6; x.stroke();
        x.beginPath(); x.moveTo(l + 3, t + 1.4); x.lineTo(l + w - 3, t + 1.4); x.strokeStyle = 'rgba(190,240,222,.16)'; x.lineWidth = 1; x.stroke();
        const e = 9 * z;
        for (const [a, b] of [[l + e, t + e], [l + w - e, t + e], [l + e, t + h - e], [l + w - e, t + h - e]]) if (Math.hypot(a, b) > FO + 8) bolt(x, a, b, 2.3 * z);
      }
      glow(x, 0, y0 - 30, 250, [150, 240, 208], 0.20);
      gr = x.createRadialGradient(2, 7, FO - 8, 2, 7, FO + 30);   // the frame's shadow
      gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.fillRect(x0, y0, W, H);
      for (const dy of [-58, 58]) {            // the hinges
        const hx = -FO - 9;
        gr = x.createLinearGradient(hx - 8, 0, hx + 9, 0);
        gr.addColorStop(0, '#0c221c'); gr.addColorStop(0.35, '#9cc9b8'); gr.addColorStop(0.55, '#4b776a'); gr.addColorStop(1, '#0c221c');
        rr(x, hx - 7, dy - 22, 15, 44, 4); x.fillStyle = gr; x.fill(); x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 1; x.stroke();
        for (const k of [-8, 7]) { x.beginPath(); x.moveTo(hx - 7, dy + k); x.lineTo(hx + 8, dy + k); x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 1.4; x.stroke(); }
        rr(x, hx + 4, dy - 9, 26, 18, 3); x.fillStyle = '#28493e'; x.fill();
      }
      annulus(x, FO, FI); x.fillStyle = brushed(x, [13, 38, 31], [170, 214, 196], -2.2, -0.75, 0.62); x.fill();
      x.save(); annulus(x, FO, FI); x.clip(); grooves(x, FI, FO, 0.9, 0.16);
      gr = x.createLinearGradient(0, -FO, 0, FO); gr.addColorStop(0, 'rgba(210,255,238,.10)'); gr.addColorStop(1, 'rgba(0,0,0,.42)'); x.fillStyle = gr; x.fillRect(-FO, -FO, FO * 2, FO * 2); x.restore();
      edge(x, FO - 0.8, 1.8, 0.75, 0.75); edge(x, FI + 0.8, 2, 0.05, 0.1);
      annulus(x, LED + 5.4, LED - 5.4); x.fillStyle = '#04120e'; x.fill();   // the light's channel
      x.beginPath(); x.arc(0, 0, LED + 5.4, 0, TAU); x.strokeStyle = 'rgba(0,0,0,.8)'; x.lineWidth = 1.2; x.stroke();
      x.beginPath(); x.arc(0, 0, LED - 5.4, 0, TAU); x.strokeStyle = 'rgba(200,246,228,.22)'; x.lineWidth = 0.8; x.stroke();
      for (let i = 0; i < NLED; i++) { const p = (i + 0.5) / NLED; for (const a of [angL(p), angR(p)]) onRing(x, a, LED, () => { ledBar(x); x.fillStyle = '#0a2a21'; x.fill(); }); }
      // the sockets the locks slide out of
      LOCKS.forEach((f, j) => { for (const a of j === LOCK_COUNT - 1 ? [angL(1)] : [angL(f), angR(f)]) { x.save(); x.rotate(a); rr(x, 116, -9, 19.5, 18, 4); x.fillStyle = '#020c09'; x.fill(); x.restore(); } });
      x.beginPath(); x.arc(0, 0, FI, 0, TAU); x.fillStyle = '#020b08'; x.fill();
    });
    // the frame's inner rim, over the light that leaks round the door
    const rim = disc(FI + 2, (x) => {
      const gr = x.createRadialGradient(0, 0, FI - 6, 0, 0, FI + 1);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.6)'); annulus(x, FI + 0.5, FI - 6); x.fillStyle = gr; x.fill();
    });
    const brick = (x, l, t, w, h) => {
      const gr = x.createLinearGradient(0, t - 5, 0, t + h);
      gr.addColorStop(0, '#b8f5dd'); gr.addColorStop(0.22, '#49cf9f'); gr.addColorStop(1, '#0f6e50');
      x.beginPath(); x.moveTo(l + 3, t - 5); x.lineTo(l + w - 3, t - 5); x.lineTo(l + w, t); x.lineTo(l, t); x.closePath(); x.fillStyle = '#a9f0d5'; x.fill();
      x.fillStyle = gr; x.fillRect(l, t, w, h);
      for (let y = t + 1.6; y < t + h; y += 1.7) { x.fillStyle = 'rgba(4,50,36,.30)'; x.fillRect(l, y, w, 0.55); }
      x.fillStyle = '#fff3c4'; x.fillRect(l + w * 0.38, t - 5, w * 0.24, h + 5);
      x.save(); x.translate(l + w / 2, t + h / 2 - 1.5); x.scale(h * 0.62, h * 0.62); x.fillStyle = '#0d5a42'; drawMark(x); x.restore();
      x.strokeStyle = 'rgba(0,30,20,.35)'; x.lineWidth = 0.7; x.strokeRect(l, t, w, h);
    };
    // inside: shelves of cash in warm light
    const inside = disc(FI, (x) => {
      x.save(); x.beginPath(); x.arc(0, 0, FI, 0, TAU); x.clip();
      let gr = x.createRadialGradient(0, -6, 4, 0, -6, FI * 1.12);
      gr.addColorStop(0, '#fffbe6'); gr.addColorStop(0.2, '#fde68a'); gr.addColorStop(0.46, '#c9a02f'); gr.addColorStop(0.72, '#27624a'); gr.addColorStop(1, '#07231b');
      x.fillStyle = gr; x.fillRect(-FI, -FI, FI * 2, FI * 2);
      for (let s = 0; s < 4; s++) {
        const y = -58 + s * 47, half = Math.sqrt(Math.max(FI * FI - y * y, 0)) + 14;
        for (let i = -Math.ceil(half / 34); i * 34 < half; i++) {
          brick(x, i * 34 + 1.5, y - 15, 31, 15);
          if ((i + s + 99) % 3) brick(x, i * 34 + 6.5, y - 33, 31, 13);
        }
        x.fillStyle = '#0a3a2c'; x.fillRect(-FI, y, FI * 2, 5); x.fillStyle = 'rgba(255,244,196,.75)'; x.fillRect(-FI, y, FI * 2, 1.1);
      }
      glow(x, 0, -4, 118, [255, 246, 205], 0.66);
      gr = x.createRadialGradient(0, 0, FI * 0.62, 0, 0, FI);
      gr.addColorStop(0, 'rgba(3,26,19,0)'); gr.addColorStop(1, 'rgba(3,26,19,.86)'); x.fillStyle = gr; x.fillRect(-FI, -FI, FI * 2, FI * 2);
      x.restore();
    });
    // the door's face, without its wheel and locks
    const face = disc(DR + 1, (x) => {
      annulus(x, DR); x.fillStyle = brushed(x, [19, 52, 43], [214, 246, 233], -2.05, -0.55, 0.92); x.fill();
      x.save(); annulus(x, DR); x.clip(); grooves(x, 4, DR, 0.8, 0.13);
      let gr = x.createLinearGradient(-40, -DR, 50, DR);
      gr.addColorStop(0, 'rgba(226,255,244,.16)'); gr.addColorStop(0.45, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,14,10,.55)'); x.fillStyle = gr; x.fillRect(-DR, -DR, DR * 2, DR * 2);
      x.restore();
      edge(x, DR - 1, 2.2, 0.9, 0.8); edge(x, DR - 4.5, 1.2, 0.05, 0.05);
      x.beginPath(); x.arc(1.4, 2.4, 84, 0, TAU); x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 4; x.stroke();   // the dial's raised plate
      annulus(x, 84, 77); x.fillStyle = brushed(x, [30, 74, 61], [232, 252, 243], -2.4, -0.9, 0.95); x.fill();
      edge(x, 84, 1.2, 0.9, 0.6); edge(x, 77, 1.4, 0.05, 0.12);
      annulus(x, 77); gr = x.createRadialGradient(-16, -22, 6, 0, 0, 77);
      gr.addColorStop(0, '#14463a'); gr.addColorStop(1, '#06201a'); x.fillStyle = gr; x.fill();
      for (let i = 0; i < LOCK_COUNT * 2; i++) {   // bolt heads round the rim, between the locks
        const a = (i / (LOCK_COUNT * 2)) * TAU;
        bolt(x, Math.cos(a) * 99, Math.sin(a) * 99, 3.3);
      }
    });
    const dial = disc(77, (x) => {              // the combination dial turns with the wheel
      for (let i = 0; i < 100; i++) {
        const a = -Math.PI / 2 + (i / 100) * TAU, big = i % 10 === 0, r = big ? 68.5 : i % 5 === 0 ? 70.5 : 72.4;
        x.beginPath(); x.moveTo(Math.cos(a) * 75, Math.sin(a) * 75); x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        x.strokeStyle = big ? 'rgba(214,255,240,.9)' : 'rgba(134,201,174,.55)'; x.lineWidth = big ? 1.3 : 0.7; x.stroke();
      }
    });
    const wheelArt = (x, flat) => {
      for (let i = 0; i < 5; i++) {
        x.save(); x.rotate(-Math.PI / 2 + (i / 5) * TAU);
        const gr = x.createLinearGradient(0, -5.6, 0, 5.6);
        gr.addColorStop(0, '#2c5548'); gr.addColorStop(0.28, '#f2fffa'); gr.addColorStop(0.5, '#a5cfbf'); gr.addColorStop(0.78, '#3d6a5c'); gr.addColorStop(1, '#0d2a22');
        x.beginPath(); x.moveTo(14, -5.6); x.lineTo(WH - 7, -3.7); x.lineTo(WH - 7, 3.7); x.lineTo(14, 5.6); x.closePath(); x.fillStyle = flat || gr; x.fill();
        const bg = x.createRadialGradient(WH - 5, -2.6, 0.6, WH - 2, 0, 7.6);
        bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.3, '#c4e6d9'); bg.addColorStop(0.75, '#48776a'); bg.addColorStop(1, '#0d2a22');
        x.beginPath(); x.arc(WH - 2, 0, 7.4, 0, TAU); x.fillStyle = flat || bg; x.fill();
        x.restore();
      }
      const gr = x.createRadialGradient(-9, -11, 2, 0, 0, 25);
      gr.addColorStop(0, '#f4fffa'); gr.addColorStop(0.35, '#9cc9b8'); gr.addColorStop(0.8, '#2d5548'); gr.addColorStop(1, '#0c241d');
      x.beginPath(); x.arc(0, 0, 24, 0, TAU); x.fillStyle = flat || gr; x.fill();
    };
    const spokes = disc(WH + 8, (x) => wheelArt(x));
    const spokeShade = disc(WH + 16, (x) => { x.shadowColor = 'rgba(0,0,0,.9)'; x.shadowBlur = 7 * R; x.globalAlpha = 0.8; wheelArt(x, '#010a07'); });
    const hub = disc(30, (x) => {               // its cap keeps the mark upright
      let gr = x.createRadialGradient(-6, -8, 1, 0, 0, 18.5);
      gr.addColorStop(0, '#12594a'); gr.addColorStop(1, '#04201a');
      x.beginPath(); x.arc(0, 0, 18, 0, TAU); x.fillStyle = gr; x.fill(); x.strokeStyle = 'rgba(200,250,230,.55)'; x.lineWidth = 1; x.stroke();
      x.save(); x.shadowColor = 'rgba(52,211,153,.9)'; x.shadowBlur = 9 * R; x.scale(25, 25); x.fillStyle = '#34D399'; drawMark(x); x.restore();
      gr = x.createLinearGradient(0, -0.5, 0, 0.5); gr.addColorStop(0, '#a7fbe0'); gr.addColorStop(1, '#17c08c');
      x.save(); x.scale(25, 25); x.fillStyle = gr; drawMark(x); x.restore();
    });
    const lockPic = (open) => layer(0, 0, 44, 24, (x) => {
      x.fillStyle = 'rgba(0,0,0,.55)'; rr(x, 2, 4.6, 40, 17.6, 6); x.fill();
      const gr = x.createLinearGradient(0, 3, 0, 20);
      gr.addColorStop(0, '#1d4539'); gr.addColorStop(0.22, '#e7fdf4'); gr.addColorStop(0.46, '#9fcbb9'); gr.addColorStop(0.78, '#3a6557'); gr.addColorStop(1, '#0b251e');
      rr(x, 1, 3, 40, 17, 6); x.fillStyle = gr; x.fill(); x.strokeStyle = 'rgba(0,0,0,.65)'; x.lineWidth = 1; x.stroke();
      for (const l of [8, 11.4, 14.8]) { x.fillStyle = 'rgba(0,0,0,.42)'; x.fillRect(l, 5, 1.3, 13); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(l + 1.3, 5, 0.6, 13); }
      x.beginPath(); x.arc(27, 11.5, 4.2, 0, TAU); x.fillStyle = '#04120e'; x.fill();
      glow(x, 27, 11.5, 8.5, open ? MINT : [251, 113, 133], open ? 0.85 : 0.5);
      x.beginPath(); x.arc(27, 11.5, 2.7, 0, TAU); x.fillStyle = open ? '#b8ffe6' : '#fb7185'; x.fill();
    }, R * 1.4);
    // one light of the ring, lit
    const led = (c) => layer(-14, -14, 14, 14, (x) => {
      glow(x, 0, 0, 14, c, 0.6);
      ledBar(x); x.fillStyle = rgba(c, 1); x.fill();
      x.globalAlpha = 0.42; rr(x, -3, -1.2, 6, 2.4, 1.1); x.fillStyle = '#fff'; x.fill();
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
    const loot = layer(-2, -8, 36, 20, (x) => { x.fillStyle = 'rgba(0,0,0,.45)'; rr(x, 1, 13.4, 33, 3.4, 1.6); x.fill(); brick(x, 0, 0, 34, 14.5); }, R * 1.3);
    // a flat picture of the whole door, to bend in perspective as it swings
    const door = document.createElement('canvas'); door.width = door.height = Math.ceil((DR + 2) * 2 * R);
    return { wall, rim, inside, face, dial, spokes, spokeShade, hub, shut: lockPic(false), open: lockPic(true), mint: led(MINT), gold: led(GOLD), bill, loot, door };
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
  }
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
      const o = at(locks[j], t), L = o > 0.5 ? art.open : art.shut;
      for (const a of j === LOCK_COUNT - 1 ? [angL(1)] : [angL(f), angR(f)]) { x.save(); x.rotate(a); x.drawImage(L.c, mix(93, 77.5, o), -12, 44, 24); x.restore(); }
    });
  }
  function drawDoorFlat(x, t) {
    put(x, art.face);
    const wa = at(wheel, t);
    x.save(); x.rotate(wa); put(x, art.dial); x.restore();
    x.beginPath(); x.moveTo(-4.6, -83); x.lineTo(4.6, -83); x.lineTo(0, -74.5); x.closePath(); x.fillStyle = '#FCD34D'; x.fill();
    if (view.plate) {                       // which vault this is, on a plate at the bottom
      const label = `${text.vault} ${cracked + 1}`;
      x.font = `700 9.5px ${FD}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      const w = clamp(x.measureText(label).width + 16, 52, 96);
      rr(x, -w / 2, 90, w, 17, 3); const gr = x.createLinearGradient(0, 90, 0, 107);
      gr.addColorStop(0, '#0b2d24'); gr.addColorStop(1, '#071d17'); x.fillStyle = gr; x.fill();
      x.strokeStyle = 'rgba(190,240,222,.42)'; x.lineWidth = 0.9; x.stroke();
      x.fillStyle = '#c9f5e4'; x.fillText(label, 0, 99.2, 84);
    }
    drawLocks(x, t);
    x.save(); x.translate(3.5, 6.5); x.rotate(wa); x.globalAlpha = 0.55; put(x, art.spokeShade); x.restore();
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
    const hx = -DR - 2, c = Math.cos(th), s = Math.sin(th);
    const pt = (u, v, k) => { const X = hx + u * c + k * s, Z = u * s - k * c, q = DEEP / (DEEP - Z); return [X * q, v * q]; };
    const ring = (k, r) => { x.beginPath(); for (let i = 0; i <= 56; i++) { const a = (i / 56) * TAU, p = pt(DR + Math.cos(a) * r, Math.sin(a) * r, k); if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); } x.closePath(); };
    for (let k = THICK; k >= 0; k -= 1.5) {       // its thick edge, stepped like a real one
      const step = k > THICK * 0.62 ? 0.90 : k > THICK * 0.3 ? 0.95 : 1, v = 0.35 + 0.5 * (1 - k / THICK) + (k % 9 < 1.5 ? -0.22 : 0);
      const eg = x.createLinearGradient(0, -DR, 0, DR), lo = lerpC([10, 34, 27], [120, 150, 116], clamp(v, 0, 1)), hi = lerpC([40, 82, 68], [250, 246, 206], clamp(v, 0, 1));
      eg.addColorStop(0, rgba(lo, 1)); eg.addColorStop(0.32, rgba(hi, 1)); eg.addColorStop(0.62, rgba(lerpC(lo, hi, 0.6), 1)); eg.addColorStop(1, rgba(lerpC([6, 22, 17], lo, 0.5), 1));
      ring(k, DR * step); x.fillStyle = eg; x.fill();
    }
    const N = 76, span = DR * 2, off = 2 * R;
    for (let i = 0; i < N; i++) {
      const u0 = (i / N) * span, u1 = ((i + 1) / N) * span, a = pt(u0, -DR, 0), b = pt(u1, -DR, 0), e = pt((u0 + u1) / 2, -DR, 0);
      x.drawImage(d, off + u0 * R, off, (u1 - u0) * R + 1, span * R, a[0], e[1], b[0] - a[0] + 0.7, -e[1] * 2);
    }
    ring(0, DR); x.fillStyle = `rgba(2,14,10,${0.5 * s})`; x.fill();
    ring(0, DR - 0.6); x.strokeStyle = `rgba(255,236,170,${0.75 * open})`; x.lineWidth = 1.4; x.stroke();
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
    const F0 = performance.now();
    while (steps.length && steps[0][0] <= t) steps.shift()[1]();
    while (runs.length && t - runs[0].t0 > 1.6) runs.shift();
    shakes = shakes.filter((s) => t - s < 0.5);
    const blk = crack ? t - crack.t0 : -1;
    const calmOpen = calm && crack;
    const th = calmOpen ? 1.36 : blk > CRACK.shut ? 1.36 * (1 - EASE.io((blk - CRACK.shut) / (CRACK.closed - CRACK.shut)))
      : blk > CRACK.open ? 1.36 * EASE.io((blk - CRACK.open) / 1.7) : 0;
    const open = th / 1.36, px = 1 / view.s;    // px: one CSS pixel, in vault units
    let shake = 0;
    for (const s of shakes) { const d = t - s; if (d > 0) shake += Math.sin(d * 70) * 2.4 * Math.exp(-d * 9); }

    const k = view.dpr * view.s;
    x.setTransform(k, 0, 0, k, view.cx * view.dpr, view.cy * view.dpr);
    if (shake) put(x, art.wall);
    x.save(); x.translate(shake, shake * 0.4);
    put(x, art.wall);
    LOCKS.forEach((f, j) => {                 // an open lock's socket glows
      const o = clamp(at(locks[j], t), 0, 1); if (o <= 0.4) return;
      for (const a of j === LOCK_COUNT - 1 ? [angL(1)] : [angL(f), angR(f)]) { x.save(); x.rotate(a); x.globalAlpha = 0.5 * o; rr(x, 117, -8, 17.5, 16, 3.4); x.strokeStyle = '#34D399'; x.lineWidth = 1; x.stroke(); x.restore(); }
    });

    if (th > 0) { x.save(); x.globalAlpha = clamp(open * 3.5, 0, 1); put(x, art.inside); x.restore(); }
    const f = at(fill, t), leak = 0.22 + 0.5 * f * f + (blk > 0 ? 0.6 * EASE.out(blk / 0.6) : 0);
    x.save(); x.globalCompositeOperation = 'lighter'; x.beginPath(); x.arc(0, 0, 116.6, 0, TAU);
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
      const n = Math.ceil(have - 1e-6), shown = Math.min(n, 6), w = 36, h = 15.5, L = view.left + 17 * px, B = view.floor - 5 * px;
      const spots = [[0, 0], [1, 0], [0.5, 1], [2, 0], [1.5, 1], [1, 2]];
      const sw = (shown < 2 ? 1 : shown < 4 ? 2 : 3) * (w - 1) + 8, sg = x.createLinearGradient(0, B, 0, B + 5);   // the shelf it sits on
      sg.addColorStop(0, '#9cc9b8'); sg.addColorStop(0.35, '#3d6a5c'); sg.addColorStop(1, '#0c221c');
      x.globalAlpha = clamp(have * 4, 0, 1); x.fillStyle = 'rgba(0,0,0,.4)'; rr(x, L - 4, B + 2.5, sw, 5, 2); x.fill(); x.fillStyle = sg; rr(x, L - 5, B, sw, 4.6, 1.6); x.fill(); x.globalAlpha = 1;
      for (let i = 0; i < shown; i++) {
        const [c, r] = spots[i], fall = i === n - 1 && n <= 6 ? (1 - clamp(have - (n - 1), 0, 1)) * 120 : 0;
        x.save(); x.translate(L + c * (w - 1), B - r * h - 14.5 - fall); if (fall > 100) x.globalAlpha = 0; put(x, art.loot); x.restore();
      }
      if (n > 6) { x.font = `700 ${11 * px}px ${FM}`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillStyle = '#FCD34D'; x.fillText('×' + n, L + 3 * w + 4, B - 8); }
    }

    if (th <= 0.001) {
      x.beginPath(); x.arc(1.5, 3, DR + 1.5, 0, TAU); x.fillStyle = 'rgba(0,0,0,.35)'; x.fill();
      drawDoorFlat(x, t);
    } else drawSwinging(x, t, th, open);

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

    dirty = false; (window.__vf = window.__vf || []).push(Math.round(performance.now() - F0));
    return busy(t);
  }
  // Is anything still moving? When not, the card stops drawing until the next share
  function busy(t) {
    return dirty || !!crack && !calm || steps.length > 0 && !calm || runs.length > 0 || shakes.length > 0 || t - noteT0 < 3.2
      || moving(fill, t) || moving(wheel, t) || moving(pile, t) || locks.some((l) => moving(l, t));
  }
  return {
    resize, setNet, load, share, block, frame, busy,
    setCalm: (v) => { calm = !!v; dirty = true; },
    setText: (o) => { Object.assign(text, o || {}); dirty = true; },
    // paying: from a block until the door has shut again
    state: (t) => ({ best, cracked, celebrating: !!crack, paying: !!crack && t - crack.t0 < (calm ? 8 : CRACK.closed), open: locks.filter((l) => at(l, t) > 0.5).length }),
  };
}
