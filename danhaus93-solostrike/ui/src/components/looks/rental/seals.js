// Jade Temple's rental card: a round stone door held by five carved seals. Each step breaks
// the next one, going round from the top, and the one at the top is the block. Round them
// runs a channel of liquid jade, as far as the best try came; every share sends a wave along
// it and lifts the fires in the bowls. A block breaks the last seal: the stone rolls aside,
// and behind it lies the treasure. Then it rolls back, and new seals grow on it. Painted by
// Gemini for Gavin.
import { EASE, clamp, drawMark, rgba, rng } from '../../rental/draw.js';
import { LOCK_COUNT, circle, put, shine, stepScene, tag } from './steps.js';

const TAU = Math.PI * 2, TOP = -Math.PI / 2, FONT = "'Cinzel',serif", TXT = "'Philosopher','Cinzel',serif";
const OUT = 146, HOLE = 117, DOOR = 118.5, SEAL = 30.5, AT = 64, FLOW = 105, PIC = 295.2, ROLL = 252;      // the frame, its opening, the door, a seal and where they sit, the channel; how large the painted frame is, how far the stone rolls
const JADE = [96, 255, 186], GOLD = [255, 214, 130], angle = (j) => TOP + ((j + 1) / LOCK_COUNT) * TAU, spot = (j, r = AT) => [Math.cos(angle(j)) * r, Math.sin(angle(j)) * r];

// how a seal breaks: cracks run from near its middle to the rim, no two seals alike; each piece as its outline and the way it goes
const CRACKS = Array.from({ length: LOCK_COUNT }, (_, j) => {
  const g = rng(31 + j * 7), n = 5, from = g() * TAU, mid = [(g() - 0.5) * 9, (g() - 0.5) * 9], lines = Array.from({ length: n }, (_v, k) => { const a = from + ((k + (g() - 0.5) * 0.55) * TAU) / n; return { a, at: [7, 13, 19, 26, 37].map((r, i) => { const o = (g() - 0.5) * (i < 4 ? 8 : 2); return [Math.cos(a) * r - Math.sin(a) * o, Math.sin(a) * r + Math.cos(a) * o]; }) }; });
  return lines.map((l, k) => { const m = lines[(k + 1) % n], to = k === n - 1 ? m.a + TAU : m.a, rim = [0.25, 0.5, 0.75].map((q) => { const a = l.a + (to - l.a) * q; return [Math.cos(a) * 42, Math.sin(a) * 42]; }), way = (l.a + to) / 2; return { way, far: 1.0 + g() * 1.1, turn: (g() - 0.5) * 0.09, line: [mid, ...l.at, ...rim, ...[...m.at].reverse()] }; });
});

