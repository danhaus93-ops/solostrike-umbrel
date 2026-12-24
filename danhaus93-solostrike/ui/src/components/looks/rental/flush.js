// High Roller's rental card: a royal flush, dealt face down. Each step turns the next card
// over: ten, jack, queen, king, and the ace is the block. Every share throws a chip on the
// pot. A block turns the ace, the hand shines, the pot is paid out in bills; then the cards
// go back to the shoe and a new hand is dealt.
import { SUIT } from '../suits.js';
import { EASE, clamp, drawMark, mix, rgba, rr } from '../../rental/draw.js';
import { CRACK, LOCK_COUNT, circle, put, shine, stepScene, tag } from './steps.js';

const W = 75, H = 105, ROUND = 6, HUB = [0, 338], REACH = 400, STEP = 0.1475, FACE = "'Limelight',serif", TXT = "'Josefin Sans',sans-serif", NAME = ['10', 'J', 'Q', 'K', 'A'], INK = '#0b4a31', GOLD = [255, 220, 140];
const SHOE = [122, 92], POT = [0, 80], WON = [-124, 100];
const lean = (j) => (j - 2) * STEP, place = (j, r = REACH) => [HUB[0] + Math.sin(lean(j)) * r, HUB[1] - Math.cos(lean(j)) * r];
const spade = (x, px, py, h, fill, up = true) => { const p = new Path2D(SUIT[2]); x.save(); x.translate(px, py); if (!up) x.rotate(Math.PI); x.scale(h / 100, h / 100); x.translate(-50, -50); x.fillStyle = fill; x.fill(p); x.restore(); };

