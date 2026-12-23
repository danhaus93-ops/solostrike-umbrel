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
// far each point is from a coast. Over the sphere come the stand, the pools, what flies from
// one to another when a share comes in, and something cruising in front: a balloon, a silver
// airship, a mail plane or a quetzal.
import { calm } from '../steam/calm.js';
import { glow } from '../steam/spark.js';
import { NOTE as SIZE, noteFace, useGlyph } from './stack.js';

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
const STAND = { note: { src: '/note/stand.webp?v=1b75c357', w: 724, h: 872, x: 362, y: 362, r: 318, out: 356 }, vault: { src: '/vault/stand.webp?v=641a4ecc', w: 724, h: 872, x: 362, y: 362, r: 318, out: 356 }, roll: { src: '/roll/stand.webp?v=b645002d', w: 937, h: 1138, x: 468, y: 468, r: 382.8, out: 467 }, jade: { src: '/jade/stand.webp?v=6ef61984', w: 932, h: 1149, x: 476.6, y: 422.7, r: 387, out: 450 } };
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
// the points on the way from a to b over the curve of the globe: [x, y, seen], bowed out by up to `high` radii
function overGlobe(a, b, put, P, high, n = 34) {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), w = Math.acos(dot); if (w < 0.03 || w > 3.05) return null;
  const pts = []; for (let i = 0; i <= n; i++) { const t = i / n, s1 = Math.sin((1 - t) * w) / Math.sin(w), s2 = Math.sin(t * w) / Math.sin(w), h = 1 + Math.sin(Math.PI * t) * Math.min(high, 0.06 + w * 0.13), [x, y, z] = put([0, 1, 2].map((m) => (a[m] * s1 + b[m] * s2) * h)), d = Math.hypot(x - P.cx, y - P.cy); pts.push([x, y, !(z < 0 && d < P.r) && d < P.inner * 1.02]); }
  return pts;
}
const trace = (c, pts, from, to) => { const n = pts.length - 1; let pen = false; c.beginPath(); for (let i = Math.ceil(from * n); i <= Math.floor(to * n); i++) { const [x, y, on] = pts[i]; if (!on) { pen = false; continue; } if (pen) c.lineTo(x, y); else c.moveTo(x, y); pen = true; } };
const along = (pts, s) => { const n = pts.length - 1, i = Math.min(n - 1, Math.floor(s * n)), f = s * n - i, a = pts[i], b = pts[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[1] - a[1], b[0] - a[0]), a[2] && b[2]]; };
const smooth = (t) => { const q = Math.max(0, Math.min(1, t)); return q * q * (3 - 2 * q); };

// a slow round in front of the globe, always in sight: over to one side and back, nearer and farther
const cruise = (t, lap, start) => { const a = calm() ? start : (t * TAU) / lap + start, vx = -Math.sin(a), vz = Math.cos(a); return { x: Math.cos(a) * 0.62, z: Math.sin(a) * 0.36, vx, vz, bob: calm() ? 0 : Math.sin(t * 0.83) }; };

