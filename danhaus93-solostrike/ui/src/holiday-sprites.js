// The Holidays theme's painted art: sprite sheets in public/holiday/, laid
// out in holiday-sheets.js. A sheet starts loading the first time something
// asks for it. Until it has loaded, or if it can't, every paint function
// below draws nothing and returns false, and the caller draws its own drawn
// version instead (holiday-decor.js, holiday-art.js).
import { SHEETS } from './holiday-sheets.js';

const TAU = Math.PI * 2;
const loaded = {};

function sheet(name) {
  if (typeof Image !== 'function' || !SHEETS[name]) return null;
  let sp = loaded[name];
  if (!sp) {
    const img = new Image();
    sp = loaded[name] = { img, ready: false };
    img.decoding = 'async';
    img.onload = () => { sp.ready = img.naturalWidth > 0; };
    img.src = `/holiday/${name}.webp?v=${SHEETS[name].v}`;
  }
  return sp.ready ? sp : null;
}

// Start loading a scene's sheets as soon as it opens
export function preload(names) {
  for (const n of names) sheet(n);
}

// cell r of a sheet with its top left at (x, y), k times its size
function cell(ctx, sp, r, x, y, k) {
  ctx.drawImage(sp.img, r[0], r[1], r[2], r[3], x, y, r[2] * k, r[3] * k);
}

// Piece i of a sheet, scaled so its `by` side is `size`, placed with the
// point (ax, ay) of it (fractions of its width and height) on the origin
function piece(ctx, name, i, size, ax = 0.5, ay = 0.5) {
  const sp = sheet(name);
  if (!sp) return false;
  const m = SHEETS[name];
  const r = m.r[((i % m.r.length) + m.r.length) % m.r.length];
  const k = size / m.n;
  cell(ctx, sp, r, -r[2] * k * ax, -r[3] * k * ay, k);
  return true;
}

const pickOf = (name, seed) => Math.floor((((seed % 1) + 1) % 1) * SHEETS[name].r.length);

// ── falling and piling pieces ─────────────────────────────────────────────
// s is the size the drawn version uses; seed (0..1) picks which picture

export function paintFlake(ctx, s, seed) {
  return piece(ctx, 'flakes', pickOf('flakes', seed), s * 1.2);
}

// turn: the leaf tumbling, 1 face on, 0 edge on, -1 its back
export function paintLeaf(ctx, s, seed, turn = 1) {
  if (!sheet('leaves')) return false;
  ctx.save();
  ctx.scale(Math.max(0.14, Math.abs(turn)) * (turn < 0 ? -1 : 1), 1);
  piece(ctx, 'leaves', pickOf('leaves', seed), s * 1.15);
  ctx.restore();
  return true;
}

// upright, small end up, like the drawn egg (the pictures lie on their side, the small end at the left). Gavin: "Should
// the easter eggs falling be pointed the other direction? Small end up?" (3.9.55)
export function paintEgg(ctx, s, seed) {
  if (!sheet('eggs')) return false;
  ctx.save();
  ctx.rotate(Math.PI / 2);
  piece(ctx, 'eggs', pickOf('eggs', seed), s);
  ctx.restore();
  return true;
}

// ── props ────────────────────────────────────────────────────────────────

// Christmas bulb i, hanging from the origin, h tall with its socket
export function paintBulb(ctx, i, h) {
  return piece(ctx, 'bulbs', i, h, 0.5, 0);
}

// jack-o'-lantern i standing on the origin, w wide
export function paintPumpkin(ctx, i, w) {
  return piece(ctx, 'pumpkins', i, w, 0.5, 1);
}

// one of the Hunt's small things (3.9.37: holiday-hunt.js, HUNT_BITS), the same way
export function paintBit(ctx, i, s) {
  return piece(ctx, 'huntbits', i, s);
}

// present i from the pile under the Christmas tree, centred on the origin,
// s along its longer side (3.9.25: what the Hunt card's pickaxe strikes)
export function paintPresent(ctx, i, s) {
  return piece(ctx, 'presents', i, s);
}

// flower i standing on the origin, h tall, swaying from its stem's foot
export function paintFlower(ctx, i, h, sway) {
  if (!sheet('flowers')) return false;
  ctx.save();
  ctx.rotate(sway);
  piece(ctx, 'flowers', i, h, 0.5, 1);
  ctx.restore();
  return true;
}

