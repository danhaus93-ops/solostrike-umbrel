// Pulse's Solo Strike Map in LoneStrike Cash's own looks, on the same sphere every theme
// turns (globe-webgl.js) with a surface of their own:
//
// Greenback: a globe an engraver cut for a banknote. Its shading is made of lines, drawn
//   anew for every pixel, so they stay sharp at any size and thicken towards the shade
// The Vault: a globe of black steel with the continents laid on it in brass
// High Roller: the green cloth of a table with its white lines, the continents in gold
// Jade Temple: a polished ball of dark jade, the continents carved in pale jade, set in gold
//
// All are made from one small picture (public/looks/world.webp, tools/world_field.py): how
// far each point is from a coast. Over the sphere come the stand, a marker for every pool,
// and something cruising in front: a balloon, a silver airship, a mail plane or a quetzal.
import { calm } from '../steam/calm.js';
import { glow } from '../steam/spark.js';
import { createBalloon, createPlane, createQuetzal, flight } from './flyers.js';

const TAU = Math.PI * 2;
export const WORLD = '/looks/world.webp';

// ── the two surfaces ─────────────────────────────────────────────────────────────────
const HEAD = `
#extension GL_OES_standard_derivatives : enable
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMap;
varying vec3 vNormal;
varying vec3 vObjectPos;
const float PI = 3.14159265359;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1) * 0.29 + noise(p * 4.3) * 0.16; }
// lines at every whole v, as wide as the tone (0 none, 1 all of it), sharp at any size
float lines(float v, float tone) { float w = max(fwidth(v), 1e-4), d = abs(fract(v) - 0.5) * 2.0; return mix(1.0 - smoothstep(tone - w * 1.3, tone + w * 1.3, 1.0 - d), tone, smoothstep(0.45, 0.8, w)); }
void place(out float lon, out float lat, out float coast) {
  vec3 o = normalize(vObjectPos); lon = atan(o.x, o.z); lat = asin(clamp(o.y, -1.0, 1.0));
  coast = (texture2D(uMap, vec2(fract(lon / (2.0 * PI) + 0.5), 0.5 - lat / PI)).r * 255.0 - 128.0) / 127.0 * 40.0;      // map pixels from the coast, land above 0
}
// the net of the map: every 15 degrees, 1 on a line
float net(float lon, float lat, float px) {
  vec2 g = vec2(lon, lat) * 180.0 / PI / 15.0, w = max(fwidth(g), vec2(1e-5)); w.x = min(w.x, 0.5);
  vec2 d = abs(fract(g + 0.5) - 0.5) / w; float v = 1.0 - smoothstep(px - 0.5, px + 0.7, d.y); if (abs(lat) < 1.31) v = max(v, 1.0 - smoothstep(px - 0.5, px + 0.7, d.x)); return v;
}
`;
const ENGRAVED = `${HEAD}
void main() {
  float lon, lat, s; place(lon, lat, s);
  vec3 n = normalize(vNormal); float shade = 1.0 - clamp(dot(n, normalize(vec3(-0.45, 0.55, 0.78))), 0.0, 1.0), px = max(fwidth(s), 0.02);
  if (px > 6.0) px = 6.0;
  float wild = fbm(vec2(lon * 9.0 * max(cos(lat), 0.3), lat * 9.0) + 7.0);
  // the sea: lines along the parallels, thicker in the shade, and lines along every coast
  float sea = lines(lat * 40.0, 0.13 + 0.62 * pow(shade, 1.25));
  float d = max(-s, 0.0), along = lines(pow(d * 0.62, 0.78) - 0.35, 0.36) * (1.0 - smoothstep(9.0, 24.0, d));
  sea = max(sea * smoothstep(1.0, 9.0, d + shade * 5.0), along * 0.9);
  // the land: slanting lines with its hills in them, crossed by a second set where it is dark
  float slant = (lat + lon * max(cos(lat), 0.2)) * 33.0, tone = clamp(0.17 + 0.52 * shade + (wild - 0.5) * 0.75, 0.05, 0.82);
  float land = lines(slant + (wild - 0.5) * 1.5, tone);
  land = max(land, lines((lat - lon * max(cos(lat), 0.2)) * 33.0, clamp((shade - 0.42) * 1.5 + (wild - 0.55) * 1.1, 0.0, 0.62)));
  land = max(land * smoothstep(0.5, 3.5, s), 0.0);
  float on = smoothstep(-0.6, 0.6, s / px), ink = mix(sea, land, on);
  ink = max(ink, net(lon, lat, 0.8) * mix(0.75, 0.35, on));
  ink = max(ink, 1.0 - smoothstep(1.1, 2.1, abs(s) / px));                             // the coast itself
  ink = max(ink, smoothstep(0.30, 0.06, n.z) * 0.86);                                    // round the edge it closes up
  gl_FragColor = vec4(mix(mix(vec3(0.925, 0.950, 0.880), vec3(0.965, 0.980, 0.930), on), vec3(0.070, 0.227, 0.168), clamp(ink, 0.0, 1.0)), 1.0);
}`;
const METAL = `${HEAD}
// the lights of the hall, as polished metal shows them: a bright strip above, a glow of green below
vec3 hall(vec3 r) {
  float up = r.y; vec3 c = mix(vec3(0.015, 0.035, 0.026), vec3(0.10, 0.17, 0.14), smoothstep(-0.4, 0.9, up));
  c += vec3(1.0, 0.98, 0.90) * smoothstep(0.52, 0.62, up) * (1.0 - smoothstep(0.80, 0.92, up)) * smoothstep(-0.95, -0.2, -r.x) * 0.62;
  c += vec3(0.95, 0.85, 0.62) * smoothstep(0.72, 1.0, dot(r, normalize(vec3(-0.62, 0.30, 0.72)))) * 0.42;
  c += vec3(0.16, 0.62, 0.38) * smoothstep(0.35, 0.95, -up) * 0.34; return c;
}
void main() {
  float lon, lat, s; place(lon, lat, s);
  vec3 n = normalize(vNormal); vec2 g = vec2(dFdx(s), dFdy(s)); float px = clamp(length(g), 0.02, 6.0), on = smoothstep(-0.6, 0.6, s / px);
  float brush = noise(vec2(lon * 5.0, lat * 190.0)) - 0.5, grain = fbm(vec2(lon * 11.0 * max(cos(lat), 0.3), lat * 11.0) + 3.0) - 0.5;
  // the brass stands up from the steel: its edge is rounded, and lit accordingly
  float edge = (1.0 - smoothstep(0.0, 4.2 + px * 1.2, abs(s))) * mix(0.55, 1.0, on); vec3 m = normalize(n - vec3(g / max(length(g), 1e-4) * edge * 0.85, 0.0));
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), m); float l = max(dot(m, normalize(vec3(-0.42, 0.62, 0.66))), 0.0);
  vec3 steel = vec3(0.020, 0.042, 0.034) * (1.0 + brush * 1.1) + hall(r) * 0.30 + vec3(0.05, 0.10, 0.08) * l;
  steel = mix(steel, vec3(0.80, 0.60, 0.28) * (0.30 + 0.95 * l), net(lon, lat, 0.62) * 0.62);
  steel *= mix(0.35, 1.0, smoothstep(0.0, 5.5, -s));                                    // the shadow the land throws
  float b = clamp(0.14 + 0.66 * l + grain * 0.36 + brush * 0.18, 0.0, 1.0);
  vec3 brass = b < 0.5 ? mix(vec3(0.16, 0.085, 0.015), vec3(0.62, 0.42, 0.15), b * 2.0) : mix(vec3(0.62, 0.42, 0.15), vec3(1.0, 0.86, 0.54), b * 2.0 - 1.0);
  brass += hall(r) * vec3(1.0, 0.82, 0.48) * 0.42; brass = mix(brass, brass * 0.62, net(lon, lat, 0.5) * 0.55);
  vec3 c = mix(steel, brass, on); c = mix(c, vec3(0.03, 0.02, 0.005), (1.0 - smoothstep(0.5, 1.5, abs(s + px * 0.7) / px)) * 0.75);
  c *= mix(0.30, 1.0, smoothstep(0.02, 0.52, n.z)); c += vec3(0.25, 0.75, 0.48) * pow(1.0 - n.z, 4.0) * 0.30;
  gl_FragColor = vec4(c, 1.0);
}`;

