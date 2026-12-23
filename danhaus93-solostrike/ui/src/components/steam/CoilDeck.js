// The Steampunk theme's Strike Mesh (3.9.37). Gavin: "How will the tesla coils
// sit? will it look right?" So they stand on something: the great gear lies flat, a
// round iron deck, with your coil in the middle and every other pool on Pulse around
// it, ring by ring, each on its own brass plate with a copper pipe along the floor.
// The glass bulbs around a coil are that pool's miners. A share lights its bulb, a
// spark runs down the wire, and lightning jumps from the top of that coil to another.
//
// "How is that gonna scale if we get 50 or 100 or more users?" It grows upward: when a
// circle is full the next one opens on a wider floor below it, so the network becomes
// a tower with your coil at the top, and each floor's coils stay in sight.
//
// "It will move off screen and unable to re center using finger/s." So it turns on its
// axis like the globe does, and never leaves the middle of the card: a finger drags
// what is under it round the tower, and up and down it when close; two fingers zoom
// where they are; zoomed out again, the whole of it is back in the middle.
//
// "Why cant the lights be there for upto 100+ pools? It has zoom." Every pool has its
// bulbs: points of light on a big tower, and bulbs again when you come closer.
//
// Drawn on a 2D canvas, with the same methods as constellation-cube.js, so the Pulse
// card and its simulator use either one (App.jsx, meshRenderer). The coils stay upright.
import { IS_CASH } from '../../coin.js';
import { calm } from './calm.js';
import { SPARK, rng, jag, strike as bolt, glow as shine } from './spark.js';

const ART = IS_CASH ? {
  gear: '/steam/ring-cash.webp?v=4106d386', coil: '/steam/coil-cash.webp?v=25216aaf', coil2: '/steam/coil2-cash.webp?v=07375d75',
  bulb: '/steam/bulb-cash.webp?v=6ebe71bc', plate: '/steam/plate-cash.webp?v=1b6187b7', arm: '/steam/arm-cash.webp?v=a6aeaf16',
} : {
  gear: '/steam/ring.webp?v=45cf95d1', coil: '/steam/coil.webp?v=e7cfcd8f', coil2: '/steam/coil2.webp?v=90c585d7',
  bulb: '/steam/bulb.webp?v=afd6f5e1', plate: '/steam/plate.webp?v=90b4f3c6', arm: '/steam/arm.webp?v=2e9285c8',
};
// each picture's size; foot: where its base touches the floor, top: where its lightning starts (fractions of its height)
const COIL = { own: { w: 201, h: 325, foot: 0.925, top: 0.135, base: 0.45 }, other: { w: 163, h: 303, foot: 0.925, top: 0.115, base: 0.48 } };
const BULB = { w: 105, h: 200, foot: 0.94, glass: 0.36 };
const METAL = IS_CASH ? {
  brass: [[0, '#06120d'], [0.22, '#1d5c46'], [0.42, '#7fd9b4'], [0.6, '#2c7d60'], [1, '#040c09']], iron: [[0, '#030806'], [0.25, '#10241c'], [0.42, '#24443a'], [0.62, '#132a21'], [1, '#020504']], ring: '#3f9a78', pane: 'rgba(10,60,44,.95)', dim: 'rgba(2,14,10,.36)',
  dark: '#0c2d22', pipe: '#1f8a64', light: '#8ff0cb', plate: '#0d1f19', plate2: '#172f27', lamp: '180,255,215' } : {
  brass: [[0, '#140b06'], [0.22, '#6b4421'], [0.42, '#e0b06a'], [0.6, '#8a5a2b'], [1, '#0e0804']], iron: [[0, '#080504'], [0.25, '#241a13'], [0.42, '#433227'], [0.62, '#291d15'], [1, '#050302']], ring: '#a9742f', pane: 'rgba(120,48,8,.95)', dim: 'rgba(14,8,4,.36)',
  dark: '#3a1c0c', pipe: '#b5622c', light: '#f6b987', plate: '#17110d', plate2: '#2c2119', lamp: '255,190,96' };

