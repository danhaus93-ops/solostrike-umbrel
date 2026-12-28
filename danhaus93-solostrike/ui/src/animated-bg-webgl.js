// rev63 premium pass — animated WebGL background.
// v1.11.47: theme support added — shader color triplets become uniforms.
// Structure (grid scan, pulse, bevel, vignette, top radial) unchanged.
// Paper Light: special-cased — uses 2D canvas blueprint renderer instead.
//
// "Drift Blocks" — faint pulsing beveled blocks slowly scrolling, hints
// at "calculation happening underneath" without competing with foreground
// cards.

export function createAnimatedBackground(canvas, options = {}) {
  if (!canvas) return null;
  const theme = options.theme || null;
  // LoneStrike Cash draws hexagon tiles where LoneStrike draws square blocks
  const hex = !!options.hex;

  // v1.11.65: Paper Light now runs the SAME drift-blocks shader as every other
  // theme, via a light-mode subtractive branch (uLight=1) — blocks darken the
  // paper toward blueprint-blue instead of adding light. The old static 2D
  // blueprint renderer (createBlueprintBackground) is retained only as the
  // no-WebGL fallback for light themes.
  let lightMode = !!(theme && (theme.special === 'lightMode' || theme.special === 'lightBlocks'));

  // ── Default WebGL path (themed via uniforms) ──────────────────────────────
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });

  try {
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      console.warn('[WebGL] context lost — reload page to recover');
    }, false);
    canvas.addEventListener('webglcontextrestored', () => {
      console.warn('[WebGL] context restored — reload recommended');
    }, false);
  } catch (_) {}
  if (!gl) {
    if (lightMode) return createBlueprintBackground(canvas, theme, !!options.still);
    console.warn('Animated bg: WebGL unavailable, fallback to static body bg');
    return null;
  }

  const VS = `attribute vec2 a; varying vec2 uv;
    void main() { uv = a*0.5+0.5; gl_Position = vec4(a, 0., 1.); }`;

  // v1.11.47: color triplets are now uniforms. Default values match the
  // deployed Classic theme exactly so behavior is preserved when no
  // theme is set.
  const FS = `precision highp float;
    varying vec2 uv;
    uniform float uT;
    uniform vec2 uRes;
    uniform float uLight;       // 0 = dark/additive, 1 = light/subtractive (Paper)
    uniform vec3 uBgBase;       // base canvas color (dark) / paper base (light)
    uniform vec3 uBlockBase;    // dark amber base (dark) / block tint to subtract (light)
    uniform vec3 uBlockPulse;   // pulse heat add (dark only)
    uniform vec3 uBlockBevel;   // bevel highlight (dark only)
    uniform vec3 uTopRadial;    // top-edge radial (dark) / top darken tint (light)
    uniform vec3 uAltBase;      // holidays: a second block colour, as it shows at rest (dark only)
    uniform vec3 uAltPulse;     // its pulse heat add
    uniform vec3 uAltBevel;     // its bevel highlight
    uniform float uAltShare;    // the share of blocks in the second colour; 0 = none
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      // shared structure: grid scan, drift, pulse, bevel, vignette coord
${hex ? `      // LoneStrike Cash: hexagon tiles drifting the same way
      vec2 hs = vec2(1.0, 1.7320508);
      vec2 hp = vec2((uv.x + uT * 0.012) * uRes.x / uRes.y, uv.y) * 12.0;
      vec4 hC = floor(vec4(hp, hp - vec2(0.5, 1.0)) / hs.xyxy) + 0.5;
      vec4 hh = vec4(hp - hC.xy * hs, hp - (hC.zw + 0.5) * hs);
      vec4 hx = dot(hh.xy, hh.xy) < dot(hh.zw, hh.zw) ? vec4(hh.xy, hC.xy) : vec4(hh.zw, hC.zw + 0.5);
      vec2 cId = hx.zw;
      vec2 fr  = hx.xy + 0.5;
      vec2 ap = abs(hx.xy);
      float dInside = max(dot(ap, hs * 0.5), ap.x);
      float inBlock = smoothstep(0.5, 0.43, dInside);
` : `      vec2 grid = vec2(20.0, 12.0);
      vec2 cuv = vec2(uv.x + uT * 0.012, uv.y);
      vec2 cId = floor(cuv * grid);
      vec2 fr  = fract(cuv * grid);

      vec2 d = abs(fr - 0.5);
      float dInside = max(d.x, d.y);
      float inBlock = smoothstep(0.5, 0.45, dInside);