// ── Greenback ────────────────────────────────────────────────────────────────────────
const INK = '18,58,43', RED = '165,52,31', PAPER = '#eef4e5';
const NOTE = {
  frag: ENGRAVED, dim: 'rgba(233,241,224,.78)', long: 1250, most: 3, say: INK,
  place: placeIn(STAND.note),
  stand(c, P) { const im = pic(STAND.note.src); c.strokeStyle = `rgb(${INK})`; c.lineWidth = Math.max(1, P.r * 0.012); c.beginPath(); c.arc(P.cx, P.cy, P.r, 0, TAU); c.stroke(); if (im) c.drawImage(im, P.x, P.y, STAND.note.w * P.k, STAND.note.h * P.k); else plainStand(c, P, STAND.note, `rgb(${INK})`, '#a9c2ab', PAPER); },
  // a pool: a seal pressed on the map, yours a larger one with rings running out from it
  lamp(c, x, y, P, { own = false, lit = 0, t = 0, small = false } = {}) {
    const q = Math.max(own ? 5.6 : small ? 2.6 : 4, P.r * (own ? 0.044 : small ? 0.018 : 0.030)), still = calm();
    if (own) for (let i = 0; i < 3; i++) { const p = still ? (i + 1) / 4 : (t / 2.5 + i / 3) % 1; c.strokeStyle = `rgba(${RED},${0.85 * (1 - p)})`; c.lineWidth = 1.6; c.beginPath(); c.arc(x, y, q * (1.5 + p * 2.9), 0, TAU); c.stroke(); }
    if (lit > 0) { c.strokeStyle = `rgba(${RED},${lit})`; c.lineWidth = Math.max(1, q * 0.18); c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16, r0 = q * 1.7, r1 = q * (2.2 + (1.9 - lit) * (i % 2 ? 0.8 : 1.4)); c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); } c.stroke(); }
    c.fillStyle = PAPER; c.beginPath(); c.arc(x, y, q * 1.62, 0, TAU); c.fill();
    c.fillStyle = `rgb(${RED})`; c.beginPath(); const n = own ? 16 : 11; for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n, r = q * (i % 2 ? 1.08 : 1.34); if (i) c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else c.moveTo(x + r, y); } c.closePath(); c.fill();
    c.fillStyle = PAPER; c.beginPath(); c.arc(x, y, q * 0.72, 0, TAU); c.fill(); c.fillStyle = own ? `rgb(${RED})` : `rgb(${INK})`; c.beginPath(); c.arc(x, y, q * (own ? 0.44 : 0.36), 0, TAU); c.fill();
  },
  // a banknote crosses the sea, with a dotted line behind it
  bolt(c, a, b, put, P, q, seed) {
    const pts = overGlobe(a, b, put, P, 0.34); if (!pts) return;
    const s = smooth(q / 0.94), fade = q > 0.94 ? (1 - q) / 0.06 : 1, w = Math.max(18, P.r * 0.21), h = (w * SIZE[1]) / SIZE[0], im = noteFace(useGlyph(pic('/cash-glyph.png')));
    for (const [v, l] of [[`rgba(238,244,229,${0.9 * fade})`, 4.2], [`rgba(${RED},${0.95 * fade})`, 1.7]]) { c.strokeStyle = v; c.lineWidth = Math.max(1, (l * P.r) / 170); c.lineCap = 'round'; c.setLineDash([0.1, Math.max(4, P.r * 0.034)]); trace(c, pts, 0, s); c.stroke(); } c.setLineDash([]);
    const [x, y, , on] = along(pts, Math.min(0.999, s)); if (!on || s > 0.985) return;
    const flip = Math.cos(s * 8 + seed), k = 0.4 + 0.6 * Math.abs(flip); c.save(); c.translate(x, y); c.rotate(Math.sin(s * 6 + seed) * 0.4); c.transform(1, 0, 0.16 * flip, k, 0, 0);
    c.imageSmoothingQuality = 'high'; c.fillStyle = `rgba(${INK},.28)`; c.fillRect(-w / 2 + 1.5, -h / 2 + 2.5, w, h); c.drawImage(im, -w / 2, -h / 2, w, h); c.strokeStyle = `rgb(${INK})`; c.lineWidth = 1; c.strokeRect(-w / 2, -h / 2, w, h); c.restore();
  },
  // a balloon drifting past
  ship(c, P, t, seen = 1) {
    const im = pic('/note/balloon.webp?v=fd96a6a5'); if (!im || seen <= 0) return;
    const S = cruise(t, 74, 0.9), z = 2.4 / (2.4 - S.z), h = P.r * 0.62 * z, w = (h * im.naturalWidth) / im.naturalHeight, x = P.cx + S.x * P.r, y = P.cy + (0.06 + 0.2 * S.z + S.bob * 0.02) * P.r;
    c.save(); c.globalAlpha = seen; c.translate(x, y); c.rotate(calm() ? 0 : Math.sin(t * 0.61) * 0.035); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore();
  },
};

