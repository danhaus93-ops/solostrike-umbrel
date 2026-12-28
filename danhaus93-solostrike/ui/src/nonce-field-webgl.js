// True WebGL nonce field renderer.
//
// Used by The Hunt (NonceField in-card). The renderer owns a WebGL canvas and
// draws everything via shaders.
//
// API (matches lightning-webgl.js for consistency):
//
//   step(dt, hashTHS, opts)          — render one frame
//             hashTHS = current hashrate in TH/s
//             opts = { enabled }
//   triggerStrike(opts)              — block-found event
//   resize()                         — re-measure canvas
//   destroy()                        — free GL resources
//   failed                           — true if init failed (caller falls back)
//
// ─── PARTICLE STREAM ─────────────────────────────────────────────────────
// 12 horizontal lanes of analytic point particles flowing L→R. Density
// scales with hashrate. Block-found triggers an 8-direction golden burst.

const VS_QUAD = `
attribute vec2 a;
varying vec2 uv;
void main() {
  uv = a * 0.5 + 0.5;
  gl_Position = vec4(a, 0.0, 1.0);
}
`;

// ─── Hunt mode: Beveled Blocks (rev61) ───────────────────────────────────
//
// 2D grid of beveled rounded blocks in Bitcoin orange. Active cells pulse
// at frequencies seeded by their grid ID; pulse threshold scales with hash-
// rate so higher hashrate = more cells lit at once. Block-found events
// show as a radial wave that lights the whole grid briefly.
//
// Replaced the rev55-rev60 Particle Stream shader (the "tron-grid" lanes
// look) per user pick after evaluating 4 block-style variants. Beveled is
// the most tactile / "this is mining" reading.
const FS_STREAM = `
precision highp float;
varying vec2 uv;
uniform float uT;
uniform float uHashTHS;
uniform vec3 uBtcBg;
uniform vec3 uBtcDim;
uniform vec3 uBtcMid;
uniform vec3 uBtcDark;
uniform vec3 uBtcLight;
uniform vec3 uAltDim;       // holidays: a second colour for some of the blocks
uniform vec3 uAltMid;
uniform vec3 uAltDark;
uniform vec3 uAltLight;
uniform float uAltShare;    // the share of blocks in it; 0 = none
uniform float uStrike;
uniform float uStrikeGold;
uniform float uEnabled;
uniform vec2  uRes;
uniform vec2  uGrid;        // (cols, rows)
uniform float uBright;      // 0..1
uniform float uShowScan;    // 0 or 1
uniform float uShowVig;     // 0 or 1

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float cellAct(vec2 cId, float t, float hr) {
  float seed = hash(cId);
  float freq = 0.4 + hr * 0.03 + seed * 1.5;
  float pulse = sin(t * freq + seed * 6.28) * 0.5 + 0.5;
  float thresh = clamp(0.55 - hr * 0.004, 0.15, 0.75);
  return smoothstep(thresh, thresh + 0.08, pulse);
}

void main() {
  vec2 p = uv;
  vec2 cId = floor(p * uGrid);
  vec2 cuv = fract(p * uGrid);

  // v1.11.47: theme-driven palette (was hardcoded Bitcoin #FB940D). Holidays:
  // some blocks take a second colour; with none, every block is the first.
  float alt = step(1.0 - uAltShare, hash(cId + vec2(17.31, 5.17)));
  vec3 BTC_BG    = uBtcBg;
  vec3 BTC_DIM   = mix(uBtcDim, uAltDim, alt);
  vec3 BTC_MID   = mix(uBtcMid, uAltMid, alt);
  vec3 BTC_DARK  = mix(uBtcDark, uAltDark, alt);
  vec3 BTC_LIGHT = mix(uBtcLight, uAltLight, alt);
  float a = cellAct(cId, uT, uHashTHS) * uEnabled;

  // Block-found wave: forward strike pulses the whole grid radially
  if (uStrike > 0.01) {
    float sR = (1.0 - uStrike) * 1.4;
    float sD = distance(p, vec2(0.5));
    float wave = exp(-pow((sD - sR) * 8.0, 2.0));
    a = max(a, wave * uStrike * mix(1.0, 1.4, uStrikeGold));
  }

  // Scan sweep highlight
  if (uShowScan > 0.5) {
    float sx = mod(uT * 0.3, 1.0);
    a = max(a, exp(-pow((p.x - sx) * 15.0, 2.0)) * 0.3 * uEnabled);
  }

  // Block bounds with gap
  vec2 d = abs(cuv - 0.5);
  float gap = 0.08;
  float dInside = max(d.x, d.y);
  float inBlock = step(dInside, 0.5 - gap);

  // Bevel: top-left bright, bottom-right dark
  vec2 bevD = (cuv - 0.5);
  float bevel = (bevD.x + bevD.y) * 4.0;

  // Base fill: dim block + active mix
  vec3 col = BTC_BG;
  vec3 fillBase = mix(BTC_DIM * 0.4, BTC_MID * uBright, a);
  vec3 fillBeveled = fillBase;
  fillBeveled += BTC_LIGHT * (1.0 - smoothstep(-1.0, 0.5, bevel)) * 0.18 * (a * 0.6 + 0.4);
  fillBeveled -= BTC_DARK  * smoothstep(0.5, 1.0, bevel) * 0.4 * (a * 0.6 + 0.4);
  col = mix(col, fillBeveled, inBlock);

  // Inner edge highlight on top + left
  if (cuv.x < 0.06 + gap || cuv.y < 0.06 + gap) {
    col += BTC_LIGHT * inBlock * (a * 0.6 + 0.3) * 0.25;
  }

  // Gold strike overlay (extra warmth on block-found events)
  if (uStrike > 0.01 && uStrikeGold > 0.5) {
    col += vec3(0.5, 0.40, 0.15) * uStrike * uStrike * 0.20;
  }

  if (uShowVig > 0.5) col *= 1.0 - smoothstep(0.6, 1.05, length(p - 0.5) * 1.4) * 0.7;

  // v1.8.5-rev70e: alpha=inBlock so block pixels are opaque and gap pixels
  // are transparent (card shows through gaps in the nonce field).
  gl_FragColor = vec4(col, inBlock);
}
`;

