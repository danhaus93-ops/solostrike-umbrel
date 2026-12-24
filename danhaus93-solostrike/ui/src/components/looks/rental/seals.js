// Jade Temple's rental card: a round door held by five carved seals. Each step breaks the
// next one, going round from the top, and the one at the top is the block. Between them runs
// a channel of liquid jade, as far as the best try came; every share sends a wave along it
// and lifts the fires in the bowls. A block breaks the last seal: the door parts, and behind
// it lies the treasure. Then it closes, and new seals grow on it.
import { EASE, clamp, drawMark, mix, rgba } from '../../rental/draw.js';
import { CRACK, LOCK_COUNT, circle, put, shine, stepScene, tag } from './steps.js';

const TAU = Math.PI * 2, TOP = -Math.PI / 2, FONT = "'Cinzel',serif", TXT = "'Philosopher','Cinzel',serif";
const OUT = 146, HOLE = 117, DOOR = 118.5, SEAL = 22.5, AT = 70, FLOW = 101.5, PIC = 295.2;         // the frame, its opening, the door, a seal and where they sit, the channel; how large the painted frame is
const JADE = [96, 255, 186], GOLD = [255, 214, 130], angle = (j) => TOP + ((j + 1) / LOCK_COUNT) * TAU, spot = (j, r = AT) => [Math.cos(angle(j)) * r, Math.sin(angle(j)) * r];

// a seal of its own making, until its picture is here
function plainSeal(x, j, P) {
  x.save(); circle(x, SEAL - 0.6); x.clip(); x.fillStyle = '#2c7a53'; x.fillRect(-SEAL, -SEAL, SEAL * 2, SEAL * 2); if (P.plaque) x.drawImage(P.plaque, j * 40, j * 26, 150, 150, -SEAL, -SEAL, SEAL * 2, SEAL * 2);
  const g = x.createRadialGradient(-7, -9, 2, 0, 0, SEAL); g.addColorStop(0, 'rgba(220,255,232,.55)'); g.addColorStop(0.5, 'rgba(120,220,160,.10)'); g.addColorStop(1, 'rgba(2,22,12,.78)'); x.fillStyle = g; x.fillRect(-SEAL, -SEAL, SEAL * 2, SEAL * 2); x.restore();
  for (const [r, w, c] of [[SEAL - 1, 2.4, '#7a531c'], [SEAL - 1, 1.2, '#f0cf86'], [SEAL - 5.4, 0.8, 'rgba(236,199,126,.85)']]) { circle(x, r); x.strokeStyle = c; x.lineWidth = w; x.stroke(); }
  x.strokeStyle = '#f0cf86'; x.fillStyle = '#f0cf86'; x.lineWidth = 1.7; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath();
  if (j === 0) for (let i = 0; i <= 60; i++) { const a = i * 0.21, r = 1 + i * 0.17; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  else if (j === 1) { x.moveTo(-10, 6); x.lineTo(-10, 3); x.lineTo(-6.5, 3); x.lineTo(-6.5, -1); x.lineTo(-3, -1); x.lineTo(-3, -6); x.lineTo(3, -6); x.lineTo(3, -1); x.lineTo(6.5, -1); x.lineTo(6.5, 3); x.lineTo(10, 3); x.lineTo(10, 6); x.closePath(); }
  else if (j === 2) { x.ellipse(0, 0, 11, 6, 0, 0, TAU); x.moveTo(3.6, 0); x.arc(0, 0, 3.6, 0, TAU); }
  else if (j === 3) for (const y of [-5, 0, 5]) { x.moveTo(-10, y); x.quadraticCurveTo(-5, y - 5, 0, y); x.quadraticCurveTo(5, y + 5, 10, y); }
  else { x.arc(0, 0, 4.4, 0, TAU); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; x.moveTo(Math.cos(a) * 7, Math.sin(a) * 7); x.lineTo(Math.cos(a) * 11.5, Math.sin(a) * 11.5); } }
  x.stroke();
}
// how a seal breaks: into four pieces
const SHARDS = [[0.3, 1.75], [1.75, 3.5], [3.5, 5.0], [5.0, 6.583]];