// ── The Vault ────────────────────────────────────────────────────────────────────────
const LIGHT = '190,255,206';
const SHIP = { src: '/vault/ship.webp?v=381d80e5', w: 224, h: 120, cols: 8, last: 60, long: 205 };
const VAULT = {
  frag: METAL, dim: 'rgba(3,8,6,.66)', long: 1050, most: 3, say: '243,214,144',
  place: placeIn(STAND.vault),
  stand(c, P) {
    const g = c.createRadialGradient(P.cx, P.cy, P.r * 0.9, P.cx, P.cy, P.inner * 1.01); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)'); c.fillStyle = g; c.beginPath(); c.arc(P.cx, P.cy, P.inner, 0, TAU); c.fill();
    const im = pic(STAND.vault.src); if (im) c.drawImage(im, P.x, P.y, STAND.vault.w * P.k, STAND.vault.h * P.k); else plainStand(c, P, STAND.vault, '#2a1c08', '#a87a30', '#f6dc9a');
  },
  // a pool: a small green lamp in a brass bezel, yours a larger one of gold
  lamp(c, x, y, P, { own = false, lit = 0, t = 0, small = false } = {}) {
    const q = Math.max(own ? 4.6 : small ? 2.1 : 3.2, P.r * (own ? 0.038 : small ? 0.015 : 0.025)), still = calm();
    if (own) for (let i = 0; i < 3; i++) { const p = still ? (i + 1) / 4 : (t / 2.5 + i / 3) % 1; c.lineWidth = 2.8; c.strokeStyle = `rgba(2,16,10,${0.45 * (1 - p)})`; c.beginPath(); c.arc(x, y, q * (1.6 + p * 3.1), 0, TAU); c.stroke(); c.lineWidth = 1.5; c.strokeStyle = `rgba(150,255,195,${0.95 * (1 - p)})`; c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,.6)'; c.beginPath(); c.ellipse(x + q * 0.3, y + q * 0.5, q * 1.75, q * 1.5, 0, 0, TAU); c.fill();
    const b = c.createLinearGradient(x - q * 1.5, y - q * 1.5, x + q * 1.5, y + q * 1.5); b.addColorStop(0, '#fff0c0'); b.addColorStop(0.5, '#a87a30'); b.addColorStop(1, '#2a1c08'); c.fillStyle = b; c.beginPath(); c.arc(x, y, q * 1.5, 0, TAU); c.fill(); c.strokeStyle = '#140d02'; c.lineWidth = 0.8; c.stroke();
    const g = c.createRadialGradient(x - q * 0.35, y - q * 0.4, 0, x, y, q * 1.05); for (const [s, v] of own ? [[0, '#fffbe0'], [0.42, '#ffd24a'], [1, '#a86a00']] : [[0, '#f2fff6'], [0.42, '#35e08a'], [1, '#064a2a']]) g.addColorStop(s, v); c.fillStyle = g; c.beginPath(); c.arc(x, y, q, 0, TAU); c.fill();
    c.globalCompositeOperation = 'lighter'; glow(c, x, y, q * 3.2, own ? '255,214,110' : '60,235,150', 0.42); if (lit > 0) { glow(c, x, y, q * (3.4 + 3 * lit), LIGHT, 0.8 * lit); glow(c, x, y, q * 1.8, '255,255,250', lit); } c.globalCompositeOperation = 'source-over';
  },
  // a glass tube from one to the other, and the capsule in it
  bolt(c, a, b, put, P, q, seed) {
    const pts = overGlobe(a, b, put, P, 0.36, 44); if (!pts) return;
    const grown = smooth(q / 0.24), s = smooth((q - 0.14) / 0.68), fade = q > 0.84 ? (1 - q) / 0.16 : 1, w = Math.max(5, P.r * 0.042);
    c.save(); c.globalAlpha = fade; c.lineCap = 'butt'; c.lineJoin = 'round';
    for (const [v, k] of [['rgba(2,10,6,.45)', 1.36], ['rgba(200,255,226,.62)', 1.12], ['rgba(14,40,29,.82)', 0.82], ['rgba(170,255,210,.18)', 0.82], ['rgba(255,255,255,.34)', 0.16]]) { trace(c, pts, 0, grown); c.strokeStyle = v; c.lineWidth = w * k; c.stroke(); }
    if (s > 0 && s < 1) {
      const [x, y, r, on] = along(pts, s), im = pic('/vault/capsule.webp?v=33ea3b08'), l = P.r * 0.13, h = l * 0.42;
      c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 5; i++) { trace(c, pts, Math.max(0, s - 0.05 * (i + 1)), Math.max(0, s - 0.05 * i)); c.strokeStyle = `rgba(${LIGHT},${0.55 * (1 - i / 5)})`; c.lineWidth = w * (0.8 - i * 0.1); c.stroke(); }
      if (on) { glow(c, x, y, l * 0.9, LIGHT, 0.6); c.globalCompositeOperation = 'source-over'; c.save(); c.translate(x, y); c.rotate(r); if (im) { const hh = (l * im.naturalHeight) / im.naturalWidth; c.drawImage(im, -l / 2, -hh / 2, l, hh); } else { c.fillStyle = '#7fbf8e'; c.fillRect(-l * 0.36, -h * 0.4, l * 0.72, h * 0.8); c.fillStyle = '#e3b75f'; c.fillRect(-l / 2, -h / 2, l * 0.18, h); c.fillRect(l * 0.32, -h / 2, l * 0.18, h); } c.restore(); }
    }
    c.restore();
  },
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
const ringsOut = (c, x, y, q, t, rgb) => { for (let i = 0; i < 3; i++) { const p = calm() ? (i + 1) / 4 : (t / 2.5 + i / 3) % 1; c.lineWidth = 2.8; c.strokeStyle = `rgba(2,16,10,${0.45 * (1 - p)})`; c.beginPath(); c.arc(x, y, q * (1.5 + p * 3), 0, TAU); c.stroke(); c.lineWidth = 1.5; c.strokeStyle = `rgba(${rgb},${0.95 * (1 - p)})`; c.stroke(); } };
const ROLL = {
  frag: BAIZE, dim: 'rgba(3,9,6,.66)', long: 1150, most: 3, say: '243,214,144', needs: [STAND.roll.src, '/roll/plane.webp?v=3731770d', '/roll/card.webp?v=2349badf'],
  place: placeIn(STAND.roll),
  stand(c, P) { deepRim(c, P); const im = pic(STAND.roll.src); if (im) c.drawImage(im, P.x, P.y, STAND.roll.w * P.k, STAND.roll.h * P.k); else plainStand(c, P, STAND.roll, '#2a1c08', '#a87a30', '#f6dc9a'); },
  // a pool: a chip laid on the cloth, yours a larger one in black and gold
  lamp(c, x, y, P, { own = false, lit = 0, t = 0, small = false } = {}) {
    const q = Math.max(own ? 6.4 : small ? 2.8 : 4.4, P.r * (own ? 0.052 : small ? 0.020 : 0.034)); if (own) ringsOut(c, x, y, q, t, '255,220,140');
    if (lit > 0) { c.globalCompositeOperation = 'lighter'; glow(c, x, y, q * (2.6 + 2.4 * lit), '255,220,140', 0.85 * lit); c.globalCompositeOperation = 'source-over'; }
    c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.ellipse(x + q * 0.22, y + q * 0.42, q * 1.12, q * 1.05, 0, 0, TAU); c.fill();
    const [body, spot, face] = own ? ['#15110b', '#f0cd84', '#f6dc9a'] : ['#b3202a', '#fbf4e0', '#fbf4e0'];
    c.fillStyle = body; c.beginPath(); c.arc(x, y, q, 0, TAU); c.fill(); c.strokeStyle = spot; c.lineWidth = q * 0.34; for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + 0.3; c.beginPath(); c.arc(x, y, q * 0.81, a - 0.2, a + 0.2); c.stroke(); }
    c.fillStyle = face; c.beginPath(); c.arc(x, y, q * 0.50, 0, TAU); c.fill(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = Math.max(0.6, q * 0.08); c.beginPath(); c.arc(x, y, q, 0, TAU); c.stroke(); if (own) { c.fillStyle = '#15110b'; c.beginPath(); c.arc(x, y, q * 0.2, 0, TAU); c.fill(); }
  },
  // a card dealt from one to the other, turning over as it goes
  bolt(c, a, b, put, P, q, seed) {
    const pts = overGlobe(a, b, put, P, 0.34); if (!pts) return; const s = smooth(q / 0.92), fade = q > 0.92 ? (1 - q) / 0.08 : 1;
    c.lineCap = 'round'; for (const [v, w] of [[`rgba(10,6,0,${0.5 * fade})`, 3.6], [`rgba(255,220,140,${0.9 * fade})`, 1.6]]) { c.strokeStyle = v; c.lineWidth = Math.max(1, (w * P.r) / 170); trace(c, pts, Math.max(0, s - 0.55), s); c.stroke(); }
    const [x, y, , on] = along(pts, Math.min(0.999, s)); if (!on || s > 0.985) return;
    const im = pic('/roll/card.webp?v=2349badf'), h = Math.max(20, P.r * 0.22), w = h * 0.717, turn = Math.cos(s * 11 + seed); c.save(); c.translate(x, y); c.rotate(s * 5 + seed); c.scale(Math.max(0.12, Math.abs(turn)), 1); c.imageSmoothingQuality = 'high'; c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(-w / 2 + 1.5, -h / 2 + 2.5, w, h);
    if (turn > 0 && im) c.drawImage(im, -w / 2, -h / 2, w, h); else { c.fillStyle = '#faf5e6'; c.fillRect(-w / 2, -h / 2, w, h); c.strokeStyle = '#8f8468'; c.lineWidth = 0.8; c.strokeRect(-w / 2, -h / 2, w, h); c.fillStyle = seed % 2 ? '#a81f2b' : '#0c5a3a'; c.beginPath(); c.moveTo(0, -h * 0.24); c.lineTo(w * 0.26, 0); c.lineTo(0, h * 0.24); c.lineTo(-w * 0.26, 0); c.closePath(); c.fill(); } c.restore();
  },
  // a mail plane on its round, its propeller a blur
  ship(c, P, t, seen = 1) {
    const im = pic('/roll/plane.webp?v=3731770d'); if (!im || seen <= 0) return;
    const S = cruise(t, 46, 1.05), side = Math.max(-1, Math.min(1, S.vx * 2.6)), w = P.r * 0.66 * (2.4 / (2.4 - S.z)), h = (w * im.naturalHeight) / im.naturalWidth, x = P.cx + S.x * P.r, y = P.cy + (0.12 + 0.24 * S.z + S.bob * 0.014) * P.r, k = w / 1216;
    shadowOn(c, P, x + P.r * (0.07 + 0.08 * S.z), y + P.r * (0.32 + 0.14 * S.z), w * 0.44 * Math.max(0.35, Math.abs(side)), h * 0.24);
    c.save(); c.globalAlpha = seen; c.translate(x, y); c.scale(side > 0 ? -Math.max(0.16, side) : Math.max(0.16, -side), 1); if (!calm()) c.rotate(Math.sin(t * 0.61) * 0.03); c.drawImage(im, -w / 2, -h / 2, w, h);
    c.translate(-w / 2 + 92 * k, -h / 2 + 262 * k); c.rotate(0.175); c.scale(0.17, 1); const r = 268 * k, g = c.createRadialGradient(0, 0, r * 0.12, 0, 0, r); g.addColorStop(0, 'rgba(230,205,150,.10)'); g.addColorStop(0.8, 'rgba(230,205,150,.30)'); g.addColorStop(1, 'rgba(255,226,160,.55)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,240,205,.34)'; const a = calm() ? 0.4 : t * 23; for (const q of [0, Math.PI]) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r, a + q, a + q + 0.5); c.closePath(); c.fill(); } c.restore();
  },
};