export function createNonceFieldWebGL(canvas, options) {
  // v1.11.47: theme palette state. Defaults reproduce deployed Classic.
  let currentNonce = (options && options.theme && options.theme.nonce) || {
    bg:    [0.022, 0.018, 0.012],
    dim:   [0.140, 0.085, 0.022],
    mid:   [0.984, 0.580, 0.051],
    dark:  [0.480, 0.260, 0.030],
    light: [1.000, 0.820, 0.420],
  };

  const opts = options || {};

  const gl = canvas.getContext('webgl', {
    antialias: false,
    // v1.8.5-rev70e: alpha:true so card shows through gap pixels in
    // hunt mode (fragment shader outputs alpha=inBlock; gaps = 0).
    alpha: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
    // it runs continuously, so power efficiency wins
    powerPreference: 'low-power',
  });

  // v1.11.31: surface WebGL context loss. iOS Safari (and some Android
  // Chrome) reclaim GPU memory under pressure — without listeners the
  // canvas silently goes black. For now we warn so users can reload.
  // Full re-init handler is future work.
  try {
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      console.warn("[WebGL] context lost — reload page to recover");
    }, false);
    canvas.addEventListener("webglcontextrestored", () => {
      console.warn("[WebGL] context restored — reload recommended");
    }, false);
  } catch (_) { /* listener support absent */ }

  if (!gl) return { failed: true };

  function compile(src, type) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      // eslint-disable-next-line no-console
      console.warn('[nonce-field-webgl] shader compile failed:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }
  const vs = compile(VS_QUAD, gl.VERTEX_SHADER);
  const fs = compile(FS_STREAM, gl.FRAGMENT_SHADER);
  if (!vs || !fs) return { failed: true };

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    // eslint-disable-next-line no-console
    console.warn('[nonce-field-webgl] program link failed:', gl.getProgramInfoLog(prog));
    return { failed: true };
  }

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  // Cache uniform locations
  const uT = gl.getUniformLocation(prog, 'uT');
  const uRes = gl.getUniformLocation(prog, 'uRes');
  const uHashTHS = gl.getUniformLocation(prog, 'uHashTHS');
  const uStrike = gl.getUniformLocation(prog, 'uStrike');
  const uStrikeGold = gl.getUniformLocation(prog, 'uStrikeGold');
  const uEnabled = gl.getUniformLocation(prog, 'uEnabled');
  // rev61: Beveled Blocks shader uniforms
  const uGrid = gl.getUniformLocation(prog, 'uGrid');
  const uBright = gl.getUniformLocation(prog, 'uBright');
  const uShowScan = gl.getUniformLocation(prog, 'uShowScan');
  const uShowVig = gl.getUniformLocation(prog, 'uShowVig');
  // v1.11.47: theme palette uniform locations
  const uBtcBg    = gl.getUniformLocation(prog, 'uBtcBg');
  const uBtcDim   = gl.getUniformLocation(prog, 'uBtcDim');
  const uBtcMid   = gl.getUniformLocation(prog, 'uBtcMid');
  const uBtcDark  = gl.getUniformLocation(prog, 'uBtcDark');
  const uBtcLight = gl.getUniformLocation(prog, 'uBtcLight');
  const uAltDim   = gl.getUniformLocation(prog, 'uAltDim');
  const uAltMid   = gl.getUniformLocation(prog, 'uAltMid');
  const uAltDark  = gl.getUniformLocation(prog, 'uAltDark');
  const uAltLight = gl.getUniformLocation(prog, 'uAltLight');
  const uAltShare = gl.getUniformLocation(prog, 'uAltShare');
  const aLoc = gl.getAttribLocation(prog, 'a');

  // Internal state
  let timeAccum = 0;
  let strike = 0;
  let strikeGold = 0;
  let enabled = 1;

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.floor(r.width * dpr));
    const H = Math.max(1, Math.floor(r.height * dpr));
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
  }
  resize();

  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(resize);
    ro.observe(canvas);
  }

  function step(dt, hashTHS, stepOpts) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(aLoc);
    gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);

    timeAccum += dt;
    const targetEnabled = (stepOpts && stepOpts.enabled === false) ? 0 : 1;
    const lerpRate = Math.min(1, dt * 4);
    enabled += (targetEnabled - enabled) * lerpRate;
    const decayRate = strikeGold > 0.5 ? (1 / 1.5) : (1 / 0.7);
    strike = Math.max(0, strike - dt * decayRate);
    if (strike <= 0) strikeGold = 0;

    gl.uniform1f(uT, timeAccum);
    gl.uniform1f(uHashTHS, Math.max(0, hashTHS || 0));
    gl.uniform1f(uStrike, strike);
    gl.uniform1f(uStrikeGold, strikeGold);
    gl.uniform1f(uEnabled, enabled);
    gl.uniform2f(uRes, canvas.width, canvas.height);
    // rev61: Beveled Blocks grid + post-processing uniforms.
    // Block size 72 → 72 cols. Rows derived from aspect so cells stay
    // roughly square-ish (the user picked 72/100%/scan+vig in preview).
    const aspect = canvas.width / Math.max(1, canvas.height);
    const cols = 72;
    const rows = Math.max(3, Math.round(cols / aspect / 2.5));
    gl.uniform2f(uGrid, cols, rows);
    gl.uniform1f(uBright, 1.0);
    gl.uniform1f(uShowScan, 1.0);
    gl.uniform1f(uShowVig, 1.0);
    // v1.11.47: theme palette per-frame
    gl.uniform3fv(uBtcBg,    currentNonce.bg);
    gl.uniform3fv(uBtcDim,   currentNonce.dim);
    gl.uniform3fv(uBtcMid,   currentNonce.mid);
    gl.uniform3fv(uBtcDark,  currentNonce.dark);
    gl.uniform3fv(uBtcLight, currentNonce.light);
    const alt = currentNonce.alt;
    gl.uniform3fv(uAltDim,   alt ? alt.dim : currentNonce.dim);
    gl.uniform3fv(uAltMid,   alt ? alt.mid : currentNonce.mid);
    gl.uniform3fv(uAltDark,  alt ? alt.dark : currentNonce.dark);
    gl.uniform3fv(uAltLight, alt ? alt.light : currentNonce.light);
    gl.uniform1f(uAltShare,  alt ? alt.share : 0);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function triggerStrike(strikeOpts) {
    strike = strikeOpts && strikeOpts.power != null ? 0.55 + 0.45 * strikeOpts.power : 1;      // 3.9.54: a share, by how good it is
    strikeGold = (strikeOpts && (strikeOpts.gold || strikeOpts.isBlock)) ? 1 : 0;
  }

  function destroy() {
    if (ro) { try { ro.disconnect(); } catch (_) {} ro = null; }
    try {
      gl.deleteBuffer(quad);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    } catch (_) {}
    const lc = gl.getExtension('WEBGL_lose_context');
    if (lc) { try { lc.loseContext(); } catch (_) {} }
  }

  // v1.11.47: live theme palette update
  function setTheme(newTheme) {
    if (newTheme && newTheme.nonce) {
      currentNonce = { ...currentNonce, alt: null, ...newTheme.nonce };
    }
  }

  return { failed: false, step, triggerStrike, resize, destroy, setTheme };
}
