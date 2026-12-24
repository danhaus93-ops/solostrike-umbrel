// Steampunk's rental card on LoneStrike Cash, tried out: a boiler under pressure. Its five
// valves are the five steps; each opens the next one, and the needle climbs towards the red.
// Every share stokes the fire and sends a puff up the stack. A block is a full head of steam:
// the needle goes into the red, the whistle blows, and the stack throws out bills. Then the
// pressure is let off, the valves close, and the fire is lit again.
import { EASE, clamp, drawMark, rng, rr } from '../../rental/draw.js';
import { CRACK, LOCK_COUNT, circle, put, shine, stepScene, tag } from './steps.js';

const TAU = Math.PI * 2, FONT = "'Chakra Petch',sans-serif", MINT = [110, 245, 195], GOLD = [255, 206, 112], FIRE = [255, 146, 48];
// the boiler's middle and size, its gauge (and the radius of the dial), the fire door, the stack's mouth, the pipe with the valves
const BY = -12, BR = 97, GY = -22, G = 68, DIAL = 48, DOOR = [0, 63, 62, 27], TOP = -140, PIPE = 113, VY = 104, VR = 19.5, vx = (j) => (j - 2) * 64;
const GREEN = ['#04211a', '#0f5b43', '#2c9671', '#b4f5da'], BRASS = ['#3a240a', '#9c6e2d', '#d9aa58', '#fff1c6'], IRON = ['#0b0f0e', '#2f3634', '#59625f', '#c3cdc9'], RED = ['#2c0805', '#8e2418', '#c9462f', '#ffc2ad'];
const across = (x, x0, y0, x1, y1, c) => { const g = x.createLinearGradient(x0, y0, x1, y1); for (const [q, k] of [[0, c[0]], [0.12, c[1]], [0.30, c[2]], [0.38, c[3]], [0.47, c[2]], [0.72, c[1]], [1, c[0]]]) g.addColorStop(q, k); return g; };
// a pipe along a path: dark below, light along its upper side
const pipe = (x, path, w, c) => { for (const [k, col, up] of [[1.16, 'rgba(0,0,0,.6)', 0], [1, c[0], 0], [0.82, c[1], -0.04], [0.5, c[2], -0.12], [0.16, c[3], -0.22]]) { x.save(); x.translate(up * w * 0.5, up * w); x.beginPath(); path(x); x.lineWidth = w * k; x.strokeStyle = col; x.lineJoin = 'round'; x.stroke(); x.restore(); } };
const rivet = (x, px, py, r, c = BRASS) => { const g = x.createRadialGradient(px - r * 0.35, py - r * 0.45, r * 0.1, px, py, r); g.addColorStop(0, c[3]); g.addColorStop(0.4, c[2]); g.addColorStop(0.85, c[1]); g.addColorStop(1, c[0]); x.fillStyle = 'rgba(0,0,0,.5)'; circle(x, r * 1.12, px + r * 0.2, py + r * 0.35); x.fill(); x.fillStyle = g; circle(x, r, px, py); x.fill(); };
// years of heat and verdigris on a finished part; only where there is some of it
const aged = (T, L, P, seed, much = 1) => T.layer(L.x0, L.y0, L.x0 + L.w, L.y0 + L.h, (x) => {
  put(x, L); const n = rng(seed), l = L.x0, t = L.y0, w = L.w, h = L.h; x.save(); x.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 26 * much; i++) { const px = l + n() * w, py = t + n() * h, r = 5 + n() * 20, g = x.createRadialGradient(px, py, 0, px, py, r), c = n() < 0.55 ? '196,120,56' : '4,24,18'; g.addColorStop(0, `rgba(${c},${0.24 * much})`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); }
  if (P.iron) { x.globalCompositeOperation = 'overlay'; x.globalAlpha = 0.62 * much; for (let a = l; a < l + w; a += 118) for (let b = t; b < t + h; b += 118) x.drawImage(P.iron, a, b, 118, 118); } x.restore(); x.globalCompositeOperation = 'destination-in'; put(x, L); x.globalCompositeOperation = 'source-over';
});
const band = (x, l, t, w, h, c, r = 1.5) => { rr(x, l, t, w, h, r); x.fillStyle = across(x, l, 0, l + w, 0, c); x.fill(); x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 0.8; x.stroke(); x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(l + 1, t + 0.8, w - 2, 0.9); };
const angle = (p) => ((135 + 270 * p) * Math.PI) / 180;