const loaded = {};
const picture = (k) => {
  if (!loaded[k]) { const im = new Image(); im.decoding = 'async'; im.src = ART[k]; loaded[k] = im; }
  const im = loaded[k];
  return im.complete && im.naturalWidth > 0 ? im : null;
};
// draw again when the pictures are there; returns how to stop waiting
export const whenPainted = (fn) => {
  const wait = Object.keys(ART).filter((k) => !picture(k)).map((k) => loaded[k]);
  wait.forEach((im) => im.addEventListener('load', fn));
  return () => wait.forEach((im) => im.removeEventListener('load', fn));
};
// the bulb switched off: its glass dark
let offBulb = null;
const bulbOff = () => {
  const im = picture('bulb');
  if (offBulb || !im) return offBulb;
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  cv.width = im.naturalWidth; cv.height = im.naturalHeight;
  c.drawImage(im, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  const g = c.createLinearGradient(0, 0, 0, cv.height * 0.72);
  g.addColorStop(0, IS_CASH ? 'rgba(8,30,22,.55)' : 'rgba(40,22,10,.55)'); g.addColorStop(0.8, IS_CASH ? 'rgba(8,30,22,.62)' : 'rgba(44,24,10,.62)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height * 0.72);
  return (offBulb = cv);
};
// a bulb at rest with its glow, as one picture, and the point of light it is from afar:
// hundreds of them cost as many stamps, not as many gradients
const REST = { m: 0.75, w: 60, h: 114 };                                    // margin round it, in bulb heights; the bulb's own size in it
let restBulb = null, dot = null;
const bulbAtRest = () => {
  const off = bulbOff();
  if (restBulb || !off) return restBulb;
  const cv = document.createElement('canvas'), m = REST.m * REST.h, c = cv.getContext('2d'), x = m + REST.w / 2, y = m + REST.h * BULB.glass;
  cv.width = Math.round(REST.w + 2 * m); cv.height = Math.round(REST.h + 2 * m);
  c.drawImage(off, m, m, REST.w, REST.h);
  c.globalCompositeOperation = 'lighter';
  shine(c, x, y + REST.h * 0.05, REST.h * 0.32, METAL.lamp, 0.62); shine(c, x, y, REST.h * 0.7, METAL.lamp, 0.16);
  return (restBulb = cv);
};
// a coil's seat: its brass plate with the shadow under it and the dark of the coil on it
let seat = null;
const plateSeat = () => {
  const im = picture('plate');
  if (seat || !im) return seat;
  const cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = cv.height = 214; c.translate(107, 107);
  c.fillStyle = 'rgba(0,0,0,.42)'; c.beginPath(); c.arc(0, 84 * 0.14, 84 * 1.08, 0, Math.PI * 2); c.fill();
  c.drawImage(im, -107, -107, 214, 214);
  const g = c.createRadialGradient(0, 0, 84 * 0.35, 0, 0, 84 * 0.98); g.addColorStop(0, 'rgba(0,0,0,.72)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 84, 0, Math.PI * 2); c.fill();
  return (seat = cv);
};
// a picture at half, a quarter, an eighth of its size, whichever is just big enough for
// px pixels of height: small things are quick to draw, and smooth
const halves = new Map();
const sized = (im, px) => {
  let list = halves.get(im), k = 0, h = im.naturalHeight || im.height;
  if (!list) halves.set(im, (list = [im]));
  while (h / 2 >= px && k < 4) {
    k++; h /= 2;
    if (!list[k]) { const a = list[k - 1], cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round((a.naturalWidth || a.width) / 2)); cv.height = Math.max(1, Math.round((a.naturalHeight || a.height) / 2)); const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(a, 0, 0, cv.width, cv.height); list[k] = cv; }
  }
  return list[k];
};
const lightDot = () => {
  if (dot) return dot;
  dot = document.createElement('canvas'); dot.width = dot.height = 24;
  const c = dot.getContext('2d'), g = c.createRadialGradient(12, 12, 0, 12, 12, 12);
  g.addColorStop(0, 'rgba(255,250,232,.95)'); g.addColorStop(0.22, `rgba(${METAL.lamp},.85)`); g.addColorStop(0.5, `rgba(${METAL.lamp},.26)`); g.addColorStop(1, `rgba(${METAL.lamp},0)`);
  c.fillStyle = g; c.fillRect(0, 0, 24, 24);
  return dot;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Where n pools stand: yours in the middle of the top floor with the first eight around
// it, then a floor lower and wider for the next fifteen, twenty-two, twenty-nine...
// floors: how many; x, z, r in coil spacings; f: which floor, 1 the top one
// hub: another look's middle one (its radius for the first circle, how wide it and the others are)
export function places(n, hub = null) {
  const out = n > 0 ? [{ x: 0, z: 0, r: 0, a: 0, f: 1, own: true }] : [], radii = [];
  let left = n - 1, f = 0, r = 0;
  while (left > 0) {
    f++;
    const m = Math.min(left, 8 + 7 * (f - 1));
    r += f === 1 ? (hub ? hub.first : 1) + Math.max(0, m - 5) * 0.09 : 1.02;
    radii.push(r);
    // the first circle opens where the fewest coils hide behind another
    const a0 = f === 1 ? (hub ? clearest(m, r, hub) : openest(m, r)) : (f * 0.7) % ((Math.PI * 2) / m);
    for (let i = 0; i < m; i++) { const a = a0 + (i * Math.PI * 2) / m; out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r, a, f, own: false }); }
    left -= m;
  }
  return { list: out, floors: Math.max(1, f), radii: radii.length ? radii : [0] };
}
function openest(m, r) {
  let best = 0, least = Infinity;
  for (let k = 0; k < 40; k++) {
    const a0 = (k / 40) * ((Math.PI * 2) / m), xs = [[0, 0, 0.46]];
    for (let i = 0; i < m; i++) { const a = a0 + (i * Math.PI * 2) / m; xs.push([Math.cos(a) * r, Math.sin(a) * r, 0.3]); }
    let hid = 0;
    for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) { const o = xs[i][2] + xs[j][2] - Math.abs(xs[i][0] - xs[j][0]); if (o > 0) hid += o * (i ? 1 : 1.6); }
    if (hid < least - 1e-6) { least = hid; best = a0; }
  }
  return best;
}

// round a hub: where the fewest stand before its door, or out of sight behind it
function clearest(m, r, { half, door, side }) {
  let best = 0, least = Infinity;
  for (let k = 0; k < 72; k++) {
    const a0 = (k / 72) * ((Math.PI * 2) / m), P = []; let bad = 0;
    for (let i = 0; i < m; i++) { const a = a0 + (i * Math.PI * 2) / m; P.push([Math.cos(a) * r, Math.sin(a) * r]); }
    for (const [x, z] of P) bad += z > 0 ? Math.max(0, door + side - Math.abs(x)) * 2.4 + Math.max(0, half + side - Math.abs(x)) * 0.25 : Math.max(0, half + side - Math.abs(x)) * Math.min(1, -z / (0.5 * r)) * 1.9;
    for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) bad += Math.max(0, 2 * side - Math.abs(P[i][0] - P[j][0])) * (Math.abs(P[i][1] - P[j][1]) < 1.2 * r ? 0.8 : 0.45);
    if (bad < least - 1e-6) { least = bad; best = a0; }
  }
  return best;
}

export const createCoilDeck = (canvas) => createDeck(canvas, null);