// a bat w wide, wings up while flap > 0 and down after
export function paintBat(ctx, w, flap) {
  return piece(ctx, 'bat', flap > 0 ? 0 : 1, w);
}

// the spider hanging by its thread from the origin, w wide with its moonlight
export function paintSpider(ctx, w) {
  return piece(ctx, 'spider', 0, w, 0.5, 0.16);
}

// ── the worldwide holidays (3.9.11) ─────────────────────────────────────
// a picture picked by seed, only once its sheet has loaded
function pieceOf(ctx, name, seed, size, ax, ay) {
  if (!sheet(name)) return false;
  return piece(ctx, name, pickOf(name, seed), size, ax, ay);
}
// Lunar New Year: lantern i hanging from the origin, h tall with its tassel
export function paintLantern(ctx, i, h) {
  return piece(ctx, 'lanterns', i, h, 0.5, 0);
}
// a red envelope, falling
export function paintEnvelope(ctx, s, seed) {
  return pieceOf(ctx, 'envelopes', seed, s);
}
// a gold coin with a square hole; flip: 1 face on, 0 edge on
export function paintHoleCoin(ctx, s, flip) {
  if (!sheet('holecoins')) return false;
  ctx.save();
  ctx.scale(Math.max(0.15, Math.abs(flip)), 1);
  piece(ctx, 'holecoins', 0, s);
  ctx.restore();
  return true;
}
// Bitcoin Pizza Day: a slice, falling
export function paintSlice(ctx, s, seed) {
  return pieceOf(ctx, 'slices', seed, s);
}
// Diwali: diya i standing on the origin, w wide; rangoli i centred, w across
export function paintDiya(ctx, i, w) {
  return piece(ctx, 'diyas', i, w, 0.5, 1);
}
export function paintRangoli(ctx, i, w) {
  return piece(ctx, 'rangoli', i, w);
}
// Día de Muertos: papel picado flag i hanging from the origin, h tall; a
// marigold, falling; candle i standing on the origin, h tall; sugar skull i
// standing on the origin, w wide
export function paintPicado(ctx, i, h) {
  return piece(ctx, 'picado', i, h, 0.5, 0);
}
export function paintMarigold(ctx, s, seed) {
  return pieceOf(ctx, 'marigolds', seed, s);
}
export function paintCandle(ctx, i, h) {
  return piece(ctx, 'candles', i, h, 0.5, 1);
}
export function paintSkull(ctx, i, w) {
  return piece(ctx, 'skulls', i, w, 0.5, 1);
}

// ── the rest of the year, painted (3.9.12) ───────────────────────────────
// whether a sheet has loaded (the decorations rebuild what they cached without it)
export function painted(name) {
  return !!sheet(name);
}
// Valentine's hearts, St. Patrick's shamrocks, Memorial Day's poppies and the
// tropical flowers, falling; seed picks which
export function paintHeart(ctx, s, seed) {
  return pieceOf(ctx, 'hearts', seed, s * 1.15);
}
export function paintShamrock(ctx, s, seed) {
  return pieceOf(ctx, 'shamrocks', seed, s * 1.1);
}
// a gold coin turning: flip 1 face on, 0 edge on (its own picture)
export function paintCoin(ctx, s, flip) {
  if (!sheet('coins')) return false;
  const f = Math.abs(flip);
  if (f < 0.22) return piece(ctx, 'coins', 3, s);
  ctx.save();
  ctx.scale(f, 1);
  piece(ctx, 'coins', 0, s);
  ctx.restore();
  return true;
}
// the open poppies and a loose petal (not the ones on stems)
const POPPIES_FALLING = [0, 1, 4, 0, 1, 4, 7];
export function paintPoppy(ctx, s, seed) {
  if (!sheet('poppies')) return false;
  return piece(ctx, 'poppies', POPPIES_FALLING[Math.floor((((seed % 1) + 1) % 1) * POPPIES_FALLING.length)], s * 1.1);
}
export function paintHibiscus(ctx, s, seed) {
  return pieceOf(ctx, 'hibiscus', seed, s * 1.1);
}
// palm tree i (0 leans left, 1 right) standing on the origin, h tall, its
// trunk's foot at the origin
const PALM_FOOT = [0.39, 0.6];
export function paintPalm(ctx, i, h) {
  return piece(ctx, 'palms', i, h, PALM_FOOT[i % 2], 1);
}
// the beach ball, d across; starfish i and shell i lying on the origin, w wide
export function paintBall(ctx, d) {
  return piece(ctx, 'ball', 0, d);
}
export function paintStarfish(ctx, i, w) {
  return piece(ctx, 'starfish', i, w, 0.5, 1);
}
export function paintShell(ctx, i, w) {
  return piece(ctx, 'shells', i, w, 0.5, 1);
}
// a gull w wide, flying right, wings up while flap > 0
export function paintGull(ctx, w, flap) {
  return piece(ctx, 'gull', flap > 0 ? 0 : 1, w);
}
// the red bow on a garland's hook, w wide, its knot on the origin
export function paintBow(ctx, w) {
  return piece(ctx, 'bow', 0, w, 0.5, 0.3);
}

