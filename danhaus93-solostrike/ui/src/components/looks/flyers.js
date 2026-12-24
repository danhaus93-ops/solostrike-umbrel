// What cruises in front of three of the globes, in the round (globes.js): High Roller's mail
// plane, Jade Temple's quetzal with wings of real joints and feathers, and Greenback's balloon,
// all in an engraver's lines. They are models, drawn anew for every picture from wherever they
// are seen, on a small canvas of their own.
//
// Everything in them stands in the flyer's own frame: x ahead, y up, z to its right.
import { Shape, mat, turnX } from './forge.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180;
const mix = (a, b, q) => a + (b - a) * q, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), soft = (q) => { q = clamp(q); return q * q * (3 - 2 * q); };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), blend = (a, b, q) => { const x = rgb(a), y = rgb(b); return x.map((v, i) => mix(v, y[i], clamp(q))); };
const canvasOf = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; };

// ── the painter ──────────────────────────────────────────────────────────────────────
// A piece is put down by a matrix (its three rows), so any joint can turn any way. iK is for
// feathers: how much it bends up, how much it waves and where in the wave it is, how far it curves aside
const VERT = `
attribute vec3 aP, aN; attribute vec2 aT; attribute vec4 aC, aM, iX, iY, iZ, iK;
uniform mat4 uPose; uniform vec3 uFit;
varying vec3 vN, vW; varying vec2 vT; varying vec4 vC, vM;
void main() {
  vec3 p = aP, n = aN; float w = p.x * 5.2 - iK.z;
  p.y += iK.x * p.x * p.x + iK.y * p.x * sin(w); p.z += iK.w * p.x * p.x; n.x -= (2.0 * iK.x * p.x + iK.y * (sin(w) + p.x * 5.2 * cos(w))) * n.y;
  vec3 a = vec3(iX.x, iY.x, iZ.x), b = vec3(iX.y, iY.y, iZ.y), c = vec3(iX.z, iY.z, iZ.z);
  vec3 q = a * p.x + b * p.y + c * p.z + vec3(iX.w, iY.w, iZ.w), m = a * (n.x / dot(a, a)) + b * (n.y / dot(b, b)) + c * (n.z / dot(c, c));
  vec4 e = uPose * vec4(q, 1.0); vN = mat3(uPose[0].xyz, uPose[1].xyz, uPose[2].xyz) * m; vW = e.xyz; vT = aT; vC = aC; vM = aM;
  gl_Position = vec4(e.x * uFit.x, e.y * uFit.y, -e.z * 0.25, 1.0 - e.z * uFit.z);
}`;
const TOP = `
precision highp float; varying vec3 vN, vW; varying vec2 vT; varying vec4 vC, vM; uniform sampler2D uTex; uniform float uKind; uniform vec2 uFine;
const vec3 L = vec3(-0.458, 0.657, 0.598);
vec3 done(vec3 c) { float top = max(c.r, max(c.g, c.b)); return sqrt(c * (1.0 - exp(-1.35 * top)) / max(top, 0.001) * 1.12); }`;
// enamel, brass and glass. uKind 1: a painted skin; 2: the airscrew's disc
const METAL = `${TOP}
vec3 room(vec3 r, float g) {
  float b = 0.05 + g * 0.55; vec3 c = mix(vec3(0.030, 0.060, 0.045), vec3(0.30, 0.34, 0.30), smoothstep(-0.7, 0.9, r.y));
  c += smoothstep(0.42 + b, 0.42 - b * 0.7, abs(r.x + 0.36)) * smoothstep(0.30 + b, 0.30 - b * 0.7, abs(r.y - 0.58)) * vec3(2.9, 2.75, 2.35) * (1.0 - g * 0.45);
  c += smoothstep(0.08 + b * 0.8, 0.08 - b * 0.3, abs(r.x - 0.74)) * smoothstep(0.75 + b, 0.75 - b, abs(r.y - 0.1)) * vec3(1.0, 0.86, 0.56);
  return c + exp(-pow((r.y + 0.12) * (6.0 - 4.0 * g), 2.0)) * vec3(0.16, 0.18, 0.13);
}
void main() {
  if (uKind > 1.5) { vec4 t = texture2D(uTex, vT); gl_FragColor = t * vC.a; return; }
  vec3 N = normalize(vN); if (N.z < 0.0) N = -N; vec3 base = vC.rgb; if (uKind > 0.5) base = texture2D(uTex, vT).rgb; base *= base;
  float metal = vM.x, g = vM.y; if (uKind > 0.5) { float glass = 1.0 - smoothstep(0.004, 0.020, base.g + base.r); g = mix(g, 0.04, glass); }
  vec3 V = vec3(0.0, 0.0, 1.0), R = normalize((2.0 * N.z * N - V) * 1.9 + vec3(vW.x * 0.35, vW.y * 0.45, 0.0));
  float d = max(dot(N, L), 0.0), up = N.y * 0.5 + 0.5; vec3 body = base * (mix(vec3(0.17, 0.23, 0.19), vec3(0.50, 0.56, 0.52), up) * 0.62 + d * vec3(1.10, 1.05, 0.92));
  vec3 f0 = mix(vec3(0.05), base, metal), F = f0 + (1.0 - f0) * pow(1.0 - clamp(N.z, 0.0, 1.0), 4.0) * (1.0 - g) * 0.8;
  float sp = pow(max(dot(N, normalize(L + V)), 0.0), mix(200.0, 9.0, g)) * mix(2.6, 0.22, g);
  gl_FragColor = vec4(done(body * (1.0 - metal) + room(R, g) * F * (metal > 0.5 ? 1.2 : 1.0) + sp * F * 1.6), 1.0);
}`;
// feathers: two colours, one for each side (vC, vM), that shimmer (vM.a). uKind 0: a body covered with small ones; 1: one feather, vT.x along it, vT.y across
const PLUMES = `#extension GL_OES_standard_derivatives : enable
${TOP}
void main() {
  vec3 N = normalize(vN); bool below = N.z < 0.0; if (below) N = -N; vec3 base = uKind > 0.5 && below ? vM.rgb : vC.rgb; base *= base;
  float shine = vM.a, k = 1.0;
  if (uKind > 0.5) {
    float z = abs(vT.y * 2.0 - 1.0), q = vT.x * 17.0 + z * 3.4, fine = 1.0 - smoothstep(0.10, 0.34, fwidth(q));
    k = (0.93 + 0.09 * fine * sin(q * 6.2832)) * (1.0 - 0.34 * smoothstep(0.42, 1.0, z)) * mix(0.46, 1.0, smoothstep(0.0, 0.42, vT.x)); k += 0.30 * (1.0 - smoothstep(0.03, 0.13, z)) * smoothstep(0.05, 0.3, vT.x);
  } else { vec2 q = vT * vec2(44.0, 24.0); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = fract(q) - vec2(0.0, 0.5); float e = length(vec2(f.x - 0.35, f.y * 1.25)); k = 0.93 + 0.12 * smoothstep(0.62, 0.18, e); }
  float f = 1.0 - clamp(N.z, 0.0, 1.0), d = max(dot(N, L), 0.0), through = uKind > 0.5 ? max(-dot(N, L), 0.0) : 0.0, up = N.y * 0.5 + 0.5;
  // gold where it faces you, blue at its turning edge: a quetzal's green is made of light
  base *= mix(vec3(1.0), mix(vec3(1.30, 1.10, 0.62), vec3(0.42, 1.06, 1.42), smoothstep(0.08, 0.74, f)), shine);
  vec3 c = base * k * (mix(vec3(0.20, 0.27, 0.23), vec3(0.58, 0.66, 0.62), up) * 0.72 + d * vec3(1.42, 1.34, 1.12) + through * vec3(0.46, 0.54, 0.40));
  c += (0.25 + 0.75 * shine) * pow(max(dot(N, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 14.0) * mix(vec3(0.30), base * 2.2 + 0.05, shine) * 0.55 + pow(f, 2.6) * vec3(0.16, 0.30, 0.22);
  gl_FragColor = vec4(done(c), 1.0);
}`;

