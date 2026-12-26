// The Hash Ticker's rain on the Hunt card (App.jsx, drawTicker). Until 3.9.51 every one of its
// several hundred letters was set as text again in every frame, the gold ones and the coin with a
// blur each: three times the work of any other card, on the picture LoneStrike starts with. Now
// the sixteen letters and the coin are drawn once, in the look's three colours, on one small
// sheet, and the graphics card puts them in their places, all of a frame's in one go. Where there
// is none to be had, a plain canvas does the same (that is also what Static Mode's still is).
export const RAIN = { w: 9, h: 11, size: 11, font: '11px "JetBrains Mono", monospace' };
export const RAIN_PLAIN = { bg: 'rgba(20, 22, 26, 0.85)', head: [240, 180, 80], trail: [160, 110, 45], gold: [255, 215, 90] };
const HEX = '0123456789abcdef', AT = Object.fromEntries([...HEX].map((c, i) => [c, i]));
const GLOW = 6, ROOM = [1, 1, 10];      // the gold ones' blur, and what each row needs round a letter, in the screen's own pixels

// How strong a letter of a drop is: the lowest one leads, those above it fade; a winner's say more.
export const rainAlpha = (i, len, gold, fade = 1) => {
  const from = (len - 1 - i) / len;
  if (gold) return Math.max(0, Math.min(1, (i === len - 1 ? 1 : 0.7 - from * 0.6) * fade));
  return i === len - 1 ? 0.9 : (1 - from * 0.85) * 0.6;
};

// The sheet: a row for the leading letter, one for those above it, one for gold (and, last, the coin)
export function rainSheet(dpr, pal, drawCoin, coinWide = 1, make = () => document.createElement('canvas')) {
  const even = (n) => 2 * Math.ceil(n / 2);      // a middle that is a whole pixel, or every letter would stand half a one beside its column
  const w = even(RAIN.w * dpr), h = Math.ceil((RAIN.size + 3) * dpr), cw = even(RAIN.size * coinWide * dpr) + 2, at = []; let y = 0;
  for (const m of ROOM) { at.push({ m, y, w: w + 2 * m, h: h + 2 * m }); y += h + 2 * m; }
  const cv = make(); cv.width = 16 * at[2].w + cw + 2 * ROOM[2]; cv.height = y;
  const g = cv.getContext('2d'); g.textBaseline = 'top'; g.textAlign = 'center'; g.imageSmoothingQuality = 'high'; g.font = RAIN.font;
  [pal.head, pal.trail, pal.gold].forEach(([r, gr, b], k) => {
    const { m, y: top, w: step } = at[k]; g.fillStyle = `rgb(${r},${gr},${b})`;
    if (k === 2) { g.shadowColor = `rgba(${r},${gr},${b},0.8)`; g.shadowBlur = GLOW; }
    for (let i = 0; i < 16; i++) { g.setTransform(dpr, 0, 0, dpr, i * step + m, top + m); g.fillText(HEX[i], w / 2 / dpr, 0); }
    if (k === 2) { g.setTransform(dpr, 0, 0, dpr, 16 * step + m, top + m); drawCoin(g, cw / 2 / dpr, 0, RAIN.size); }
  });
  return { cv, at, w, cw, dpr };
}

// Where everything is in this frame: put(from x, from y, wide, high, to x, to y, how strong), in
// the screen's own pixels, whole ones, so the letters are as sharp as they were.
// columns: [{ x, drops: [{ y, chars, goldIdx, isWinner, winnerLife }] }], in css pixels.
export function placeRain(columns, H, { at: [head, trail, gold], w, cw, dpr }, put) {
  const step = RAIN.h, coinX = 16 * gold.w, coinW = cw + 2 * gold.m;
  for (const col of columns) {
    const cx = col.x * dpr, x0 = Math.round(cx - w / 2), xc = Math.round(cx - cw / 2) - gold.m;
    for (const d of col.drops) {
      const n = d.chars.length, last = n - 1, win = !!d.isWinner, fade = win ? Math.max(0.6, 1 - d.winnerLife / 1.2) : 1;
      for (let i = Math.max(0, Math.ceil((-step - d.y) / step)), to = Math.min(last, Math.floor((H + step - d.y) / step)); i <= to; i++) {
        const y = Math.round((d.y + i * step) * dpr);
        if (win ? i === last : d.goldIdx === i && d.y > 0) { put(coinX, gold.y, coinW, gold.h, xc, y - gold.m, 1); continue; }      // the coin, always bright
        const r = win ? gold : i === last ? head : trail;
        put(AT[d.chars[i]] * r.w, r.y, r.w, r.h, x0 - r.m, y - r.m, rainAlpha(i, n, win, fade));
      }
    }
  }
}

export function paintRain(ctx, columns, W, H, sheet, bg) {
  ctx.save(); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); ctx.setTransform(1, 0, 0, 1, 0, 0);
  placeRain(columns, H, sheet, (sx, sy, sw, sh, x, y, a) => { ctx.globalAlpha = a; ctx.drawImage(sheet.cv, sx, sy, sw, sh, x, y, sw, sh); });
  ctx.restore();
}

