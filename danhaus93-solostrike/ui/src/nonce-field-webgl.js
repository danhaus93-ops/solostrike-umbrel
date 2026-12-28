// The Nonce Field on the Hunt card, drawn by the graphics card.
//
// All the nonces a block header can have lie in it, from the top left to the bottom right, in 4,096 blocks of a
// million each (hunt-shares.js). A block is lit where a share was found, the better the share the brighter and the longer,
// and a wave goes out from there when it lands. The bright line that runs over the rows is the miners at work; in truth
// they go through all of it thousands of times a second. Until 3.9.55 the blocks lit up by chance. Gavin: "Everything
// needs to be accurate, real and functional!"
//
// API (matches lightning-webgl.js for consistency):
//
//   step(dt, { field: [cols, rows], map, pace })  render one frame. map: cols × rows points of four bytes (lightMap), or null
//                                    when nothing in it has changed; pace: the line's passes in a second, 0 for no line
//   strike({ x, y, power, gold })    a share that lands: where, 0 to 1 from the top left, and how good it is
//   setTheme(theme)                  other colors
//   resize(), destroy(), failed      as there
const VS = 'attribute vec2 a;varying vec2 uv;void main(){uv=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}';
const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 uv;
uniform vec2 uRes, uGrid;
uniform sampler2D uMap;
uniform float uLine, uShare, uDay;
uniform vec4 uWave[4];
uniform float uWaveGold[4];
uniform vec3 uBg, uDim, uMid, uDark, uLight, uDim2, uMid2, uDark2, uLight2;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 p = uv * uGrid, cell = floor(p), c = fract(p) - .5, wide = uRes / uGrid;
  vec4 on = texture2D(uMap, (cell + .5) / uGrid), round = texture2D(uMap, uv);
  // a holiday look has two colors
  float two = step(1. - uShare, hash(cell + vec2(17.31, 5.17)));
  vec3 dim = mix(uDim, uDim2, two), mid = mix(uMid, uMid2, two), dark = mix(uDark, uDark2, two), light = mix(uLight, uLight2, two);
  float a = on.r, gold = on.g; vec3 GOLD = mix(vec3(1., .80, .30), vec3(.86, .40, .02), uDay);      // on a light card (Paper) gold is a dark one, and what is not lit is light
  // the line: how many rows it is past this block, row after row, left to right
  float line = 0.;
  if (uLine >= 0.) { float past = uLine * (uGrid.y + 5.) - (cell.y + (cell.x + .5) / uGrid.x); if (past > 0.) line = exp(-past * .95) * .34; }
  // the waves of the shares that have just landed
  float wave = 0., waveGold = 0.;
  for (int i = 0; i < 4; i++) {
    vec4 w = uWave[i]; if (w.w <= 0.) continue;
    float d = length((cell + .5) / uGrid * uRes - w.xy) - w.z, k = exp(-d * d / (90. + w.z * 3.)) * w.w;
    wave += k; waveGold += k * uWaveGold[i];
  }
  // a block with a gap round it, its corners a little cut
  vec2 q = abs(c) * wide; float gap = max(.55, min(wide.x, wide.y) * .09), edge = max(q.x - wide.x * .5, q.y - wide.y * .5) + gap;
  float block = 1. - smoothstep(-.5, .5, edge);
  float bevel = (c.x + c.y) * 1.6;
  float lit = clamp(a + (line + wave * .55) * (1. - a), 0., 1.);
  vec3 col = mix(mix(dim * .42, vec3(.80, .85, .91), uDay), mid, clamp(lit * 1.25, 0., 1.));
  col = mix(col, light, smoothstep(.55, 1., lit) * .75 * (1. - uDay));
  vec3 g = mix(GOLD, vec3(1., .97, .86), smoothstep(.55, 1., a) * (1. - uDay));
  col = mix(col, g, max(gold, clamp(waveGold, 0., 1.) * .7 * (1. - a)));
  col += light * max(0., -bevel) * .16 * (lit * .7 + .3) * (1. - uDay); col -= dark * max(0., bevel) * .5 * (lit * .6 + .4) * (1. - .7 * uDay);
  // the light round it, over the gaps too
  vec3 halo = mix(mid, GOLD, clamp(round.a / max(round.b, .02), 0., 1.));
  float glow = round.b * round.b * .62;
  vec3 outc = mix(mix(uBg, max(col, 0.), block) + halo * glow * (1. - a * .8), mix(mix(halo, max(col, 0.), block), halo, glow * .5 * (1. - a)), uDay);
  float alpha = max(block, clamp(glow * 1.3, 0., 1.));
  gl_FragColor = vec4(outc, alpha);
}`;

export function createNonceFieldWebGL(canvas, options) {
  let pal = { bg: [0.022, 0.018, 0.012], dim: [0.14, 0.085, 0.022], mid: [0.984, 0.58, 0.051], dark: [0.48, 0.26, 0.03], light: [1, 0.82, 0.42], ...(options && options.theme && options.theme.nonce) };
  const gl = canvas.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });      // clear between the blocks: the card shows there
  if (!gl) return { failed: true };
  // iOS takes the graphics memory back under pressure: without this the canvas went black without a word (v1.11.31)
  const lost = (e) => { e.preventDefault(); console.warn('[WebGL] context lost — reload page to recover'); }; canvas.addEventListener('webglcontextlost', lost, false);
  const part = (src, type) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s; console.warn('[nonce-field-webgl] shader compile failed:', gl.getShaderInfoLog(s)); return null; };
  const vs = part(VS, gl.VERTEX_SHADER), fs = part(FS, gl.FRAGMENT_SHADER); if (!vs || !fs) return { failed: true };
  const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('[nonce-field-webgl] program link failed:', gl.getProgramInfoLog(prog)); return { failed: true }; }
  gl.useProgram(prog); const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = {}; for (const n of ['uRes', 'uGrid', 'uLine', 'uShare', 'uDay', 'uWave', 'uWaveGold', 'uBg', 'uDim', 'uMid', 'uDark', 'uLight', 'uDim2', 'uMid2', 'uDark2', 'uLight2']) u[n] = gl.getUniformLocation(prog, n);
  // the map: a point for each block. Read in its middle it is that block's; read in between, the light round it runs smoothly
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));

  let waves = [], line = 0, dpr = 1; const four = new Float32Array(16), golds = new Float32Array(4);
  function resize() {
    const r = canvas.getBoundingClientRect(); dpr = Math.min(3, window.devicePixelRatio || 1); const W = Math.max(1, Math.round((r.width || canvas.width / dpr) * dpr)), H = Math.max(1, Math.round((r.height || canvas.height / dpr) * dpr));
    if (canvas.width !== W) canvas.width = W; if (canvas.height !== H) canvas.height = H;
  }
  resize(); let ro = null; if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(resize); ro.observe(canvas); }
  function step(dt, { field, map = null, pace = 0 }) {
    const W = canvas.width, H = canvas.height; gl.viewport(0, 0, W, H); gl.useProgram(prog);
    if (map) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, field[0], field[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, map);
    line = pace > 0 ? (line + dt * pace) % 1 : -1; if (pace > 0 && line < 0) line = 0;
    for (const w of waves) w.t += dt; waves = waves.filter((w) => w.t < w.long); four.fill(0); golds.fill(0);
    waves.slice(-4).forEach((w, i) => { const q = w.t / w.long; four.set([w.x * W, w.y * H, (4 + w.far * (1 - Math.pow(1 - q, 2.2))) * dpr, w.power * Math.pow(1 - q, 1.4)], i * 4); golds[i] = w.gold ? 1 : 0; });
    gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uGrid, field[0], field[1]); gl.uniform1f(u.uLine, line); gl.uniform4fv(u.uWave, four); gl.uniform1fv(u.uWaveGold, golds);
    const b = pal.alt || pal; gl.uniform1f(u.uShare, pal.alt ? pal.alt.share : 0); gl.uniform3fv(u.uBg, pal.bg); gl.uniform1f(u.uDay, document.documentElement.getAttribute('data-theme') === 'paper' ? 1 : 0);
    for (const [n, k] of [['uDim', 'dim'], ['uMid', 'mid'], ['uDark', 'dark'], ['uLight', 'light']]) { gl.uniform3fv(u[n], pal[k]); gl.uniform3fv(u[`${n}2`], b[k] || pal[k]); }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  // an ordinary share's wave stays near, a great one's goes over the whole field
  function strike({ x, y, power = 0, gold = false }) { waves.push({ x, y, t: 0, power: 0.55 + 0.45 * power, far: 26 + 300 * power * power, long: 0.75 + 1.1 * power, gold }); if (waves.length > 4) waves.shift(); }
  function destroy() {
    if (ro) ro.disconnect(); canvas.removeEventListener('webglcontextlost', lost);
    try { gl.deleteTexture(tex); gl.deleteBuffer(quad); gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs); gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch (_) { /* gone already */ }
  }
  const setTheme = (t) => { if (t && t.nonce) pal = { ...pal, alt: null, ...t.nonce }; };
  return { failed: false, step, strike, resize, destroy, setTheme };
}
