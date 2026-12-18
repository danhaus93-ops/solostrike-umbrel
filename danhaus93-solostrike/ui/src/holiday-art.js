// The Holidays theme's visitors drawn in code: Santa's sleigh and its
// reindeer (Christmas), the strutting turkey (Thanksgiving) and the
// leprechaun (St. Patrick's Day). The painted versions in holiday-sprites.js
// are shown once their pictures load; these stand in until then, or if a
// picture can't load. Each is drawn in a 100-unit design space scaled to `s`
// pixels, in layers with gradients and shading, and animated by `t`
// (seconds): legs, wings, head and hat move. All face right;
// holiday-decor.js mirrors them for the other direction.

const TAU = Math.PI * 2;

function lin(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  if (!g || !g.addColorStop) return stops[0][1];
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
function rad(ctx, x, y, r, stops, x0 = x, y0 = y) {
  const g = ctx.createRadialGradient(x0, y0, 0, x, y, r);
  if (!g || !g.addColorStop) return stops[0][1];
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
function blob(ctx, x, y, rx, ry, fill, rot = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
}
// A limb from a joint: two segments at angles measured from straight down,
// positive toward the front (+x). Returns the end points.
function limb(x0, y0, a1, l1, a2, l2) {
  const x1 = x0 + Math.sin(a1) * l1, y1 = y0 + Math.cos(a1) * l1;
  const x2 = x1 + Math.sin(a2) * l2, y2 = y1 + Math.cos(a2) * l2;
  return [x1, y1, x2, y2];
}
function stroke(ctx, color, w, pts) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
}

// ── the turkey ──────────────────────────────────────────────────────────────
// Feet on y = 0, about 100 units tall with the tail up.
function tailFeather(ctx, len, wid, stops) {
  ctx.beginPath();
  ctx.moveTo(3, 0);
  ctx.bezierCurveTo(len * 0.35, -wid * 0.5, len * 0.78, -wid * 0.62, len, -wid * 0.2);
  ctx.quadraticCurveTo(len + 3.2, 0, len, wid * 0.2);
  ctx.bezierCurveTo(len * 0.78, wid * 0.62, len * 0.35, wid * 0.5, 3, 0);
  ctx.closePath();
  ctx.fillStyle = lin(ctx, 0, 0, len + 2, 0, stops);
  ctx.fill();
  ctx.strokeStyle = 'rgba(28,10,2,0.55)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,226,180,0.22)';
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(len * 0.9, 0);
  ctx.stroke();
}

function turkeyLeg(ctx, hx, hy, phase, near) {
  const swing = Math.sin(phase);
  const lift = Math.max(0, Math.cos(phase)) * 4.2;
  const fx = hx + swing * 7.5, fy = -lift;
  const kx = (hx + fx) / 2 + 2.2, ky = (hy + fy) / 2;
  const leg = near ? '#E5A040' : '#B8741F';
  const dark = near ? '#B9731F' : '#8A5212';
  stroke(ctx, dark, 4.4, [hx, hy, kx, ky, fx, fy]);
  stroke(ctx, leg, 3.0, [hx, hy, kx, ky, fx, fy]);
  // scales on the shank
  ctx.strokeStyle = 'rgba(110,52,8,0.45)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (let k = 0.25; k < 0.95; k += 0.18) {
    const x = kx + (fx - kx) * k, y = ky + (fy - ky) * k;
    ctx.moveTo(x - 1.4, y); ctx.lineTo(x + 1.4, y + 0.3);
  }
  ctx.stroke();
  // three toes forward, one back
  const toes = lift > 1.5 ? [[6.5, 2.6], [5.2, 3.6], [-3.4, 1.6]] : [[8, 0], [6.2, 1.2], [-4, 0]];
  for (const [dx, dy] of toes) {
    stroke(ctx, dark, 2.6, [fx, fy, fx + dx, fy + dy]);
    stroke(ctx, leg, 1.6, [fx, fy, fx + dx, fy + dy]);
  }
}