// The deck itself: how the pools stand, how it turns under a finger, what is drawn when.
// S: another look's pieces instead of the coils (LoneStrike Cash's Greenback and The
// Vault, components/looks/decks.js); null: the coils above
export function createDeck(canvas, S) {
  const main = canvas && canvas.getContext('2d');
  if (!main) return null;
  let ctx = main;                           // or, while it draws what stands still, that picture's
  const T = S ? S.tower : { ...COIL, high: { own: [1.68, 1.45], other: [1.1, 0.98] } }, M = S ? S.miner.high : { own: 0.36, other: 0.27 };
  const ready = S ? S.ready : () => Object.keys(ART).filter(picture).length;
  ready();
  const quiet = calm();
  const PITCH = (S && S.pitch) || 0.43;                       // how far down the deck is seen from (radians)
  const TILT = [0.24, 0.95];
  let W = 0, H = 0, D = 1, sig = '', gone = false, past = 0, stir = -1e9, slow = false;      // D: how many pixels one of the page's is drawn with
  let yaw = 0, pitch = PITCH, zoom = 1, panY = 0, fly = null, spin = 0;
  let pools = [], floors = [], radii = [0], U = 60, oy = 0, rim = 1, tall = 0, alone = false;
  let bolts = [], runs = [], shown = [], seen = [], nextCorona = 0, corona = [], rest = null, restKey = '', resting = false;
  let due = [], lamp = 0, lit = null, litKey = '';                                // for another look: what lights up a little later; how bright yours is in a picture that stays

  function lay(counts) {
    const n = counts.length, P = places(n, S && S.hub), few = P.floors <= 1, K = P.floors;
    radii = P.radii; alone = n < 2;
    // how high a floor is: as much as the card has room for, its coils in full if it can
    rim = P.radii[K - 1] + (n > 1 ? 0.62 : S && S.hub ? 1.2 : 0.95);
    const s = Math.sin(PITCH), u = (W * 0.474) / rim, room = (H * 0.9) / Math.max(1, u) - rim * s - 0.12 - over(1) - 0.05;
    tall = K > 1 ? clamp(room / (K - 1), 0.55, 1.3) : 0;
    floors = P.radii.map((r, i) => ({ f: i + 1, R: i === K - 1 ? rim : r + 0.55, y: (K - 1 - i) * tall }));
    const taps = P.list.filter((p) => !p.own && p.f === 1).map((p) => p.a);
    pools = P.list.map((p, i) => {
      const r = rng(i + 7), hall = Math.max(0, counts[i] | 0), most = p.own ? (few ? 14 : 8) : few ? 5 : 3, m = Math.min(hall, most), bulbs = [];
      if (p.own) {
        // yours fill the gaps between the pipes, evenly
        const slots = [], g = taps.length, wide = (S && S.wide) || 0.66;
        if (!g) for (let q = 0, c = Math.max(1, Math.min(10, m)); q < c; q++) slots.push([Math.PI / 2 + ((q + 0.5) * Math.PI * 2) / c, wide, q]);
        for (let k = 0; k < g; k++) {
          const a0 = taps[k], gap = (Math.PI * 2) / g, use = gap - 0.62, c = Math.max(1, Math.min(4, Math.round(use / 0.3)));
          for (let q = 0; q < c; q++) slots.push([a0 + gap / 2 + (c > 1 ? (q / (c - 1) - 0.5) * use : 0), wide, Math.abs(q - (c - 1) / 2)]);
        }
        slots.sort((s, t) => s[2] - t[2] || Math.sin(t[0]) - Math.sin(s[0]));
        for (let k = 0; k < m; k++) { const s = slots[k % slots.length]; bulbs.push({ x: Math.cos(s[0]) * (s[1] + Math.floor(k / slots.length) * 0.16), z: Math.sin(s[0]) * (s[1] + Math.floor(k / slots.length) * 0.16) }); }
      } else {
        for (let k = 0; k < m; k++) { const a = p.a + (m > 1 ? (k / (m - 1) - 0.5) * Math.min(3.1, 0.75 * m) : 0.5), q = (S && S.apart) || 0.43; bulbs.push({ x: p.x + Math.cos(a) * q, z: p.z + Math.sin(a) * q }); }
      }
      return { ...p, i, n: hall, y: floors[p.f - 1].y, h: T.high[p.own ? 'own' : 'other'][few ? 0 : 1], bulbs: bulbs.map((b) => ({ ...b, y: floors[p.f - 1].y, h: p.own ? M.own : M.other, lit: -1e9, tone: r() })), hot: -1e9, heat: 0, glow: 0 };
    });
    bolts = []; runs = []; corona = []; due = []; litKey = '';
  }
  // how far up from the middle of the top floor its things reach on the screen
  const over = (many) => (S && S.over ? (alone ? 0 : radii[0] * Math.sin(PITCH)) + S.over[many] * Math.cos(PITCH) : T.high.own[many]);
  function fit() {
    const s = Math.sin(PITCH), c = Math.cos(PITCH), r1 = floors.length ? Math.max(0, floors[0].R - 0.55) : 0;
    const top = floors.length > 1 ? tall * (floors.length - 1) * c + over(1) + 0.05 : Math.max(over(0), r1 * s + T.high.other[0]), bottom = rim * s + 0.12;
    U = Math.min((W * 0.474) / rim, (H * 0.93) / (top + bottom));
    oy = (H + (top - bottom) * U) / 2;
    keep();
  }
  // a point of the deck on the screen; z: how near it is
  const cs = { c: 1, s: 0, p: Math.sin(PITCH), h: Math.cos(PITCH), up: 1 };
  const at = (x, z, y = 0) => { const X = x * cs.c - z * cs.s, Z = x * cs.s + z * cs.c; return { x: W / 2 + X * U * zoom, y: H / 2 + (oy + (Z * cs.p - y * cs.h) * U - H / 2) * zoom + panY, z: Z }; };
  const unit = () => U * zoom;
  // draw something that lies on the deck
  const flat = (x, z, y, turn, fn) => { const p = at(x, z, y); ctx.save(); ctx.translate(p.x, p.y); ctx.scale(1, cs.p); ctx.rotate(yaw + turn); fn(unit()); ctx.restore(); };
  const near = (z) => 1 + (z / Math.max(1, rim)) * 0.05;                    // a little bigger in front
  const box = (p) => { const k = p.own ? T.own : T.other, f = at(p.x, p.z, p.y), h = p.h * unit() * near(f.z) * cs.up, w = (h / cs.up) * (k.w / k.h); return { x: f.x - w / 2, y: f.y - h * k.foot, w, h, z: f.z, top: { x: f.x, y: f.y - h * (k.foot - k.top) }, foot: f }; };

  const strike = (pts, k, w) => bolt(ctx, pts, k, w), glow = (x, y, r, rgb, a) => shine(ctx, x, y, r, rgb, a);
  const away = (x, y, w, h) => x > W || y > H || x + w < 0 || y + h < 0;      // off the card: not drawn

  // ── moving it ──────────────────────────────────────────────────────────
  // Up and down it goes from its top coil to its lowest, no further, and only as far as
  // it is zoomed in: the whole tower on the card is always in the middle.
  function keep() {
    const s = Math.sin(pitch), c = Math.cos(pitch), r1 = floors.length > 1 || pools.length > 1 ? radii[0] : 0, last = radii[radii.length - 1];
    const top = Math.min(-(floors[0] ? floors[0].y : 0) * c - 0.6, -(floors[0] ? floors[0].y : 0) * c - r1 * s - 0.42), low = last * s - 0.42;
    const k = clamp((zoom - 1) / 0.5, 0, 1), w = k * k * (3 - 2 * k), y = (v) => (oy + v * U - H / 2) * zoom;
    panY = clamp(panY, Math.min(0, -y(low)) * w, Math.max(0, -y(top)) * w);
  }
  const most = () => clamp((H * 1.25) / Math.max(1, 1.1 * U), 4, 60);         // a coil a little higher than the card
  const reach = (y) => {
    // how far from the axis what is under a finger stands: the floor whose front is nearest to it
    let R = 1, least = Infinity;
    floors.forEach((F, i) => { const d = Math.abs(at(0, 0, F.y).y + (radii[i] * Math.sin(pitch) - 0.42) * U * zoom - y); if (d < least) { least = d; R = Math.max(1, radii[i]); } });
    return Math.max(56, R * U * zoom);
  };
  // the front of the tower goes where the finger goes; up and down: along it when close, else it tilts
  function drag(dx, dy, y = H / 2) {
    const R = reach(y);
    stir = performance.now(); yaw -= dx / R;
    if (zoom > 1.12) panY += dy; else pitch = clamp(pitch + dy / Math.max(80, R * Math.cos(pitch)), TILT[0], TILT[1]);
    keep();
  }
  // closer to, or away from, what is at x, y: that stays where it is
  function zoomAt(f, x = W / 2, y = H / 2) {
    const was = zoom, R = reach(y);
    stir = performance.now(); zoom = clamp(zoom * (f > 0 ? f : 1), 0.7, most());
    const g = zoom / was, d = x - W / 2;
    if (Math.abs(d) < R) yaw += Math.asin(d / R) - Math.asin(clamp(d / (R * g), -1, 1));
    panY = (y - H / 2) * (1 - g) + panY * g;
    keep();
  }
  const whole = () => ({ yaw, pitch: PITCH, zoom: 1, panY: 0 });
  // up to a coil: it comes round to the front, until it is most of the card's height
  const near2 = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const facing = (p) => { const z = clamp((H * 0.72) / Math.max(1, p.h * U), 1.5, most()), y = oy + ((p.own ? 0 : p.r) * Math.sin(PITCH) - p.y * Math.cos(PITCH) - p.h * 0.425) * U; return { yaw: p.own ? yaw : near2(Math.PI / 2 - p.a, yaw), pitch: PITCH, zoom: z, panY: -(y - H / 2) * z }; };
  const go = (to) => { spin = 0; fly = { to, from: { yaw, pitch, zoom, panY }, t: performance.now() }; };

  // Fingers (and the mouse), for the card and its simulator: 'down', 'move', 'up' with the
  // pointer event. Returns 'tap' or 'tap2' when that was one.
  const down = new Map();
  let hand = null, touch = null, tapped = null;
  const middle = () => { const [a, b] = [...down.values()]; return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) } : { x: a.x, y: a.y, d: 0 }; };
  function finger(kind, e) {
    const r = canvas.getBoundingClientRect(), now = performance.now(), q = { x: ((e.clientX - r.left) * W) / (r.width || 1), y: ((e.clientY - r.top) * H) / (r.height || 1) };
    if (kind === 'down') {
      fly = null; spin = 0;
      if (!down.size) touch = { x: q.x, y: q.y, t: now, far: 0, v: 0, at: now };
      down.set(e.pointerId, q); hand = middle();
      if (down.size > 1) touch.far = 99;
      return null;
    }
    if (!down.has(e.pointerId)) return null;
    if (kind === 'move') {
      down.set(e.pointerId, q);
      const m = middle(), dx = m.x - hand.x, dy = m.y - hand.y;
      if (m.d && hand.d) zoomAt(m.d / hand.d, m.x, m.y);
      const before = yaw; drag(dx, dy, m.y);
      touch.far = Math.max(touch.far, Math.hypot(q.x - touch.x, q.y - touch.y));
      const ms = Math.max(4, now - touch.at); touch.v = touch.v * 0.6 + (m.d ? 0 : ((yaw - before) / ms) * 0.4); touch.at = now;
      hand = m; return null;
    }
    down.delete(e.pointerId);
    if (down.size) { hand = middle(); touch.v = 0; return null; }               // the finger that stays goes on from where it is
    if (zoom < 1) { go({ yaw, pitch, zoom: 1, panY: 0 }); return null; }       // smaller than whole it springs back
    if (kind === 'up' && touch.far < 8 && now - touch.t < 450) {
      const twice = tapped && now - tapped.t < 340 && Math.hypot(q.x - tapped.x, q.y - tapped.y) < 34;
      tapped = twice ? null : { ...q, t: now };
      return twice ? 'tap2' : 'tap';
    }
    if (kind === 'up' && !quiet && now - touch.at < 60) spin = clamp(touch.v, -0.006, 0.006);      // it runs on a little
    return null;
  }

  // a share: its bulb lights, a spark runs to the coil, and the coil strikes another
  function share(i, bulb, t) {
    const p = pools[i];
    if (!p) return;
    const b = p.bulbs.length ? p.bulbs[((bulb % p.bulbs.length) + p.bulbs.length) % p.bulbs.length] : null;
    if (b) { b.lit = t; if (runs.length < 60) runs.push({ i, b, t }); }
    if (S) {
      // in the other looks everything goes to yours in the middle: a few on their way at a
      // time, one after the other from the same pool; the rest only light up
      const at = t + (b ? S.lead || 190 : 0), busy = p.own || (seen.length && !seen.includes(i)) || bolts.length >= (pools.length > 9 ? 9 : 8) || bolts.some((x) => x.from === i && at - x.t < x.long * 0.3);
      if (busy) due.push({ i, t: at }); else bolts.push({ from: i, to: 0, t: at, long: S.strike.long(E, p), seed: (Math.random() * 1e6) | 0 });
      return;
    }
    // a few bolts at a time, however many pools strike; the others glow at the tip
    if (bolts.length >= (pools.length > 9 ? 4 : 6) || (seen.length && !seen.includes(i))) { p.hot = t; return; }
    let to = -1;
    if (seen.length > 1) for (let k = 0; k < 8 && (to < 0 || to === i); k++) to = seen[Math.floor(Math.random() * seen.length)];
    bolts.push({ from: i, to: to === i ? -1 : to, t: t + (b ? 190 : 0), long: 430 + Math.random() * 160, seed: (Math.random() * 1e6) | 0, a: Math.random() * Math.PI * 2 });
  }

  // what another look's pieces are drawn with
  const E = {
    get ctx() { return ctx; }, get D() { return D; }, get W() { return W; }, get H() { return H; }, get rim() { return rim; }, get tall() { return tall; },
    get floors() { return floors; }, get pools() { return pools; }, get resting() { return resting; }, get yaw() { return yaw; }, get zoom() { return zoom; },
    get lit() { return resting ? lamp : pools[0] ? pools[0].glow : 0; },             // how bright yours is
    cs, at, unit, flat, near, box, away, quiet, sized, clamp, ease,
  };
  function floor(F) {
    if (S) { S.floor(E, F, F.f === floors.length); return; }
    const c = at(0, 0, F.y), R = F.R * unit(), last = F.f === floors.length, T = last ? Math.max(4, 0.1 * unit()) : tall * unit() * cs.h, gear = picture('gear');
    if (away(c.x - R * 1.2, c.y - R * 1.2 * cs.p, R * 2.4, R * 2.4 * cs.p + T * 2)) return;
    ctx.save(); ctx.translate(c.x, c.y + T * (last ? 1.9 : 1)); ctx.scale(1, cs.p); const sh = ctx.createRadialGradient(0, 0, R * 0.7, 0, 0, R * 1.16); sh.addColorStop(0, 'rgba(0,0,0,.62)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(0, 0, R * 1.16, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    const r = R * 0.985, wall = (y0, y1, cols) => { const g = ctx.createLinearGradient(c.x - r, 0, c.x + r, 0); cols.forEach(([q, col]) => g.addColorStop(q, col)); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(c.x, c.y + y1, r, r * cs.p, 0, 0, Math.PI); ctx.lineTo(c.x - r, c.y + y0); ctx.ellipse(c.x, c.y + y0, r, r * cs.p, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill(); };
    if (last) wall(0, T, METAL.brass);
    else {
      // a drum of dark iron between two brass bands, with lit portholes
      const b = Math.max(2, 0.09 * unit());
      wall(0, T, METAL.brass); wall(b, T - b, METAL.iron);
      const m = Math.max(8, Math.round((F.R * Math.PI * 2) / 0.95)), y = c.y + T * 0.5, q = Math.min(0.17 * unit(), T * 0.24);
      for (let k = 0; k < m; k++) {
        const a = yaw + (k * Math.PI * 2) / m, z = Math.sin(a);
        if (z < 0.08) continue;
        const x = c.x + Math.cos(a) * r, yy = y + z * r * cs.p, w = q * z;
        ctx.fillStyle = METAL.ring; ctx.beginPath(); ctx.ellipse(x, yy, w * 1.32, q * 1.32, 0, 0, Math.PI * 2); ctx.fill();
        const g = ctx.createRadialGradient(x, yy, 0, x, yy, q); g.addColorStop(0, `rgba(${METAL.lamp},0.82)`); g.addColorStop(1, METAL.pane); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, yy, w, q, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    flat(0, 0, F.y, 0, () => {
      const g = ctx.createRadialGradient(-R * 0.2, -R * 0.3, 0, 0, 0, R); g.addColorStop(0, METAL.plate2); g.addColorStop(1, METAL.plate); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * 0.98, 0, Math.PI * 2); ctx.fill();
      if (gear) { ctx.drawImage(sized(gear, R * 2.04 * D), -R * 1.02, -R * 1.02, R * 2.04, R * 2.04); ctx.fillStyle = METAL.dim; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill(); }
    });
  }
  // a copper pipe on the floor: from your coil to the first circle's, from the wall above to the others'
  function pipe(p) {
    if (S) { if (S.way) S.way(E, p); return; }
    const f = at(p.x, p.z, p.y);
    if (away(f.x - 1.2 * unit(), f.y - 1.2 * unit(), 2.4 * unit(), 2.4 * unit())) return;
    const u = unit(), w = Math.max(1.2, 0.082 * u), s = (p.f === 1 ? 0.5 : floors[p.f - 2].R - 0.02) * u, t = (p.r - 0.34) * u, arm = picture('arm');
    if (t <= s) return;
    flat(0, 0, p.y, p.a, () => {
      for (const [c, lw, dy] of [['rgba(0,0,0,.5)', w * 1.35, w * 0.5], [METAL.dark, w * 1.15, 0], [METAL.pipe, w * 0.84, 0], [METAL.light, w * 0.22, -w * 0.18]]) { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(s, dy); ctx.lineTo(t, dy); ctx.stroke(); }
      if (arm && u > 34) { const k = w / 36; if (p.f === 1) ctx.drawImage(arm, s - 14 * k, -32 * k, 94 * k, 64 * k); ctx.save(); ctx.translate(t, 0); ctx.scale(-1, 1); ctx.drawImage(arm, -14 * k, -32 * k, 94 * k, 64 * k); ctx.restore(); }
    });
  }
  function bulb(p, b, t) {
    if (S) { S.miner.draw(E, p, b, t, resting ? 0 : clamp(1 - (t - b.lit) / 1100, 0, 1)); return; }
    const f = at(b.x, b.z, b.y), h = b.h * unit() * near(f.z) * (0.4 + 0.6 * cs.up), w = h * (BULB.w / BULB.h), on = resting ? 0 : clamp(1 - (t - b.lit) / 1100, 0, 1), gx = f.x, gy = f.y - h * (BULB.foot - BULB.glass);
    if (away(gx - h, gy - h, 2 * h, 2.4 * h)) return;
    if (resting) {
      // at rest: a stamp. From afar a point of light, which fades into the bulb as you come closer
      const r = h > 6 ? bulbAtRest() : null, afar = r ? clamp((30 - h) / 23, 0, 1) : 1, q = Math.max(1.5, h * 0.62);
      if (r) { const k = h / REST.h, m = REST.m * REST.h; ctx.drawImage(sized(r, r.height * k * D), f.x - (m + REST.w / 2) * k, f.y - (m + REST.h * BULB.foot) * k, r.width * k, r.height * k); }
      if (afar > 0) { ctx.globalAlpha = afar; ctx.drawImage(lightDot(), gx - q, gy - q, 2 * q, 2 * q); ctx.globalAlpha = 1; }
      return;
    }
    if (on > 0 && pools.length > 9 && (h < 7 || behind(p, f, h))) {
      // it lights up over a picture that is already there: only its light, where the coil hides the bulb or it is a speck
      ctx.globalCompositeOperation = 'lighter'; glow(gx, gy, Math.max(3.4, h * (0.7 + 0.5 * on)), METAL.lamp, 0.95 * on); if (h < 7) glow(gx, gy, Math.max(1.5, h * 0.4), '255,250,235', on); ctx.globalCompositeOperation = 'source-over';
      return;
    }
    const im = picture('bulb'), off = bulbOff();
    if (im) {
      if (on < 1) ctx.drawImage(off || im, f.x - w / 2, f.y - h * BULB.foot, w, h);
      if (on > 0) { ctx.globalAlpha = Math.sqrt(on); ctx.drawImage(im, f.x - w / 2, f.y - h * BULB.foot, w, h); ctx.globalAlpha = 1; }
    } else { ctx.fillStyle = `rgb(${METAL.lamp})`; ctx.beginPath(); ctx.arc(gx, gy, h * 0.16, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalCompositeOperation = 'lighter';
    const low = quiet || pools.length > 9 ? 0.5 : 0.48 + 0.09 * Math.sin(t / 700 + b.tone * 9);
    glow(gx, gy + h * 0.05, h * 0.3, METAL.lamp, low);
    if (on > 0) { const e = on * on; glow(gx, gy, h * (0.62 + 0.55 * e), METAL.lamp, 0.95 * e); glow(gx, gy, h * 0.34, '255,250,235', e); }
    ctx.globalCompositeOperation = 'source-over';
  }
  const behind = (p, f, h) => { const c = at(p.x, p.z, p.y); return f.z < c.z && Math.abs(f.x - c.x) < 0.24 * unit() + h * 0.2; };
  function coil(p, t) {
    const B = box(p);
    if (away(B.x - B.w * 0.3, B.y - B.w * 0.6, B.w * 1.6, B.h + B.w)) return;
    if (S) { S.tower.draw(E, p, B, t, resting ? (p.own ? lamp : 0) : p.glow); return; }
    const im = picture(p.own ? 'coil' : 'coil2'), hot = resting ? 0 : clamp(1 - (t - p.hot) / 420, 0, 1);
    if (im) ctx.drawImage(sized(im, B.h * D), B.x, B.y, B.w, B.h);
    else { ctx.fillStyle = METAL.pipe; ctx.fillRect(B.foot.x - B.w * 0.12, B.top.y, B.w * 0.24, B.h * 0.7); }
    if (hot > 0) { ctx.globalCompositeOperation = 'lighter'; glow(B.top.x, B.top.y, B.w * (0.75 + 0.3 * hot), SPARK.far, 0.55 * hot); ctx.globalCompositeOperation = 'source-over'; }
  }

  function update({ dpr = 1, width, height, poolWorkers, flashPoolIndices, flashStrikerEvents }) {
    if (gone || !poolWorkers || !poolWorkers.length) return;
    if (width !== W || height !== H) { W = width; H = height; sig = ''; }
    const wantW = Math.floor(W * dpr), wantH = Math.floor(H * dpr);
    if (canvas.width !== wantW) canvas.width = wantW;
    if (canvas.height !== wantH) canvas.height = wantH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); D = dpr;
    const key = W + 'x' + H + '|' + poolWorkers.join();
    if (key !== sig) { sig = key; lay(poolWorkers); fit(); }
    const t = performance.now(), dt = Math.min(50, t - past); past = t;
    if (fly || spin) stir = t;
    if (fly) {
      const k = clamp((t - fly.t) / 800, 0, 1), e = quiet ? 1 : ease(k), v = (n) => fly.from[n] + (fly.to[n] - fly.from[n]) * e;
      yaw = v('yaw'); pitch = v('pitch'); zoom = fly.from.zoom * Math.pow(fly.to.zoom / fly.from.zoom, e); panY = v('panY');
      if (k >= 1 || quiet) { fly = null; keep(); }
    } else if (spin && !down.size) { yaw += spin * dt; spin *= Math.exp(-dt / 260); if (Math.abs(spin) < 2e-5) spin = 0; }
    cs.c = Math.cos(yaw); cs.s = Math.sin(yaw); cs.p = Math.sin(pitch); cs.h = Math.cos(pitch); cs.up = Math.cos(pitch) / Math.cos(PITCH);

    if (S) {
      // they light up and go out again softly, however many shares come in
      due = due.filter((d) => { if (t < d.t) return true; pools[d.i].heat = 1; return false; });
      for (const p of pools) if (p.heat || p.glow) { p.heat *= Math.exp(-dt / 480); p.glow += (p.heat - p.glow) * (1 - Math.exp(-dt / 90)); if (p.heat < 0.004 && p.glow < 0.004) p.heat = p.glow = 0; }
    }
    for (const e of flashStrikerEvents || []) if (e && typeof e.poolIdx === 'number') share(e.poolIdx, e.strikerIdx | 0, t);
    for (const i of flashPoolIndices || []) if (typeof i === 'number') share(i, Math.floor(Math.random() * 97), t);

    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingQuality = 'high';
    const u = unit(), seat = S ? null : plateSeat(), lamps = u > 7.5;
    const off = (p) => { const f = at(p.x, p.z, p.y); return away(f.x - u, f.y - u, 2 * u, 2 * u); };
    // what lies on a floor: its pipes, the bulbs' wires, the plates, the light of the last strike, the sparks
    const lie = (ps) => {
      for (const p of ps) if (!p.own) pipe(p);
      if (S) { S.under(E, ps.filter((p) => !off(p)), t, resting ? [] : runs); return; }
      if (u > 20) for (const p of ps) if (!off(p)) for (const b of p.bulbs) { const A = at(b.x, b.z, b.y), B = at(p.x, p.z, p.y), m = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 }; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = Math.max(1, 0.026 * u); ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.quadraticCurveTo(m.x, m.y + 0.03 * u, B.x, B.y); ctx.stroke(); ctx.strokeStyle = METAL.pipe; ctx.lineWidth = Math.max(0.5, 0.012 * u); ctx.stroke(); }
      for (const p of ps) if (!off(p)) flat(p.x, p.z, p.y, p.own ? 0 : p.a, () => {
        const R = (p.own ? 0.56 : 0.375) * u, k = R / 84;
        if (seat) ctx.drawImage(sized(seat, 214 * k * D), -107 * k, -107 * k, 214 * k, 214 * k);
        else { ctx.fillStyle = 'rgba(0,0,0,.42)'; ctx.beginPath(); ctx.arc(0, R * 0.14, R * 1.08, 0, Math.PI * 2); ctx.fill(); }
      });
      ctx.globalCompositeOperation = 'lighter';
      for (const p of ps) { const hot = resting ? 0 : clamp(1 - (t - p.hot) / 420, 0, 1); if (hot > 0) { const f = at(p.x, p.z, p.y); ctx.save(); ctx.translate(f.x, f.y); ctx.scale(1, cs.p); glow(0, 0, 1.25 * u, SPARK.far, 0.34 * hot); ctx.restore(); } }
      if (!resting) for (const r of runs) { const q = (t - r.t) / 190, p = pools[r.i]; if (q < 0 || q >= 1 || !ps.includes(p)) continue; const a = at(r.b.x, r.b.z, r.b.y), b = at(p.x, p.z, p.y); glow(a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q, 0.13 * u, SPARK.mid, 0.95); }
      ctx.globalCompositeOperation = 'source-over';
    };
    runs = runs.filter((r) => t - r.t < 190);
    // what stands on it, from the back to the front; front: this side of the tower
    const stand = (ps, front) => {
      const q = [];
      for (const p of ps) { const z = at(p.x, p.z).z; if ((z >= 0) === front || front == null) { q.push([z, () => coil(p, t)]); if (lamps) for (const b of p.bulbs) q.push([at(b.x, b.z).z, () => bulb(p, b, t)]); if (S && S.more) S.more(E, p, z, q); } }
      q.sort((a, b) => a[0] - b[0]).forEach((x) => x[1]());
    };
    const all = () => {
    // the widest floor first, with the coils behind the tower; the top one whole; then, going down, the coils in front of it
    const of = floors.map((F) => pools.filter((p) => p.f === F.f));
    for (let k = floors.length - 1; k >= 0; k--) { floor(floors[k]); lie(of[k]); stand(of[k], k ? false : null); }
    for (let k = 1; k < floors.length; k++) stand(of[k], true);
    };
    const place = () => {
      shown = pools.map((p) => ({ i: p.i, ...box(p) }));
      // whose tops are in sight: not behind a floor above
      const F = floors.map((f) => ({ f: f.f, c: at(0, 0, f.y), R: f.R * u }));
      seen = shown.filter((s) => { const p = pools[s.i]; return s.z >= 0 || !F.some((g) => { const d = (s.top.x - g.c.x) / g.R; return g.f < p.f && Math.abs(d) < 0.99 && s.top.y > g.c.y - Math.sqrt(1 - d * d) * g.R * cs.p; }); }).map((s) => s.i);
      // in the other looks: whose lamps stand behind something
      if (S && lamps && !S.whole) for (const p of pools) for (const b of p.bulbs) {
        const f = at(b.x, b.z, b.y), y = f.y - b.h * u * 0.45;
        b.hid = shown.some((s) => s.z > f.z && Math.abs(f.x - s.foot.x) < s.w * 0.46 && y > s.y && y < s.foot.y) || (p.f > 1 && f.z < 0 && F.some((g) => { const d = (f.x - g.c.x) / g.R; return g.f < p.f && Math.abs(d) < 0.99 && y > g.c.y - Math.sqrt(1 - d * d) * g.R * cs.p; }));
      }
    };
    if (S && S.whole) { place(); S.whole(E, t, bolts); }              // a look that draws the lot in one go
    else if (pools.length <= 9) { place(); all(); }
    else {
      // many: what stands still is drawn once, and again only when it moves; while it
      // moves, with fewer pixels where that takes too long, and sharp again when it stops
      const moving = t - stir < 140, q = moving && slow ? Math.min(dpr, 1.25) : dpr, key = [sig, yaw, pitch, zoom, panY, q, moving, ready()].join();
      if (key !== restKey || !rest) {
        restKey = key; rest = rest || document.createElement('canvas'); rest.width = Math.floor(W * q); rest.height = Math.floor(H * q);
        const c = rest.getContext('2d'), from = performance.now();
        if (c) { c.setTransform(q, 0, 0, q, 0, 0); c.imageSmoothingQuality = moving ? 'low' : 'high'; ctx = c; D = q; resting = true; lamp = moving && S ? pools[0].glow : 0; place(); all(); resting = false; ctx = main; D = dpr; }
        if (moving && performance.now() - from > 9) slow = true;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(rest, 0, 0, wantW, wantH); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (S && !moving && pools[0].glow > 0.02 && seen.includes(0)) {
        // yours lights up: the same picture with it lit, over this one where it stands
        const B = shown[0], m = B.w * 0.16, x = Math.max(0, Math.floor((B.x - m) * dpr) / dpr), y = Math.max(0, Math.floor((B.y - B.h * 0.14) * dpr) / dpr), w = Math.ceil((Math.min(W, B.x + B.w + m) - x) * dpr), h = Math.ceil((Math.min(H, B.foot.y + m) - y) * dpr);
        if (w > 4 && h > 4) {
          if (litKey !== restKey) {
            litKey = restKey; lit = lit || document.createElement('canvas'); lit.width = w; lit.height = h; const c = lit.getContext('2d');
            if (c) { c.setTransform(dpr, 0, 0, dpr, -x * dpr, -y * dpr); c.imageSmoothingQuality = 'high'; ctx = c; resting = true; lamp = 1; all(); lamp = 0; resting = false; ctx = main; }
          }
          ctx.globalAlpha = Math.min(1, pools[0].glow); ctx.drawImage(lit, x, y, w / dpr, h / dpr); ctx.globalAlpha = 1;
        }
      }
      if (S) for (const i of seen) {
        const p = pools[i];
        if (lamps) for (const b of p.bulbs) if (!b.hid && t - b.lit < 1100) bulb(p, b, t);
        if (!p.own && p.glow > 0.02) S.tower.light(E, p, shown[i], p.glow);
      }
      else for (const i of seen) {
        const p = pools[i], hot = clamp(1 - (t - p.hot) / 420, 0, 1), B = shown[i];
        if (lamps && (B.z >= 0 || p.f === 1)) for (const b of p.bulbs) if (t - b.lit < 1100) bulb(p, b, t);
        if (hot > 0) { ctx.globalCompositeOperation = 'lighter'; glow(B.top.x, B.top.y, B.w * (0.75 + 0.3 * hot), SPARK.far, 0.6 * hot); glow(B.top.x, B.top.y, B.w * 0.28, SPARK.mid, 0.8 * hot); ctx.globalCompositeOperation = 'source-over'; }
      }
    }

    // the lightning, over everything
    const tops = new Map(shown.map((s) => [s.i, s]));
    if (S) {
      for (let k = bolts.length - 1; k >= 0; k--) {
        const b = bolts[k], q = (t - b.t) / b.long, p = pools[b.from];
        if (q < 0) continue;
        if (q >= 1 || !p) { bolts.splice(k, 1); continue; }
        if (!b.hit) { b.hit = true; p.heat = 1; }
        if (!b.came && q > S.strike.lands) { b.came = true; pools[0].heat = 1; }
        S.strike.draw(E, b, q, p, t);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'lighter';
    if (!S && !quiet && t > nextCorona && pools.length < 60) {
      nextCorona = t + 260 + Math.random() * 520;
      const i = Math.random() < 0.45 || !seen.length ? 0 : seen[Math.floor(Math.random() * seen.length)];
      corona.push({ i, t, a: -Math.PI * Math.random(), n: (Math.random() * 1e6) | 0, l: 0.16 + Math.random() * 0.2 });
    }
    for (let k = corona.length - 1; k >= 0; k--) {
      const c = corona[k], q = (t - c.t) / 170, s = tops.get(c.i);
      if (q >= 1 || !s) { corona.splice(k, 1); continue; }
      const R = s.w * (c.i ? 0.19 : 0.46), a = { x: s.top.x + Math.cos(c.a) * R, y: s.top.y + Math.sin(c.a) * R * (c.i ? 1 : 0.42) };
      strike(jag(a, { x: a.x + Math.cos(c.a) * c.l * u, y: a.y + Math.sin(c.a) * c.l * u }, c.n + Math.floor(t / 45), 0.55, 0), 0.6 * (1 - q), 0.5);
    }
    for (let k = S ? -1 : bolts.length - 1; k >= 0; k--) {
      const b = bolts[k], q = (t - b.t) / b.long, A = tops.get(b.from), B = tops.get(b.to);
      if (q < 0) continue;
      if (q >= 1 || !A) { bolts.splice(k, 1); continue; }
      if (!b.hit) { b.hit = true; pools[b.from].hot = t; if (B) pools[b.to].hot = t + 40; }
      const blink = quiet ? 1 : 0.72 + 0.28 * rng(b.seed + Math.floor(t / 38))(), a = Math.min(1, (1 - q) * 1.6) * blink, sd = b.seed + (quiet ? 0 : Math.floor(t / 62));
      const from = A.top, to = B ? B.top : { x: from.x + Math.cos(b.a) * 0.9 * u, y: from.y - (0.35 + 0.4 * Math.abs(Math.sin(b.a))) * u }, w = clamp(u / 70, 0.55, 1.25);
      const pts = jag(from, to, sd, 0.2, B ? 0.16 : 0);
      strike(pts, a, w);
      const r = rng(sd + 5);
      for (let j = 0; j < 2; j++) { const s = pts[Math.floor((0.2 + 0.6 * r()) * pts.length)], g = r() * Math.PI * 2, l = (0.1 + 0.13 * r()) * Math.hypot(to.x - from.x, to.y - from.y); strike(jag(s, { x: s.x + Math.cos(g) * l, y: s.y + Math.sin(g) * l }, sd + 11 + j, 0.4, 0), a * 0.5, w * 0.5); }
      glow(from.x, from.y, 0.2 * u, SPARK.mid, 0.6 * a);
      if (B) glow(to.x, to.y, 0.17 * u, SPARK.mid, 0.6 * a);
    }
    // close up, it fades out towards the edges of the card, and what is written there can be read
    if (zoom > 1.02) {
      const k = clamp((zoom - 1.02) / 0.4, 0, 1), side = Math.min(20, W * 0.06), end = Math.min(44, H * 0.13);
      ctx.globalCompositeOperation = 'destination-out';
      for (const [x0, y0, x1, y1, x, y, w, h] of [[0, 0, side, 0, 0, 0, side, H], [W, 0, W - side, 0, W - side, 0, side, H], [0, 0, 0, end, 0, 0, W, end], [0, H, 0, H - end, 0, H - end, W, end]]) {
        const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, `rgba(0,0,0,${k})`); g.addColorStop(0.35, `rgba(0,0,0,${0.7 * k})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  return {
    isReady: () => !gone,
    update,
    destroy() { gone = true; if (S && S.close) S.close(); pools = []; bolts = []; runs = []; corona = []; shown = []; due = []; rest = lit = null; },
    finger,
    addRotation(dx = 0, dy = 0) { drag(dx, dy); },
    multiplyZoom(f = 1, x, y) { zoomAt(f, x, y); },
    // the wheel, at the mouse
    wheel(e) { fly = null; spin = 0; const r = canvas.getBoundingClientRect(); zoomAt(Math.max(1 / zoom, Math.exp(clamp(-e.deltaY * 0.0025, -0.4, 0.4))), ((e.clientX - r.left) * W) / (r.width || 1), ((e.clientY - r.top) * H) / (r.height || 1)); },
    // twice on the same spot: closer there, or back to the whole of it
    closer(e) {
      const r = canvas.getBoundingClientRect(), x = ((e.clientX - r.left) * W) / (r.width || 1), y = ((e.clientY - r.top) * H) / (r.height || 1);
      if (zoom > 1.12) { go(whole()); return; }
      const was = { yaw, pitch, zoom, panY }; zoomAt(2.6, x, y); const to = { yaw, pitch, zoom, panY }; ({ yaw, pitch, zoom, panY } = was); go(to);
    },
    resetView() { yaw = 0; pitch = PITCH; zoom = 1; panY = 0; fly = null; spin = 0; },
    pingInteraction() {},
    focusPeer(i) { const p = pools[i]; if (p) go(facing(p)); },
    hitTestPeer(x, y) { let best = -1, z = -1e9; for (const s of shown) if (x > s.x - 8 && x < s.x + s.w + 8 && y > s.y - 8 && y < s.y + s.h + 8 && s.z > z) { z = s.z; best = s.i; } return best; },
    getPoolScreenPositions: () => [],         // it draws its own lightning
    getZoom: () => zoom,
    setTheme() {},
    // for the tests: what stands where
    look: () => ({ coils: shown.map((s) => ({ ...s })), bulbs: pools.map((p) => p.bulbs.length), bolts: bolts.length, unit: unit(), floors: floors.map((F) => ({ f: F.f, y: at(0, 0, F.y).y, r: F.R * unit() })), center: at(0, 0).x, squash: cs.p }),
  };
}
