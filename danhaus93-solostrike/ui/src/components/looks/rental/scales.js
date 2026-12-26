// Greenback's rental card: tip the scales. Cash in one pan, five iron weights in the other, each 10x harder to move than
// the one before. Gavin, Dec 24 2026: "I like the scales but its missing something! Like what makes the weights fall
// off??? Need to have the shares flowing in and trying to knock off the weigjts?  The better the share the bigger the
// weight it moves???" So the shares come flying in from the right, as pickaxes, the better the bigger, and each goes for
// the first weight it can't take: a weak one clinks off it, a better one rocks it, the harder the nearer it came. One
// that is good enough knocks it off the pan, and what is lighter with it; it tumbles down to its place in front, and the
// cash sinks a little. A block is one great pickaxe that takes the last of them: down goes the cash, and it's yours.
// In between a stream of small ones: the tries that were too weak to be a share.
// His engraving (Gemini), cut to pieces: the stand, the beam, a bowl, the cash, a weight. The chains are drawn here.
import { EASE, TAU, clamp, mix, rgba, rng, rr, shortDiff } from '../../rental/draw.js';
import { noteFace, useGlyph } from '../stack.js';
import { CRACK, LOCK_COUNT, inFrame, put, stepScene, thinOut } from './steps.js';

const INK = '#123a2b', PAPER = '#eff4e6', RED = '#a5341f', ink = [18, 58, 43], paper = [239, 244, 230], red = [165, 52, 31], TITLE = "'Abril Fatface',serif", BOOK = "'Old Standard TT',serif";
const PIVOT = [0, -76], ARM = 98, DROP = 104, BOWL = 118, SIZES = [0.70, 0.84, 1, 1.18, 1.4], STAND = 104, ROW = 129, SPOT = [-136, -72, 0, 72, 136], IN = [[38, 4], [17, 9], [-9, 9], [-34, 4], [5, -4]];     // where each weight stands: in front, and in the bowl, the lightest first in line
const HIT = 0.72, wide = (j) => 29 * SIZES[j], high = (j) => wide(j) * 1.34, LAND = 0.64;      // how long a share flies; a weight's width and height; when a falling one comes down (0 to 1)
const PICK = [200 / 520, 150 / 520], TIP = [-196 / 520, -72 / 520], AIM = -0.42;      // the pickaxe: what it turns round, its left point from there, and how it stands as it strikes
// what a share goes for, of the weights still up (0 the lightest), when it came f of the way to a block: the ones it is
// good enough for (take), and the first it is not (at), which it only rocks; part: how near it came to that one
export const aim = (f, up) => { const n = Math.min(LOCK_COUNT, Math.floor(f * LOCK_COUNT + 1e-6)); return { n, take: up.filter((j) => j < n), at: up.find((j) => j >= n), part: f * LOCK_COUNT - n, L: f >= 1 ? 108 : 37 + 44 * f }; };
const linear = (q) => (q < 0.5 ? Math.cbrt(q / 4) : 1 - Math.cbrt(2 * (1 - q)) / 2);      // EASE.io the other way round: from where it is to how long it has been going

