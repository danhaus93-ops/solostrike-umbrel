// A small workshop for real 3D things on Pulse's deck (press.js): shapes put together from
// boxes with worn edges, turned rounds and plates, and one shader that makes them look like
// enamel, brass, steel, paper or lit glass. It draws what the deck's camera sees (CoilDeck.js:
// `at` there and the vertex shader here are the same sum), so a finger, the zoom and the lights
// drawn on top all fit.
const TAU = Math.PI * 2;

// ── shapes ───────────────────────────────────────────────────────────────────────────
// a material: colour, how metallic, how rough, how much it lights up, 1: painted (uv; 1.1 to 1.4: brighter than its painting), 2: a belt
// r: the piece of the painting it shows [u0, v0, u1, v1]
export const mat = (hex, metal = 0, rough = 0.5, glow = 0, tex = 0, r = null) => ({ r, c: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), m: [metal * 255, rough * 255, glow * 255, tex * 100] });
export class Shape {
  constructor(fine = 1) { this.v = []; this.i = []; this.t = null; this.fine = fine; }                     // v: [x y z  nx ny nz  u v  r g b  m m m m]
  // what follows is put down turned and moved: a function from [point, isNormal]
  with(f, make) { const was = this.t; this.t = was ? (p, n) => was(f(p, n), n) : f; make(this); this.t = was; return this; }
  p(P, N, m, u = 0, v = 0) { const a = this.t ? this.t(P, false) : P, n = this.t ? this.t(N, true) : N, l = Math.hypot(n[0], n[1], n[2]) || 1; if (m.r) { u = m.r[0] + u * (m.r[2] - m.r[0]); v = m.r[1] + v * (m.r[3] - m.r[1]); } this.v.push([a[0], a[1], a[2], n[0] / l, n[1] / l, n[2] / l, u, v, ...m.c, ...m.m]); return this.v.length - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  // a flat piece with these corners, its uv the unit square's
  quad(P, N, m, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) { const q = P.map((p, i) => this.p(p, N, m, uv[i][0], uv[i][1])); this.tri(q[0], q[1], q[2]); this.tri(q[0], q[2], q[3]); return this; }
  // a box, its middle at x, y (its foot), z; e: how far its edges are worn, which is what catches the light. tex: a painting for its top and/or front
  box(x, y, z, w, h, d, m, e = 0.012, { top = null, front = null, ends = null } = {}) {
    const X = w / 2, Y = h / 2, Z = d / 2, cy = y + Y; e = Math.min(e, X * 0.8, Y * 0.8, Z * 0.8);
    const at = (a, b, c) => [x + a, cy + b, z + c], ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], S = [X, Y, Z];
    for (let k = 0; k < 3; k++) for (const s of [1, -1]) {
      const a = (k + 1) % 3, b = (k + 2) % 3, N = ax[k].map((q) => q * s), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const o = [0, 0, 0]; o[k] = s * S[k]; o[a] = p * (S[a] - e); o[b] = q * (S[b] - e); return at(...o); });
      let mm = m, uv; if (k === 1 && s > 0 && top) { mm = top; uv = [[0, 0], [0, 1], [1, 1], [1, 0]].map(([u, v]) => [v, u]); const Q = [[-X + e, Z - e], [X - e, Z - e], [X - e, -Z + e], [-X + e, -Z + e]].map(([p, q]) => at(p, Y, q)); this.quad(Q, N, mm, [[0, 1], [1, 1], [1, 0], [0, 0]]); continue; }
      if (k === 2 && front) { const Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => at(p * s * (X - e), q * (Y - e), s * Z)); this.quad(Q, N, front, [[0, 1], [1, 1], [1, 0], [0, 0]]); continue; }
      if (k === 0 && ends) { const Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => at(s * X, q * (Y - e), -p * s * (Z - e))); this.quad(Q, N, ends, [[0, 1], [1, 1], [1, 0], [0, 0]]); continue; }
      this.quad(P, N, mm, uv);
    }
    // its twelve edges
    for (let k = 0; k < 3; k++) { const a = (k + 1) % 3, b = (k + 2) % 3; for (const s of [1, -1]) for (const t of [1, -1]) { const N = [0, 0, 0]; N[a] = s; N[b] = t; const q = (l, i) => { const o = [0, 0, 0]; o[k] = l * (S[k] - e); o[a] = s * (S[a] - (i ? e : 0)); o[b] = t * (S[b] - (i ? 0 : e)); return at(...o); }; this.quad([q(-1, 0), q(1, 0), q(1, 1), q(-1, 1)], N, m); } }
    return this;
  }
  // a round thing turned on a lathe: [radius, height] from its foot up, about the upright
  // through x, z; where its outline bends gently it is smooth, where it bends sharply it has an edge
  turned(x, y, z, P, m, n = 20, wrap = 0, swap = false) {
    if (this.fine < 1) n = Math.max(6, Math.round(n * this.fine));
    const seg = []; for (let k = 0; k < P.length - 1; k++) { const ny = P[k][0] - P[k + 1][0], nr = P[k + 1][1] - P[k][1], l = Math.hypot(ny, nr); seg.push(l < 1e-6 ? null : [nr / l, ny / l]); }
    const soft = (k, o) => { const a = seg[k], b = seg[o]; return b && a[0] * b[0] + a[1] * b[1] > 0.62 ? [a[0] + b[0], a[1] + b[1]] : a; };
    for (let k = 0; k < P.length - 1; k++) {
      if (!seg[k]) continue; const [r0, h0] = P[k], [r1, h1] = P[k + 1], A = soft(k, k - 1), B = soft(k, k + 1), mm = Array.isArray(m) ? m[k] || m[m.length - 1] : m, row = [];
      for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), w = (i / n) * (wrap || 1); row.push([this.p([x + c * r0, y + h0, z + s * r0], [c * A[0], A[1], s * A[0]], mm, swap ? 1 : w, swap ? w : 1), this.p([x + c * r1, y + h1, z + s * r1], [c * B[0], B[1], s * B[0]], mm, swap ? 0 : w, swap ? w : 0)]); }
      for (let i = 0; i < n; i++) { this.tri(row[i][0], row[i][1], row[i + 1][1]); this.tri(row[i][0], row[i + 1][1], row[i + 1][0]); }
    }
    return this;
  }
  // a rod or roller of radius r along x, from x0 to x1; hollow ends are closed with discs
  rod(x0, x1, y, z, r, m, n = 20, { cap = m, e = 0.01, wrap = 0 } = {}) {
    const l = x1 - x0; e = Math.min(e, r * 0.5, l * 0.3);
    return this.with((p) => p, () => this.with(([a, b, c], nn) => (nn ? [b, -a, c] : [x0 + b, y - a, z + c]), () => this.turned(0, 0, 0, [[0, 0], [r - e, 0], [r, e], [r, l - e], [r - e, l], [0, l]], [cap, cap, m, cap, cap], n, wrap, true)));
  }
  // a plate of the outline P ([z, y], counted round), from x0 to x1, its edges worn by e
  plate(x0, x1, P, m, e = 0.012, rim = m) {
    const n = P.length, w = this.wind(P), E = P.map((q, i) => { const o = P[(i + 1) % n], l = Math.hypot(o[0] - q[0], o[1] - q[1]) || 1; return [(-(o[0] - q[0]) / l) * w, ((o[1] - q[1]) / l) * w]; }), soft = (i, j) => { const a = E[i], b = E[(j + n) % n], k = a[0] * b[0] + a[1] * b[1] > 0.7 ? [a[0] + b[0], a[1] + b[1]] : a, l = Math.hypot(k[0], k[1]); return [0, k[0] / l, k[1] / l]; }, worn = (s, N) => [s * 0.7, N[1] * 0.7, N[2] * 0.7];
    const cz = P.reduce((s, q) => s + q[0], 0) / n, cy = P.reduce((s, q) => s + q[1], 0) / n, inn = P.map(([z, y]) => { const l = Math.hypot(z - cz, y - cy); return [z + ((cz - z) / l) * e, y + ((cy - y) / l) * e]; });
    for (const [x, xe, s] of [[x1, x1 - e, 1], [x0, x0 + e, -1]]) {
      const c = this.p([x, cy, cz], [s, 0, 0], m), q = inn.map(([z, y]) => this.p([x, y, z], [s, 0, 0], m)); for (let i = 0; i < n; i++) this.tri(c, q[i], q[(i + 1) % n]);
      for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], A = inn[i], B = inn[(i + 1) % n], Na = worn(s, soft(i, i - 1)), Nb = worn(s, soft(i, i + 1)), k = [[[x, A[1], A[0]], Na], [[x, B[1], B[0]], Nb], [[xe, b[1], b[0]], Nb], [[xe, a[1], a[0]], Na]].map(([v, N]) => this.p(v, N, rim)); this.tri(k[0], k[1], k[2]); this.tri(k[0], k[2], k[3]); }
    }
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], A = soft(i, i - 1), B = soft(i, i + 1), q = [[x0 + e, a, A], [x1 - e, a, A], [x1 - e, b, B], [x0 + e, b, B]].map(([x, k, N]) => this.p([x, k[1], k[0]], N, rim)); this.tri(q[0], q[1], q[2]); this.tri(q[0], q[2], q[3]); }
    return this;
  }
  wind(P) { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s > 0 ? 1 : -1; }
  // a band of paper that follows the line P of [z, y], w wide, its uv along it. One sheet, seen from both sides: draw it with `two`
  web(P, w, m, per = 1) { let l = 0; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), N = [0, (b[0] - a[0]) / d, -(b[1] - a[1]) / d]; this.quad([[-w / 2, a[1], a[0]], [w / 2, a[1], a[0]], [w / 2, b[1], b[0]], [-w / 2, b[1], b[0]]], N, m, [[0, l / per], [1, l / per], [1, (l + d) / per], [0, (l + d) / per]]); l += d; } return this; }
  build(gl) {
    const n = this.v.length, buf = new ArrayBuffer(n * 40), f = new Float32Array(buf), b = new Uint8Array(buf); this.v.forEach((q, i) => { for (let k = 0; k < 8; k++) f[i * 10 + k] = q[k]; for (let k = 0; k < 3; k++) b[i * 40 + 32 + k] = q[8 + k]; b[i * 40 + 35] = 255; for (let k = 0; k < 4; k++) b[i * 40 + 36 + k] = q[11 + k]; });
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW); const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(this.i), gl.STATIC_DRAW); return { vb, ib, n: this.i.length, verts: n };
  }
}
// ways to put a piece down
export const turnX = (a, y0 = 0, z0 = 0) => { const c = Math.cos(a), s = Math.sin(a); return ([x, y, z], n) => (n ? [x, y * c - z * s, y * s + z * c] : [x, y0 + (y - y0) * c - (z - z0) * s, z0 + (y - y0) * s + (z - z0) * c]); };
export const turnY = (a, x0 = 0, z0 = 0) => { const c = Math.cos(a), s = Math.sin(a); return ([x, y, z], n) => (n ? [x * c + z * s, y, -x * s + z * c] : [x0 + (x - x0) * c + (z - z0) * s, y, z0 - (x - x0) * s + (z - z0) * c]); };
export const turnZ = (a, x0 = 0, y0 = 0) => { const c = Math.cos(a), s = Math.sin(a); return ([x, y, z], n) => (n ? [x * c - y * s, x * s + y * c, z] : [x0 + (x - x0) * c - (y - y0) * s, y0 + (x - x0) * s + (y - y0) * c, z]); };
export const shift = (dx, dy, dz) => ([x, y, z], n) => (n ? [x, y, z] : [x + dx, y + dy, z + dz]);