`}
      float seed = hash(cId);
      float pulse = sin(uT * 0.4 + seed * 6.28) * 0.5 + 0.5;
      pulse = smoothstep(0.6, 0.95, pulse);

      vec2 bevD = (fr - 0.5);
      float bevel = (bevD.x + bevD.y) * 4.0;
      float bevT = (1.0 - smoothstep(-1.0, 0.5, bevel)) * pulse;

      vec2 vp = uv - 0.5;
      vp.x *= uRes.x / uRes.y;

      vec3 col;
      if (uLight > 0.5) {
        // ── light mode: same pattern, subtractive — darken paper toward blue ──
        col = uBgBase;
        float amt = 0.45 + 0.85 * pulse + 0.30 * bevT;
        col -= uBlockBase * inBlock * amt * 0.5;
        col -= uTopRadial * exp(-pow((1.0 - uv.y) * 1.5, 2.0));
        col -= 0.05 * smoothstep(0.3, 0.9, length(vp));
      } else {
        // ── dark mode: additive drift-blocks (unchanged) ─────────────────────
        col = uBgBase;
        vec3 blockBase = uBlockBase;
        blockBase += uBlockPulse * pulse;
        blockBase += uBlockBevel * bevT;
        // holidays: some blocks are a second colour (red among the green at
        // Christmas); with no second colour every block is the first
        float alt = step(1.0 - uAltShare, hash(cId + vec2(17.31, 5.17)));
        vec3 altBlock = (uAltBase - uBgBase) + (uAltPulse * pulse + uAltBevel * bevT) * 0.35;
        col += mix(blockBase * 0.35, altBlock, alt) * inBlock;
        col *= 1.0 - smoothstep(0.3, 0.85, length(vp)) * 0.5;
        col += uTopRadial * exp(-pow((1.0 - uv.y) * 1.5, 2.0));
      }

      gl_FragColor = vec4(col, 1.0);
    }`;

  function compile(src, type) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Animated bg shader compile error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  const vs = compile(VS, gl.VERTEX_SHADER);
  const fs = compile(FS, gl.FRAGMENT_SHADER);
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('Animated bg program link error:', gl.getProgramInfoLog(prog));
    return null;
  }

  const aLoc = gl.getAttribLocation(prog, 'a');
  const uT = gl.getUniformLocation(prog, 'uT');
  const uRes = gl.getUniformLocation(prog, 'uRes');
  const uBgBase     = gl.getUniformLocation(prog, 'uBgBase');
  const uBlockBase  = gl.getUniformLocation(prog, 'uBlockBase');
  const uBlockPulse = gl.getUniformLocation(prog, 'uBlockPulse');
  const uBlockBevel = gl.getUniformLocation(prog, 'uBlockBevel');
  const uTopRadial  = gl.getUniformLocation(prog, 'uTopRadial');
  const uLight      = gl.getUniformLocation(prog, 'uLight');
  const uAltBase    = gl.getUniformLocation(prog, 'uAltBase');
  const uAltPulse   = gl.getUniformLocation(prog, 'uAltPulse');
  const uAltBevel   = gl.getUniformLocation(prog, 'uAltBevel');
  const uAltShare   = gl.getUniformLocation(prog, 'uAltShare');
  const NONE = [0, 0, 0];

  // Default to Classic theme (deployed hardcoded values)
  let currentColors = {
    bgBase:     [0.024, 0.027, 0.031],
    blockBase:  [0.06, 0.04, 0.02],
    blockPulse: [0.30, 0.18, 0.04],
    blockBevel: [0.08, 0.05, 0.02],
    topRadial:  [0.05, 0.03, 0.01],
  };
  if (theme && theme.bg) {
    currentColors = { ...currentColors, ...theme.bg };
  }

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER,
    new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]),
    gl.STATIC_DRAW);

  const startT = performance.now();
  let rafId = null;
  let lastWidth = 0, lastHeight = 0;
  let paused = false, still = !!options.still;      // still: Performance Mode, one picture and no more

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.floor(window.innerWidth * dpr);
    const h = Math.floor(window.innerHeight * dpr);
    if (w !== lastWidth || h !== lastHeight) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      lastWidth = w;
      lastHeight = h;
    }
  }
  resize();

  function draw() {
    if (paused) return;
    resize();
    const t = still ? 21.7 : (performance.now() - startT) / 1000;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(aLoc);
    gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(uT, t);
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uLight, lightMode ? 1.0 : 0.0);
    gl.uniform3fv(uBgBase,     currentColors.bgBase);
    gl.uniform3fv(uBlockBase,  currentColors.blockBase);
    gl.uniform3fv(uBlockPulse, currentColors.blockPulse);
    gl.uniform3fv(uBlockBevel, currentColors.blockBevel);
    gl.uniform3fv(uTopRadial,  currentColors.topRadial);
    const alt = currentColors.alt;
    gl.uniform3fv(uAltBase,  alt ? alt.base : NONE);
    gl.uniform3fv(uAltPulse, alt ? alt.pulse : NONE);
    gl.uniform3fv(uAltBevel, alt ? alt.bevel : NONE);
    gl.uniform1f(uAltShare,  alt ? alt.share : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    rafId = still ? null : requestAnimationFrame(draw);
  }

  function start() { if (!paused && rafId == null) rafId = requestAnimationFrame(draw); }
  function pause() { paused = true; if (rafId != null) { cancelAnimationFrame(rafId); rafId = null; } }
  function resume() { paused = false; start(); }

  function setStill(v) { still = !!v; start(); }

  function visHandler() { if (document.hidden) pause(); else resume(); }
  document.addEventListener('visibilitychange', visHandler);
  const onResize = () => { resize(); if (still) start(); };
  window.addEventListener('resize', onResize);

  start();

  return {
    destroy() {
      pause();
      document.removeEventListener('visibilitychange', visHandler);
      window.removeEventListener('resize', onResize);
      gl.deleteProgram(prog);
      gl.deleteBuffer(quad);
      const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext();      // a phone allows few of them (3.9.56)
    },
    pause, resume, setStill,
    // v1.11.47: live theme update without rebuilding the WebGL context
    setTheme(newTheme) {
      lightMode = !!(newTheme && (newTheme.special === 'lightMode' || newTheme.special === 'lightBlocks'));
      if (newTheme && newTheme.bg) {
        currentColors = {
          bgBase:     [0.024, 0.027, 0.031],
          blockBase:  [0.06, 0.04, 0.02],
          blockPulse: [0.30, 0.18, 0.04],
          blockBevel: [0.08, 0.05, 0.02],
          topRadial:  [0.05, 0.03, 0.01],
          ...newTheme.bg,
        };
      }
    },
  };
}

