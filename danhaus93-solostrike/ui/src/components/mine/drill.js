// The drill on the "Strike Gold" card (3.9.55), after Gavin's paintings of Dec 27
// 2026. Of four heads he took the third: dark steel, seven blades that wind down it,
// and cutters that glow. It turns for real: it was built in the round after his painting
// and drawn in 24 steps from one blade to the next (public/mine/drill.webp). Over it the
// sleeve with the spiral fins, the pipe and its joints; at its cutters, on the way down
// to a new best share, dust, sparks and chips of the rock it is in.
//
// One unit is the scene's; everything hangs from the tip (the lowest cutter).
import { TAU, clamp, glow, rng } from '../rental/draw.js';

const STEPS = 24, BLADES = 7, PX = 160 / 224;                         // drill.webp has this many pixels to one of the painting's
const HEAD = { w: 160, h: 212, cols: 8, y: 0, neck: 6, tip: 286, wide: 206 };     // a step of it; in the painting's pixels from its top: where the neck begins and the tip is; how wide the cutters reach
const SLEEVE = { w: 84, h: 140, cols: 15, y: 636, top: 7, end: 192 };
const PIPE = [770, 776, 44, 117], JOINT = [830, 776, 53, 34], DUST = [900, 778, 250, 137], CHIP = 64, CHIPS = 916;
const GROOVES = 82;                                       // how far the pipe's grooves climb in one turn
export const SHEET = { steps: STEPS, blades: BLADES, head: HEAD, sleeve: SLEEVE, pipe: PIPE, joint: JOINT, dust: DUST, chips: [CHIP, CHIPS, 6] };
// the rock the chips are of, for every layer: brown, brown, red, grey, black, with gold in it
const ROCK = [[0, 1], [2, 2], [1, 0], [0, 3], [3, 4], [3, 3], [4, 5]];