// ── Jade Temple ──────────────────────────────────────────────────────────────────────
// the quetzal's wings go down and up again: eight pictures of it, made once for the size it is shown in
const BIRD = { n: 8, size: 0, at: [] };
function bird(im, w) {
  const W = Math.round(w), H = Math.round((w * im.naturalHeight) / im.naturalWidth); if (Math.abs(BIRD.size - W) < 3) return BIRD.at; BIRD.size = W; BIRD.at = [];
  const k = im.naturalHeight / H, line = H * 0.52, step = 2; for (let i = 0; i < BIRD.n; i++) { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), down = 0.62 * (i / (BIRD.n - 1)), to = (y) => (y >= line ? y : line - (line - y) * (1 - down * smooth((line - y) / (H * 0.17)))); c.imageSmoothingQuality = 'high'; for (let y = 0; y < H; y += step) { const a = to(y), b = to(Math.min(H, y + step)); c.drawImage(im, 0, y * k, im.naturalWidth, step * k, 0, a, W, b - a + 0.6); } BIRD.at.push(cv); }
  return BIRD.at;
}
const JADE = {
  frag: CARVED, dim: 'rgba(2,8,5,.66)', long: 1250, most: 3, say: '240,205,132', needs: [STAND.jade.src, '/jade/bird.webp?v=4a472f9f', '/jade/flame.webp?v=10d1a283'],
  place: placeIn(STAND.jade),
  stand(c, P) { deepRim(c, P); const im = pic(STAND.jade.src); if (im) c.drawImage(im, P.x, P.y, STAND.jade.w * P.k, STAND.jade.h * P.k); else plainStand(c, P, STAND.jade, '#0c2a1c', '#2b7a54', '#8fd8b0'); },
  // a pool: a green fire in a small gold bowl, yours a larger one
  lamp(c, x, y, P, { own = false, lit = 0, t = 0, small = false } = {}) {
    const q = Math.max(own ? 5.2 : small ? 2.2 : 3.5, P.r * (own ? 0.042 : small ? 0.016 : 0.027)), im = pic('/jade/flame.webp?v=10d1a283'), h = q * (own ? 6.2 : 5) * (1 + 0.5 * lit); if (own) ringsOut(c, x, y, q, t, '140,255,196');
    c.globalCompositeOperation = 'lighter'; glow(c, x, y - q, q * (3 + 3.4 * lit), '96,255,186', 0.42 + 0.5 * lit); c.globalCompositeOperation = 'source-over';
    c.fillStyle = 'rgba(0,0,0,.6)'; c.beginPath(); c.ellipse(x + q * 0.2, y + q * 0.5, q * 1.2, q * 0.8, 0, 0, TAU); c.fill(); const g = c.createLinearGradient(x - q, 0, x + q, 0); g.addColorStop(0, '#7a531c'); g.addColorStop(0.4, '#f6dc9a'); g.addColorStop(1, '#5a3a10'); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, q, q * 0.62, 0, 0, TAU); c.fill(); c.fillStyle = '#04140c'; c.beginPath(); c.ellipse(x, y - q * 0.1, q * 0.7, q * 0.38, 0, 0, TAU); c.fill();
    if (im) { const w = im.naturalWidth / 12, i = calm() ? 3 : Math.floor(t * 13 + x * 0.7) % 12; c.drawImage(im, i * w, 0, w, im.naturalHeight, x - h / 3, y - h * 0.96, h / 1.5, h); } else { c.fillStyle = '#7dffb9'; c.beginPath(); c.arc(x, y - q * 0.6, q * 0.6, 0, TAU); c.fill(); }
  },
  // light running from one to the other, sparks falling from it
  bolt(c, a, b, put, P, q, seed) {
    const pts = overGlobe(a, b, put, P, 0.36, 44); if (!pts) return; const s = smooth(q / 0.86), fade = q > 0.80 ? (1 - q) / 0.2 : 1, w = Math.max(1.6, P.r * 0.014); c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) { trace(c, pts, Math.max(0, s - 0.09 * (i + 1)), s); for (const [z, m] of [[`rgba(40,220,140,${0.10 * fade})`, 5], [`rgba(120,255,190,${0.22 * fade})`, 2.2], [`rgba(236,255,244,${0.30 * fade})`, 0.9]]) { c.strokeStyle = z; c.lineWidth = w * m; c.stroke(); } }      // brightest where it has got to
    for (let i = 0; i < 10; i++) { const u = s - 0.05 * i - 0.02 * ((seed * 7 + i * 3) % 5); if (u <= 0 || u >= 1) continue; const [x, y, , on] = along(pts, u); if (on) glow(c, x + Math.sin(i * 2.3 + seed) * w * 2, y + (s - u) * P.r * 0.24, w * 1.5, '190,255,190', 0.7 * fade * (1 - i / 10)); }
    const [x, y, , on] = along(pts, Math.min(0.999, s)); if (on && s < 0.99) { glow(c, x, y, w * 9, '96,255,186', 0.75 * fade); glow(c, x, y, w * 3, '244,255,248', fade); } c.restore();
  },
  // a quetzal, gliding between the beats of its wings
  ship(c, P, t, seen = 1) {
    const im = pic('/jade/bird.webp?v=4a472f9f'); if (!im || seen <= 0) return; const d = c.getTransform ? Math.abs(c.getTransform().a) || 1 : 1;
    const S = cruise(t, 52, 1.05), side = Math.max(-1, Math.min(1, S.vx * 2.6)), w = P.r * 0.62 * (2.4 / (2.4 - S.z)), h = (w * im.naturalHeight) / im.naturalWidth, all = bird(im, P.r * 0.72 * d), beat = calm() ? 0 : Math.max(0, Math.sin(t * 7.4)) * (0.5 + 0.5 * Math.sin(t * 0.9)), i = Math.min(BIRD.n - 1, Math.round(beat * (BIRD.n - 1))), x = P.cx + S.x * P.r, y = P.cy + (0.04 + 0.24 * S.z + S.bob * 0.03 - beat * 0.03) * P.r;
    shadowOn(c, P, x + P.r * (0.07 + 0.08 * S.z), y + P.r * (0.36 + 0.14 * S.z), w * 0.42 * Math.max(0.35, Math.abs(side)), h * 0.16, 0.45);
    c.save(); c.globalAlpha = seen; c.translate(x, y); c.scale(side > 0 ? -Math.max(0.2, side) : Math.max(0.2, -side), 1); if (!calm()) c.rotate(-0.10 + Math.sin(t * 0.61) * 0.05); c.imageSmoothingQuality = 'high'; if (all[i]) c.drawImage(all[i], -w / 2, -h / 2, w, h); c.restore();
  },
};
NOTE.needs = [STAND.note.src, '/note/balloon.webp?v=fd96a6a5', '/cash-glyph.png']; VAULT.needs = [STAND.vault.src, SHIP.src, '/vault/capsule.webp?v=33ea3b08'];
export const noteGlobe = NOTE, vaultGlobe = VAULT, rollGlobe = ROLL, jadeGlobe = JADE;
export const wakeLookGlobe = (G) => [WORLD, ...G.needs].forEach(pic);

// The map for the sphere: the field of the coasts; until its picture is here, open sea
export function worldSkin(renderer, then) {
  const im = pic(WORLD); if (im) return im;
  loaded[WORLD].addEventListener('load', () => { try { if (renderer.isReady()) renderer.setTexture(loaded[WORLD]); } catch (e) { /* what is on it stays */ } if (then) then(); }, { once: true });
  const cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = cv.height = 1; c.fillStyle = '#000'; c.fillRect(0, 0, 1, 1); return cv;
}