// ── the shader ───────────────────────────────────────────────────────────────────────
const VERT = `
attribute vec3 aP, aN; attribute vec2 aT; attribute vec4 aC, aM;
attribute vec4 iPut, iTurn, iMove, iShape;                 // one of each for every thing drawn: where and how large; which way, how lit, how far rolled; its part's shift and turn; how it is drawn out, and about which axis it turns
uniform vec4 uCam, uView; uniform vec2 uSize; uniform float uDeep;
varying vec3 vN, vW; varying vec2 vT; varying vec4 vC, vM; varying vec2 vI;
vec3 spun(vec3 v) { float c = cos(iMove.w), s = sin(iMove.w); return iShape.w < 0.5 ? vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c) : vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }
vec3 faced(vec3 v) { return vec3(v.x * iTurn.y + v.z * iTurn.x, v.y, v.z * iTurn.y - v.x * iTurn.x); }
void main() {
  vec3 p = faced(spun(aP) * iShape.xyz + iMove.xyz) * iPut.w + iPut.xyz, n = faced(spun(aN) / iShape.xyz);
  float X = p.x * uCam.x - p.z * uCam.y, Z = p.x * uCam.y + p.z * uCam.x;
  vec2 s = vec2(uView.y + X * uView.x, uView.z + (Z * uCam.z - p.y * uCam.w) * uView.x);
  gl_Position = vec4(s.x / uSize.x * 2.0 - 1.0, 1.0 - s.y / uSize.y * 2.0, -(Z * uCam.w + p.y * uCam.z) * uDeep, 1.0);
  vec3 m = vec3(n.x * uCam.x - n.z * uCam.y, n.y, n.x * uCam.y + n.z * uCam.x);
  vN = vec3(m.x, m.y * uCam.w - m.z * uCam.z, m.y * uCam.z + m.z * uCam.w); vW = vec3(X, p.y, Z); vT = aT; vC = aC; vM = aM; vI = iTurn.zw;
}`;
const FRAG = `
precision highp float;
varying vec3 vN, vW; varying vec2 vT; varying vec4 vC, vM; varying vec2 vI; uniform sampler2D uTex; uniform vec3 uLamp; uniform float uTwo;
// what shines in the metal: a workshop with a big window high on the left, a strip light on the right, a green floor
vec3 room(vec3 r, float g) {
  float b = 0.05 + g * 0.55; vec3 c = mix(vec3(0.020, 0.050, 0.036), vec3(0.20, 0.25, 0.22), smoothstep(-0.7, 0.9, r.y));
  float w = smoothstep(0.36 + b, 0.36 - b * 0.7, abs(r.x + 0.42)) * smoothstep(0.27 + b, 0.27 - b * 0.7, abs(r.y - 0.60)); float bars = 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.03 + b * 0.5, abs(r.x + 0.42))) * (1.0 - g);
  float s = smoothstep(0.07 + b * 0.8, 0.07 - b * 0.3, abs(r.x - 0.74)) * smoothstep(0.75 + b, 0.75 - b, abs(r.y - 0.1));
  return c + w * bars * vec3(2.7, 2.62, 2.35) * (1.0 - g * 0.45) + s * vec3(0.62, 0.86, 0.74) + exp(-pow((r.y + 0.12) * (6.0 - 4.0 * g), 2.0)) * vec3(0.10, 0.14, 0.11);
}
void main() {
  vec3 N = normalize(vN); if (uTwo > 0.5 && N.z < 0.0) N = -N; float kind = vM.w * 2.55; vec3 base = vC.rgb; float al = 1.0;
  if (kind > 0.5 && kind < 1.5) { vec4 t = texture2D(uTex, vec2(vT.x, vT.y + vI.y)); base = min(t.rgb * (1.0 + max(0.0, kind - 1.02)), 1.0); al = t.a; }
  else if (kind > 1.5) base *= 0.62 + 0.38 * smoothstep(0.10, 0.18, abs(fract(vT.x * 9.0 - vI.y) - 0.5));
  base *= base;
  float metal = vM.x, g = vM.y; vec3 V = vec3(0.0, 0.0, 1.0), L = normalize(vec3(-0.46, 0.66, 0.60)), R = 2.0 * N.z * N - V;
  R = normalize(R * 1.9 + vec3(vW.x * 0.55, vW.y * 0.7 - vW.z * 0.30, 0.0));              // the room has walls: what a flat side mirrors changes along it
  float d = max(dot(N, L), 0.0), up = N.y * 0.5 + 0.5; vec3 body = base * (mix(vec3(0.10, 0.15, 0.12), vec3(0.50, 0.56, 0.50), up) * 0.62 + d * vec3(1.22, 1.18, 1.06));
  vec3 f0 = mix(vec3(0.045), base, metal), F = f0 + (1.0 - f0) * pow(1.0 - clamp(N.z, 0.0, 1.0), 5.0) * (1.0 - g) * 0.7;
  float sp = pow(max(dot(N, normalize(L + V)), 0.0), mix(240.0, 9.0, g)) * mix(2.6, 0.22, g);
  vec3 c = body * (1.0 - metal) + room(R, g) * F * (metal > 0.5 ? 1.15 : 1.0) + sp * F * 1.6;
  c = mix(c, uLamp * (0.55 + 0.75 * N.z) + room(R, g) * F, vM.z * vI.x);
  c *= 0.74 + 0.26 * smoothstep(-0.02, 0.10, vW.y - floor(vW.y / 100.0) * 100.0);
  float top = max(c.r, max(c.g, c.b)); c *= (1.0 - exp(-1.35 * top)) / max(top, 0.001) * 1.12;             // bright, but gold stays gold
  gl_FragColor = vec4(sqrt(c), 1.0) * al;
}`;
// a soft dark patch under a thing
const SHADOW = `precision mediump float; varying vec3 vN, vW; varying vec2 vT; varying vec4 vC, vM; varying vec2 vI; void main() { vec2 q = abs(vT * 2.0 - 1.0); float d = length(max(q - 0.42, 0.0)) / 0.58; gl_FragColor = vec4(0.0, 0.0, 0.0, vI.x * pow(max(1.0 - d, 0.0), 1.7)); }`;