// what stands up from the sphere: m, its surface with the edge of the land rounded, lit from the upper left
const LIFTED = `
  float lon, lat, s; place(lon, lat, s);
  vec3 n = normalize(vNormal); vec2 g = vec2(dFdx(s), dFdy(s)); float px = clamp(length(g), 0.02, 6.0), on = smoothstep(-0.6, 0.6, s / px);
  float edge = (1.0 - smoothstep(0.0, 4.2 + px * 1.2, abs(s))) * mix(0.55, 1.0, on); vec3 m = normalize(n - vec3(g / max(length(g), 1e-4) * edge * 0.85, 0.0)), sun = normalize(vec3(-0.42, 0.62, 0.66));
  float l = max(dot(n, sun), 0.0), k = max(dot(m, sun), 0.0), wide = max(cos(lat), 0.3), shine = pow(max(dot(reflect(vec3(0.0, 0.0, -1.0), n), sun), 0.0), 26.0);`;
const BAIZE = `${HEAD}
void main() {${LIFTED}
  // the sea: the green cloth of a table, its threads, and the white lines printed on it
  vec2 q = vec2(lon * wide, lat) * 105.0; float fade = 1.0 - smoothstep(0.35, 0.9, max(fwidth(q.x), fwidth(q.y)) * 0.5), thread = (noise(q * vec2(1.0, 0.16)) + noise(q * vec2(0.16, 1.0) + 9.0)) * 0.5 - 0.5;
  vec3 sea = vec3(0.022, 0.200, 0.128) * (0.30 + 1.02 * l) * (1.0 + thread * 0.8 * fade) + vec3(0.02, 0.09, 0.06) * pow(1.0 - n.z, 2.0);
  sea = mix(sea, vec3(0.95, 0.92, 0.82) * (0.26 + 0.80 * l), net(lon, lat, 0.75) * 0.40); sea *= mix(0.42, 1.0, smoothstep(0.0, 5.0, -s));
  // the land: polished gold laid on it
  float grain = fbm(vec2(lon * 11.0 * wide, lat * 11.0) + 3.0) - 0.5, b = clamp(0.10 + 0.74 * k + grain * 0.30, 0.0, 1.0);
  vec3 gold = b < 0.5 ? mix(vec3(0.20, 0.105, 0.012), vec3(0.74, 0.50, 0.16), b * 2.0) : mix(vec3(0.74, 0.50, 0.16), vec3(1.0, 0.90, 0.62), b * 2.0 - 1.0); gold += vec3(1.0, 0.92, 0.70) * shine * 0.16; gold = mix(gold, gold * 0.66, net(lon, lat, 0.5) * 0.5);
  vec3 c = mix(sea, gold, on); c = mix(c, vec3(0.05, 0.03, 0.0), (1.0 - smoothstep(0.5, 1.5, abs(s + px * 0.7) / px)) * 0.7);
  c *= mix(0.28, 1.0, smoothstep(0.02, 0.5, n.z)); gl_FragColor = vec4(c, 1.0);
}`;
const CARVED = `${HEAD}
void main() {${LIFTED}
  // the sea: one polished ball of dark jade, cloudy inside, with pale veins; light goes a little way into it
  vec2 q = vec2(lon * wide, lat); float v = fbm(q * 2.6 + 11.0), w = fbm(q * 5.2 + v * 3.1), vein = smoothstep(0.045, 0.0, abs(w - 0.53)) * smoothstep(0.35, 0.65, v);
  vec3 sea = mix(vec3(0.006, 0.060, 0.038), vec3(0.030, 0.235, 0.145), smoothstep(0.26, 0.78, w)); sea = mix(sea, vec3(0.30, 0.66, 0.48), vein * 0.34);
  sea = sea * (0.34 + 1.02 * l) + vec3(0.06, 0.42, 0.26) * pow(1.0 - n.z, 2.4) * 0.42 + vec3(0.86, 1.0, 0.92) * shine * 0.62;
  sea = mix(sea, vec3(0.86, 0.66, 0.30) * (0.28 + 0.8 * l), net(lon, lat, 0.6) * 0.34); sea *= mix(0.40, 1.0, smoothstep(0.0, 5.5, -s));
  // the land: pale jade, carved, set in gold
  float grain = fbm(q * 13.0 + 3.0) - 0.5, cut = fbm(q * 34.0) - 0.5; vec3 land = mix(vec3(0.165, 0.400, 0.275), vec3(0.480, 0.740, 0.560), clamp(0.5 + grain * 1.5, 0.0, 1.0)) * (0.24 + 0.92 * k) * (1.0 + cut * 0.30);
  float rim = 1.0 - smoothstep(1.5 + px * 0.55, 2.3 + px * 0.95, abs(s)); vec3 gold = mix(vec3(0.34, 0.19, 0.04), vec3(1.0, 0.84, 0.48), clamp(k * 1.05, 0.0, 1.0)); land = mix(land, land * 0.7, net(lon, lat, 0.5) * 0.4);
  vec3 c = mix(mix(sea, land, on), gold, rim * 0.92); c *= mix(0.30, 1.0, smoothstep(0.02, 0.5, n.z)); gl_FragColor = vec4(c, 1.0);
}`;