function handwheel(x, c) {
  x.save(); x.lineCap = 'round'; for (let i = 0; i < 5; i++) { x.save(); x.rotate((i / 5) * TAU); for (const [w, k, o] of [[5.2, 'rgba(0,0,0,.6)', 0], [4.2, c[0], 0], [3, c[1], -0.3], [1.3, c[2], -0.8]]) { x.beginPath(); x.moveTo(5 , o); x.quadraticCurveTo(10, 2.4 + o, VR - 3.6, o); x.lineWidth = w; x.strokeStyle = k; x.stroke(); } x.restore(); } x.restore();
  for (const [w, k] of [[7.4, 'rgba(0,0,0,.65)'], [6.2, c[0]], [5, c[1]], [2.8, c[2]]]) { circle(x, VR - 3.1); x.lineWidth = w; x.strokeStyle = k; x.stroke(); } for (const [a, b] of [[3.5, 5.1], [0.5, 1.3]]) { x.beginPath(); x.arc(0, 0, VR - 2.4, a, b); x.lineWidth = 1.2; x.strokeStyle = c[3]; x.globalAlpha = 0.85; x.stroke(); x.globalAlpha = 1; }
  x.beginPath(); for (let i = 0; i < 6; i++) x.lineTo(Math.cos((i / 6) * TAU) * 8.4, Math.sin((i / 6) * TAU) * 8.4); x.closePath(); x.fillStyle = across(x, -8, -8, 8, 8, BRASS); x.fill(); x.strokeStyle = '#241504'; x.lineWidth = 0.9; x.stroke(); circle(x, 5.6); x.fillStyle = '#07130e'; x.fill();
}

