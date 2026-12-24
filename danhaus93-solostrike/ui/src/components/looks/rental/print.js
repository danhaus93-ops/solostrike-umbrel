// Greenback's rental card: a banknote on the press. It is printed in five passes, and each
// step is one of them: the border, the lathe-work, the portrait, the figures, and last the
// red seal, which is the block. Every share turns the star wheel and sends the roller over
// the sheet; what the next plate has printed so far stands on it in pale ink. A block brings
// the stamp down: the note is done and goes on the pile, and a new sheet is laid in.
import { EASE, clamp, mix, rr } from '../../rental/draw.js';
import { noteFace, useGlyph } from '../stack.js';
import { CRACK, LOCK_COUNT, circle, put, stepScene } from './steps.js';

const TAU = Math.PI * 2, INK = '#123a2b', PAPER = '#eff4e6', RED = '#a5341f', TITLE = "'Abril Fatface',serif", BOOK = "'Old Standard TT',serif", TYPE = "'Courier Prime',monospace";
const NW = 314, NH = 145, NY = -147, K = 0.444, SEAL = [517, 117], PLATES = 20, WHEEL = [101, 97, 49];
const onNote = (x, draw) => { x.save(); x.translate(-NW / 2 + 15, NY + 14.4); x.scale(K, K); draw(x); x.restore(); };
const text = (x, s, px, py, size, font, { gap = 0, weight = 400, fill = INK, align = 'center', max } = {}) => { x.font = `${weight} ${size}px ${font}`; x.fillStyle = fill; x.textAlign = align; x.textBaseline = 'alphabetic'; if ('letterSpacing' in x) x.letterSpacing = `${gap}px`; x.fillText(s, px, py, max); if ('letterSpacing' in x) x.letterSpacing = '0px'; };
// ruled in ink: a shape filled with fine lines, thicker towards the dark side
const ruled = (x, l, t, w, h, gap, tone, dir = 0) => { x.save(); x.beginPath(); x.rect(l, t, w, h); x.clip(); x.fillStyle = INK; const n = dir ? w / gap : h / gap; for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, a = Math.max(0.06, tone(q)) * gap; if (dir) x.fillRect(l + i * gap, t, a, h); else x.fillRect(l, t + i * gap, w, a); } x.restore(); };
const inked = (T, im, w, h, colour) => T.layer(0, 0, w, h, (x) => { x.drawImage(im, 0, 0, w, h); x.globalCompositeOperation = 'source-in'; x.fillStyle = colour; x.fillRect(0, 0, w, h); }, 1);

