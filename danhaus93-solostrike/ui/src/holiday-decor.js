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
         paintWitch, paintTurkey, paintSleigh, paintLeprechaun } from './holiday-sprites.js';


const TAU = Math.PI * 2;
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

// Christmas lights: a wire along the bottom of the ticker, bulbs twinkling,
// now and then chasing in turn. A painted bulb, socket and all, is BULB_H tall.
const BULB_H = 12.5;
function lights(env, colors) {
  let t = 0;
  // the pictures are these six bulbs, in this order
  const painted = colors.length === 6;
  return {
    step(dt) { t += dt; },
    draw(ctx) {
      drawString(ctx, env, '#0f2a16', 1.6);
      const gap = 22;
      const chase = Math.floor(t / 7) % 3 === 2;
      for (let i = 0, x = gap / 2; x < env.W; i++, x += gap) {
        const y = sagY(env, x) + 0.5;
        const c = colors[i % colors.length];
        const tw = chase ? (Math.floor(t * 4) % 3 === i % 3 ? 1 : 0.25) : 0.6 + 0.4 * Math.sin(t * 2.1 + i * 1.9);
        if (painted) {
          glow(ctx, x, y + 8.5, 13, c, 0.8 * tw);
          ctx.globalAlpha = 0.72 + 0.28 * tw;
          ctx.save();
          ctx.translate(x, y - 0.5);
          const done = paintBulb(ctx, i % 6, BULB_H);
          ctx.restore();
          if (done) continue;
        }
        glow(ctx, x, y + 6, 12, c, 0.75 * tw);
        ctx.globalAlpha = 0.55 + 0.45 * tw;
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.ellipse(x, y + 6, 3, 4.3, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath();
        ctx.ellipse(x - 0.9, y + 4.8, 0.8, 1.4, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#1c3322';
        ctx.fillRect(x - 2, y, 4, 2.8);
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
          heart(ctx, 11);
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
    p.y = anywhere ? rnd(env.top, env.ground) : (cfg.rise ? env.ground + pad : env.top - pad);
    return p;
  };
  const n = Math.round(clamp((env.W * env.H) / cfg.area, cfg.min, cfg.max));
  const ps = Array.from({ length: n }, () => make(true));
  return {
    step(dt) {
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        p.phase += p.freq * dt;
        p.y += p.vy * dt;
        p.x += Math.cos(p.phase) * p.amp * dt;
        p.rot += p.vrot * dt;
        const pad = p.s + 24;
        const floor = env.ground - (cfg.floor ? cfg.floor(p.x) : 0);
        if (!cfg.rise && cfg.onLand && p.y >= floor - p.s * 0.3) { cfg.onLand(p); ps[i] = make(false); continue; }
        if (p.y > env.ground + pad || p.y < env.top - pad * 2 || p.x < -pad * 2 || p.x > env.W + pad * 2) ps[i] = make(false);
      }
    },
    draw(ctx) {
      for (const p of ps) {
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

// Snow piling up along the bottom; once it's deep it melts away and starts again
function snowPile(env, max = 44) {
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
    add, level,
    rest(p) { rest.push({ x: p.x, s: Math.min(p.s, 7.5), color: p.color, seed: p.extra, life: 1, tw: rnd(0, TAU) }); if (rest.length > 280) rest.shift(); },
    resting: () => rest.length,
    depth: () => cols.reduce((m, v) => Math.max(m, v), 0),
    step(dt) {
      ensure();
      for (const f of rest) { f.life -= dt * (melting ? 0.6 : 1 / 26); f.tw += dt * 3; }
      if (rest.length && rest[0].life <= 0) rest = rest.filter((f) => f.life > 0);
      const k = Math.min(0.45, 0.9 * dt);
      for (let i = 1; i < cols.length - 1; i++) cols[i] += (cols[i - 1] + cols[i + 1] - 2 * cols[i]) * k * 0.5;
      let mx = 0;
      for (const v of cols) if (v > mx) mx = v;
      if (!melting && mx > max) melting = true;
      if (melting) {
        const f = Math.exp(-dt * 0.5);   // about six seconds to melt
        for (let i = 0; i < cols.length; i++) cols[i] *= f;
        if (mx < 2.5) melting = false;
      }
    },
    draw(ctx) {
      const g = env.ground;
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
function fireworks(env, colors) {
  const rockets = [], sparks = [];
  const scale = clamp(Math.min(env.W, env.H) / 600, 0.9, 1.4);
  let wait = 0.25;
  const advance = (s, dt) => {
    s.px = s.x; s.py = s.y;
    const drag = Math.exp(-1.5 * dt);
    s.vx *= drag; s.vy = s.vy * drag + 60 * scale * dt;
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.life -= dt;
  };
  const burst = (x, y, age = 0) => {
    const c1 = pick(colors), c2 = Math.random() < 0.5 ? c1 : pick(colors);
    const n = Math.round(rnd(52, 72));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd(-0.05, 0.05);
      const v = rnd(95, 205) * scale;
      const life = rnd(1.1, 1.8);
      const s = { x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color: i % 2 ? c1 : c2 };
      for (let t = 0; t < age; t += 0.03) advance(s, 0.03);
      sparks.push(s);
    }
  };
  const top = () => env.top + 20;
  burst(rnd(env.W * 0.2, env.W * 0.45), rnd(top(), env.top + env.H * 0.3), 0.35);
  burst(rnd(env.W * 0.55, env.W * 0.85), rnd(top(), env.top + env.H * 0.35), 0.8);
  return {
    step(dt) {
      wait -= dt;
      if (wait <= 0 && rockets.length + sparks.length / 50 < 4) {
        rockets.push({ x: rnd(env.W * 0.15, env.W * 0.85), y: env.ground, vy: -rnd(300, 420) * scale,
                       stop: rnd(top(), env.top + env.H * 0.4), color: pick(colors) });
        wait = rnd(0.9, 1.9);
      }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.y += r.vy * dt;
        if (r.y <= r.stop) { burst(r.x, r.y); rockets.splice(i, 1); }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        advance(sparks[i], dt);
        if (sparks[i].life <= 0) sparks.splice(i, 1);
      }
    },
    draw(ctx) {
      ctx.lineCap = 'round';
      const prev = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      for (const r of rockets) {
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x, r.y + 22);
        ctx.stroke();
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 1.8, 0, TAU);
        ctx.fill();
      }
      for (const s of sparks) {
        const a = Math.max(0, s.life / s.max);
        ctx.globalAlpha = a * 0.85;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 1.4 + a * 1.6;
        ctx.beginPath();
        ctx.moveTo(s.px - (s.x - s.px) * 2, s.py - (s.y - s.py) * 2);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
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
function visitor(env, { every, speed, ground, draw, size, firstIn = 2.5, yBand = [0.12, 0.3], lead = 1.2 }) {
  let v = null, wait = firstIn;
  const start = () => {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const s = size();
    v = { dir, s, x: dir > 0 ? -s * lead : env.W + s * lead, t: 0,
          y: ground ? 0 : env.top + (env.ground - env.top) * rnd(yBand[0], yBand[1]) };
  };
  return {
    visible: () => !!v,
    place(x) { start(); v.x = x; },
    step(dt) {
      if (!v) { wait -= dt; if (wait <= 0) start(); return; }
      v.t += dt;
      v.x += v.dir * speed * dt;
      if ((v.dir > 0 && v.x > env.W + v.s * lead) || (v.dir < 0 && v.x < -v.s * lead)) { v = null; wait = rnd(every[0], every[1]); }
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
      const done = paintSpider(ctx, 30);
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

function bats(env, colors) {
  const [fill, rim] = colors;
  const n = Math.round(clamp((env.W * env.H) / 45000, 5, 12));
  const make = (anywhere) => {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const s = rnd(22, 38);
    return { dir, s, speed: rnd(45, 95), y0: rnd(env.top + 20, env.top + (env.ground - env.top) * 0.62), bob: rnd(8, 22),
             bobF: rnd(0.8, 1.6), flapF: rnd(6, 10), phase: rnd(0, TAU), alpha: rnd(0.7, 0.9),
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
      const r = 13, h = Math.abs(Math.sin(ball.phase)) * 46;
      const bx = ball.x, by = env.ground - 18 - r - h;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(ball.x / r);
      ctx.globalAlpha = 1;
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
    step(dt) { t += dt; },
    draw(ctx) {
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

// ── the scenes ─────────────────────────────────────────────────────────────
function scene(...layers) {
  return {
    layers,
    step(dt) { for (const l of layers) l.step(dt); },
    draw(ctx) { for (const l of layers) { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; l.draw(ctx); } },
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
    return scene(
      garland(env, 'streamers', ['#FFD447', '#E6E9F0', '#FF7AC8', '#7AB8FF']),
      fireworks(env, env.colors),
      drifting(env, { area: 9000, min: 18, max: 80, size: [6, 10], speed: [30, 60], sway: [10, 30], spin: 3, alpha: [0.75, 0.95],
                      shape: confettiShape, floor: pile.level, onLand: (p) => pile.add(p) }),
      pile,
    );
  },
  valentines(env) {
    return scene(
      garland(env, 'hearts', ['#FF2E57', '#FFFFFF', '#FF6FB5']),
      drifting(env, { area: 16000, min: 10, max: 44, size: [11, 22], speed: [16, 38], sway: [8, 20], rise: true, upright: true,
                      spin: 0.4, alpha: [0.4, 0.7], shape: (ctx, p) => { ctx.fillStyle = p.color; heart(ctx, p.s); } }),
      drifting(env, { area: 30000, min: 6, max: 24, size: [5, 8], speed: [6, 14], sway: [4, 10], rise: true, colors: ['#FFFFFF', '#FFC2DC'],
                      spin: 1, alpha: [0.3, 0.8], shape: (ctx, p) => { ctx.fillStyle = p.color; star(ctx, p.s / 2, 4, 0.35); } }),
    );
  },
  stpatricks(env) {
    const pile = heap(env, { max: 38, most: 420, bump: 0.34, spread: 0.8, draw: (ctx, it) => shamrock(ctx, it.s, it.color) });
    // a coin lands flat: seen from the side, a gold sliver
    const coinDown = (ctx, it) => { ctx.rotate(-it.rot + Math.PI / 2 + (it.extra - 0.5) * 0.5); goldCoin(ctx, it.s, 0.42); };
    return scene(
      rainbowGold(env),
      drifting(env, { area: 20000, min: 9, max: 34, size: [12, 20], speed: [18, 40], sway: [10, 24],
                      spin: 0.8, alpha: [0.45, 0.75], colors: env.colors.filter((c) => c !== '#FFD700'), shape: (ctx, p) => shamrock(ctx, p.s, p.color),
                      floor: pile.level, onLand: (p) => pile.add(p) }),
      drifting(env, { area: 70000, min: 3, max: 12, size: [10, 14], speed: [40, 70], sway: [4, 10],
                      spin: 0, alpha: [0.85, 1], shape: (ctx, p) => goldCoin(ctx, p.s, Math.cos(p.phase * 4)),
                      floor: pile.level, onLand: (p) => pile.add(p, coinDown) }),
      pile,
      visitor(env, { every: [18, 30], speed: 38, ground: true, size: () => rnd(50, 56), firstIn: 1.5,
                     draw: (ctx, s, t) => paintLeprechaun(ctx, s, t) || leprechaun(ctx, s, t) }),
    );
  },
  easter(env) {
    const pile = heap(env, { max: 40, most: 240, bump: 0.42, spread: 0.6, draw: (ctx, it) => paintEgg(ctx, it.s, it.extra) || egg(ctx, it.s, it.color),
                             lie: (p) => (p.extra < 0.5 ? 1 : -1) * (Math.PI / 2 + rnd(-0.35, 0.35)) });
    return scene(
      drifting(env, { area: 22000, min: 8, max: 30, size: [15, 24], speed: [16, 34], sway: [8, 18], upright: true,
                      spin: 0.5, alpha: [0.8, 0.95], shape: (ctx, p) => paintEgg(ctx, p.s, p.extra) || egg(ctx, p.s, p.color),
                      floor: pile.level, onLand: (p) => pile.add(p) }),
      pile,
      flowers(env, env.colors),
      visitor(env, { every: [16, 26], speed: 70, ground: true, size: () => rnd(30, 38), draw: bunny, firstIn: 1.5 }),
    );
  },
  memorial(env) {
    const poppies = heap(env, { max: 36, most: 340, bump: 0.4, spread: 0.8, draw: (ctx, it) => poppy(ctx, it.s, it.color, it.extra < 0.55) });
    return scene(
      garland(env, 'pennants', ['#E0283F', '#FFFFFF', '#2F5BD3']),
      drifting(env, { area: 22000, min: 9, max: 32, size: [13, 22], speed: [14, 30], sway: [10, 24], colors: ['#E0283F', '#C81E33', '#B91C1C'],
                      spin: 1.0, alpha: [0.55, 0.85], shape: (ctx, p) => poppy(ctx, p.s, p.color, p.extra < 0.55),
                      floor: poppies.level, onLand: (p) => poppies.add(p) }),
      poppies,
      drifting(env, { area: 40000, min: 5, max: 18, size: [5, 9], speed: [8, 16], sway: [4, 10], colors: ['#FFFFFF'],
                      spin: 0.6, alpha: [0.35, 0.7], shape: (ctx, p) => { ctx.fillStyle = p.color; star(ctx, p.s / 2); } }),
    );
  },
  july4(env) {
    const stars = heap(env, { max: 34, most: 800, bump: 0.9, spread: 0.8, draw: (ctx, it) => { ctx.fillStyle = it.color; star(ctx, it.s / 2); } });
    return scene(
      garland(env, 'pennants', ['#FF3341', '#FFFFFF', '#3B7BFF']),
      fireworks(env, env.colors),
      drifting(env, { area: 26000, min: 8, max: 30, size: [6, 11], speed: [26, 50], sway: [8, 20], colors: ['#FF3341', '#FFFFFF', '#3B7BFF'],
                      spin: 2, alpha: [0.6, 0.9], shape: (ctx, p) => { ctx.fillStyle = p.color; star(ctx, p.s / 2); },
                      floor: stars.level, onLand: (p) => stars.add(p) }),
      stars,
    );
  },
  laborday(env) {
    return scene(cautionTape(env), strikes(env, env.colors));
  },
  halloween(env) {
    return scene(
      bats(env, env.colors),
      spider(env),
      pumpkins(env),
      visitor(env, { every: [22, 36], speed: 95, ground: false, size: () => rnd(44, 56), firstIn: 3, yBand: [0.1, 0.24],
                     draw: (ctx, s, t) => paintWitch(ctx, s, t) || witch(ctx, s, t) }),
    );
  },
  thanksgiving(env) {
    // landed leaves lie on their sides, any which way, on top of the ones before
    const pile = heap(env, { max: 40, most: 340, bump: 0.32, spread: 0.85,
                             draw: (ctx, it) => paintLeaf(ctx, it.s * 0.9, it.extra) || leaf(ctx, it.s * 0.9, it.color, (it.extra * 7) % 1),
                             lie: (p) => (p.extra < 0.5 ? 1.25 : -1.25) + rnd(-0.5, 0.5) });
    return scene(
      drifting(env, { area: 20000, min: 9, max: 34, size: [13, 21], speed: [20, 44], sway: [18, 40],
                      spin: 1.5, alpha: [0.8, 0.95], floor: pile.level, onLand: (p) => pile.add(p),
                      // each leaf tumbles over as it falls, at its own pace
                      shape: (ctx, p) => {
                        const turn = Math.cos(p.phase * 1.6 + p.extra * TAU);
                        if (!paintLeaf(ctx, p.s, p.extra, turn)) leaf(ctx, p.s, p.color, (p.extra * 7) % 1, turn);
                      } }),
      pile,
      visitor(env, { every: [14, 24], speed: 42, ground: true, size: () => rnd(54, 62), firstIn: 1.2,
                     draw: (ctx, s, t) => paintTurkey(ctx, s, t) || turkeyArt(ctx, s, t) }),
    );
  },
  christmas(env) {
    const pile = snowPile(env);
    return scene(
      lights(env, env.lights || ['#FF3B3B', '#2BE36B', '#FFD54A', '#4DA6FF', '#FF8C1A', '#FFFFFF']),
      visitor(env, { every: [26, 40], speed: 85, ground: false, size: () => rnd(46, 52), firstIn: 2, yBand: [0.12, 0.24], lead: 4.5,
                     draw: (ctx, s, t) => paintSleigh(ctx, s, t) || santaSleigh(ctx, s, t) }),
      drifting(env, { area: 7000, min: 22, max: 110, size: [1.8, 4.8], big: [0.18, 8, 13], speed: [18, 52], sway: [10, 28],
                      spin: 0.4, alpha: [0.55, 0.95], colors: env.colors, shape: (ctx, p) => flakeArt(ctx, p.s, p.color, p.extra),
                      // each flake adds a little: about three minutes to a deep bank
                      floor: pile.level, onLand: (p) => { pile.add(p.x, Math.min(2, p.s * 0.37), p.s * 4); pile.rest(p); } }),
      pile,
    );
  },
  beach(env) {
    return scene(
      beach(env, env.colors),
      visitor(env, { every: [12, 22], speed: 60, ground: false, size: () => rnd(14, 20), draw: gulls, firstIn: 1, yBand: [0.08, 0.3] }),
    );
  },
  tropical(env) {
    const pile = heap(env, { max: 36, most: 280, bump: 0.38, spread: 0.85, draw: (ctx, it) => hibiscus(ctx, it.s, it.color) });
    return scene(
      palms(env),
      drifting(env, { area: 24000, min: 8, max: 28, size: [14, 22], speed: [14, 30], sway: [10, 26],
                      spin: 0.7, alpha: [0.6, 0.9], shape: (ctx, p) => hibiscus(ctx, p.s, p.color),
                      floor: pile.level, onLand: (p) => pile.add(p) }),
      pile,
    );
  },
  fireflies(env) {
    return scene(grass(env), fireflies(env, env.colors));
  },
};

// The painted pictures each scene uses (holiday-sprites.js)
const PAINTED = {
  christmas: ['bulbs', 'flakes', 'sleigh', 'reindeer'],
  thanksgiving: ['leaves', 'turkey'],
  halloween: ['pumpkins', 'bat', 'spider', 'witch'],
  easter: ['eggs', 'flowers'],
  stpatricks: ['leprechaun'],
};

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
  // the footer that's on screen (a hidden one measures 0 tall)
  env.ground = env.H;
  for (const f of document.querySelectorAll('footer')) {
    const r = f.getBoundingClientRect();
    if (r.height > 0 && r.top > env.H * 0.5 && r.top <= env.H) { env.ground = r.top; break; }
  }
}

export function createHolidayDecor(canvas, holiday) {
  const ctx = canvas.getContext('2d');
  const make = SCENES[holiday && holiday.decor];
  if (!ctx || !make) return { stop() {} };
  preload(PAINTED[holiday.decor] || []);
  const env = { W: 0, H: 0, top: 0, ground: 0,
                colors: (holiday.colors && holiday.colors.length) ? holiday.colors : ['#FFFFFF'], lights: holiday.lights || null };
  let current = null, raf = 0, last = 0, stopped = false, since = 0;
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
  const frame = (now) => {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    if (last && now - last < 31) return;            // about 30 frames a second
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    since += dt;
    if (since > 2) {                                // the header, footer and screen can change size
      since = 0;
      const w = env.W, h = env.H;
      measure(env);
      if (env.W !== w || env.H !== h) size();
    }
    current.step(dt);
    ctx.clearRect(0, 0, env.W, env.H);
    current.draw(ctx);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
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
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('resize', onResize);
    },
  };
}