// Greenback's: nothing but ink on paper. Its tones are lines, as on the globe under it (globes.js); vM.a says of what a piece is:
// 0 the envelope, .2 wicker, .4 plain ink, .6 paper with an edge. vT.x round it, vT.y from its top down
const INKED = `#extension GL_OES_standard_derivatives : enable
${TOP}
const vec3 INK = vec3(0.071, 0.227, 0.169), PAPER = vec3(0.933, 0.957, 0.898);
float lines(float v, float tone) { float w = max(fwidth(v), 1e-4), d = abs(fract(v) - 0.5) * 2.0; return mix(1.0 - smoothstep(tone - w * 1.3, tone + w * 1.3, 1.0 - d), tone, smoothstep(0.45, 0.85, w)); }
float at(float d, float px) { float w = max(fwidth(d), 1e-5); return 1.0 - smoothstep(px * 0.5 - 0.6, px * 0.5 + 0.6, abs(d) / w); }
void main() {
  vec3 N = normalize(vN); bool inside = N.z < 0.0; if (inside) N = -N; float kind = vM.a, px = uFine.x, many = uFine.y, dark = 1.0 - clamp(dot(N, vec3(-0.470, 0.336, 0.816)) * 1.05, 0.0, 1.0), k = 0.0, edge = smoothstep(0.34, 0.12, N.z);
  if (kind > 0.5) k = max(lines(vT.y * 5.0, 0.12 + 0.6 * dark), edge); else if (kind > 0.3) k = 1.0;
  else if (kind > 0.1) { float r = floor(vT.y * 9.0), q = fract(vT.x * 22.0 + 0.5 * mod(r, 2.0)); k = max(lines(vT.y * 9.0, 0.14 + 0.5 * dark), step(0.5, q) * lines(vT.x * 88.0, 0.22 + 0.5 * dark)); if (inside) k = 0.88; k = max(k, edge); }
  else {
    float g = vT.x * 16.0, a = fract(g), odd = mod(floor(g), 2.0), v = vT.y, low = smoothstep(0.470, 0.474, v), t = clamp(0.02 + 0.66 * pow(dark, 1.5) + (0.13 + 0.13 * dark) * odd, 0.03, 0.88), rope = abs(a - 0.5) * 2.0;
    k = t < 0.09 ? 0.0 : lines(v * many, t); if (t > 0.50) k = max(k, lines(g * floor(many / 8.0), (t - 0.50) * 1.5));                       // across, and up and down where it is darkest
    k = max(k, at(abs(a - 0.5) - 0.5, px * 1.5));                                                                         // its gores
    if (odd < 0.5 && v < 0.40) { float s = v * 8.0; k = max(k, max(at(fract(a + s) - 0.5, px), at(fract(a - s) - 0.5, px))); }                                             // a net over the light ones
    // the belt round its middle, and the cloth hung from it
    if (v > 0.415 && v < 0.472) { float q = (v - 0.415) / 0.057; k = dark > 0.45 ? lines(v * many * 2.0, (dark - 0.45) * 0.9) : 0.0; k = max(k, max(at(q - 0.22, px), at(q - 0.78, px))); vec2 b = vec2(fract(g * 2.0) - 0.5, (q - 0.5) * 1.5); k = max(k, 1.0 - smoothstep(0.17, 0.25, length(b))); }
    float hang = 0.500 + 0.036 * (1.0 - rope * rope); if (v >= 0.472 && v < hang) k = lines((v - 0.472) / (hang - 0.472) * 3.0, 0.16 + 0.40 * dark);
    k = max(k, max(at(v - 0.415, px * 1.6), at(v - 0.472, px * 1.6))); if (v > 0.472) k = max(k, at(v - hang, px * 1.6)); if (v > 0.47 && v < 0.545 && rope > 0.93) k = 1.0;
    if (inside) k = 0.95; k = max(k, edge);
  }
  gl_FragColor = vec4(mix(PAPER, INK, clamp(k, 0.0, 1.0)), 1.0);
}`;