export function turkey(ctx, s, t) {
  const phase = t * 8.5;
  const bob = Math.abs(Math.sin(phase)) * 1.6;
  const strut = Math.sin(phase * 2) * 2.4;          // the head pumps forward and back
  ctx.save();
  ctx.scale(s / 100, s / 100);
  // shadow on the ground
  blob(ctx, -4, 0.5, 34, 3.2, 'rgba(0,0,0,0.32)');
  ctx.translate(0, -bob);

  // tail fan: a long dark back row and a bright front row
  ctx.save();
  ctx.translate(-14, -46);
  ctx.rotate(Math.sin(phase) * 0.03);
  const back = [[0, '#2E1607'], [0.45, '#5C2B0F'], [0.66, '#8E3A14'], [0.78, '#24110A'], [0.85, '#D9922F'], [0.95, '#F6E0AC'], [1, '#F6E0AC']];
  for (let i = 0; i < 11; i++) {
    ctx.save();
    ctx.rotate(-Math.PI * (0.985 - i * 0.084));
    tailFeather(ctx, 50, 13.5, back);
    ctx.restore();
  }
  const front = [[0, '#4A220B'], [0.5, '#A6461A'], [0.7, '#C95E22'], [0.79, '#2A130A'], [0.86, '#F0B23E'], [0.96, '#FFF1CC'], [1, '#FFF1CC']];
  for (let i = 0; i < 9; i++) {
    ctx.save();
    ctx.rotate(-Math.PI * (0.93 - i * 0.096));
    tailFeather(ctx, 37, 12, front);
    ctx.restore();
  }
  ctx.restore();

  // the far leg, then the body over it
  turkeyLeg(ctx, -6, -19, phase + Math.PI, false);

  // neck: out of the breast in an S, warty pink low down, blue-white up top
  const hx = 28 + strut, hy = -82 + Math.abs(Math.sin(phase)) * 0.8;
  const neck = () => {
    ctx.beginPath();
    ctx.moveTo(11, -50);
    ctx.bezierCurveTo(10, -63, hx - 12, hy + 14, hx - 5.6, hy + 1.6);
    ctx.lineTo(hx + 3.4, hy + 3.6);
    ctx.bezierCurveTo(hx + 1, hy + 13, 28, -66, 27, -50);
    ctx.closePath();
  };
  ctx.fillStyle = lin(ctx, 0, -50, 0, hy, [[0, '#C7645A'], [0.42, '#D9A3A0'], [0.7, '#C9D6E3'], [1, '#B4C6D8']]);
  neck(); ctx.fill();
  ctx.save();
  neck(); ctx.clip();
  ctx.fillStyle = lin(ctx, 10, 0, 28, 0, [[0, 'rgba(255,255,255,0.18)'], [1, 'rgba(0,0,0,0.16)']]);
  ctx.fillRect(0, hy, 40, 40);
  ctx.restore();
  // warty caruncles low on the front of the neck
  for (const [x, y, r] of [[24.4, -55, 1.9], [22.2, -57.6, 1.6], [25.2, -58.8, 1.5], [21, -60.6, 1.3], [23.6, -61.8, 1.35], [20.4, -54.2, 1.5], [26, -52.6, 1.6], [22.6, -64.6, 1.1]]) {
    const cx = x + strut * (0.15 + (-50 - y) / 60);
    blob(ctx, cx, y, r, r * 0.92, rad(ctx, cx, y, r, [[0, '#F06A5C'], [1, '#B0261C']], cx - r * 0.4, y - r * 0.4));
  }

  const bodyPath = () => {
    ctx.beginPath();
    ctx.ellipse(0, -38, 27.5, 23, -0.16, 0, TAU);
  };
  ctx.fillStyle = rad(ctx, 0, -38, 30, [[0, '#9C6A39'], [0.38, '#6E3F1B'], [0.82, '#46230C'], [1, '#2C1505']], 9, -48);
  bodyPath(); ctx.fill();
  // bronze breast feathers, row on row
  ctx.save();
  bodyPath(); ctx.clip();
  for (let r = 0, y = -60; y < -14; y += 5.4, r++) {
    for (let x = -26 + (r % 2) * 3.4; x < 30; x += 6.8) {
      ctx.fillStyle = (r + Math.round(x)) % 3 ? 'rgba(18,6,0,0.18)' : 'rgba(30,10,0,0.26)';
      ctx.beginPath(); ctx.arc(x, y, 3.9, 0, Math.PI); ctx.fill();
      ctx.strokeStyle = 'rgba(255,190,110,0.28)';
      ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.arc(x, y + 0.4, 3.5, 0.15, Math.PI - 0.15); ctx.stroke();
    }
  }
  ctx.fillStyle = rad(ctx, 10, -52, 22, [[0, 'rgba(255,230,180,0.24)'], [1, 'rgba(255,230,180,0)']]);
  ctx.fillRect(-30, -64, 60, 50);
  ctx.restore();
  ctx.strokeStyle = 'rgba(20,6,0,0.6)';
  ctx.lineWidth = 0.9;
  bodyPath(); ctx.stroke();

  // the wing, barred at its tip
  const wing = () => {
    ctx.beginPath();
    ctx.moveTo(15, -51);
    ctx.bezierCurveTo(4, -61, -18, -57, -29, -45);
    ctx.bezierCurveTo(-32, -36, -25, -28, -14, -28);
    ctx.bezierCurveTo(-1, -28, 11, -35, 15, -51);
    ctx.closePath();
  };
  ctx.fillStyle = lin(ctx, 0, -60, 0, -28, [[0, '#86532A'], [0.6, '#5A3214'], [1, '#3C1F0A']]);
  wing(); ctx.fill();
  ctx.save();
  wing(); ctx.clip();
  ctx.strokeStyle = 'rgba(240,224,196,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) { ctx.moveTo(-26 + i * 5, -56); ctx.lineTo(-31 + i * 5, -26); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,204,150,0.3)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) { ctx.moveTo(10 - i * 6, -50 + i * 0.6); ctx.quadraticCurveTo(6 - i * 6, -40, 2 - i * 6, -30); }
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(20,6,0,0.55)';
  ctx.lineWidth = 0.8;
  wing(); ctx.stroke();
  // the beard on the breast
  for (const [dx, len, w] of [[-1.2, 11.5, 0.8], [-0.4, 13, 0.9], [0.4, 12.2, 0.85], [1.2, 10.8, 0.75], [0, 12.6, 0.7]]) {
    stroke(ctx, '#170B04', w, [22 + dx, -44, 22.6 + dx * 1.6, -44 + len * 0.55, 23.4 + dx * 2.2, -44 + len]);
  }

  turkeyLeg(ctx, 4, -18, phase, true);

  // head
  blob(ctx, hx, hy, 7.6, 6.6, rad(ctx, hx, hy, 8, [[0, '#F1F6FB'], [0.7, '#C8D7E6'], [1, '#9DB2C8']], hx + 1, hy - 2));
  blob(ctx, hx + 1.4, hy - 1.2, 4.2, 3.4, 'rgba(91,150,214,0.55)');
  // beak
  ctx.fillStyle = lin(ctx, hx + 6, hy - 3, hx + 12, hy + 2, [[0, '#F7CB5C'], [1, '#C98A22']]);
  ctx.beginPath();
  ctx.moveTo(hx + 5.6, hy - 2.6);
  ctx.quadraticCurveTo(hx + 10.6, hy - 2.2, hx + 12.4, hy + 1.8);
  ctx.lineTo(hx + 8.6, hy + 1.6);
  ctx.quadraticCurveTo(hx + 7, hy + 1, hx + 5.6, hy + 1.6);
  ctx.closePath();
  ctx.fill();
  // eye
  blob(ctx, hx + 2.2, hy - 1.8, 1.65, 1.65, '#140A04');
  blob(ctx, hx + 2.7, hy - 2.4, 0.55, 0.55, '#FFFFFF');
  // the snood over the beak and the wattle under the chin, swinging
  const sway = Math.sin(phase * 2 + 0.8) * 0.18;
  ctx.save();
  ctx.translate(hx + 4.4, hy - 5.8);
  ctx.rotate(sway);
  ctx.fillStyle = lin(ctx, 0, 0, 3, 14, [[0, '#EF4B3F'], [1, '#A31616']]);
  ctx.beginPath();
  ctx.moveTo(-0.8, 0);
  ctx.bezierCurveTo(3.6, -1.6, 6.6, 2.2, 7, 8.6);
  ctx.quadraticCurveTo(7.4, 13.6, 5.4, 14.6);
  ctx.quadraticCurveTo(3.8, 13.6, 4.4, 8.8);
  ctx.bezierCurveTo(3.8, 4, 1.8, 2.4, -0.8, 2.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(hx + 1.6, hy + 4.4);
  ctx.rotate(-sway * 0.8);
  ctx.fillStyle = rad(ctx, 0, 5, 8, [[0, '#F2574B'], [1, '#A31616']], -1, 3);
  ctx.beginPath();
  ctx.moveTo(-3.6, 0);
  ctx.bezierCurveTo(2.4, -0.6, 4.8, 3.6, 3.6, 8.4);
  ctx.bezierCurveTo(2.6, 12.6, -1.6, 13.2, -2.4, 9.2);
  ctx.bezierCurveTo(-3, 6, -1.2, 3.4, -3.6, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

// ── Santa's sleigh and team ────────────────────────────────────────────────
// The sleigh sits around the origin; the team flies ahead of it (to +x).

function reindeerLeg(ctx, x, y, a1, a2, near, l1 = 10.5, l2 = 10) {
  const [kx, ky, fx, fy] = limb(x, y, a1, l1, a2, l2);
  const upper = near ? '#6B4022' : '#3E2412';
  const lower = near ? '#4F2F18' : '#2F1B0D';
  stroke(ctx, upper, 4.6, [x, y, kx, ky]);
  stroke(ctx, lower, 2.6, [kx, ky, fx, fy]);
  // hoof
  const ha = a2 + 0.2;
  ctx.fillStyle = near ? '#1E120A' : '#160C06';
  ctx.beginPath();
  ctx.ellipse(fx + Math.sin(ha) * 1.2, fy + Math.cos(ha) * 1.2, 1.9, 1.3, -ha, 0, TAU);
  ctx.fill();
}

function antler(ctx, x, y, color, edge, w) {
  const beam = [x, y, x - 2, y - 9, x + 1, y - 17, x + 7, y - 21];
  const tines = [[x - 1.6, y - 8, x - 6.5, y - 13.5], [x + 0.2, y - 14.6, x - 3.4, y - 22], [x + 4.4, y - 19.6, x + 6.4, y - 26.6], [x - 0.6, y - 3.4, x + 5.2, y - 7]];
  stroke(ctx, edge, w + 1.3, beam);
  for (const tn of tines) stroke(ctx, edge, w + 0.9, tn);
  stroke(ctx, color, w, beam);
  for (const tn of tines) stroke(ctx, color, w * 0.72, tn);
}

function bell(ctx, x, y, r) {
  blob(ctx, x, y, r, r, rad(ctx, x, y, r, [[0, '#FFF6C4'], [0.45, '#F1C14A'], [1, '#9A6A12']], x - r * 0.35, y - r * 0.4));
  stroke(ctx, 'rgba(60,35,0,0.8)', r * 0.32, [x - r * 0.5, y + r * 0.25, x + r * 0.5, y + r * 0.25]);
}

function reindeer(ctx, t, seed) {
  const g = t * 6.2 + seed;
  const sw = Math.sin(g);
  // far legs first
  reindeerLeg(ctx, 15.5, 5, 0.95 + 0.32 * Math.sin(g + 0.7), 0.15 + 0.5 * Math.sin(g + 0.7), false);
  reindeerLeg(ctx, -18.5, 2, -1.05 - 0.28 * Math.sin(g + 0.7 + Math.PI), -1.55 - 0.35 * Math.sin(g + 0.7 + Math.PI), false);
  // tail
  blob(ctx, -30, -6, 3.6, 2.4, '#F4ECE1', -0.5);
  // body
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(-28, -4);
    ctx.bezierCurveTo(-26, -14, -8, -14.5, 10, -12.5);
    ctx.bezierCurveTo(20, -11.5, 26, -10, 28.5, -6);
    ctx.bezierCurveTo(32, 0, 30, 10, 22, 12);
    ctx.bezierCurveTo(10, 15.5, -10, 14.5, -20, 10);
    ctx.bezierCurveTo(-28, 7.5, -31, 1.5, -28, -4);
    ctx.closePath();
  };
  ctx.fillStyle = lin(ctx, 0, -14, 0, 15, [[0, '#93603A'], [0.5, '#72452A'], [1, '#5A341C']]);
  body(); ctx.fill();
  ctx.save();
  body(); ctx.clip();
  blob(ctx, 0, 14, 26, 7.5, 'rgba(232,206,170,0.8)');            // pale belly
  blob(ctx, -4, -10, 24, 4, 'rgba(255,214,160,0.16)');           // light along the back
  ctx.restore();
  // neck with its pale ruff
  const neck = () => {
    ctx.beginPath();
    ctx.moveTo(16, -10);
    ctx.bezierCurveTo(20, -18, 26, -27, 30, -31);
    ctx.lineTo(38.5, -26.5);
    ctx.bezierCurveTo(34.5, -19, 31, -6, 28.5, 2.5);
    ctx.closePath();
  };
  ctx.fillStyle = lin(ctx, 18, 0, 38, 0, [[0, '#7A4A2A'], [1, '#8F5C36']]);
  neck(); ctx.fill();
  ctx.fillStyle = '#EBDCC6';
  ctx.beginPath();
  ctx.moveTo(35.5, -25);
  ctx.lineTo(33, -21.5); ctx.lineTo(34.2, -19.6); ctx.lineTo(31.6, -16.2); ctx.lineTo(33, -14.4);
  ctx.lineTo(30.4, -10.6); ctx.lineTo(31.6, -8.4); ctx.lineTo(29.2, -4.4); ctx.lineTo(29.8, 0.6);
  ctx.bezierCurveTo(31.6, -6, 34, -17, 37.6, -24.6);
  ctx.closePath();
  ctx.fill();
  // the far antler, behind the head
  antler(ctx, 31.2, -34.5, '#B79E78', '#6E5636', 1.6);
  // head
  const head = () => {
    ctx.beginPath();
    ctx.moveTo(29, -33);
    ctx.bezierCurveTo(33, -37.5, 40, -36.5, 46, -32.5);
    ctx.bezierCurveTo(50, -30.5, 52.4, -27.6, 50.6, -25.4);
    ctx.bezierCurveTo(46.4, -23, 40, -23, 36, -22.2);
    ctx.bezierCurveTo(31, -22, 28, -26, 29, -33);
    ctx.closePath();
  };
  ctx.fillStyle = lin(ctx, 29, -36, 51, -24, [[0, '#7E4D2C'], [0.7, '#9B6A42'], [1, '#B88A60']]);
  head(); ctx.fill();
  blob(ctx, 49.8, -27.4, 2.3, 1.8, '#20120A', -0.3);              // nose
  blob(ctx, 49.2, -28.2, 0.7, 0.5, 'rgba(255,255,255,0.55)');
  blob(ctx, 38.6, -31, 1.7, 1.5, '#160B05');                       // eye
  blob(ctx, 39.1, -31.6, 0.55, 0.5, '#FFFFFF');
  // ear
  ctx.fillStyle = '#7A4A28';
  ctx.beginPath();
  ctx.moveTo(31.4, -32.6);
  ctx.quadraticCurveTo(24.8, -37.4, 22.4, -34.2);
  ctx.quadraticCurveTo(26.4, -31.2, 31.6, -30.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#C99B74';
  ctx.beginPath();
  ctx.moveTo(30.4, -32.1);
  ctx.quadraticCurveTo(26, -35, 24.4, -33.9);
  ctx.quadraticCurveTo(27, -32, 30.6, -31.4);
  ctx.closePath();
  ctx.fill();
  // near antler
  antler(ctx, 33.6, -35.4, '#E7D6B6', '#8C7048', 1.9);
  // harness: a collar of bells and a girth strap, red with gold edges
  stroke(ctx, '#7F1010', 4.2, [17.6, -11.4, 23, -6, 29, -0.6]);
  stroke(ctx, '#D32F2F', 3, [17.6, -11.4, 23, -6, 29, -0.6]);
  for (const [x, y] of [[19.4, -8.2], [23.6, -4.2], [27.6, -0.2]]) bell(ctx, x, y, 2.1);
  stroke(ctx, '#7F1010', 4.4, [11.5, -12.2, 12.8, 0, 13.6, 13.6]);
  stroke(ctx, '#D32F2F', 3.1, [11.5, -12.2, 12.8, 0, 13.6, 13.6]);
  stroke(ctx, '#F2C14E', 0.7, [10.2, -12, 11.4, 0, 12.2, 13.4]);
  // near legs
  reindeerLeg(ctx, 19.5, 6.5, 1.05 + 0.32 * sw, 0.2 + 0.55 * sw, true);
  reindeerLeg(ctx, -21, 3.5, -0.95 - 0.28 * Math.sin(g + Math.PI), -1.45 - 0.35 * Math.sin(g + Math.PI), true);
}

function twinkle(ctx, x, y, r, a) {
  ctx.globalAlpha = a;
  ctx.fillStyle = '#FFF3B0';
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

export function santaSleigh(ctx, s, t) {
  ctx.save();
  ctx.scale(s / 100, s / 100);

  // a trail of twinkling stardust behind the sleigh
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 14; k++) {
    const x = -46 - k * 9.5, y = 8 + Math.sin(t * 5 + k * 0.9) * 4 - k * 0.6;
    const a = (1 - k / 14) * (0.5 + 0.5 * Math.sin(t * 9 + k * 2.3));
    ctx.globalAlpha = a * 0.5;
    blob(ctx, x, y, 3.2, 3.2, 'rgba(255,214,90,0.45)');
    twinkle(ctx, x + Math.sin(k * 7.1) * 3, y + Math.cos(k * 5.3) * 3, 2.6 + (k % 3), a);
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  // the team, in single file, climbing a little
  const team = [[130, -2], [196, -11], [262, -20], [328, -29]];
  const harness = [];
  team.forEach(([x, y], i) => {
    const by = y + Math.sin(t * 6.2 + i * 1.7) * 1.8;
    harness.push([x + 13, by - 6, x + 24, by - 5]);
  });
  // the traces from the sleigh's front to each reindeer's girth strap
  ctx.strokeStyle = 'rgba(122,74,20,0.95)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(58, -10);
  for (const [x, y] of harness) ctx.lineTo(x, y);
  ctx.stroke();
  for (let i = team.length - 1; i >= 0; i--) {
    const [x, y] = team[i];
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 6.2 + i * 1.7) * 1.8);
    reindeer(ctx, t, i * 1.7);
    ctx.restore();
  }

  // the gift sack behind Santa, with presents poking out
  const sx = -34;
  ctx.save();
  ctx.translate(sx, -30);
  ctx.rotate(-0.12);
  for (const [x, y, w, h, rot, box, rib] of [[-9, -24, 10, 9, -0.3, '#2E7D32', '#E53935'], [0, -27, 11, 10, 0.2, '#1E66C8', '#F2C14E'], [8, -22, 8, 8, 0.45, '#C62828', '#FFFFFF']]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = box;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-w / 2, -h / 2, w, h * 0.3);
    ctx.fillStyle = rib;
    ctx.fillRect(-1, -h / 2, 2, h);
    ctx.fillRect(-w / 2, -1, w, 2);
    blob(ctx, -1.6, -h / 2 - 0.8, 1.8, 1.1, rib, -0.5);
    blob(ctx, 1.6, -h / 2 - 0.8, 1.8, 1.1, rib, 0.5);
    ctx.restore();
  }
  const sack = () => {
    ctx.beginPath();
    ctx.moveTo(-15, 8);
    ctx.bezierCurveTo(-22, -2, -20, -16, -12, -19);
    ctx.bezierCurveTo(-6, -21, 6, -21, 12, -18);
    ctx.bezierCurveTo(20, -14, 20, 0, 14, 9);
    ctx.closePath();
  };
  ctx.fillStyle = rad(ctx, 0, -4, 22, [[0, '#A0703F'], [0.7, '#6E4520'], [1, '#4A2C12']], -5, -10);
  sack(); ctx.fill();
  ctx.strokeStyle = 'rgba(50,25,8,0.6)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-8, -14); ctx.quadraticCurveTo(-4, -4, -7, 6);
  ctx.moveTo(6, -15); ctx.quadraticCurveTo(9, -5, 7, 6);
  ctx.stroke();
  stroke(ctx, '#E9D3A0', 1.4, [-13, -17.6, -4, -19.6, 6, -19.4, 12, -17.2]);
  ctx.restore();

  // runners: gold, curling up at the front
  const runner = (c, w) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-42, 18.5);
    ctx.lineTo(40, 18.5);
    ctx.bezierCurveTo(57, 18.5, 67, 10, 63, 1.5);
    ctx.bezierCurveTo(60.5, -4, 52.5, -2.4, 54.5, 3.6);
    ctx.bezierCurveTo(55.6, 7, 59.6, 6, 59.2, 3.2);
    ctx.moveTo(-42, 18.5);
    ctx.bezierCurveTo(-50, 18.5, -52, 12, -47, 10.6);
    ctx.moveTo(-24, 10); ctx.lineTo(-24, 18.5);
    ctx.moveTo(30, 10); ctx.lineTo(30, 18.5);
    ctx.stroke();
  };
  runner('#7A5610', 4.6);
  runner('#E9B93E', 2.8);
  stroke(ctx, 'rgba(255,245,200,0.7)', 0.8, [-38, 17.6, 38, 17.6]);

  // the sleigh body
  const sleighBody = () => {
    ctx.beginPath();
    ctx.moveTo(-44, -34);
    ctx.bezierCurveTo(-53, -30, -51, -13, -42, -5);
    ctx.bezierCurveTo(-35, 6, -20, 11, 0, 11);
    ctx.lineTo(30, 11);
    ctx.bezierCurveTo(44, 11, 52, 4.5, 56, -6);
    ctx.bezierCurveTo(60, -14, 58.5, -20.5, 52.5, -20.5);
    ctx.bezierCurveTo(46.5, -20.5, 44, -14, 40, -12.5);
    ctx.lineTo(-27, -12.5);
    ctx.bezierCurveTo(-33, -12.5, -35, -26, -44, -34);
    ctx.closePath();
  };

  // Santa sits in it: his coat first, so the sleigh's side covers his lap
  const sway = Math.sin(t * 2.2) * 0.8;
  ctx.save();
  ctx.translate(0, sway * 0.4);
  const coat = () => {
    ctx.beginPath();
    ctx.moveTo(-17, -10);
    ctx.bezierCurveTo(-19, -26, -14, -42, -2, -45);
    ctx.bezierCurveTo(8, -47.5, 17, -44, 19, -36);
    ctx.bezierCurveTo(21, -26, 20, -16, 18, -10);
    ctx.closePath();
  };
  ctx.fillStyle = rad(ctx, 2, -28, 24, [[0, '#EE4A44'], [0.65, '#C62828'], [1, '#8A0F0F']], -2, -36);
  coat(); ctx.fill();
  ctx.restore();

  ctx.fillStyle = lin(ctx, 0, -34, 0, 11, [[0, '#F2524A'], [0.45, '#CC2525'], [1, '#850D0D']]);
  sleighBody(); ctx.fill();
  ctx.save();
  sleighBody(); ctx.clip();
  ctx.fillStyle = lin(ctx, 0, -14, 0, -4, [[0, 'rgba(255,255,255,0.28)'], [1, 'rgba(255,255,255,0)']]);
  ctx.fillRect(-50, -14, 106, 10);
  // gold scrollwork on the side
  ctx.strokeStyle = 'rgba(242,193,78,0.95)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-36, -2);
  ctx.bezierCurveTo(-28, -10, -18, 6, -8, -1);
  ctx.bezierCurveTo(0, -6, 8, 6, 18, -1);
  ctx.bezierCurveTo(26, -6, 34, 4, 42, -3);
  ctx.moveTo(-8, -1); ctx.bezierCurveTo(-6, 4, -1, 4, 0, 1);
  ctx.moveTo(18, -1); ctx.bezierCurveTo(20, 4, 25, 4, 26, 1);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#F2C14E';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-27, -12.5); ctx.lineTo(40, -12.5);
  ctx.bezierCurveTo(44, -14, 46.5, -20.5, 52.5, -20.5);
  ctx.moveTo(-44, -34); ctx.bezierCurveTo(-35, -26, -33, -12.5, -27, -12.5);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(70,0,0,0.6)';
  ctx.lineWidth = 0.9;
  sleighBody(); ctx.stroke();
  // the curl at the top of the back
  stroke(ctx, '#7A5610', 3.2, [-44, -34, -47.6, -36.2, -49.4, -33, -47.2, -30.6, -45.2, -32.2]);
  stroke(ctx, '#F2C14E', 1.8, [-44, -34, -47.6, -36.2, -49.4, -33, -47.2, -30.6, -45.2, -32.2]);

  // Santa above the rim: arm, beard, face and hat
  ctx.save();
  ctx.translate(0, sway * 0.4);
  // the arm out to the reins, with a fur cuff and a black mitten
  const hand = [37, -27 + Math.sin(t * 6.2) * 0.8];
  stroke(ctx, '#8A0F0F', 8, [12, -36, 24, -31, hand[0] - 5, hand[1]]);
  stroke(ctx, '#D32F2F', 6.4, [12, -36, 24, -31, hand[0] - 5, hand[1]]);
  blob(ctx, hand[0] - 4.6, hand[1], 2.6, 3.9, '#F7F7F7', -0.2);
  blob(ctx, hand[0], hand[1], 3.4, 3, rad(ctx, hand[0], hand[1], 3.6, [[0, '#3A3A3A'], [1, '#0E0E0E']], hand[0] - 1, hand[1] - 1));
  // the reins from his hand to the lead reindeer
  ctx.strokeStyle = 'rgba(214,170,74,0.95)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(hand[0] + 2, hand[1]);
  let px = hand[0] + 2, py = hand[1];
  for (const [, , cx, cy] of harness) {   // from collar to collar, sagging a little between
    ctx.quadraticCurveTo((px + cx) / 2, Math.max(py, cy) + 5, cx, cy);
    px = cx; py = cy;
  }
  ctx.stroke();
  // fur trim down the coat front
  ctx.fillStyle = '#F5F5F5';
  ctx.beginPath();
  ctx.moveTo(8, -44); ctx.quadraticCurveTo(13, -30, 11, -12); ctx.lineTo(16, -12); ctx.quadraticCurveTo(17, -30, 13, -45);
  ctx.closePath();
  ctx.fill();
  // face
  const fx = 6, fy = -56;
  blob(ctx, fx, fy, 8.6, 8.2, rad(ctx, fx, fy, 9, [[0, '#FAD9BE'], [0.75, '#F0BF98'], [1, '#D9996F']], fx + 2, fy - 2));
  blob(ctx, fx + 4.6, fy + 1.6, 2.9, 2.2, 'rgba(240,110,100,0.55)');
  // beard: white and full, over his chest
  const beard = () => {
    ctx.beginPath();
    ctx.moveTo(-1.6, fy - 1);
    ctx.bezierCurveTo(-4, fy + 8, -2, fy + 18, 6, fy + 22);
    ctx.bezierCurveTo(9, fy + 23, 13, fy + 21, 15.4, fy + 15);
    ctx.bezierCurveTo(17.6, fy + 9, 16, fy + 3, 13.6, fy + 1.6);
    ctx.bezierCurveTo(11, fy + 5, 4, fy + 5, -1.6, fy - 1);
    ctx.closePath();
  };
  ctx.fillStyle = lin(ctx, 0, fy, 0, fy + 22, [[0, '#FFFFFF'], [1, '#DDE4EC']]);
  beard(); ctx.fill();
  ctx.strokeStyle = 'rgba(160,170,185,0.55)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (const [x, y] of [[2, fy + 8], [6, fy + 12], [10, fy + 10], [4, fy + 16], [9, fy + 17], [13, fy + 14]]) {
    ctx.moveTo(x - 1.4, y - 1.6); ctx.quadraticCurveTo(x + 1.2, y, x - 0.6, y + 2.2);
  }
  ctx.stroke();
  // mustache, nose and a happy eye
  blob(ctx, fx + 4.4, fy + 3.4, 4.2, 2.1, '#FFFFFF', 0.25);
  blob(ctx, fx + 9.6, fy + 3.2, 3.6, 1.9, '#F2F4F7', -0.3);
  blob(ctx, fx + 7.6, fy + 0.6, 2.4, 2.1, rad(ctx, fx + 7.6, fy + 0.6, 2.6, [[0, '#F7A99A'], [1, '#D9786A']], fx + 7, fy - 0.2));
  ctx.strokeStyle = '#3A2012';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(fx + 5.4, fy - 2.6, 1.5, Math.PI + 0.3, TAU - 0.3);
  ctx.stroke();
  blob(ctx, fx + 4.8, fy - 5.6, 2.8, 1.1, '#FFFFFF', -0.15);           // eyebrow
  blob(ctx, fx - 6.4, fy + 1, 2.6, 4.2, '#F2F4F7', 0.2);              // hair at the back
  // the hat, blown back, with its pom-pom bouncing
  const tip = Math.sin(t * 5.5) * 1.6;
  const hat = () => {
    ctx.beginPath();
    ctx.moveTo(-5.4, fy - 6);
    ctx.bezierCurveTo(-4, fy - 14, 4, fy - 17, 13, fy - 9.4);
    ctx.bezierCurveTo(6, fy - 13, -4, fy - 14, -11, fy - 11 + tip);
    ctx.bezierCurveTo(-15, fy - 9.6 + tip, -17, fy - 5 + tip, -19.4, fy - 1.6 + tip);
    ctx.bezierCurveTo(-14, fy - 8, -10, fy - 6.4, -5.4, fy - 6);
    ctx.closePath();
  };
  ctx.fillStyle = lin(ctx, -18, fy - 14, 12, fy - 6, [[0, '#9E1414'], [0.5, '#D32F2F'], [1, '#E85049']]);
  hat(); ctx.fill();
  ctx.fillStyle = lin(ctx, 0, fy - 10, 0, fy - 4, [[0, '#FFFFFF'], [1, '#D9DEE5']]);
  ctx.beginPath();
  ctx.moveTo(-6.4, fy - 5.6);
  ctx.bezierCurveTo(-2, fy - 11, 8, fy - 12.4, 15.4, fy - 7.6);
  ctx.bezierCurveTo(15.8, fy - 5.6, 15, fy - 4, 13.6, fy - 3.6);
  ctx.bezierCurveTo(7, fy - 8, -1, fy - 6.6, -5.4, fy - 2.2);
  ctx.bezierCurveTo(-6.8, fy - 3, -7.2, fy - 4.4, -6.4, fy - 5.6);
  ctx.closePath();
  ctx.fill();
  blob(ctx, -20, fy - 0.6 + tip, 3.6, 3.6, rad(ctx, -20, fy - 0.6 + tip, 3.8, [[0, '#FFFFFF'], [1, '#D3D9E0']], -21, fy - 1.8 + tip));
  ctx.restore();
  ctx.restore();
}

