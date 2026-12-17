// The Holidays theme's light decorations (3.9.7): snow at Christmas, hearts
// for Valentine's, fireworks for New Year and the Fourth of July, and so on.
//
// One see-through canvas over the page (#ss-holiday-decor, under alerts and
// dialogs, never catching a tap). A few dozen small shapes at most, always
// moving, so none sits on a number; drawn about 30 times a second, and not
// at all while the tab is hidden. App.jsx doesn't start it in
// Performance or Minimal Mode, or when the device asks for reduced motion.

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[(Math.random() * list.length) | 0];

// ── shapes, each centred on 0,0 and about s CSS pixels across ──────────────
function heart(ctx, s) {
  const k = s / 2;
  ctx.beginPath();
  ctx.moveTo(0, k * 0.95);
  ctx.bezierCurveTo(-k * 1.3, k * 0.1, -k * 0.85, -k * 0.95, 0, -k * 0.35);
  ctx.bezierCurveTo(k * 0.85, -k * 0.95, k * 1.3, k * 0.1, 0, k * 0.95);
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
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  const w = s * 0.4;
  ctx.moveTo(-w, -s * 0.05);
  for (let i = 0; i <= 6; i++) ctx.lineTo(-w + (i * 2 * w) / 6, i % 2 ? s * 0.06 : -s * 0.05);
  ctx.lineTo(w, s * 0.12);
  for (let i = 6; i >= 0; i--) ctx.lineTo(-w + (i * 2 * w) / 6, i % 2 ? s * 0.18 : s * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  for (const [x, y] of [[-s * 0.14, -s * 0.24], [s * 0.12, -s * 0.28], [0, s * 0.3]]) {
    ctx.moveTo(x + s * 0.045, y);
    ctx.arc(x, y, s * 0.045, 0, TAU);
  }
  ctx.fill();
  ctx.restore();
}

function poppy(ctx, s, color, flower) {
  ctx.fillStyle = color;
  if (!flower) {                    // a loose petal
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
  ctx.fillStyle = '#1F2937';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.12, 0, TAU);
  ctx.fill();
}

function pizzaSlice(ctx, s) {
  ctx.fillStyle = '#FFC93C';
  ctx.beginPath();
  ctx.moveTo(0, s * 0.5);
  ctx.lineTo(-s * 0.42, -s * 0.38);
  ctx.quadraticCurveTo(0, -s * 0.52, s * 0.42, -s * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#D9A05B';
  ctx.lineWidth = s * 0.15;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.42, -s * 0.38);
  ctx.quadraticCurveTo(0, -s * 0.54, s * 0.42, -s * 0.38);
  ctx.stroke();
  ctx.fillStyle = '#B91C1C';
  ctx.beginPath();
  for (const [x, y] of [[-s * 0.13, -s * 0.16], [s * 0.14, -s * 0.1], [0, s * 0.14]]) {
    ctx.moveTo(x + s * 0.085, y);
    ctx.arc(x, y, s * 0.085, 0, TAU);
  }
  ctx.fill();
}

function coin(ctx, s) {
  ctx.fillStyle = '#F7931A';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.42, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.33, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${Math.round(s * 0.5)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('₿', 0, s * 0.03);
}

function leaf(ctx, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.5);
  ctx.quadraticCurveTo(s * 0.46, -s * 0.12, 0, s * 0.45);
  ctx.quadraticCurveTo(-s * 0.46, -s * 0.12, 0, -s * 0.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,16,4,0.45)';
  ctx.lineWidth = Math.max(0.8, s * 0.05);
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.4);
  ctx.lineTo(0, s * 0.6);
  ctx.stroke();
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
    const dx = Math.cos(a) * s / 2, dy = Math.sin(a) * s / 2;
    ctx.moveTo(-dx, -dy);
    ctx.lineTo(dx, dy);
  }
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