const seals = {
  size: [334, 300], turn: 0.55, from: [0, 0],
  words: { font: FONT, under: TXT, weight: 700, size: 0.76, big: '#f6e7bd', small: '#a5ffd0', patch: [3, 12, 8], glow: 'rgba(90,240,160,.9)', at: [0, 2] },
  paint(v, P, T) {
    const D = OUT + 4, R = T.R;
    const frame = T.disc(D, (x) => {                                // the ring round it, with nothing in it
      x.save(); circle(x, D); x.arc(0, 0, HOLE, 0, TAU, true); x.clip(); if (P.treasure) x.drawImage(P.treasure, -PIC / 2, -PIC / 2, PIC, PIC); else { const g = x.createLinearGradient(0, -D, 0, D); g.addColorStop(0, '#5b6a5c'); g.addColorStop(1, '#232d26'); x.fillStyle = g; x.fillRect(-D, -D, 2 * D, 2 * D); } x.restore();
      circle(x, HOLE + 0.8); x.strokeStyle = 'rgba(4,10,7,.75)'; x.lineWidth = 2; x.stroke();
    });
    const shade = T.disc(HOLE + 1, (x) => { const g = x.createRadialGradient(0, 0, HOLE - 15, 0, 0, HOLE); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)'); circle(x, HOLE); x.fillStyle = g; x.fill(); });
    const inside = T.disc(HOLE + 1, (x) => { circle(x, HOLE); x.clip(); x.fillStyle = '#1a1206'; x.fillRect(-D, -D, 2 * D, 2 * D); if (P.treasure) x.drawImage(P.treasure, -PIC / 2, -PIC / 2, PIC, PIC); });
    // the door: the channel is cut into it, and a round bed for every seal
    const door = T.disc(DOOR + 1, (x) => {
      circle(x, DOOR); x.save(); x.clip(); if (P.door) { const k = (DOOR * 2 * 720) / 710; x.drawImage(P.door, -k / 2, -k / 2, k, k); } else { x.fillStyle = '#3a4a3f'; x.fillRect(-DOOR, -DOOR, DOOR * 2, DOOR * 2); } x.fillStyle = 'rgba(4,14,9,.30)'; x.fillRect(-DOOR, -DOOR, DOOR * 2, DOOR * 2); x.restore();
      for (const [w, c] of [[11.5, '#6d4a18'], [10.2, '#d9b062'], [7.8, '#0b1a11']]) { circle(x, FLOW); x.strokeStyle = c; x.lineWidth = w; x.stroke(); }
      for (let j = 0; j < LOCK_COUNT; j++) { const [a, b] = spot(j); for (const [r, c] of [[SEAL + 5, '#4a3414'], [SEAL + 4, '#d9b062'], [SEAL + 2, '#07120c']]) { circle(x, r, a, b); x.fillStyle = c; x.fill(); } const [c1, d1] = spot(j, FLOW), [c0, d0] = spot(j, AT + SEAL); x.beginPath(); x.moveTo(c0, d0); x.lineTo(c1, d1); x.strokeStyle = '#d9b062'; x.lineWidth = 7; x.stroke(); x.strokeStyle = '#07120c'; x.lineWidth = 4.6; x.stroke(); }
      circle(x, 27); x.fillStyle = '#4a3414'; x.fill(); circle(x, 26); x.fillStyle = '#d9b062'; x.fill(); circle(x, 23.6); x.save(); x.clip(); x.fillStyle = '#123c29'; x.fillRect(-24, -24, 48, 48); if (P.plaque) x.drawImage(P.plaque, -30, -30, 60, 60); const g = x.createRadialGradient(-6, -8, 2, 0, 0, 24); g.addColorStop(0, 'rgba(210,255,226,.35)'); g.addColorStop(1, 'rgba(2,18,10,.75)'); x.fillStyle = g; x.fillRect(-24, -24, 48, 48); x.restore();
    });
    const one = (j, on) => T.disc(SEAL + 1, (x) => { circle(x, SEAL); x.save(); x.clip(); const im = P[`seal${j + 1}`]; if (im) x.drawImage(im, -SEAL, -SEAL, SEAL * 2, SEAL * 2); else plainSeal(x, j, P); if (!on) { x.fillStyle = 'rgba(6,16,11,.46)'; x.fillRect(-SEAL, -SEAL, SEAL * 2, SEAL * 2); } x.restore(); }, 1.25);
    const mark = T.disc(26, (x) => { x.scale(27, 27); x.fillStyle = '#e9ffe9'; drawMark(x); }), markDim = T.disc(26, (x) => { x.scale(27, 27); x.fillStyle = '#e3bd74'; drawMark(x); });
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
    // the door, in two halves
    x.save(); circle(x, HOLE + 0.4); x.clip();
    for (const s of [-1, 1]) {
      x.save(); x.translate(s * open * (DOOR + 6), 0); x.beginPath(); x.rect(s < 0 ? -DOOR - 2 : 0, -DOOR - 2, DOOR + 2, DOOR * 2 + 4); x.clip(); put(x, A.door);
      // liquid jade in the channel, as far as the best try came
      const lit = S.f * TAU, gold = blk > 0.4 ? clamp((blk - 0.4) * 3, 0, 1) : 0; if (S.f > 0.004) for (const [w, c] of [[7.4, gold ? 'rgba(255,196,84,.95)' : 'rgba(18,150,92,.95)'], [4.2, gold ? 'rgba(255,232,160,.95)' : 'rgba(110,255,186,.95)'], [1.5, 'rgba(240,255,246,.9)']]) { x.beginPath(); x.arc(0, 0, FLOW, TOP, TOP + lit); x.strokeStyle = c; x.lineWidth = w; x.lineCap = 'butt'; x.stroke(); }
      for (const r of S.runs) { const go = 0.16 + 0.5 * r.f, q = r.age / go, to = r.f * TAU, head = TOP + to * EASE.out(Math.min(1, q)), a = q < 1 ? 1 : Math.exp(-(r.age - go) * (r.best ? 2 : 5)); if (a < 0.03) continue; x.save(); x.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(0, 0, FLOW, Math.max(TOP, head - 0.62 * (1 - i / 9)), head); x.strokeStyle = r.best ? `rgba(255,220,130,${0.17 * a})` : `rgba(130,255,200,${0.15 * a})`; x.lineWidth = 7.4; x.stroke(); } x.restore(); shine(x, Math.cos(head) * FLOW, Math.sin(head) * FLOW, 20, r.best ? GOLD : JADE, 0.9 * a); }
      for (let j = 0; j < LOCK_COUNT; j++) if (S.step(j) > 0.5) { const [a, b] = spot(j, FLOW), [c, d] = spot(j, AT + SEAL); x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.strokeStyle = 'rgba(120,255,190,.95)'; x.lineWidth = 3.4; x.stroke(); }
      const wake = clamp(S.f * 0.7 + lift + (blk > 0 ? 1 : 0), 0, 1); put(x, A.markDim); x.globalAlpha = wake; put(x, A.mark); x.globalAlpha = 1; shine(x, 0, 0, 34, blk > 0 ? GOLD : JADE, 0.55 * wake); x.restore();
    }
    // the seals. Whole they are dim; broken, light comes through between the pieces
    const gone = clamp(1 - open * 2.4, 0, 1); if (gone > 0) for (let j = 0; j < LOCK_COUNT; j++) {
      const [px, py] = spot(j), o = S.step(j), b = EASE.out(clamp((o - 0.35) / 0.65, 0, 1)); x.save(); x.globalAlpha = gone; x.translate(px, py); const shake = o > 0 && o < 0.6 && !S.calm ? Math.sin(t * 70) * 1.3 * o : 0; x.translate(shake, 0);
      if (b <= 0) { let next = j === 0 || S.step(j - 1) > 0.5; const heat = next ? S.part(j) : 0; put(x, A.off[j]); if (heat > 0.02) { x.globalAlpha = gone * heat * 0.85; put(x, A.on[j]); } }
      else { shine(x, 0, 0, SEAL * 1.75, JADE, 0.62 * b * gone); circle(x, SEAL + 1); x.fillStyle = rgba([150, 255, 206], 0.95 * b); x.fill(); for (const [k, [a0, a1]] of SHARDS.entries()) { const m = (a0 + a1) / 2, d = (1.7 + (k % 2) * 0.9) * b; x.save(); x.translate(Math.cos(m) * d, Math.sin(m) * d); x.rotate((k % 2 ? 0.05 : -0.04) * b); x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, SEAL + 2, a0, a1); x.closePath(); x.clip(); put(x, A.on[j]); x.restore(); } }
      const hit = o > 0.35 && o < 1 ? 1 - (o - 0.35) / 0.65 : 0; if (hit > 0) shine(x, 0, 0, 46, [220, 255, 236], hit); x.restore();
    }
    if (S.view.labels && S.net > 0 && gone > 0) { x.save(); x.globalAlpha = gone; for (let j = 0; j < LOCK_COUNT; j++) { const [px, py] = spot(j), on = S.step(j) > 0.5, last = j === LOCK_COUNT - 1; tag(x, S.diff(j), px, py + (last ? 27 : 28), { font: TXT, size: Math.max(9.6, 9 * S.px), pad: 3.6, fill: 'rgba(4,14,9,.88)', line: on ? 'rgba(120,255,190,.9)' : last ? 'rgba(236,199,126,.95)' : 'rgba(236,199,126,.42)', ink: on ? '#c9ffe2' : last ? '#f6dc9a' : '#cdd8c6' }); } x.restore(); }
    put(x, A.shade); x.restore(); put(x, A.frame);
    void mix; void CRACK;
  },
};
export const createSeals = stepScene(seals);
export const sealPictures = { treasure: '/jade/treasure.webp?v=c8a0f675', door: '/jade/door.webp?v=f7801874', bowl: '/jade/bowl.webp?v=3864884f', flame: '/jade/flame.webp?v=10d1a283', jaguar: '/jade/jaguar.webp?v=24dd55e8', plaque: '/jade/plaque.webp?v=6ee14640' };