// ── what stands round it ─────────────────────────────────────────────────────────────
const loaded = {};
const pic = (src) => { if (!loaded[src]) { const im = new Image(); im.decoding = 'async'; im.src = src; loaded[src] = im; } const im = loaded[src]; return im.complete && im.naturalWidth > 0 ? im : null; };
// its picture (w, h), and in it the middle and the radius of the opening of its ring
const STAND = { note: { src: '/note/stand.webp?v=1b75c357', w: 724, h: 872, x: 362, y: 362, r: 318, out: 356 }, vault: { src: '/vault/stand.webp?v=641a4ecc', w: 724, h: 872, x: 362, y: 362, r: 318, out: 356 }, roll: { src: '/roll/stand.webp?v=95914b7f', w: 937, h: 1138, x: 468, y: 468, r: 382.8, out: 467 }, jade: { src: '/jade/stand.webp?v=d034ef7d', w: 932, h: 1149, x: 476.6, y: 422.7, r: 387, out: 450 } };
const placeIn = (S) => (W, H) => { const k = Math.min((W * 0.985) / S.w, (H * 0.985) / S.h), x = (W - S.w * k) / 2, y = (H - S.h * k) / 2; return { k, x, y, cx: x + S.x * k, cy: y + S.y * k, r: S.r * k * 0.975, inner: S.r * k, out: S.out * k }; };
// until its picture is there: a ring on a foot
function plainStand(c, P, S, dark, mid, light) {
  const b = P.y + S.h * P.k, w = P.out * 0.5, top = P.cy + P.out; c.lineJoin = 'round';
  const g = c.createLinearGradient(P.cx - w, 0, P.cx + w, 0); g.addColorStop(0, dark); g.addColorStop(0.38, light); g.addColorStop(0.6, mid); g.addColorStop(1, dark);
  c.fillStyle = g; c.strokeStyle = dark; c.lineWidth = Math.max(1, P.r * 0.008);
  for (const [y0, y1, k] of [[top - P.out * 0.05, top + (b - top) * 0.45, 0.26], [top + (b - top) * 0.4, top + (b - top) * 0.74, 0.66], [top + (b - top) * 0.72, b - 1, 1]]) { c.beginPath(); c.rect(P.cx - w * k, y0, 2 * w * k, y1 - y0); c.fill(); c.stroke(); }
  c.lineWidth = P.out - P.inner; const q = c.createLinearGradient(P.cx - P.out, P.cy - P.out, P.cx + P.out, P.cy + P.out); q.addColorStop(0, light); q.addColorStop(0.45, mid); q.addColorStop(0.7, light); q.addColorStop(1, dark);
  c.strokeStyle = q; c.beginPath(); c.arc(P.cx, P.cy, (P.inner + P.out) / 2, 0, TAU); c.stroke(); c.strokeStyle = dark; c.lineWidth = Math.max(1, P.r * 0.008); for (const r of [P.inner, P.out]) { c.beginPath(); c.arc(P.cx, P.cy, r, 0, TAU); c.stroke(); }
}
// a slow round in front of the globe, always in sight: over to one side and back, nearer and farther
const cruise = (t, lap, start) => { const a = calm() ? start : (t * TAU) / lap + start, vx = -Math.sin(a), vz = Math.cos(a); return { x: Math.cos(a) * 0.62, z: Math.sin(a) * 0.36, vx, vz, bob: calm() ? 0 : Math.sin(t * 0.83) }; };