// ── things that drift down (or up) the screen ──────────────────────────────
function drifting(cfg) {
  return (W, H, colors) => {
    const n = Math.round(Math.max(cfg.min, Math.min(cfg.max, (W * H) / cfg.area)));
    const spawn = (anywhere) => {
      const p = {
        s: rnd(cfg.size[0], cfg.size[1]),
        vy: rnd(cfg.speed[0], cfg.speed[1]) * (cfg.rise ? -1 : 1),
        amp: rnd(cfg.sway[0], cfg.sway[1]), freq: rnd(0.4, 1.2), phase: rnd(0, TAU),
        rot: rnd(0, TAU), vrot: rnd(-cfg.spin, cfg.spin),
        alpha: rnd(cfg.alpha[0], cfg.alpha[1]), color: pick(colors),
        x: rnd(0, W), y: 0, extra: Math.random(),
      };
      if (cfg.big && Math.random() < cfg.big[0]) p.s = rnd(cfg.big[1], cfg.big[2]);
      const pad = p.s + 20;
      p.y = anywhere ? rnd(0, H) : (cfg.rise ? H + pad : -pad);
      return p;
    };
    const ps = Array.from({ length: n }, () => spawn(true));
    return {
      step(dt) {
        for (let i = 0; i < ps.length; i++) {
          const p = ps[i];
          p.phase += p.freq * dt;
          p.y += p.vy * dt;
          p.x += Math.cos(p.phase) * p.amp * dt;
          p.rot += p.vrot * dt;
          const pad = p.s + 24;
          if (p.y > H + pad || p.y < -pad || p.x < -pad * 2 || p.x > W + pad * 2) ps[i] = spawn(false);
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
  };
}

// ── fireworks: rockets that rise and burst ─────────────────────────────────
function fireworks(W, H, colors) {
  const rockets = [], sparks = [];
  const scale = Math.max(0.9, Math.min(1.4, Math.min(W, H) / 600));
  let wait = 0.25;
  const stars = Array.from({ length: 12 }, () => ({ x: rnd(0, W), y: rnd(0, H * 0.7), r: rnd(0.8, 1.8), phase: rnd(0, TAU), color: pick(colors) }));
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
      for (let t = 0; t < age; t += 0.03) advance(s, 0.03);   // already this far along
      sparks.push(s);
    }
  };
  const launch = () => rockets.push({
    x: rnd(W * 0.15, W * 0.85), y: H + 10, vy: -rnd(300, 420) * scale,
    top: rnd(H * 0.12, H * 0.45), color: pick(colors),
  });
  // something in the sky from the first frame
  burst(rnd(W * 0.2, W * 0.45), rnd(H * 0.15, H * 0.35), 0.35);
  burst(rnd(W * 0.55, W * 0.85), rnd(H * 0.2, H * 0.4), 0.8);
  return {
    blend: 'lighter',
    step(dt) {
      wait -= dt;
      if (wait <= 0 && rockets.length + sparks.length / 50 < 4) { launch(); wait = rnd(0.9, 1.9); }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.y += r.vy * dt;
        if (r.y <= r.top) { burst(r.x, r.y); rockets.splice(i, 1); }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        advance(sparks[i], dt);
        if (sparks[i].life <= 0) sparks.splice(i, 1);
      }
      for (const st of stars) st.phase += dt * 2.2;
    },
    draw(ctx) {
      ctx.lineCap = 'round';
      for (const st of stars) {
        ctx.globalAlpha = 0.25 + 0.35 * Math.max(0, Math.sin(st.phase));
        ctx.fillStyle = st.color;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, TAU);
        ctx.fill();
      }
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
        ctx.globalAlpha = a * 0.8;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 1.4 + a * 1.6;
        ctx.beginPath();
        ctx.moveTo(s.px - (s.x - s.px) * 2, s.py - (s.y - s.py) * 2);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }
    },
  };
}

// ── Labor Day: sparks off a pickaxe strike, and embers ─────────────────────
function sparksKind(W, H, colors) {
  const sparks = [], embers = [];
  const scale = Math.max(0.9, Math.min(1.4, Math.min(W, H) / 600));
  let wait = 0.1;
  const strike = (age = 0) => {
    const x = rnd(W * 0.08, W * 0.92), y = H * rnd(0.72, 0.98);
    const n = Math.round(rnd(20, 32));
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + rnd(-0.95, 0.95);
      const v = rnd(210, 430) * scale;
      const life = rnd(0.6, 1.3);
      const s = { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color: pick(colors) };
      for (let t = 0; t < age; t += 0.03) { s.vy += 380 * scale * 0.03; s.x += s.vx * 0.03; s.y += s.vy * 0.03; s.life -= 0.03; }
      sparks.push(s);
    }
  };
  strike(0.2); strike(0.45); strike(0.05);
  for (let i = 0; i < Math.round(Math.max(8, Math.min(22, (W * H) / 40000))); i++) {
    embers.push({ x: rnd(0, W), y: rnd(0, H), vy: -rnd(10, 26), s: rnd(1.2, 2.6), phase: rnd(0, TAU), color: pick(colors) });
  }
  return {
    blend: 'lighter',
    step(dt) {
      wait -= dt;
      if (wait <= 0) { strike(); wait = rnd(0.35, 0.9); }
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
        if (e.y < -10) { e.y = H + 10; e.x = rnd(0, W); }
      }
    },
    draw(ctx) {
      ctx.lineCap = 'round';
      for (const s of sparks) {
        const a = Math.max(0, s.life / s.max);
        ctx.globalAlpha = a;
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
    },
  };
}