// ── the leprechaun ─────────────────────────────────────────────────────────
// St. Patrick's Day: walks along the footer carrying his pot of gold. Feet on
// y = 0, about 108 units tall to the top of his hat.
function shoe(ctx, x, y, a) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  blob(ctx, 3.2, -1.6, 6.6, 3.4, '#5A3416');
  blob(ctx, 4.2, -2.6, 3.6, 1.5, 'rgba(255,220,170,0.25)');
  ctx.fillStyle = '#E9B93A';
  ctx.fillRect(0.6, -4.6, 3.4, 2.6);
  ctx.fillStyle = '#5A3416';
  ctx.fillRect(1.5, -3.9, 1.6, 1.2);
  ctx.restore();
}
function leprechaunLeg(ctx, hx, hy, swing, near) {
  const lift = Math.max(0, Math.sin(swing)) * 0.5;
  const [kx, ky, fx, fy] = limb(hx, hy, Math.sin(swing) * 0.42, 15, Math.sin(swing) * 0.42 - lift * 0.9, 15);
  stroke(ctx, near ? '#1E7F37' : '#17652B', 9, [hx, hy, kx, ky]);
  stroke(ctx, near ? '#F3F1E8' : '#D9D6CB', 6, [kx, ky, fx, fy - 3]);
  shoe(ctx, fx - 1.5, fy, -lift * 0.35);
}
export function leprechaun(ctx, s, t) {
  const phase = t * 2.6 * Math.PI;                  // a step and a half a second
  const bob = Math.abs(Math.cos(phase)) * 1.8;
  ctx.save();
  ctx.scale(s / 100, s / 100);
  blob(ctx, 0, 0.5, 22, 2.8, 'rgba(0,0,0,0.3)');
  ctx.translate(0, -bob);
  leprechaunLeg(ctx, -2, -31, phase + Math.PI, false);
  // the coat, its tails flying back as he walks
  ctx.fillStyle = lin(ctx, -18, -70, 16, -30, [[0, '#2BA24A'], [0.6, '#1E7F37'], [1, '#14602A']]);
  ctx.beginPath();
  ctx.moveTo(-9, -72);
  ctx.quadraticCurveTo(7, -76, 13, -66);
  ctx.lineTo(14, -40);
  ctx.quadraticCurveTo(4, -33, -6, -34);
  ctx.quadraticCurveTo(-16 - Math.sin(phase) * 2, -28, -22 - Math.sin(phase) * 2, -26);
  ctx.quadraticCurveTo(-18, -48, -14, -62);
  ctx.closePath();
  ctx.fill();
  // waistcoat and buttons
  ctx.fillStyle = '#7CC65A';
  ctx.beginPath();
  ctx.moveTo(6, -68);
  ctx.quadraticCurveTo(13, -60, 13, -44);
  ctx.lineTo(6, -41);
  ctx.closePath();
  ctx.fill();
  for (const y of [-60, -53, -46]) blob(ctx, 9.5, y, 1.3, 1.3, '#E9B93A');
  stroke(ctx, '#145A26', 1.2, [6, -68, 5, -40]);
  leprechaunLeg(ctx, 3, -31, phase, true);
  // the pot of gold, held in front in both hands
  const px = 20, py = -48 + Math.sin(phase * 2) * 0.8;
  for (let i = 0; i < 7; i++) blob(ctx, px - 7 + i * 2.4, py - 9 - Math.abs(Math.sin(i * 1.7)) * 2.6, 2.6, 1.6, i % 2 ? '#FFD84A' : '#F2B81E');
  blob(ctx, px, py, 11, 9.5, rad(ctx, px - 3, py - 3, 12, [[0, '#4A4A4A'], [1, '#141414']]));
  blob(ctx, px, py - 8, 10, 2.6, '#2A2A2A');
  stroke(ctx, '#3A3A3A', 1.4, [px - 9, py - 8, px + 9, py - 8]);
  // arm and hand around the pot
  stroke(ctx, '#1E7F37', 7, [3, -64, 10, -52, 15, -50]);
  blob(ctx, 16, -50, 3.6, 3.2, '#F2C7A5');
  // head: face, pointed ear, ginger beard, eye and nose
  blob(ctx, 4, -79, 10.5, 10, '#F4C9A6');
  ctx.fillStyle = '#F4C9A6';
  ctx.beginPath();
  ctx.moveTo(-5, -82);
  ctx.lineTo(-11, -89);
  ctx.lineTo(-3, -77);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = lin(ctx, 0, -80, 0, -58, [[0, '#E2762A'], [1, '#B8521A']]);
  ctx.beginPath();
  ctx.moveTo(-5, -80);
  ctx.quadraticCurveTo(-7, -62, 6, -60);
  ctx.quadraticCurveTo(15, -61, 14, -74);
  ctx.quadraticCurveTo(9, -71, 5, -72);
  ctx.quadraticCurveTo(0, -72, -2, -79);
  ctx.closePath();
  ctx.fill();
  blob(ctx, 9.5, -82, 1.5, 1.8, '#2A1A10');
  blob(ctx, 14, -77.5, 3, 2.6, '#E99A86');
  stroke(ctx, '#7A3A16', 1, [7.5, -72, 10, -71, 12, -72.5]);
  // the tall hat, with its band and buckle
  blob(ctx, 3, -88, 15, 3.4, '#14602A', -0.08);
  ctx.fillStyle = lin(ctx, -8, 0, 13, 0, [[0, '#2BA24A'], [1, '#14602A']]);
  ctx.beginPath();
  ctx.moveTo(-7, -89);
  ctx.lineTo(-5, -110);
  ctx.lineTo(12, -111);
  ctx.lineTo(13, -90);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#16120E';
  ctx.fillRect(-6.6, -95, 19.4, 4.2);
  ctx.strokeStyle = '#E9B93A';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(1.4, -96, 5.2, 6);
  ctx.restore();
  ctx.globalAlpha = 1;
}