// ── 3.9.18 ───────────────────────────────────────────────────────────────
// July 4th: the bunting fan on the bunting's hook, w wide, its top on the origin
export function paintFan(ctx, w) {
  return piece(ctx, 'fan', 0, w, 0.5, 0.06);
}
// the bald eagle, w wide, flying right: wings up while flap > 0
export function paintEagle(ctx, w, flap) {
  return piece(ctx, 'eagle', flap > 0 ? 0 : 1, w);
}
// New Year's disco ball, h tall, hanging from the origin by its loop
export function paintDiscoBall(ctx, h) {
  return piece(ctx, 'discoball', 0, h, 0.5, 0);
}
// Bitcoin Pizza Day: now and then a whole pizza falls with the slices
export function paintPizza(ctx, s) {
  return piece(ctx, 'pizzabox', 1, s);
}

// ── 3.9.23: the Mid-Autumn Festival ──────────────────────────────────────
// the full moon, d across, centred on the origin
export function paintJadeMoon(ctx, d) {
  return piece(ctx, 'jademoon', 0, d);
}
// a mooncake, s across; seed picks which (one is cut open)
export function paintMooncake(ctx, s, seed) {
  return pieceOf(ctx, 'mooncakes', seed, s);
}
// the rabbit lantern on its stick, h tall, standing on the origin
export function paintRabbitLantern(ctx, h) {
  return piece(ctx, 'rabbitlantern', 0, h, 0.5, 1);
}
// a sprig of osmanthus, w across, its stem's foot on the origin
export function paintOsmanthus(ctx, w) {
  return piece(ctx, 'osmanthus', 0, w, 0.22, 1);
}
// Christmas: the snowman's balls, d across, centred on the origin: 0 the big
// one, 1 the middle, 2 the small, 3 his head (with his face), 4 his middle
// (with its buttons)
export function paintSnowball(ctx, i, d) {
  return piece(ctx, 'snowballs', i, d);
}
// and his things, size on their longer side, (ax, ay) of each on the origin:
// 0 the hat, 1 the scarf, 2 the carrot, 3 his left arm, 4 his right arm,
// 5 the puddle he melts into, with his hat, scarf and nose in it
export function paintSnowPart(ctx, i, size, ax = 0.5, ay = 0.5) {
  return piece(ctx, 'snowparts', i, size, ax, ay);
}
// Diwali's marigold string, w wide, hanging from the origin at its middle
export function paintToran(ctx, w) {
  return piece(ctx, 'toran', 0, w, 0.5, 0.08);
}
// A garland picture straightened: its swag between the shoulders (the tails
// hang lower and are left out), cut column by column along its own middle line
// into a straight band, T px high. The Christmas garland, and since 3.9.18 July
// 4th's bunting and New Year's tinsel. Built once per size; null until the
// picture has loaded, or where a canvas can't be read back.
const bands = new Map();
export function garlandBand(T, dpr = 1, name = 'garland') {
  const sp = sheet(name);
  if (!sp || typeof document === 'undefined') return null;
  const key = name + ':' + T + 'x' + dpr;
  if (bands.has(key)) return bands.get(key);
  let band = null;
  try {
    const r = SHEETS[name].r[0], W = r[2], H = r[3];
    const src = document.createElement('canvas');
    src.width = W;
    src.height = H;
    const g = src.getContext('2d');
    g.drawImage(sp.img, r[0], r[1], W, H, 0, 0, W, H);
    const a = g.getImageData(0, 0, W, H).data;
    const top = new Array(W).fill(-1), bot = new Array(W).fill(-1);
    for (let x = 0; x < W; x++) {
      for (let y = 0; y < H; y++) {
        if (a[(y * W + x) * 4 + 3] > 96) { if (top[x] < 0) top[x] = y; bot[x] = y; }
      }
    }
    const th = top.map((t, x) => (t < 0 ? 0 : bot[x] - t));
    const mid = th.slice(Math.floor(W * 0.4), Math.ceil(W * 0.6)).filter((v) => v > 0).sort((p, q) => p - q);
    const thick = mid[mid.length >> 1] || 1;
    let x0 = W >> 1, x1 = W >> 1;
    while (x0 > 0 && th[x0 - 1] > 0 && th[x0 - 1] < thick * 1.35) x0--;
    while (x1 < W - 1 && th[x1 + 1] > 0 && th[x1 + 1] < thick * 1.35) x1++;
    const half = Math.min(H / 2, thick * 0.55);
    const k = (T * dpr) / (half * 2);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round((x1 - x0 + 1) * k));
    out.height = Math.max(1, Math.round(T * dpr));
    const o = out.getContext('2d');
    for (let x = x0; x <= x1; x++) {
      let sum = 0, n = 0;
      for (let d = -8; d <= 8; d++) {
        const xx = x + d;
        if (xx >= x0 && xx <= x1) { sum += (top[xx] + bot[xx]) / 2; n++; }
      }
      const sy = clampTo(sum / n - half, 0, H - half * 2);
      o.drawImage(src, x, sy, 1, half * 2, (x - x0) * k, 0, k + 0.6, out.height);
    }
    band = { canvas: out, len: out.width / dpr, T };
  } catch (e) {
    band = null;
  }
  bands.set(key, band);
  return band;
}
function clampTo(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// ── visitors: (ctx, s, t) like the drawn ones, facing right ──────────────

function shadow(ctx, rx) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 0.5, rx, Math.max(1.2, rx * 0.09), 0, 0, TAU);
  ctx.fill();
}

