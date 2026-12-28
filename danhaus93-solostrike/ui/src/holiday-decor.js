// The Holidays theme's decorations (3.9.7, fuller in 3.9.8).
//
// Each holiday is a small scene of layers: things that drift down (or up),
// garlands and lights hung under the header, props standing on the footer,
// and now and then a visitor crossing the screen. Whatever falls piles up
// where it lands and starts over once the heap is deep. Christmas has lights,
// snow that piles up along the bottom and melts away when it gets deep, and
// Santa's sleigh (holiday-art.js); Halloween has jack-o'-lanterns, a spider and a witch;
// Thanksgiving a turkey strutting through fallen leaves; and so on.
//
// One see-through canvas over the page (#ss-holiday-decor, under alerts and
// dialogs, never catching a tap), redrawn about 30 times a second and not at
// all while the tab is hidden. App.jsx doesn't start it in Performance or
// Minimal Mode, or when the device asks for reduced motion.
import { turkey as turkeyArt, santaSleigh, leprechaun } from './holiday-art.js';
import { preload, paintFlake, paintLeaf, paintEgg, paintBulb, paintPumpkin, paintFlower, paintBat, paintSpider,
         paintWitch, paintTurkey, paintSleigh, paintLeprechaun,
         paintLantern, paintEnvelope, paintHoleCoin, paintLion, paintSlice, paintPizzaGuy,
         paintDiya, paintRangoli, paintPicado, paintMarigold, paintCandle, paintSkull,
         painted, BUNNY, paintBunny, paintHeart, paintShamrock, paintCoin, paintPoppy, paintHibiscus, paintPalm, paintBall,
         paintStarfish, paintShell, paintGull, paintBow, paintToran, garlandBand,
         paintFan, paintEagle, paintDiscoBall, paintPizza, paintSnowball, paintSnowPart,
         paintJadeMoon, paintMooncake, paintRabbitLantern, paintOsmanthus } from './holiday-sprites.js';
import { bitcoinDay, halvingAt, HALVING_SOON, HALVING_AFTER } from './holidays.js';