const steam = {
  size: [336, 292], turn: 0.75, from: [0, TOP],
  // out of the stack, and down over everything
  fly: (b, a, q) => [Math.cos(b.a) * b.v * 0.6 * a * (0.55 + 0.6 * q), TOP - (44 + b.up * 0.6) * a + 76 * a * a],
  words: { font: FONT, under: FONT, weight: 700, size: 0.92, big: '#fff0c8', small: '#8ff5cb', patch: [3, 14, 10], glow: 'rgba(255,190,90,.9)', at: [0, -16] },
  paint(v, P, T) {
    const R = T.R, dim = (im, r) => (im ? T.disc(r, (x) => { x.drawImage(im, -r, -r, r * 2, r * 2); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(3,14,10,.66)'; x.fillRect(-r, -r, r * 2, r * 2); }) : null);
    const pipes = T.layer(-168, -24, 168, 130, (x) => {
      for (const s of [-1, 1]) pipe(x, (y) => { y.moveTo(s * 80, 2); y.lineTo(s * 140, 2); y.quadraticCurveTo(s * 153, 2, s * 153, 15); y.lineTo(s * 153, PIPE - 13); y.quadraticCurveTo(s * 153, PIPE, s * 140, PIPE); y.lineTo(0, PIPE); }, 13, GREEN);
      for (const s of [-1, 1]) for (const [px, py, w, h] of [[s * 104, 2, 7, 19], [s * 153, 50, 19, 7], [s * 153, 58, 19, 7]]) { rr(x, px - w / 2, py - h / 2, w, h, 1.5); x.fillStyle = w > h ? across(x, px - w / 2, 0, px + w / 2, 0, BRASS) : across(x, 0, py - h / 2, 0, py + h / 2, BRASS); x.fill(); x.strokeStyle = 'rgba(0,0,0,.65)'; x.lineWidth = 0.8; x.stroke(); }
      for (let j = 0; j < LOCK_COUNT; j++) { for (const s of [-1, 1]) { rr(x, vx(j) + s * 15 - 3, PIPE - 9.5, 6, 19, 1.4); x.fillStyle = across(x, 0, PIPE - 9.5, 0, PIPE + 9.5, BRASS); x.fill(); x.strokeStyle = 'rgba(0,0,0,.65)'; x.lineWidth = 0.8; x.stroke(); } }
    });
    const boiler = T.layer(-124, -154, 124, 106, (x) => {
      x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 9 * R; x.shadowOffsetY = 4 * R;
      // the saddle it lies in, the stack with its crown
      x.beginPath(); x.moveTo(-82, 98); x.lineTo(-64, 58); x.lineTo(64, 58); x.lineTo(82, 98); x.closePath(); x.fillStyle = across(x, 0, 58, 0, 118, IRON); x.fill(); rr(x, -94, 92, 188, 10, 2); x.fillStyle = across(x, 0, 90, 0, 106, IRON); x.fill();
      rr(x, -21, TOP + 6, 42, 60, 2); x.fillStyle = across(x, -21, 0, 21, 0, GREEN); x.fill(); x.shadowColor = 'transparent';
      x.beginPath(); x.moveTo(-24, TOP + 13); x.lineTo(-31, TOP - 3); x.lineTo(31, TOP - 3); x.lineTo(24, TOP + 13); x.closePath(); x.fillStyle = across(x, -30, 0, 30, 0, BRASS); x.fill(); x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 0.8; x.stroke(); band(x, -33, TOP - 7, 66, 6.5, BRASS, 3); band(x, -24, TOP + 13, 48, 5, BRASS); band(x, -27, BY - BR - 1, 54, 9, BRASS); for (const px of [-20, -7, 7, 20]) rivet(x, px, BY - BR + 3.6, 1.7);
      // the safety valve on the left shoulder, the whistle on the right
      x.save(); x.translate(-68, BY - 70); x.rotate(-0.30); band(x, -5, -24, 10, 28, BRASS); band(x, -8, -8, 16, 5, BRASS); band(x, -7, -28, 14, 5, GREEN); pipe(x, (y) => { y.moveTo(3, -29); y.lineTo(-31, -31); }, 3.4, IRON); rivet(x, -31, -31, 6.4, IRON); x.restore();
      x.save(); x.translate(68, BY - 70); x.rotate(0.30); band(x, -3.4, -14, 6.8, 18, BRASS); band(x, -8, -18, 16, 5, BRASS); band(x, -7, -45, 14, 24, BRASS, 3); x.fillStyle = '#0a0602'; x.fillRect(-6, -23, 12, 2.6); x.beginPath(); x.ellipse(0, -45, 7, 5.4, 0, Math.PI, 0); x.fillStyle = across(x, -7, 0, 7, 0, BRASS); x.fill(); rivet(x, 0, -52, 2.8); x.restore();
      // the boiler itself, end on: a riveted flange, the plate, its stays
      x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 8 * R; x.shadowOffsetY = 3 * R; circle(x, BR, 0, BY); const f = x.createLinearGradient(-70, BY - 80, 70, BY + 80); for (const [q, c] of [[0, '#ffe9b4'], [0.18, '#c8964a'], [0.42, '#7a5220'], [0.6, '#b98a42'], [0.8, '#5a3a12'], [1, '#2a1906']]) f.addColorStop(q, c); x.fillStyle = f; x.fill(); x.shadowColor = 'transparent';
      circle(x, BR - 11, 0, BY); const g = x.createRadialGradient(-34, BY - 46, 8, 0, BY, BR - 9); for (const [q, c] of [[0, '#58c79d'], [0.35, '#238a66'], [0.72, '#0f5a43'], [1, '#052b20']]) g.addColorStop(q, c); x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(0,0,0,.75)'; x.lineWidth = 2.2; x.stroke();
      for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; rivet(x, Math.cos(a) * (BR - 5.4), BY + Math.sin(a) * (BR - 5.4), 2.7); } for (let i = 0; i < 14; i++) { const a = ((i + 0.5) / 14) * TAU; if (Math.abs(a - Math.PI / 2) > 0.62) rivet(x, Math.cos(a) * 78, BY + Math.sin(a) * 78, 2.6, GREEN); }
      // the fire door's frame
      const [dx, dy, dw, dh] = DOOR; rr(x, dx - dw / 2 - 6, dy - dh / 2 - 6, dw + 12, dh + 12, 9); x.fillStyle = across(x, 0, dy - dh / 2 - 6, 0, dy + dh / 2 + 6, IRON); x.fill(); x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = 1; x.stroke(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) rivet(x, dx + a * (dw / 2 + 1.6), dy + b * (dh / 2 + 1.4), 1.8, IRON); rr(x, dx - dw / 2, dy - dh / 2, dw, dh, 5); x.fillStyle = '#0a0302'; x.fill();
    });
    const bars = T.layer(-34, 46, 34, 80, (x) => { for (let i = 0; i < 7; i++) { const px = -26 + i * 8.7; rr(x, px - 1.7, DOOR[1] - DOOR[3] / 2, 3.4, DOOR[3], 1); x.fillStyle = across(x, px - 1.7, 0, px + 1.7, 0, IRON); x.fill(); } rr(x, -31, DOOR[1] - 1.8, 62, 3.6, 1); x.fillStyle = across(x, 0, DOOR[1] - 2, 0, DOOR[1] + 2, IRON); x.fill(); });
    // the gauge: the painted one, with a scale of five and the red at its end
    const gauge = T.layer(-G - 4, GY - G - 4, G + 4, GY + G + 8, (x) => {
      x.save(); x.shadowColor = 'rgba(0,0,0,.65)'; x.shadowBlur = 7 * R; x.shadowOffsetY = 3 * R; if (P.gauge) x.drawImage(P.gauge, -G, GY - G, G * 2, G * 2); else { circle(x, G * 0.9, 0, GY); x.fillStyle = '#1d7355'; x.fill(); circle(x, DIAL + 1, 0, GY); x.fillStyle = '#efe4cd'; x.fill(); } x.restore(); x.save(); x.translate(0, GY); x.lineCap = 'butt';
      for (const [p, q, c] of [[0, 0.8, 'rgba(24,92,70,.85)'], [0.8, 1, '#b3281c']]) { x.beginPath(); x.arc(0, 0, DIAL - 5.6, angle(p), angle(q)); x.strokeStyle = c; x.lineWidth = q === 1 ? 6.4 : 1.6; x.stroke(); }
      for (let i = 0; i <= 50; i++) { const a = angle(i / 50), big = i % 10 === 0; x.beginPath(); x.moveTo(Math.cos(a) * (DIAL - 2.6), Math.sin(a) * (DIAL - 2.6)); x.lineTo(Math.cos(a) * (DIAL - (big ? 12 : 7.4)), Math.sin(a) * (DIAL - (big ? 12 : 7.4))); x.strokeStyle = '#2a1c10'; x.lineWidth = big ? 1.7 : 0.7; x.stroke(); }
      x.fillStyle = '#2a1c10'; x.font = `700 9px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i <= 5; i++) { const a = angle(i / 5); x.fillText(String(i), Math.cos(a) * (DIAL - 18), Math.sin(a) * (DIAL - 18) + 0.6); } x.translate(0, 25); x.scale(13, 13); x.fillStyle = 'rgba(16,110,80,.95)'; drawMark(x); x.restore();
    });
    const needle = T.layer(-11, -47, 11, 13, (x) => { x.shadowColor = 'rgba(40,20,6,.55)'; x.shadowBlur = 3 * R; x.shadowOffsetY = 2 * R; const k = 44 / 293; if (P.needle) x.drawImage(P.needle, -52 * k, -45, 104 * k, 337 * k); else { x.fillStyle = '#9c1f16'; x.beginPath(); x.moveTo(-3, 6); x.lineTo(0, -44); x.lineTo(3, 6); x.fill(); } }, 1.3);
    const wheels = [RED, GREEN].map((c) => T.disc(VR + 4, (x) => { x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 4 * R; x.shadowOffsetY = 2.4 * R; const w = T.disc(VR + 2, (y) => handwheel(y, c), 1.2); put(x, w); x.restore(); }, 1.2));
    const puff = T.disc(24, (x) => { const n = rng(17); for (let i = 0; i < 11; i++) { const a = n() * TAU, d = n() * 10, r = 8 + n() * 6, px = Math.cos(a) * d, py = Math.sin(a) * d, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(236,250,244,.46)'); g.addColorStop(0.55, 'rgba(226,246,238,.17)'); g.addColorStop(1, 'rgba(226,246,238,0)'); x.fillStyle = g; x.fillRect(-24, -24, 48, 48); } }, 0.6);
    return { pipes: aged(T, pipes, P, 5, 0.7), boiler: aged(T, boiler, P, 3), bars, gauge, needle, wheels, puff, big: dim(P.gearA, 74), small: dim(P.gearB, 44), cash: P.cash || null, R };
  },
  draw(x, S, A) {
    const { t, blk } = S, roar = blk > 0.35 ? clamp((blk - 0.35) * 3, 0, 1) * clamp((CRACK.closed - blk) / 1.2, 0, 1) : 0;
    let stoke = 0; for (const r of S.runs) stoke = Math.max(stoke, (0.35 + 0.65 * r.f) * Math.exp(-r.age * 2.2));
    if (roar && !S.calm) x.translate(Math.sin(t * 61) * 0.7 * roar, Math.sin(t * 47) * 0.5 * roar);
    for (const [L, px, py, k] of [[A.big, -112, -72, 0.22], [A.small, 124, -60, -0.38]]) if (L) { x.save(); x.translate(px, py); x.rotate(S.calm ? 0.1 : S.spin * k); put(x, L); x.restore(); }
    put(x, A.pipes); put(x, A.boiler);
    // the fire behind its door
    const heat = clamp(0.34 + 0.4 * S.f + 0.45 * stoke + roar, 0, 1), [dx, dy, dw, dh] = DOOR; x.save(); rr(x, dx - dw / 2, dy - dh / 2, dw, dh, 5); x.clip(); const fg = x.createLinearGradient(0, dy + dh / 2, 0, dy - dh / 2); fg.addColorStop(0, `rgba(255,232,150,${heat})`); fg.addColorStop(0.35, `rgba(255,150,40,${heat})`); fg.addColorStop(1, `rgba(150,26,6,${heat * 0.75})`); x.fillStyle = fg; x.fillRect(dx - dw / 2, dy - dh / 2, dw, dh);
    for (let i = 0; i < 9; i++) { const px = dx - dw / 2 + (i + 0.5) * (dw / 9), h = dh * (0.45 + 0.3 * heat + 0.2 * Math.sin(t * (7 + i % 4) + i * 2.1)); const g = x.createLinearGradient(0, dy + dh / 2, 0, dy + dh / 2 - h); g.addColorStop(0, `rgba(255,250,214,${0.95 * heat})`); g.addColorStop(0.5, `rgba(255,176,60,${0.8 * heat})`); g.addColorStop(1, 'rgba(255,90,20,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(px - 6, dy + dh / 2); x.quadraticCurveTo(px - 4, dy + dh / 2 - h * 0.5, px, dy + dh / 2 - h); x.quadraticCurveTo(px + 4, dy + dh / 2 - h * 0.5, px + 6, dy + dh / 2); x.fill(); } x.restore(); put(x, A.bars); shine(x, dx, dy, 58, FIRE, 0.30 * heat);
    // the needle: at the best try, kicking with every share; into the red on a block
    put(x, A.gauge); let kick = 0; for (const r of S.runs) kick += Math.sin(r.age * 19) * Math.exp(-r.age * 4.6) * (0.012 + 0.03 * r.f); const p = clamp(S.f + kick + (roar ? 0.012 * Math.sin(t * 53) : 0), -0.01, 1.02); if (S.f > 0.8 || blk > 0) shine(x, Math.cos(angle(0.9)) * 40, GY + Math.sin(angle(0.9)) * 40, 34, [255, 70, 40], 0.25 + 0.5 * roar); x.save(); x.translate(0, GY); x.rotate(angle(p) + Math.PI / 2); put(x, A.needle); x.restore();
    // the five valves: red while shut, green once open, a lamp in the hub
    let next = 0; while (next < LOCK_COUNT && S.step(next) > 0.5) next++;
    for (let j = 0; j < LOCK_COUNT; j++) {
      const o = S.step(j), e = EASE.io(o); x.save(); x.translate(vx(j), VY); x.save(); x.rotate(e * TAU * 1.25 + (j === next ? S.part(j) * 1.1 : 0)); if (e < 1) put(x, A.wheels[0]); if (e > 0) { x.globalAlpha = e; put(x, A.wheels[1]); } x.restore();
      const lit = Math.max(e, j === next ? S.part(j) * 0.4 : 0); circle(x, 5); x.fillStyle = `rgba(${MINT.join()},${0.12 + 0.88 * lit})`; x.fill(); if (lit > 0.05) shine(x, 0, 0, 24, blk > 0.3 ? GOLD : MINT, 0.75 * lit); circle(x, 1.6, -1.5, -1.7); x.fillStyle = 'rgba(255,255,255,.75)'; x.fill(); x.restore();
      if (o > 0 && o < 1 && !S.calm) for (let i = 0; i < 5; i++) { const q = clamp(o * 1.5 - i * 0.12, 0, 1); if (q <= 0 || q >= 1) continue; const d = 8 + q * 30, k = 0.25 + q * 0.6; x.globalAlpha = (1 - q) * 0.9; x.drawImage(A.puff.c, vx(j) + (i % 2 ? 1 : -1) * d * 0.6 - 24 * k, VY - 12 - d - 24 * k, 48 * k, 48 * k); x.globalAlpha = 1; }
      if (S.view.labels && S.net > 0) { const on = o > 0.5, last = j === LOCK_COUNT - 1; tag(x, S.diff(j), vx(j), 133.5, { font: FONT, size: Math.max(10, 9.4 * S.px), pad: 4, least: 34, r: 2, fill: '#08130f', line: on ? 'rgba(110,245,195,.9)' : last ? 'rgba(240,190,96,.95)' : 'rgba(160,214,190,.42)', ink: on ? '#c4ffe6' : last ? '#ffd98c' : '#cfe3d9' }); if (last) { x.font = `700 ${Math.max(8.8, 8 * S.px)}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffd98c'; x.fillText(S.text.block, vx(j), VY - VR - 8, 50); } }
    }
    // steam: a puff from the stack for each share, a column of it on a block, the whistle's own jet
    if (!S.calm) {
      const puff = (px, py, k, a) => { if (a <= 0.01) return; x.globalAlpha = Math.min(1, a); x.drawImage(A.puff.c, px - 24 * k, py - 24 * k, 48 * k, 48 * k); x.globalAlpha = 1; };
      for (const r of S.runs) for (let i = 0; i < 6; i++) { const q = (r.age - i * 0.07) / 1.25; if (q <= 0 || q >= 1) continue; puff(Math.sin(i * 2.4 + r.seed) * (5 + 26 * q) + 16 * q, TOP - 3 - 22 * q * (0.6 + r.f), 0.45 + 1.0 * q, (1 - q) * (0.45 + 0.6 * r.f)); }
      if (roar) { for (let i = 0; i < 22; i++) { const q = (t * 0.8 + i / 22) % 1, s = i % 2 ? 1 : -1; puff(s * (4 + 92 * q * q) + Math.sin(i * 1.9 + t) * 8, TOP - 4 - 20 * Math.sin(q * 2.2) + 26 * q * q, 0.55 + 1.5 * q, (1 - q) * 0.9 * roar); } const blow = Math.max(0, Math.sin(blk * 3.6)) * roar; for (let i = 0; i < 12; i++) { const q = (t * 1.7 + i / 12) % 1; puff(86 + 74 * q, BY - 94 - 10 * q + Math.sin(i) * 6 * q, 0.22 + 0.95 * q, (1 - q) * 1.2 * blow); } for (let i = 0; i < 8; i++) { const q = (t * 1.4 + i / 8) % 1; puff(-79 - 40 * q, BY - 96 - 22 * q, 0.2 + 0.8 * q, (1 - q) * roar); } }
    }
    // heads of steam before this one: a bundle for each, on the saddle
    const n = Math.ceil(S.pile - 1e-6); if (n > 0 && A.cash) { const bx = -150, by = 82; for (let i = 0; i < Math.min(n, 3); i++) { const late = i === n - 1 ? 1 - clamp(S.pile - (n - 1), 0, 1) : 0; x.save(); x.globalAlpha = 1 - late; x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 5 * A.R; x.drawImage(A.cash, bx + [0, 10, 4][i], by - [22, 36, 50][i] - late * 50, 36, 22.3); x.restore(); } if (n > 3) tag(x, `×${n}`, bx + 22, by - 10, { font: FONT, size: 11 }); }
  },
};
export const createSteam = stepScene(steam);
export const steamWords = { title: 'Full Steam', steps: 'Valves open', won: 'Whistles blown', prize: 'In the boiler', open: 'Full steam', name: 'Boiler no.', fresh: 'Fire it up', tip: 'For this round, from the work done on it' };
export const steamPictures = { gauge: '/steam/gauge-cash.webp?v=4e2d90f7', needle: '/steam/needle.webp?v=3a510c39', gearA: '/steam/gear-a-cash.webp?v=b54e9f34', gearB: '/steam/gear-b-cash.webp?v=c028b674', iron: '/steam/iron.webp?v=c4f0ad90', cash: '/vault/cash.webp?v=a7539c0b' };