function createPainter(frag, eyes = 0.10) {
  const canvas = document.createElement('canvas'), want = { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' }, gl = canvas.getContext('webgl', want); if (!gl) return null;
  const many = gl.getExtension('ANGLE_instanced_arrays'); gl.getExtension('OES_standard_derivatives'); if (!many) return null;
  const NAMES = ['aP', 'aN', 'aT', 'aC', 'aM', 'iX', 'iY', 'iZ', 'iK'], p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) { const k = gl.createShader(t); gl.shaderSource(k, s); gl.compileShader(k); if (!gl.getShaderParameter(k, gl.COMPILE_STATUS)) return null; gl.attachShader(p, k); } NAMES.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  const U = {}; for (const n of ['uPose', 'uFit', 'uTex', 'uKind', 'uFine']) U[n] = gl.getUniformLocation(p, n); const cells = gl.createBuffer(); let list = new Float32Array(16 * 256);
  return {
    canvas, shape: (s) => s.build(gl), lost: () => gl.isContextLost(), destroy() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); },
    painting(cv) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; },
    // a new picture, w by h pixels, in which one unit is `unit` of them. pose: which way it flies { heading, pitch, bank } and where its middle is
    begin(w, h, unit, { heading = 0, pitch = 0, bank = 0, lift = 0, middle = [0, 0, 0], eye = 11 * RAD, fine = 1 }) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
      // it rolls about its length, noses up, turns; then it is looked at from a little above
      const cb = Math.cos(bank), sb = Math.sin(bank), cp = Math.cos(pitch), sp = Math.sin(pitch), ch = Math.cos(heading), sh = Math.sin(heading), ce = Math.cos(eye), se = Math.sin(eye);
      const col = ([x, y, z], o) => { let a = x, b = y * cb - z * sb, c = y * sb + z * cb; [a, b] = [a * cp - b * sp, a * sp + b * cp]; [a, c] = [a * ch + c * sh, c * ch - a * sh]; b += o ? lift : 0; return [a, b * ce - c * se, b * se + c * ce, o ? 1 : 0]; };
      gl.useProgram(p); gl.uniformMatrix4fv(U.uPose, false, [...col([1, 0, 0]), ...col([0, 1, 0]), ...col([0, 0, 1]), ...col(middle.map((v) => -v), true)]); gl.uniform3f(U.uFit, (2 * unit) / w, (2 * unit) / h, eyes); gl.uniform1i(U.uTex, 0); if (U.uFine) gl.uniform2f(U.uFine, fine, Math.round(clamp(unit * 0.35, 26, 96)));
    },
    // a shape, once for each 16 numbers of v (three rows of a matrix, and what a feather does)
    draw(s, v, n = v.length / 16, { kind = 0, painting = null, over = false } = {}) {
      if (!n) return; if (list.length < v.length) list = new Float32Array(v.length * 2); list.set(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, s.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.ib); for (const [i, k, t, q, o] of [[0, 3, gl.FLOAT, false, 0], [1, 3, gl.FLOAT, false, 12], [2, 2, gl.FLOAT, false, 24], [3, 4, gl.UNSIGNED_BYTE, true, 32], [4, 4, gl.UNSIGNED_BYTE, true, 36]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, t, q, 40, o); }
      gl.bindBuffer(gl.ARRAY_BUFFER, cells); gl.bufferData(gl.ARRAY_BUFFER, list.subarray(0, n * 16), gl.DYNAMIC_DRAW); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(5 + i); gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, 64, i * 16); many.vertexAttribDivisorANGLE(5 + i, 1); }
      gl.uniform1f(U.uKind, kind); if (painting) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, painting); }
      if (over) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); } many.drawElementsInstancedANGLE(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0, n); if (over) { gl.disable(gl.BLEND); gl.depthMask(true); }
    },
  };
}
const STILL = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0];