// ── what flies in the round ──────────────────────────────────────────────────────────
const DEG = Math.PI / 180, once = (make) => { let f, tried = false; return () => { if (!tried) { tried = true; try { f = make(); } catch (e) { f = null; } } return f; }; }, plane = once(createPlane), quetzal = once(createQuetzal), balloon = once(createBalloon);
// where it is on its round, which way that points, and how hard it turns there (always to its right): 1 at the ends, 0.58 in front
const rounds = (t, lap, start) => { const S = cruise(t, lap, start), vx = S.vx * 0.62, vz = S.vz * 0.36, turn = 0.36 / Math.hypot(vx, vz); return { ...S, heading: Math.atan2(-vz, vx), turn, bank: turn ** 2.2 }; };
// the flyer f at x, y, one of its units k wide, with a dark edge so that it stands off the globe; without the graphics for it, its flat picture, long units wide
function fly(c, P, x, y, k, seen, f, draw, flat, long, S, edge = 'rgba(1,10,6,.9)') {
  const d = c.getTransform ? Math.abs(c.getTransform().a) || 1 : 1; let cv = null;
  if (f) { const u = Math.max(24, Math.round(P.r * 0.52 * d)), w = Math.round(f.size[0] * u), h = Math.round(f.size[1] * u); try { cv = draw(f, w, h, u, calm()); } catch (e) { cv = null; } }
  c.save(); c.globalAlpha = seen; c.translate(x, y); c.imageSmoothingQuality = 'high'; c.shadowColor = edge; c.shadowBlur = Math.max(2, P.r * 0.022) * d;
  if (cv) c.drawImage(cv, -f.size[0] * k / 2, -f.size[1] * k / 2, f.size[0] * k, f.size[1] * k);
  else { const im = pic(flat); if (im) { const side = Math.max(-1, Math.min(1, S.vx * 2.6)), w = k * long, h = (w * im.naturalHeight) / im.naturalWidth; c.scale(side > 0 ? -Math.max(0.2, side) : Math.max(0.2, -side), 1); c.drawImage(im, -w / 2, -h / 2, w, h); } }
  c.restore();
}