export function createForge() {
  const canvas = document.createElement('canvas'), want = { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' }, gl2 = canvas.getContext('webgl2', want), gl = gl2 || canvas.getContext('webgl', want);
  const many = gl && !gl2 ? gl.getExtension('ANGLE_instanced_arrays') : null; if (!gl || (!gl2 && !many)) return null;
  const each = (i) => (gl2 ? gl.vertexAttribDivisor(i, 1) : many.vertexAttribDivisorANGLE(i, 1)), go = (n, k) => (gl2 ? gl.drawElementsInstanced(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0, k) : many.drawElementsInstancedANGLE(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0, k));
  const NAMES = ['aP', 'aN', 'aT', 'aC', 'aM', 'iPut', 'iTurn', 'iMove', 'iShape'], make = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const k = gl.createShader(t); gl.shaderSource(k, s); gl.compileShader(k); if (!gl.getShaderParameter(k, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(k) || 'shader'); gl.attachShader(p, k); } NAMES.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link'); const U = {}; for (const n of ['uCam', 'uView', 'uSize', 'uDeep', 'uTex', 'uLamp', 'uTwo']) U[n] = gl.getUniformLocation(p, n); return { p, U }; };
  let main, dark; try { main = make(VERT, FRAG); dark = make(VERT, SHADOW); } catch (e) { return null; }
  let cam = null, heap = new Map(), room = new Float32Array(16 * 64); const cells = gl.createBuffer(), white = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, white); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  return {
    canvas, gl,
    lost: () => gl.isContextLost(),
    painting(cv, repeat = false) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w); const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; },
    shape: (s) => s.build(gl),
    // a new picture, seen as the deck E sees it
    begin(E) {
      const w = Math.floor(E.W * E.D), h = Math.floor(E.H * E.D); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } const o = E.at(0, 0, 0);
      cam = { cam: [E.cs.c, E.cs.s, E.cs.p, E.cs.h], view: [E.unit(), o.x, o.y], W: E.W, H: E.H, deep: 0.5 / (E.rim + 3 + E.floors[0].y) }; heap = new Map(); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    },
    // one more of shape s at x, y, z; turn: the way its front faces on the floor; spin: its part's own turn, about x, or y where up
    draw(s, { x = 0, y = 0, z = 0, scale = 1, turn = Math.PI / 2, spin = 0, up = false, move = [0, 0, 0], stretch = [1, 1, 1], glow = 0, roll = 0, painting = null, lamp = null, two = false }) {
      let l = heap.get(s); if (!l) heap.set(s, (l = { painting, lamp, two, v: [] })); l.v.push(x, y, z, scale, Math.cos(turn), Math.sin(turn), glow, roll, move[0], move[1], move[2], spin, stretch[0], stretch[1], stretch[2], up ? 1 : 0);
    },
    // what was asked for since the last time, as few strokes as there are kinds of it
    flush(shadow = false) {
      const P = shadow ? dark : main, U = P.U; gl.useProgram(P.p); gl.uniform4f(U.uCam, ...cam.cam); gl.uniform4f(U.uView, ...cam.view, 0); gl.uniform2f(U.uSize, cam.W, cam.H); gl.uniform1f(U.uDeep, cam.deep); gl.activeTexture(gl.TEXTURE0); if (!shadow) gl.uniform1i(U.uTex, 0);
      if (shadow) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); }
      for (const [s, l] of heap) {
        gl.bindBuffer(gl.ARRAY_BUFFER, s.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.ib); for (const [i, n, t, q, o] of [[0, 3, gl.FLOAT, false, 0], [1, 3, gl.FLOAT, false, 12], [2, 2, gl.FLOAT, false, 24], [3, 4, gl.UNSIGNED_BYTE, true, 32], [4, 4, gl.UNSIGNED_BYTE, true, 36]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, q, 40, o); }
        if (room.length < l.v.length) room = new Float32Array(l.v.length * 2); room.set(l.v); gl.bindBuffer(gl.ARRAY_BUFFER, cells); gl.bufferData(gl.ARRAY_BUFFER, room.subarray(0, l.v.length), gl.DYNAMIC_DRAW); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(5 + i); gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, 64, i * 16); each(5 + i); }
        if (!shadow) { gl.bindTexture(gl.TEXTURE_2D, l.painting || white); gl.uniform3f(U.uLamp, ...(l.lamp || [0.55, 1.5, 0.95])); gl.uniform1f(U.uTwo, l.two ? 1 : 0); }
        go(s.n, l.v.length / 16);
      }
      if (shadow) { gl.disable(gl.BLEND); gl.depthMask(true); } heap = new Map();
    },
    destroy() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); },
  };
}