// ── building ─────────────────────────────────────────────────────────────────────────
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unitOf = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// a skin over a grid of points G[i][j], smooth everywhere; closed: j runs round. look(u, v, P) is what it is made of there
function skin(S, G, look, { closed = false, flip = 1 } = {}) {
  const I = G.length - 1, J = G[0].length - 1, id = [];
  for (let i = 0; i <= I; i++) { id.push([]); for (let j = 0; j <= J; j++) { const a = G[Math.max(0, i - 1)][j], b = G[Math.min(I, i + 1)][j], c = G[i][closed ? (j - 1 + J) % J : Math.max(0, j - 1)], d = G[i][closed ? (j + 1) % J : Math.min(J, j + 1)], P = G[i][j]; let N = unitOf(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]])).map((v) => v * flip); if (!(Math.abs(N[0]) + Math.abs(N[1]) + Math.abs(N[2]) > 0.1)) N = [i ? -1 : 1, 0, 0]; const q = look(i / I, j / J, P); id[i].push(S.p(P, N, q.of || q, q.u || 0, q.v || 0)); } }
  for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) { S.tri(id[i][j], id[i + 1][j], id[i + 1][j + 1]); S.tri(id[i][j], id[i + 1][j + 1], id[i][j + 1]); }
}
// more ribs between the ones given, on a smooth line through them
const ribs = (R, k) => { const out = []; for (let i = 0; i < R.length - 1; i++) for (let s = 0; s < k; s++) { const q = s / k, a = R[Math.max(0, i - 1)], b = R[i], c = R[i + 1], d = R[Math.min(R.length - 1, i + 2)]; out.push(b.map((_, n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * q + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * q * q + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * q * q * q))); } out.push(R[R.length - 1]); return out; };
// a hull from its ribs: [x, middle, how high above it, how far below, half its width, 2 round to 4 square]
const hull = (S, R, look, n = 28) => skin(S, R.map(([x, y, up, dn, w, k]) => Array.from({ length: n + 1 }, (_, j) => { const a = (j / n) * TAU, c = Math.cos(a), s = Math.sin(a), q = (v) => Math.sign(v) * Math.abs(v) ** (2 / k); return [x, y + (c > 0 ? up : dn) * q(c), w * q(s)]; })), look, { closed: true });
// a rod from a to b
const rodTo = (S, a, b, r, m, flat = 1, n = 9) => { const d = unitOf([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = unitOf(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), t = cross(d, s); skin(S, [a, b].map((o) => Array.from({ length: n + 1 }, (_, j) => { const q = (j / n) * TAU, x = Math.cos(q) * r * flat, y = Math.sin(q) * r; return [0, 1, 2].map((k) => o[k] + s[k] * y + t[k] * x); })), () => m, { closed: true, flip: -1 }); };
const ball = (S, [x, y, z], [a, b, c], m, n = 12) => skin(S, Array.from({ length: n + 1 }, (_, i) => { const e = (i / n) * Math.PI; return Array.from({ length: 2 * n + 1 }, (_q, j) => { const o = (j / (2 * n)) * TAU; return [x + a * Math.cos(e), y + b * Math.sin(e) * Math.cos(o), z + c * Math.sin(e) * Math.sin(o)]; }); }), () => m, { closed: true, flip: -1 });

// ── the mail plane ───────────────────────────────────────────────────────────────────
const GREEN = '#1d6b4a', DEEP = '#0c3a28', GOLD = '#e0b25c', CREAM = '#f1e2b8', GLASS = '#04100c';
// its sides, painted: u from the nose to the tail, v from its back round to its belly
function planeSkin() {
  const W = 1024, H = 512, cv = canvasOf(W, H), c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2a8560'); g.addColorStop(0.45, GREEN); g.addColorStop(1, '#13503a'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const X = (x) => ((0.37 - x) / 1.31) * W, line = (P, w, s) => { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); P.forEach(([x, v], i) => (i ? c.lineTo(X(x), v * H) : c.moveTo(X(x), v * H))); c.stroke(); };
  for (const x of [0.33, 0.21, -0.27, -0.42, -0.57, -0.72]) line([[x, 0], [x, 1]], 3, 'rgba(4,26,17,.55)');
  // the arrow along its side
  const arrow = (d, s) => { c.fillStyle = s; c.beginPath(); [[0.30 + d, 0.545], [0.235, 0.50 - d], [0.235, 0.528 - d * 0.6], [-0.80, 0.565 - d * 0.3], [-0.80, 0.578 + d * 0.3], [0.235, 0.572 + d * 0.6], [0.235, 0.60 + d]].forEach(([x, v], i) => (i ? c.lineTo(X(x), v * H) : c.moveTo(X(x), v * H))); c.closePath(); c.fill(); };
  arrow(0.012, '#0a2c1f'); arrow(0, GOLD);
  // windows, in frames of brass
  const pane = (x0, x1, v0, v1, lean = 0) => { for (const [e, s] of [[7, GOLD], [0, GLASS]]) { c.fillStyle = s; c.beginPath(); c.moveTo(X(x0) - e, v1 * H + e); c.lineTo(X(x0) - e + lean, v0 * H - e); c.lineTo(X(x1) + e, v0 * H - e); c.lineTo(X(x1) + e, v1 * H + e); c.closePath(); c.fill(); } };
  pane(0.175, 0.075, 0.205, 0.405, 46); pane(0.050, -0.055, 0.215, 0.405); pane(-0.080, -0.180, 0.215, 0.400);
  line([[-0.21, 0.24], [-0.21, 0.66], [-0.07, 0.66]], 3, 'rgba(4,26,17,.6)');
  // the windscreen, over its back
  c.fillStyle = GOLD; c.fillRect(X(0.262), 0, X(0.150) - X(0.262), 0.30 * H); c.fillStyle = GLASS; c.fillRect(X(0.250), 0, X(0.160) - X(0.250), 0.055 * H); c.fillRect(X(0.250), 0.075 * H, X(0.160) - X(0.250), 0.20 * H);
  return cv;
}
// its wings: u from the middle out, v 0 to 0.5 over the top from the front edge back, 0.5 to 1 underneath from the back edge to the front
function wingSkin() {
  const W = 1024, H = 512, cv = canvasOf(W, H), c = cv.getContext('2d'); c.fillStyle = '#23785a'; c.fillRect(0, 0, W, H / 2); c.fillStyle = '#1a5f44'; c.fillRect(0, H / 2, W, H / 2);
  for (let i = 1; i < 14; i++) { const x = (i / 14) * W, g = c.createLinearGradient(x - 9, 0, x + 9, 0); g.addColorStop(0, 'rgba(0,0,0,.20)'); g.addColorStop(0.45, 'rgba(190,240,210,.34)'); g.addColorStop(1, 'rgba(0,0,0,.20)'); c.fillStyle = g; c.fillRect(x - 9, 0, 18, H); }
  c.strokeStyle = 'rgba(3,22,14,.75)'; c.lineWidth = 4; for (const s of [0, 1]) { const y = s ? H * 0.625 : H * 0.375; c.beginPath(); c.moveTo(W * 0.50, s ? H * 0.5 : H * 0.5); c.lineTo(W * 0.50, y); c.lineTo(W * 0.92, y); c.stroke(); }
  c.fillStyle = GOLD; c.fillRect(0, 0, W, 14); c.fillRect(0, H - 14, W, 14); c.fillRect(W * 0.925, 0, W, H); c.fillStyle = CREAM; c.fillRect(W * 0.905, 0, W * 0.012, H);
  // a gold diamond in a ring, over and under
  for (const y of [H * 0.215, H * 0.785]) { const x = W * 0.70, r = 62; c.save(); c.translate(x, y); c.scale(1.24, 0.92); c.fillStyle = '#0b3324'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.strokeStyle = GOLD; c.lineWidth = 8; c.stroke(); c.fillStyle = '#b3202a'; c.beginPath(); c.moveTo(0, -r * 0.66); c.lineTo(r * 0.46, 0); c.lineTo(0, r * 0.66); c.lineTo(-r * 0.46, 0); c.closePath(); c.fill(); c.strokeStyle = CREAM; c.lineWidth = 3; c.stroke(); c.restore(); }
  return cv;
}
// what the turning airscrew leaves in the air
function whirl() {
  const N = 256, cv = canvasOf(N, N), c = cv.getContext('2d'), r = N / 2 - 3; c.translate(N / 2, N / 2); const g = c.createRadialGradient(0, 0, r * 0.1, 0, 0, r); for (const [q, v] of [[0, 'rgba(120,100,60,.10)'], [0.75, 'rgba(200,170,110,.16)'], [0.90, 'rgba(240,205,130,.26)'], [0.94, 'rgba(255,226,160,.50)'], [1, 'rgba(255,226,160,.0)']]) g.addColorStop(q, v); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  for (const o of [0, Math.PI]) for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(255,232,176,${0.030 * (1 - i / 26) + 0.006})`; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r * 0.95, o, o + 0.06 + i * 0.030); c.closePath(); c.fill(); }
  return cv;
}
const FOIL = (n = 11) => { const y = (x) => 5 * 0.115 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4), up = [], dn = []; for (let i = 0; i <= n; i++) { const x = (1 - Math.cos((i / n) * Math.PI)) / 2, m = 0.045 * (1 - (2 * x - 0.8) ** 2) + 0.012; up.push([x, m + y(x), x / 2]); dn.push([x, m - y(x), 1 - x / 2]); } return [...up, ...dn.reverse()]; };
// a wing or a tailplane, half of it: [z, front edge, chord, height, how thick]
const wing = (S, R, side, look) => { const P = FOIL(); skin(S, R.map(([z, x, l, y, k]) => P.map(([q, h]) => [x - q * l, y + h * l * k, z * side])), (u, v, p) => look(u, P[Math.round(v * (P.length - 1))][2], p), { flip: side }); };
function buildPlane(F) {
  const green = mat(GREEN, 0, 0.24), cloth = mat(GREEN, 0, 0.62), deep = mat(DEEP, 0, 0.3), gold = mat(GOLD, 1, 0.20), brass = mat('#c08c3c', 1, 0.34), dark = mat('#15120d', 0.4, 0.5), tyre = mat('#241a14', 0, 0.75), cream = mat(CREAM, 0, 0.35), steel = mat('#8d8a80', 1, 0.36);
  // the fuselage
  const body = new Shape(), R = ribs([[0.37, 0.0, 0.172, 0.172, 0.172, 2.0], [0.27, 0.0, 0.178, 0.178, 0.176, 2.2], [0.19, 0.004, 0.205, 0.180, 0.176, 2.7], [0.11, 0.006, 0.262, 0.182, 0.174, 3.4], [-0.06, 0.006, 0.264, 0.180, 0.170, 3.6], [-0.20, 0.006, 0.236, 0.172, 0.158, 3.4], [-0.36, 0.010, 0.158, 0.150, 0.132, 2.9], [-0.58, 0.020, 0.112, 0.118, 0.092, 2.6], [-0.78, 0.034, 0.080, 0.086, 0.052, 2.4], [-0.94, 0.044, 0.050, 0.048, 0.018, 2.2]], 5);
  hull(body, R, (u, v, P) => ({ of: green, u: (0.37 - P[0]) / 1.31, v: 1 - Math.abs(1 - 2 * v) }), 40);
  const wings = new Shape(), W = Array.from({ length: 19 }, (_, i) => { const q = i / 18, z = 1.16 * (1 - (1 - q) ** 1.55), e = Math.sqrt(Math.max(0, 1 - clamp((z - 0.80) / 0.36) ** 2.4)), l = 0.44 * (0.06 + 0.94 * e) * (1 - 0.05 * z); return [z, 0.155 - (0.44 - l) * 0.38, l, 0.262 + z * 0.045, 0.35 + 0.65 * e]; });
  for (const s of [1, -1]) wing(wings, W, s, (u, v, P) => ({ of: cloth, u: Math.abs(P[2]) / 1.16, v }));
  const S = new Shape();
  // the engine: a brass cowl with nine bumps, cylinders in its mouth, a pointed boss
  S.with(([x, y, z], n) => (n ? [y, -x, z] : [0.35 + y, -x, z]), () => { S.turned(0, 0, 0, [[0.176, 0], [0.192, 0.022], [0.196, 0.10], [0.190, 0.165], [0.170, 0.200], [0.150, 0.206], [0.146, 0.195], [0.146, 0.10]], gold, 44); S.turned(0, 0, 0, [[0.150, 0.118], [0, 0.118]], dark, 30); S.turned(0, 0, 0, [[0.058, 0.118], [0.060, 0.186], [0.040, 0.200]], brass, 22); S.turned(0, 0, 0, [[0.050, 0.205], [0.054, 0.225], [0.047, 0.262], [0.030, 0.296], [0.010, 0.314], [0, 0.316]], gold, 24); });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.18, y = Math.cos(a), z = Math.sin(a); rodTo(S, [0.505, y * 0.05, z * 0.05], [0.505, y * 0.140, z * 0.140], 0.021, steel); S.with(turnX(a), () => ball(S, [0.445, 0.194, 0], [0.052, 0.017, 0.015], gold, 7)); }
  rodTo(S, [0.40, -0.165, 0.085], [0.13, -0.208, 0.092], 0.017, brass);
  // fin and rudder, tailplane
  const slab = (P, t, m) => S.with(([x, y, z], n) => [z, y, -x], () => S.plate(-t, t, P.map(([x, y]) => [x, y]), m, 0.006));
  slab([[-0.60, 0.115], [-0.70, 0.150], [-0.795, 0.275], [-0.835, 0.312], [-0.860, 0.318], [-0.860, 0.085]], 0.011, green); slab([[-0.862, 0.322], [-0.905, 0.312], [-0.950, 0.262], [-0.972, 0.180], [-0.972, 0.060], [-0.950, 0.000], [-0.905, -0.022], [-0.862, 0.0]], 0.010, cream);
  for (const q of [0.05, 0.11, 0.17, 0.23]) slab([[-0.862, q], [-0.968, q], [-0.968, q + 0.010], [-0.862, q + 0.010]], 0.0125, gold);
  const T = Array.from({ length: 11 }, (_, i) => { const q = i / 10, z = 0.40 * (1 - (1 - q) ** 1.6), e = Math.sqrt(Math.max(0, 1 - clamp((z - 0.16) / 0.24) ** 2.2)); return [z, -0.755 - (1 - e) * 0.10, 0.205 * (0.08 + 0.92 * e), 0.062, 0.7]; }); for (const s of [1, -1]) wing(S, T, s, (u, v, P) => (P[0] < -0.895 || Math.abs(P[2]) > 0.36 ? gold : green));
  // struts, legs and wheels
  for (const s of [1, -1]) {
    rodTo(S, [0.10, -0.135, 0.158 * s], [0.055, 0.288, 0.76 * s], 0.0125, gold, 2.0); rodTo(S, [-0.075, -0.135, 0.150 * s], [-0.130, 0.284, 0.76 * s], 0.0115, gold, 2.0); rodTo(S, [0.078, 0.076, 0.46 * s], [0.080, 0.282, 0.46 * s], 0.007, gold); rodTo(S, [-0.103, 0.076, 0.46 * s], [-0.100, 0.276, 0.46 * s], 0.007, gold);
    rodTo(S, [0.215, -0.150, 0.105 * s], [0.255, -0.400, 0.262 * s], 0.019, gold, 1.7); rodTo(S, [0.030, -0.165, 0.105 * s], [0.245, -0.395, 0.255 * s], 0.012, gold); rodTo(S, [0.150, -0.170, 0.0], [0.250, -0.392, 0.225 * s], 0.010, gold);
    S.with(([x, y, z], n) => (n ? [x, -z * s, y * s] : [0.255 + x, -0.402 - z * s, 0.262 * s + y * s]), () => { S.turned(0, -0.032, 0, [[0.050, 0.0], [0.085, 0.0], [0.108, 0.014], [0.115, 0.034], [0.108, 0.054], [0.085, 0.068], [0.052, 0.068]], tyre, 30); S.turned(0, -0.036, 0, [[0.0, 0.0], [0.060, 0.006], [0.062, 0.070], [0.030, 0.078], [0.0, 0.080]], gold, 24); });
  }
  rodTo(S, [-0.845, 0.0, 0], [-0.885, -0.085, 0], 0.012, gold); S.with(([x, y, z], n) => (n ? [x, -z, y] : [-0.89 + x, -0.105 - z, y]), () => S.turned(0, -0.014, 0, [[0, 0], [0.032, 0], [0.040, 0.014], [0.032, 0.028], [0, 0.028]], tyre, 18));
  ball(S, [0.03, 0.20, 0.080], [0.030, 0.045, 0.030], mat('#3a2417', 0, 0.6), 6);                                      // the pilot
  // the airscrew: its two blades at rest, and its disc when it runs
  const blades = new Shape(); for (const o of [0, Math.PI]) blades.with(turnX(o), () => skin(blades, Array.from({ length: 13 }, (_, i) => { const q = i / 12, y = 0.03 + 0.335 * q, w = 0.030 * Math.sin(Math.PI * (0.18 + 0.80 * q) ** 0.9) + 0.004, a = 0.75 - 0.45 * q; return Array.from({ length: 11 }, (_q, j) => { const e = (j / 10) * TAU, p = Math.cos(e) * w, t = Math.sin(e) * w * 0.22; return [p * Math.sin(a) + t * Math.cos(a), y, p * Math.cos(a) - t * Math.sin(a)]; }); }), () => gold, { closed: true }));
  const disc = new Shape(); { const c = disc.p([0, 0, 0], [1, 0, 0], gold, 0.5, 0.5), P = Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * TAU; return disc.p([0, Math.cos(a) * 0.372, Math.sin(a) * 0.372], [1, 0, 0], gold, 0.5 + 0.49 * Math.cos(a), 0.5 + 0.49 * Math.sin(a)); }); for (let i = 0; i < 40; i++) disc.tri(c, P[i], P[i + 1]); }
  return { body: F.shape(body), wings: F.shape(wings), all: F.shape(S), blades: F.shape(blades), disc: F.shape(disc), side: F.painting(planeSkin()), top: F.painting(wingSkin()), air: F.painting(whirl()) };
}
// round x, and forward to where the airscrew is
const atHub = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0.592, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 0]; };

// ── the quetzal ──────────────────────────────────────────────────────────────────────
// a feather's stuff: its colour above and below, how it shimmers
const plume = (top, under, shine) => ({ r: null, c: rgb(top), m: [...rgb(under), shine * 255] });
const stuff = (top, under, shine) => ({ r: null, c: top, m: [...under, shine * 255] });
// one feather, a unit long along x and a unit wide across z, a ridge down its middle
function feather(wide, look, n = 9) {
  const S = new Shape(), id = []; for (let i = 0; i <= n; i++) { const x = i / n, w = wide(x), m = look(x); id.push([-1, -0.5, 0, 0.5, 1].map((q) => S.p([x, (1 - Math.abs(q)) * 0.016 - 0.004, q * w * 0.5], [0, 1, q * 0.42], m, x, q * 0.5 + 0.5))); }
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { S.tri(id[i][j], id[i + 1][j], id[i + 1][j + 1]); S.tri(id[i][j], id[i + 1][j + 1], id[i][j + 1]); } return S;
}
const round = (x, from = 0.74) => Math.min(1, 0.30 + x * 6) * Math.sqrt(Math.max(0, 1 - clamp((x - from) / (1 - from)) ** 2)), grade = (P) => (x) => { let i = 0; while (i < P.length - 2 && x > P[i + 1][0]) i++; return blend(P[i][1], P[i + 1][1], (x - P[i][0]) / (P[i + 1][0] - P[i][0])); };
function buildQuetzal(F) {
  // its trunk: tail end, belly, breast, neck, a round crested head
  const S = new Shape(), R = ribs([[-0.47, 0.034, 0.018, 0.018, 0.018, 2], [-0.38, 0.030, 0.056, 0.050, 0.054, 2], [-0.24, 0.016, 0.098, 0.102, 0.098, 2], [-0.06, 0.004, 0.126, 0.146, 0.128, 2.1], [0.10, 0.010, 0.132, 0.150, 0.132, 2.1], [0.21, 0.036, 0.116, 0.126, 0.114, 2], [0.29, 0.068, 0.110, 0.104, 0.098, 2], [0.37, 0.092, 0.122, 0.096, 0.097, 2], [0.44, 0.098, 0.112, 0.085, 0.088, 2], [0.50, 0.092, 0.080, 0.064, 0.066, 2], [0.535, 0.084, 0.042, 0.040, 0.040, 2]], 4);
  const back = grade([[0, '#1f8a58'], [0.35, '#1c8f5e'], [0.62, '#159a80'], [0.80, '#2b9a58'], [1, '#55a848']]), breast = grade([[0, '#e9ece2'], [0.14, '#e6e8dd'], [0.20, '#c01c28'], [0.52, '#b51a26'], [0.585, '#17937a'], [0.80, '#289a66'], [1, '#46a44e']]);
  hull(S, R, (u, v) => { const low = 1 - Math.abs(1 - 2 * v), q = soft((low - (u < 0.55 ? 0.56 : 0.40)) / 0.10), a = back(u), b = breast(u), c = a.map((x, i) => mix(x, b[i], q)), red = q * (u > 0.17 && u < 0.56 ? 1 : 0); return { of: stuff(c, c, 0.75 - 0.65 * red - (u < 0.16 ? 0.7 * q : 0)), u, v }; }, 30);
  const horn = stuff(rgb('#f0b23a'), rgb('#f0b23a'), 0), eye = stuff(rgb('#0a0a0a'), rgb('#0a0a0a'), 0), claw = stuff(rgb('#6d5a4e'), rgb('#6d5a4e'), 0);
  hull(S, ribs([[0.518, 0.084, 0.034, 0.032, 0.036, 2], [0.556, 0.080, 0.028, 0.023, 0.026, 2], [0.590, 0.068, 0.019, 0.013, 0.015, 2], [0.612, 0.050, 0.004, 0.004, 0.004, 2]], 3), () => horn, 14);
  for (const s of [1, -1]) { ball(S, [0.445, 0.118, 0.080 * s], [0.021, 0.021, 0.012], eye, 7); ball(S, [0.452, 0.126, 0.0905 * s], [0.0062, 0.0062, 0.004], stuff([255, 255, 255], [255, 255, 255], 0), 5); ball(S, [-0.20, -0.128, 0.036 * s], [0.042, 0.013, 0.012], claw, 6); }
  const K = {
    // of a wing: ten long ones on the hand, ten broad ones on the arm, and the rows that cover their roots
    hand: feather((x) => round(x, 0.80) * (1 - 0.30 * soft((x - 0.42) / 0.26)), (x) => stuff(grade([[0, '#1a9470'], [0.24, '#2a8580'], [0.55, '#3f7f8c'], [1, '#3a5a70']])(x), grade([[0, '#86a888'], [0.4, '#98a89c'], [1, '#64757a']])(x), 0.35)),
    arm: feather((x) => round(x, 0.78), (x) => stuff(grade([[0, '#159066'], [0.45, '#1a9a7c'], [0.80, '#2a8a86'], [1, '#2f5f6c']])(x), grade([[0, '#86a888'], [0.6, '#94a698'], [1, '#64757a']])(x), 0.6)),
    cover: feather((x) => round(x, 0.55), (x) => stuff(grade([[0, '#167f52'], [0.6, '#219a63'], [1, '#63bd80']])(x), rgb('#6f9a70'), 0.8), 6),
    lining: feather((x) => round(x, 0.55), (x) => stuff(rgb('#3f8a5a'), grade([[0, '#5f8f5e'], [1, '#93b584']])(x), 0.2), 6),
    // of its tail: short ones, white below, and the two long green ones that trail behind it
    tail: feather((x) => round(x, 0.86), () => plume('#22413c', '#f4f5ee', 0.15)),
    train: feather((x) => (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, x * 1.05 + 0.04) ** 0.7)) * Math.sqrt(Math.max(0, 1 - clamp((x - 0.90) / 0.10) ** 2)), (x) => stuff(grade([[0, '#1d9a62'], [0.5, '#1aa87c'], [0.8, '#2592ac'], [1, '#6272c8']])(x), grade([[0, '#23a06a'], [1, '#4d74b8']])(x), 0.8), 26),
  };
  const out = { trunk: F.shape(S) }; for (const k of Object.keys(K)) out[k] = F.shape(K[k]); return out;
}
// How a wing is held at q of its beat (0: up, a quarter: half way down, a half: down, then up again).
// Down it goes stretched out, its tips bent up by the air it presses on; up it goes folded at the
// wrist, its feathers turned edgeways, and it opens again at the top
export function beat(q, big = 1) {
  const a = q * TAU, c = Math.cos(a), s = Math.sin(a), fold = big * Math.max(0, -Math.sin(a - 0.18)) ** 1.25;
  return { lift: (7 + 41 * c * big) * RAD, hand: ((12 * s + 9 * c) * big - 46 * fold + 3) * RAD, fold, sweep: (-11 * s * big + 5 * c * big) * RAD, twist: (9 * s * big - 15 * fold) * RAD, load: s * big, slats: fold };
}
// how both wings are held t seconds into its flight: some strokes, a glide, and so on
const GLIDE = { lift: 9 * RAD, hand: 5 * RAD, fold: 0.10, sweep: 1 * RAD, twist: 1 * RAD, load: 0.30, slats: 0 };
export function flight(t) {
  const lap = 7.6, u = t % lap, on = soft(u / 0.55) * (1 - soft((u - 4.7) / 0.7)), q = (t * 1.95) % 1, b = beat(q + 0.028 * Math.sin(q * TAU)), W = {}; for (const k of Object.keys(GLIDE)) W[k] = mix(GLIDE[k], b[k], on);
  return { wing: W, on, lift: -0.045 * on * Math.sin(q * TAU), pitch: (mix(-3, 7, on) + 2.2 * on * Math.cos(q * TAU)) * RAD };
}
const AT = (() => { const o = []; for (let i = 0; i < 10; i++) o.push(['hand', i / 9]); for (let i = 0; i < 11; i++) o.push(['arm', i / 10]); return o; })();
// all the feathers of a wing held so, side 1 the right one, -1 the left: for each kind a list of what draw() takes
function feathers(w, side, into, t) {
  const f = w.fold, sl = Math.sin(w.lift), cl = Math.cos(w.lift), ss = Math.sin(w.sweep), cs = Math.cos(w.sweep);
  // the arm's own plane: out along it, back across it, and up
  const frame = (e, tw) => { const se = Math.sin(e), ce = Math.cos(e), o = [-ss * ce, se, cs * ce * side], b0 = [-cs, 0, -ss * side], n0 = cross(b0, o).map((v) => v * side), ct = Math.cos(tw), st = Math.sin(tw); return { o, b: b0.map((v, i) => v * ct + n0[i] * st), n: n0.map((v, i) => v * ct - b0[i] * st) }; };
  const A = frame(w.lift, w.twist * 0.4), H = frame(w.lift + w.hand, w.twist), go = (P, F, a, l) => { const c = Math.cos(a) * l, s = Math.sin(a) * l; return [0, 1, 2].map((i) => P[i] + F.o[i] * c + F.b[i] * s); };
  const S = [0.135, 0.090, 0.088 * side], E = go(S, A, mix(30, 58, f) * RAD, 0.25), W = go(E, A, mix(-20, -62, f) * RAD, 0.35), wa = mix(12, 74, f) * RAD, T = go(W, H, wa, 0.225);
  const put = (k, P, F, a, l, wd, { bend = 0, roll = 0, off = 0, wave = 0, phase = 0 } = {}) => {
    const c = Math.cos(a), s = Math.sin(a), d = [0, 1, 2].map((i) => F.o[i] * c + F.b[i] * s), e = [0, 1, 2].map((i) => F.b[i] * c - F.o[i] * s), cr = Math.cos(roll), sr = Math.sin(roll), z = e.map((v, i) => v * cr + F.n[i] * sr), n = F.n.map((v, i) => v * cr - e[i] * sr), v = into[k];
    v.push(d[0] * l, n[0] * l, z[0] * wd, P[0] + F.n[0] * off, d[1] * l, n[1] * l, z[1] * wd, P[1] + F.n[1] * off, d[2] * l, n[2] * l, z[2] * wd, P[2] + F.n[2] * off, bend, wave, phase, 0);
  };
  for (const [k, q] of AT) {
    if (k === 'hand') {                                        // q 0: the outermost; it points on along the hand, the last one back
      const P = [0, 1, 2].map((i) => mix(T[i], W[i], q)), a = mix(mix(15, 77, q ** 0.92), mix(80, 101, q), f) * RAD, l = 0.50 + 0.10 * Math.sin(Math.PI * (0.20 + 0.55 * q)) - 0.10 * q * q - (q === 0 ? 0.05 : 0);
      put('hand', P, H, a, l, 0.094, { bend: (0.05 + 0.24 * w.load) * mix(1, 0.6, q), roll: (-7 + 34 * w.slats) * RAD * side * -1, off: -0.004 });
    } else {                                                   // from the wrist to the elbow and on to the shoulder
      const u = q * 1.35, P = u < 1 ? [0, 1, 2].map((i) => mix(W[i], E[i], u)) : [0, 1, 2].map((i) => mix(E[i], S[i], (u - 1) * 1.5)), a = mix(mix(79, 101, q), mix(98, 106, q), f) * RAD;
      put('arm', P, u < 0.12 ? H : A, a, 0.40 - 0.06 * q, 0.108, { bend: 0.03 + 0.10 * w.load, roll: (-6 + 10 * w.slats) * RAD * side * -1, off: -0.002 });
    }
  }
  // the rows over their roots, from the front edge back; each lies on the one behind it
  const edge = (q) => (q < 0.62 ? [0, 1, 2].map((i) => mix(S[i], W[i], q / 0.62)) : [0, 1, 2].map((i) => mix(W[i], T[i], (q - 0.62) / 0.38)));
  for (let r = 0; r < 4; r++) for (let i = 0; i < 13; i++) {
    const q = (i + (r % 2) * 0.5) / 13, F = q < 0.60 ? A : H, a = q < 0.62 ? mix(mix(99, 80, q / 0.62), 102, f) : mix(mix(80, 34, (q - 0.62) / 0.38), mix(100, 84, (q - 0.62) / 0.38), f), P0 = edge(q), far = [0.0, 0.048, 0.098, 0.150][r] * (q < 0.62 ? 1 : mix(1, 0.62, (q - 0.62) / 0.38)), P = go(P0, F, a * RAD, far), l = [0.115, 0.135, 0.155, 0.20][r] * (q > 0.8 ? 0.86 : 1), k = 0.020 - r * 0.0045;
    put('cover', P, F, a * RAD, l, 0.088, { bend: -0.10, off: k }); if (r < 3) put('lining', P, F, a * RAD, l * 1.1, 0.092, { bend: 0.10, off: -k - 0.004 });
  }
  return { S, E, W, T };
}

// ── the balloon ──────────────────────────────────────────────────────────────────────
function buildBalloon(F) {
  const S = new Shape(), of = (k) => ({ r: null, c: [0, 0, 0], m: [0, 0, 0, k * 255] }), bag = of(0), wicker = of(0.2), ink = of(0.4), paper = of(0.6);
  const round = (R, m, n = 72) => skin(S, R.map(([r, y]) => Array.from({ length: n + 1 }, (_, j) => { const a = (j / n) * TAU; return [r * Math.cos(a), y, r * Math.sin(a)]; })), (u, v) => ({ of: m, u: v, v: u }), { closed: true, flip: -1 });
  // the envelope, from its crown to its mouth
  round(ribs([[0.004, 0.990], [0.150, 0.975], [0.330, 0.905], [0.480, 0.780], [0.570, 0.610], [0.594, 0.430], [0.560, 0.240], [0.470, 0.050], [0.340, -0.140], [0.215, -0.300], [0.130, -0.420], [0.104, -0.480]], 5), bag);
  round([[0.108, -0.478], [0.112, -0.520], [0.108, -0.560]], paper, 36); round([[0.030, -0.560], [0.034, -0.640], [0.014, -0.650]], ink, 14);
  for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * TAU, c = Math.cos(a), s = Math.sin(a); rodTo(S, [0.560 * c, 0.250, 0.560 * s], [0.150 * c, -0.700, 0.150 * s], 0.0042, ink, 1, 5); if (i % 2) rodTo(S, [0.150 * c, -0.700, 0.150 * s], [0.172 * c, -0.865, 0.172 * s], 0.0050, ink, 1, 5); }
  round([[0.143, -0.690], [0.162, -0.700], [0.143, -0.712]], ink, 36);
  // the basket, open above, with its rim and its bags of sand
  round([[0.168, -0.865], [0.166, -1.040], [0.150, -1.062], [0.004, -1.064]], wicker, 40); round([[0.164, -0.850], [0.184, -0.862], [0.176, -0.882]], ink, 40);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; ball(S, [0.192 * Math.cos(a), -0.935, 0.192 * Math.sin(a)], [0.024, 0.042, 0.024], paper, 7); rodTo(S, [0.186 * Math.cos(a), -0.865, 0.186 * Math.sin(a)], [0.192 * Math.cos(a), -0.900, 0.192 * Math.sin(a)], 0.004, ink, 1, 5); }
  return { all: F.shape(S) };
}

// ── ready to be asked for a picture ────────────────────────────────────────────
// w, h: the picture in pixels; unit: pixels to one of the flyer's units; t in seconds; still: nothing in it moves
export function createPlane() {
  let F = createPainter(METAL), K = F && buildPlane(F); if (!F) return null;
  return {
    size: [2.5, 1.7],
    draw(w, h, unit, pose, t, still) {
      if (F.lost()) { F.destroy(); F = createPainter(METAL); if (!F) { F = { lost: () => false, gone: true }; } else K = buildPlane(F); } if (F.gone) return null;
      F.begin(w, h, unit, { middle: [-0.16, -0.02, 0], ...pose }); F.draw(K.body, STILL, 1, { kind: 1, painting: K.side }); F.draw(K.wings, STILL, 1, { kind: 1, painting: K.top }); F.draw(K.all, STILL);
      if (still) F.draw(K.blades, atHub(0.6)); else { F.draw(K.disc, atHub(-t * 21), 1, { kind: 2, painting: K.air, over: true }); }
      return F.canvas;
    },
    destroy: () => F.destroy && F.destroy(),
  };
}
export function createQuetzal() {
  let F = createPainter(PLUMES), K = F && buildQuetzal(F); if (!F) return null;
  return {
    size: [3.3, 2.5],
    // wing: how both are held (beat()); sway: how the air plays with its tail
    draw(w, h, unit, pose, t, { wing: W, sway = 0, trail = 0 }) {
      if (F.lost()) { F.destroy(); F = createPainter(PLUMES); if (!F) { F = { lost: () => false, gone: true }; } else K = buildQuetzal(F); } if (F.gone) return null;
      const L = { hand: [], arm: [], cover: [], lining: [], tail: [], train: [] }; feathers(W, 1, L, t); feathers(W, -1, L, t);
      const T = (k, x, y, z, a, drop, l, wd, more) => { const c = Math.cos(a), s = Math.sin(a), cd = Math.cos(drop), sd = Math.sin(drop), d = [-c * cd, -sd, s * cd], z0 = [s, 0, c], n = cross(z0, d); L[k].push(d[0] * l, n[0] * l, z0[0] * wd, x, d[1] * l, n[1] * l, z0[1] * wd, y, d[2] * l, n[2] * l, z0[2] * wd, z, ...more); };
      for (let i = 0; i < 7; i++) { const q = i / 3 - 1; T('tail', -0.36, 0.030 - Math.abs(i - 3) * 0.010, q * 0.030, q * 0.20 + sway * 0.05, 0.09 + 0.03 * W.load + Math.abs(i - 3) * 0.012, 0.44 - 0.06 * q * q, 0.092, [0.04, 0, 0, 0]); }
      for (const [i, s] of [[0, 1], [1, -1]]) T('train', -0.33, 0.066 + i * 0.006, s * 0.022, s * 0.050 + sway * 0.10, 0.03, 1.34 + i * 0.07, 0.092, [0.13 + trail * 0.10, 0.050, t * 5.4 + i * 0.7, s * 0.05 + sway * 0.22]);
      for (const [i, s] of [[2, 1.6], [3, -1.6]]) T('train', -0.32, 0.070, s * 0.024, s * 0.075 + sway * 0.08, 0.05, 0.66, 0.075, [0.10, 0.030, t * 5.4 + i, s * 0.03 + sway * 0.12]);
      F.begin(w, h, unit, { middle: [-0.22, 0, 0], ...pose }); F.draw(K.trunk, STILL); for (const k of ['arm', 'hand', 'lining', 'cover', 'tail', 'train']) F.draw(K[k], L[k], L[k].length / 16, { kind: 1 });
      return F.canvas;
    },
    destroy: () => F.destroy && F.destroy(),
  };
}
export function createBalloon() {
  let F = createPainter(INKED, 0.06), K = F && buildBalloon(F); if (!F) return null;
  return {
    size: [1.5, 2.3],
    draw(w, h, unit, pose, t, fine) {
      if (F.lost()) { F.destroy(); F = createPainter(INKED, 0.06); if (!F) { F = { lost: () => false, gone: true }; } else K = buildBalloon(F); } if (F.gone) return null;
      F.begin(w, h, unit, { ...pose, fine }); F.draw(K.all, STILL); return F.canvas;
    },
    destroy: () => F.destroy && F.destroy(),
  };
}