export function createDrill() {
  let art = null, k = 0.16, wide = 34, head = null, sleeve = null, pipe = null;   // k: units to one of the painting's pixels
  let turned = 0, pace = 0, last = null;                  // thirds of a turn so far, and how many a second

  // every step once at the size it is shown in, so that a frame only has to copy it
  function sized(S, dots) {
    const w = Math.max(2, Math.round((S.w / PX) * k * dots)), h = Math.max(2, Math.round((w * S.h) / S.w)), cols = 6, c = document.createElement('canvas');
    c.width = w * cols; c.height = h * Math.ceil(STEPS / cols);
    const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    for (let i = 0; i < STEPS; i++) x.drawImage(art, (i % S.cols) * S.w, S.y + Math.floor(i / S.cols) * S.h, S.w, S.h, (i % cols) * w, Math.floor(i / cols) * h, w, h);
    return { c, w, h, cols };
  }
  function fit(picture, width, dots) {
    art = picture || null; wide = width; k = width / HEAD.wide; head = sleeve = pipe = null;
    if (!art) return;
    head = sized(HEAD, dots); sleeve = sized(SLEEVE, dots);
    const c = document.createElement('canvas'), w = Math.max(2, Math.round((PIPE[2] / PX) * k * dots)), h = Math.max(2, Math.round((PIPE[3] / PX) * k * dots)); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(art, ...PIPE, 0, 0, w, h); pipe = c;
  }
  // how fast it turns, in thirds of a turn a second: it gets there and comes to rest like something heavy
  function run(t, want) {
    const dt = last == null ? 0 : clamp(t - last, 0, 0.1); last = t;
    pace += (want - pace) * Math.min(1, dt * 4.5); if (want === 0 && pace < 0.02) pace = 0;
    turned = (turned + pace * dt) % 1e4;
  }
  // the head's 24 steps are a blade's way, a seventh of a turn; the sleeve's a third of one
  const step = (x, S, F, l, y) => { const i = Math.floor(((S === HEAD ? turned * BLADES / 3 : turned) % 1) * STEPS) % STEPS; x.drawImage(F.c, (i % F.cols) * F.w, Math.floor(i / F.cols) * F.h, F.w, F.h, l, y, (S.w / PX) * k, (S.h / PX) * k); };

  // The whole string: from y0 (up in the derrick) down to the tip. cane: at Christmas its pipe is a candy cane
  function draw(x, cx, tip, y0, { cane = false, hot = 0, shiver = 0 } = {}) {
    const top = tip - HEAD.tip * k, neck = top + HEAD.neck * k, half = 27 * k, y1 = neck + 3 * k;
    if (y1 > y0) {
      x.save(); x.beginPath(); x.rect(cx - half * 1.6, y0, half * 3.2, y1 - y0); x.clip();
      if (cane || !pipe) {
        const g = x.createLinearGradient(cx - half, 0, cx + half, 0), C = cane ? ['#a9adba', '#ffffff', '#f1eef0', '#8f93a2'] : ['#4a3320', '#fff4e0', '#c9a57c', '#2c1a0d'];
        g.addColorStop(0, C[0]); g.addColorStop(0.3, C[1]); g.addColorStop(0.62, C[2]); g.addColorStop(1, C[3]); x.fillStyle = g; x.fillRect(cx - half, y0, half * 2, y1 - y0);
        const p = cane ? half * 2.5 : half * 2.2; x.save(); x.beginPath(); x.rect(cx - half, y0, half * 2, y1 - y0); x.clip(); x.strokeStyle = cane ? '#d8232f' : 'rgba(48,24,6,.55)'; x.lineWidth = cane ? p * 0.42 : p * 0.14;
        for (let y = y1 + p - ((turned / 3) * p * 2) % p; y > y0 - p; y -= p) { x.beginPath(); x.moveTo(cx - half * 1.2, y + half * 0.75); x.lineTo(cx + half * 1.2, y - half * 0.75); x.stroke(); }
        x.restore();
        if (cane) { const s = x.createLinearGradient(cx - half, 0, cx + half, 0); s.addColorStop(0, 'rgba(40,0,10,.5)'); s.addColorStop(0.3, 'rgba(255,255,255,.22)'); s.addColorStop(1, 'rgba(40,0,10,.55)'); x.fillStyle = s; x.fillRect(cx - half, y0, half * 2, y1 - y0); }
      } else {
        const w = (PIPE[2] / PX) * k, h = (PIPE[3] / PX) * k, off = (((turned / 3) * GROOVES * k) % h + h) % h;      // the grooves climb as it turns
        for (let y = y1 - off + h; y > y0 - h; y -= h) x.drawImage(pipe, cx - w / 2, y - h, w, h + 0.3);
        const jw = (JOINT[2] / PX) * k, jh = (JOINT[3] / PX) * k;
        for (let y = neck - 46 * k; y > y0 - jh; y -= 292 * k) x.drawImage(art, ...JOINT, cx - jw / 2, y, jw, jh);
      }
      x.restore();
      if (sleeve) { const w = (SLEEVE.w / PX) * k, y = neck - 58 * k - SLEEVE.end * k; if (y > y0) step(x, SLEEVE, sleeve, cx - w / 2, y); }
    }
    const l = cx - (HEAD.w / PX / 2) * k + shiver;
    if (head) {
      step(x, HEAD, head, l, top);
      if (hot > 0.01) { x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = Math.min(hot, 1) * x.globalAlpha * 0.32; step(x, HEAD, head, l, top); x.restore(); }
    } else {                                              // no picture: its outline
      x.beginPath(); for (const [a, b] of [[-44, 6], [44, 6], [44, 56], [62, 90], [70, 112], [88, 142], [97, 222], [86, 262], [54, 280], [-54, 280], [-86, 262], [-97, 222], [-88, 142], [-70, 112], [-62, 90], [-44, 56]]) x.lineTo(cx + a * k + shiver, top + b * k); x.closePath(); x.fillStyle = '#4a423c'; x.fill();
      x.fillStyle = '#ff9a3c'; for (const a of [-1, -0.28, 0.4, 1]) for (const [b, c] of [[232, 97], [252, 92], [271, 74]]) { x.beginPath(); x.arc(cx + a * c * k + shiver, top + b * k, 7 * k, 0, TAU); x.fill(); }
    }
  }

  // the dust it raises: behind the bit, so that its teeth stay in sight
  function dust(x, cx, tip, t, d, much = 1) {
    if (!art || t < 0 || t > d + 1.1) return;
    const z = wide / 34, a = Math.min(t / 0.16, 1) * clamp((d + 1.05 - t) / 0.95, 0, 1) * much, g = 0.76 + 0.40 * (1 - Math.exp(-t * 2.2)), w = wide * 2.6 * g, h = (w * DUST[3]) / DUST[2];
    if (a > 0.01) { x.save(); x.globalAlpha = a; x.drawImage(art, ...DUST, cx - w / 2, tip + 5.5 * z - h, w, h); x.restore(); }
  }

  // Digging down to a new best share: t seconds after the drill set out, for d seconds.
  // layer: the rock it is in now; seed: which dig this is
  function dig(x, cx, tip, t, d, layer, seed) {
    if (t < 0 || t > d + 1.5) return;
    const z = wide / 34, on = clamp(t / 0.12, 0, 1) * clamp((d + 0.15 - t) / 0.3, 0, 1);
    if (on > 0) {                                         // sparks from the teeth, a new lot all the time
      x.save(); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
      for (let i = 0; i < 22; i++) {
        const life = 0.20 + (i % 5) * 0.045, n = Math.floor(t / life + i * 0.37), u = (t / life + i * 0.37) % 1, q = rng(seed * 131 + i * 977 + n * 31), side = q() < 0.5 ? -1 : 1, a = q() * 1.25 - 0.18, v = (52 + q() * 92) * z, s = u * life;
        const px = cx + side * wide * (0.16 + q() * 0.32) + side * Math.cos(a) * v * s, py = tip - 2 * z - Math.sin(a) * v * s + 130 * z * s * s, k2 = 0.035;
        x.strokeStyle = `rgba(255,${150 + Math.floor(q() * 90)},${60 + Math.floor(q() * 70)},${(1 - u) * on})`; x.lineWidth = (0.6 + q() * 0.7) * z;
        x.beginPath(); x.moveTo(px, py); x.lineTo(px - side * Math.cos(a) * v * k2, py + Math.sin(a) * v * k2 - 260 * z * s * k2); x.stroke();
      }
      x.restore();
    }
    if (!art) return;
    dust(x, cx, tip, t, d, 0.3);                          // a little of it in front of the teeth, too
    // and the rock it breaks out
    const kinds = ROCK[clamp(layer, 0, ROCK.length - 1)];
    for (let i = 0; i < 12; i++) {
      const q = rng(seed * 57 + i * 401), s = t - q() * d * 0.92, life = 0.72 + q() * 0.6; if (s < 0 || s > life) continue;
      const side = i % 2 ? 1 : -1, vx = side * (16 + q() * 58) * z, vy = -(46 + q() * 62) * z, r = (3.6 + q() * 3.6) * z, px = cx + side * wide * 0.36 + vx * s, py = tip - 3 * z + vy * s + 118 * z * s * s;
      x.save(); x.globalAlpha = clamp((life - s) * 4, 0, 1); x.translate(px, py); x.rotate(q() * TAU + s * (q() - 0.5) * 14); x.drawImage(art, kinds[i % 2] * CHIP, CHIPS, CHIP, CHIP, -r, -r, r * 2, r * 2); x.restore();
    }
  }

  // the light it works in: always a little, a lot while it digs
  const shine = (x, cx, tip, a, hot) => glow(x, cx, tip - wide * 0.17, wide * (0.82 + 0.5 * hot), hot > 0.5 ? [255, 176, 78] : [255, 118, 34], a);
  return { fit, run, draw, dust, dig, shine, still: () => pace === 0, tall: () => HEAD.tip * k, state: () => ({ turned, pace, k, wide }) };
}