// the five plates, in the note's own coordinates (as Found.jsx has them)
const PASS = [
  (x, P) => { if (P.wash) { x.globalAlpha = 0.9; x.drawImage(P.wash, 175, -14, 290, 290); x.globalAlpha = 0.55; x.drawImage(P.wash, -90, -10, 290, 290); x.drawImage(P.wash, 440, -10, 290, 290); x.globalAlpha = 1; } },
  (x, P) => { if (P.medal) x.drawImage(P.medal, -2, 60, 226, 113); if (P.oval) x.drawImage(P.oval, 241, 34.6, 158, 189.6); x.strokeStyle = INK; x.lineWidth = 1.6; circle(x, 47, ...SEAL); x.stroke(); circle(x, 42, ...SEAL); x.stroke(); for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU; x.beginPath(); x.moveTo(SEAL[0] + Math.cos(a) * 42, SEAL[1] + Math.sin(a) * 42); x.lineTo(SEAL[0] + Math.cos(a + 0.12) * 47, SEAL[1] + Math.sin(a + 0.12) * 47); x.stroke(); } },
  (x, P) => { x.save(); x.beginPath(); x.ellipse(320, 128, 55.5, 67.5, 0, 0, TAU); x.clip(); x.fillStyle = 'rgba(160,186,152,.55)'; x.fillRect(262, 58, 116, 140); x.fillStyle = 'rgba(18,58,43,.5)'; for (let i = 0; i < 54; i++) x.fillRect(262, 58 + i * 2.6, 116, 0.8); if (P.miner) x.drawImage(P.miner, 231, 66, 168, 152.5); x.restore(); if (P.picks) x.drawImage(P.picks, 477, 82, 80, 70.3); },
  (x, P, sum) => {
    text(x, 'LONESTRIKE CASH', 321, 25, 24, BOOK, { weight: 700, gap: 5.6 }); text(x, 'MINED SOLO, ON MY OWN NODE', 320, 40, 9.6, BOOK, { gap: 2.6 });
    x.font = `400 50px ${TITLE}`; x.textAlign = 'center'; x.lineJoin = 'round'; x.strokeStyle = '#071d14'; x.lineWidth = 6; x.strokeText(sum, 113.5, 135); x.strokeStyle = INK; x.lineWidth = 5; x.strokeText(sum, 111, 132.5); x.fillStyle = PAPER; x.fillText(sum, 111, 132.5);
    rr(x, 27, 168, 168, 19, 1.5); x.fillStyle = PAPER; x.fill(); x.strokeStyle = INK; x.lineWidth = 1.3; x.stroke(); text(x, 'BITCOIN CASH', 111, 181.4, 10.6, BOOK, { weight: 700, gap: 2 }); text(x, 'ONE BLOCK, MINED SOLO', 320, 247, 17, TITLE, { gap: 1 });
    x.beginPath(); x.moveTo(40, 226); x.lineTo(186, 226); x.moveTo(440, 226); x.lineTo(604, 226); x.lineWidth = 1; x.stroke(); text(x, 'MINER', 113, 239, 9.5, BOOK, { gap: 2 }); text(x, 'NODE', 522, 239, 9.5, BOOK, { gap: 2 });
  },
  (x, P, sum, T) => {
    if (T && P.seal) { const L = inked(T, P.seal, 68, 68, RED); x.drawImage(L.c, 444, 44, 146, 146); } x.fillStyle = RED; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; circle(x, 3.5, SEAL[0] + 46.5 * Math.cos(a), SEAL[1] + 46.5 * Math.sin(a)); x.fill(); } circle(x, 46.5, ...SEAL); x.fill(); circle(x, 42, ...SEAL); x.fillStyle = '#e6eedd'; x.fill(); x.strokeStyle = RED; x.lineWidth = 1.6; x.stroke(); if (P.picks) x.drawImage(P.picks, 477, 82, 80, 70.3);
  },
];
// each plate's sign, 24 by 14, round 0,0
const SIGN = [
  (x) => { x.strokeRect(-10.5, -6, 21, 12); x.strokeRect(-8, -3.8, 16, 7.6); }, (x) => { for (let i = 0; i < 6; i++) { x.beginPath(); x.ellipse(0, 0, 9.5, 3.2, (i / 6) * Math.PI, 0, TAU); x.stroke(); } },
  (x) => { x.beginPath(); x.ellipse(0, 0, 6, 7.2, 0, 0, TAU); x.stroke(); circle(x, 2.1, 0, -1.8); x.fill(); x.beginPath(); x.arc(0, 5.4, 4, Math.PI, 0); x.fill(); }, (x) => { x.font = `400 13px ${TITLE}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('3.1', 0, 0.8); },
  (x) => { x.fillStyle = x.strokeStyle = RED; circle(x, 6.6); x.fill(); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; circle(x, 1.4, Math.cos(a) * 6.6, Math.sin(a) * 6.6); x.fill(); } x.fillStyle = PAPER; circle(x, 4.4); x.fill(); },
];

const print = {
  size: [326, 298], turn: 0.75, from: [0, -70],
  words: { font: TITLE, under: BOOK, weight: 400, size: 0.94, big: INK, small: RED, patch: [239, 244, 230], solid: 0.95, at: [0, -72] },
  bill: (x) => { const im = noteFace(useGlyph(null)); x.drawImage(im, 0, 1.8, 64, 28.4); },
  paint(v, P, T, words) {
    const sheet = T.layer(-NW / 2 - 8, NY - 6, NW / 2 + 8, NY + NH + 10, (x) => { x.save(); x.shadowColor = 'rgba(8,32,22,.45)'; x.shadowBlur = 7 * T.R; x.shadowOffsetY = 3 * T.R; x.fillStyle = '#f1f5e8'; x.fillRect(-NW / 2, NY, NW, NH); x.restore(); if (P.paper) { x.globalAlpha = 0.5; x.drawImage(P.paper, 0, 0, 700, 340, -NW / 2, NY, NW, NH); x.globalAlpha = 1; } x.strokeStyle = 'rgba(18,58,43,.35)'; x.lineWidth = 0.6; x.strokeRect(-NW / 2, NY, NW, NH); });
    const sum = words.sum || '3.125', pass = PASS.map((f, j) => T.layer(-NW / 2, NY, NW / 2, NY + NH, (x) => {
      if (j === 0 && P.frame) { const c = 36, w = NW, h = NH, l = -NW / 2, s = 120, m = 360; for (const [sx, sw, dx, dw] of [[0, s, l, c], [s, m - 2 * s, l + c, w - 2 * c], [m - s, s, l + w - c, c]]) for (const [sy, sh, dy, dh] of [[0, s, NY, c], [s, m - 2 * s, NY + c, h - 2 * c], [m - s, s, NY + h - c, c]]) if (!(sx === s && sy === s)) { // the border's repeat is kept near its own size
        const nx = sx === s ? Math.max(1, Math.round(dw / c)) : 1, ny = sy === s ? Math.max(1, Math.round(dh / c)) : 1; for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) x.drawImage(P.frame, sx, sy, sw, sh, dx + (a * dw) / nx, dy + (b * dh) / ny, dw / nx + 0.2, dh / ny + 0.2); } }
      onNote(x, (y) => f(y, P, sum, T));
    }, 1.15));
    // the press: its bed under the sheet, uprights, two rollers; and the star wheel that turns them
    const press = T.layer(-165, 36, 165, 150, (x) => {
      if (P.press) { const w = 176, h = (w * P.press.naturalHeight) / P.press.naturalWidth, k = Math.min(1, 108 / h); x.drawImage(P.press, 6 - (w * k) / 2, 147 - h * k, w * k, h * k); }
      else {
        x.lineWidth = 1.3; x.strokeStyle = INK; const part = (l, t, w, h, tone, dir = 1, r = 1) => { rr(x, l, t, w, h, r); x.fillStyle = PAPER; x.fill(); x.save(); x.clip(); ruled(x, l, t, w, h, 1.5, tone, dir); x.restore(); rr(x, l, t, w, h, r); x.stroke(); }, round = (q) => 0.10 + 0.85 * Math.abs(q - 0.30) ** 1.2, flat = (q) => 0.12 + 0.5 * q;
        for (const l of [-62, 40]) { part(l, 50, 17, 92, flat); part(l - 7, 138, 31, 9, (q) => 0.3 + 0.4 * q, 0); part(l - 3, 45, 23, 7, (q) => 0.2 + 0.5 * q, 0); } part(-45, 60, 85, 23, round, 0, 3); part(-45, 92, 85, 23, round, 0, 3); part(-112, 84, 190, 7, (q) => 0.2 + 0.5 * q, 0); part(-45, 122, 85, 8, flat, 0); x.fillStyle = '#f8fbf1'; x.fillRect(-104, 81, 66, 3); x.strokeRect(-104, 81, 66, 3);
      }
    });
    const wheel = T.disc(WHEEL[2] + 3, (x) => {
      if (P.wheel) { const d = (WHEEL[2] + 2) * 2, k = d / Math.max(P.wheel.naturalWidth, P.wheel.naturalHeight); x.drawImage(P.wheel, (-P.wheel.naturalWidth * k) / 2, (-P.wheel.naturalHeight * k) / 2, P.wheel.naturalWidth * k, P.wheel.naturalHeight * k); return; }
      x.strokeStyle = INK; x.lineWidth = 1.2; for (let i = 0; i < 8; i++) { x.save(); x.rotate((i / 8) * TAU); x.beginPath(); x.moveTo(8, -3.2); x.lineTo(36, -2.4); x.lineTo(38, -4); x.lineTo(45, -4.4); x.arc(45, 0, 4.4, -Math.PI / 2, Math.PI / 2); x.lineTo(38, 4); x.lineTo(36, 2.4); x.lineTo(8, 3.2); x.closePath(); x.fillStyle = PAPER; x.fill(); x.save(); x.clip(); ruled(x, 6, -5, 46, 10, 1.45, (q) => 0.08 + 0.75 * q, 0); x.restore(); x.stroke(); x.restore(); }
      circle(x, 13); x.fillStyle = PAPER; x.fill(); x.save(); x.clip(); ruled(x, -13, -13, 26, 26, 1.5, (q) => 0.1 + 0.55 * q, 0); x.restore(); circle(x, 13); x.stroke(); circle(x, 5.4); x.fillStyle = INK; x.fill(); circle(x, 2); x.fillStyle = PAPER; x.fill();
    });
    const roller = T.layer(-13, NY - 8, 13, NY + NH + 8, (x) => { x.shadowColor = 'rgba(8,32,22,.5)'; x.shadowBlur = 8 * T.R; x.shadowOffsetX = 3 * T.R; rr(x, -9, NY - 4, 18, NH + 8, 4); x.fillStyle = PAPER; x.fill(); x.shadowColor = 'transparent'; x.save(); x.clip(); ruled(x, -9, NY - 4, 18, NH + 8, 1.5, (q) => 0.12 + 0.85 * Math.abs(q - 0.28) ** 1.1, 1); x.restore(); rr(x, -9, NY - 4, 18, NH + 8, 4); x.strokeStyle = INK; x.lineWidth = 1.2; x.stroke(); });
    const stamp = T.layer(-26, -96, 26, 4, (x) => { if (P.stamp) { const h = 92, w = (h * P.stamp.naturalWidth) / P.stamp.naturalHeight; x.drawImage(P.stamp, -w / 2, -h, w, h); return; } x.strokeStyle = INK; x.lineWidth = 1.3; const p = (draw, l, t, w, h) => { draw(); x.fillStyle = PAPER; x.fill(); x.save(); x.clip(); ruled(x, l, t, w, h, 1.5, (q) => 0.1 + 0.85 * Math.abs(q - 0.3) ** 1.1, 1); x.restore(); draw(); x.stroke(); }; p(() => { x.beginPath(); x.moveTo(-6, -22); x.bezierCurveTo(-5, -40, -13, -52, -10, -70); x.bezierCurveTo(-8, -92, 8, -92, 10, -70); x.bezierCurveTo(13, -52, 5, -40, 6, -22); x.closePath(); }, -14, -92, 28, 72); p(() => rr(x, -10, -24, 20, 8, 1.5), -10, -24, 20, 8); p(() => rr(x, -21, -16, 42, 15, 2), -21, -16, 42, 15); });
    useGlyph(P.glyph || null); const one = T.layer(-26, -13, 26, 13, (x) => { x.shadowColor = 'rgba(8,32,22,.4)'; x.shadowBlur = 3 * T.R; x.drawImage(noteFace(useGlyph(null)), -25, -11, 50, 22.1); });
    const pot = P.pot ? T.layer(-24, -40, 24, 2, (x) => { const h = 40, w = (h * P.pot.naturalWidth) / P.pot.naturalHeight, k = Math.min(1, 46 / w); x.drawImage(P.pot, (-w * k) / 2, -h * k, w * k, h * k); }) : null;
    return { sheet, pass, press, wheel, roller, stamp, one, pot };
  },
  draw(x, S, A) {
    const { t, blk, open } = S, fresh = S.fresh >= 0 && S.fresh < 1.05 && blk >= CRACK.closed - 0.02, step = (j) => (fresh ? 0 : S.step(j)), part = (j) => (fresh ? 0 : S.part(j)); let next = 0; while (next < LOCK_COUNT && step(next) > 0.5) next++;
    put(x, A.press);
    x.save(); x.translate(WHEEL[0], WHEEL[1]); x.rotate(S.calm ? 0.2 : S.spin * 0.9); put(x, A.wheel); x.restore();
    if (A.pot) x.drawImage(A.pot.c, -139 + A.pot.x0, 146 + A.pot.y0, A.pot.w, A.pot.h);
    // notes printed before
    const n = Math.ceil(S.pile - 1e-6), bx = -128, by = A.pot ? 92 : 134; if (n > 0) { for (let i = 0; i < Math.min(n, 5); i++) { const late = i === Math.min(n, 5) - 1 ? 1 - clamp(S.pile - (n - 1), 0, 1) : 0; x.save(); x.globalAlpha = 1 - late; x.translate(bx + ((i * 7) % 5) - 2, by - i * 4.6 - late * 26); x.rotate((((i * 13) % 7) - 3) * 0.035); put(x, A.one); x.restore(); } if (n > 1) text(x, `×${n}`, bx + 33, by - 2, 13, TITLE, { align: 'left' }); }
    // the sheet: when it is done it goes off to the left, and a new one comes from the right
    const out = blk > CRACK.shut && !S.calm ? EASE.io((blk - CRACK.shut) / 1.1) : 0, into = fresh && !S.calm ? 1 - EASE.out((S.fresh - 0.05) / 0.75) : 0, dx = fresh ? into * 350 : -out * 350, big = 1 + 0.035 * open * (1 - out);
    x.save(); x.translate(dx, 0); x.translate(0, NY + NH / 2); x.scale(big, big); x.translate(0, -NY - NH / 2); put(x, A.sheet);
    // where the roller is: over it and back for a share, the better one the slower
    let roll = -1; for (const r of S.runs) { const d = 0.62 + 0.5 * r.f, q = r.age / d; if (q < 1) roll = Math.max(roll, q); } if (blk > 0.5) roll = -1;
    for (let j = 0; j < LOCK_COUNT; j++) {
      const o = step(j), p = j === next && j < LOCK_COUNT - 1 ? part(j) * 0.92 : 0, L = A.pass[j], shown = o > 0 ? Math.max(o, 0.02) : p; if (shown <= 0.004) continue; if (j === LOCK_COUNT - 1) { const a = clamp((o - 0.55) / 0.12, 0, 1); if (a > 0) { x.globalAlpha = a; put(x, L); x.globalAlpha = 1; } continue; }
      if (o >= 1) { put(x, L); continue; } const w = L.w * shown, pale = L.w * p; if (o > 0) { x.save(); x.beginPath(); x.rect(L.x0, L.y0, w, L.h); x.clip(); put(x, L); x.restore(); } else if (pale > 0) { x.save(); x.globalAlpha = 0.40; x.beginPath(); x.rect(L.x0, L.y0, pale, L.h); x.clip(); put(x, L); x.restore(); }
    }
    if (open > 0.02 && out < 1) { const q = ((t * 0.45) % 1.6) * (NW + 120) - 60 - NW / 2; x.save(); x.beginPath(); x.rect(-NW / 2, NY, NW, NH); x.clip(); const g = x.createLinearGradient(q - 34, 0, q + 34, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${0.5 * open})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.transform(1, 0, -0.3, 1, -30, 0); x.fillRect(q - 60, NY, 120, NH); x.restore(); }
    x.restore();
    let turning = -1; for (let j = 0; j < LOCK_COUNT - 1; j++) { const o = S.step(j); if (o > 0 && o < 1 && !fresh && blk < 0) turning = o; } const at = turning >= 0 ? -NW / 2 + NW * turning : roll >= 0 ? -NW / 2 - 12 + (NW + 24) * (roll < 0.5 ? EASE.io(roll * 2) : 1 - EASE.io(roll * 2 - 1)) : null; if (at != null && !S.calm) x.drawImage(A.roller.c, at + A.roller.x0, A.roller.y0, A.roller.w, A.roller.h);
    // the stamp comes down for the last one
    if (blk >= 0 && blk < 1.6 && !S.calm) { const sx = -NW / 2 + 15 + SEAL[0] * K, sy = NY + 14.4 + (SEAL[1] + 34) * K, d = blk < 0.62 ? 1 - EASE.drop(clamp((blk - 0.12) / 0.5, 0, 1)) : EASE.io((blk - 0.86) / 0.6); if (d < 0.999 || blk < 0.62) x.drawImage(A.stamp.c, sx + A.stamp.x0 + 6 * d, sy + A.stamp.y0 - 150 * d, A.stamp.w, A.stamp.h); }
    // the five plates, and what each takes
    if (S.view.labels && S.net > 0) for (let j = 0; j < LOCK_COUNT; j++) {
      const px = (j - 2) * 63.4, on = step(j) > 0.5, last = j === LOCK_COUNT - 1, w = 59, h = 27; x.save(); x.translate(px, PLATES); rr(x, -w / 2, -h / 2, w, h, 1.5); x.fillStyle = on ? (last ? '#f6e4dc' : '#cfe0c8') : 'rgba(244,248,236,.92)'; x.fill(); if (j === next && part(j) > 0 && !on) { x.save(); x.beginPath(); x.rect(-w / 2, -h / 2, w * part(j), h); x.clip(); ruled(x, -w / 2, -h / 2, w, h, 2.2, () => 0.26, 0); x.restore(); }
      rr(x, -w / 2, -h / 2, w, h, 1.5); x.strokeStyle = on || j === next ? INK : 'rgba(18,58,43,.42)'; x.lineWidth = on ? 1.7 : 1; x.stroke(); x.globalAlpha = on ? 1 : j === next ? 0.85 : 0.45; x.save(); x.translate(-w / 2 + 14, 0); x.strokeStyle = x.fillStyle = INK; x.lineWidth = 0.8; SIGN[j](x); x.restore();
      x.globalAlpha = on || j === next || last ? 1 : 0.72; text(x, S.diff(j), 10.5, last ? 0.5 : 3.8, Math.max(10.5, 9 * S.px), TYPE, { weight: 700, fill: last ? RED : INK, max: 32 }); if (last) text(x, S.text.block, 10.5, 9.6, Math.max(7.6, 7 * S.px), BOOK, { weight: 700, fill: RED, max: 32 }); x.globalAlpha = 1;
      if (on) { x.beginPath(); x.moveTo(w / 2 - 8.6, -h / 2 + 2.6); x.lineTo(w / 2 - 6, -h / 2 + 5.6); x.lineTo(w / 2 - 1.4, -h / 2 - 1.8); x.strokeStyle = last ? RED : INK; x.lineWidth = 1.9; x.lineCap = 'round'; x.stroke(); } x.restore();
    }
    void mix;
  },
};
export const createPrint = stepScene(print);
export const printPictures = { paper: '/note/paper.webp?v=4a3e502c', frame: '/note/frame.svg?v=18ff3bad', wash: '/note/wash.svg?v=ba25e9db', medal: '/note/medal.svg?v=8623683f', oval: '/note/oval.svg?v=b418d14c', seal: '/note/seal.svg?v=fbd64878', miner: '/note/miner.webp?v=ef9f486a', picks: '/note/picks.webp?v=42a29a22', glyph: '/cash-glyph.png' };
