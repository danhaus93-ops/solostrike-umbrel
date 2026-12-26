// Steampunk's rental card on LoneStrike Cash: Make It Rain (until 3.9.48: Eye of the Storm;
// Gavin: "lets rename the BCH rental card from eye of the storm to 'make it rain'?"). Tesla's tower for power
// without wires, as he designed it, under a storm that turns round its eye. Five large lamps
// stand in the field, with no wire to any of them: they are the five steps. Every share sends
// lightning from the top of the tower through the air to the lamps it is good for; the best one
// keeps its lamps lit, and those are struck again and again. A block: lightning comes down out
// of the eye, all five blaze, the laboratory and the town behind the hills have light, and
// bills fall out of the storm.
//
// Gavin, Dec 24: "What about one of them have the tesla eye of the storm or tower? The one
// with his wireless electricity theory???" And: "more lightening for the eye of the storm and
// make it contact each light bulb more." His pictures: tools/storm_art.py.
import { EASE, clamp, drawMark, mix, rng, rr } from '../../rental/draw.js';
import { glow, jag, strike } from '../../steam/spark.js';
import { CRACK, LOCK_COUNT, circle, put, stepScene, tag } from './steps.js';

const TAU = Math.PI * 2, FONT = "'Chakra Petch',sans-serif", MINT = '110,245,195', WHITE = '236,255,246';
// the ground the tower stands on, its top, and the middle and half the size of what is on it; the eye; the ring of clouds' radius and how flat it is seen
const FEET = 101, TOP = -97, HIGH = FEET - TOP, DOME = [0, TOP + HIGH * 0.166, 52, 33], EYE = -129, RING = 250, FLAT = 0.29;
// the lamps: where they stand, how high they are, where the middle of the bulb is; the horizon of the painting
const LAND = 122, LAMP = 74, BULB = LAND - LAMP + LAMP * 0.209, SKYLINE = 57;
const LAB = [71, 88];                                                 // its foot, how wide
// how far apart the lamps stand: the card is wider than the scene on most phones
const apart = (v) => clamp((v.r - v.l - 46) / 4, 58, 90);
const rim = (a, k = 1) => ({ x: DOME[0] + Math.cos(a) * DOME[2] * k, y: DOME[1] + Math.sin(a) * DOME[3] * k });      // on the edge of the top, k of the way out
// a soft light r across, from a picture of one: many of them a frame, and a gradient for each would be slow
const spot = (x, L, px, py, r, a) => { if (a <= 0.01) return; const q = x.globalAlpha; x.globalAlpha = q * Math.min(1, a); x.drawImage(L.c, px - r, py - r, r * 2, r * 2); x.globalAlpha = q; };
// lightning from a to b, with a few twigs; the same for the same seed
function bolt(x, a, b, seed, k, w, twigs = 2, wild = 0.34) {
  const pts = jag(a, b, seed, wild, 0), r = rng(seed + 7), far = Math.hypot(b.x - a.x, b.y - a.y); strike(x, pts, k, w);
  twigged(x, pts, a, b, seed, k, w, twigs, r, far);
}
function twigged(x, pts, a, b, seed, k, w, twigs, r, far) {
  for (let i = 0; i < twigs; i++) { const p = pts[Math.floor(pts.length * (0.22 + 0.55 * r()))], d = Math.atan2(b.y - a.y, b.x - a.x) + (r() < 0.5 ? -1 : 1) * (0.45 + 0.7 * r()), l = far * (0.16 + 0.22 * r()); strike(x, jag(p, { x: p.x + Math.cos(d) * l, y: p.y + Math.sin(d) * l }, seed + 11 + i, 0.42, 0), k * 0.7, w * 0.55); }
}
// from the top of the tower to the glass of lamp j, at px; to the one in front of the tower it goes round the outside
function reach(x, j, px, seed, k, w) {
  const r = rng(seed), s = j < 2 ? -1 : j > 2 ? 1 : r() < 0.5 ? -1 : 1, low = [0.02, 0.52, 0.92, 0.52, 0.02][j] + 0.26 * r(), a = rim(s > 0 ? low : Math.PI - low, 0.96), way = Math.atan2(a.y - BULB, (j === 2 ? s * 60 : a.x) - px) + (r() - 0.5) * 0.9;
  const b = { x: px - 0.8 + Math.cos(way) * 11, y: BULB + Math.sin(way) * 11 }, m = { x: s * (42 + 9 * r()), y: 6 + 18 * r() }, pts = j === 2 ? jag(a, m, seed, 0.30, 0).concat(jag(m, b, seed + 3, 0.30, 0).slice(1)) : jag(a, b, seed, 0.30, 0);
  strike(x, pts, k, w); twigged(x, pts, a, b, seed, k, w, 2, r, Math.hypot(b.x - a.x, b.y - a.y) * 0.7); return b;
}