// 3.9.20: a walker that walks. Its rig (holiday-sheets.js, name + 'rig'): the
// body, and the legs cut out below the crotch, each with its hip, length and
// angle. The legs of a pair scissor past each other from the hips, `rate` steps
// a second: the one going back stays on the ground and carries the body, the
// one coming forward lifts its foot (shorter, as if bending at the knee), and
// the body rises a little as they pass. The near leg stays in front of the far
// one all the way round: for a walker facing right, the one trailing in its
// picture ("The opposite is passing in front of the other leg"). The lion
// dance's two dancers step a little apart. Standing on the origin, h tall.
function rigWalker(ctx, name, h, t, rate, shadowW) {
  const sp = sheet(name + 'rig');
  if (!sp) return false;
  const m = SHEETS[name + 'rig'], body = m.r[0], k = h / m.n;
  const legs = m.rig, phi = t * rate * Math.PI;
  const pose = [];
  let low = -Infinity;
  for (let i = 0; i < legs.length; i++) {
    const p0 = i - (i % 2), mate = legs[p0 + 1] ? [legs[p0], legs[p0 + 1]] : [legs[p0]];
    // a pair swings the same way each, as far as its two legs lean on average
    const amp = Math.min(0.55, Math.max(0.3, mate.reduce((n, l) => n + Math.abs(l[5]), 0) / mate.length));
    const lag = legs.length > 2 && i < 2 ? 0.7 : 0;
    const s = legs[i][7];
    const a = s * amp * Math.cos(phi - lag);
    // coming forward (its angle falling): the foot off the ground, most at mid-swing
    const bend = 0.16 * Math.max(0, s * Math.sin(phi - lag));
    pose.push([a, bend]);
    low = Math.max(low, legs[i][4] + legs[i][6] * (1 - bend) * Math.cos(a));
  }
  shadow(ctx, body[2] * k * shadowW);
  ctx.save();
  ctx.scale(k, k);
  ctx.translate(-body[2] / 2, -low);
  // far legs first (s = -1: forward in the picture), the near ones over them
  const order = legs.map((l, i) => i).sort((x, y) => (legs[x][7] - legs[y][7]) || (x - y));
  for (const i of order) {
    const [c, ox, oy, px, py, th] = legs[i], r = m.r[c];
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(pose[i][0] - th);
    ctx.scale(1, 1 - pose[i][1]);
    cell(ctx, sp, r, ox - px, oy - py, 1);
    ctx.restore();
  }
  cell(ctx, sp, body, 0, 0, 1);
  ctx.restore();
  return true;
}