const seals = {
  size: [334, 300], turn: 0.55, from: [0, 0], lands: (f) => 0.16 + 0.5 * f, spot: (r) => [Math.cos(TOP + r.f * TAU) * 78, Math.sin(TOP + r.f * TAU) * 78],
  words: { font: FONT, under: TXT, weight: 700, size: 0.76, big: '#f6e7bd', small: '#a5ffd0', patch: [3, 12, 8], glow: 'rgba(90,240,160,.9)', at: [0, 2] },
  paint(v, P, T) {
    const D = OUT + 4, R = T.R;
    const frame = T.disc(D, (x) => {                                // the ring round it, with nothing in it
      x.save(); circle(x, D); x.arc(0, 0, HOLE, 0, TAU, true); x.clip(); if (P.treasure) x.drawImage(P.treasure, -PIC / 2, -PIC / 2, PIC, PIC); else { const g = x.createLinearGradient(0, -D, 0, D); g.addColorStop(0, '#5b6a5c'); g.addColorStop(1, '#232d26'); x.fillStyle = g; x.fillRect(-D, -D, 2 * D, 2 * D); } x.restore();
      circle(x, HOLE + 0.8); x.strokeStyle = 'rgba(4,10,7,.75)'; x.lineWidth = 2; x.stroke();
    });
    const shade = T.disc(HOLE + 1, (x) => { const g = x.createRadialGradient(0, 0, HOLE - 15, 0, 0, HOLE); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)'); circle(x, HOLE); x.fillStyle = g; x.fill(); });
    const inside = T.disc(HOLE + 1, (x) => { circle(x, HOLE); x.clip(); x.fillStyle = '#1a1206'; x.fillRect(-D, -D, 2 * D, 2 * D); if (P.treasure) x.drawImage(P.treasure, -PIC / 2, -PIC / 2, PIC, PIC); });
    // the stone: its painted middle, larger than life, so that the seals cover the sockets; the channel cut into it, and a bed for every seal
    const door = T.disc(DOOR + 1, (x) => {
      circle(x, DOOR); x.save(); x.clip(); if (P.stone) { const k = DOOR * 2 * 1.31; x.drawImage(P.stone, -k / 2, -k / 2, k, k); } else { x.fillStyle = '#55534a'; x.fillRect(-DOOR, -DOOR, DOOR * 2, DOOR * 2); }
      const e = x.createRadialGradient(-30, -44, 30, 0, 0, DOOR); e.addColorStop(0, 'rgba(255,248,225,.10)'); e.addColorStop(0.6, 'rgba(0,0,0,.06)'); e.addColorStop(1, 'rgba(0,0,0,.55)'); x.fillStyle = e; x.fillRect(-DOOR, -DOOR, DOOR * 2, DOOR * 2); x.restore();
      for (const [w, c] of [[11.5, '#4f3611'], [10.2, '#caa056'], [7.8, '#0b1a11']]) { circle(x, FLOW); x.strokeStyle = c; x.lineWidth = w; x.stroke(); }
      for (let j = 0; j < LOCK_COUNT; j++) { const [a, b] = spot(j), [c1, d1] = spot(j, FLOW), [c0, d0] = spot(j, AT + SEAL - 2); x.beginPath(); x.moveTo(c0, d0); x.lineTo(c1, d1); x.strokeStyle = '#caa056'; x.lineWidth = 9; x.stroke(); x.strokeStyle = '#07120c'; x.lineWidth = 6.2; x.stroke(); x.save(); x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 5 * R; x.shadowOffsetY = 2 * R; circle(x, SEAL + 3.6, a, b); x.fillStyle = '#4f3611'; x.fill(); x.restore(); for (const [r, c] of [[SEAL + 3, '#caa056'], [SEAL + 1.4, '#07120c']]) { circle(x, r, a, b); x.fillStyle = c; x.fill(); } }
      circle(x, 25.4); x.fillStyle = '#4f3611'; x.fill(); circle(x, 24.6); x.fillStyle = '#caa056'; x.fill(); circle(x, 22.8); x.save(); x.clip(); x.fillStyle = '#123c29'; x.fillRect(-24, -24, 48, 48); if (P.plaque) x.drawImage(P.plaque, -30, -30, 60, 60); const g = x.createRadialGradient(-6, -8, 2, 0, 0, 23); g.addColorStop(0, 'rgba(210,255,226,.35)'); g.addColorStop(1, 'rgba(2,18,10,.75)'); x.fillStyle = g; x.fillRect(-24, -24, 48, 48); x.restore();
    });
    const one = (j, on) => T.disc(SEAL + 1, (x) => { circle(x, SEAL); x.save(); x.clip(); const im = P[`seal${j + 1}`]; if (im) x.drawImage(im, -SEAL - 0.4, -SEAL - 0.4, SEAL * 2 + 0.8, SEAL * 2 + 0.8); else { x.fillStyle = '#2c7a53'; x.fillRect(-SEAL, -SEAL, SEAL * 2, SEAL * 2); } if (!on) { x.fillStyle = 'rgba(6,16,11,.40)'; x.fillRect(-SEAL, -SEAL, SEAL * 2, SEAL * 2); } x.restore(); }, 1.25);
    const mark = T.disc(26, (x) => { x.scale(25, 25); x.fillStyle = '#e9ffe9'; drawMark(x); }), markDim = T.disc(26, (x) => { x.scale(25, 25); x.fillStyle = '#e3bd74'; drawMark(x); });
    return { frame, shade, inside, door, on: [0, 1, 2, 3, 4].map((j) => one(j, true)), off: [0, 1, 2, 3, 4].map((j) => one(j, false)), mark, markDim, bowl: P.bowl || null, flame: P.flame || null, idol: P.jaguar || null, R };
  },
  draw(x, S, A) {
    const { t, blk, open } = S;
    // the bowls and their fires
    let lift = 0; for (const r of S.runs) lift = Math.max(lift, r.f * Math.exp(-r.age * 2.6)); if (S.view.r > 156) for (const s of [-1, 1]) {
      const px = 139 * s, py = 126, w = 46; if (A.bowl) x.drawImage(A.bowl, px - w / 2, py - 14, w, (w * 273) / 330);
      const h = 26 + 26 * S.f + 34 * lift + 30 * Math.max(0, open); shine(x, px, py - h * 0.4, h * 1.25, JADE, 0.30 + 0.35 * lift); if (A.flame) { const fw = A.flame.naturalWidth / 12, i = S.calm ? 3 : Math.floor(t * 13 + (s > 0 ? 5 : 0)) % 12; x.drawImage(A.flame, i * fw, 0, fw, A.flame.naturalHeight, px - h / 3, py - 6 - h * 0.92, h / 1.5, h); }
    }
    // doors opened before: an idol for each
    const n = Math.ceil(S.pile - 1e-6); if (n > 0 && A.idol && S.view.r > 156) { for (let i = 0; i < Math.min(n, 2); i++) { const late = i === n - 1 ? 1 - clamp(S.pile - (n - 1), 0, 1) : 0; x.save(); x.globalAlpha = 1 - late; x.drawImage(A.idol, -156 + i * 19, -142 - late * 30, 25, 42); x.restore(); } if (n > 1) tag(x, `×${n}`, -139, -93, { font: TXT, size: 10.5 }); }
    if (open > 0) { put(x, A.inside); shine(x, 0, 12, 120, GOLD, 0.34 * open); }
    // the stone, rolling aside into the wall
    x.save(); circle(x, HOLE + 0.4); x.clip(); const roll = open * ROLL;
    if (open > 0 && open < 1) { const g = x.createRadialGradient(roll - 5, 3, DOOR - 6, roll - 5, 3, DOOR + 15); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(-DOOR, -DOOR, DOOR * 2, DOOR * 2); }
    if (open < 1) {
      x.save(); x.translate(roll, 0); x.rotate(roll / DOOR); put(x, A.door);
      // liquid jade in the channel, as far as the best try came
      const lit = S.f * TAU, gold = blk > 0.4 ? clamp((blk - 0.4) * 3, 0, 1) : 0; if (S.f > 0.004) for (const [w, c] of [[7.4, gold ? 'rgba(255,196,84,.95)' : 'rgba(18,150,92,.95)'], [4.2, gold ? 'rgba(255,232,160,.95)' : 'rgba(110,255,186,.95)'], [1.5, 'rgba(240,255,246,.9)']]) { x.beginPath(); x.arc(0, 0, FLOW, TOP, TOP + lit); x.strokeStyle = c; x.lineWidth = w; x.lineCap = 'butt'; x.stroke(); }
      for (const r of S.runs) { const go = 0.16 + 0.5 * r.f, q = r.age / go, to = r.f * TAU, head = TOP + to * EASE.out(Math.min(1, q)), a = q < 1 ? 1 : Math.exp(-(r.age - go) * (r.best ? 2 : 5)); if (a < 0.03) continue; x.save(); x.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(0, 0, FLOW, Math.max(TOP, head - 0.62 * (1 - i / 9)), head); x.strokeStyle = r.best ? `rgba(255,220,130,${0.17 * a})` : `rgba(130,255,200,${0.15 * a})`; x.lineWidth = 7.4; x.stroke(); } x.restore(); shine(x, Math.cos(head) * FLOW, Math.sin(head) * FLOW, 20, r.best ? GOLD : JADE, 0.9 * a); }
      for (let j = 0; j < LOCK_COUNT; j++) if (S.step(j) > 0.5) { const [a, b] = spot(j, FLOW), [c, d] = spot(j, AT + SEAL); x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.strokeStyle = 'rgba(120,255,190,.95)'; x.lineWidth = 3.4; x.stroke(); }
      const wake = clamp(S.f * 0.7 + lift + (blk > 0 ? 1 : 0), 0, 1); put(x, A.markDim); x.globalAlpha = wake; put(x, A.mark); x.globalAlpha = 1; shine(x, 0, 0, 34, blk > 0 ? GOLD : JADE, 0.55 * wake); x.restore();
    }
    // the seals. Whole they are dim; broken, light comes through between the pieces
    const gone = clamp(1 - open * 2.4, 0, 1), aside = roll / DOOR; if (gone > 0) for (let j = 0; j < LOCK_COUNT; j++) {
      const [px, py] = spot(j), o = S.step(j), b = EASE.out(clamp((o - 0.35) / 0.65, 0, 1)); x.save(); x.globalAlpha = gone; x.translate(roll, 0); x.rotate(aside); x.translate(px, py); const shake = o > 0 && o < 0.6 && !S.calm ? Math.sin(t * 70) * 1.3 * o : 0; x.translate(shake, 0);
      if (b <= 0) { let next = j === 0 || S.step(j - 1) > 0.5; const heat = next ? S.part(j) : 0; put(x, A.off[j]); if (heat > 0.02) { x.globalAlpha = gone * heat * 0.85; put(x, A.on[j]); } }
      else { shine(x, 0, 0, SEAL * 1.75, JADE, 0.62 * b * gone); circle(x, SEAL + 1); x.fillStyle = rgba([150, 255, 206], 0.95 * b); x.fill(); for (const c of CRACKS[j]) { x.save(); x.translate(Math.cos(c.way) * c.far * b, Math.sin(c.way) * c.far * b); x.rotate(c.turn * b); x.beginPath(); for (const p of c.line) x.lineTo(p[0], p[1]); x.closePath(); x.clip(); put(x, A.on[j]); x.restore(); } }
      const hit = o > 0.35 && o < 1 ? 1 - (o - 0.35) / 0.65 : 0; if (hit > 0) shine(x, 0, 0, 46, [220, 255, 236], hit); x.restore();
    }
    if (S.view.labels && S.net > 0 && open < 0.05) { x.save(); x.globalAlpha = 1 - open * 20; for (let j = 0; j < LOCK_COUNT; j++) { const [px, py] = spot(j), on = S.step(j) > 0.5, last = j === LOCK_COUNT - 1; tag(x, S.diff(j), px, py + SEAL + (last ? 1 : 1.5), { font: TXT, size: Math.max(9.6, 9 * S.px), pad: 3.6, fill: 'rgba(4,14,9,.88)', line: on ? 'rgba(120,255,190,.9)' : last ? 'rgba(236,199,126,.95)' : 'rgba(236,199,126,.42)', ink: on ? '#c9ffe2' : last ? '#f6dc9a' : '#cdd8c6' }); if (last) tag(x, S.text.block, px, py - SEAL - 1, { font: TXT, size: Math.max(8.6, 8.2 * S.px), pad: 3.6, fill: 'rgba(4,14,9,.88)', line: 'rgba(236,199,126,.95)', ink: '#f6dc9a' }); } x.restore(); }
    put(x, A.shade); x.restore(); put(x, A.frame);
  },
};
export const createSeals = stepScene(seals);
export const sealPictures = { treasure: '/jade/treasure.webp?v=c8a0f675', stone: '/jade/roundstone.webp?v=b1ee43dc', bowl: '/jade/bowl.webp?v=3864884f', flame: '/jade/flame.webp?v=10d1a283', jaguar: '/jade/jaguar.webp?v=24dd55e8', plaque: '/jade/plaque.webp?v=6ee14640', seal1: '/jade/seal1.webp?v=56e73409', seal2: '/jade/seal2.webp?v=f97fc1cd', seal3: '/jade/seal3.webp?v=91f940da', seal4: '/jade/seal4.webp?v=2570ccfc', seal5: '/jade/seal5.webp?v=ce4a9744' };