const storm = {
  size: [336, 292], turn: 0.5, from: [0, EYE], alive: true,
  // out of the eye, round with the storm, and down
  fly: (b, age, q) => { const a = b.a - age * 1.25, out = 6 + b.v * 0.62 * age * (0.6 + 0.5 * q); return [Math.cos(a) * out, EYE + 6 + Math.sin(a) * out * 0.22 + 30 * age * age]; },
  words: { font: FONT, under: FONT, weight: 700, size: 0.86, big: '#e9fff5', small: '#ffd989', patch: [2, 14, 11], solid: 0.62, glow: 'rgba(90,255,190,.95)', at: [0, -8] },
  paint(v, P, T) {
    const R = T.R, C = clamp;
    // the valley at night, as wide as the card; darker behind the heading and round the edges
    const sky = T.layer(v.x0 - 2, v.y0 - 2, v.x1 + 2, v.y1 + 2, (x) => {
      const w = v.x1 - v.x0 + 4, h = v.y1 - v.y0 + 4, im = P.valley;
      if (im) { const k = Math.max((v.x1 + 4) / (im.width * 0.425), (4 - v.x0) / (im.width * 0.575), (SKYLINE - v.y0 + 4) / (im.height * 0.735), (v.y1 - SKYLINE + 4) / (im.height * 0.265)); x.drawImage(im, -im.width * 0.575 * k, SKYLINE - im.height * 0.735 * k, im.width * k, im.height * k); }
      else { const g = x.createLinearGradient(0, v.y0, 0, v.y1); g.addColorStop(0, '#12241f'); g.addColorStop(C((SKYLINE - v.y0) / h, 0, 1), '#3b5a4e'); g.addColorStop(C((SKYLINE - v.y0) / h + 0.002, 0, 1), '#14261a'); g.addColorStop(1, '#0a150e'); x.fillStyle = g; x.fillRect(v.x0 - 2, v.y0 - 2, w, h); }
      x.fillStyle = 'rgba(2,14,11,.30)'; x.fillRect(v.x0 - 2, v.y0 - 2, w, h);
      const up = x.createLinearGradient(0, v.y0, 0, EYE + 10); up.addColorStop(0, 'rgba(2,13,10,.86)'); up.addColorStop(0.55, 'rgba(2,13,10,.60)'); up.addColorStop(1, 'rgba(2,13,10,0)'); x.fillStyle = up; x.fillRect(v.x0 - 2, v.y0 - 2, w, EYE + 12 - v.y0);
      const low = x.createLinearGradient(0, 96, 0, v.y1); low.addColorStop(0, 'rgba(3,18,13,0)'); low.addColorStop(1, 'rgba(3,18,13,.82)'); x.fillStyle = low; x.fillRect(v.x0 - 2, 96, w, Math.max(0, v.y1 - 94));
      const g = x.createRadialGradient(0, -10, 90, 0, -10, 250); g.addColorStop(0, 'rgba(0,8,6,0)'); g.addColorStop(1, 'rgba(0,8,6,.55)'); x.fillStyle = g; x.fillRect(v.x0 - 2, v.y0 - 2, w, h);
    });
    const tw = P.tower ? (HIGH * P.tower.width) / P.tower.height : 100, box = [-tw / 2 - 5, TOP - 5, tw / 2 + 5, FEET + 7];
    const plain = (x) => {
      if (P.tower) { x.drawImage(P.tower, -tw / 2, TOP, tw, HIGH); return; }
      x.strokeStyle = '#4b3a28'; x.lineWidth = 2.6; x.lineCap = 'round'; x.beginPath(); for (const s of [-1, 1]) { x.moveTo(s * 22, TOP + 58); x.lineTo(s * 44, FEET); x.moveTo(s * 8, TOP + 58); x.lineTo(s * 16, FEET); } for (let i = 0; i < 6; i++) { const y = TOP + 62 + i * 24, a = 23 + i * 3.8; x.moveTo(-a, y); x.lineTo(a, y); x.moveTo(-a, y); x.lineTo(a + 3, y + 24); x.moveTo(a, y); x.lineTo(-a - 3, y + 24); } x.stroke();
      x.fillStyle = '#7a5230'; x.beginPath(); x.ellipse(DOME[0], DOME[1], DOME[2], DOME[3], 0, 0, TAU); x.fill();
    };
    const tower = T.layer(...box, (x) => {
      x.fillStyle = 'rgba(0,6,4,.55)'; x.beginPath(); x.ellipse(0, FEET - 1, 56, 5.5, 0, 0, TAU); x.fill(); plain(x);
      // further off than the lamps: a little of the night over it, more towards its feet
      x.globalCompositeOperation = 'source-atop'; const g = x.createLinearGradient(0, TOP, 0, FEET); g.addColorStop(0, 'rgba(4,28,22,.10)'); g.addColorStop(0.55, 'rgba(6,34,27,.26)'); g.addColorStop(1, 'rgba(10,44,35,.50)'); x.fillStyle = g; x.fillRect(box[0], TOP, box[2] - box[0], HIGH);
    });
    // the same under power: only its own light and shade, in green light; the top, and the coil that feeds it
    const power = (keep) => T.layer(...box, (x) => { plain(x); x.globalCompositeOperation = 'color'; x.fillStyle = '#49f5b4'; x.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]); x.globalCompositeOperation = 'overlay'; x.globalAlpha = 0.65; plain(x); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; plain(x); keep(x); });
    const shines = (L) => T.layer(...box, (x) => { put(x, L); x.globalCompositeOperation = 'multiply'; for (let i = 0; i < 3; i++) put(x, L); x.globalCompositeOperation = 'destination-in'; put(x, L); });
    const top = power((x) => { const g = x.createLinearGradient(0, TOP + HIGH * 0.30, 0, TOP + HIGH * 0.36); g.addColorStop(0, '#000'); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]); });
    const coil = power((x) => { const g = x.createLinearGradient(-5.4, 0, 5.4, 0); for (const [q, a] of [[0, 0], [0.12, 1], [0.88, 1], [1, 0]]) g.addColorStop(q, `rgba(0,0,0,${a})`); x.fillStyle = g; x.fillRect(-5.4, TOP + HIGH * 0.345, 10.8, HIGH * 0.52); });
    const lampW = P.lamp ? (LAMP * P.lamp.width) / 2 / P.lamp.height : 30, lamp = (on) => T.layer(-lampW / 2 - 2, LAND - LAMP - 2, lampW / 2 + 2, LAND + 3, (x) => {
      if (P.lamp) { if (!on) { x.fillStyle = 'rgba(0,6,4,.6)'; x.beginPath(); x.ellipse(1, LAND - 2, lampW * 0.6, 3.6, 0, 0, TAU); x.fill(); } x.drawImage(P.lamp, on ? P.lamp.width / 2 : 0, 0, P.lamp.width / 2, P.lamp.height, -lampW / 2, LAND - LAMP, lampW, LAMP); return; }
      circle(x, 11.5, 0, BULB); x.fillStyle = on ? '#b6ffe0' : 'rgba(40,80,68,.6)'; x.fill(); if (!on) { x.strokeStyle = '#9fd8c2'; x.lineWidth = 0.9; x.stroke(); x.fillStyle = '#8a6430'; x.fillRect(-1.8, BULB + 12, 3.6, LAND - BULB - 14); x.fillRect(-12, LAND - 5, 24, 5); }
    }, 1.1);
    const left = Math.max(v.l + 3, -2 * apart(v) - 24), [foot, wide] = LAB, lh = P.lab ? (wide * P.lab.height) / 2 / P.lab.width : 0, lab = P.lab ? [0, 1].map((n) => T.layer(left - 2, foot - lh - 2, left + wide + 2, foot + 3, (x) => { if (!n) { x.fillStyle = 'rgba(0,8,5,.5)'; x.beginPath(); x.ellipse(left + wide / 2, foot - 0.5, wide * 0.52, 2.6, 0, 0, TAU); x.fill(); } x.drawImage(P.lab, 0, (n * P.lab.height) / 2, P.lab.width, P.lab.height / 2, left, foot - lh, wide, lh); if (!n) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(8,38,30,.24)'; x.fillRect(left - 2, foot - lh - 2, wide + 4, lh + 5); } }, 1.1)) : null;
    // the light that falls through the eye, softer towards its sides
    const ray = T.layer(-86, EYE, 86, FEET, (x) => { x.globalCompositeOperation = 'lighter'; const g = x.createLinearGradient(0, EYE, 0, FEET); g.addColorStop(0, `rgba(${MINT},.085)`); g.addColorStop(0.5, `rgba(${MINT},.032)`); g.addColorStop(1, `rgba(${MINT},0)`); x.fillStyle = g; for (let i = 1; i <= 12; i++) { const k = (i / 12) ** 0.8; x.beginPath(); x.moveTo(-22 * k, EYE); x.lineTo(22 * k, EYE); x.lineTo(84 * k, FEET); x.lineTo(-84 * k, FEET); x.closePath(); x.fill(); } }, 0.7);
    // mist over the meadow, between the tower and the lamps
    const mist = T.layer(-110, -14, 110, 14, (x) => { const n = rng(5); for (let i = 0; i < 26; i++) { const px = -78 + n() * 156, r = 16 + n() * 22, a = 0.05 + 0.05 * n(); x.save(); x.translate(px, (n() - 0.5) * 7); x.scale(1, 0.30); const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(176,226,208,${a})`); g.addColorStop(1, 'rgba(176,226,208,0)'); x.fillStyle = g; circle(x, r); x.fill(); x.restore(); } }, 0.6);
    // the lights of the town at the foot of the hills, a fifth of them with every lamp
    const n = rng(23), houses = Array.from({ length: 34 }, () => ({ x: -36 + n() * 178, y: SKYLINE - 3.4 + n() * 3.6, r: 0.5 + n() * 0.55 })), light = (c, r = 40) => T.disc(r, (x) => glow(x, 0, 0, r, c, 1), 0.7);
    const town = Array.from({ length: LOCK_COUNT }, (_, j) => T.layer(-42, SKYLINE - 9, 148, SKYLINE + 6, (x) => houses.forEach((l, k) => { if (k % LOCK_COUNT !== j) return; glow(x, l.x, l.y, 4.5, '255,220,140', 0.42); x.fillStyle = 'rgb(255,236,176)'; x.fillRect(l.x - l.r, l.y - l.r * 0.6, l.r * 2, l.r * 1.3); })));
    return { sky, tower, top, gleam: shines(top), coil, off: lamp(false), on: lamp(true), lab, left, ray, mist, town, mint: light(MINT), white: light(WHITE), ring: P.ring || null, cash: P.cash || null, R };
  },
  draw(x, S, A) {
    const { t, blk } = S, C = clamp, live = !S.calm, rage = blk > 0.12 ? C((blk - 0.12) * 3, 0, 1) * C((CRACK.closed - blk) / 1.3, 0, 1) : 0, hit = blk > CRACK.unlock ? Math.exp(-(blk - CRACK.unlock) * 1.1) : 0;
    let pulse = 0; for (const r of S.runs) pulse = Math.max(pulse, (0.35 + 0.65 * r.f) * Math.exp(-Math.max(0, r.age - 0.16) * 3.2) * C(r.age / 0.16, 0, 1));
    const beat = Math.floor(t / 0.07), power = C(0.10 + 0.16 * S.f + 0.68 * pulse + rage, 0, 1) * (live ? 0.93 + 0.07 * Math.sin(t * 23) : 1);
    // lightning to the lamps [which, how bright, which bolt, how wide]: to every one a share is good for; in between now to one that is lit, now to another; and at times to one that is not, which only flares up
    const px = (j) => (j - 2) * apart(S.view), hits = [], flick = Math.floor(t / 0.075);
    for (let j = 0; j < LOCK_COUNT; j++) {
      const on = S.step(j) > 0.5; if (!live) { if (on) hits.push([j, 0.8, j * 7 + 3, 0.5]); continue; }
      const every = on ? 0.94 + 0.13 * j : 4.1 + 0.6 * j, q = t / every + j * 0.41, n = Math.floor(q), age = (q - n) * every - rng(n * 31 + j * 7)() * every * 0.55, lasts = on ? 0.36 : 0.24;
      if (age > 0 && age < lasts) hits.push([j, (on ? 0.92 : 0.6) * C((lasts - age) * 8, 0, 1), n * 57 + j * 13 + flick, on ? 0.62 : 0.40]);
      for (const r of S.runs) { const a = r.age - 0.14 - 0.035 * Math.abs(j - 2); const good = r.f * LOCK_COUNT - j; if (good >= 0.98 && a > 0 && a < 0.46) hits.push([j, C((0.46 - a) * 6, 0, 1), r.seed * 71 + j * 5 + flick, 0.55 + 0.45 * r.f]); else if (good > 0.25 && a > 0.05 && a < 0.24) hits.push([j, 0.5, r.seed * 71 + j * 5 + flick, 0.38]); }
      if (rage && rng(Math.floor(t / 0.24) * 3 + j * 17)() < 0.42 + 0.55 * hit) hits.push([j, rage * 0.95, flick * 11 + j, 0.72 + 0.35 * hit]);
    }
    // how bright each lamp is: lit for good, called by a share as far as it reaches, or a glimmer while its step is under way
    const lamps = Array.from({ length: LOCK_COUNT }, (_, j) => {
      let a = S.step(j) * (live ? 0.93 + 0.07 * Math.sin(t * 2.1 + j * 1.7) : 1); for (const r of S.runs) { const age = r.age - 0.22 - 0.05 * Math.abs(j - 2); if (age > 0 && r.f * LOCK_COUNT - j >= 0.98) a = Math.max(a, Math.exp(-age * 3.4)); }
      for (const [i, k] of hits) if (i === j) a = Math.max(a, S.step(j) > 0.5 ? k : k * 0.75);
      const next = S.part(j) * (1 - S.step(j)); if (next > 0) a = Math.max(a, next * 0.34 * (live ? 0.72 + 0.28 * Math.sin(t * 17 + Math.sin(t * 5.3) * 3) : 0.8)); return C(a, 0, 1);
    });
    if (rage && live) x.translate(Math.sin(t * 57) * 0.6 * hit, Math.sin(t * 43) * 0.5 * hit);
    put(x, A.sky);
    if (live) { const slot = Math.floor(t / 4.7), r = rng(slot + 3), age = t - slot * 4.7, at = 0.4 + 3 * r(); if (r() < 0.62 && age > at && age < at + 0.34) { const s = r() < 0.5 ? -1 : 1, px = s * (74 + 74 * r()), k = age < at + 0.09 || (age > at + 0.15 && age < at + 0.24) ? 1 : 0.35; x.save(); x.globalCompositeOperation = 'lighter'; spot(x, A.mint, px, SKYLINE - 34, 78, 0.20 * k); bolt(x, { x: px - 12 * s, y: SKYLINE - 78 - 16 * r() }, { x: px, y: SKYLINE - 7 }, slot * 7, 0.75 * k, 0.42, 1, 0.4); x.restore(); } }
    // the storm turns at one steady pace whatever comes in (Gavin: "the storm clouds above should be steady smooth swirl?"); only a
    // block carries it round once more, gently in and gently out, so that it goes on where it would have been
    const u = C(blk / CRACK.end, 0, 1), turn = -(live ? t * 0.09 + (blk > 0 ? TAU * u - Math.sin(TAU * u) : 0) : 0.5), ring = (k, a, how) => { x.save(); x.imageSmoothingQuality = 'low'; x.translate(0, EYE); x.scale(k, k * FLAT); x.rotate(how); x.globalAlpha = a; x.drawImage(A.ring, -RING, -RING, RING * 2, RING * 2); x.restore(); };
    if (A.ring) { ring(1, 0.95, turn); if (rage > 0.02) { x.globalCompositeOperation = 'lighter'; ring(1, rage * 0.2, turn); x.globalCompositeOperation = 'source-over'; } }
    x.save(); x.globalCompositeOperation = 'lighter';
    // the eye, and what light falls through it
    x.save(); x.translate(0, EYE); x.scale(1, FLAT); spot(x, A.white, 0, 0, 40 + 36 * S.open, 0.24 + 0.22 * power + 0.30 * S.open); x.restore();
    x.save(); x.scale(0.62 + 0.55 * S.open, 1); x.globalAlpha = C(0.20 + 0.18 * power + 0.55 * S.open, 0, 1); put(x, A.ray); x.restore();
    // the town
    A.town.forEach((L, j) => { const on = Math.max(S.step(j), rage); if (on < 0.05) return; x.globalAlpha = on * (live ? 0.84 + 0.16 * Math.sin(t * 1.3 + j * 1.9) : 0.9); put(x, L); }); x.globalAlpha = 1;
    x.restore();
    if (A.lab) { put(x, A.lab[0]); const a = C(0.10 + 0.35 * S.f + 0.6 * pulse + rage, 0, 1) * (live ? 0.92 + 0.08 * Math.sin(t * 9.7) : 1); x.globalAlpha = a; put(x, A.lab[1]); x.globalAlpha = 1; x.save(); x.globalCompositeOperation = 'lighter'; x.translate(A.left + LAB[1] / 2, LAB[0] - 12); x.scale(1, 0.34); spot(x, A.mint, 0, 0, LAB[1] * 0.62, 0.22 * a); x.restore(); }
    // rounds won before this one: a bundle for each, by the laboratory
    const n = Math.ceil(S.pile - 1e-6); if (n > 0 && A.cash) for (let i = 0; i < Math.min(n, 3); i++) { const late = i === n - 1 ? 1 - C(S.pile - (n - 1), 0, 1) : 0; x.save(); x.globalAlpha = 1 - late; x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 5 * A.R; x.drawImage(A.cash, 1.5 * apart(S.view) - 17 + [0, 12, 6][i], FEET - 6 - [0, 0, 8][i] - 20 * late, 24, (24 * A.cash.height) / A.cash.width); x.restore(); }
    // lightning behind the tower
    x.save(); x.globalCompositeOperation = 'lighter';
    if (rage && live) for (let i = 0; i < 3; i++) { const r = rng(beat * 13 + i * 101), s = i % 2 ? 1 : -1; if (r() > 0.35 + 0.55 * hit) continue; const from = { x: s * (60 + 130 * r()), y: EYE - 6 + 44 * r() }; bolt(x, from, rim(s > 0 ? -0.75 + 0.7 * r() : -Math.PI + 0.75 - 0.7 * r(), 0.95), beat * 7 + i, rage * (0.45 + 0.45 * r()), 0.62, 2); }
    x.restore();
    put(x, A.tower);
    // power: up the coil, into the top, and a wave out of it
    x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = C(power * 0.9, 0, 1); put(x, A.coil); x.globalCompositeOperation = 'source-over'; x.globalAlpha = C((power - 0.10) * 1.05, 0, 0.88); put(x, A.top); x.globalCompositeOperation = 'lighter'; x.globalAlpha = C(0.16 + 0.80 * power, 0, 1); put(x, A.gleam); x.globalAlpha = 1;
    for (const r of S.runs) if (r.age < 0.2 && live) { const y = mix(FEET - 24, TOP + 62, r.age / 0.2); spot(x, A.white, 0, y, 17, 0.75); }
    spot(x, A.mint, DOME[0], DOME[1], 92, 0.12 + 0.30 * power);
    if (live) {
      for (const r of S.runs) { const q = (r.age - 0.16) / 1.0; if (q <= 0 || q >= 1) continue; for (const d of [0, 0.10]) { const p = C(q - d, 0, 1); if (p <= 0) continue; const e = EASE.out(p); x.lineCap = 'round'; x.lineWidth = 0.7 + 2.4 * (1 - p); x.strokeStyle = `rgba(${MINT},${(1 - p) ** 1.5 * (0.07 + 0.15 * r.f) * (d ? 0.55 : 1)})`; const fine = x.lineWidth; for (const h of [1.0, 0.78, 0.54, 0.30]) for (const s of [0, Math.PI]) { x.beginPath(); x.ellipse(DOME[0], DOME[1], 58 + 170 * e, 40 + 158 * e, 0, s - h, s + h); x.lineWidth = fine; x.stroke(); if (h > 0.7) continue; x.save(); x.globalAlpha = 0.22; x.lineWidth = fine * 4.5; x.stroke(); x.restore(); } } }
      // sparks off its rim all the time; a share throws one up into the clouds
      const slot = Math.floor(t / 0.46), r = rng(slot), age = t - slot * 0.46; for (let i = 0; i < 2; i++) { const a = -Math.PI * r() * 1.1 + 0.15, l = 0.34 + 0.46 * r(), on = r() < 0.72 + 0.28 * power; if (on && age > i * 0.16 && age < i * 0.16 + 0.19) bolt(x, rim(a, 0.97), rim(a + (r() - 0.5) * 0.4, 1 + l), slot * 5 + i + Math.floor(age / 0.06) * 91, 0.85, 0.44, 1, 0.5); }
      { const every = 1.7, n = Math.floor(t / every), r4 = rng(n + 77), age = t - n * every - r4() * 1.2, s = r4() < 0.5 ? -1 : 1; if (age > 0 && age < 0.32) bolt(x, rim(-Math.PI / 2 + s * (0.3 + 0.8 * r4()), 0.96), { x: s * (44 + 100 * r4()), y: EYE + 24 * r4() }, n * 19 + flick, 0.9 * C((0.32 - age) * 8, 0, 1), 0.6, 2); }
      for (const q of S.runs) if (q.age > 0.14 && q.age < 0.42) { const s = q.seed % 2 ? 1 : -1, r2 = rng(q.seed * 3), a = -Math.PI / 2 + s * (0.35 + 0.75 * r2()); bolt(x, rim(a, 0.96), { x: s * (40 + 95 * r2()), y: EYE + 2 + 22 * r2() }, q.seed * 17 + Math.floor(q.age / 0.07), (0.35 + 0.65 * q.f) * C((0.42 - q.age) * 8, 0, 1), 0.45 + 0.45 * q.f, 2); }
      // a block: out of the eye, into its top
      if (blk > CRACK.unlock - 0.04 && rage) { const k = blk < CRACK.unlock + 0.5 ? 1 : 0.25 + 0.5 * hit; if (blk < CRACK.unlock + 0.7 || beat % 9 < 2 + 3 * hit) for (let i = 0; i < 2; i++) bolt(x, { x: (i ? 7 : -3), y: EYE }, { x: (i ? -9 : 5), y: TOP + 3 }, beat * 3 + i * 57, k * rage, i ? 0.8 : 1.7, 2, 0.5); for (let i = 0; i < 2; i++) { const r3 = rng(beat * 29 + i * 7), s = i ? 1 : -1; if (r3() < 0.30 + 0.6 * hit) bolt(x, rim(s > 0 ? 0.2 - 0.9 * r3() : Math.PI - 0.2 + 0.9 * r3(), 0.96), { x: s * (92 + 70 * r3()), y: -70 + 110 * r3() }, beat * 31 + i, rage * 0.8, 0.6, 3); } }
    } else for (const [a, s] of [[-2.5, 3], [-0.55, 8], [-1.8, 12]]) bolt(x, rim(a, 0.97), rim(a - 0.1, 1.6), s, 0.75, 0.42, 1, 0.5);
    x.restore();
    const drift = live ? Math.sin(t * 0.13) * 26 : 0; for (const [px, py, k, a] of [[-70 + drift, FEET + 4, 1, 0.85], [84 - drift * 0.8, FEET + 1, 1.05, 0.75], [10 + drift * 0.5, FEET + 9, 1.15, 0.6]]) { x.save(); x.globalAlpha = a; x.translate(px, py); x.scale(k, 1); put(x, A.mist); x.restore(); }
    // the lamps: no wire leads to them, only lightning
    x.save(); x.globalCompositeOperation = 'lighter'; const touch = hits.map(([j, k, seed, w]) => [reach(x, j, px(j), seed, k, w), k]); x.restore();
    for (let j = 0; j < LOCK_COUNT; j++) {
      const a = Math.max(lamps[j], rage), at = px(j); x.save(); x.translate(at, 0);
      if (a > 0.03) { x.save(); x.globalCompositeOperation = 'lighter'; x.translate(0, LAND - 1); x.scale(1, 0.22); spot(x, A.mint, 0, 0, 34, 0.50 * a); x.restore(); }
      put(x, A.off); if (a > 0.02) { x.globalAlpha = C(a * 1.05, 0, 1); put(x, A.on); x.globalAlpha = 1; x.globalCompositeOperation = 'lighter'; spot(x, A.mint, -0.8, BULB, 42, 0.60 * a); spot(x, A.white, -0.8, BULB - 1, 10, 0.60 * a); }
      x.restore();
      if (S.view.labels && S.net > 0) { const on = S.step(j) > 0.5, last = j === LOCK_COUNT - 1; tag(x, S.diff(j), at, LAND + 12.5, { font: FONT, size: Math.max(10, 9.4 * S.px), pad: 4, least: 34, r: 2, fill: '#06130f', line: on ? 'rgba(110,245,195,.9)' : last ? 'rgba(240,190,96,.95)' : 'rgba(160,214,190,.42)', ink: on ? '#c4ffe6' : last ? '#ffd989' : '#a9cdbd' });
        if (last) { x.save(); x.font = `700 ${Math.max(8.8, 8.4 * S.px)}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.shadowColor = 'rgba(0,10,8,.95)'; x.shadowBlur = 4 * S.view.dpr * S.view.s; x.fillStyle = '#ffd989'; x.fillText(S.text.block, at, LAND - LAMP - 4, 62); x.restore(); } }
    }
    // where it strikes the glass
    x.save(); x.globalCompositeOperation = 'lighter'; for (const [b, k] of touch) { spot(x, A.mint, b.x, b.y, 15, 0.8 * k); spot(x, A.white, b.x, b.y, 5.5, k); } x.restore();
  },
};
export const createStorm = stepScene(storm);
export const stormPictures = { valley: '/steam/storm-valley.webp?v=f45431cc', ring: '/steam/storm-ring.webp?v=3f0d25d3', tower: '/steam/storm-tower.webp?v=0d38eb22', lab: '/steam/storm-lab.webp?v=7c2e8de1', lamp: '/steam/storm-lamp.webp?v=a38ad0e5', cash: '/vault/cash.webp?v=a7539c0b' };