const scales = {
  size: [334, 286], turn: 1.15, hit: HIT, keep: 10, from: [-98, 20], alive: true,
  words: { font: TITLE, under: BOOK, weight: 400, size: 0.9, big: INK, small: RED, patch: paper, solid: 0.95, at: [0, -34] },
  bill: (x) => { const im = noteFace(useGlyph(null)); x.drawImage(im, 0, 1.8, 64, 28.4); },
  paint(v, P, T) {
    const pic = (im, w) => { if (!im) return null; const h = (w * im.naturalHeight) / im.naturalWidth; return T.layer(-w / 2 - 1, -h - 1, w / 2 + 1, 1, (x) => x.drawImage(im, -w / 2, -h, w, h), 1.1); };
    const back = T.layer(v.x0, v.y0, v.x1, v.y1, (x) => {
      const wide = v.x1 - v.x0; x.fillStyle = rgba(ink, 0.5); for (let y = v.y0 + 1; y < 64; y += 2.6) { const q = clamp((64 - y) / (64 - v.y0), 0, 1); x.fillRect(v.x0, y, wide, 0.10 + 0.62 * q ** 1.8); }
      const g = x.createRadialGradient(0, -10, 40, 0, -10, 215); g.addColorStop(0, rgba(paper, 0.94)); g.addColorStop(0.62, rgba(paper, 0.6)); g.addColorStop(1, rgba(paper, 0)); x.fillStyle = g; x.fillRect(v.x0, v.y0, wide, v.y1 - v.y0);
      // the counter it all stands on
      const top = 92; x.fillStyle = '#dfe8d3'; x.fillRect(v.x0, top, wide, v.y1 - top); x.fillStyle = INK; for (let i = 0, y = top; y < v.y1; i++, y += 2.1 + i * 0.05) { x.globalAlpha = 0.16 + 0.02 * i; x.fillRect(v.x0, y, wide, 0.35 + 0.03 * i); } x.globalAlpha = 1; x.fillRect(v.x0, top - 0.6, wide, 1.4); x.globalAlpha = 0.5; x.fillRect(v.x0, top + 2.4, wide, 0.6); x.globalAlpha = 1; thinOut(x, v);
      const s = x.createRadialGradient(0, 0, 4, 0, 0, 80); s.addColorStop(0, rgba(ink, 0.5)); s.addColorStop(1, rgba(ink, 0)); x.save(); x.translate(14, 110); x.scale(1.25, 0.22); x.fillStyle = s; x.fillRect(-90, -90, 180, 180); x.restore();
      // the stand, a little shorter than he has it: a length of the plain column is left out
      if (P.stand) { const im = P.stand, w = STAND, u = w / im.naturalWidth, cut0 = 640, cut1 = 1173, h1 = cut0 * u, h2 = (im.naturalHeight - cut1) * u, foot = 112, l = -w * 0.497; x.drawImage(im, 0, cut1, im.naturalWidth, im.naturalHeight - cut1, l, foot - h2, w, h2); x.drawImage(im, 0, 0, im.naturalWidth, cut0 + 2, l, foot - h2 - h1, w, h1 + 0.6); }
    });
    const link = T.layer(-3, -4.6, 3, 4.6, (x) => { x.strokeStyle = INK; x.lineWidth = 1.5; x.beginPath(); x.ellipse(0, 0, 1.9, 3.5, 0, 0, TAU); x.stroke(); x.strokeStyle = PAPER; x.lineWidth = 0.4; x.beginPath(); x.ellipse(0, 0, 1.9, 3.5, 0, 2.6, 4.4); x.stroke(); }, 1.5), side = T.layer(-1.4, -4, 1.4, 4, (x) => { rr(x, -0.75, -3.4, 1.5, 6.8, 0.7); x.fillStyle = INK; x.fill(); }, 1.5);
    const inside = T.layer(-BOWL / 2 - 2, -14, BOWL / 2 + 2, 14, (x) => { x.beginPath(); x.ellipse(0, 0, BOWL * 0.488, 10.5, 0, 0, TAU); x.fillStyle = '#93ab99'; x.fill(); x.save(); x.clip(); x.strokeStyle = INK; for (let i = 0; i < 16; i++) { x.globalAlpha = 0.75; x.lineWidth = 0.9 - i * 0.04; x.beginPath(); x.ellipse(0, -9 + i * 1.3, BOWL * 0.5, 10, 0, Math.PI, TAU); x.stroke(); } x.restore(); x.beginPath(); x.ellipse(0, 0, BOWL * 0.488, 10.5, 0, 0, TAU); x.strokeStyle = INK; x.lineWidth = 1.1; x.stroke(); });
    const knob = T.layer(-20, -20, 20, 26, (x) => { if (P.stand) { const im = P.stand, u = STAND / im.naturalWidth; x.drawImage(im, 0, 290, im.naturalWidth, 210, -STAND * 0.497, (290 - 385) * u, STAND, 210 * u); } });
    const picks = [26, 46, 70, 108].map((L) => ({ L, art: T.layer(-L * 0.46, -L * 0.36, L * 0.46, L * 0.78, (x) => { if (P.pick) { const w = (399 / 520) * L, c = T.layer(-1, -1, w + 1, L + 1, (y) => { y.drawImage(P.pick, 0, 0, w, L); y.globalCompositeOperation = 'source-in'; y.fillStyle = PAPER; y.fillRect(-1, -1, w + 2, L + 2); }, 1.1), e = 0.7 + L * 0.012; for (let i = 0; i < 12; i++) x.drawImage(c.c, -PICK[0] * L + c.x0 + Math.cos((i / 12) * TAU) * e, -PICK[1] * L + c.y0 + Math.sin((i / 12) * TAU) * e, c.w, c.h); x.drawImage(P.pick, -PICK[0] * L, -PICK[1] * L, w, L); }      // with an edge of paper round it, so it stands out from what it flies over
      else { x.strokeStyle = INK; x.lineWidth = L * 0.08; x.beginPath(); x.moveTo(0, -L * 0.2); x.lineTo(0, L * 0.7); x.stroke(); } }, 1.1) }));
    useGlyph(P.glyph || null); return { picks, aims: new Map(), back, link, side, inside, knob, beam: P.beam, cash: pic(P.cash, 98), bowl: pic(P.bowl, BOWL), weights: SIZES.map((k) => pic(P.weight, 29 * k)) };
  },
  draw(x, S, A) {
    const { t, blk } = S, v = S.view, fresh = S.fresh >= 0 && S.fresh < 1.9 && blk >= CRACK.closed - 0.02, back = (j) => EASE.io((S.fresh - 0.1 - 0.13 * (LOCK_COUNT - 1 - j)) / 0.75), step = (j) => (fresh ? 1 - back(j) : S.step(j)), still = (j) => step(j) < 0.004;
    // what each share goes for: the ones it takes, and the first it can't
    const live = S.calm ? [] : S.runs, all = [0, 1, 2, 3, 4], up = all.filter(still); for (const r of live) if (!A.aims.has(r.seed)) { const r2 = rng(r.seed * 97 + 5); A.aims.set(r.seed, { ...aim(r.f, up), y: r2(), v: r2() }); if (A.aims.size > 40) A.aims.delete(A.aims.keys().next().value); A.last = t; }
    const push = (r) => { const a = A.aims.get(r.seed); return a.at === undefined || a.take.length ? 1 : a.at === a.n ? 0.22 + 0.78 * a.part : 0.06 + 0.10 * r.f; };      // how hard it hits what it hits
    // how the beam hangs: iron down to begin with, a little less with every weight off the pan, and cash down at the end
    let a = 0.30; for (let j = 0; j < LOCK_COUNT - 1; j++) a -= 0.082 * EASE.io(linear(step(j)) * 1.6); a -= 0.36 * EASE.drop(linear(step(4)) * 1.3);
    let swing = 0; for (const r of live) { const q = r.age - HIT; if (q > 0) { const m = push(r); a += 0.045 * m * Math.exp(-q * 2.8) * Math.sin(q * 9); swing += 0.085 * m * Math.exp(-q * 2.2) * Math.sin(q * 6.5); } }
    if (!S.calm) a += 0.006 * Math.sin(t * 0.9) + 0.004 * Math.sin(t * 1.7 + 1);
    put(x, A.back);
    const c = Math.cos(a), s = Math.sin(a), hook = (d) => [PIVOT[0] + d * ARM * c + 5 * s * d, PIVOT[1] + d * ARM * s + 11], sway = (d) => (S.calm ? 0 : 0.018 * Math.sin(t * 1.3 + d) + (d > 0 ? swing : -swing * 0.35));
    const chain = (x0, y0, x1, y1) => { const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(d / 5.1)), w = Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2; for (let i = 0; i < n; i++) { const q = (i + 0.5) / n; x.save(); x.translate(mix(x0, x1, q), mix(y0, y1, q)); x.rotate(w); x.scale(1, (d / n) / 5.1); put(x, i % 2 ? A.side : A.link); x.restore(); } };
    const pan = (d, load) => {
      const [hx, hy] = hook(d); x.save(); x.translate(hx, hy); x.rotate(sway(d)); x.strokeStyle = INK; x.lineWidth = 1.5; x.beginPath(); x.arc(0, 2, 3.4, 0, TAU); x.stroke(); chain(0, 5, 0, DROP - 9); x.save(); x.translate(0, DROP); put(x, A.inside); load(); x.restore();
      x.save(); x.translate(0, DROP + 26); if (A.bowl) put(x, A.bowl); x.restore(); for (const q of [-1, 1]) chain(q, 5, q * BOWL * 0.455, DROP - 1); x.restore();
    };
    const [rx, ry] = hook(1), w1 = sway(1), onPan = (lx, ly) => [rx + lx * Math.cos(w1) - (DROP + ly) * Math.sin(w1), ry + lx * Math.sin(w1) + (DROP + ly) * Math.cos(w1)];
    // how far a weight is tipped by what has just hit it: over its left edge, back, over the other, less every time
    const tip = (j) => { let q = 0; for (const r of live) { const m = A.aims.get(r.seed), g = r.age - HIT - 0.10 * m.take.length; if (g > 0 && m.at === j) { const k = m.take.length ? 0.15 + 0.7 * m.part : push(r); q -= 0.86 * k * Math.exp(-g * (4.2 - 1.5 * k)) * Math.sin(g * (13 - 5.5 * k)); } } return q; };
    pan(-1, () => { if (A.cash) { x.save(); x.translate(0, 14); put(x, A.cash); x.restore(); } });
    pan(1, () => { for (const j of [4, 3, 2, 1, 0]) if (still(j) && A.weights[j]) { const q = tip(j) + (S.calm || !(t - A.last < 90) ? 0 : 0.012 * Math.sin(t * 31 + j * 2) * Math.max(0, Math.sin(t * 3.1 + j * 1.9)) ** 8 * (j === up[0] ? 1 : 0)), e = (q < 0 ? -1 : 1) * wide(j) * 0.43; x.save(); x.translate(IN[j][0] + e, IN[j][1] + 5); x.rotate(q); x.translate(-e, 0); put(x, A.weights[j]); x.restore(); } });
    if (A.beam) { const w = 226, im = A.beam, h = (w * im.naturalHeight) / im.naturalWidth; x.save(); x.translate(...PIVOT); x.rotate(a); x.drawImage(im, -w * 0.5, -h * 0.40, w, h); x.restore(); x.save(); x.translate(...PIVOT); put(x, A.knob); x.restore(); }
    // each one's place in front
    const down = (j) => !still(j) && (fresh ? step(j) > 0.96 : linear(step(j)) >= LAND); for (let j = 0; j < LOCK_COUNT; j++) { const w = wide(j) * 0.52, here = down(j); if (!here) { x.strokeStyle = rgba(ink, 0.5); x.lineWidth = 0.9; x.setLineDash([2.6, 2.2]); x.beginPath(); x.ellipse(SPOT[j], ROW - 16, w, 3.6, 0, 0, TAU); x.stroke(); x.setLineDash([]); } else { x.fillStyle = rgba(ink, 0.35); x.beginPath(); x.ellipse(SPOT[j] + 3, ROW - 15, w * 1.06, 3.4, 0, 0, TAU); x.fill(); } }
    // the ones that are off: knocked over the edge, down, a bounce or two. For a new round they hop back in
    for (const j of [4, 3, 2, 1, 0]) {
      if (still(j) || !A.weights[j]) continue; const [x0, y0] = onPan(IN[j][0], IN[j][1] + 5), x1 = SPOT[j], y1 = ROW - 14, q = step(j), light = 1 - j / 5; let px, py, rot = 0, u = 1;
      if (fresh) { px = mix(x0, x1, q); py = mix(y0, y1, q) - 62 * Math.sin(q * Math.PI); } else {
        u = linear(q); const p = Math.min(1, u / LAND), g = Math.max(0, u - LAND) / (1 - LAND); px = mix(x0, x1, 1 - (1 - u) ** (j < 3 ? 1.35 : 1.9)); py = u < LAND ? mix(y0, y1, p) - (26 + 22 * light) * 4 * p * (1 - p) : y1 - (g < 0.62 ? (4 + 12 * light) * Math.sin((g / 0.62) * Math.PI) : (1.5 + 4 * light) * Math.sin(((g - 0.62) / 0.38) * Math.PI));
        rot = j < 3 ? -TAU * (j === 0 ? 2 : 1) * (1 - (1 - p) ** 1.25) : -0.55 * Math.sin(p * Math.PI) + 0.07 * Math.sin(g * 9) * (1 - g);
      }
      const h = high(j) * 0.45; x.save(); x.translate(px, py - h); x.rotate(rot); x.translate(0, h); put(x, A.weights[j]); x.restore();
      // where it comes down, the dust
      const k = (u - LAND) / 0.30; if (!fresh && k > 0 && k < 1) { x.strokeStyle = rgba(ink, 0.8 * (1 - k)); x.lineWidth = 1; x.beginPath(); for (const d of [-1, 1]) for (let i = 0; i < 4; i++) { const w = wide(j) * 0.5 + 3 + k * (8 + 5 * i), g = -0.12 - 0.26 * i; x.moveTo(px + d * w, y1 + Math.sin(g) * w * 0.4); x.lineTo(px + d * (w + 5 * (1 - k) + 2), y1 + Math.sin(g) * (w + 6) * 0.5); } x.stroke(); }
    }
    // the cash comes down on the counter
    const fell = (linear(step(4)) * 1.3 - 0.62) / 0.4; if (!fresh && !S.calm && fell > 0 && fell < 1) { const [hx, hy] = hook(-1), y = hy + DROP + 25; x.strokeStyle = rgba(ink, 0.85 * (1 - fell)); x.lineWidth = 1.3; x.beginPath(); for (const d of [-1, 1]) for (let i = 0; i < 6; i++) { const w = 44 + fell * (22 + 9 * i), g = -0.05 - 0.2 * i; x.moveTo(hx + d * w, y + Math.sin(g) * w * 0.5); x.lineTo(hx + d * (w + 10 * (1 - fell) + 3), y + Math.sin(g) * (w + 12) * 0.55); } x.stroke(); }
    if (v.labels !== false) for (let j = 0; j < LOCK_COUNT; j++) { const on = down(j), word = S.diff(j), last = j === LOCK_COUNT - 1; x.font = `700 9.4px ${BOOK}`; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = x.measureText(word).width + 9, y = ROW + 1; rr(x, SPOT[j] - w / 2, y - 7, w, 14, 1.6); x.fillStyle = on ? INK : PAPER; x.fill(); x.strokeStyle = last && !on ? RED : INK; x.lineWidth = 0.9; x.stroke(); x.fillStyle = on ? PAPER : last ? RED : INK; x.fillText(word, SPOT[j], y + 0.7);
      if (last && !on) { x.font = `700 ${Math.max(8.8, 8.4 * S.px)}px ${BOOK}`; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; x.strokeStyle = PAPER; x.lineWidth = 2.6; x.strokeText(S.text.block, SPOT[j], ROW - 23, 62); x.fillText(S.text.block, SPOT[j], ROW - 23, 62); } }
    // the pickaxes. where: how far along (0 to 1), then how long since it struck
    const pick = (L, px, py, rot, alpha) => { const k = A.picks.find((q) => q.L >= L) || A.picks[3]; x.save(); x.globalAlpha = alpha; x.translate(px, py); x.rotate(rot); x.scale(L / k.L, L / k.L); put(x, k.art); x.restore(); };
    const cr = Math.cos(AIM), sr = Math.sin(AIM), thrown = (L, H, q, since, y, vary, turns, heavy) => {
      const cx = H[0] - (TIP[0] * cr - TIP[1] * sr) * L, cy = H[1] - (TIP[0] * sr + TIP[1] * cr) * L, sx = v.r + 26 + 30 * vary, sy = -176 + 60 * y, bow = 26 + 34 * vary, at = (p) => [mix(sx, cx, p) - bow * 4 * p * (1 - p) * 0.55, mix(sy, cy, p) - 12 * 4 * p * (1 - p)];
      if (since < 0) { const [px, py] = at(q); if (heavy > 0.05) { x.lineCap = 'round'; for (let i = -1; i < 2; i++) for (let k = 0; k < 6; k++) { const p0 = at(Math.max(0, q - 0.05 - 0.03 * Math.abs(i) - k * 0.045)), p1 = at(Math.max(0, q - 0.095 - 0.03 * Math.abs(i) - k * 0.045)); x.strokeStyle = rgba(ink, 0.55 * (1 - k / 6)); x.lineWidth = (0.7 + 0.8 * heavy) * (1 - k / 8); x.beginPath(); x.moveTo(p0[0] + i * L * 0.24, p0[1]); x.lineTo(p1[0] + i * L * 0.24, p1[1]); x.stroke(); } } pick(L, px, py, AIM + TAU * turns * (1 - q), Math.min(1, q * 8)); return; }
      const g = since, vx = 30 + 40 * vary + 10 * heavy, vy = -96 - 50 * y - 30 * heavy; if (g < 1) pick(L, cx + vx * g, cy + vy * g + 230 * g * g, AIM + (5 + 4 * vary) * g, clamp((1 - g) * 3, 0, 1));
      if (g < 0.34) { const k = g / 0.34, R = (3 + 17 * heavy) * (0.5 + 0.8 * k) + 2, n = heavy > 0.2 ? 14 : 7; x.strokeStyle = heavy > 0.2 ? rgba(red, 1 - k) : rgba(ink, 0.8 * (1 - k)); x.lineWidth = 0.9 + 1.1 * heavy; x.lineCap = 'round'; x.beginPath(); for (let i = 0; i < n; i++) { const w = (i / n) * TAU + y * 6, r1 = R * (i % 2 ? 1.35 : 1.8); x.moveTo(H[0] + Math.cos(w) * R * 0.8, H[1] + Math.sin(w) * R * 0.8); x.lineTo(H[0] + Math.cos(w) * r1, H[1] + Math.sin(w) * r1); } x.stroke(); }
      if (heavy > 0.12 && g < 0.6) { const n = Math.round(3 + 8 * heavy); for (let i = 0; i < n; i++) { const w = -2.9 + (2.6 * i) / n + vary, k = 40 + 90 * ((i * 0.618) % 1), px = H[0] + Math.cos(w) * k * g, py = H[1] + Math.sin(w) * k * g + 190 * g * g, z = 1.1 + 1.5 * heavy * ((i * 0.37) % 1); x.globalAlpha = clamp((0.6 - g) * 4, 0, 1); x.fillStyle = i % 3 ? INK : PAPER; x.strokeStyle = INK; x.lineWidth = 0.5; x.beginPath(); x.moveTo(px - z, py + z * 0.6); x.lineTo(px + z * 0.3, py - z); x.lineTo(px + z, py + z * 0.7); x.closePath(); x.fill(); x.stroke(); } x.globalAlpha = 1; }
    };
    const spot = (j) => onPan(IN[j][0] + wide(j) * 0.30, IN[j][1] + 5 - high(j) * 0.70);
    if (!S.calm && !fresh && t - A.last < 90 && up.length && (blk < 0 || blk > CRACK.end)) for (let i = 0; i < 2; i++) { const u = t * 0.55 + i / 2, q = u % 1, r = rng(Math.floor(u) * 13 + i * 7 + 1), y = r(), vary = r(), j = up[Math.min(up.length - 1, Math.floor(r() * 1.6))]; thrown(20 + 5 * r(), spot(j), Math.min(1, q / 0.48), (q - 0.48) / 0.55, y, vary, 2, 0.03); }      // too weak to be a share
    for (const r of live) { const m = A.aims.get(r.seed), j = m.take.length ? m.take[0] : m.at; if (j === undefined && r.f < 1) continue; if (!m.H || r.age < HIT) m.H = spot(j === undefined ? 4 : j); thrown(m.L, m.H, r.age / HIT, r.age - HIT, m.y, m.v, r.f >= 1 ? 1.5 : 2, r.f >= 1 ? 1.5 : m.take.length ? 1 : push(r) * 0.9);
      // how good it was
      const g = (r.age - HIT) / 0.95; if (r.sd && g > 0 && g < 1 && v.labels !== false) { x.globalAlpha = clamp(g * 8, 0, 1) * clamp((1 - g) * 3, 0, 1); x.font = `700 10.5px ${BOOK}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = PAPER; x.lineWidth = 3.4; const word = shortDiff(r.sd), px = Math.min(m.H[0] + 8, v.r - 18), py = m.H[1] - 17 - 20 * EASE.out(g); x.strokeText(word, px, py); x.fillStyle = m.take.length ? RED : INK; x.fillText(word, px, py); x.globalAlpha = 1; } }
    const n = Math.ceil(S.pile - 1e-6); if (n > 0) { const word = `×${n}`; x.font = `400 13px ${TITLE}`; const w = x.measureText(word).width + 12; rr(x, -162, -138, w, 17, 2); x.fillStyle = INK; x.fill(); x.fillStyle = PAPER; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(word, -156, -128.6); }
  },
};
export const createScales = stepScene({ ...scales, draw: (x, S, A) => inFrame(x, S.view, () => scales.draw(x, S, A)) });
export const scalesPictures = { stand: '/note/scale-stand.webp?v=e9d16ba8', beam: '/note/scale-beam.webp?v=ac0c9bd1', cash: '/note/scale-cash.webp?v=5aa6564c', bowl: '/note/scale-bowl.webp?v=5996bec7', weight: '/note/scale-weight.webp?v=aaf90eb4', pick: '/note/pick.webp?v=a6196c72', glyph: '/cash-glyph.png' };