// a two-frame walker, standing on the origin, h tall, `rate` steps a second
// (until its rig has loaded)
function walker(ctx, name, h, t, rate, shadowW) {
  if (rigWalker(ctx, name, h, t, rate, shadowW)) return true;
  const sp = sheet(name);
  if (!sp) return false;
  const m = SHEETS[name], step = t * rate, r = m.r[Math.floor(step) % 2], k = h / m.n;
  shadow(ctx, r[2] * k * shadowW);
  cell(ctx, sp, r, -r[2] * k / 2, -r[3] * k - Math.abs(Math.sin(step * Math.PI)) * h * 0.012, k);
  return true;
}

export function paintTurkey(ctx, s, t) {
  return walker(ctx, 'turkey', s * 1.12, t, 3.4, 0.34);
}

export function paintLeprechaun(ctx, s, t) {
  return walker(ctx, 'leprechaun', s * 1.08, t, 2.8, 0.3);
}
// 3.9.55: one that hops (Gavin: "the bunny dont look like hes hopping!"). From the same rig as a walker, but both its legs go
// together: it crouches, pushes off with them stretched out behind, sails through the air, and lands on them again, a little
// squashed. It gets ahead only in the air: `reach` is how far one hop goes, `per` how long it takes, for whoever moves it along
// (holiday-decor.js, visitor) at reach / per. Standing on the origin, h tall.
function hopper(ctx, name, h, t, per, reach) {
  const sp = sheet(name + 'rig'); if (!sp) return walker(ctx, name, h, t, 3, 0.3);
  const m = SHEETS[name + 'rig'], body = m.r[0], k = h / m.n, legs = m.rig, p = (t / per) % 1, DOWN = 0.3, air = p >= DOWN, q = air ? (p - DOWN) / (1 - DOWN) : p / DOWN, io = q * q * (3 - 2 * q);
  const lift = air ? 4 * q * (1 - q) * 0.42 : 0, crouch = air ? 0 : Math.sin(q * Math.PI), long = air ? Math.sin(q * Math.PI) : 0;
  const swing = air ? 0.75 - 1.3 * io : -0.55 + 1.3 * io, fold = air ? 0.24 * Math.sin(q * Math.PI) : 0.42 * crouch, tilt = air ? -0.2 + 0.36 * io : 0.16 - 0.36 * io;
  ctx.translate(reach * ((air ? q : 0) - p), 0); ctx.save(); ctx.scale(1 - lift * 1.1, 1); shadow(ctx, body[2] * k * 0.32); ctx.restore();
  const hip = legs.reduce((n, l) => n + l[4], 0) / legs.length, len = legs.reduce((n, l) => n + l[6], 0) / legs.length, low = hip + len * (1 - fold) * Math.cos(swing * 0.6);
  ctx.save(); ctx.translate(0, -lift * h); ctx.scale(k * (1 + 0.09 * crouch - 0.04 * long), k * (1 - 0.13 * crouch + 0.05 * long)); ctx.translate(0, -low); ctx.translate(0, hip); ctx.rotate(tilt); ctx.translate(-body[2] / 2, -hip);
  for (const [c, ox, oy, px, py, th, , side] of [...legs].sort((a, b) => a[7] - b[7])) { ctx.save(); ctx.translate(px, py); ctx.rotate(swing + side * 0.07 - th); ctx.scale(1, 1 - fold); cell(ctx, sp, m.r[c], ox - px, oy - py, 1); ctx.restore(); }
  cell(ctx, sp, body, 0, 0, 1); ctx.restore(); return true;
}
// the Easter Bunny with his basket (3.9.12)
export const BUNNY = { speed: 60, hop: 0.66 };
export function paintBunny(ctx, s, t) {
  return hopper(ctx, 'bunny', s * 1.1, t, BUNNY.hop, BUNNY.speed * BUNNY.hop);
}
// the lion dance and the pizza delivery guy (3.9.11)
export function paintLion(ctx, s, t) {
  return walker(ctx, 'lion', s * 1.1, t, 2.6, 0.36);
}
export function paintPizzaGuy(ctx, s, t) {
  return walker(ctx, 'pizzaguy', s * 1.08, t, 2.8, 0.3);
}