// ── the pools: a round marker for each, lying on the globe where its pool is ──────────
// Gavin: "I think the globes shouldnt have the money, bank tubes etc etc. flying around. They
// should have the markers to show pool locations." And of pins that hopped: "remove the bouncing
// markers from globes. Just use the center icon as the pins?" (3.9.39) Yours is larger, with
// rings running out from it; one whose miners have just sent in a share lights up. The more
// pools, the smaller the markers, so that with a hundred of them the map can still be seen.
const kept = new Map(), smooth = (v) => { const q = Math.max(0, Math.min(1, v)); return q * q * (3 - 2 * q); };
const dot = (c, r, y = 0) => { c.beginPath(); c.arc(0, y, r, 0, TAU); };
const marker = (name, look) => (c, x, y, P, { own = false, lit = 0, t = 0, many = 1, z = 1 } = {}) => {
  const all = Math.max(7.5, Math.min(17, P.r * 0.078)), r = own ? all * 1.42 * Math.max(0.74, Math.min(1, (12 / many) ** 0.16)) : all * Math.min(1, (12 / many) ** 0.30), still = calm(), seen = Math.max(0, Math.min(1, (z + 0.02) * 7));
  const d = c.getTransform ? Math.abs(c.getTransform().a) || 1 : 1, key = `${name}|${own ? 1 : 0}|${Math.round(r * d)}`, wide = r * 2.7; let art = kept.get(key);
  if (!art) { if (kept.size > 200) kept.clear(); art = document.createElement('canvas'); art.width = art.height = Math.ceil(wide * d); const k = art.getContext('2d'); k.scale(d, d); k.translate(wide / 2, wide / 2); k.lineJoin = 'round'; look.paint(k, r, own); kept.set(key, art); }
  c.save(); c.globalAlpha = seen; c.translate(x, y);
  // as it lies on the ball: narrower the further round the globe it is, on the side that turns away
  const far = Math.atan2(y - P.cy, x - P.cx), flat = Math.max(0.34, Math.min(1, z + 0.12)); c.rotate(far); c.scale(flat, 1); c.rotate(-far);
  if (own) for (let i = 0; i < 3; i++) { const p = still ? (i + 1) / 4 : (t / 2.5 + i / 3) % 1, q = r * (1.15 + p * 1.9); dot(c, q); c.lineWidth = 3.2; c.strokeStyle = `rgba(${look.under},${0.55 * (1 - p)})`; c.stroke(); c.lineWidth = 1.6; c.strokeStyle = `rgba(${look.ring},${0.95 * (1 - p)})`; c.stroke(); }
  c.imageSmoothingQuality = 'high'; c.drawImage(art, -wide / 2, -wide / 2, wide, wide); if (look.live) look.live(c, r, own, t, x);
  if (lit > 0) { if (look.glow) { c.globalCompositeOperation = 'lighter'; glow(c, 0, 0, r * (1.7 + 0.6 * lit), look.glow, 0.8 * lit); } else { dot(c, r * 1.32); c.lineWidth = r * 0.22; c.strokeStyle = `rgba(${look.ring},${lit})`; c.stroke(); } }
  c.restore();
};
const metal = (c, r, stops) => { const g = c.createLinearGradient(-r * 0.8, -r, r * 0.8, r); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };
const GOLD = ['#fff6d2', '#f0cd84', '#a87a30', '#f0cd84', '#5a3a10'];

// ── Greenback ────────────────────────────────────────────────────────────────────────
const INK = '18,58,43', RED = '165,52,31', PAPER = '#eef4e5';
const NOTE = {
  frag: ENGRAVED, dim: 'rgba(233,241,224,.78)', say: INK,
  place: placeIn(STAND.note),
  stand(c, P) { const im = pic(STAND.note.src); c.strokeStyle = `rgb(${INK})`; c.lineWidth = Math.max(1, P.r * 0.012); c.beginPath(); c.arc(P.cx, P.cy, P.r, 0, TAU); c.stroke(); if (im) c.drawImage(im, P.x, P.y, STAND.note.w * P.k, STAND.note.h * P.k); else plainStand(c, P, STAND.note, `rgb(${INK})`, '#a9c2ab', PAPER); },
  // a pool: a seal as an engraver cuts it, green with a white eye; yours red, with a star in it
  lamp: marker('note', { ring: RED, under: '238,244,229', paint(c, r, own) {
    const ink = `rgb(${INK})`, cog = (q, n) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n; c.lineTo(Math.cos(a) * q * (i % 2 ? 0.90 : 1), Math.sin(a) * q * (i % 2 ? 0.90 : 1)); } c.closePath(); };
    c.fillStyle = PAPER; dot(c, r * 1.22); c.fill(); c.fillStyle = ink; cog(r * 1.05, own ? 22 : 18); c.fill(); c.fillStyle = own ? `rgb(${RED})` : '#2f7a57'; dot(c, r * 0.86); c.fill();
    // fine lines round it, as on a coin's edge
    c.strokeStyle = own ? 'rgba(70,14,4,.7)' : `rgba(${INK},.75)`; c.lineWidth = Math.max(0.4, r * 0.05); c.beginPath(); for (let i = 0; i < 28; i++) { const a = (i * TAU) / 28; c.moveTo(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66); c.lineTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86); } c.stroke();
    c.fillStyle = PAPER; dot(c, r * 0.64); c.fill(); c.strokeStyle = ink; c.lineWidth = Math.max(0.5, r * 0.07); c.stroke();
    if (own) { c.fillStyle = `rgb(${RED})`; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = r * (i % 2 ? 0.22 : 0.52); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.fill(); } else { c.fillStyle = ink; dot(c, r * 0.28); c.fill(); }
  } }),
  // a balloon drifting past, turning as it goes (flyers.js)
  ship(c, P, t, seen = 1) {
    if (seen <= 0) return; const S = cruise(t, 74, 0.9), k = P.r * 0.31 * (2.4 / (2.4 - S.z)), x = P.cx + S.x * P.r, y = P.cy + (0.06 + 0.2 * S.z + S.bob * 0.02) * P.r, still = calm();
    fly(c, P, x, y, k, seen, balloon(), (f, w, h, u) => f.draw(w, h, u, { heading: still ? 0 : t * 0.16, bank: still ? 0 : Math.sin(t * 0.61) * 0.035, eye: 7 * DEG }, t, Math.max(1, u / 86)), '/note/balloon.webp?v=fd96a6a5', 1.22, { vx: -1 }, 'rgba(238,244,229,.95)');
  },
};