// ── Halloween: bats crossing the sky ───────────────────────────────────────
function bats(W, H, colors) {
  const [fill, rim] = colors;
  const n = Math.round(Math.max(5, Math.min(12, (W * H) / 45000)));
  const spawn = (anywhere) => {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const s = rnd(22, 38);
    return {
      dir, s, speed: rnd(45, 95), y0: rnd(H * 0.06, H * 0.62), bob: rnd(8, 22), bobF: rnd(0.8, 1.6),
      flapF: rnd(6, 10), phase: rnd(0, TAU), alpha: rnd(0.7, 0.9),
      x: anywhere ? rnd(0, W) : (dir > 0 ? -s * 2 : W + s * 2),
    };
  };
  const list = Array.from({ length: n }, () => spawn(true));
  return {
    step(dt) {
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        b.x += b.dir * b.speed * dt;
        b.phase += dt;
        if (b.x < -b.s * 3 || b.x > W + b.s * 3) list[i] = spawn(false);
      }
    },
    draw(ctx) {
      ctx.fillStyle = fill;
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.2;
      for (const b of list) {
        ctx.save();
        ctx.translate(b.x, b.y0 + Math.sin(b.phase * b.bobF * TAU / 2) * b.bob);
        ctx.globalAlpha = b.alpha;
        bat(ctx, b.s, Math.sin(b.phase * b.flapF * TAU / 2));
        ctx.restore();
      }
    },
  };
}

export const DECOR = {
  snow: drifting({
    area: 7000, min: 22, max: 110, size: [1.8, 4.8], big: [0.18, 8, 13], speed: [18, 52], sway: [10, 28],
    spin: 0.4, alpha: [0.45, 0.9], shape: (ctx, p) => flake(ctx, p.s, p.color),
  }),
  hearts: drifting({
    area: 18000, min: 10, max: 40, size: [11, 22], speed: [16, 38], sway: [8, 20], rise: true, upright: true,
    spin: 0.4, alpha: [0.35, 0.65], shape: (ctx, p) => { ctx.fillStyle = p.color; heart(ctx, p.s); },
  }),
  shamrocks: drifting({
    area: 26000, min: 8, max: 28, size: [12, 20], speed: [18, 40], sway: [10, 24],
    spin: 0.8, alpha: [0.35, 0.6], shape: (ctx, p) => shamrock(ctx, p.s, p.color),
  }),
  eggs: drifting({
    area: 24000, min: 8, max: 30, size: [15, 24], speed: [16, 34], sway: [8, 18], upright: true,
    spin: 0.5, alpha: [0.45, 0.7], shape: (ctx, p) => egg(ctx, p.s, p.color),
  }),
  poppies: drifting({
    area: 22000, min: 9, max: 32, size: [13, 22], speed: [14, 30], sway: [10, 24],
    spin: 1.0, alpha: [0.45, 0.7], shape: (ctx, p) => poppy(ctx, p.s, p.color, p.extra < 0.55),
  }),
  pizza: drifting({
    area: 30000, min: 7, max: 24, size: [14, 22], speed: [22, 46], sway: [8, 20],
    spin: 1.2, alpha: [0.55, 0.8], shape: (ctx, p) => (p.extra < 0.22 ? coin(ctx, p.s * 0.8) : pizzaSlice(ctx, p.s)),
  }),
  leaves: drifting({
    area: 24000, min: 8, max: 30, size: [12, 20], speed: [20, 44], sway: [18, 40],
    spin: 1.5, alpha: [0.5, 0.75], shape: (ctx, p) => leaf(ctx, p.s, p.color),
  }),
  fireworks,
  sparks: sparksKind,
  bats,
};

export function createHolidayDecor(canvas, holiday) {
  const ctx = canvas.getContext('2d');
  const make = DECOR[holiday && holiday.decor];
  const colors = (holiday && holiday.colors && holiday.colors.length) ? holiday.colors : ['#FFFFFF'];
  if (!ctx || !make) return { stop() {} };
  let W = 0, H = 0, kind = null, raf = 0, last = 0, stopped = false;
  const size = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  size();
  kind = make(W, H, colors);
  const frame = (now) => {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    if (last && now - last < 31) return;            // about 30 frames a second
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    kind.step(dt);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = kind.blend || 'source-over';
    kind.draw(ctx);
    ctx.globalAlpha = 1;
  };
  const onVisible = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !stopped) { last = 0; raf = requestAnimationFrame(frame); }
  };
  // a phone's address bar coming and going resizes too: only a new width
  // (a turned phone, a resized window) starts the scene again
  const onResize = () => { const w = W; size(); if (Math.abs(W - w) > 40) kind = make(W, H, colors); };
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