export const rgbaOf = (s) => { const n = (String(s).match(/[\d.]+/g) || []).map(Number); return [(n[0] || 0) / 255, (n[1] || 0) / 255, (n[2] || 0) / 255, n[3] ?? 1]; };
const VS = 'attribute vec2 p;attribute vec2 t;attribute float a;uniform vec2 r;uniform vec2 s;varying vec2 u;varying float k;void main(){gl_Position=vec4(p.x/r.x*2.-1.,1.-p.y/r.y*2.,0.,1.);u=t/s;k=a;}';
const FS = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nuniform sampler2D m;varying vec2 u;varying float k;void main(){gl_FragColor=texture2D(m,u)*k;}';
const MOST = 16000;      // letters in one go: their corners are counted in 16 bits

// The same with the graphics card. `ok` is false where there is none, or once it was taken away.
export function rainGL(canvas) {
  const me = { ok: false, paint() {}, destroy() {} };
  const gl = canvas && canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return me;
  const part = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram(), vs = part(gl.VERTEX_SHADER, VS), fs = part(gl.FRAGMENT_SHADER, FS); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return me;
  const lost = (e) => { e.preventDefault(); me.ok = false; }; canvas.addEventListener('webglcontextlost', lost);
  const of = (n) => gl.getUniformLocation(prog, n), uR = of('r'), uS = of('s'), corners = gl.createBuffer(), order = gl.createBuffer(), tex = gl.createTexture();
  let data = new Float32Array(0), quads = 0, on = null, clear = '', back = [0, 0, 0, 0];
  gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, corners); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
  for (const [n, size, from] of [['p', 2, 0], ['t', 2, 8], ['a', 1, 16]]) { const l = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 20, from); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const room = (n) => {      // for so many letters, half as many again so that it does not happen often
    quads = Math.min(MOST, Math.ceil(n * 1.5) + 64); const was = data; data = new Float32Array(quads * 20); data.set(was);
    const o = new Uint16Array(quads * 6); for (let q = 0; q < quads; q++) o.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 2, q * 4 + 1, q * 4 + 3], q * 6); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, o, gl.STATIC_DRAW);
  };
  me.ok = true;
  me.paint = (columns, w, h, H, sheet, bg) => {
    if (canvas.width !== w) canvas.width = w; if (canvas.height !== h) canvas.height = h;
    if (on !== sheet) { on = sheet; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet.cv); gl.uniform2f(uS, sheet.cv.width, sheet.cv.height); }
    if (clear !== bg) { clear = bg; back = rgbaOf(bg); }
    let n = 0;
    placeRain(columns, H, sheet, (sx, sy, sw, sh, x, y, a) => {
      if (n >= quads) { if (n >= MOST) return; room(n + 1); }
      const X = x + sw, Y = y + sh, SX = sx + sw, SY = sy + sh; let i = n++ * 20;
      data[i++] = x; data[i++] = y; data[i++] = sx; data[i++] = sy; data[i++] = a; data[i++] = X; data[i++] = y; data[i++] = SX; data[i++] = sy; data[i++] = a;
      data[i++] = x; data[i++] = Y; data[i++] = sx; data[i++] = SY; data[i++] = a; data[i++] = X; data[i++] = Y; data[i++] = SX; data[i++] = SY; data[i] = a;
    });
    gl.viewport(0, 0, w, h); gl.uniform2f(uR, w, h); gl.clearColor(back[0] * back[3], back[1] * back[3], back[2] * back[3], back[3]); gl.clear(gl.COLOR_BUFFER_BIT);
    if (n) { gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * 20), gl.DYNAMIC_DRAW); gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_SHORT, 0); }
  };
  me.destroy = () => {
    me.ok = false; canvas.removeEventListener('webglcontextlost', lost);
    try { gl.deleteTexture(tex); gl.deleteBuffer(corners); gl.deleteBuffer(order); gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs); gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* gone already */ }
  };
  return me;
}

// Paints a frame, with the graphics card where `glCanvas` is given and gets one (then it says so).
// It keeps the sheet for as long as that is right: another look, another screen, or the letters'
// own font come in (until then the machine's own stood in for it) asks for a new one.
export function rainPainter(drawCoin, coinReady = () => true, coinWide = () => 1) {
  let sheet = null, key = '', font = false, asked = -1e9, card = null;
  const fontIn = () => {
    if (font || typeof document === 'undefined' || !document.fonts?.check) return true;
    const now = performance.now(); if (now - asked > 500) { asked = now; try { font = document.fonts.check(RAIN.font); } catch { font = true; } }
    return font;
  };
  const paint = (ctx, glCanvas, columns, W, H, dpr, pal) => {
    const k = [dpr, pal.head, pal.trail, pal.gold, fontIn(), coinReady()].join('|');
    if (k !== key) { sheet = rainSheet(dpr, pal, drawCoin, coinReady() ? coinWide() : 1); key = k; }
    if (glCanvas) { card = card || rainGL(glCanvas); if (card.ok) { card.paint(columns, Math.round(W * dpr), Math.round(H * dpr), H, sheet, pal.bg); return true; } }
    paintRain(ctx, columns, W, H, sheet, pal.bg); return false;
  };
  paint.destroy = () => { if (card) card.destroy(); card = null; };
  return paint;
}