// the witch on her broom, centred on the origin, her cape flapping
export function paintWitch(ctx, s, t) {
  const sp = sheet('witch');
  if (!sp) return false;
  const m = SHEETS.witch, r = m.r[Math.floor(t * 3) % 2], k = (s * 1.25) / m.n;
  cell(ctx, sp, r, -r[2] * k / 2, -r[3] * k / 2, k);
  return true;
}

// a trail of twinkling stardust behind the sleigh, ending at (x, y)
function stardust(ctx, x, y, s, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 12; i++) {
    const px = x - i * s * 0.11, py = y + Math.sin(t * 5 + i * 0.9) * s * 0.04 + i * s * 0.012;
    const a = (1 - i / 12) * (0.5 + 0.5 * Math.sin(t * 9 + i * 2.3));
    const r = s * (0.025 + (i % 3) * 0.012);
    ctx.globalAlpha = a * 0.7;
    ctx.fillStyle = 'rgba(255,214,90,0.55)';
    ctx.beginPath();
    ctx.arc(px, py, r * 1.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FFF6D8';
    ctx.beginPath();
    ctx.moveTo(px - r * 2.6, py);
    ctx.lineTo(px, py - r * 0.5);
    ctx.lineTo(px + r * 2.6, py);
    ctx.lineTo(px, py + r * 0.5);
    ctx.closePath();
    ctx.moveTo(px, py - r * 2.6);
    ctx.lineTo(px + r * 0.5, py);
    ctx.lineTo(px, py + r * 2.6);
    ctx.lineTo(px - r * 0.5, py);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Santa's sleigh centred on the origin, the team of four galloping ahead of
// it (to +x), each a little higher than the one behind, on traces from the
// reins to their harness
export function paintSleigh(ctx, s, t) {
  const sl = sheet('sleigh'), rd = sheet('reindeer');
  if (!sl || !rd) return false;
  const S = SHEETS.sleigh, R = SHEETS.reindeer;
  const ks = (s * 1.3) / S.n, kr = (s * 0.98) / R.n;
  const sw = S.r[0][2] * ks, sh = S.r[0][3] * ks;
  const sx = -sw / 2, sy = -sh / 2;
  const reins = S.reins.map(([x, y]) => [sx + x * ks, sy + y * ks]);
  const step = R.r[0][2] * kr * 0.8;
  const team = [0, 1, 2, 3].map((i) => {
    const g = t * 7 + (i % 2);
    const x = reins[0][0] + s * 0.06 + i * step;
    const y = reins[0][1] - R.hitch[1] * kr - i * s * 0.1 + Math.sin(g * Math.PI) * s * 0.02;
    return { f: Math.floor(g) % 2, x, y, hx: x + R.hitch[0] * kr, hy: y + R.hitch[1] * kr };
  });
  stardust(ctx, sx + sw * 0.08, sy + sh * 0.7, s, t);
  ctx.lineCap = 'round';
  for (const [w, color] of [[Math.max(1.4, s * 0.034), '#3C2412'], [Math.max(0.7, s * 0.016), '#B27A3E']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    reins.forEach(([x, y], j) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (const r of team) ctx.lineTo(r.hx, r.hy + (j ? 1.5 : -0.5));
      ctx.stroke();
    });
  }
  for (let i = team.length - 1; i >= 0; i--) cell(ctx, rd, R.r[team[i].f], team[i].x, team[i].y, kr);
  cell(ctx, sl, S.r[Math.floor(t * 1.7) % 2], sx, sy, ks);
  return true;
}