const TAU = Math.PI * 2;
// 3.9.23: Settings → Themes → Holidays → Decorations: env.level 'full', 'calm'
// (fewer pieces falling, fewer visitors, a slower show) or 'lights' (what
// hangs and stands only: nothing falls or crosses, no show of its own)
const FALL = { full: 1, calm: 0.45, lights: 0 };
const fallShare = (env) => (env.level in FALL ? FALL[env.level] : 1);
const calm = (env) => (env.level === 'calm' ? 1.8 : 1);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[(Math.random() * list.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hasDom = typeof document !== 'undefined' && typeof document.createElement === 'function';

function rgba(hex, a) {
  const n = parseInt(String(hex).slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// Soft glows, drawn once per colour and size, then stamped
const glowCache = new Map();
function glowSprite(color, r) {
  if (!hasDom) return null;
  const key = color + ':' + r;
  if (glowCache.has(key)) return glowCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = r * 2;
  const g = c.getContext && c.getContext('2d');
  if (!g) { glowCache.set(key, null); return null; }
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, rgba(color, 0.95));
  grad.addColorStop(0.3, rgba(color, 0.4));
  grad.addColorStop(1, rgba(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, r * 2, r * 2);
  glowCache.set(key, c);
  return c;
}
function glow(ctx, x, y, r, color, a) {
  const s = glowSprite(color, Math.max(2, Math.round(r)));
  if (!s || a <= 0) return;
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = clamp(a, 0, 1);
  ctx.drawImage(s, x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = prev;
}

// The pickaxe LoneStrike already ships, for Labor Day's strikes
let pickaxeImg = null;
function pickaxe() {
  if (!pickaxeImg && typeof Image !== 'undefined') {
    pickaxeImg = new Image();
    pickaxeImg.decoding = 'async';
    pickaxeImg.src = '/splash-pickaxe.png';
  }
  return pickaxeImg && pickaxeImg.complete && pickaxeImg.naturalWidth ? pickaxeImg : null;
}

// ── shapes, centred on 0,0 and about s CSS pixels across ───────────────────
function heart(ctx, s) {
  const k = s / 2;
  ctx.beginPath();
  ctx.moveTo(0, k * 0.95);
  ctx.bezierCurveTo(-k * 1.3, k * 0.1, -k * 0.85, -k * 0.95, 0, -k * 0.35);
  ctx.bezierCurveTo(k * 0.85, -k * 0.95, k * 1.3, k * 0.1, 0, k * 0.95);
  ctx.fill();
}

function star(ctx, r, points = 5, inner = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const rr = i % 2 ? r * inner : r;
    if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function shamrock(ctx, s, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate((i * TAU) / 3);
    ctx.translate(0, -s * 0.27);
    heart(ctx, s * 0.56);
    ctx.restore();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(s * 0.08, s * 0.3, s * 0.22, s * 0.52);
  ctx.stroke();
}

function egg(ctx, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.36, s * 0.48, 0, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  const w = s * 0.4;
  ctx.moveTo(-w, -s * 0.05);
  for (let i = 0; i <= 6; i++) ctx.lineTo(-w + (i * 2 * w) / 6, i % 2 ? s * 0.06 : -s * 0.05);
  ctx.lineTo(w, s * 0.12);
  for (let i = 6; i >= 0; i--) ctx.lineTo(-w + (i * 2 * w) / 6, i % 2 ? s * 0.18 : s * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(124,77,255,0.45)';
  ctx.beginPath();
  for (const [x, y] of [[-s * 0.14, -s * 0.24], [s * 0.12, -s * 0.28], [0, s * 0.3]]) {
    ctx.moveTo(x + s * 0.05, y);
    ctx.arc(x, y, s * 0.05, 0, TAU);
  }
  ctx.fill();
  ctx.restore();
}

function poppy(ctx, s, color, flower) {
  ctx.fillStyle = color;
  if (!flower) {
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.3, s * 0.42, 0, 0, TAU);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5;
    const x = Math.cos(a) * s * 0.22, y = Math.sin(a) * s * 0.22;
    ctx.moveTo(x + s * 0.26, y);
    ctx.arc(x, y, s * 0.26, 0, TAU);
  }
  ctx.fill();
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.12, 0, TAU);
  ctx.fill();
}

// A fallen leaf, drawn as a leaf: a pointed oval (kind < 0.6) or a round-lobed
// oak leaf, with its stem, midrib and side veins. `turn` (-1..1) is how far it
// has turned over as it tumbles: the width shrinks to an edge and back, and the
// paler underside shows while it is face down.
const LEAF_OVAL = [
  // right edge, tip to base, as cubic segments: [c1x, c1y, c2x, c2y, x, y]
  [0.2, -0.4, 0.35, -0.14, 0.31, 0.1],
  [0.28, 0.3, 0.13, 0.41, 0, 0.41],
];
const LEAF_OAK = [
  // right edge, tip to base: rounded lobes between shallow notches (quadratic: cx, cy, x, y)
  [0.27, -0.6, 0.16, -0.33], [0.47, -0.3, 0.18, -0.1], [0.53, -0.01, 0.18, 0.13],
  [0.47, 0.27, 0.12, 0.31], [0.26, 0.45, 0.04, 0.41],
];
function leafPath(ctx, s, oak) {
  ctx.beginPath();
  ctx.moveTo(0, -0.56 * s);
  if (oak) {
    for (const [cx, cy, x, y] of LEAF_OAK) ctx.quadraticCurveTo(cx * s, cy * s, x * s, y * s);
    const [bx, by] = LEAF_OAK[LEAF_OAK.length - 1].slice(2);
    ctx.lineTo(-bx * s, by * s);   // across the base, where the stem joins
    for (let i = LEAF_OAK.length - 1; i >= 0; i--) {
      const [cx, cy] = LEAF_OAK[i];
      const [x, y] = i ? LEAF_OAK[i - 1].slice(2) : [0, -0.56];
      ctx.quadraticCurveTo(-cx * s, cy * s, -x * s, y * s);
    }
  } else {
    for (const [a, b, c, d, x, y] of LEAF_OVAL) ctx.bezierCurveTo(a * s, b * s, c * s, d * s, x * s, y * s);
    // and back up the left edge, mirrored
    ctx.bezierCurveTo(-0.13 * s, 0.41 * s, -0.28 * s, 0.3 * s, -0.31 * s, 0.1 * s);
    ctx.bezierCurveTo(-0.35 * s, -0.14 * s, -0.2 * s, -0.4 * s, 0, -0.56 * s);
  }
  ctx.closePath();
}
function leaf(ctx, s, color, kind = 0, turn = 1) {
  const oak = kind >= 0.6;
  const t = Math.abs(turn) < 0.16 ? 0.16 : Math.abs(turn);
  ctx.save();
  ctx.scale(t, 1);
  // the stem, under the blade
  ctx.strokeStyle = 'rgba(70,32,8,0.9)';
  ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0.36 * s);
  ctx.quadraticCurveTo(0.02 * s, 0.52 * s, 0.07 * s, 0.66 * s);
  ctx.stroke();
  leafPath(ctx, s, oak);
  ctx.fillStyle = color;
  ctx.fill();
  // light from the upper left: the right half a shade darker
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(40,10,0,0.18)';
  ctx.fillRect(0, -0.6 * s, 0.6 * s, 1.2 * s);
  if (turn < 0) { ctx.fillStyle = 'rgba(255,236,200,0.22)'; ctx.fillRect(-0.6 * s, -0.6 * s, 1.2 * s, 1.2 * s); }
  ctx.restore();
  // midrib and side veins, once the leaf is big enough to show them
  ctx.strokeStyle = 'rgba(70,24,4,0.5)';
  ctx.lineWidth = Math.max(0.7, s * 0.035);
  ctx.beginPath();
  ctx.moveTo(0, 0.38 * s);
  ctx.quadraticCurveTo(0.03 * s, -0.05 * s, 0, -0.46 * s);
  if (s >= 12) {
    for (const [y, w] of [[0.18, 0.2], [-0.04, 0.24], [-0.24, 0.18]]) {
      ctx.moveTo(0.01 * s, y * s); ctx.lineTo(w * s, (y - 0.13) * s);
      ctx.moveTo(0.01 * s, y * s); ctx.lineTo(-w * s, (y - 0.13) * s);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function flake(ctx, s, color) {
  if (s < 6) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, s / 2, 0, TAU);
    ctx.fill();
    return;
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, s * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 6;
    const dx = (Math.cos(a) * s) / 2, dy = (Math.sin(a) * s) / 2;
    ctx.moveTo(-dx, -dy);
    ctx.lineTo(dx, dy);
    // little branches
    ctx.moveTo(dx * 0.55 + dy * 0.18, dy * 0.55 - dx * 0.18);
    ctx.lineTo(dx * 0.4, dy * 0.4);
    ctx.lineTo(dx * 0.55 - dy * 0.18, dy * 0.55 + dx * 0.18);
  }
  ctx.stroke();
}

// the bigger flakes are painted crystals, once their picture has loaded
function flakeArt(ctx, s, color, seed) {
  if (s >= 6 && paintFlake(ctx, s, seed)) return;
  flake(ctx, s, color);
}

function goldCoin(ctx, s, flip) {
  ctx.save();
  ctx.scale(Math.max(0.15, Math.abs(flip)), 1);
  ctx.fillStyle = '#B8860B';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#FFD700';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.42, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.12, -s * 0.14, s * 0.12, s * 0.07, -0.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function hibiscus(ctx, s, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * TAU) / 5);
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.26, s * 0.2, s * 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#7A0A3A';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.1, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#FFE14D';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(s * 0.3, -s * 0.3);
  ctx.stroke();
}

function bat(ctx, s, flap) {
  const f = flap * s * 0.22;
  ctx.beginPath();
  for (const d of [-1, 1]) {
    ctx.moveTo(d * s * 0.06, -s * 0.06);
    ctx.quadraticCurveTo(d * s * 0.26, -s * 0.3 - f, d * s * 0.52, -s * 0.1 - f * 0.8);
    ctx.quadraticCurveTo(d * s * 0.4, -s * 0.02, d * s * 0.36, s * 0.07);
    ctx.quadraticCurveTo(d * s * 0.27, 0, d * s * 0.2, s * 0.1);
    ctx.quadraticCurveTo(d * s * 0.13, s * 0.04, d * s * 0.05, s * 0.08);
  }
  ctx.moveTo(s * 0.09, 0);
  ctx.ellipse(0, 0, s * 0.09, s * 0.15, 0, 0, TAU);
  ctx.moveTo(-s * 0.07, -s * 0.13);
  ctx.lineTo(-s * 0.05, -s * 0.24);
  ctx.lineTo(-s * 0.01, -s * 0.15);
  ctx.lineTo(s * 0.01, -s * 0.15);
  ctx.lineTo(s * 0.05, -s * 0.24);
  ctx.lineTo(s * 0.07, -s * 0.13);
  ctx.fill();
  ctx.stroke();
}

// ── a string hung just under the header, sagging between hooks ─────────────
// Strings hang from the bottom edge of the ticker, with a shallow droop, so
// what hangs from them stays clear of the cards' titles
const SAG = 5;
function sagY(env, x, sag = SAG) {
  const span = clamp(env.W / 5, 70, 120);
  return env.top - 1 + sag * Math.sin(Math.PI * ((((x % span) + span) % span) / span));
}
function drawString(ctx, env, color, width = 1.4, sag = SAG) {
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (let x = 0; x <= env.W + 3; x += 3) {
    const y = sagY(env, x, sag);
    if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.stroke();
}

// Christmas lights: a pine garland draped in arches from hooks along the
// bottom edge of the ticker, with big bulbs hanging from it, twinkling and now
// and then chasing in turn. They fill the room down to the cards' titles
// (env.room) without reaching them.
function bulbSize(env) {
  return clamp((env.room || 21) - 10, 11, 25);
}

// The arches: whole ones across the screen, deeper where there's more room.
// They reach up over the ticker: while they hang there, its words ride higher
// (env.swag puts a class on the page, .ls-swag in global.css)
function swag(env) {
  env.swag = true;
  const n = Math.max(2, Math.round(env.W / clamp(env.W / 4, 84, 130)));
  const w = env.W / n;
  const depth = clamp((env.room || 21) * 0.34, 7, 12);
  const y0 = env.top - 7;
  return { n, w, depth, y0, y: (x) => y0 + depth * Math.sin(Math.PI * ((((x % w) + w) % w) / w)) };
}

// A red bow on each hook
function bow(c, x, y, k = 1) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.fillStyle = '#A50E24';
  for (const d of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(d * 2, 9, d * 4.5, 10);
    c.lineTo(d * 2.2, 10.5);
    c.closePath();
    c.fill();
  }
  c.fillStyle = '#D4153A';
  for (const d of [-1, 1]) {
    c.beginPath();
    c.ellipse(d * 4, -0.5, 4.2, 2.6, d * 0.35, 0, TAU);
    c.fill();
  }
  c.fillStyle = '#7E0A1B';
  for (const d of [-1, 1]) {
    c.beginPath();
    c.ellipse(d * 4, -0.5, 2, 1.1, d * 0.35, 0, TAU);
    c.fill();
  }
  c.fillStyle = '#E8203F';
  c.beginPath();
  c.arc(0, 0, 1.9, 0, TAU);
  c.fill();
  c.restore();
}

// What hangs along the arches (3.9.18): the Christmas garland with a bow on
// each hook, July 4th's bunting with a fan on each, New Year's tinsel. band:
// the picture straightened along the arches, T px thick for the room under the
// header; hook: what each hook gets, w px wide; drawn: what's drawn instead
// until the picture has loaded.
const GARLANDS = {
  christmas: { band: 'garland', T: (room) => clamp(room * 0.55, 10, 16), hook: 'bow', hookW: (room) => clamp(room * 0.6, 12, 18), drawn: 'needles' },
  bunting: { band: 'bunting', T: (room) => clamp(room * 0.75, 12, 20), hook: 'fan', hookW: (room) => clamp(room * 1.25, 22, 34), drawn: 'stripes' },
  tinsel: { band: 'tinsel', T: (room) => clamp(room * 0.65, 11, 18), hook: null, drawn: 'gold' },
};

// The garland, drawn once for a size into a strip: needles in several greens,
// the darker ones underneath, a few red berries, and the bows; the same every time
function garlandStrip(env, sw, look = GARLANDS.christmas) {
  if (!hasDom) return null;
  const pad = 11 + (look.hook === 'fan' ? 10 : 0), H = sw.depth + pad * 2;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(env.W * dpr));
  cv.height = Math.round(H * dpr);
  const c = cv.getContext && cv.getContext('2d');
  if (!c) return null;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  let seed = 7;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const yAt = (x) => sw.y(x) - sw.y0 + pad;
  c.lineCap = 'round';
  // 3.9.12: the painted garland, straightened and laid along the arches
  const T = look.T(env.room || 21);
  const band = garlandBand(T, dpr, look.band);
  if (band) {
    for (let x = -2; x <= env.W + 2; x++) {
      const u = ((x % band.len) + band.len) % band.len;
      c.drawImage(band.canvas, Math.min(band.canvas.width - dpr, u * dpr), 0, dpr, band.canvas.height, x, yAt(x) - T / 2, 1.05, T);
    }
  } else if (look.drawn !== 'needles') {
    // until the picture loads: the bunting's stripes, or a gold line for the tinsel
    const lines = look.drawn === 'stripes'
      ? [['#2F4FA8', -T * 0.3, T * 0.36], ['#F4F1EA', 0, T * 0.3], ['#D6283B', T * 0.3, T * 0.36]]
      : [['#E8B83A', 0, T * 0.6]];
    for (const [col, dy, w] of lines) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.beginPath();
      for (let x = -2; x <= env.W + 2; x += 2) { if (x > -2) c.lineTo(x, yAt(x) + dy); else c.moveTo(x, yAt(x) + dy); }
      c.stroke();
    }
  }
  for (const [greens, per, len] of (band || look.drawn !== 'needles' ? [] : [[['#08301A', '#0B3A1B', '#0E4A22'], 3, [4, 7.5]],
                                    [['#14602B', '#1B7A35', '#16692F'], 2, [3.5, 6.5]],
                                    [['#2E9B4C', '#3DB25A'], 1, [3, 5]]])) {
    for (let x = -6; x <= env.W + 6; x += 1.5) {
      const y = yAt(x);
      for (let k = 0; k < per; k++) {
        const ang = r() * Math.PI * 2, l = len[0] + r() * (len[1] - len[0]);
        c.strokeStyle = greens[(r() * greens.length) | 0];
        c.lineWidth = 1 + r() * 0.5;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + Math.cos(ang) * l, y + Math.sin(ang) * l * 0.75);
        c.stroke();
      }
    }
  }
  for (let x = 14 + r() * 20; !band && look.drawn === 'needles' && x < env.W; x += 34 + r() * 26) {
    for (let k = 0; k < 3; k++) {
      c.fillStyle = k ? '#C8102E' : '#8E0B21';
      c.beginPath();
      c.arc(x + (k - 1) * 2.4, yAt(x) - 1.5 + (k === 1 ? -1.6 : 0), 1.7, 0, TAU);
      c.fill();
    }
  }
  const bw = look.hook ? look.hookW(env.room || 21) : 0;
  for (let i = 0; look.hook && i <= sw.n; i++) {
    c.save();
    c.translate(i * sw.w, pad - 1);
    if (look.hook === 'bow') { if (!paintBow(c, bw)) bow(c, 0, 0); } else paintFan(c, bw);
    c.restore();
  }
  return { canvas: cv, H, pad, key: stripKey(env, sw, look) };
}

// the strip is drawn again when the screen changes and once the pictures load
function stripKey(env, sw, look = GARLANDS.christmas) {
  return env.W + 'x' + env.top + 'x' + sw.depth + 'x' + (env.room || 21) + look.band
    + (painted(look.band) ? 'g' : '') + (look.hook && painted(look.hook) ? 'b' : '');
}
// opts.look: what the lights hang from (GARLANDS); opts.bulbs: the painted bulb
// for each colour (the pictures are six bulbs: red, green, yellow, blue,
// orange, white), by default the six in that order
function lights(env, colors, opts = {}) {
  let t = 0, strip = null;
  const look = GARLANDS[opts.look || 'christmas'];
  const bulbs = opts.bulbs || (colors.length === 6 ? [0, 1, 2, 3, 4, 5] : null);
  return {
    step(dt) { t += dt; },
    draw(ctx) {
      const sw = swag(env);
      const key = stripKey(env, sw, look);
      if (!strip || strip.key !== key) strip = garlandStrip(env, sw, look) || { key };
      if (strip.canvas) {
        ctx.globalAlpha = 1;
        ctx.drawImage(strip.canvas, 0, sw.y0 - strip.pad, env.W, strip.H);
      } else {
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = '#14602B';
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (let x = 0; x <= env.W + 3; x += 3) { if (x) ctx.lineTo(x, sw.y(x)); else ctx.moveTo(x, sw.y(x)); }
        ctx.stroke();
      }
      const h = bulbSize(env);
      // a few bulbs on each arch, between its hooks
      const per = Math.max(2, Math.round(sw.w / (h * 1.1 + 6)));
      const chase = Math.floor(t / 7) % 3 === 2;
      for (let i = 0, a = 0; a < sw.n; a++) {
        for (let j = 1; j < per; j++, i++) {
          const x = a * sw.w + (sw.w * j) / per;
          const y = sw.y(x) - 1;
          const c = colors[i % colors.length];
          const tw = chase ? (Math.floor(t * 4) % 3 === i % 3 ? 1 : 0.25) : 0.6 + 0.4 * Math.sin(t * 2.1 + i * 1.9);
          glow(ctx, x, y + h * 0.68, h * 1.05, c, 0.8 * tw);
          if (bulbs) {
            ctx.globalAlpha = 0.75 + 0.25 * tw;
            ctx.save();
            ctx.translate(x, y - h * 0.06);
            const done = paintBulb(ctx, bulbs[i % colors.length], h);
            ctx.restore();
            if (done) continue;
          }
          const k = h / 12.5;                              // the drawn bulb, at the same size
          ctx.globalAlpha = 0.55 + 0.45 * tw;
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.ellipse(x, y + 6 * k, 3 * k, 4.3 * k, 0, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = 'rgba(255,255,255,0.7)';
          ctx.beginPath();
          ctx.ellipse(x - 0.9 * k, y + 4.8 * k, 0.8 * k, 1.4 * k, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#1c3322';
          ctx.fillRect(x - 2 * k, y, 4 * k, 2.8 * k);
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}

// Valentine's hearts, July 4th and Memorial Day pennants, New Year streamers
function garland(env, kind, colors) {
  let t = 0;
  return {
    step(dt) { t += dt; },
    draw(ctx) {
      drawString(ctx, env, kind === 'streamers' ? 'rgba(255,215,71,0.9)' : 'rgba(255,255,255,0.75)', 1.2);
      const gap = kind === 'pennants' ? 18 : kind === 'hearts' ? 26 : 34;
      for (let i = 0, x = gap / 2; x < env.W; i++, x += gap) {
        const y = sagY(env, x);
        const c = colors[i % colors.length];
        const sway = Math.sin(t * 1.6 + i * 0.9) * 0.12;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(sway);
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = c;
        if (kind === 'pennants') {
          ctx.beginPath();
          ctx.moveTo(-7, 0);
          ctx.lineTo(7, 0);
          ctx.lineTo(0, 13);
          ctx.closePath();
          ctx.fill();
          if (c === '#2F5BD3' || c === '#3B7BFF') {
            ctx.fillStyle = '#FFFFFF';
            ctx.translate(0, 4.6);
            star(ctx, 2.6);
          }
        } else if (kind === 'hearts') {
          ctx.strokeStyle = 'rgba(255,255,255,0.6)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, 4);
          ctx.stroke();
          ctx.translate(0, 9);
          if (!paintHeart(ctx, 12, (i * 0.137) % 1)) heart(ctx, 11);
        } else {
          // a curly streamer
          ctx.strokeStyle = c;
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          const len = 16 + (i % 3) * 5;
          for (let k = 0; k <= len; k += 2) {
            const xx = Math.sin(k * 0.35 + t * 2 + i) * 4;
            if (k) ctx.lineTo(xx, k); else ctx.moveTo(xx, k);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
  };
}

// ── things that drift down (or up) ─────────────────────────────────────────
// onLand(p) lets a scene keep what falls: Christmas piles its snow.
function drifting(env, cfg) {
  // where pieces land and leave: the footer, or (cfg.base) lower, the snow
  // bank's foot at the bottom of the screen
  const base = () => (cfg.base ? cfg.base() : env.ground);
  const make = (anywhere) => {
    const p = {
      s: rnd(cfg.size[0], cfg.size[1]),
      vy: rnd(cfg.speed[0], cfg.speed[1]) * (cfg.rise ? -1 : 1),
      amp: rnd(cfg.sway[0], cfg.sway[1]), freq: rnd(0.4, 1.2), phase: rnd(0, TAU),
      rot: rnd(0, TAU), vrot: rnd(-cfg.spin, cfg.spin),
      alpha: rnd(cfg.alpha[0], cfg.alpha[1]), color: pick(cfg.colors || env.colors),
      x: rnd(0, env.W), y: 0, extra: Math.random(),
    };
    if (cfg.big && Math.random() < cfg.big[0]) p.s = rnd(cfg.big[1], cfg.big[2]);
    const pad = p.s + 20;
    p.y = anywhere ? rnd(env.top, base()) : (cfg.rise ? env.ground + pad : env.top - pad);
    return p;
  };
  const n = cfg.none ? 0 : Math.round(clamp((env.W * env.H) / cfg.area, cfg.min, cfg.max) * fallShare(env));
  const ps = Array.from({ length: n }, () => make(true));
  // 3.9.23: pieces sent on top of the steady fall (a share, a new best, a
  // block): each falls once, lands (onto the pile, like any other) or leaves
  const extra = [];
  // where p has got to: 'land', 'out' or ''
  const move = (p, dt) => {
    p.phase += p.freq * dt;
    p.y += p.vy * dt;
    p.x += Math.cos(p.phase) * p.amp * dt + (p.vx || 0) * dt;
    if (p.vx) p.vx *= Math.exp(-1.6 * dt);
    p.rot += p.vrot * dt;
    const pad = p.s + 24;
    const floor = base() - (cfg.floor ? cfg.floor(p.x) : 0);
    if (!cfg.rise && cfg.onLand && p.y >= floor - p.s * 0.3) return 'land';
    // gone past the bottom falling, or past the top rising (one still coming
    // in from above or below isn't gone), or off a side
    if ((p.vy > 0 && p.y > base() + pad) || (p.vy < 0 && p.y < env.top - pad * 2) || p.x < -pad * 2 || p.x > env.W + pad * 2) return 'out';
    return '';
  };
  return {
    cfg,
    // n more pieces now: from the top (or from o.x, o.y, thrown outwards)
    spawn(k = 1, o = {}) {
      for (let i = 0; i < k && extra.length < 160; i++) {
        const p = make(false);
        if (o.x != null) p.x = o.x + rnd(-(o.spread || 30), o.spread || 30);
        if (o.y != null) {
          p.y = o.y;
          const a = rnd(0, TAU), sp = rnd(0.4, 1) * (o.throw || 0);
          p.vx = Math.cos(a) * sp;
          p.vy = (cfg.rise ? -1 : 1) * Math.abs(p.vy) * 0.6 + Math.sin(a) * sp * 0.6;
        }
        if (o.fast) p.vy *= o.fast;
        p.y -= cfg.rise ? -rnd(0, o.stagger || 0) : rnd(0, o.stagger || 0);
        extra.push(p);
      }
    },
    count: () => ps.length + extra.length,
    step(dt) {
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i], at = move(p, dt);
        if (at === 'land') { cfg.onLand(p); ps[i] = make(false); } else if (at === 'out') ps[i] = make(false);
      }
      for (let i = extra.length - 1; i >= 0; i--) {
        const p = extra[i], at = move(p, dt);
        if (at === 'land') cfg.onLand(p);
        if (at) extra.splice(i, 1);
      }
    },
    draw(ctx) {
      for (const p of ps.length && extra.length ? ps.concat(extra) : (extra.length ? extra : ps)) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(cfg.upright ? Math.sin(p.phase) * 0.35 : p.rot);
        ctx.globalAlpha = p.alpha;
        cfg.shape(ctx, p);
        ctx.restore();
      }
    },
  };
}

// Snow piling up from the bottom of the screen, over the footer until it is
// buried; then it melts away and starts again
function snowPile(env) {
  const base = () => env.H;
  // deep enough to bury the footer, and a little more
  const limit = () => Math.max(30, env.H - env.ground) + 18;
  const STEP = 4;
  let cols = [], melting = false;
  const ensure = () => {
    const n = Math.ceil(env.W / STEP) + 2;
    if (cols.length !== n) cols = Array.from({ length: n }, (_, i) => cols[i] || 0);
  };
  const add = (x, amount, width) => {
    ensure();
    const c = x / STEP, w = Math.max(1, width / STEP);
    for (let i = Math.max(0, Math.floor(c - 2 * w)); i <= Math.min(cols.length - 1, Math.ceil(c + 2 * w)); i++) {
      const d = (i - c) / w;
      cols[i] += amount * Math.exp(-d * d * 1.5);
    }
  };
  ensure();
  // a little already down, so the bank is there from the start: a gentle
  // drift 5 to 12 pixels deep
  const r1 = rnd(0, TAU), r2 = rnd(0, TAU);
  for (let i = 0; i < cols.length; i++) cols[i] = 8 + 2.5 * Math.sin(i * 0.17 + r1) + 1.5 * Math.sin(i * 0.05 + r2);
  const level = (x) => (cols.length ? cols[clamp(Math.round(x / STEP), 0, cols.length - 1)] : 0);
  // the flakes that have landed sit on the bank, glinting, until they settle into it
  let rest = [];
  return {
    add, level, base, limit,
    rest(p) { rest.push({ x: p.x, s: Math.min(p.s, 7.5), color: p.color, seed: p.extra, life: 1, tw: rnd(0, TAU) }); if (rest.length > 280) rest.shift(); },
    resting: () => rest.length,
    depth: () => cols.reduce((m, v) => Math.max(m, v), 0),
    // 3.9.18, for the snowman: how deep it is, 0 to 1 of the depth it melts
    // at, and whether it's melting now
    fill: () => cols.reduce((m, v) => Math.max(m, v), 0) / limit(),
    melting: () => melting,
    step(dt) {
      ensure();
      for (const f of rest) { f.life -= dt * (melting ? 0.6 : 1 / 26); f.tw += dt * 3; }
      if (rest.length && rest[0].life <= 0) rest = rest.filter((f) => f.life > 0);
      const k = Math.min(0.45, 0.9 * dt);
      for (let i = 1; i < cols.length - 1; i++) cols[i] += (cols[i - 1] + cols[i + 1] - 2 * cols[i]) * k * 0.5;
      let mx = 0;
      for (const v of cols) if (v > mx) mx = v;
      if (!melting && mx > limit()) melting = true;
      if (melting) {
        const f = Math.exp(-dt * 0.5);   // about six seconds to melt
        for (let i = 0; i < cols.length; i++) cols[i] *= f;
        if (mx < 2.5) melting = false;
      }
    },
    draw(ctx) {
      const g = base(), max = limit();
      ctx.globalAlpha = 0.96;
      ctx.beginPath();
      ctx.moveTo(-2, g + 2);
      for (let i = 0; i < cols.length; i++) ctx.lineTo(i * STEP, g - cols[i]);
      ctx.lineTo(env.W + 2, g + 2);
      ctx.closePath();
      if (ctx.createLinearGradient) {
        const gr = ctx.createLinearGradient(0, g - max, 0, g);
        if (gr && gr.addColorStop) {
          gr.addColorStop(0, '#FFFFFF');
          gr.addColorStop(1, '#D6E9FF');
          ctx.fillStyle = gr;
        } else ctx.fillStyle = '#FFFFFF';
      } else ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#B9D7F5';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < cols.length; i++) {
        if (i) ctx.lineTo(i * STEP, g - cols[i] + 1.5); else ctx.moveTo(0, g - cols[i] + 1.5);
      }
      ctx.stroke();
      for (const f of rest) {
        ctx.globalAlpha = Math.min(1, f.life * 2.5) * (0.78 + 0.22 * Math.sin(f.tw));
        ctx.save();
        ctx.translate(f.x, g - level(f.x) - f.s * 0.12);
        flakeArt(ctx, f.s, f.color, f.seed);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
  };
}

// Whatever falls and lands piles up where it lands: each piece stays where it
// came down, on top of what is already there, so the heap grows (leaves,
// confetti, eggs, coins...). Once it is as deep as it gets, or holds as many as
// it can, it fades and starts again. Landed pieces are painted once into a
// strip the heap keeps, so a big heap costs no more to show than a small one.
//   draw(ctx, item)  draws a landed piece at the origin
//   lie(p)           the angle a piece lands at (default: any)
//   bump, spread     how much a piece raises the heap, and over how wide
function heap(env, { max = 40, most = 300, bump = 0.3, spread = 0.8, draw: drawItem, lie = () => rnd(-Math.PI, Math.PI) }) {
  const STEP = 3, BAND = max + 56, BASE = 10;      // the strip reaches BASE px below the ground line
  let cols = new Float32Array(0), items = [], fading = 0;
  let strip = null, sctx = null, stripW = 0;
  const ensure = () => {
    const n = Math.ceil(env.W / STEP) + 2;
    if (cols.length !== n) { const c = new Float32Array(n); c.set(cols.subarray(0, Math.min(n, cols.length))); cols = c; }
  };
  const level = (x) => {
    ensure();
    const c = clamp(x / STEP, 0, cols.length - 1.001), i = Math.floor(c), f = c - i;
    return cols[i] * (1 - f) + cols[i + 1] * f;
  };
  const depth = () => { let m = 0; for (let i = 0; i < cols.length; i++) if (cols[i] > m) m = cols[i]; return m; };
  const mean = () => { let t = 0; for (let i = 0; i < cols.length; i++) t += cols[i]; return cols.length ? t / cols.length : 0; };
  const SLOPE = 2.2;   // the steepest the heap holds between neighbouring columns (about 36°)
  const paint = (c, it, y0) => {
    c.save();
    c.translate(it.x, y0 - it.h);
    c.rotate(it.rot);
    c.globalAlpha *= it.alpha;
    (it.draw || drawItem)(c, it);
    c.restore();
  };
  const makeStrip = () => {
    strip = null; sctx = null; stripW = env.W;
    if (typeof document === 'undefined' || !document.createElement) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(env.W * dpr));
    cv.height = Math.round(BAND * dpr);
    const c = cv.getContext && cv.getContext('2d');
    if (!c) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    strip = cv; sctx = c;
    for (const it of items) paint(sctx, it, BAND - BASE);
  };
  return {
    level, depth, mean,
    count: () => items.length,
    add(p, draw) {
      if (fading) return;
      ensure();
      // it rolls into the lowest spot within reach, so the gaps fill first
      let x = clamp(p.x, 0, env.W), low = level(x);
      for (let dx = -p.s * 0.6; dx <= p.s * 0.6; dx += STEP) {
        const l = level(clamp(p.x + dx, 0, env.W));
        if (l < low - 0.5) { low = l; x = clamp(p.x + dx, 0, env.W); }
      }
      const it = { x, h: low + p.s * 0.14, s: p.s, color: p.color, extra: p.extra, rot: lie(p), alpha: p.alpha || 1, draw: draw || null };
      items.push(it);
      if (sctx && stripW === env.W) paint(sctx, it, BAND - BASE);
      // raise the heap under it, then let anything too steep slide down
      const c = x / STEP, w = Math.max(1, (p.s * spread) / STEP);
      for (let i = Math.max(0, Math.floor(c - 2 * w)); i <= Math.min(cols.length - 1, Math.ceil(c + 2 * w)); i++) {
        const d = (i - c) / w;
        cols[i] = Math.min(max + 8, cols[i] + p.s * bump * Math.exp(-d * d * 1.5));
      }
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 1; i < cols.length; i++) {
          const d = cols[i] - cols[i - 1];
          if (Math.abs(d) > SLOPE) { const m = (Math.abs(d) - SLOPE) / 2 * Math.sign(d); cols[i] -= m; cols[i - 1] += m; }
        }
      }
      if (mean() >= max * 0.72 || depth() >= max + 6 || items.length >= most) fading = 1;
    },
    step(dt) {
      if (!fading) return;
      fading -= dt * 0.45;
      if (fading <= 0) {
        fading = 0; items = []; cols.fill(0);
        if (sctx) sctx.clearRect(0, 0, stripW, BAND);
      }
    },
    draw(ctx) {
      if (!items.length) return;
      if (!sctx || stripW !== env.W) makeStrip();
      const a = fading ? Math.max(0, Math.min(1, fading)) : 1;
      if (sctx) {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.drawImage(strip, 0, env.ground - BAND + BASE, stripW, BAND);
        ctx.restore();
        return;
      }
      // no offscreen canvas: draw each piece
      for (const it of items) { ctx.save(); ctx.globalAlpha = a; paint(ctx, it, env.ground); ctx.restore(); }
    },
  };
}

// ── fireworks: rockets that rise and burst ─────────────────────────────────
// Fireworks (3.9.19), made to look like the real thing: shells of the kinds
// display shells come in, launched from below the screen with a sparking
// tail. Each burst throws out stars that start white-hot, take their colour
// and die down to warm embers, slowed by the air and pulled down, glowing
// where they cross:
//   peony          a round burst of coloured stars
//   chrysanthemum  the same, each star leaving a trail of sparks
//   willow         gold stars that hang in the air and droop, long trails
//   palm           a few thick arms shedding sparks as they go
//   ring           a ring seen at an angle
//   crackle        glitter that twinkles and pops at the end
// and since 3.9.23:
//   crossette      a few big stars that each split into four, crackling
//   strobe         stars that blink white as they fall
//   kamuro         a heavy gold crown that hangs and glitters down
//   dahlia         fewer, bigger stars, slower
// with the smoke a real shell leaves hanging where it burst.
// The stars of a burst are thrown out over a sphere, so a burst seen flat is
// fuller in the middle, as a real one is.
const SHELLS = [['peony', 3], ['chrysanthemum', 3], ['willow', 2], ['palm', 1.5], ['ring', 1.2], ['crackle', 1.6],
                ['crossette', 1.4], ['strobe', 1.1], ['kamuro', 1.2], ['dahlia', 1.3]];
const SHELL_WEIGHT = SHELLS.reduce((n, [, w]) => n + w, 0);
const WILLOW = '#FFC46B';
const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
// opts.auto (3.9.23): false for a show that fires only when asked (pop, salvo)
function fireworks(env, colors, opts = {}) {
  const rockets = [], stars = [], flashes = [], smoke = [];
  let auto = opts.auto !== false && env.level !== 'lights';
  const queue = [];                                          // salvo: seconds until each rocket
  // what the show has done, for the tests: the kinds burst, where, how many stars
  const seen = { kinds: {}, bursts: [], most: 0 };
  // bursts about 200 px across on a phone, bigger on a big screen
  const scale = clamp(Math.min(env.W, env.H) / 520, 0.85, 1.5);
  const G = 72 * scale;                                      // gravity, px/s²
  const MAX = 750;                                           // stars on screen at most
  let wait = 0.35, second = 0;                               // second: now and then a pair, a moment apart
  const shellKind = () => {
    let r = Math.random() * SHELL_WEIGHT;
    for (const [k, w] of SHELLS) if ((r -= w) <= 0) return k;
    return 'peony';
  };
  const star = (o) => {
    if (stars.length >= MAX) return null;
    const s = { drag: 1.6, grav: 1, size: 1.8, trail: null, tl: 0, tk: 0, glitter: false, pop: false, emit: 0, et: 0, a: 1, ...o };
    s.max = s.life;
    s.rgb = hexRgb(s.color);
    if (s.tl) s.trail = [];
    stars.push(s);
    return s;
  };
  const advance = (s, dt) => {
    const k = Math.exp(-s.drag * dt);
    s.vx *= k;
    s.vy = s.vy * k + G * s.grav * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.trail) {
      s.tk -= dt;
      if (s.tk <= 0) { s.tk = 0.035; s.trail.push(s.x, s.y); if (s.trail.length > s.tl * 2) s.trail.splice(0, 2); }
    }
    if (s.emit) {
      s.et -= dt;
      if (s.et <= 0 && s.life > 0.25) {
        s.et = s.emit;
        star({ x: s.x, y: s.y, vx: s.vx * 0.15 + rnd(-14, 14) * scale, vy: s.vy * 0.15 + rnd(-6, 18) * scale,
               life: rnd(0.35, 0.7), color: s.spark || '#FFD27A', size: 0.9, drag: 2.2, glitter: true });
      }
    }
  };
  // a direction over a sphere, seen flat: (x, y) of a random point on it
  const sphere = () => {
    const z = rnd(-1, 1), a = rnd(0, TAU), r = Math.sqrt(1 - z * z);
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  const burst = (x, y, age = 0) => {
    const kind = shellKind();
    seen.kinds[kind] = (seen.kinds[kind] || 0) + 1;
    seen.bursts.push([x, y]);
    if (seen.bursts.length > 50) seen.bursts.shift();
    const c1 = pick(colors), c2 = Math.random() < 0.4 ? pick(colors) : c1;
    const v = rnd(175, 245) * scale;
    const made = [];
    const add = (o) => { const s = star(o); if (s) made.push(s); };
    if (kind === 'peony' || kind === 'chrysanthemum') {
      const n = Math.round(kind === 'peony' ? rnd(95, 130) : rnd(80, 110));
      for (let i = 0; i < n; i++) {
        const [dx, dy] = sphere(), sp = v * rnd(0.92, 1.04);
        add({ x, y, vx: dx * sp, vy: dy * sp, life: kind === 'peony' ? rnd(1.3, 1.9) : rnd(1.8, 2.4),
              color: i % 2 ? c1 : c2, size: rnd(1.6, 2.2), tl: kind === 'chrysanthemum' ? 6 : 0 });
      }
    } else if (kind === 'willow') {
      const n = Math.round(rnd(75, 95));
      for (let i = 0; i < n; i++) {
        const [dx, dy] = sphere(), sp = v * rnd(0.85, 1.0);
        add({ x, y, vx: dx * sp, vy: dy * sp, life: rnd(3.2, 4.4), color: WILLOW, size: rnd(1.3, 1.7),
              drag: 2.6, grav: 1.2, tl: 10, a: 0.8 });
      }
    } else if (kind === 'palm') {
      const n = Math.round(rnd(7, 10)), a0 = rnd(0, TAU);
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * TAU + rnd(-0.12, 0.12), sp = v * rnd(1.05, 1.2);
        add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - v * 0.15, life: rnd(1.7, 2.2), color: c1,
              size: 3.2, drag: 1.3, tl: 8, emit: 0.04, spark: WILLOW });
      }
    } else if (kind === 'ring') {
      const n = Math.round(rnd(40, 56)), tilt = rnd(0.25, 0.75), rot = rnd(0, TAU);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, rx = Math.cos(a), ry = Math.sin(a) * tilt;
        const dx = rx * Math.cos(rot) - ry * Math.sin(rot), dy = rx * Math.sin(rot) + ry * Math.cos(rot);
        add({ x, y, vx: dx * v, vy: dy * v, life: rnd(1.4, 1.8), color: c1, size: 2 });
      }
      // and a few in the middle
      for (let i = 0; i < 10; i++) { const [dx, dy] = sphere(); add({ x, y, vx: dx * v * 0.3, vy: dy * v * 0.3, life: rnd(1, 1.4), color: c2, size: 1.6 }); }
    } else if (kind === 'crossette') {
      const n = Math.round(rnd(9, 13)), a0 = rnd(0, TAU);
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * TAU + rnd(-0.15, 0.15), sp = v * rnd(0.75, 0.9);
        add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(0.9, 1.1), color: c1, size: 2.6, tl: 5, split: true });
      }
    } else if (kind === 'strobe') {
      const n = Math.round(rnd(60, 80));
      for (let i = 0; i < n; i++) {
        const [dx, dy] = sphere(), sp = v * rnd(0.7, 0.95);
        add({ x, y, vx: dx * sp, vy: dy * sp, life: rnd(1.8, 2.5), color: '#FFFFFF', size: 1.7, drag: 2, strobe: rnd(14, 22), ph: rnd(0, TAU) });
      }
    } else if (kind === 'kamuro') {
      const n = Math.round(rnd(70, 90));
      for (let i = 0; i < n; i++) {
        const [dx, dy] = sphere(), sp = v * rnd(0.8, 0.95);
        add({ x, y, vx: dx * sp, vy: dy * sp, life: rnd(3.4, 4.4), color: '#FFD27A', size: 1.6, drag: 3, grav: 0.55,
              tl: 7, a: 0.9, emit: 0.09, spark: '#FFE6A8' });
      }
    } else if (kind === 'dahlia') {
      const n = Math.round(rnd(36, 48));
      for (let i = 0; i < n; i++) {
        const [dx, dy] = sphere(), sp = v * rnd(0.75, 0.85);
        add({ x, y, vx: dx * sp, vy: dy * sp, life: rnd(2, 2.6), color: i % 3 ? c1 : c2, size: 2.8, drag: 1.4, tl: 4 });
      }
    } else {
      const n = Math.round(rnd(105, 140));
      for (let i = 0; i < n; i++) {
        const [dx, dy] = sphere(), sp = v * rnd(0.6, 0.95);
        add({ x, y, vx: dx * sp, vy: dy * sp, life: rnd(1, 1.5), color: Math.random() < 0.7 ? '#FFF2C8' : c1,
              size: 1.3, glitter: true, pop: Math.random() < 0.4 });
      }
    }
    flashes.push({ x, y, life: 0.2, max: 0.2, r: 46 * scale, color: c1 });
    // the smoke it leaves, lit for a moment by the burst
    if (smoke.length < 14) smoke.push({ x, y, r: 26 * scale, grow: rnd(16, 24) * scale, life: rnd(3.2, 4.2), max: 4.2, lit: c1, drift: rnd(-6, 6) * scale });
    // a burst that has already been going (the first ones, so the sky isn't empty)
    for (let t = 0; t < age; t += 1 / 30) for (const s of made) advance(s, 1 / 30);
  };
  // bursts high on the screen, far enough under the header to open whole
  const top = env.top + 80 * scale, low = env.top + (env.ground - env.top) * 0.45;
  const launch = () => {
    const x = rnd(env.W * 0.15, env.W * 0.85);
    const stop = rnd(top, Math.max(top + 20, low));
    // fast enough to coast up to `stop` (and a little more, so it bursts there
    // still rising), slowing as it goes: about 2.7 s on a phone
    const h = env.H + 8 - stop;
    rockets.push({ x, y: env.H + 8, vx: rnd(-12, 12) * scale, vy: -Math.sqrt(2 * G * 2.6 * h) * rnd(1.01, 1.04), stop, et: 0, t: 0 });
  };
  if (auto) {
    burst(rnd(env.W * 0.25, env.W * 0.45), rnd(top, low), 0.4);
    burst(rnd(env.W * 0.55, env.W * 0.75), rnd(top, low), 0.9);
  }
  // 3.9.23: a small round burst, high up, for a share
  const mini = (x, y) => {
    const c = pick(colors), v = rnd(70, 95) * scale, n = Math.round(rnd(22, 30));
    for (let i = 0; i < n; i++) {
      const [dx, dy] = sphere(), sp = v * rnd(0.9, 1.05);
      star({ x, y, vx: dx * sp, vy: dy * sp, life: rnd(0.7, 1.05), color: c, size: 1.4, drag: 2 });
    }
    flashes.push({ x, y, life: 0.12, max: 0.12, r: 20 * scale, color: c });
  };
  const sprite = (c, r) => glowSprite(c, Math.max(2, Math.round(r)));
  return {
    pop() { mini(rnd(env.W * 0.12, env.W * 0.88), rnd(top - 30 * scale, Math.max(top, low - 40 * scale))); },
    // n rockets, about `over` seconds from first to last
    salvo(n = 3, over = 1.5) { for (let i = 0; i < n && queue.length < 40; i++) queue.push((i / Math.max(1, n - 1)) * over + rnd(0, 0.15)); },
    setAuto(v) { auto = !!v && env.level !== 'lights'; },
    busy: () => rockets.length + queue.length + stars.length > 0,
    pending: () => rockets.length + queue.length,
    step(dt) {
      wait -= dt;
      if (auto && wait <= 0 && rockets.length < 3 && stars.length < MAX * 0.7) {
        launch();
        if (Math.random() < 0.15) second = rnd(0.15, 0.35);
        wait = rnd(0.7, 1.7) * (env.level === 'calm' ? 2 : 1);
      }
      if (second > 0 && (second -= dt) <= 0) launch();
      for (let i = queue.length - 1; i >= 0; i--) {
        if ((queue[i] -= dt) <= 0 && stars.length < MAX * 0.85) { queue.splice(i, 1); launch(); }
      }
      for (let i = smoke.length - 1; i >= 0; i--) {
        const m = smoke[i];
        m.life -= dt; m.r += m.grow * dt; m.grow *= Math.exp(-0.5 * dt); m.y -= 3 * scale * dt; m.x += m.drift * dt;
        if (m.life <= 0) smoke.splice(i, 1);
      }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.t += dt;
        r.vy += G * 2.6 * dt;
        r.x += (r.vx + Math.sin(r.t * 9) * 6 * scale) * dt;
        r.y += r.vy * dt;
        r.et -= dt;
        if (r.et <= 0) {
          r.et = 0.018;
          star({ x: r.x, y: r.y + 2, vx: rnd(-10, 10) * scale, vy: rnd(10, 40) * scale, life: rnd(0.25, 0.55),
                 color: '#FFD9A0', size: 0.9, drag: 2.5, glitter: true });
        }
        if (r.y <= r.stop || r.vy >= -12) { burst(r.x, Math.max(r.y, r.stop)); rockets.splice(i, 1); }
      }
      for (let i = stars.length - 1; i >= 0; i--) {
        const s = stars[i];
        advance(s, dt);
        // a crossette's star splits into four, crosswise, with a crack
        if (s.split && s.life <= s.max * 0.42) {
          s.split = false;
          s.life = 0;
          flashes.push({ x: s.x, y: s.y, life: 0.07, max: 0.07, r: 12 * scale, color: '#FFFFFF' });
          const a = Math.atan2(s.vy, s.vx) + Math.PI / 4;
          for (let k = 0; k < 4; k++) {
            const b = a + (k * Math.PI) / 2, sp = rnd(70, 95) * scale;
            star({ x: s.x, y: s.y, vx: s.vx * 0.3 + Math.cos(b) * sp, vy: s.vy * 0.3 + Math.sin(b) * sp,
                   life: rnd(0.6, 0.85), color: s.color, size: 1.8, tl: 4, drag: 1.8 });
          }
        }
        if (s.life <= 0) {
          stars.splice(i, 1);
          if (s.pop) {
            flashes.push({ x: s.x, y: s.y, life: 0.08, max: 0.08, r: 9 * scale, color: '#FFFFFF' });
            for (let k = 0; k < 3; k++) {
              const a = rnd(0, TAU), sp = rnd(40, 80) * scale;
              star({ x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(0.08, 0.16), color: '#FFFFFF', size: 1 });
            }
          }
        }
      }
      for (let i = flashes.length - 1; i >= 0; i--) { flashes[i].life -= dt; if (flashes[i].life <= 0) flashes.splice(i, 1); }
      if (stars.length > seen.most) seen.most = stars.length;
    },
    stats: () => ({ ...seen, top, low, max: MAX, stars }),
    draw(ctx) {
      const prev = ctx.globalCompositeOperation;
      // the smoke first, under the stars: a grey haze, lit just after its burst
      for (const m of smoke) {
        const f = m.life / m.max;
        const g = sprite('#B4B8C4', 64);                    // one size, drawn at any
        if (g) { ctx.globalAlpha = 0.11 * Math.min(1, f * 1.6); ctx.drawImage(g, m.x - m.r, m.y - m.r, m.r * 2, m.r * 2); }
        if (f > 0.85) {
          const l = sprite(m.lit, 64);
          if (l) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 * (f - 0.85) / 0.15; ctx.drawImage(l, m.x - m.r * 0.8, m.y - m.r * 0.8, m.r * 1.6, m.r * 1.6); ctx.globalCompositeOperation = prev; }
        }
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const f of flashes) {
        const a = f.life / f.max;
        const g = sprite(f.color, f.r);
        if (g) { ctx.globalAlpha = 0.5 * a; ctx.drawImage(g, f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); }
        const w = sprite('#FFFFFF', f.r * 0.4);
        if (w) { ctx.globalAlpha = 0.8 * a; ctx.drawImage(w, f.x - f.r * 0.4, f.y - f.r * 0.4, f.r * 0.8, f.r * 0.8); }
      }
      for (const r of rockets) {
        const g = sprite('#FFD9A0', 7);
        if (g) { ctx.globalAlpha = 0.9; ctx.drawImage(g, r.x - 7, r.y - 7, 14, 14); }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#FFF6E0';
        ctx.fillRect(r.x - 1.1, r.y - 1.1, 2.2, 2.2);
      }
      for (const s of stars) {
        const f = 1 - s.life / s.max;
        // white-hot, its colour, then down to a warm ember
        let [R, Gr, B] = s.rgb;
        if (f < 0.12) { const u = f / 0.12; R = 255 + (R - 255) * u; Gr = 255 + (Gr - 255) * u; B = 255 + (B - 255) * u; }
        else if (f > 0.7) { const u = ((f - 0.7) / 0.3) * 0.6; R += (255 - R) * u; Gr += (110 - Gr) * u; B += (40 - B) * u; }
        let a = s.a * (f < 0.7 ? 1 : Math.max(0, 1 - (f - 0.7) / 0.3));
        if (s.glitter) a *= Math.random() < 0.55 ? 1 : 0.15;
        if (s.strobe) a *= Math.sin((s.max - s.life) * s.strobe + s.ph) > 0.55 ? 1 : 0.08;
        if (a <= 0.02) continue;
        const col = `rgb(${R | 0},${Gr | 0},${B | 0})`;
        if (s.trail && s.trail.length >= 4) {
          ctx.strokeStyle = col;
          ctx.lineWidth = Math.max(0.8, s.size * 0.8);
          const n = s.trail.length / 2;
          let px = s.x, py = s.y;
          for (let k = n - 1; k >= 0; k--) {
            const tx = s.trail[k * 2], ty = s.trail[k * 2 + 1];
            ctx.globalAlpha = a * 0.6 * ((k + 1) / n);
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(tx, ty);
            ctx.stroke();
            px = tx; py = ty;
          }
        }
        const g = sprite(s.color, s.size * 4.2);
        if (g) { ctx.globalAlpha = a * 0.7; ctx.drawImage(g, s.x - s.size * 4.2, s.y - s.size * 4.2, s.size * 8.4, s.size * 8.4); }
        ctx.globalAlpha = a;
        ctx.fillStyle = col;
        const c = s.size * 0.8;
        ctx.fillRect(s.x - c / 2, s.y - c / 2, c, c);
      }
      ctx.globalCompositeOperation = prev;
      ctx.globalAlpha = 1;
    },
  };
}