function face(x, j, P) {
  rr(x, -W / 2, -H / 2, W, H, ROUND); const g = x.createLinearGradient(-W / 2, -H / 2, W / 2, H / 2); g.addColorStop(0, '#fffaec'); g.addColorStop(1, '#efe3c6'); x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(90,66,24,.8)'; x.lineWidth = 0.9; x.stroke();
  for (const up of j > 0 && j < 4 ? [1] : [1, -1]) { x.save(); x.scale(up, up); x.fillStyle = INK; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = `400 ${j ? 18 : 16}px ${FACE}`; x.fillText(NAME[j], -W / 2 + 10, -H / 2 + 17.5, 16.5); spade(x, -W / 2 + 10, -H / 2 + 26.5, 10.5, INK); x.restore(); }
  if (j === 0) { for (const [a, b] of [[-1, -1.5], [1, -1.5], [-1, -0.5], [1, -0.5], [-1, 0.5], [1, 0.5], [-1, 1.5], [1, 1.5], [0, -1], [0, 1]]) spade(x, a * 11, b * 23.5, 14, INK, b < 0); return; }
  if (j === 4) {
    if (P.ace) { const h = 70, w = (h * P.ace.naturalWidth) / P.ace.naturalHeight; x.drawImage(P.ace, -w / 2, -h / 2, w, h); return; }
    x.save(); x.shadowColor = 'rgba(201,154,75,.9)'; x.shadowBlur = 5; spade(x, 0, -1, 58, INK); x.restore(); x.save(); x.translate(0, 3); x.scale(23, 23); x.fillStyle = '#f0cf86'; drawMark(x); x.restore(); return;
  }
  const im = [P.jack, P.queen, P.king][j - 1], w = 49, h = 84;
  x.save(); x.translate(6.5, 0); x.save(); rr(x, -w / 2, -h / 2, w, h, 2.5); x.clip(); if (im) { const k = Math.max(w / im.naturalWidth, h / im.naturalHeight); x.drawImage(im, (-im.naturalWidth * k) / 2, -h / 2, im.naturalWidth * k, im.naturalHeight * k); }
  else { x.fillStyle = '#0e4a33'; x.fillRect(-w / 2, -h / 2, w, h); x.strokeStyle = 'rgba(240,207,134,.5)'; x.lineWidth = 0.7; for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; x.beginPath(); x.moveTo(Math.cos(a) * 19, Math.sin(a) * 19); x.lineTo(Math.cos(a) * 70, Math.sin(a) * 70); x.stroke(); } circle(x, 19); x.fillStyle = '#0a2c1f'; x.fill(); x.strokeStyle = '#f0cf86'; x.lineWidth = 1.6; x.stroke(); x.fillStyle = '#f6dc9a'; x.font = `400 29px ${FACE}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(NAME[j], 0, 1.5); }
  x.restore(); rr(x, -w / 2, -h / 2, w, h, 2.5); x.strokeStyle = '#b98a3c'; x.lineWidth = 1.1; x.stroke(); x.restore();
}

const chipAt = (x, im, px, py, d, turn, flat = 0.42, alpha = 1) => { if (!im) return; x.save(); x.globalAlpha *= alpha; x.translate(px, py); x.fillStyle = 'rgba(0,0,0,.42)'; x.beginPath(); x.ellipse(d * 0.05, d * 0.10, d * 0.52, d * 0.52 * flat, 0, 0, 7); x.fill(); x.fillStyle = '#083523'; x.beginPath(); x.ellipse(0, d * 0.055, d * 0.5, d * 0.5 * flat, 0, 0, 7); x.fill(); x.scale(1, flat); x.rotate(turn); x.drawImage(im, -d / 2, -d / 2, d, d); x.restore(); };

const flush = {
  size: [336, 292], turn: 0.62, from: [0, 60],
  words: { font: FACE, under: TXT, weight: 400, size: 0.92, big: '#fff1c4', small: '#8ff0bd', patch: [2, 18, 12], glow: 'rgba(255,205,110,.9)', at: [0, 8] },
  paint(v, P, T) {
    const back = T.layer(-W / 2 - 8, -H / 2 - 6, W / 2 + 8, H / 2 + 12, (x) => { x.shadowColor = 'rgba(0,0,0,.62)'; x.shadowBlur = 6 * T.R; x.shadowOffsetY = 2.6 * T.R; if (P.back) x.drawImage(P.back, -W / 2, -H / 2, W, H); else { rr(x, -W / 2, -H / 2, W, H, ROUND); x.fillStyle = '#0c4a34'; x.fill(); x.shadowColor = 'transparent'; x.strokeStyle = '#c79a4b'; x.lineWidth = 1.4; x.stroke(); } });
    const faces = NAME.map((n, j) => T.layer(-W / 2 - 8, -H / 2 - 6, W / 2 + 8, H / 2 + 12, (x) => { const c = T.layer(-W / 2 - 1, -H / 2 - 1, W / 2 + 1, H / 2 + 1, (y) => face(y, j, P)); x.shadowColor = 'rgba(0,0,0,.62)'; x.shadowBlur = 6 * T.R; x.shadowOffsetY = 2.6 * T.R; put(x, c); }));
    // the cloth: two gold lines, a place for every card, the pot, the shoe
    const cloth = T.layer(v.x0, v.y0, v.x1, v.y1, (x) => {
      for (const [r, w, a] of [[REACH - H / 2 - 33, 1.5, 0.62], [REACH - H / 2 - 36.5, 0.6, 0.45]]) { x.beginPath(); x.arc(HUB[0], HUB[1], r, -Math.PI / 2 - 0.47, -Math.PI / 2 + 0.47); x.strokeStyle = `rgba(240,207,134,${a})`; x.lineWidth = w; x.stroke(); }
      for (let j = 0; j < LOCK_COUNT; j++) { const [px, py] = place(j); x.save(); x.translate(px, py); x.rotate(lean(j)); rr(x, -W / 2 + 3, -H / 2 + 3, W - 6, H - 6, 5); x.strokeStyle = 'rgba(240,207,134,.28)'; x.lineWidth = 1; x.stroke(); x.restore(); }
      x.fillStyle = 'rgba(0,0,0,.34)'; x.beginPath(); x.ellipse(POT[0], POT[1] + 26, 86, 24, 0, 0, 7); x.fill();
    });
    const pot = T.layer(-90, -62, 90, 44, (x) => {
      if (P.heap) { const w = 158, h = (w * P.heap.naturalHeight) / P.heap.naturalWidth; x.drawImage(P.heap, -w / 2, 38 - h, w, h); return; }
      const st = (a, b, k, n) => { if (!P.chips) return; const w = 42 * k, h = 50 * k, q = n; x.save(); x.beginPath(); x.rect(a - w, b - h * q, w * 2, h * q + 2); x.clip(); x.restore(); x.drawImage(P.chips, a - w / 2, b - h, w, h); };
      st(-46, 18, 0.92, 1); st(48, 19, 0.88, 1); st(-14, 12, 1.12, 1); st(24, 13, 1.0, 1); st(-30, 30, 0.86, 1); st(6, 33, 0.94, 1); st(40, 33, 0.72, 1);
      for (const [a, b, d, r] of [[-62, 34, 26, 0.3], [-10, 38, 25, 1.2], [66, 33, 24, 2.1], [30, 40, 25, 0.9]]) chipAt(x, P.chip, a, b, d, r);
    });
    const shoe = T.layer(-44, -40, 44, 40, (x) => {
      x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 6 * T.R; x.shadowOffsetY = 3 * T.R; if (P.shoe) { const h = 66, w = (h * P.shoe.naturalWidth) / P.shoe.naturalHeight, k = Math.min(1, 80 / w); x.drawImage(P.shoe, (-w * k) / 2, 30 - h * k, w * k, h * k); return; }
      x.beginPath(); x.moveTo(-30, 28); x.lineTo(-22, -20); x.lineTo(30, -28); x.lineTo(33, 28); x.closePath(); const g = x.createLinearGradient(-30, -28, 30, 28); g.addColorStop(0, '#2c2f2c'); g.addColorStop(0.5, '#0c0e0d'); g.addColorStop(1, '#1b1e1c'); x.fillStyle = g; x.fill(); x.shadowColor = 'transparent'; x.strokeStyle = '#d9a94e'; x.lineWidth = 1.6; x.stroke();
      x.save(); x.beginPath(); x.moveTo(-20, 22); x.lineTo(-15, -13); x.lineTo(16, -18); x.lineTo(18, 22); x.closePath(); x.clip(); if (P.back) x.drawImage(P.back, -22, -22, 42, 58); x.restore(); x.beginPath(); x.moveTo(-20, 22); x.lineTo(-15, -13); x.lineTo(16, -18); x.lineTo(18, 22); x.closePath(); x.stroke();
    });
    const stack = P.chips ? T.layer(-17, -40, 17, 4, (x) => { x.fillStyle = 'rgba(0,0,0,.4)'; x.beginPath(); x.ellipse(1, 0, 16, 4, 0, 0, 7); x.fill(); x.drawImage(P.chips, -15.5, -37, 31, 37); }) : null;
    return { back, faces, cloth, pot, shoe, stack, chip: P.chip || null };
  },
  draw(x, S, A) {
    const { t, blk, open } = S; put(x, A.cloth);
    // light behind the hand as it wins
    if (open > 0) { x.save(); x.translate(0, -60); x.globalCompositeOperation = 'lighter'; x.rotate(t * 0.12); for (let i = 0; i < 14; i++) { x.rotate(Math.PI / 7); const g = x.createLinearGradient(0, 0, 0, -190); g.addColorStop(0, `rgba(255,214,120,${0.30 * open})`); g.addColorStop(1, 'rgba(255,214,120,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(-5, 0); x.lineTo(5, 0); x.lineTo(24, -190); x.lineTo(-24, -190); x.closePath(); x.fill(); } x.restore(); }
    let next = 0; while (next < LOCK_COUNT && S.step(next) > 0.5) next++;
    // the cards, from the first dealt. After a win they go back to the shoe, and come again
    for (let j = 0; j < LOCK_COUNT; j++) {
      const o = S.step(j), [px, py] = place(j), q = S.fresh, away = q < 0 || q > 3 || S.calm ? 0 : q < 1.05 ? EASE.io((q - 0.42 - 0.04 * j) / 0.42) : 1 - EASE.out((q - 1.1 - 0.17 * j) / 0.5);
      const hop = Math.sin(Math.PI * o) * 17, wave = blk > 0.9 && blk < CRACK.closed && !S.calm ? Math.max(0, Math.sin((blk - 0.95 - 0.13 * j) * 3.6)) * 9 * clamp(1.6 - (blk - 0.9) * 0.22, 0, 1) : 0;
      let up = hop + wave; if (j === next && blk < 0) { up += 7 * S.part(j); for (const r of S.runs) up += 5 * r.f * Math.sin(Math.min(1, r.age / 0.4) * Math.PI); }
      const a = lean(j) * (1 - away), cx = mix(px + Math.sin(lean(j)) * up, SHOE[0], away), cy = mix(py - Math.cos(lean(j)) * up, SHOE[1], away), k = mix(1, 0.44, away), c = Math.cos(Math.PI * o);
      x.save(); x.translate(cx, cy); x.rotate(a + away * 0.1); x.scale(Math.max(0.03, Math.abs(c)) * k * (1 + 0.05 * Math.sin(Math.PI * o)), k * (1 + 0.05 * Math.sin(Math.PI * o)));
      const L = c < 0 ? A.faces[j] : A.back; put(x, L); const dull = 0.30 * Math.sin(Math.PI * o); if (dull > 0.02) { x.globalAlpha = dull; rr(x, -W / 2, -H / 2, W, H, ROUND); x.fillStyle = '#02120b'; x.fill(); }
      if (c < 0 && (open > 0 || (j === next - 1 && o < 1))) { x.globalAlpha = Math.max(open * (0.55 + 0.35 * Math.sin(t * 5 + j)), 1 - o); rr(x, -W / 2, -H / 2, W, H, ROUND); x.strokeStyle = '#ffe6a4'; x.lineWidth = 2.4; x.stroke(); }
      x.restore();
    }
    // what each card takes
    if (S.view.labels && S.net > 0) for (let j = 0; j < LOCK_COUNT; j++) { const [px, py] = place(j, REACH - H / 2 - 14.5), on = S.step(j) > 0.5, last = j === LOCK_COUNT - 1; x.save(); x.translate(px, py); x.rotate(lean(j)); x.font = `700 ${Math.max(11, 9.5 * S.px)}px ${TXT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = on ? '#ffe9b4' : last ? '#f0cf86' : j === next ? '#eef7f0' : 'rgba(198,211,192,.72)'; if (on) { x.shadowColor = 'rgba(255,205,110,.9)'; x.shadowBlur = 7 * S.view.dpr * S.view.s; } x.fillText(S.diff(j), 0, 0, 56); if (last) { x.font = `700 ${Math.max(9, 8 * S.px)}px ${TXT}`; x.fillText(S.text.block, 0, 12, 56); } x.restore(); }
    // hands won, the shoe, the pot
    const n = Math.ceil(S.pile - 1e-6); if (n > 0 && A.stack) { for (let i = 0; i < Math.min(n, 3); i++) { const late = i === n - 1 ? 1 - clamp(S.pile - (n - 1), 0, 1) : 0; x.save(); x.globalAlpha = 1 - late; x.translate(WON[0] + [0, 22, 11][i], WON[1] + [0, 1, 12][i] - late * 60); put(x, A.stack); x.restore(); } if (n > 1) tag(x, `×${n}`, WON[0] + 10, WON[1] + 27, { font: TXT, size: 11 }); }
    put2(x, A.shoe, SHOE[0], SHOE[1]);
    const paid = blk > 0 ? EASE.io((blk - 1.7) / 1.4) * (blk > CRACK.shut ? 1 - EASE.io((blk - CRACK.shut) / 1.0) : 1) : 0; if (paid < 0.99) { x.save(); x.globalAlpha = 1 - paid; put2(x, A.pot, POT[0], POT[1] - 34 * paid); x.restore(); shine(x, POT[0], POT[1] - 4, 88, GOLD, 0.10 + 0.22 * S.f * S.f + 0.4 * (blk > 0 ? 1 - paid : 0)); }
    // a chip on the pot for every share, the better ones brighter
    for (const r of S.runs) { const q = r.age / 0.62; if (q >= 1.5) continue; const p = clamp(q, 0, 1), side = r.seed % 2 ? 1 : -1, tx = POT[0] + ((r.seed * 37) % 60) - 30, ty = POT[1] - 14 - ((r.seed * 17) % 14), px = mix(150 * side, tx, EASE.out(p)), py = mix(150, ty, p) - Math.sin(p * Math.PI) * 58; if (q < 1) chipAt(x, A.chip, px, py, 25, r.seed + p * 9, 0.42 + 0.3 * Math.sin(p * 8)); if (q > 0.85) shine(x, tx, ty, 16 + 46 * r.f, r.best ? GOLD : [150, 255, 205], (r.best ? 0.95 : 0.55) * (1 - (q - 0.85) / 0.65)); }
  },
};
const put2 = (x, L, px, py) => x.drawImage(L.c, L.x0 + px, L.y0 + py, L.w, L.h);
export const createFlush = stepScene(flush);
export const flushPictures = { back: '/roll/card.webp?v=2349badf', chip: '/roll/chip.webp?v=99f2199b', chips: '/roll/chips.webp?v=3f193fea' };
void rgba;