// ── 2D blueprint renderer for Paper Light theme ─────────────────────────────
// V3 Blueprint pattern: pale blue-grey base + minor 15px grid + major 60px
// grid + slow horizontal drift matching the deployed shader's 0.012 units/sec.
// Returns the same interface as the WebGL path (destroy/pause/resume/setTheme).
function createBlueprintBackground(canvas, theme, still = false) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  let rafId = null;
  let paused = false;
  let lastWidth = 0, lastHeight = 0;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.floor(window.innerWidth * dpr);
    const h = Math.floor(window.innerHeight * dpr);
    if (w !== lastWidth || h !== lastHeight) {
      canvas.width = w;
      canvas.height = h;
      lastWidth = w;
      lastHeight = h;
    }
  }
  resize();

  const startT = performance.now();
  function draw() {
    if (paused) return;
    resize();
    const W = canvas.width, H = canvas.height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const t = (performance.now() - startT) / 1000;

    // Drift: 0.012 units/sec × viewport-scaled
    const offsetX = (t * 0.012 * W * 4) % (60 * dpr);

    // Base blueprint pale blue
    ctx.fillStyle = '#E8EFF5';
    ctx.fillRect(0, 0, W, H);

    // Minor grid (every 15px)
    ctx.strokeStyle = 'rgba(50,100,160,0.10)';
    ctx.lineWidth = 0.5 * dpr;
    ctx.beginPath();
    const minorStep = 15 * dpr;
    for (let x = -offsetX; x < W; x += minorStep) {
      ctx.moveTo(x, 0); ctx.lineTo(x, H);
    }
    for (let y = 0; y < H; y += minorStep) {
      ctx.moveTo(0, y); ctx.lineTo(W, y);
    }
    ctx.stroke();

    // Major grid (every 60px)
    ctx.strokeStyle = 'rgba(50,100,160,0.22)';
    ctx.lineWidth = 0.8 * dpr;
    ctx.beginPath();
    const majorStep = 60 * dpr;
    for (let x = -offsetX; x < W; x += majorStep) {
      ctx.moveTo(x, 0); ctx.lineTo(x, H);
    }
    for (let y = 0; y < H; y += majorStep) {
      ctx.moveTo(0, y); ctx.lineTo(W, y);
    }
    ctx.stroke();

    // Vignette
    const vg = ctx.createRadialGradient(W/2, H/2, W*0.3, W/2, H/2, W*0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(30,80,140,0.15)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    rafId = still ? null : requestAnimationFrame(draw);
  }

  function start() { if (!paused && rafId == null) rafId = requestAnimationFrame(draw); }
  function pause() { paused = true; if (rafId != null) { cancelAnimationFrame(rafId); rafId = null; } }
  function resume() { paused = false; start(); }

  function setStill(v) { still = !!v; start(); }

  function visHandler() { if (document.hidden) pause(); else resume(); }
  document.addEventListener('visibilitychange', visHandler);
  const onResize = () => { resize(); if (still) start(); };
  window.addEventListener('resize', onResize);

  start();

  return {
    destroy() {
      pause();
      document.removeEventListener('visibilitychange', visHandler);
      window.removeEventListener('resize', onResize);
    },
    pause, resume, setStill,
    setTheme(newTheme) { /* blueprint colors are fixed for paper light */ },
  };
}