// ── visitors that come by now and then ─────────────────────────────────────
// on the footer (turkey, bunny) or across the sky (sleigh, witch, gulls); the
// first one shows up soon after the page opens
// lead: how far ahead of its middle a visitor reaches (the sleigh's reindeer)
// New Year (3.9.18): tinsel along the arches, glinting here and there, and the
// disco ball turning on the middle hook
function tinsel(env) {
  let t = 0, strip = null;
  const look = GARLANDS.tinsel;
  const glints = Array.from({ length: 24 }, () => ({ u: Math.random(), ph: rnd(0, TAU), sp: rnd(1.2, 2.6) }));
  return {
    step(dt) { t += dt; },
    draw(ctx) {
      const sw = swag(env);
      const key = stripKey(env, sw, look);
      if (!strip || strip.key !== key) strip = garlandStrip(env, sw, look) || { key };
      if (strip.canvas) {
        ctx.globalAlpha = 1;
        ctx.drawImage(strip.canvas, 0, sw.y0 - strip.pad, env.W, strip.H);
      }
      ctx.fillStyle = '#FFF7D6';
      for (const g of glints) {
        const a = Math.max(0, Math.sin(t * g.sp + g.ph)) ** 8;
        if (a < 0.05) continue;
        const x = g.u * env.W;
        ctx.globalAlpha = a;
        ctx.save();
        ctx.translate(x, sw.y(x));
        star(ctx, 1.6 + 2.6 * a, 4, 0.22);
        ctx.restore();
      }
      // the disco ball, swaying a little on the middle hook; as it turns, a
      // few of its mirrors catch the light, crossing its face
      const h = clamp((env.room || 21) * 1.4, 24, 40);
      ctx.save();
      ctx.translate(Math.round(sw.n / 2) * sw.w, sw.y0 + 1);
      ctx.rotate(Math.sin(t * 0.9) * 0.05);
      ctx.globalAlpha = 1;
      if (paintDiscoBall(ctx, h)) {
        const r = h * 0.36, cy = h * 0.6;
        for (let k = 0; k < 6; k++) {
          const ang = t * 0.7 + (k * TAU) / 6;
          const face = Math.cos(ang);
          if (face <= 0.15) continue;
          ctx.globalAlpha = 0.9 * face;
          ctx.save();
          ctx.translate(Math.sin(ang) * r * 0.85, cy + ((k % 3) - 1) * r * 0.45);
          star(ctx, 1.2 + 2 * face, 4, 0.25);
          ctx.restore();
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  };
}

// Christmas's snowman (3.9.18). The snow piles up with nobody about; when the
// bank is a third of the way to melting, he's built on it. 3.9.23, rolled in
// and melting for real ("roll out into the screen, and assemble, instead of
// sliding"; "when it melts something looks off"): each ball rolls in from the
// edge, turning as it goes and growing as it picks up snow, kicking a little
// up behind it; the middle one and the small one stop beside him and are
// lifted on, landing with a squash and a puff of snow; then his buttons and
// face, arms, scarf, nose and hat. When the bank melts he melts with it the
// way snow does, solid to the last and never see-through: his head first,
// then his middle, while his base slumps into a wet heap of slush over a
// spreading puddle, dripping, and the snow packed under him goes slower than
// the rest of the bank, so he comes down with it instead of dropping; his hat and nose tip over and fall into it, his
// arms droop and drop, his scarf slides down after them, and the coal of his
// face and buttons is left lying in the slush. Then the slush, the puddle and
// his things go with the last of the snow, and the next bank gets a new
// snowman. Drawn once his pictures have loaded (until then he's built and
// melts unseen).
const SNOWMAN = {
  build: 0.33,            // how deep the bank is when he's built, of the depth it melts at
  roll: [2.4, 1.9, 1.7],  // seconds each ball rolls in: the big one, the middle, the small
  grow: 0.6,              // each starts this much of its size, and grows to it as it rolls
  gap: 0.3,               // between one ball and the next
  lift: 0.6,              // the middle and small ones lifted on
  settle: 0.35,           // a landing squash springing back
  dress: 2.6,             // his buttons and face, arms, scarf, nose and hat
  melt: 7.2,              // head first, then middle, then base; his things fall
  puddle: 3.6,            // the slush, the water and his things going
  fall: 0.5,              // one of his things falling
};
// when each ball starts rolling in, and when he's dressed
const SNOW_START = [0, SNOWMAN.roll[0] + SNOWMAN.gap];
SNOW_START.push(SNOW_START[1] + SNOWMAN.roll[1] + SNOWMAN.lift + SNOWMAN.gap);
const SNOW_DRESS = SNOW_START[2] + SNOWMAN.roll[2] + SNOWMAN.lift + SNOWMAN.settle;

// 3.9.20: his scarf, knitted in red and green stripes and wrapped round his
// neck: a band across the front where his head sits on his middle, curving
// round with him, a knot at his side and a tail hanging from it, swaying (the
// picture of a scarf on its own, laid over him, didn't wrap: "it dont wrap
// around his neck!"). (x, y): the middle of the band; w: across his neck.
function snowScarf(ctx, x, y, w, t) {
  const th = w * 0.26, sag = w * 0.09, left = x - w / 2, right = x + w / 2;
  const RED = '#C42A36', GREEN = '#1E7C3F';
  const band = () => {
    ctx.beginPath();
    ctx.moveTo(left, y - th / 2);
    ctx.quadraticCurveTo(x, y - th / 2 + sag * 2, right, y - th / 2);
    ctx.lineTo(right, y + th / 2);
    ctx.quadraticCurveTo(x, y + th / 2 + sag * 2, left, y + th / 2);
    ctx.closePath();
  };
  ctx.save();
  band();
  ctx.clip();
  ctx.fillStyle = RED;
  ctx.fillRect(left - 2, y - th, w + 4, th * 2 + sag * 2);
  ctx.fillStyle = GREEN;
  for (let k = -3; k <= 3; k++) ctx.fillRect(x + k * w * 0.17 - w * 0.045, y - th, w * 0.09, th * 2 + sag * 2);
  if (ctx.createLinearGradient) {
    // round with him: darker where it goes round to the back
    const g = ctx.createLinearGradient(left, 0, right, 0);
    if (g && g.addColorStop) {
      g.addColorStop(0, 'rgba(0,0,0,0.42)'); g.addColorStop(0.3, 'rgba(0,0,0,0)');
      g.addColorStop(0.7, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.42)');
      ctx.fillStyle = g;
      ctx.fillRect(left - 2, y - th, w + 4, th * 2 + sag * 2);
    }
  }
  ctx.restore();
  band();
  ctx.strokeStyle = 'rgba(70,10,16,0.55)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  // the knot at his side, and the tail hanging from it
  const kx = x + w * 0.3, ky = y + th * 0.35 + sag * 0.9, tl = w * 0.66, tw = th * 0.95;
  ctx.save();
  ctx.translate(kx, ky);
  ctx.rotate(0.14 + Math.sin(t * 1.3) * 0.05);
  const n = 5, seg = tl / n;
  for (let k = 0; k < n; k++) {
    ctx.fillStyle = k % 2 ? GREEN : RED;
    ctx.fillRect(-tw / 2, k * seg, tw, seg + 0.5);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(tw * 0.18, 0, tw * 0.32, tl);
  ctx.strokeStyle = RED;
  ctx.lineWidth = 0.9;
  for (let k = 0; k <= 4; k++) {
    const fx = -tw / 2 + (tw * k) / 4;
    ctx.beginPath();
    ctx.moveTo(fx, tl);
    ctx.lineTo(fx + 0.4, tl + tw * 0.38);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.ellipse(kx, ky, th * 0.42, th * 0.36, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(kx + th * 0.1, ky + th * 0.08, th * 0.22, th * 0.18, 0, 0, TAU);
  ctx.fill();
}
const SNOWMAN_BUILT = SNOW_DRESS + SNOWMAN.dress;
// his things: [picture, size in radii of which ball, that ball, the picture's
// own point that's on him]; and where each comes to rest in the slush (across
// from his middle, in radii of his big ball) and how it lies there
const SNOW_PART = { hat: [0, 2.1, 2, 0.48, 0.92], nose: [2, 1.1, 2, 0.1, 0.5], armL: [3, 1.9, 1, 0.93, 0.88], armR: [4, 1.9, 1, 0.07, 0.88] };
const SNOW_LUMPS = [[0.36, 0.3, 0.12], [0.64, 1.4, 0.1], [0.5, 2.5, 0.13], [0.74, 3.4, 0.09], [0.22, 4.3, 0.1],
                    [0.6, 5.1, 0.12], [0.84, 5.95, 0.08], [0.82, 2.0, 0.08]];
const SNOW_REST = { hat: { dx: -0.72, a: -0.45 }, nose: { dx: 0.82, a: 0.3 }, armL: { dx: -0.55, a: -0.85 },
                    armR: { dx: 0.55, a: 0.85 }, scarf: { dx: 0.08, a: 0.06 } };
function snowman(env, pile) {
  let phase = 'wait', t = 0, mt = 0, now = 0, x = 0;
  let bits = [], things = {}, coal = [];
  const unit = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v);
  const ease = (v) => { const u = unit(v); return u * u * (3 - 2 * u); };
  const radii = () => { const d0 = clamp(env.W * 0.1, 30, 46); return [d0 / 2, d0 * 0.38, d0 * 0.29]; };
  const floor = (at) => pile.base() - pile.level(at);
  // the three balls stacked: their centres from the bottom up (r: their radii, sy: their squash)
  const stacked = (gy, r, sy = [1, 1, 1]) => {
    const c0 = gy - 0.92 * r[0] * sy[0], c1 = c0 - 0.84 * r[0] * sy[0] - 0.8 * r[1] * sy[1];
    return [c0, c1, c1 - 0.8 * r[1] * sy[1] - 0.8 * r[2] * sy[2]];
  };
  // where ball k stops rolling: the big one on his spot, the others beside it
  const stopAt = (k, R) => (k ? x - (R[0] + R[k]) * 0.98 : x);
  // ball k rolling in from the left edge, p of the way: where it is, how big,
  // how far it has turned (back to none as it stops) and how fast it's going
  const rolling = (k, p, R) => {
    const g = SNOWMAN.grow, e = 1 - Math.pow(1 - unit(p), 2.2), x0 = -R[k] * 1.3, span = stopAt(k, R) - x0;
    const turned = (v) => (span / (R[k] * (1 - g))) * Math.log((g + (1 - g) * v) / g);
    const bx = x0 + span * e, r = R[k] * (g + (1 - g) * e);
    return { x: bx, y: floor(bx) - r * 0.92, r, a: turned(e) - turned(1), sx: 1, sy: 1, roll: Math.sqrt(1 - e),
             v: (span * 2.2 * Math.pow(1 - unit(p), 1.2)) / SNOWMAN.roll[k] };
  };
  // ball k u seconds into the build (null before it comes): rolling in; then
  // the middle and small ones crouch, are lifted on and land with a squash
  const building = (k, u, R, top) => {
    const s = u - SNOW_START[k], rk = SNOWMAN.roll[k];
    if (s < 0) return null;
    if (s < rk) return rolling(k, s / rk, R);
    if (!k) return { x, y: top[0], r: R[0], a: 0, sx: 1, sy: 1 };
    const l = (s - rk) / SNOWMAN.lift, bx = stopAt(k, R), by = floor(bx) - R[k] * 0.92;
    if (l < 0.2) {
      const q = Math.sin(Math.PI * (l / 0.2)) * 0.1;
      return { x: bx, y: by + R[k] * q, r: R[k], a: 0, sx: 1 + q * 0.6, sy: 1 - q };
    }
    if (l < 1) {
      const q = (l - 0.2) / 0.8, e = ease(q), arc = Math.sin(Math.PI * q);
      return { x: bx + (x - bx) * e, y: by + (top[k] - by) * e - arc * R[k] * 1.3, r: R[k], a: 0,
               sx: 1 - arc * 0.04, sy: 1 + arc * 0.06 };
    }
    const d = (s - rk - SNOWMAN.lift) / SNOWMAN.settle;
    const q = d < 1 ? 0.13 * (1 - d) * (1 - d) * Math.cos(3 * Math.PI * d) : 0;
    return { x, y: top[k] + R[k] * q, r: R[k], a: 0, sx: 1 + q * 0.6, sy: 1 - q };
  };
  // mt seconds into his melt: how far each ball has gone (k, 0 to 1: head
  // first), their sizes, squash and centres, and pt, how far the slush has gone
  // The snow packed under him goes slower than the rest of the bank: he comes
  // down from where he stood (gy0) to the ground as he melts, not with the
  // bank (it goes most of the way in a couple of seconds, and he dropped
  // with it), on a hill of it that melts with him: flat under him for `flat`
  // either side, rounding down to the bank by `foot`
  let gy0 = 0;
  const hill = (R) => ({ flat: R[0] * 0.55, foot: R[0] * 3.4 });
  const ground = (at, g) => {
    const bank = floor(at), d = Math.abs(at - x), h = hill(g.R);
    if (g.gy >= bank || d >= h.foot) return bank;
    return g.gy + (bank - g.gy) * ease((d - h.flat) / (h.foot - h.flat));
  };
  // mt seconds into his melt: how far each ball has gone (k, 0 to 1: head
  // first), their sizes, squash and centres, and pt, how far the slush has gone
  const melted = (R) => {
    const m = mt / SNOWMAN.melt, pt = unit((mt - SNOWMAN.melt) / SNOWMAN.puddle), after = ease(pt);
    const k = [ease((m - 0.3) / 0.7), ease((m - 0.15) / 0.6), ease(m / 0.5)];
    const r = [R[0] * (1 - 0.42 * k[0]) * (1 - 0.35 * after), R[1] * (1 - 0.85 * k[1]), R[2] * (1 - 0.85 * k[2])];
    const sy = [(1 - 0.55 * k[0]) * (1 - 0.6 * after), 1 - 0.25 * k[1], 1 - 0.25 * k[2]];
    const sx = [1 + 0.32 * k[0], 1 + 0.12 * k[1], 1 + 0.12 * k[2]];
    const gy = Math.min(floor(x), gy0 + (pile.base() - 1 - gy0) * ease(m));
    return { k, r, sy, sx, gy, pt, R, c: stacked(gy, r, sy) };
  };
  // the top of the slush at `at`, or of the snow beside it
  const slushY = (at, g) => {
    const hw = g.r[0] * g.sx[0], dx = (at - x) / hw, gy = ground(at, g);
    return Math.abs(dx) < 1 ? Math.min(gy, g.c[0] - g.r[0] * g.sy[0] * Math.sqrt(1 - dx * dx) + 1.5) : gy;
  };
  // the hill under him, coloured like the bank, with its edge
  const drawHill = (ctx, g) => {
    const h = hill(g.R), bank = floor(x);
    if (bank - g.gy < 0.5) return;
    const lim = pile.limit(), base = pile.base(), from = x - h.foot, to = x + h.foot, n = 24;
    ctx.globalAlpha = 0.96;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) { const at = from + ((to - from) * i) / n; if (i) ctx.lineTo(at, ground(at, g)); else ctx.moveTo(at, ground(at, g)); }
    for (let i = n; i >= 0; i--) { const at = from + ((to - from) * i) / n; ctx.lineTo(at, floor(at) + 0.5); }
    ctx.closePath();
    const gr = ctx.createLinearGradient && ctx.createLinearGradient(0, base - lim, 0, base);
    if (gr && gr.addColorStop) { gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(1, '#D6E9FF'); ctx.fillStyle = gr; } else ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#B9D7F5';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) { const at = from + ((to - from) * i) / n; if (i) ctx.lineTo(at, ground(at, g) + 1.5); else ctx.moveTo(at, ground(at, g) + 1.5); }
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  // his things on him, tipping as what holds them melts: each one's own point, and its turn
  const onHim = (g) => {
    const [, r1, r2] = g.r, [, sy1, sy2] = g.sy, [, c1, c2] = g.c, [, k1, k2] = g.k, side = r1 * g.sx[1] * 0.8;
    return {
      hat: { x: x + g.R[2] * 0.08, y: c2 - r2 * sy2 * 0.68, a: -0.4 * k2 },
      nose: { x: x + r2 * 0.04, y: c2 + r2 * sy2 * 0.08, a: 0.55 * k2 },
      armL: { x: x - side, y: c1 - r1 * sy1 * 0.16, a: -0.9 * k1 },
      armR: { x: x + side, y: c1 - r1 * sy1 * 0.16, a: 0.9 * k1 },
      scarf: { x, y: c2 + r2 * sy2 * 0.86, a: 0 },
    };
  };
  // where a thing is: on him, falling (and bouncing once), or lying in the slush
  const pose = (name, g, on) => {
    const f = things[name];
    if (!f) return on[name];
    const s = SNOW_REST[name], at = x + s.dx * g.R[0], to = { x: at, y: slushY(at, g), a: s.a };
    const k = unit((mt - f.t0) / SNOWMAN.fall), e = ease(k), drop = k < 0.8 ? (k / 0.8) * (k / 0.8) : 1;
    const hop = k > 0.8 ? Math.sin((Math.PI * (k - 0.8)) / 0.2) * g.R[2] * 0.22 : 0;
    return { x: f.from.x + (to.x - f.from.x) * e, y: f.from.y + (to.y - f.from.y) * drop - hop, a: f.from.a + (to.a - f.from.a) * e, k };
  };
  // a ball (picture i) as b has it: turned, squashed, and wet as it melts
  const ball = (ctx, i, b, wet = 0) => {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(b.sx, b.sy);
    if (b.a) ctx.rotate(b.a);
    const drawn = paintSnowball(ctx, i, b.r * 2);
    if (drawn && b.roll > 0) {
      // rolling: the lumps of snow it has picked up go round with it, each
      // lit from where the light is (above, to the left), not turning with it
      const r = b.r, k = b.roll, ca = Math.cos(b.a), sa = Math.sin(b.a);
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.95, 0, TAU);
      ctx.clip();
      ctx.rotate(-b.a);
      for (const [d, ang, sz] of SNOW_LUMPS) {
        const lx = Math.cos(ang) * d * r, ly = Math.sin(ang) * d * r;
        const px = lx * ca - ly * sa, py = lx * sa + ly * ca, s2 = sz * r;
        ctx.strokeStyle = `rgba(122,152,190,${(0.6 * k).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.7, s2 * 0.5);
        ctx.beginPath();
        ctx.arc(px, py, s2, -0.35, 2.05);
        ctx.stroke();
        ctx.fillStyle = `rgba(255,255,255,${(0.85 * k).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px - s2 * 0.35, py - s2 * 0.4, s2 * 0.42, 0, TAU);
        ctx.fill();
      }
      const gr = ctx.createRadialGradient && ctx.createRadialGradient(-r * 0.35, -r * 0.4, 0, -r * 0.35, -r * 0.4, r * 1.45);
      if (gr && gr.addColorStop) {
        gr.addColorStop(0, `rgba(255,255,255,${(0.35 * k).toFixed(3)})`);
        gr.addColorStop(0.55, 'rgba(255,255,255,0)');
        gr.addColorStop(1, `rgba(80,110,150,${(0.4 * k).toFixed(3)})`);
        ctx.fillStyle = gr;
        ctx.fillRect(-r, -r, r * 2, r * 2);
      }
      ctx.restore();
    }
    if (drawn && wet > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.95, 0, TAU);
      ctx.clip();
      ctx.fillStyle = `rgba(118,160,205,${(0.3 * wet).toFixed(3)})`;
      ctx.fillRect(-b.r, -b.r, b.r * 2, b.r * 2);
      ctx.fillStyle = `rgba(255,255,255,${(0.5 * wet).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(-b.r * 0.34, -b.r * 0.44, b.r * 0.28, b.r * 0.11, -0.55, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  };
  const thing = (ctx, name, p, R, k = 1) => {
    const [i, size, of, ax, ay] = SNOW_PART[name];
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.a) ctx.rotate(p.a);
    if (k !== 1) ctx.scale(k, k);
    paintSnowPart(ctx, i, R[of] * size, ax, ay);
    ctx.restore();
  };
  const spray = (px, py, n, o) => {
    for (let i = 0; i < n && bits.length < 140; i++) {
      bits.push({ kind: 'snow', x: px + rnd(-o.spread, o.spread), y: py, vx: o.vx ? o.vx() : rnd(-70, 70), vy: -rnd(o.up[0], o.up[1]),
                  life: rnd(0.3, 0.6), s: rnd(0.7, 1.6) });
    }
  };
  const drawBuilt = (ctx, R, u) => {
    const top = stacked(floor(x), R), [, midC, headC] = top, t3 = u - SNOW_DRESS, d1 = R[1] * 2, d2 = R[2] * 2;
    const b0 = building(0, u, R, top), b1 = building(1, u, R, top), b2 = building(2, u, R, top);
    if (b0) ball(ctx, 0, b0);
    if (b1) {
      ball(ctx, 1, b1);
      // his buttons show once he's dressed
      if (t3 > 0) { ctx.globalAlpha = ease(t3 / 0.5); ball(ctx, 4, b1); ctx.globalAlpha = 1; }
    }
    // arms first, behind his scarf
    if (t3 > 0.5) {
      const k = ease((t3 - 0.5) / 0.5);
      thing(ctx, 'armL', { x: x - R[1] * 0.8, y: midC - R[1] * 0.16 }, R, k);
      thing(ctx, 'armR', { x: x + R[1] * 0.8, y: midC - R[1] * 0.16 }, R, k);
    }
    if (b2) {
      ball(ctx, 2, b2);
      if (t3 > 0) { ctx.globalAlpha = ease(t3 / 0.5); ball(ctx, 3, b2); ctx.globalAlpha = 1; }
    }
    // the scarf is drawn, not a picture: only on him once his pictures are in
    if (t3 > 1 && painted('snowballs')) {
      ctx.globalAlpha = ease((t3 - 1) / 0.4);
      snowScarf(ctx, x, headC + d2 * 0.43, d1 * 0.8, now);
      ctx.globalAlpha = 1;
    }
    if (t3 > 1.5) thing(ctx, 'nose', { x: x + R[2] * 0.04, y: headC + R[2] * 0.08 }, R, ease((t3 - 1.5) / 0.4));
    if (t3 > 1.9) {
      // the hat drops on
      const k = ease((t3 - 1.9) / 0.6);
      ctx.globalAlpha = Math.min(1, k * 2);
      thing(ctx, 'hat', { x: x + R[2] * 0.08, y: headC - R[2] * 0.68 - (1 - k) * R[2] * 2.8 }, R);
      ctx.globalAlpha = 1;
    }
  };
  // the water he melts into, spreading under him, with the light on it
  const water = (ctx, g, gone) => {
    const grow = ease((mt / SNOWMAN.melt - 0.2) / 0.8);
    if (grow <= 0 || gone <= 0) return;
    let hw = g.R[0] * (0.8 + 1.6 * grow) * (1 - 0.2 * ease(g.pt));
    if (floor(x) - g.gy > 2) hw = Math.min(hw, hill(g.R).flat * 1.05);
    const hh = hw * 0.17, cy = g.gy - hh * 0.25;
    ctx.globalAlpha = gone * Math.min(1, grow * 1.6);
    ctx.save();
    ctx.translate(x, cy);
    ctx.scale(1, hh / hw);
    // still water: clear-edged, a little darker at its rim
    const gr = ctx.createRadialGradient && ctx.createRadialGradient(0, 0, hw * 0.2, 0, 0, hw);
    if (gr && gr.addColorStop) {
      gr.addColorStop(0, 'rgba(196,224,248,0.62)');
      gr.addColorStop(0.85, 'rgba(150,192,232,0.5)');
      gr.addColorStop(1, 'rgba(120,165,210,0.55)');
      ctx.fillStyle = gr;
    } else ctx.fillStyle = 'rgba(170,205,240,0.55)';
    ctx.beginPath();
    ctx.arc(0, 0, hw, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x - hw * 0.15, cy - hh * 0.2, hw * 0.5, hh * 0.45, 0, Math.PI * 1.08, Math.PI * 1.62);
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  const drawMelt = (ctx, R) => {
    const g = melted(R), on = onHim(g), gone = 1 - ease((g.pt - 0.35) / 0.65), pictured = painted('snowballs');
    if (pictured) { drawHill(ctx, g); water(ctx, g, gone); }
    // the slush: his big ball slumping, solid to the end, then sinking away
    ctx.globalAlpha = 1 - ease((g.pt - 0.25) / 0.75);
    ball(ctx, 0, { x, y: g.c[0], r: g.r[0], a: 0, sx: g.sx[0], sy: g.sy[0] }, Math.min(1, g.k[0] + 0.25 * g.k[1]));
    // the coal of his face and buttons, left lying in it
    if (pictured) {
      for (const c of coal) {
        const show = ease(((c.face ? g.k[2] : g.k[1]) - 0.85) / 0.15) * gone;
        if (show <= 0) continue;
        const at = x + c.dx * R[0], cy = slushY(at, g) - 0.8, s = R[2] * 0.1 * c.s;
        ctx.globalAlpha = show;
        ctx.fillStyle = '#18181C';
        ctx.beginPath();
        ctx.ellipse(at, cy, s * 1.2, s, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(at - s * 0.4, cy - s * 0.35, s * 0.3, 0, TAU);
        ctx.fill();
      }
    }
    // his middle and head, melting: solid until all but the last of each has gone
    const mid = 1 - ease((g.k[1] - 0.82) / 0.18), head = 1 - ease((g.k[2] - 0.82) / 0.18);
    if (mid > 0) { ctx.globalAlpha = mid; ball(ctx, 4, { x, y: g.c[1], r: g.r[1], a: 0, sx: g.sx[1], sy: g.sy[1] }, g.k[1]); }
    // his things: still on him, falling, or lying in the slush
    ctx.globalAlpha = gone;
    thing(ctx, 'armL', pose('armL', g, on), R);
    thing(ctx, 'armR', pose('armR', g, on), R);
    if (head > 0) { ctx.globalAlpha = head; ball(ctx, 3, { x, y: g.c[2], r: g.r[2], a: 0, sx: g.sx[2], sy: g.sy[2] }, g.k[2]); }
    ctx.globalAlpha = gone;
    if (pictured) {
      const sp = pose('scarf', g, on);
      if (!things.scarf) snowScarf(ctx, sp.x, sp.y, R[1] * 1.6, now);
      else {
        // slid down: lying flat in the slush
        const flat = ease(sp.k);
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(sp.a);
        ctx.scale(1 + 0.1 * flat, 1 - 0.5 * flat);
        snowScarf(ctx, 0, 0, R[1] * 1.6, 0);
        ctx.restore();
      }
    }
    thing(ctx, 'nose', pose('nose', g, on), R);
    thing(ctx, 'hat', pose('hat', g, on), R);
    ctx.globalAlpha = 1;
  };
  const drawBits = (ctx) => {
    for (const b of bits) {
      if (b.kind === 'ripple') {
        const p = 1 - b.life / b.max, rr = 1.5 + 5 * p;
        ctx.globalAlpha = 0.7 * (1 - p);
        ctx.strokeStyle = '#E6F4FF';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, rr, rr * 0.32, 0, 0, TAU);
        ctx.stroke();
      } else if (b.kind === 'drip') {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#CFE8FF';
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, b.s * 0.9, b.s * 1.6, 0, 0, TAU);
        ctx.fill();
      } else {
        ctx.globalAlpha = Math.min(1, b.life * 3) * 0.9;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.s, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  };
  return {
    phase: () => phase,
    step(dt) {
      t += dt;
      now += dt;
      const R = radii();
      if (phase === 'wait') {
        if (!pile.melting() && pile.fill() >= SNOWMAN.build) {
          phase = 'build'; t = 0; x = clamp(env.W * 0.2, 56, 170); things = {}; bits = [];
          coal = [-0.28, 0.04, 0.3, -0.5, -0.06, 0.46].map((dx, i) => ({ dx: dx + rnd(-0.06, 0.06), face: i < 3, s: rnd(0.85, 1.15) }));
        }
      } else if (phase === 'build' || phase === 'stand') {
        if (pile.melting()) { phase = 'melt'; t = 0; mt = 0; gy0 = floor(x); }
        else if (phase === 'build') {
          if (painted('snowballs')) {
            const top = stacked(floor(x), R);
            for (let k = 0; k < 3; k++) {
              // a little snow kicked up behind a rolling ball, and a puff where one lands
              const s = t - SNOW_START[k], land = SNOWMAN.roll[k] + SNOWMAN.lift;
              if (s >= 0 && s < SNOWMAN.roll[k]) {
                const b = rolling(k, s / SNOWMAN.roll[k], R);
                if (Math.random() < b.v * dt * 0.25) spray(b.x - b.r * 0.55, floor(b.x) - 1, 1, { spread: 2, vx: () => -rnd(10, 45), up: [25, 75] });
              }
              if (k && s - dt < land && s >= land) spray(x, top[k] + R[k] * 0.85, 10, { spread: R[k] * 0.6, up: [30, 90] });
            }
          }
          if (t >= SNOWMAN_BUILT) { phase = 'stand'; t = 0; }
        }
      } else {
        mt += dt;
        const g = melted(R), on = onHim(g);
        // his things fall as what holds them melts
        const fall = (name, when) => { if (when && !things[name]) things[name] = { t0: mt, from: on[name] }; };
        fall('nose', g.k[2] >= 0.7);
        fall('hat', g.k[2] >= 0.78);
        fall('scarf', g.k[1] >= 0.6);
        fall('armL', g.k[1] >= 0.66);
        fall('armR', g.k[1] >= 0.74);
        // and he drips
        if (phase === 'melt' && painted('snowballs')) {
          for (let k = 0; k < 3; k++) {
            if (g.k[k] <= 0.03 || g.k[k] >= 0.97 || Math.random() > dt * 5 || bits.length >= 140) continue;
            const a = rnd(0.15, 0.85) * Math.PI;
            bits.push({ kind: 'drip', x: x + Math.cos(a) * g.r[k] * g.sx[k], y: g.c[k] + Math.sin(a) * g.r[k] * g.sy[k],
                        vx: 0, vy: rnd(8, 24), life: 3, s: rnd(0.9, 1.3) });
          }
        }
        if (phase === 'melt' && mt >= SNOWMAN.melt) { phase = 'puddle'; t = 0; }
        else if (phase === 'puddle' && mt >= SNOWMAN.melt + SNOWMAN.puddle) { phase = 'wait'; t = 0; bits = []; things = {}; }
      }
      // the snow kicked up and puffed out falls back; drips run into the slush or the water
      if (bits.length) {
        const g = phase === 'melt' || phase === 'puddle' ? melted(R) : null;
        for (let i = bits.length - 1; i >= 0; i--) {
          const b = bits[i];
          b.life -= dt;
          if (b.kind === 'ripple') { if (b.life <= 0) bits.splice(i, 1); continue; }
          b.vy += (b.kind === 'drip' ? 650 : 380) * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.kind === 'drip') {
            const gy = floor(b.x), to = g ? slushY(b.x, g) : gy;
            if (b.y >= to) {
              // into the water: a ripple; onto the slush: gone into it
              if (to >= gy - 0.5) bits[i] = { kind: 'ripple', x: b.x, y: gy - 1, life: 0.5, max: 0.5, s: b.s };
              else bits.splice(i, 1);
              continue;
            }
          }
          if (b.life <= 0) bits.splice(i, 1);
        }
      }
    },
    draw(ctx) {
      if (phase === 'wait') return;
      const R = radii();
      if (phase === 'build' || phase === 'stand') drawBuilt(ctx, R, phase === 'build' ? t : SNOWMAN_BUILT);
      else drawMelt(ctx, R);
      if (bits.length) drawBits(ctx);
      ctx.globalAlpha = 1;
    },
  };
}

// yAt (3.9.30): the height for the next pass, when it gives one (Santa across
// the moon on Christmas Eve night), instead of one in yBand
function visitor(env, { every, speed, ground, draw, size, firstIn = 2.5, yBand = [0.12, 0.3], lead = 1.2, yAt = null }) {
  let v = null, wait = firstIn * calm(env);
  const start = () => {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const s = size();
    const at = !ground && yAt ? yAt() : null;
    v = { dir, s, x: dir > 0 ? -s * lead : env.W + s * lead, t: 0,
          y: ground ? 0 : at != null ? at : env.top + (env.ground - env.top) * rnd(yBand[0], yBand[1]) };
  };
  return {
    cfg: { every, speed, ground, draw, size, firstIn, yBand, lead, yAt },
    visible: () => !!v,
    place(x) { start(); v.x = x; },
    // 3.9.23: come by now (a new best share), unless already on the way;
    // o.y: at this height (across the moon on Christmas Eve)
    summon(o = {}) { if (v) return false; start(); if (o.y != null && !ground) v.y = o.y; return true; },
    // where it is now: x, y, the way it faces and its size (or null)
    pos: () => (v ? { x: v.x, y: ground ? env.ground : v.y + Math.sin(v.t * 1.4) * 8, dir: v.dir, s: v.s } : null),
    step(dt) {
      if (!v) { if (env.level !== 'lights' && (wait -= dt) <= 0) start(); return; }
      v.t += dt;
      v.x += v.dir * speed * dt;
      // keep to that height when it moves (the moon moves when the page is
      // measured again, as it is just after it opens): glide there
      if (yAt && !ground) { const at = yAt(); if (at != null) v.y += (at - v.y) * Math.min(1, dt * 1.6); }
      if ((v.dir > 0 && v.x > env.W + v.s * lead) || (v.dir < 0 && v.x < -v.s * lead)) { v = null; wait = rnd(every[0], every[1]) * calm(env); }
    },
    draw(ctx) {
      if (!v) return;
      ctx.save();
      ctx.translate(v.x, ground ? env.ground : v.y + Math.sin(v.t * 1.4) * 8);
      if (v.dir < 0) ctx.scale(-1, 1);
      draw(ctx, v.s, v.t);
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  };
}

function bunny(ctx, s, t) {
  const phase = (t * 1.7) % 1;
  const lift = Math.sin(Math.PI * phase) * s * 0.45;
  ctx.translate(0, -lift);
  ctx.globalAlpha = 0.97;
  ctx.fillStyle = '#F4EFEA';
  ctx.beginPath();
  ctx.ellipse(-s * 0.05, -s * 0.3, s * 0.32, s * 0.24, -0.15, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-s * 0.2, -s * 0.12, s * 0.16, s * 0.1, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(s * 0.26, -s * 0.5, s * 0.16, 0, TAU);
  ctx.fill();
  for (const [dx, a] of [[0.2, -0.25], [0.3, 0.1]]) {
    ctx.save();
    ctx.translate(s * dx, -s * 0.64);
    ctx.rotate(a);
    ctx.fillStyle = '#F4EFEA';
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.18, s * 0.06, s * 0.2, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FFB3DE';
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.18, s * 0.03, s * 0.14, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-s * 0.37, -s * 0.36, s * 0.08, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#2B2B2B';
  ctx.beginPath();
  ctx.arc(s * 0.32, -s * 0.53, s * 0.025, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#FF8FB8';
  ctx.beginPath();
  ctx.arc(s * 0.41, -s * 0.47, s * 0.025, 0, TAU);
  ctx.fill();
}

function witch(ctx, s, t) {
  ctx.globalAlpha = 0.95;
  ctx.strokeStyle = '#8B5A2B';
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.beginPath();
  ctx.moveTo(-s * 0.55, s * 0.05);
  ctx.lineTo(s * 0.5, -s * 0.02);
  ctx.stroke();
  ctx.strokeStyle = '#D9B26B';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = -3; k <= 3; k++) { ctx.moveTo(-s * 0.5, s * 0.05); ctx.lineTo(-s * 0.78, s * 0.05 + k * s * 0.04); }
  ctx.stroke();
  ctx.fillStyle = '#2A0F3D';
  ctx.strokeStyle = 'rgba(255,138,0,0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, s * 0.02);
  ctx.lineTo(s * 0.15, s * 0.0);
  ctx.lineTo(0, -s * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7ED957';
  ctx.beginPath();
  ctx.arc(s * 0.03, -s * 0.44, s * 0.07, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#2A0F3D';
  ctx.beginPath();
  ctx.moveTo(-s * 0.12, -s * 0.48);
  ctx.lineTo(s * 0.16, -s * 0.5);
  ctx.lineTo(-s * 0.06, -s * 0.82 + Math.sin(t * 3) * s * 0.03);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#3D1A52';
  ctx.lineWidth = Math.max(1.2, s * 0.04);
  ctx.beginPath();
  ctx.moveTo(-s * 0.1, -s * 0.08);
  ctx.lineTo(-s * 0.28 - Math.sin(t * 5) * s * 0.05, -s * 0.18);
  ctx.stroke();
}

function gulls(ctx, s, t) {
  // 3.9.12: painted gulls, flapping, in the same V
  if (painted('gull')) {
    for (const [dx, dy, ph] of [[0, 0, 0], [-s * 0.9, s * 0.3, 1.3], [-s * 1.6, -s * 0.2, 2.1]]) {
      ctx.save();
      ctx.translate(dx, dy);
      paintGull(ctx, s * 1.7, Math.sin(t * 7 + ph));
      ctx.restore();
    }
    return;
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(1.4, s * 0.06);
  ctx.lineCap = 'round';
  for (const [dx, dy, ph] of [[0, 0, 0], [-s * 0.9, s * 0.3, 1.3], [-s * 1.6, -s * 0.2, 2.1]]) {
    const f = Math.sin(t * 7 + ph) * s * 0.18;
    ctx.beginPath();
    ctx.moveTo(dx - s * 0.5, dy - f);
    ctx.quadraticCurveTo(dx - s * 0.22, dy - s * 0.25 - f, dx, dy);
    ctx.quadraticCurveTo(dx + s * 0.22, dy - s * 0.25 - f, dx + s * 0.5, dy - f);
    ctx.stroke();
  }
}

// ── props standing on the footer ───────────────────────────────────────────
function pumpkins(env) {
  let t = 0, flick = 1;
  const at = () => (env.W > 700 ? [0.06, 0.5, 0.93] : [0.08, 0.9]);
  return {
    still: true,
    step(dt) { t += dt; flick = clamp(flick + rnd(-1, 1) * dt * 6, 0.55, 1); },
    draw(ctx) {
      at().forEach((fx, i) => {
        const s = (env.W > 700 ? 46 : 36) * (i === 1 ? 1.12 : 1);
        const x = env.W * fx, y = env.ground;
        glow(ctx, x, y - s * 0.38, s * 0.95, '#FF8A00', 0.35 * flick);
        ctx.save();
        ctx.translate(x, y);
        ctx.globalAlpha = 1;
        if (paintPumpkin(ctx, i, s * 1.15)) {
          // the candle inside flickers
          ctx.globalCompositeOperation = 'lighter';
          glow(ctx, 0, -s * 0.36, s * 0.42, '#FF9A2E', 0.22 * flick);
          ctx.globalCompositeOperation = 'source-over';
          ctx.restore();
          return;
        }
        for (const [ox, rx, c] of [[-0.26, 0.3, '#D35400'], [0.26, 0.3, '#D35400'], [0, 0.34, '#F07C00']]) {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.ellipse(ox * s, -s * 0.36, rx * s, s * 0.36, 0, 0, TAU);
          ctx.fill();
        }
        ctx.strokeStyle = '#4E7A1E';
        ctx.lineWidth = s * 0.08;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.68);
        ctx.quadraticCurveTo(s * 0.04, -s * 0.84, s * 0.12, -s * 0.86);
        ctx.stroke();
        const face = `rgba(255,${Math.round(190 + 50 * flick)},60,${0.75 + 0.25 * flick})`;
        ctx.fillStyle = face;
        ctx.beginPath();
        ctx.moveTo(-s * 0.26, -s * 0.44); ctx.lineTo(-s * 0.1, -s * 0.44); ctx.lineTo(-s * 0.18, -s * 0.58); ctx.closePath();
        ctx.moveTo(s * 0.26, -s * 0.44); ctx.lineTo(s * 0.1, -s * 0.44); ctx.lineTo(s * 0.18, -s * 0.58); ctx.closePath();
        ctx.moveTo(-s * 0.05, -s * 0.34); ctx.lineTo(s * 0.05, -s * 0.34); ctx.lineTo(0, -s * 0.42); ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-s * 0.32, -s * 0.24);
        for (let k = 0; k <= 8; k++) ctx.lineTo(-s * 0.32 + (k * s * 0.64) / 8, -s * (k % 2 ? 0.18 : 0.26));
        ctx.lineTo(s * 0.32, -s * 0.24);
        ctx.quadraticCurveTo(0, -s * 0.02, -s * 0.32, -s * 0.24);
        ctx.fill();
        ctx.restore();
      });
    },
  };
}

function spider(env) {
  let t = rnd(0, 10);
  return {
    step(dt) { t += dt; },
    draw(ctx) {
      const x = env.W * 0.82 + Math.sin(t * 0.7) * 6;
      const len = 40 + (Math.sin(t * 0.55) * 0.5 + 0.5) * 70;
      const y = env.top + len;
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(env.W * 0.82, env.top);
      ctx.lineTo(x, y - 6);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(x, y - 7);
      ctx.rotate(Math.sin(t * 1.1) * 0.08);
      const done = paintSpider(ctx, 40);
      ctx.restore();
      if (done) return;
      ctx.strokeStyle = '#1A1025';
      ctx.lineWidth = 1.6;
      for (const d of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          const w = Math.sin(t * 6 + k + (d > 0 ? 1 : 0)) * 1.5;
          ctx.beginPath();
          ctx.moveTo(x, y - 2 + k * 1.6);
          ctx.lineTo(x + d * 7, y - 7 + k * 3 + w);
          ctx.lineTo(x + d * 11, y + 1 + k * 3.5 + w);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#1A1025';
      ctx.beginPath();
      ctx.arc(x, y + 2, 6, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y - 4, 3.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#FF3B3B';
      ctx.beginPath();
      ctx.arc(x - 1.4, y - 4.6, 0.9, 0, TAU);
      ctx.arc(x + 1.4, y - 4.6, 0.9, 0, TAU);
      ctx.fill();
    },
  };
}

function flowers(env, colors) {
  let t = 0;
  const gap = 22;
  const kinds = Array.from({ length: 120 }, () => ({ h: rnd(16, 30), c: pick(colors), ph: rnd(0, TAU), f: Math.floor(rnd(0, 6)) }));
  return {
    step(dt) { t += dt; },
    draw(ctx) {
      for (let i = 0, x = 8; x < env.W; i++, x += gap) {
        const k = kinds[i % kinds.length];
        const sway = Math.sin(t * 1.3 + k.ph) * 3;
        const g = env.ground;
        ctx.globalAlpha = 0.95;
        ctx.save();
        ctx.translate(x, g);
        const done = paintFlower(ctx, k.f, k.h + 10, sway / (k.h + 10));
        ctx.restore();
        if (done) continue;
        ctx.strokeStyle = '#3FA34D';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, g);
        ctx.quadraticCurveTo(x + sway * 0.3, g - k.h * 0.5, x + sway, g - k.h);
        ctx.stroke();
        ctx.fillStyle = '#4CBF5A';
        ctx.beginPath();
        ctx.ellipse(x + 3, g - k.h * 0.35, 2, 6, 0.6, 0, TAU);
        ctx.fill();
        ctx.fillStyle = k.c;
        ctx.beginPath();
        const hx = x + sway, hy = g - k.h;
        ctx.moveTo(hx - 5, hy - 1);
        ctx.lineTo(hx - 5, hy - 9);
        ctx.lineTo(hx - 2, hy - 5);
        ctx.lineTo(hx, hy - 10);
        ctx.lineTo(hx + 2, hy - 5);
        ctx.lineTo(hx + 5, hy - 9);
        ctx.lineTo(hx + 5, hy - 1);
        ctx.quadraticCurveTo(hx, hy + 4, hx - 5, hy - 1);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}

function rainbowGold(env) {
  let t = 0;
  const bands = ['#FF3B3B', '#FF8C1A', '#FFD700', '#2BD94F', '#3BA3FF', '#7A5CFF'];
  return {
    still: true,
    step(dt) { t += dt; },
    draw(ctx) {
      const r0 = clamp(env.W * 0.16, 52, 110);
      const cx = env.W - r0 * 1.15, cy = env.ground;
      ctx.lineWidth = r0 * 0.07;
      bands.forEach((c, i) => {
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = c;
        ctx.beginPath();
        ctx.arc(cx, cy, r0 - i * r0 * 0.07, Math.PI, TAU);
        ctx.stroke();
      });
      // the pot of gold at its right end
      const px = cx + r0 * 0.78, py = cy;
      ctx.globalAlpha = 1;
      for (let k = 0; k < 7; k++) {
        ctx.save();
        ctx.translate(px - 10 + (k % 4) * 7, py - 20 - Math.floor(k / 4) * 5);
        goldCoin(ctx, 9, 1);
        ctx.restore();
      }
      ctx.fillStyle = '#1F1F1F';
      ctx.beginPath();
      ctx.ellipse(px, py - 10, 15, 11, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#333';
      ctx.fillRect(px - 16, py - 20, 32, 4);
      glow(ctx, px, py - 22, 16, '#FFD700', 0.45 + 0.25 * Math.sin(t * 3));
    },
  };
}

function cautionTape(env) {
  let t = 0;
  return {
    step(dt) { t += dt; },
    draw(ctx) {
      const y0 = env.ground - 14, h = 10;
      ctx.save();
      ctx.beginPath();
      for (let x = 0; x <= env.W; x += 6) {
        const y = y0 + Math.sin(x * 0.02 + t * 0.8) * 2;
        if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      for (let x = env.W; x >= 0; x -= 6) ctx.lineTo(x, y0 + h + Math.sin(x * 0.02 + t * 0.8) * 2);
      ctx.closePath();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#FFC400';
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = '#111';
      for (let x = -20 + ((t * 10) % 20); x < env.W + 20; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x, y0 - 4);
        ctx.lineTo(x + 8, y0 - 4);
        ctx.lineTo(x + 2, y0 + h + 4);
        ctx.lineTo(x - 6, y0 + h + 4);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  };
}

// Labor Day: a pickaxe comes down somewhere along the bottom, and sparks fly
function strikes(env, colors) {
  const sparks = [], embers = [];
  let swing = null, wait = 0.2;
  const scale = clamp(Math.min(env.W, env.H) / 600, 0.9, 1.4);
  const burst = (x, y) => {
    for (let i = 0, n = Math.round(rnd(22, 34)); i < n; i++) {
      const a = -Math.PI / 2 + rnd(-1.0, 1.0);
      const v = rnd(210, 430) * scale;
      const life = rnd(0.6, 1.3);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color: pick(colors) });
    }
  };
  for (let i = 0; i < Math.round(clamp((env.W * env.H) / 40000, 8, 22)); i++) {
    embers.push({ x: rnd(0, env.W), y: rnd(env.top, env.ground), vy: -rnd(10, 26), s: rnd(1.2, 2.6), phase: rnd(0, TAU), color: pick(colors) });
  }
  return {
    step(dt) {
      wait -= dt;
      if (!swing && wait <= 0) swing = { x: rnd(env.W * 0.1, env.W * 0.9), t: 0 };
      if (swing) {
        swing.t += dt;
        if (swing.t >= 0.22 && !swing.hit) { swing.hit = true; burst(swing.x, env.ground - 18); }
        if (swing.t > 0.55) { swing = null; wait = rnd(0.5, 1.2); }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.vy += 380 * scale * dt;
        s.x += s.vx * dt; s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) sparks.splice(i, 1);
      }
      for (const e of embers) {
        e.y += e.vy * dt; e.phase += dt * 3;
        e.x += Math.cos(e.phase * 0.4) * 6 * dt;
        if (e.y < env.top - 10) { e.y = env.ground; e.x = rnd(0, env.W); }
      }
    },
    draw(ctx) {
      if (swing) {
        const k = clamp(swing.t / 0.22, 0, 1);
        const a = -1.25 + k * 1.45;
        ctx.save();
        ctx.translate(swing.x + 22, env.ground - 6);
        ctx.rotate(a);
        ctx.globalAlpha = swing.t > 0.4 ? Math.max(0, 1 - (swing.t - 0.4) / 0.15) : 1;
        const img = pickaxe();
        if (img) ctx.drawImage(img, -46, -40, 48, 48);
        else {
          ctx.strokeStyle = '#8B5A2B'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-30, -26); ctx.stroke();
          ctx.strokeStyle = '#C9CED6'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(-40, -14); ctx.quadraticCurveTo(-30, -30, -16, -38); ctx.stroke();
        }
        ctx.restore();
      }
      const prev = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const s of sparks) {
        ctx.globalAlpha = Math.max(0, s.life / s.max);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s.x - s.vx * 0.05, s.y - s.vy * 0.05);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }
      for (const e of embers) {
        ctx.globalAlpha = 0.35 + 0.3 * Math.sin(e.phase);
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.s, 0, TAU);
        ctx.fill();
      }
      ctx.globalCompositeOperation = prev;
      ctx.globalAlpha = 1;
    },
  };
}

// What flies off a look's painted centerpiece (holiday-pieces.js, 3.9.37): sparks off the
// anvil, embers off the campfire. at: the spot, as fractions of the picture. It asks the
// page where the picture stands each time some are due; none on the screen, none fly.
function offPiece(env, decor, { at, every, many, make, pull = 0, draw }) {
  const list = [];
  let wait = 0.8;
  const where = () => {
    if (!hasDom || !document.querySelectorAll) return null;
    for (const el of document.querySelectorAll(`[data-card-piece="${decor}"]`)) {
      const r = el.getBoundingClientRect(), x = r.left + r.width * at[0], y = r.top + r.height * at[1];
      if (r.width > 0 && x > 4 && x < env.W - 4 && y > env.top && y < env.H) return { x, y, h: r.height };
    }
    return null;
  };
  return {
    list,
    step(dt) {
      wait -= dt;
      if (wait <= 0) {
        wait = rnd(every[0], every[1]);
        const p = where();
        if (p) for (let i = 0, n = Math.round(rnd(many[0], many[1])); i < n; i++) list.push(make(p));
      }
      for (let i = list.length - 1; i >= 0; i--) {
        const q = list[i];
        q.vy += pull * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt;
        if (q.life <= 0) list.splice(i, 1);
      }
    },
    draw(ctx) {
      if (!list.length) return;
      const prev = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      for (const q of list) { ctx.globalAlpha = clamp(q.life / q.max, 0, 1); draw(ctx, q); }
      ctx.globalCompositeOperation = prev;
      ctx.globalAlpha = 1;
    },
  };
}
// a blow on the anvil: a small shower of sparks
const anvilSparks = (env) => offPiece(env, 'laborday', {
  at: [0.735, 0.49], every: [1.7, 3.2], many: [14, 24], pull: 420,
  make: (p) => { const a = -Math.PI / 2 + rnd(-1.25, 1.25), v = rnd(0.7, 2.1) * p.h, life = rnd(0.35, 0.85); return { x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color: pick(['#FFE9A8', '#FFB020', '#FF7A00']) }; },
  draw: (ctx, q) => { ctx.strokeStyle = q.color; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(q.x - q.vx * 0.035, q.y - q.vy * 0.035); ctx.lineTo(q.x, q.y); ctx.stroke(); },
});
// embers going up from the campfire
const campEmbers = (env) => offPiece(env, 'fireflies', {
  at: [0.27, 0.45], every: [0.16, 0.42], many: [1, 2], pull: -6,
  make: (p) => { const life = rnd(1.4, 2.9); return { x: p.x + rnd(-0.09, 0.09) * p.h, y: p.y + rnd(-0.05, 0.12) * p.h, vx: rnd(-7, 9), vy: -rnd(0.16, 0.36) * p.h, life, max: life, s: rnd(0.8, 1.7), color: pick(['#FFC25A', '#FF8A2A', '#FF5A1E']) }; },
  draw: (ctx, q) => { ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x + Math.sin(q.life * 5 + q.s * 9) * 2.4, q.y, q.s, 0, TAU); ctx.fill(); },
});

function bats(env, colors) {
  const [fill, rim] = colors;
  const n = Math.round(clamp((env.W * env.H) / 45000, 5, 12));
  const make = (anywhere) => {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const s = rnd(25, 40);
    return { dir, s, speed: rnd(45, 95), y0: rnd(env.top + 20, env.top + (env.ground - env.top) * 0.62), bob: rnd(8, 22),
             bobF: rnd(0.8, 1.6), flapF: rnd(6, 10), phase: rnd(0, TAU), alpha: rnd(0.86, 1),
             x: anywhere ? rnd(0, env.W) : (dir > 0 ? -s * 2 : env.W + s * 2) };
  };
  const list = Array.from({ length: n }, () => make(true));
  return {
    step(dt) {
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        b.x += b.dir * b.speed * dt;
        b.phase += dt;
        if (b.x < -b.s * 3 || b.x > env.W + b.s * 3) list[i] = make(false);
      }
    },
    draw(ctx) {
      ctx.fillStyle = fill;
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.2;
      for (const b of list) {
        ctx.save();
        ctx.translate(b.x, b.y0 + Math.sin((b.phase * b.bobF * TAU) / 2) * b.bob);
        ctx.globalAlpha = b.alpha;
        const flap = Math.sin((b.phase * b.flapF * TAU) / 2);
        if (!paintBat(ctx, b.s * 1.2, flap)) bat(ctx, b.s, flap);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
  };
}

// Summer Nights: fireflies blinking over swaying grass, and a shooting star
function fireflies(env, colors) {
  const n = Math.round(clamp((env.W * env.H) / 16000, 14, 48));
  const flies = Array.from({ length: n }, () => ({
    x: rnd(0, env.W), y: rnd(env.top + 20, env.ground - 10), vx: rnd(-12, 12), vy: rnd(-8, 8),
    on: rnd(0, 4), period: rnd(2.5, 5), color: pick(colors),
  }));
  let shoot = null, wait = 1.5;
  return {
    step(dt) {
      for (const f of flies) {
        f.vx = clamp(f.vx + rnd(-20, 20) * dt, -16, 16);
        f.vy = clamp(f.vy + rnd(-16, 16) * dt, -12, 12);
        f.x = (f.x + f.vx * dt + env.W) % env.W;
        f.y = clamp(f.y + f.vy * dt, env.top + 10, env.ground - 6);
        f.on = (f.on + dt) % f.period;
      }
      wait -= dt;
      if (!shoot && wait <= 0) shoot = { x: rnd(env.W * 0.2, env.W), y: env.top + rnd(10, 80), t: 0 };
      if (shoot) { shoot.t += dt; if (shoot.t > 0.9) { shoot = null; wait = rnd(6, 12); } }
    },
    draw(ctx) {
      for (const f of flies) {
        const lit = f.on < 0.9 ? Math.sin((f.on / 0.9) * Math.PI) : 0;
        glow(ctx, f.x, f.y, 11, f.color, 0.15 + 0.85 * lit);
        ctx.globalAlpha = 0.25 + 0.75 * lit;
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 1.6, 0, TAU);
        ctx.fill();
      }
      if (shoot) {
        const k = shoot.t / 0.9;
        const x = shoot.x - k * 220, y = shoot.y + k * 90;
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 60, y - 25);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  };
}

function grass(env) {
  let t = 0;
  const blades = Array.from({ length: 400 }, () => ({ h: rnd(6, 18), ph: rnd(0, TAU), c: pick(['#1F6B3A', '#2A7F45', '#1A5530']) }));
  return {
    step(dt) { t += dt; },
    draw(ctx) {
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.95;
      for (let i = 0, x = 0; x < env.W; i++, x += 3) {
        const b = blades[i % blades.length];
        ctx.strokeStyle = b.c;
        ctx.beginPath();
        ctx.moveTo(x, env.ground);
        ctx.quadraticCurveTo(x + 1, env.ground - b.h * 0.6, x + Math.sin(t * 1.2 + b.ph) * 3, env.ground - b.h);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  };
}

// Beach Day: waves along the bottom and a beach ball bouncing over them
function beach(env, colors) {
  let t = 0;
  const ball = { x: env.W * 0.3, vx: 55, phase: 0 };
  const sparkles = Array.from({ length: Math.round(clamp((env.W * env.H) / 30000, 8, 30)) }, () => ({
    x: rnd(0, env.W), y: rnd(env.top, env.ground), vy: -rnd(6, 16), ph: rnd(0, TAU), c: pick(colors) }));
  return {
    step(dt) {
      t += dt;
      ball.x += ball.vx * dt;
      if (ball.x < 30 || ball.x > env.W - 30) ball.vx *= -1;
      ball.phase += dt * 3.2;
      for (const s of sparkles) { s.y += s.vy * dt; s.ph += dt * 3; if (s.y < env.top) { s.y = env.ground; s.x = rnd(0, env.W); } }
    },
    draw(ctx) {
      for (const s of sparkles) {
        ctx.globalAlpha = 0.3 + 0.5 * Math.max(0, Math.sin(s.ph));
        ctx.fillStyle = s.c;
        ctx.save();
        ctx.translate(s.x, s.y);
        star(ctx, 4, 4, 0.3);
        ctx.restore();
      }
      for (const [amp, off, c, a] of [[6, 0, '#0EA5E9', 0.85], [5, 1.7, '#7DD3FC', 0.7]]) {
        ctx.globalAlpha = a;
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(0, env.ground + 2);
        for (let x = 0; x <= env.W + 6; x += 6) ctx.lineTo(x, env.ground - 10 - off * 3 + Math.sin(x * 0.04 + t * 1.6 + off) * amp);
        ctx.lineTo(env.W, env.ground + 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let x = 0; x <= env.W + 6; x += 6) {
        const y = env.ground - 15 + Math.sin(x * 0.04 + t * 1.6 + 1.7) * 5;
        if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
      // starfish and shells washed up along the edges
      ctx.globalAlpha = 1;
      standAt(env, [['f', 0.04, 0], ['s', 0.1, 0], ['s', 0.17, 1], ['s', 0.83, 2], ['f', 0.9, 1], ['s', 0.96, 1]],
                   [['f', 0.06, 0], ['s', 0.15, 0], ['s', 0.85, 2], ['f', 0.94, 1]]).forEach(([kind, fx, i]) => {
        ctx.save();
        ctx.translate(env.W * fx, env.ground + 2);
        if (kind === 'f') paintStarfish(ctx, i, 26); else paintShell(ctx, i, 22);
        ctx.restore();
      });
      const r = 13, h = Math.abs(Math.sin(ball.phase)) * 46;
      const bx = ball.x, by = env.ground - 18 - r - h;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(ball.x / r);
      ctx.globalAlpha = 1;
      if (paintBall(ctx, r * 2.1)) { ctx.restore(); ctx.globalAlpha = 1; return; }
      ['#FF3B3B', '#FFFFFF', '#FFD23F', '#FFFFFF', '#3B82F6', '#FFFFFF'].forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r, (i * TAU) / 6, ((i + 1) * TAU) / 6);
        ctx.closePath();
        ctx.fill();
      });
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  };
}

// Tropical: palm fronds swaying at both top corners
function palms(env) {
  let t = 0;
  return {
    still: true,
    step(dt) { t += dt; },
    draw(ctx) {
      // 3.9.12: two painted palms on the footer at the edges, leaning out
      if (painted('palms')) {
        const h = clamp(env.H * 0.2, 110, 200);
        for (const side of [0, 1]) {
          ctx.save();
          ctx.translate(side ? env.W - 8 : 8, env.ground + 2);
          ctx.rotate(Math.sin(t * 0.7 + side * 1.7) * 0.02);
          ctx.globalAlpha = 0.95;
          paintPalm(ctx, side, h);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        return;
      }
      for (const side of [0, 1]) {
        const ox = side ? env.W + 6 : -6, oy = env.top - 4, dir = side ? -1 : 1;
        for (let f = 0; f < 5; f++) {
          const len = clamp(env.W * 0.2, 56, 110) * (0.75 + (f % 2) * 0.25);
          const sway = Math.sin(t * 0.9 + f + side) * 0.06;
          const ang = 0.1 + f * 0.3 + sway;               // from along the top toward straight down
          const ex = ox + dir * Math.cos(ang) * len;
          const ey = oy + Math.sin(ang) * len;
          const mx = (ox + ex) / 2 + dir * 6, my = (oy + ey) / 2 - 12;
          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = f % 2 ? '#2E9E4F' : '#3CC062';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.quadraticCurveTo(mx, my, ex, ey);
          ctx.stroke();
          ctx.lineWidth = 2.2;
          for (let k = 1; k < 12; k++) {
            const u = k / 12;
            const x = (1 - u) * (1 - u) * ox + 2 * (1 - u) * u * mx + u * u * ex;
            const y = (1 - u) * (1 - u) * oy + 2 * (1 - u) * u * my + u * u * ey;
            const l = 11 * (1 - u * 0.6);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x - dir * l * 0.3, y + l);
            ctx.moveTo(x, y);
            ctx.lineTo(x + dir * l * 0.7, y + l * 0.75);
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}

// ── the worldwide holidays (3.9.11) ────────────────────────────────────────
// Things standing on the footer at these places across the screen
const standAt = (env, wide, narrow) => (env.W > 700 ? wide : narrow);

// A flame on the origin (its foot), h tall, leaning with the flicker
function flame(ctx, h, flick, lean = 0) {
  ctx.save();
  ctx.rotate(lean * 0.12);
  const k = 0.85 + 0.15 * flick;
  ctx.fillStyle = '#FF8A1E';
  ctx.beginPath();
  ctx.moveTo(0, -h * k);
  ctx.bezierCurveTo(h * 0.34, -h * 0.5, h * 0.3, 0, 0, 0);
  ctx.bezierCurveTo(-h * 0.3, 0, -h * 0.34, -h * 0.5, 0, -h * k);
  ctx.fill();
  ctx.fillStyle = '#FFE38A';
  ctx.beginPath();
  ctx.moveTo(0, -h * k * 0.7);
  ctx.bezierCurveTo(h * 0.17, -h * 0.35, h * 0.15, -h * 0.04, 0, -h * 0.04);
  ctx.bezierCurveTo(-h * 0.15, -h * 0.04, -h * 0.17, -h * 0.35, 0, -h * k * 0.7);
  ctx.fill();
  ctx.restore();
}

// Lunar New Year: a gold coin with a square hole, and a red envelope
function holeCoin(ctx, s, flip) {
  ctx.save();
  ctx.scale(Math.max(0.15, Math.abs(flip)), 1);
  ctx.fillStyle = '#A8740A';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#FFCF3A';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.42, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#7A4F00';
  ctx.fillRect(-s * 0.11, -s * 0.11, s * 0.22, s * 0.22);
  ctx.restore();
}
function envelope(ctx, s) {
  const w = s * 0.64, h = s;
  ctx.fillStyle = '#C8102E';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = '#A50E24';
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(0, -h * 0.18);
  ctx.lineTo(w / 2, -h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFC83D';
  ctx.beginPath();
  ctx.arc(0, -h * 0.14, s * 0.1, 0, TAU);
  ctx.fill();
}

// Red lanterns hanging from a cord under the header, each swaying a little,
// sized to the room above the cards' titles like the Christmas lights
function lanterns(env) {
  let t = 0;
  return {
    step(dt) { t += dt; },
    draw(ctx) {
      drawString(ctx, env, 'rgba(200,16,46,0.85)', 1.3);
      // as long as the room allows where the cord sags lowest
      const h = clamp((env.room || 21) - 4 - SAG, 12, 30);
      const n = Math.max(3, Math.round(env.W / clamp(env.W / 6, 64, 120)));
      for (let i = 0; i < n; i++) {
        const x = (env.W * (i + 0.5)) / n, y = sagY(env, x);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.sin(t * 1.3 + i * 1.7) * 0.07);
        glow(ctx, 0, h * 0.42, h * 0.75, '#FF4A2E', 0.38 + 0.08 * Math.sin(t * 2 + i));
        ctx.globalAlpha = 1;
        if (!paintLantern(ctx, i % 3, h)) {
          const bw = h * 0.36, top = h * 0.12, bh = h * 0.52;
          ctx.strokeStyle = '#C9A227';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, top);
          ctx.stroke();
          ctx.fillStyle = '#C9A227';
          ctx.fillRect(-bw * 0.45, top - h * 0.03, bw * 0.9, h * 0.07);
          ctx.fillRect(-bw * 0.45, top + bh - h * 0.03, bw * 0.9, h * 0.07);
          ctx.fillStyle = '#D7192C';
          ctx.beginPath();
          ctx.ellipse(0, top + bh / 2, bw, bh / 2, 0, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = 'rgba(110,0,12,0.5)';
          ctx.lineWidth = Math.max(0.7, h * 0.03);
          for (const k of [-0.55, 0, 0.55]) {
            ctx.beginPath();
            ctx.moveTo(k * bw * 0.6, top + h * 0.02);
            ctx.quadraticCurveTo(k * bw * 1.35, top + bh / 2, k * bw * 0.6, top + bh - h * 0.02);
            ctx.stroke();
          }
          ctx.strokeStyle = '#FFC83D';
          ctx.lineWidth = 1;
          for (const dx of [-1.2, 0, 1.2]) {
            ctx.beginPath();
            ctx.moveTo(dx * h * 0.03, top + bh + h * 0.04);
            ctx.lineTo(dx * h * 0.05, h);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
  };
}

// Bitcoin Pizza Day: a slice of pepperoni, and an orange coin with a ₿
function pizzaSlice(ctx, s) {
  ctx.fillStyle = '#D98B2B';
  ctx.beginPath();
  ctx.moveTo(-s * 0.42, -s * 0.34);
  ctx.quadraticCurveTo(0, -s * 0.52, s * 0.42, -s * 0.34);
  ctx.lineTo(0, s * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFD45A';
  ctx.beginPath();
  ctx.moveTo(-s * 0.34, -s * 0.27);
  ctx.quadraticCurveTo(0, -s * 0.38, s * 0.34, -s * 0.27);
  ctx.lineTo(0, s * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#C8331F';
  for (const [x, y] of [[-0.14, -0.14], [0.14, -0.12], [0, 0.1]]) {
    ctx.beginPath();
    ctx.arc(x * s, y * s, s * 0.075, 0, TAU);
    ctx.fill();
  }
}
function btcCoin(ctx, s, flip) {
  ctx.save();
  ctx.scale(Math.max(0.15, Math.abs(flip)), 1);
  ctx.fillStyle = '#B85F00';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#F7931A';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.43, 0, TAU);
  ctx.fill();
  if (Math.abs(flip) > 0.35) {
    // the ₿: a B leaning a little, two short strokes through its top and bottom
    ctx.rotate(0.24);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1, s * 0.075);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.1, -s * 0.2);
    ctx.lineTo(-s * 0.1, s * 0.2);
    ctx.moveTo(-s * 0.12, -s * 0.2);
    ctx.lineTo(s * 0.04, -s * 0.2);
    ctx.arc(s * 0.04, -s * 0.1, s * 0.1, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(-s * 0.1, 0);
    ctx.moveTo(-s * 0.1, 0);
    ctx.lineTo(s * 0.06, 0);
    ctx.arc(s * 0.06, s * 0.1, s * 0.1, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(-s * 0.12, s * 0.2);
    for (const dx of [-0.04, 0.04]) {
      ctx.moveTo(dx * s, -s * 0.28);
      ctx.lineTo(dx * s, -s * 0.2);
      ctx.moveTo(dx * s, s * 0.2);
      ctx.lineTo(dx * s, s * 0.28);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// Diwali: a string of marigolds draped in arches under the header, with a
// short string hanging from each hook
function toran(env) {
  let t = 0;
  return {
    step(dt) { t += dt; },
    draw(ctx) {
      const sw = swag(env);
      const r = clamp((env.room || 21) * 0.2, 3.4, 6);
      const ball = (x, y, i) => {
        ctx.fillStyle = i % 3 === 2 ? '#FFC20E' : '#FF8C00';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(160,60,0,0.35)';
        ctx.beginPath();
        ctx.arc(x + r * 0.2, y + r * 0.25, r * 0.45, 0, TAU);
        ctx.fill();
      };
      ctx.globalAlpha = 1;
      if (painted('toran')) {
        for (let a = 0; a < sw.n; a++) {
          ctx.save();
          ctx.translate((a + 0.5) * sw.w, sw.y0 - 2);
          paintToran(ctx, sw.w * 1.05);
          ctx.restore();
        }
        return;
      }
      for (let i = 0, x = 0; x <= env.W + r; i++, x += r * 1.55) ball(x, sw.y(x), i);
      // the strings from the hooks end, leaf and all, short of the cards' titles
      const drops = clamp(Math.floor(((env.room || 21) + 3 - r * 2.7) / (r * 1.7)), 1, 3);
      for (let a = 0; a <= sw.n; a++) {
        const x = a * sw.w, sway = Math.sin(t * 1.4 + a) * 1.5;
        for (let k = 1; k <= drops; k++) ball(x + (sway * k) / drops, sw.y0 + k * r * 1.7, k + a);
        ctx.fillStyle = '#2E8B3A';
        ctx.beginPath();
        ctx.ellipse(x + sway, sw.y0 + drops * r * 1.7 + r * 1.6, r * 0.55, r * 1.1, 0, 0, TAU);
        ctx.fill();
      }
    },
  };
}

// Diwali lamps along the footer, each on a rangoli, their flames flickering
function diyas(env) {
  let t = 0;
  const flick = [1, 1, 1, 1, 1, 1];
  return {
    still: true,
    step(dt) {
      t += dt;
      for (let i = 0; i < flick.length; i++) flick[i] = clamp(flick[i] + rnd(-1, 1) * dt * 7, 0.5, 1);
    },
    draw(ctx) {
      standAt(env, [0.06, 0.28, 0.5, 0.72, 0.94], [0.08, 0.5, 0.92]).forEach((fx, i) => {
        const w = env.W > 700 ? 40 : 32;
        const x = env.W * fx, y = env.ground, f = flick[i % flick.length];
        // the rangoli under it, lying on the ground
        ctx.save();
        ctx.translate(x, y - 1);
        ctx.scale(1, 0.3);
        ctx.globalAlpha = 0.9;
        if (!paintRangoli(ctx, i % 2, w * 2.1)) {
          for (const [rr, c] of [[1.0, '#FF8C00'], [0.78, '#FFD166'], [0.56, '#E8202A'], [0.34, '#3B7BFF'], [0.14, '#FFFFFF']]) {
            ctx.fillStyle = c;
            ctx.beginPath();
            for (let k = 0; k < 12; k++) {
              const a = (k / 12) * TAU;
              ctx.moveTo(Math.cos(a) * w * rr, Math.sin(a) * w * rr);
              ctx.arc(Math.cos(a) * w * rr * 0.86, Math.sin(a) * w * rr * 0.86, w * rr * 0.14, a, a + TAU);
            }
            ctx.arc(0, 0, w * rr * 0.86, 0, TAU);
            ctx.fill();
          }
        }
        ctx.restore();
        glow(ctx, x + w * 0.3, y - w * 0.55, w * 0.95, '#FFB020', 0.42 * f);
        ctx.save();
        ctx.translate(x, y);
        ctx.globalAlpha = 1;
        if (paintDiya(ctx, i % 4, w)) {
          // the painted flame breathes with a glow of its own
          ctx.globalCompositeOperation = 'lighter';
          glow(ctx, w * 0.3, -w * 0.62, w * 0.3, '#FFD166', 0.3 * f);
          ctx.globalCompositeOperation = 'source-over';
        } else {
          ctx.fillStyle = '#9A4316';
          ctx.beginPath();
          ctx.ellipse(0, -w * 0.2, w * 0.5, w * 0.2, 0, 0, Math.PI);
          ctx.quadraticCurveTo(w * 0.7, -w * 0.24, w * 0.62, -w * 0.3);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#5E2A0C';
          ctx.beginPath();
          ctx.ellipse(0, -w * 0.2, w * 0.46, w * 0.07, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#FFC83D';
          for (let k = -2; k <= 2; k++) {
            ctx.beginPath();
            ctx.arc(k * w * 0.16, -w * 0.1 + Math.abs(k) * w * 0.012, w * 0.03, 0, TAU);
            ctx.fill();
          }
          ctx.translate(w * 0.56, -w * 0.28);
          flame(ctx, w * 0.42, f, Math.sin(t * 3 + i));
        }
        ctx.restore();
      });
      ctx.globalAlpha = 1;
    },
  };
}

// Día de Muertos: papel picado, cut-paper flags on a string under the header,
// fluttering; the cut-outs are holes you see the page through
const picadoCache = new Map();
function picadoFlag(color, w, h) {
  if (!hasDom) return null;
  const key = color + ':' + w + 'x' + h;
  if (picadoCache.has(key)) return picadoCache.get(key);
  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * dpr);
  cv.height = Math.ceil(h * dpr);
  const c = cv.getContext && cv.getContext('2d');
  if (!c) { picadoCache.set(key, null); return null; }
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(w, 0);
  c.lineTo(w, h * 0.86);
  const teeth = 4;
  for (let k = teeth; k >= 0; k--) c.lineTo((w * k) / teeth, k % 2 ? h : h * 0.86);
  c.closePath();
  c.fill();
  c.globalCompositeOperation = 'destination-out';
  const cx = w / 2, cy = h * 0.44, pr = Math.min(w, h) * 0.13;
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    c.beginPath();
    c.ellipse(cx + Math.cos(a) * pr * 1.25, cy + Math.sin(a) * pr * 1.25, pr * 0.55, pr * 0.32, a, 0, TAU);
    c.fill();
  }
  c.beginPath();
  c.arc(cx, cy, pr * 0.45, 0, TAU);
  c.fill();
  for (const [fx, fy] of [[0.18, 0.14], [0.82, 0.14], [0.18, 0.74], [0.82, 0.74]]) {
    c.beginPath();
    c.moveTo(w * fx, h * fy - pr * 0.5);
    c.lineTo(w * fx + pr * 0.35, h * fy);
    c.lineTo(w * fx, h * fy + pr * 0.5);
    c.lineTo(w * fx - pr * 0.35, h * fy);
    c.closePath();
    c.fill();
  }
  picadoCache.set(key, cv);
  return cv;
}
function picado(env) {
  let t = 0;
  const colors = ['#FF3FA4', '#9B5CFF', '#FF9E1B', '#2EC4FF', '#FFD166'];
  return {
    step(dt) { t += dt; },
    draw(ctx) {
      drawString(ctx, env, 'rgba(255,255,255,0.7)', 1);
      const h = clamp((env.room || 21) - 4 - SAG, 12, 28), w = Math.round(h * 0.78);
      const gap = w + 4;
      for (let i = 0, x = gap / 2; x < env.W; i++, x += gap) {
        const y = sagY(env, x);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.sin(t * 1.7 + i * 0.8) * 0.06);
        ctx.transform(1, 0, Math.sin(t * 2.3 + i * 1.3) * 0.12, 1, 0, 0);
        ctx.globalAlpha = 0.95;
        if (!paintPicado(ctx, i % 4, h)) {
          const f = picadoFlag(colors[i % colors.length], w, h);
          if (f) ctx.drawImage(f, -w / 2, 0, w, h);
          else {
            ctx.fillStyle = colors[i % colors.length];
            ctx.beginPath();
            ctx.moveTo(-w / 2, 0);
            ctx.lineTo(w / 2, 0);
            ctx.lineTo(w / 2, h);
            ctx.lineTo(-w / 2, h);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
  };
}

// a marigold flower head, and one of its petals
function marigold(ctx, s, color) {
  for (const [rr, c] of [[0.5, '#E86A00'], [0.38, color], [0.24, '#FFB000']]) {
    ctx.fillStyle = c;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU;
      ctx.moveTo(0, 0);
      ctx.arc(Math.cos(a) * s * rr * 0.6, Math.sin(a) * s * rr * 0.6, s * rr * 0.42, 0, TAU);
    }
    ctx.fill();
  }
}
function petal(ctx, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.5, s * 0.3, 0, 0, TAU);
  ctx.fill();
}

// candles and sugar skulls along the footer, an ofrenda on each side
function ofrenda(env) {
  let t = 0;
  const flick = [1, 1, 1, 1];
  const skull = (ctx, w) => {
    ctx.fillStyle = '#FFF7EE';
    ctx.beginPath();
    ctx.arc(0, -w * 0.6, w * 0.42, 0, TAU);
    ctx.fill();
    ctx.fillRect(-w * 0.24, -w * 0.36, w * 0.48, w * 0.3);
    for (const [dx, c] of [[-0.17, '#2EC4FF'], [0.17, '#FF3FA4']]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(dx * w, -w * 0.58, w * 0.12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#1C0F22';
      ctx.beginPath();
      ctx.arc(dx * w, -w * 0.58, w * 0.06, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#FF9E1B';
    ctx.beginPath();
    ctx.arc(0, -w * 0.86, w * 0.06, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#1C0F22';
    ctx.lineWidth = Math.max(0.8, w * 0.03);
    ctx.beginPath();
    ctx.moveTo(-w * 0.18, -w * 0.2);
    ctx.quadraticCurveTo(0, -w * 0.12, w * 0.18, -w * 0.2);
    for (let k = -2; k <= 2; k++) {
      ctx.moveTo(k * w * 0.07, -w * 0.22);
      ctx.lineTo(k * w * 0.07, -w * 0.13);
    }
    ctx.stroke();
  };
  return {
    still: true,
    step(dt) {
      t += dt;
      for (let i = 0; i < flick.length; i++) flick[i] = clamp(flick[i] + rnd(-1, 1) * dt * 7, 0.5, 1);
    },
    draw(ctx) {
      const wide = env.W > 700;
      const k = wide ? 1 : 0.85;
      const set = wide ? [['c', 0.035], ['s', 0.085], ['c', 0.13], ['c', 0.87], ['s', 0.915], ['c', 0.965]]
                       : [['c', 0.05], ['s', 0.13], ['s', 0.87], ['c', 0.95]];
      let ci = 0, si = 0;
      for (const [kind, fx] of set) {
        const x = env.W * fx, y = env.ground;
        ctx.save();
        ctx.translate(x, y);
        ctx.globalAlpha = 1;
        if (kind === 'c') {
          const h = 30 * k * (ci % 2 ? 0.8 : 1), f = flick[ci % flick.length];
          glow(ctx, 0, -h - h * 0.2, h * 0.7, '#FFB347', 0.4 * f);
          ctx.globalAlpha = 1;
          if (!paintCandle(ctx, ci % 2, h * 1.35)) {
            const w = h * 0.36;
            ctx.fillStyle = '#F4E9D8';
            ctx.fillRect(-w / 2, -h, w, h);
            ctx.fillStyle = '#FFFDF7';
            ctx.beginPath();
            ctx.ellipse(0, -h, w / 2, w * 0.16, 0, 0, TAU);
            ctx.fill();
            ctx.strokeStyle = '#3B2A1E';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, -h);
            ctx.lineTo(0, -h - 3);
            ctx.stroke();
            ctx.translate(0, -h - 2);
            flame(ctx, h * 0.38, f, Math.sin(t * 3 + ci));
          }
          ci++;
        } else {
          const w = 34 * k;
          if (!paintSkull(ctx, si % 2, w)) skull(ctx, w);
          si++;
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
  };
}

// ── 3.9.23: what the mining sets off ───────────────────────────────────────
// twinkle: a four-pointed star that flares and fades under the lights (a
// share); shoot: a shooting star across the sky (a new best); sparkle: stars
// flaring here and there over the screen (a block)
function effects(env) {
  const tw = [], shooting = [];
  const twinkleAt = (x, y, color, s, delay = 0) => {
    if (tw.length < 70) tw.push({ x, y, color, s, t: -delay, life: rnd(0.55, 0.85), rot: rnd(0, Math.PI / 4) });
  };
  return {
    at: twinkleAt,
    twinkle(colors) { const x = rnd(env.W * 0.05, env.W * 0.95); twinkleAt(x, sagY(env, x) + rnd(6, 18), pick(colors), rnd(8, 13)); },
    sparkle(n, colors, band = [0.05, 0.6], over = 3) {
      for (let i = 0; i < n; i++) twinkleAt(rnd(0, env.W), env.top + (env.ground - env.top) * rnd(band[0], band[1]), pick(colors), rnd(7, 13), rnd(0, over));
    },
    shoot(color = '#FFF4D6', delay = 0) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const sp = rnd(560, 760), a = rnd(0.22, 0.42);
      shooting.push({ x: dir > 0 ? rnd(-30, env.W * 0.35) : rnd(env.W * 0.65, env.W + 30),
                      y: env.top + rnd(10, Math.max(20, (env.ground - env.top) * 0.22)),
                      vx: dir * Math.cos(a) * sp, vy: Math.sin(a) * sp, t: -delay, life: rnd(0.9, 1.2), trail: [], color });
    },
    busy: () => tw.length + shooting.length > 0,
    step(dt) {
      for (let i = tw.length - 1; i >= 0; i--) { const w = tw[i]; w.t += dt; if (w.t >= w.life) tw.splice(i, 1); }
      for (let i = shooting.length - 1; i >= 0; i--) {
        const s = shooting[i];
        s.t += dt;
        if (s.t < 0) continue;
        s.x += s.vx * dt; s.y += s.vy * dt;
        s.trail.push(s.x, s.y);
        if (s.trail.length > 36) s.trail.splice(0, 2);
        if (s.t >= s.life) shooting.splice(i, 1);
      }
    },
    draw(ctx) {
      const prev = ctx.globalCompositeOperation;
      for (const w of tw) {
        if (w.t < 0) continue;
        const u = w.t / w.life, k = Math.sin(Math.PI * u);            // up, then down
        glow(ctx, w.x, w.y, w.s * 1.9, w.color, 0.6 * k);
        ctx.globalCompositeOperation = 'lighter';
        ctx.save();
        ctx.translate(w.x, w.y);
        ctx.rotate(w.rot + u * 0.7);
        ctx.globalAlpha = k;
        ctx.fillStyle = '#FFFFFF';
        star(ctx, w.s * (0.55 + 0.45 * k), 4, 0.16);
        ctx.restore();
        ctx.globalCompositeOperation = prev;
      }
      ctx.lineCap = 'round';
      for (const s of shooting) {
        if (s.t < 0) continue;
        const f = 1 - s.t / s.life, n = s.trail.length / 2;
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = s.color;
        for (let k = 1; k < n; k++) {
          ctx.globalAlpha = f * (k / n) * 0.85;
          ctx.lineWidth = 0.6 + 2.4 * (k / n);
          ctx.beginPath();
          ctx.moveTo(s.trail[(k - 1) * 2], s.trail[(k - 1) * 2 + 1]);
          ctx.lineTo(s.trail[k * 2], s.trail[k * 2 + 1]);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = prev;
        glow(ctx, s.x, s.y, 11, s.color, f);
      }
      ctx.globalCompositeOperation = prev;
      ctx.globalAlpha = 1;
    },
  };
}

// ── 3.9.23: the Mid-Autumn Festival ─────────────────────────────────────
// a floret of osmanthus: four round petals
function floret(ctx, s, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * s * 0.28, Math.sin(a) * s * 0.28, s * 0.27, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#FFF3C4';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.14, 0, TAU);
  ctx.fill();
}
// a mooncake, until its picture loads: a golden-brown round with a pattern
function mooncake(ctx, s) {
  ctx.fillStyle = '#C9772B';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.48, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#8A4A14';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.3, 0, TAU);
  ctx.stroke();
}
// the full moon, peeking in at the screen's right edge (clear of the
// cards' right-hand figures), glowing. 3.9.30: or, for Christmas Eve's (out
// only while Santa is), the whole of it just inside the edge, for his sleigh
// to cross (Gavin: "Shouldnt the moon be fully visible???"). 3.9.37: env.sky, how
// far down it has moved to a stretch of sky with no words in it (clearSky)
export const edgeMoon = (env, scale = 1, whole = false) => {
  const r = clamp(env.W * 0.12, 36, 66) * scale;
  return { x: whole ? env.W - r - Math.max(10, r * 0.25) : env.W + r * 0.18, y: env.top + (env.room || 21) + 64 + (env.sky || 0), r };
};
function jadeMoon(env) {
  let t = 0;
  return {
    step(dt) { t += dt; },
    draw(ctx) {
      const { x, y, r } = edgeMoon(env);
      glow(ctx, x, y, r * 3.4, '#FFE3A0', 0.34 + 0.04 * Math.sin(t * 0.8));
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = 0.92;
      if (!paintJadeMoon(ctx, r * 2)) {
        ctx.fillStyle = '#F3E2B0';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  };
}
// a sprig of osmanthus on the footer, at the right
function osmanthusProp(env) {
  return {
    still: true,
    step() {},
    draw(ctx) {
      const w = clamp(env.W * 0.2, 62, 110);
      ctx.save();
      ctx.translate(env.W - w * 0.85, env.ground + 2);
      ctx.globalAlpha = 0.95;
      paintOsmanthus(ctx, w);
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  };
}
// the rabbit lantern, pulled along on its wheels, lit from inside
function rabbitLantern(ctx, s, t) {
  const bob = Math.abs(Math.sin(t * 4)) * s * 0.03;
  ctx.translate(0, -bob);
  glow(ctx, 0, -s * 0.38, s * 0.75, '#FFD98A', 0.45 + 0.08 * Math.sin(t * 7));
  if (!paintRabbitLantern(ctx, s * 1.15)) {
    ctx.fillStyle = '#FFF4E0';
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.3, s * 0.42, s * 0.28, 0, 0, TAU);
    ctx.fill();
  }
}

// ── 3.9.23: Bitcoin's own days, over any look ─────────────────────────────
//   genesis (January 3): the genesis block's hash drifting down in gold, and
//     now and then the newspaper headline the first block carries, floating by
//   whitepaper (October 31): the white paper itself drifting across like a
//     ghost, wavy hem and all
const GENESIS_HASH = '000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f';
const GENESIS_HEADLINE = ['The Times 03/Jan/2009', 'Chancellor on brink of', 'second bailout for banks'];
const WHITEPAPER_TITLE = ['Bitcoin: A Peer-to-Peer', 'Electronic Cash System'];

function paperFont(px, weight = 600) {
  return `${weight} ${Math.round(px)}px Georgia, "Times New Roman", serif`;
}
function clipping(ctx, w, lines) {
  const h = w * 0.62;
  ctx.fillStyle = '#F2EDE1';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 8;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#1B1B1B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = paperFont(w * 0.075, 700);
  ctx.fillText(lines[0], 0, -h / 2 + w * 0.05);
  ctx.fillRect(-w * 0.42, -h / 2 + w * 0.15, w * 0.84, 1);
  ctx.font = paperFont(w * 0.088, 800);
  ctx.fillText(lines[1], 0, -h / 2 + w * 0.19);
  ctx.fillText(lines[2], 0, -h / 2 + w * 0.29);
  ctx.fillStyle = 'rgba(27,27,27,0.28)';
  for (let i = 0; i < 4; i++) ctx.fillRect(-w * 0.42, -h / 2 + w * 0.42 + i * w * 0.045, w * (i === 3 ? 0.5 : 0.84), w * 0.018);
}
function ghostPaper(ctx, w, t) {
  const h = w * 1.25;
  glow(ctx, 0, 0, w * 1.1, '#E8F0FF', 0.35);
  ctx.fillStyle = 'rgba(250,250,255,0.9)';
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(w / 2, -h / 2);
  ctx.lineTo(w / 2, h / 2 - w * 0.08);
  for (let i = 0; i <= 8; i++) {                       // the wavy hem
    const x = w / 2 - (i * w) / 8;
    ctx.lineTo(x, h / 2 + Math.sin(i * 1.7 + t * 6) * w * 0.05);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1B1B1B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = paperFont(w * 0.085, 700);
  ctx.fillText(WHITEPAPER_TITLE[0], 0, -h / 2 + w * 0.1);
  ctx.fillText(WHITEPAPER_TITLE[1], 0, -h / 2 + w * 0.2);
  ctx.font = paperFont(w * 0.065, 400);
  ctx.fillText('Satoshi Nakamoto', 0, -h / 2 + w * 0.33);
  ctx.fillStyle = 'rgba(27,27,27,0.25)';
  for (let i = 0; i < 9; i++) ctx.fillRect(-w * 0.38, -h / 2 + w * 0.47 + i * w * 0.075, w * (i % 4 === 3 ? 0.45 : 0.76), w * 0.02);
  // two dark eyes, faintly: it is Halloween
  ctx.fillStyle = 'rgba(20,20,40,0.55)';
  for (const dx of [-0.16, 0.16]) {
    ctx.beginPath();
    ctx.ellipse(dx * w, -h * 0.02, w * 0.045, w * 0.07, 0, 0, TAU);
    ctx.fill();
  }
}

function bitcoinDays(env) {
  let day = null, check = 0, t = 0;
  const digits = [];
  const paper = visitor(env, { every: [24, 38], speed: 46, ground: false, size: () => clamp(env.W * 0.36, 120, 170), firstIn: 2,
                               yBand: [0.18, 0.42], lead: 0.6,
                               draw: (ctx, s, tt) => {
                                 ctx.rotate(Math.sin(tt * 1.3) * 0.12);
                                 if (day && day.id === 'genesis') clipping(ctx, s, GENESIS_HEADLINE);
                                 else ghostPaper(ctx, s * 0.82, tt);
                               } });
  let font = null;
  return {
    step(dt) {
      if ((check -= dt) <= 0) { check = 10; day = bitcoinDay(clock(env)); }
      if (!day) { digits.length = 0; return; }
      t += dt;
      paper.step(dt);
      if (day.id === 'genesis' && env.level !== 'lights') {
        if (digits.length < 26 * fallShare(env) && Math.random() < dt * 9) {
          digits.push({ x: rnd(0, env.W), y: env.top - 10, v: rnd(26, 52), c: GENESIS_HASH[(Math.random() * 64) | 0], a: rnd(0.25, 0.6), s: rnd(11, 16) });
        }
        for (let i = digits.length - 1; i >= 0; i--) { const d = digits[i]; d.y += d.v * dt; if (d.y > env.ground) digits.splice(i, 1); }
      }
    },
    draw(ctx) {
      if (!day) return;
      if (day.id === 'genesis') {
        if (!font) {
          try { font = getComputedStyle(document.documentElement).getPropertyValue('--fm').trim() || 'monospace'; } catch (e) { font = 'monospace'; }
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const d of digits) {
          ctx.globalAlpha = d.a;
          ctx.fillStyle = '#F7B54A';
          ctx.font = `600 ${d.s}px ${font}`;
          ctx.fillText(d.c, d.x, d.y);
        }
        ctx.globalAlpha = 1;
      }
      paper.draw(ctx);
    },
  };
}

// The halving: within two weeks of it, Bitcoins fall and break in half; at
// the block itself, a show (env.height comes from the dashboard)
function halvingLayer(env) {
  let coins = [], wait = 0, last = null, t = 0;
  const show = fireworks(env, ['#F7931A', '#FFD27A', '#FFFFFF'], { auto: false });
  const fx = effects(env);
  const half = (ctx, s, side, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, s / 2, side > 0 ? -Math.PI / 2 : Math.PI / 2, side > 0 ? Math.PI / 2 : Math.PI * 1.5);
    ctx.closePath();
    ctx.fill();
  };
  return {
    step(dt) {
      t += dt;
      const h = halvingAt(env.height);
      const near = h && (h.left <= HALVING_SOON || h.since <= HALVING_AFTER);
      // the block that halves it, seen arrive: the show
      if (h && last && h.next > last.next && h.since <= 3) {
        show.salvo(14, 5);
        fx.sparkle(30, ['#F7931A', '#FFD27A', '#FFFFFF'], [0.05, 0.6], 4);
        fx.shoot('#FFD27A', 0.3);
      }
      if (h) last = h;
      show.step(dt);
      fx.step(dt);
      if (near && env.level !== 'lights' && (wait -= dt) <= 0 && coins.length < 10) {
        wait = rnd(1.2, 2.4);
        coins.push({ x: rnd(env.W * 0.08, env.W * 0.92), y: env.top - 20, vy: rnd(50, 80), s: rnd(18, 26), split: rnd(0.25, 0.6), gap: 0, rot: rnd(-0.3, 0.3) });
      }
      for (let i = coins.length - 1; i >= 0; i--) {
        const c = coins[i];
        c.y += c.vy * dt;
        if ((c.y - env.top) / Math.max(1, env.ground - env.top) > c.split) c.gap += dt * 30;
        if (c.y > env.ground + 30) coins.splice(i, 1);
      }
    },
    draw(ctx) {
      for (const c of coins) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        if (c.gap <= 0) {
          ctx.fillStyle = '#F7931A';
          ctx.beginPath();
          ctx.arc(0, 0, c.s / 2, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = `800 ${Math.round(c.s * 0.62)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('₿', 0, c.s * 0.03);
        } else {
          for (const side of [-1, 1]) {
            ctx.save();
            ctx.translate(side * c.gap, c.gap * 0.3);
            ctx.rotate(side * c.gap * 0.02);
            half(ctx, c.s, side, '#F7931A');
            ctx.restore();
          }
        }
        ctx.restore();
      }
      show.draw(ctx);
      fx.draw(ctx);
    },
  };
}

// ── 3.9.23: the moments of the days themselves ─────────────────────────────
// The scenes look at this device's own clock for these:
//   Christmas Eve, 6 pm to 6 am: a big full moon stands in the largest room a
//   card leaves free (3.9.39), and Santa's sleigh crosses it every 16 to 24
//   seconds, leaving a trail of stardust
//   New Year's Eve: the last ten seconds counted down, then the new year in
//   gold over two minutes of fireworks (Christmas's look shows on the 31st;
//   New Year's look, which the page reloads into within 5 minutes, carries on)
//   the 4th of July: the fireworks start at dark, 9 pm, until 5 am
// this device's clock (a test gives the scene its own: env.clock)
const clock = (env) => (env.clock ? env.clock() : new Date());
const isEveNight = (d) => d.getMonth() === 11 && ((d.getDate() === 24 && d.getHours() >= 18) || (d.getDate() === 25 && d.getHours() < 6));
const isDark = (d) => d.getHours() >= 21 || d.getHours() < 5;

let moonImg = null;
function moonPicture() {
  if (!moonImg && typeof Image !== 'undefined') {
    moonImg = new Image();
    moonImg.decoding = 'async';
    moonImg.src = '/moon-big.webp?v=dcff1cc5';
  }
  return moonImg && moonImg.complete && moonImg.naturalWidth ? moonImg : null;
}

// Christmas Eve's night sky: the sleigh across the moon, leaving stardust. 3.9.39:
// the moon stands as large as the card has room for (moonRoom), all night; where a
// card is full it is a small one at the edge, out only while the sleigh is, so the
// figures under it are only hidden while Santa passes (3.9.30)
function christmasEve(env, sleigh) {
  let on = false, a = 0, check = 0, wait = 1.5, dust = 0, now = null;
  const fx = effects(env);
  const goal = () => env.moonTo || edgeMoon(env, 0.9, true);
  const moon = () => now || goal();
  // the height that crosses the moon
  const moonY = () => { const m = moon(); return m.y - m.r * 0.15; };
  return {
    on: () => on,
    moonY,
    step(dt) {
      if ((check -= dt) <= 0) { check = 5; on = isEveNight(clock(env)); env.eve = on && env.level !== 'lights'; }
      fx.step(dt);
      const p = on ? sleigh.pos() : null;
      a = clamp(a + (p || (on && env.moonTo) ? dt / 1.2 : -dt / 1.5), 0, 1);
      // to the next card's sky it glides, growing or shrinking; unseen it is there at once
      const g = goal(), k = now && a > 0.02 ? Math.min(1, dt * 2.4) : 1;
      now = now && k < 1 ? { x: now.x + (g.x - now.x) * k, y: now.y + (g.y - now.y) * k, r: now.r + (g.r - now.r) * k } : { ...g };
      if (!on) return;
      if (env.level !== 'lights' && (wait -= dt) <= 0 && sleigh.summon({ y: moonY() })) wait = rnd(16, 24);
      if (p && (dust -= dt) <= 0) {
        dust = 0.06;
        fx.at(p.x - p.dir * p.s * rnd(0.7, 1.3), p.y + rnd(-4, 10), pick(['#FFE6A0', '#FFFFFF', '#FFD54A']), rnd(5, 9));
      }
    },
    draw(ctx) {
      if (a > 0) {
        const m = moon(), img = moonPicture();
        glow(ctx, m.x, m.y, m.r * Math.min(3.2, 1.7 + 63 / m.r), '#FFF3C4', 0.42 * a);
        glow(ctx, m.x, m.y, m.r * 1.3, '#FFF9E0', 0.75 * a);
        ctx.globalAlpha = a * 0.96;
        if (img) ctx.drawImage(img, m.x - m.r, m.y - m.r, m.r * 2, m.r * 2);
        else { ctx.fillStyle = '#FFF6DA'; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, TAU); ctx.fill(); }
        ctx.globalAlpha = 1;
      }
      fx.draw(ctx);
    },
  };
}

// New Year's Eve and the first two minutes of the year, driving `show`
function newYearMoment(env, show) {
  let mode = '', digit = 0, since = 0, year = '';
  const fam = () => {
    try { return getComputedStyle(document.documentElement).getPropertyValue('--fd').trim() || 'sans-serif'; } catch (e) { return 'sans-serif'; }
  };
  let font = null;
  return {
    step(dt) {
      const d = clock(env), y = d.getFullYear(), mo = d.getMonth(), day = d.getDate();
      const midnight = new Date(y + 1, 0, 1).getTime();
      const left = (midnight - d.getTime()) / 1000;
      const into = (d.getTime() - new Date(y, 0, 1).getTime()) / 1000;
      const was = mode;
      if (mo === 11 && day === 31 && left <= 10) { mode = 'count'; digit = Math.max(1, Math.ceil(left)); }
      else if (mo === 0 && day === 1 && into < 120) { mode = 'year'; year = String(y); }
      else mode = '';
      if (mode !== was) since = 0;
      since += dt;
      // the show at midnight: rockets all the time, a full sky
      if (mode === 'year' && show.pending() < 3) show.salvo(4, 1.1);
    },
    draw(ctx) {
      if (!mode) return;
      if (!font) font = fam();
      const cx = env.W / 2, cy = env.top + (env.ground - env.top) * 0.42;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (mode === 'count') {
        const f = since % 1;                                   // each second: in big, settling
        const k = 1 + 0.35 * Math.max(0, 1 - f * 3);
        const size = Math.min(env.W * 0.5, 220) * k;
        glow(ctx, cx, cy, size * 0.7, '#FFD54A', 0.45 * (1 - f * 0.6));
        ctx.globalAlpha = 1 - f * 0.45;
        ctx.font = `800 ${Math.round(size)}px ${font}`;
        ctx.fillStyle = '#FFF4D6';
        ctx.shadowColor = '#FFB020';
        ctx.shadowBlur = 24;
        ctx.fillText(String(digit), cx, cy);
      } else {
        const a = Math.min(1, since / 1.2) * Math.min(1, (120 - since) / 3);
        const size = Math.min(env.W * 0.26, 132);
        glow(ctx, cx, cy, size * 1.6, '#FFD54A', 0.4 * a);
        ctx.globalAlpha = Math.max(0, a);
        ctx.font = `800 ${Math.round(size)}px ${font}`;
        const g = ctx.createLinearGradient(0, cy - size / 2, 0, cy + size / 2);
        g.addColorStop(0, '#FFF6D8'); g.addColorStop(0.5, '#FFD54A'); g.addColorStop(1, '#C98A12');
        ctx.fillStyle = g;
        ctx.shadowColor = '#FFB020';
        ctx.shadowBlur = 18 + 10 * Math.sin(since * 3);
        ctx.fillText(year, cx, cy);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  };
}

// a layer that only calls fn every `sec` seconds (and at once)
function clockEvery(sec, fn) {
  let t = 0;
  return { step(dt) { if ((t -= dt) <= 0) { t = sec; fn(); } }, draw() {} };
}

// A scene names the layers the mining's reactions use: 'drop' (what falls),
// 'visitor' and 'fireworks'
function hook(env, name, layer) {
  (env.hooks || (env.hooks = {}))[name] = layer;
  return layer;
}

// What a share and a new best share do in each look (3.9.23), from these:
//   drop     one more piece falls (it lands on the pile, so the heap grows
//            with your shares); for a new best, a shower of them
//   twinkle  a light twinkles under the header
//   pop      a small burst, high up
//   salvo    three rockets
//   visit    the look's visitor comes by now (the sleigh, the turkey...)
//   shoot    a shooting star
// tw: the twinkles' colours. A block gets the look's finale (FINALE below).
export const REACT = {
  christmas:    { share: 'drop+twinkle', best: 'shoot+visit+drop', many: 40, tw: ['#FFD54A', '#FF3B3B', '#2BE36B', '#FFFFFF'] },
  newyear:      { share: 'pop', best: 'salvo+drop', many: 40 },
  valentines:   { share: 'drop', best: 'drop+shoot', many: 16 },
  stpatricks:   { share: 'drop', best: 'visit+drop' },
  easter:       { share: 'drop', best: 'visit+drop' },
  memorial:     { share: 'drop', best: 'shoot+drop' },
  july4:        { share: 'pop', best: 'salvo+visit' },
  laborday:     { share: 'twinkle', best: 'shoot', tw: ['#FFB020', '#FFFFFF', '#FF7A00'] },
  halloween:    { share: 'twinkle', best: 'visit+shoot', tw: ['#FF7A00', '#B06BFF', '#7CFF4D'] },
  thanksgiving: { share: 'drop', best: 'visit+drop' },
  beach:        { share: 'twinkle', best: 'visit+shoot', tw: ['#FFFFFF', '#FFE08A', '#7FD8FF'] },
  tropical:     { share: 'drop', best: 'drop+shoot' },
  fireflies:    { share: 'twinkle', best: 'shoot', tw: ['#D9FF6B', '#FFF59D'] },
  lunarnewyear: { share: 'pop', best: 'salvo+visit+drop' },
  pizzaday:     { share: 'drop', best: 'visit+drop' },
  diwali:       { share: 'pop', best: 'salvo+drop', many: 30 },
  muertos:      { share: 'drop', best: 'drop+shoot', many: 30 },
  midautumn:    { share: 'drop+twinkle', best: 'shoot+visit+drop', many: 10, tw: ['#FFE3A0', '#FFC94A', '#FFFFFF'] },
};

// A block's finale (3.9.23), played over the block-found celebration: a show
// of `shells` rockets in the look's colours, a rain of `rain` of what the look
// drops (bigger by `big`), its visitor flying across if it flies, and stars
// sparkling all over
export const FINALE = {
  christmas:    { fw: ['#FF3B3B', '#2BE36B', '#FFD54A', '#FFFFFF'], shells: 7, rain: 70, big: 2.4, sparkle: ['#FFD54A', '#FFFFFF'] },
  newyear:      { shells: 18, rain: 60, sparkle: ['#FFD54A', '#FFFFFF'] },
  valentines:   { fw: ['#FF2E57', '#FF6FB5', '#FFFFFF'], shells: 9, rain: 40, sparkle: ['#FF6FB5', '#FFFFFF'] },
  stpatricks:   { fw: ['#2BE36B', '#FFD700', '#FFFFFF'], shells: 9, rain: 55, sparkle: ['#FFD700'] },
  easter:       { fw: ['#FFB3D9', '#9FDCFF', '#FFF59D', '#B8F2B4'], shells: 7, rain: 34, sparkle: ['#FFF59D', '#FFFFFF'] },
  memorial:     { fw: ['#E0283F', '#FFFFFF', '#2F5BD3'], shells: 11, rain: 36, sparkle: ['#FFFFFF'] },
  july4:        { fw: ['#FF3B3B', '#FFFFFF', '#4DA6FF'], shells: 18, rain: 40, sparkle: ['#FFFFFF', '#4DA6FF'] },
  laborday:     { fw: ['#FFB020', '#FFFFFF', '#FF7A00'], shells: 11, sparkle: ['#FFB020'] },
  halloween:    { fw: ['#FF7A00', '#B06BFF', '#7CFF4D'], shells: 11, sparkle: ['#FF7A00', '#B06BFF'] },
  thanksgiving: { fw: ['#FFB020', '#E2412B', '#FFD166'], shells: 7, rain: 55, sparkle: ['#FFD166'] },
  beach:        { shells: 11, sparkle: ['#FFFFFF', '#FFE08A'] },
  tropical:     { shells: 11, rain: 34, sparkle: ['#FFE08A'] },
  fireflies:    { fw: ['#D9FF6B', '#FFF59D', '#FFFFFF'], shells: 11, sparkle: ['#D9FF6B'] },
  lunarnewyear: { fw: ['#FFC83D', '#FF5A36', '#E8202A', '#FFE08A'], shells: 18, rain: 45, sparkle: ['#FFC83D'] },
  pizzaday:     { fw: ['#F7931A', '#FFFFFF', '#E2412B'], shells: 11, rain: 45, sparkle: ['#F7931A', '#FFFFFF'] },
  diwali:       { fw: ['#FFB020', '#FF7A00', '#FFD166', '#E0218A'], shells: 18, rain: 40, sparkle: ['#FFD166'] },
  muertos:      { fw: ['#FF9E1B', '#E0218A', '#9B5CFF', '#FFC83D'], shells: 11, rain: 60, sparkle: ['#FFC83D'] },
  midautumn:    { fw: ['#FFC94A', '#E8402A', '#FFE3A0'], shells: 10, rain: 30, sparkle: ['#FFE3A0', '#FFFFFF'] },
};

function finaleScene(env, decor) {
  const r = FINALE[decor] || { shells: 10 };
  const h = env.hooks || {};
  const show = fireworks(env, r.fw || env.colors, { auto: false });
  show.salvo(r.shells || 10, 6);
  const layers = [show];
  if (r.rain && h.drop && h.drop.cfg) {
    const c = h.drop.cfg, big = r.big || 1.35;
    const rain = drifting(env, { ...c, none: true, onLand: null, floor: null, base: null,
                                 size: [c.size[0] * big, c.size[1] * big], big: null, speed: [110, 210] });
    rain.spawn(r.rain, { stagger: env.H * 0.7 });
    layers.push(rain);
  }
  const v = h.visitor && h.visitor.cfg;
  // the flyer crosses high, above the celebration's coin
  if (v && !v.ground) layers.push(visitor(env, { ...v, firstIn: 0.9, every: [999, 999], size: () => v.size() * 1.25, yBand: [-0.04, 0.02] }));
  const fx = effects(env);
  if (r.sparkle) fx.sparkle(30, r.sparkle, [0.04, 0.55], 6);
  fx.shoot('#FFF4D6', 0.4);
  fx.shoot('#FFF4D6', 3.2);
  layers.push(fx);
  const sc = scene(...layers);
  sc.busy = () => show.busy() || fx.busy();
  return sc;
}

// ── the scenes ─────────────────────────────────────────────────────────────
// 3.9.37: what stands still in a look (the palms, the rainbow: `still`) is drawn
// first, and the words on the cards show through it (wordsOn): on the Hunt card the
// palms stood on its lowest numbers for good. What falls or passes by goes over them,
// as always: a moment later the number is back.
function scene(...layers) {
  const show = (ctx, l) => { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; l.draw(ctx); };
  const still = layers.filter((l) => l.still), rest = layers.filter((l) => !l.still);
  return {
    layers,
    step(dt) { for (const l of layers) l.step(dt); },
    draw(ctx, veil = null) {
      for (const l of still) show(ctx, l);
      if (veil && still.length) veil(ctx);
      for (const l of rest) show(ctx, l);
    },
  };
}

function confettiShape(ctx, p) {
  ctx.fillStyle = p.color;
  ctx.scale(1, Math.max(0.15, Math.abs(Math.cos(p.phase * 3))));
  ctx.fillRect(-p.s * 0.25, -p.s * 0.5, p.s * 0.5, p.s);
}

export const SCENES = {
  newyear(env) {
    const pile = heap(env, { max: 34, most: 1100, bump: 0.5, spread: 0.7,
                             draw: (ctx, it) => { ctx.fillStyle = it.color; ctx.fillRect(-it.s * 0.4, -it.s * 0.15, it.s * 0.8, it.s * 0.3); } });
    const show = hook(env, 'fireworks', fireworks(env, env.colors));
    return scene(
      tinsel(env),
      show,
      newYearMoment(env, show),
      hook(env, 'drop', drifting(env, { area: 9000, min: 18, max: 80, size: [6, 10], speed: [30, 60], sway: [10, 30], spin: 3, alpha: [0.75, 0.95],
                      shape: confettiShape, floor: pile.level, onLand: (p) => pile.add(p) })),
      pile,
    );
  },
  valentines(env) {
    return scene(
      garland(env, 'hearts', ['#FF2E57', '#FFFFFF', '#FF6FB5']),
      hook(env, 'drop', drifting(env, { area: 16000, min: 10, max: 44, size: [11, 22], speed: [16, 38], sway: [8, 20], rise: true, upright: true,
                      spin: 0.4, alpha: [0.5, 0.8],
                      shape: (ctx, p) => { if (!paintHeart(ctx, p.s, p.extra)) { ctx.fillStyle = p.color; heart(ctx, p.s); } } })),
      drifting(env, { area: 30000, min: 6, max: 24, size: [5, 8], speed: [6, 14], sway: [4, 10], rise: true, colors: ['#FFFFFF', '#FFC2DC'],
                      spin: 1, alpha: [0.3, 0.8], shape: (ctx, p) => { ctx.fillStyle = p.color; star(ctx, p.s / 2, 4, 0.35); } }),
    );
  },
  stpatricks(env) {
    const pile = heap(env, { max: 38, most: 420, bump: 0.34, spread: 0.8,
                             draw: (ctx, it) => paintShamrock(ctx, it.s, it.extra) || shamrock(ctx, it.s, it.color) });
    // a coin lands flat: seen from the side, a gold sliver
    const coinDown = (ctx, it) => {
      ctx.rotate(-it.rot + Math.PI / 2 + (it.extra - 0.5) * 0.5);
      if (!paintCoin(ctx, it.s, 0)) goldCoin(ctx, it.s, 0.42);
    };
    return scene(
      rainbowGold(env),
      drifting(env, { area: 20000, min: 9, max: 34, size: [12, 20], speed: [18, 40], sway: [10, 24],
                      spin: 0.8, alpha: [0.6, 0.85], colors: env.colors.filter((c) => c !== '#FFD700'),
                      shape: (ctx, p) => paintShamrock(ctx, p.s, p.extra) || shamrock(ctx, p.s, p.color),
                      floor: pile.level, onLand: (p) => pile.add(p) }),
      hook(env, 'drop', drifting(env, { area: 70000, min: 3, max: 12, size: [10, 14], speed: [40, 70], sway: [4, 10],
                      spin: 0, alpha: [0.85, 1],
                      shape: (ctx, p) => paintCoin(ctx, p.s, Math.cos(p.phase * 4)) || goldCoin(ctx, p.s, Math.cos(p.phase * 4)),
                      floor: pile.level, onLand: (p) => pile.add(p, coinDown) })),
      pile,
      hook(env, 'visitor', visitor(env, { every: [18, 30], speed: 38, ground: true, size: () => rnd(50, 56), firstIn: 1.5,
                     draw: (ctx, s, t) => paintLeprechaun(ctx, s, t) || leprechaun(ctx, s, t) })),
    );
  },
  easter(env) {
    const pile = heap(env, { max: 40, most: 240, bump: 0.42, spread: 0.6, draw: (ctx, it) => paintEgg(ctx, it.s, it.extra) || egg(ctx, it.s, it.color),
                             lie: (p) => (p.extra < 0.5 ? 1 : -1) * (Math.PI / 2 + rnd(-0.35, 0.35)) });
    return scene(
      hook(env, 'drop', drifting(env, { area: 22000, min: 8, max: 30, size: [15, 24], speed: [16, 34], sway: [8, 18], upright: true,
                      spin: 0.5, alpha: [0.8, 0.95], shape: (ctx, p) => paintEgg(ctx, p.s, p.extra) || egg(ctx, p.s, p.color),
                      floor: pile.level, onLand: (p) => pile.add(p) })),
      pile,
      flowers(env, env.colors),
      hook(env, 'visitor', visitor(env, { every: [16, 26], speed: BUNNY.speed, ground: true, size: () => rnd(48, 54), firstIn: 1.5,
                     draw: (ctx, s, t) => paintBunny(ctx, s, t) || bunny(ctx, s * 0.7, t) })),
    );
  },
  memorial(env) {
    const poppies = heap(env, { max: 36, most: 340, bump: 0.4, spread: 0.8,
                                draw: (ctx, it) => paintPoppy(ctx, it.s, it.extra) || poppy(ctx, it.s, it.color, it.extra < 0.55) });
    return scene(
      garland(env, 'pennants', ['#E0283F', '#FFFFFF', '#2F5BD3']),
      hook(env, 'drop', drifting(env, { area: 22000, min: 9, max: 32, size: [13, 22], speed: [14, 30], sway: [10, 24], colors: ['#E0283F', '#C81E33', '#B91C1C'],
                      spin: 1.0, alpha: [0.7, 0.95],
                      shape: (ctx, p) => paintPoppy(ctx, p.s, p.extra) || poppy(ctx, p.s, p.color, p.extra < 0.55),
                      floor: poppies.level, onLand: (p) => poppies.add(p) })),
      poppies,
      drifting(env, { area: 40000, min: 5, max: 18, size: [5, 9], speed: [8, 16], sway: [4, 10], colors: ['#FFFFFF'],
                      spin: 0.6, alpha: [0.35, 0.7], shape: (ctx, p) => { ctx.fillStyle = p.color; star(ctx, p.s / 2); } }),
    );
  },
  july4(env) {
    const stars = heap(env, { max: 34, most: 800, bump: 0.9, spread: 0.8, draw: (ctx, it) => { ctx.fillStyle = it.color; star(ctx, it.s / 2); } });
    // the show starts at dark (a share still pops a little one by day)
    const show = hook(env, 'fireworks', fireworks(env, env.colors, { auto: isDark(clock(env)) }));
    return scene(
      lights(env, ['#FF3B3B', '#FFFFFF', '#4DA6FF'], { look: 'bunting', bulbs: [0, 5, 3] }),
      clockEvery(10, () => show.setAuto(isDark(clock(env)))),
      show,
      hook(env, 'drop', drifting(env, { area: 26000, min: 8, max: 30, size: [6, 11], speed: [26, 50], sway: [8, 20], colors: ['#FF3341', '#FFFFFF', '#3B7BFF'],
                      spin: 2, alpha: [0.6, 0.9], shape: (ctx, p) => { ctx.fillStyle = p.color; star(ctx, p.s / 2); },
                      floor: stars.level, onLand: (p) => stars.add(p) })),
      stars,
      // the bald eagle, wings beating slowly; with its painted picture only
      hook(env, 'visitor', visitor(env, { every: [24, 38], speed: 80, ground: false, size: () => rnd(44, 54), firstIn: 4, yBand: [0.1, 0.24],
                     draw: (ctx, s, t) => { paintEagle(ctx, s * 1.5, Math.sin(t * 5)); } })),
    );
  },
  laborday(env) {
    return scene(cautionTape(env), strikes(env, env.colors), anvilSparks(env));
  },
  halloween(env) {
    return scene(
      bats(env, env.colors),
      spider(env),
      pumpkins(env),
      hook(env, 'visitor', visitor(env, { every: [22, 36], speed: 95, ground: false, size: () => rnd(44, 56), firstIn: 3, yBand: [0.1, 0.24],
                     draw: (ctx, s, t) => paintWitch(ctx, s, t) || witch(ctx, s, t) })),
    );
  },
  thanksgiving(env) {
    // landed leaves lie on their sides, any which way, on top of the ones before
    const pile = heap(env, { max: 40, most: 340, bump: 0.32, spread: 0.85,
                             draw: (ctx, it) => paintLeaf(ctx, it.s * 0.9, it.extra) || leaf(ctx, it.s * 0.9, it.color, (it.extra * 7) % 1),
                             lie: (p) => (p.extra < 0.5 ? 1.25 : -1.25) + rnd(-0.5, 0.5) });
    return scene(
      hook(env, 'drop', drifting(env, { area: 20000, min: 9, max: 34, size: [13, 21], speed: [20, 44], sway: [18, 40],
                      spin: 1.5, alpha: [0.8, 0.95], floor: pile.level, onLand: (p) => pile.add(p),
                      // each leaf tumbles over as it falls, at its own pace
                      shape: (ctx, p) => {
                        const turn = Math.cos(p.phase * 1.6 + p.extra * TAU);
                        if (!paintLeaf(ctx, p.s, p.extra, turn)) leaf(ctx, p.s, p.color, (p.extra * 7) % 1, turn);
                      } })),
      pile,
      hook(env, 'visitor', visitor(env, { every: [14, 24], speed: 42, ground: true, size: () => rnd(54, 62), firstIn: 1.2,
                     draw: (ctx, s, t) => paintTurkey(ctx, s, t) || turkeyArt(ctx, s, t) })),
    );
  },
  christmas(env) {
    const pile = snowPile(env);
    // 3.9.30: on Christmas Eve night every pass, whatever sent it, crosses the moon
    let eve = null;
    const sleigh = hook(env, 'visitor', visitor(env, { every: [26, 40], speed: 85, ground: false, size: () => rnd(46, 52), firstIn: 2, yBand: [0.12, 0.24], lead: 4.5,
                     yAt: () => (eve && eve.on() ? eve.moonY() : null),
                     draw: (ctx, s, t) => paintSleigh(ctx, s, t) || santaSleigh(ctx, s, t) }));
    eve = christmasEve(env, sleigh);
    // New Year's Eve falls in Christmas's month: its countdown and midnight show
    const midnight = fireworks(env, ['#FFD54A', '#FFFFFF', '#FF3B3B', '#2BE36B', '#4DA6FF'], { auto: false });
    return scene(
      lights(env, env.lights || ['#FF3B3B', '#2BE36B', '#FFD54A', '#4DA6FF', '#FF8C1A', '#FFFFFF']),
      eve,
      sleigh,
      hook(env, 'drop', drifting(env, { area: 7000, min: 22, max: 110, size: [1.8, 4.8], big: [0.18, 8, 13], speed: [18, 52], sway: [10, 28],
                      spin: 0.4, alpha: [0.55, 0.95], colors: env.colors, shape: (ctx, p) => flakeArt(ctx, p.s, p.color, p.extra),
                      // each flake adds a little: about three minutes to a deep bank
                      base: pile.base, floor: pile.level,
                      onLand: (p) => { pile.add(p.x, Math.min(2, p.s * 0.37), p.s * 4); pile.rest(p); } })),
      pile,
      snowman(env, pile),
      midnight,
      newYearMoment(env, midnight),
    );
  },
  beach(env) {
    return scene(
      beach(env, env.colors),
      hook(env, 'visitor', visitor(env, { every: [12, 22], speed: 60, ground: false, size: () => rnd(14, 20), draw: gulls, firstIn: 1, yBand: [0.08, 0.3] })),
    );
  },
  tropical(env) {
    const pile = heap(env, { max: 36, most: 280, bump: 0.38, spread: 0.85,
                             draw: (ctx, it) => paintHibiscus(ctx, it.s, it.extra) || hibiscus(ctx, it.s, it.color) });
    return scene(
      palms(env),
      hook(env, 'drop', drifting(env, { area: 24000, min: 8, max: 28, size: [14, 22], speed: [14, 30], sway: [10, 26],
                      spin: 0.7, alpha: [0.75, 0.95],
                      shape: (ctx, p) => paintHibiscus(ctx, p.s, p.extra) || hibiscus(ctx, p.s, p.color),
                      floor: pile.level, onLand: (p) => pile.add(p) })),
      pile,
    );
  },
  fireflies(env) {
    return scene(grass(env), fireflies(env, env.colors), campEmbers(env));
  },
  // 3.9.11, the worldwide calendar
  lunarnewyear(env) {
    // a coin lands flat: seen from the side, a gold sliver
    const coinDown = (ctx, it) => {
      ctx.rotate(-it.rot + Math.PI / 2 + (it.extra - 0.5) * 0.5);
      if (!paintHoleCoin(ctx, it.s, 0.42)) holeCoin(ctx, it.s, 0.42);
    };
    const pile = heap(env, { max: 36, most: 420, bump: 0.36, spread: 0.8,
                             draw: (ctx, it) => paintEnvelope(ctx, it.s, it.extra) || envelope(ctx, it.s),
                             lie: (p) => (p.extra < 0.5 ? 1 : -1) * (Math.PI / 2 + rnd(-0.3, 0.3)) });
    return scene(
      lanterns(env),
      hook(env, 'fireworks', fireworks(env, ['#FFC83D', '#FF5A36', '#E8202A', '#FFE08A'])),
      drifting(env, { area: 26000, min: 7, max: 26, size: [14, 20], speed: [16, 34], sway: [10, 24],
                      spin: 0.8, alpha: [0.85, 1], shape: (ctx, p) => paintEnvelope(ctx, p.s, p.extra) || envelope(ctx, p.s),
                      floor: pile.level, onLand: (p) => pile.add(p) }),
      hook(env, 'drop', drifting(env, { area: 70000, min: 3, max: 12, size: [10, 14], speed: [40, 70], sway: [4, 10],
                      spin: 0, alpha: [0.85, 1],
                      shape: (ctx, p) => paintHoleCoin(ctx, p.s, Math.cos(p.phase * 4)) || holeCoin(ctx, p.s, Math.cos(p.phase * 4)),
                      floor: pile.level, onLand: (p) => pile.add(p, coinDown) })),
      pile,
      // the lion dance comes with its painted pictures; until they load, no one walks by
      hook(env, 'visitor', visitor(env, { every: [20, 32], speed: 40, ground: true, size: () => rnd(56, 64), firstIn: 1.5,
                     draw: (ctx, s, t) => { paintLion(ctx, s, t); } })),
    );
  },
  pizzaday(env) {
    const coinDown = (ctx, it) => { ctx.rotate(-it.rot + Math.PI / 2 + (it.extra - 0.5) * 0.5); btcCoin(ctx, it.s, 0.42); };
    // one piece in twelve is a whole pizza (3.9.18)
    const pizza = (ctx, s, seed) => (seed > 11 / 12 ? paintPizza(ctx, s * 1.2) : paintSlice(ctx, s, seed * 12 / 11)) || pizzaSlice(ctx, s);
    const pile = heap(env, { max: 38, most: 380, bump: 0.34, spread: 0.8,
                             draw: (ctx, it) => pizza(ctx, it.s, it.extra) });
    return scene(
      garland(env, 'pennants', ['#F7931A', '#FFFFFF', '#E2412B']),
      drifting(env, { area: 22000, min: 8, max: 30, size: [16, 24], speed: [18, 40], sway: [8, 22],
                      spin: 1.1, alpha: [0.85, 1], shape: (ctx, p) => pizza(ctx, p.s, p.extra),
                      floor: pile.level, onLand: (p) => pile.add(p) }),
      hook(env, 'drop', drifting(env, { area: 60000, min: 3, max: 14, size: [11, 15], speed: [40, 70], sway: [4, 10],
                      spin: 0, alpha: [0.9, 1], shape: (ctx, p) => btcCoin(ctx, p.s, Math.cos(p.phase * 4)),
                      floor: pile.level, onLand: (p) => pile.add(p, coinDown) })),
      pile,
      hook(env, 'visitor', visitor(env, { every: [18, 30], speed: 44, ground: true, size: () => rnd(52, 58), firstIn: 1.5,
                     draw: (ctx, s, t) => { paintPizzaGuy(ctx, s, t); } })),
    );
  },
  diwali(env) {
    return scene(
      toran(env),
      hook(env, 'fireworks', fireworks(env, ['#FFB020', '#FF7A00', '#FFD166', '#E0218A'])),
      hook(env, 'drop', drifting(env, { area: 24000, min: 8, max: 34, size: [4, 7], speed: [10, 22], sway: [4, 12], rise: true,
                      colors: ['#FFD166', '#FFB020', '#FFF3C4'], spin: 1, alpha: [0.35, 0.85],
                      shape: (ctx, p) => { ctx.fillStyle = p.color; star(ctx, p.s / 2, 4, 0.35); } })),
      diyas(env),
    );
  },
  // 3.9.23: the Mid-Autumn Festival: the full moon, red lanterns, osmanthus
  // blossom drifting down, mooncakes falling into a pile, and now and then a
  // rabbit lantern pulled along the footer
  midautumn(env) {
    const pile = heap(env, { max: 34, most: 260, bump: 0.36, spread: 0.8,
                             draw: (ctx, it) => paintMooncake(ctx, it.s, it.extra) || mooncake(ctx, it.s) });
    return scene(
      jadeMoon(env),
      lanterns(env),
      drifting(env, { area: 9000, min: 16, max: 70, size: [4, 7], speed: [14, 30], sway: [10, 26], spin: 2,
                      colors: ['#FFC94A', '#FFB020', '#FFE08A', '#FF9A2E'], alpha: [0.7, 0.95],
                      shape: (ctx, p) => floret(ctx, p.s, p.color) }),
      hook(env, 'drop', drifting(env, { area: 60000, min: 2, max: 8, size: [16, 22], speed: [24, 44], sway: [4, 10],
                      spin: 0.6, alpha: [0.95, 1], shape: (ctx, p) => paintMooncake(ctx, p.s, p.extra) || mooncake(ctx, p.s),
                      floor: pile.level, onLand: (p) => pile.add(p) })),
      pile,
      osmanthusProp(env),
      hook(env, 'visitor', visitor(env, { every: [20, 32], speed: 30, ground: true, size: () => rnd(50, 58), firstIn: 1.5,
                     draw: (ctx, sz, t) => rabbitLantern(ctx, sz, t) })),
    );
  },
  muertos(env) {
    // mostly loose petals, now and then a whole flower
    const bloom = (ctx, it) => (it.extra < 0.25
      ? (paintMarigold(ctx, it.s, it.extra) || marigold(ctx, it.s, it.color))
      : petal(ctx, it.s * 0.5, it.color));
    const pile = heap(env, { max: 36, most: 520, bump: 0.3, spread: 0.85, draw: bloom });
    return scene(
      picado(env),
      hook(env, 'drop', drifting(env, { area: 9000, min: 16, max: 70, size: [8, 16], speed: [16, 34], sway: [10, 26], spin: 2,
                      colors: ['#FF9E1B', '#FFB000', '#FF7A00', '#FFC83D'], alpha: [0.75, 0.95], shape: bloom,
                      floor: pile.level, onLand: (p) => pile.add(p) })),
      pile,
      ofrenda(env),
    );
  },
};

// The painted pictures each scene uses (holiday-sprites.js)
const PAINTED = {
  christmas: ['bulbs', 'flakes', 'sleigh', 'reindeer', 'garland', 'bow', 'snowballs', 'snowparts'],
  july4: ['bunting', 'fan', 'bulbs', 'eagle', 'huntbits'],
  newyear: ['tinsel', 'discoball', 'huntbits'],
  thanksgiving: ['leaves', 'turkey', 'turkeyrig', 'huntbits'],
  halloween: ['pumpkins', 'bat', 'spider', 'witch'],
  easter: ['eggs', 'flowers', 'bunny', 'bunnyrig', 'huntbits'],
  stpatricks: ['leprechaun', 'shamrocks', 'coins', 'leprechaunrig'],
  valentines: ['hearts', 'huntbits'],
  memorial: ['poppies'],
  tropical: ['palms', 'hibiscus', 'huntbits'],
  beach: ['ball', 'starfish', 'shells', 'gull'],
  lunarnewyear: ['lanterns', 'envelopes', 'holecoins', 'lion', 'lionrig'],
  pizzaday: ['slices', 'pizzaguy', 'pizzabox', 'pizzaguyrig'],
  diwali: ['diyas', 'rangoli', 'toran'],
  muertos: ['picado', 'marigolds', 'candles', 'skulls'],
  midautumn: ['jademoon', 'mooncakes', 'rabbitlantern', 'osmanthus', 'lanterns'],
  laborday: ['huntbits'],
  fireflies: ['huntbits'],
};

// How far below the header the first line of the cards (their titles) starts:
// the room the lights may hang into. Without a page to measure, a tight 21 px.
function roomBelow(env) {
  if (!hasDom || !document.createTreeWalker || !document.createRange) return 21;
  const box = document.querySelector('.ssdesk .pages') || document.querySelector('.ss-carousel') || document.querySelector('main');
  if (!box) return 21;
  const walk = document.createTreeWalker(box, 4 /* NodeFilter.SHOW_TEXT */);
  const range = document.createRange();
  for (let n = 0; n < 400 && walk.nextNode(); n++) {
    const node = walk.currentNode;
    if (!/[A-Za-z0-9]{2}/.test(node.textContent)) continue;      // a title, not an icon such as ≡
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    if (r.height > 0 && r.top > env.top - 2) return clamp(r.top - env.top, 12, 60);
  }
  return 21;
}

// 3.9.37: where the words are on the screen, so nothing that stands still sits on a
// number: a coarse map of it (12 px cells), and the veil, a small soft picture of
// the words that takes away what was drawn over them
const CELL = 12, VEIL = 4;
export function wordsOn(env) {
  if (!hasDom || !document.createTreeWalker || !document.createRange) return null;
  const w = Math.ceil(env.W / CELL), h = Math.ceil(env.H / CELL);
  if (!(w > 0 && h > 0)) return null;
  const map = new Uint8Array(w * h), range = document.createRange(), rects = [];
  const clip = (v, n) => clamp(Math.floor(v / CELL), 0, n - 1);
  const off = (r) => !(r.width > 1 && r.height > 1) || r.bottom <= 0 || r.right <= 0 || r.top >= env.H || r.left >= env.W;
  const full = env.eve ? new Uint8Array(w * h) : null;
  const mark = (m, r) => { if (m === full) boxes.push([r.left, r.top, r.right, r.bottom]); for (let y = clip(r.top, h); y <= clip(r.bottom, h); y++) for (let x = clip(r.left, w); x <= clip(r.right, w); x++) m[y * w + x] = 1; }, boxes = [];
  for (const box of document.querySelectorAll('.ss-carousel > *, .ssdesk .viewport')) {
    if (off(box.getBoundingClientRect())) continue;
    const walk = document.createTreeWalker(box, 4 /* NodeFilter.SHOW_TEXT */);
    for (let n = 0; n < 1200 && walk.nextNode(); n++) {
      if (!/[^\s\u00b7\u2014]/.test(walk.currentNode.textContent)) continue;
      range.selectNodeContents(walk.currentNode);
      for (const r of range.getClientRects()) {
        if (off(r)) continue;
        rects.push([r.left, r.top, r.width, r.height]);
        mark(map, r);
      }
    }
    // Christmas Eve's moon also keeps off the pictures, charts, bars and frames
    if (full) for (const el of box.querySelectorAll('*')) {
      if (el.ownerSVGElement) continue;
      const r = el.getBoundingClientRect();
      if (off(r)) continue;
      if (/^(img|canvas|svg|video|input|button)$/i.test(el.tagName)) { mark(full, r); continue; }
      const c = getComputedStyle(el), { left, top, right, bottom } = r;
      if (!el.firstElementChild && (c.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(c.backgroundColor))) mark(full, r);
      else if (r.width < env.W * 0.9) {
        if (parseFloat(c.borderTopWidth)) mark(full, { left, right, top, bottom: top });
        if (parseFloat(c.borderBottomWidth)) mark(full, { left, right, top: bottom, bottom });
        if (parseFloat(c.borderLeftWidth)) mark(full, { left, right: left, top, bottom });
        if (parseFloat(c.borderRightWidth)) mark(full, { left: right, right, top, bottom });
      }
    }
  }
  if (full) for (const [x, y, dx, dy] of rects) mark(full, { left: x, top: y, right: x + dx, bottom: y + dy });
  return {
    rects,
    free: full && { w, h, map: full, boxes },
    // how much of the square around a point is words, 0..1
    share(x, y, r) {
      let n = 0, all = 0;
      for (let j = clip(y - r, h); j <= clip(y + r, h); j++) for (let i = clip(x - r, w); i <= clip(x + r, w); i++) { n += map[j * w + i]; all++; }
      return all ? n / all : 0;
    },
  };
}
// the veil: the words' boxes, soft at the edges, a quarter of the size
function veilOf(env, old) {
  const rs = (env.words && env.words.rects) || [], key = env.W + 'x' + env.H + ':' + rs.map((r) => r.map(Math.round).join()).join(';');
  if (old && old.key === key) return old;
  const cv = (old && old.cv) || document.createElement('canvas'), c = cv.getContext('2d');
  if (!c) return null;
  cv.width = Math.max(1, Math.ceil(env.W / VEIL)); cv.height = Math.max(1, Math.ceil(env.H / VEIL));
  c.scale(1 / VEIL, 1 / VEIL);
  c.fillStyle = '#000';
  for (const [grow, a] of [[7, 0.3], [4, 0.45], [1, 1]]) {
    c.globalAlpha = a;
    for (const [x, y, w, h] of rs) c.fillRect(x - grow, y - grow * 0.4, w + grow * 2, h + grow * 0.8);
  }
  return { key, cv, on: rs.length > 0 };
}
// how far down the moon goes for a stretch of sky with the fewest words in it
function clearSky(env) {
  if (!env.words) return 0;
  const m = edgeMoon({ ...env, sky: 0 }), x = env.W - m.r * 0.8, most = Math.max(0, (env.ground - env.top) * 0.6 - 64);
  let best = 0, least = 2;
  for (let d = 0; d <= most; d += 14) {
    const n = env.words.share(x, m.y + d, m.r) + d * 0.0002 - (Math.abs(d - (env.skyTo || 0)) < 8 ? 0.03 : 0);
    if (n < least) { least = n; best = d; }
  }
  return best;
}

// 3.9.39: the largest round stretch of a card with nothing on it, for Christmas
// Eve's moon: no words, pictures or frames; the higher one of two alike, and the one
// it is in already as long as that is nearly as good. null: no card has room for it.
export function moonRoom(env) {
  const f = env.words && env.words.free;
  if (!f) return null;
  const { w, h, map, boxes } = f, top = env.top + (env.room || 21) + 14, low = env.ground - 52, far = new Float32Array(w * h);
  const y0 = Math.floor(top / CELL), y1 = Math.min(h, Math.ceil(low / CELL)), most = Math.min(env.W * 0.3, 132), was = env.moonTo;
  const at = (x, y) => (x < 0 || x >= w || y < y0 || y >= y1 ? 0 : far[y * w + x]);
  // how far each square is from the nearest thing: once down, once up
  for (let i = 0; i < far.length; i++) far[i] = map[i] ? 0 : 1e3;
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) { const i = y * w + x; far[i] = Math.min(far[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414); }
  for (let y = y1 - 1; y >= y0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; far[i] = Math.min(far[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414); }
  // the same to the pixel, with a little air
  const room = (x, y) => {
    let d = Math.min(x, env.W - x, y - top, low - y);
    for (const [l, t, r, b] of boxes) d = Math.min(d, Math.hypot(Math.max(l - x, 0, x - r), Math.max(t - y, 0, y - b)));
    return d - 7;
  };
  const worth = (x, y, r) => Math.min(r, most) * (1 - 0.25 * (y - top) / Math.max(1, low - top)) - Math.abs(x - env.W / 2) * 0.02 + (was && Math.hypot(was.x - x, was.y - y) < 20 ? 9 : 0);
  let best = null;
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) {
    if (at(x, y) < 3.4) continue;
    const cx = (x + 0.5) * CELL, cy = (y + 0.5) * CELL, n = worth(cx, cy, at(x, y) * CELL);
    if (!best || n > best.n) best = { x: cx, y: cy, n };
  }
  if (!best) return null;
  let { x, y } = best, n = worth(x, y, room(x, y));
  for (let s = CELL; s >= 1; s /= 2) for (let k = 0; k < 6; k++) {
    let went = false;
    for (const [i, j] of [[s, 0], [-s, 0], [0, s], [0, -s]]) { const m = worth(x + i, y + j, room(x + i, y + j)); if (m > n + 0.01) { x += i; y += j; n = m; went = true; } }
    if (!went) break;
  }
  const r = Math.min(most, room(x, y));
  return r >= 40 ? { x, y, r } : null;
}

// Where the header ends and the footer begins, so lights hang under the
// header and props stand on the footer
function measure(env) {
  env.W = window.innerWidth;
  env.H = window.innerHeight;
  // the header on screen: the desktop pages' top bar, or the app's (with the
  // ticker); one that's hidden measures 0 tall
  let top = 0;
  for (const sel of ['.ssdesk .apphead', '.ss-app-header', 'header']) {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    if (r && r.height > 0 && r.bottom > 0) { top = r.bottom; break; }
  }
  env.top = clamp(top, 0, env.H * 0.4);
  env.room = roomBelow(env);
  env.words = wordsOn(env);
  // the footer that's on screen (a hidden one measures 0 tall)
  env.ground = env.H;
  for (const f of document.querySelectorAll('footer')) {
    const r = f.getBoundingClientRect();
    if (r.height > 0 && r.top > env.H * 0.5 && r.top <= env.H) { env.ground = r.top; break; }
  }
  env.skyTo = clearSky(env);
  env.moonTo = env.eve ? moonRoom(env) : null;
}

// opts.speed (3.9.17): the preview's fast-forward, a whole number of steps of
// the scene per frame, so snow piles up and melts, and visitors come round,
// that many times as fast (the same small steps: nothing jumps or tunnels)
// 3.9.23: react(kind, info) for the mining: 'share' (info.n, how many came
// in), 'best' (a new best share); celebrate(on): a block's celebration is on
// the screen (the canvas goes over it, showing the look's finale) or gone.
export function createHolidayDecor(canvas, holiday, opts = {}) {
  const ctx = canvas.getContext('2d');
  const make = SCENES[holiday && holiday.decor];
  if (!ctx || !make) return { stop() {}, setSpeed() {}, react() {}, celebrate() {} };
  const steps = (v) => Math.max(1, Math.min(16, Math.round(Number(v) || 1)));
  let speed = steps(opts.speed);
  preload(PAINTED[holiday.decor] || []);
  const env = { W: 0, H: 0, top: 0, ground: 0, level: opts.level || 'full',
                colors: (holiday.colors && holiday.colors.length) ? holiday.colors : ['#FFFFFF'], lights: holiday.lights || null };
  let current = null, raf = 0, last = 0, stopped = false, since = 0, quiet = 0, veil = null, swags = false;
  const page = hasDom && document.documentElement && document.documentElement.classList;
  const behind = (c) => {
    if (!veil || !veil.on) return;
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = 0.86;
    c.drawImage(veil.cv, 0, 0, veil.cv.width * VEIL, veil.cv.height * VEIL);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  };
  const size = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    measure(env);
    canvas.width = Math.round(env.W * dpr);
    canvas.height = Math.round(env.H * dpr);
    // shown at exactly the size it's drawn for: on an iPhone, 100vh is taller
    // than the screen while Safari's bars show, and the picture was stretched
    // down to fit it, which pushed the snow bank off the bottom of the screen
    if (canvas.style) {
      canvas.style.width = env.W + 'px';
      canvas.style.height = env.H + 'px';
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  size();
  current = make(env);
  const fx = effects(env);                          // the mining's twinkles and shooting stars
  const days = bitcoinDays(env), halving = halvingLayer(env);   // over any look
  const look = REACT[holiday.decor] || {};
  const shares = [];                                // seconds until each queued share's reaction
  let fin = null, finT = 0;                         // a block's finale, and how long it has played
  const run = (what, big) => {
    const h = env.hooks || {};
    if (env.level === 'lights') what = big ? 'shoot' : 'twinkle';
    for (const w of String(what || '').split('+')) {
      if (w === 'drop' && h.drop) {
        if (big) h.drop.spawn(look.many || 14, { stagger: 260 });
        else h.drop.spawn(1, { fast: 1.2 });
      } else if (w === 'twinkle' || (w === 'drop' && !h.drop)) fx.twinkle(look.tw || env.lights || env.colors);
      else if (w === 'pop' && h.fireworks) h.fireworks.pop();
      else if (w === 'salvo' && h.fireworks) h.fireworks.salvo(3, 1.2);
      else if (w === 'visit' && h.visitor) h.visitor.summon();
      else if (w === 'shoot') fx.shoot();
    }
  };
  const lower = () => { fin = null; if (canvas.style) canvas.style.zIndex = ''; };
  const frame = (now) => {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    if (last && now - last < 31) return;            // about 30 frames a second
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    since += dt;
    quiet += dt;
    // The header, the footer and the screen can change size. While the page still
    // settles, look often: a wide screen lays its pages out after the first picture,
    // and until 3.9.31 the lights hung across the middle of it for two seconds.
    if (since >= (quiet < 0.5 ? 0 : quiet < 3 ? 0.12 : 0.5)) {
      since = 0;
      const { W: w, H: h, top, ground } = env;
      measure(env);
      if (Math.abs(env.top - top) > 1 || Math.abs(env.ground - ground) > 1) quiet = 0;
      if (env.W !== w || env.H !== h) size();
      if (env.words) veil = veilOf(env, veil);
    }
    env.sky = env.sky == null ? env.skyTo || 0 : env.sky + ((env.skyTo || 0) - env.sky) * Math.min(1, dt * 1.6);
    for (let i = shares.length - 1; i >= 0; i--) if ((shares[i] -= dt) <= 0) { shares.splice(i, 1); run(look.share, false); }
    for (let i = 0; i < speed; i++) { current.step(dt); fx.step(dt); }
    days.step(dt);
    halving.step(dt);
    ctx.clearRect(0, 0, env.W, env.H);
    if (fin) {
      // over the celebration: the finale alone, until it has burnt out (20 s at most)
      fin.step(dt);
      finT += dt;
      fin.draw(ctx);
      if (finT > 20 || (finT > 4 && !fin.busy())) lower();
    } else {
      current.draw(ctx, veil && veil.on ? behind : null);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      days.draw(ctx);
      halving.draw(ctx);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      fx.draw(ctx);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (page && swags !== !!env.swag) { swags = !!env.swag; page.toggle('ls-swag', swags); }
  };
  const onVisible = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !stopped) { last = 0; raf = requestAnimationFrame(frame); }
  };
  // a phone's address bar coming and going resizes too: only a new width
  // (a turned phone, a resized window) starts the scene again
  const onResize = () => { const w = env.W; size(); if (Math.abs(env.W - w) > 40) current = make(env); };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('resize', onResize);
  raf = requestAnimationFrame(frame);
  return {
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      if (page && swags) page.remove('ls-swag');
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('resize', onResize);
    },
    setSpeed(v) { speed = steps(v); },
    react(kind, info = {}) {
      if (stopped) return;
      if (kind === 'share') {
        // a few at most, a moment apart, however many came in at once
        const n = clamp(Math.round(Number(info.n) || 1), 1, 4);
        for (let i = 0; i < n && shares.length < 8; i++) shares.push(i * 0.45 + rnd(0, 0.2));
      } else if (kind === 'best') run(look.best, true);
      else if (kind === 'height') env.height = Number(info.height) || env.height || 0;
    },
    celebrate(on) {
      if (stopped) return;
      if (on && !fin) {
        fin = finaleScene(env, holiday.decor);
        finT = 0;
        if (canvas.style) canvas.style.zIndex = '10000';     // over the block-found screen (9999), never catching a tap
      } else if (!on && fin) lower();
    },
  };
}