// ── The Vault ────────────────────────────────────────────────────────────────────────
const LIGHT = '190,255,206';
const SHIP = { src: '/vault/ship.webp?v=381d80e5', w: 224, h: 120, cols: 8, last: 60, long: 205 };
const VAULT = {
  frag: METAL, dim: 'rgba(3,8,6,.66)', say: '243,214,144',
  place: placeIn(STAND.vault),
  stand(c, P) {
    const g = c.createRadialGradient(P.cx, P.cy, P.r * 0.9, P.cx, P.cy, P.inner * 1.01); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)'); c.fillStyle = g; c.beginPath(); c.arc(P.cx, P.cy, P.inner, 0, TAU); c.fill();
    const im = pic(STAND.vault.src); if (im) c.drawImage(im, P.x, P.y, STAND.vault.w * P.k, STAND.vault.h * P.k); else plainStand(c, P, STAND.vault, '#2a1c08', '#a87a30', '#f6dc9a');
  },
  // a pool: a green lamp in a ring of brass; yours in one of gold, and brighter
  lamp: marker('vault', { ring: '150,255,195', under: '2,16,10', glow: LIGHT, paint(c, r, own) {
    c.shadowColor = 'rgba(0,0,0,.85)'; c.shadowBlur = r * 0.5; c.shadowOffsetY = r * 0.2; c.fillStyle = '#0a0602'; dot(c, r * 1.08); c.fill(); c.shadowColor = 'transparent'; c.fillStyle = metal(c, r, own ? ['#ffffff', '#ffdf8a', '#c98f2c', '#ffe9ae', '#8a5a14'] : GOLD); dot(c, r); c.fill();
    c.fillStyle = '#1a1204'; dot(c, r * 0.76); c.fill(); c.save(); c.globalCompositeOperation = 'lighter'; glow(c, 0, 0, r * 1.25, '60,235,150', own ? 0.7 : 0.45); c.restore();
    const g = c.createRadialGradient(-r * 0.2, -r * 0.24, 0, 0, 0, r * 0.68); for (const [s, v] of own ? [[0, '#ffffff'], [0.45, '#b9ffdc'], [1, '#17a565']] : [[0, '#e6fff1'], [0.42, '#35e08a'], [1, '#07502e']]) g.addColorStop(s, v); c.fillStyle = g; dot(c, r * 0.66); c.fill();
    c.strokeStyle = 'rgba(255,250,226,.8)'; c.lineWidth = Math.max(0.5, r * 0.07); c.beginPath(); c.arc(0, 0, r * 0.94, Math.PI * 1.02, Math.PI * 1.5); c.stroke();
  } }),
  // a silver airship: a model in the round, seen from 61 sides (as Steampunk's, steam/OldGlobe.js)
  ship(c, P, t, seen = 1) {
    const im = pic(SHIP.src); if (!im || seen <= 0) return;
    const S = cruise(t, 62, 1.05), right = S.vx > 0, turn = Math.asin(S.vz * 0.36 / Math.hypot(S.vx * 0.62, S.vz * 0.36)), k = ((P.r * 0.72) / SHIP.long) * (2.4 / (2.4 - S.z)), x = P.cx + S.x * P.r, y = P.cy + (0.16 + 0.26 * S.z + S.bob * 0.014) * P.r;
    c.save(); c.globalAlpha = seen;
    c.save(); c.beginPath(); c.arc(P.cx, P.cy, P.r, 0, TAU); c.clip(); c.translate(x + P.r * (0.07 + 0.08 * S.z), y + P.r * (0.3 + 0.14 * S.z)); c.scale(k * (34 + 62 * Math.cos(turn)), k * 20); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1.15); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.55, 'rgba(0,0,0,.34)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1.15, 0, TAU); c.fill(); c.restore();
    c.translate(x, y); c.scale(right ? -k : k, k); if (!calm()) c.rotate(Math.sin(t * 0.61) * 0.018); c.translate(-SHIP.w / 2, -SHIP.h / 2);
    const n = Math.max(0, Math.min(SHIP.last, ((turn * 180) / Math.PI + 90) / 3)), i = Math.min(SHIP.last - 1, Math.floor(n)), side = (j, v) => { c.globalAlpha = seen * v; c.drawImage(im, (j % SHIP.cols) * SHIP.w, Math.floor(j / SHIP.cols) * SHIP.h, SHIP.w, SHIP.h, 0, 0, SHIP.w, SHIP.h); };
    side(i, 1); if (n > i) side(i + 1, n - i); c.restore();
  },
};

// ── High Roller ──────────────────────────────────────────────────────────────────────
// a shadow on the sphere, w by h, under what flies in front of it
const shadowOn = (c, P, x, y, w, h, a = 0.5) => { c.save(); c.beginPath(); c.arc(P.cx, P.cy, P.r, 0, TAU); c.clip(); c.translate(x, y); c.scale(w, h); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.5, `rgba(0,0,0,${a * 0.6})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore(); };
const deepRim = (c, P) => { const g = c.createRadialGradient(P.cx, P.cy, P.r * 0.9, P.cx, P.cy, P.inner * 1.01); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)'); c.fillStyle = g; c.beginPath(); c.arc(P.cx, P.cy, P.inner, 0, TAU); c.fill(); };
const ROLL = {
  frag: BAIZE, dim: 'rgba(3,9,6,.66)', say: '243,214,144', needs: [STAND.roll.src, '/roll/plane.webp?v=3731770d'],
  place: placeIn(STAND.roll),
  stand(c, P) { deepRim(c, P); const im = pic(STAND.roll.src); if (im) c.drawImage(im, P.x, P.y, STAND.roll.w * P.k, STAND.roll.h * P.k); else plainStand(c, P, STAND.roll, '#2a1c08', '#a87a30', '#f6dc9a'); },
  // a pool: a red chip laid on the cloth; yours in black and gold
  lamp: marker('roll', { ring: '255,252,240', under: '40,20,0', glow: '255,226,150', paint(c, r, own) {
    const [body, spot, face, sign] = own ? ['#15110b', '#f3d38c', '#f6dc9a', '#15110b'] : ['#c4202c', '#fbf4e0', '#fbf4e0', '#b3202a'];
    c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = r * 0.45; c.shadowOffsetY = r * 0.22; c.fillStyle = '#1c1003'; dot(c, r * 1.06); c.fill(); c.shadowColor = 'transparent';
    c.fillStyle = body; dot(c, r); c.fill(); c.strokeStyle = spot; c.lineWidth = r * 0.28; for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + 0.26; c.beginPath(); c.arc(0, 0, r * 0.85, a - 0.24, a + 0.24); c.stroke(); }
    c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = Math.max(0.5, r * 0.06); dot(c, r); c.stroke(); c.fillStyle = face; dot(c, r * 0.60); c.fill(); c.stroke();
    // a diamond on it, on yours a spade
    c.fillStyle = sign; c.beginPath(); if (own) { const q = r * 0.44; c.moveTo(0, -q); c.bezierCurveTo(q * 0.25, -q * 0.45, q, -q * 0.1, q * 0.82, q * 0.34); c.bezierCurveTo(q * 0.7, q * 0.62, q * 0.28, q * 0.55, q * 0.12, q * 0.36); c.lineTo(q * 0.3, q * 0.9); c.lineTo(-q * 0.3, q * 0.9); c.lineTo(-q * 0.12, q * 0.36); c.bezierCurveTo(-q * 0.28, q * 0.55, -q * 0.7, q * 0.62, -q * 0.82, q * 0.34); c.bezierCurveTo(-q, -q * 0.1, -q * 0.25, -q * 0.45, 0, -q); } else { c.moveTo(0, -r * 0.42); c.lineTo(r * 0.31, 0); c.lineTo(0, r * 0.42); c.lineTo(-r * 0.31, 0); } c.closePath(); c.fill();
  } }),
  // a mail plane on its round (flyers.js)
  ship(c, P, t, seen = 1) {
    if (seen <= 0) return; const S = rounds(t, 46, 1.05), k = P.r * 0.42 * (2.4 / (2.4 - S.z)), x = P.cx + S.x * P.r, y = P.cy + (0.10 + 0.24 * S.z + S.bob * 0.014) * P.r;
    shadowOn(c, P, x + P.r * (0.07 + 0.08 * S.z), y + P.r * (0.34 + 0.14 * S.z), k * (0.55 + 0.45 * Math.abs(Math.sin(S.heading))), P.r * 0.10);
    fly(c, P, x, y, k, seen, plane(), (f, w, h, u, still) => f.draw(w, h, u, { heading: S.heading, bank: S.bank * 0.42, pitch: (3 + 1.6 * Math.sin(t * 0.61)) * DEG, eye: 17 * DEG }, t, still), '/roll/plane.webp?v=3731770d', 1.56, S);
  },
};

// ── Jade Temple ──────────────────────────────────────────────────────────────────────
const JADE = {
  frag: CARVED, dim: 'rgba(2,8,5,.66)', say: '240,205,132', needs: [STAND.jade.src, '/jade/bird.webp?v=4a472f9f', '/jade/flame.webp?v=10d1a283'],
  place: placeIn(STAND.jade),
  stand(c, P) { deepRim(c, P); const im = pic(STAND.jade.src); if (im) c.drawImage(im, P.x, P.y, STAND.jade.w * P.k, STAND.jade.h * P.k); else plainStand(c, P, STAND.jade, '#0c2a1c', '#2b7a54', '#8fd8b0'); },
  // a pool: a green fire in a ring of gold; yours larger, the gold brighter
  lamp: marker('jade', { ring: '140,255,196', under: '2,16,10', glow: '96,255,186', paint(c, r, own) {
    c.shadowColor = 'rgba(0,0,0,.85)'; c.shadowBlur = r * 0.5; c.shadowOffsetY = r * 0.2; c.fillStyle = '#0b0702'; dot(c, r * 1.08); c.fill(); c.shadowColor = 'transparent'; c.fillStyle = metal(c, r, own ? ['#ffffff', '#ffe9ae', '#e0a63c', '#ffe9ae', '#8a5a14'] : GOLD); dot(c, r); c.fill();
    const g = c.createRadialGradient(0, r * 0.2, 0, 0, 0, r * 0.8); g.addColorStop(0, '#0f6b45'); g.addColorStop(1, '#021a10'); c.fillStyle = g; dot(c, r * 0.76); c.fill(); c.strokeStyle = '#3a240a'; c.lineWidth = Math.max(0.5, r * 0.08); c.stroke();
  },
  // the fire in it burns
  live(c, r, own, t, x) { const im = pic('/jade/flame.webp?v=10d1a283'); c.globalCompositeOperation = 'lighter'; glow(c, 0, 0, r * 1.25, '96,255,186', own ? 0.75 : 0.5); c.globalCompositeOperation = 'source-over'; if (im) { const w = im.naturalWidth / 12, i = calm() ? 3 : Math.floor(t * 13 + x * 0.7) % 12, q = r * 1.40; c.drawImage(im, i * w, 0, w, im.naturalHeight, -q / 3, -q * 0.56, q / 1.5, q); } else { c.fillStyle = '#7dffb9'; dot(c, r * 0.4); c.fill(); } } }),
  // a quetzal, gliding between the strokes of its wings (flyers.js)
  ship(c, P, t, seen = 1) {
    if (seen <= 0) return; const S = rounds(t, 52, 1.05), W = flight(calm() ? 5.8 : t), k = P.r * 0.48 * (2.4 / (2.4 - S.z)), x = P.cx + S.x * P.r, y = P.cy + (0.02 + 0.24 * S.z + S.bob * 0.03) * P.r;
    shadowOn(c, P, x + P.r * (0.07 + 0.08 * S.z), y + P.r * (0.40 + 0.14 * S.z), k * (0.46 + 0.4 * Math.abs(Math.sin(S.heading))), P.r * 0.09, 0.45);
    fly(c, P, x, y, k, seen, quetzal(), (f, w, h, u) => f.draw(w, h, u, { heading: S.heading, bank: S.bank * 0.40, pitch: W.pitch, lift: W.lift, eye: 14 * DEG }, calm() ? 1 : t, { wing: W.wing, sway: S.turn * 0.55, trail: 0.4 - W.on * 0.4 }), '/jade/bird.webp?v=4a472f9f', 1.7, S);
  },
};
NOTE.needs = [STAND.note.src, '/note/balloon.webp?v=fd96a6a5']; VAULT.needs = [STAND.vault.src, SHIP.src];
export const noteGlobe = NOTE, vaultGlobe = VAULT, rollGlobe = ROLL, jadeGlobe = JADE;
export const wakeLookGlobe = (G) => [WORLD, ...G.needs].forEach(pic);

// The map for the sphere: the field of the coasts; until its picture is here, open sea
export function worldSkin(renderer, then) {
  const im = pic(WORLD); if (im) return im;
  loaded[WORLD].addEventListener('load', () => { try { if (renderer.isReady()) renderer.setTexture(loaded[WORLD]); } catch (e) { /* what is on it stays */ } if (then) then(); }, { once: true });
  const cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = cv.height = 1; c.fillStyle = '#000'; c.fillRect(0, 0, 1, 1); return cv;
}
