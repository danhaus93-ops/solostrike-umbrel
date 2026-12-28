// The Hash Ticker's rain on the Hunt card (App.jsx, drawTicker). Every strand is the hash of one of the pool's latest shares
// (hunt-shares.js), from its first digit down; a share that has just landed comes in gold, larger the better it is, and
// with the coin at its end (3.9.55; until then the letters were made up, and what came down changed as it fell).
// The letters are drawn once, in the look's colors and in each size, on one small sheet, and the graphics card puts them in
// their places, all of a frame's in one go (3.9.51). Where there is none to be had, a plain canvas does the same (that is also
// what Static Mode's still is).
export const RAIN = { w: 9, h: 11, size: 11, font: '11px "JetBrains Mono", monospace' };
export const RAIN_PLAIN = { bg: 'rgba(20, 22, 26, 0.85)', head: [240, 180, 80], trail: [160, 110, 45], gold: [255, 215, 90] };
// a new share's letters: three sizes, by how good it is
export const LARGE = [14, 18, 24];
const LATEST = 60;      // so many of the shares come down, the latest
const HEX = '0123456789abcdef', AT = Object.fromEntries([...HEX].map((c, i) => [c, i]));
const GLOW = 6, ROOM = [1, 1];      // the gold ones' blur, and what each row needs round a letter, in the screen's own pixels

// How strong a letter of a strand is: the lowest one leads, those above it fade
export const rainAlpha = (i, len) => (i === len - 1 ? 0.9 : (1 - ((len - 1 - i) / len) * 0.85) * 0.6);
const even = (n) => 2 * Math.ceil(n / 2);      // a middle that is a whole pixel, or every letter would stand half a one beside its column

// The sheet: a row for the leading letter, one for those above it; then for each larger size one in gold (and, last in it, the
// coin) and one for the digits after the zeros. In its first corner a spot of the ground, to lay behind a new share
export function rainSheet(dpr, pal, drawCoin, coinWide = 1, make = () => document.createElement('canvas')) {
  const w = even(RAIN.w * dpr), h = Math.ceil((RAIN.size + 3) * dpr), at = []; let y = 4;
  for (const m of ROOM) { at.push({ m, y, w: w + 2 * m, h: h + 2 * m }); y += h + 2 * m; }
  const large = LARGE.map((size) => {
    const m = Math.ceil(GLOW * dpr * (size / 14) * 0.8) + 2, lw = even(size * 0.72 * dpr), lh = Math.ceil((size + 3) * dpr), cw = even(size * coinWide * dpr) + 2;
    const o = { size, step: size * 1.02, w: lw, cw, gold: { m, y, w: lw + 2 * m, h: lh + 2 * m }, rest: { m: 1, y: y + lh + 2 * m, w: lw + 2, h: lh + 2 }, coin: { x: 16 * (lw + 2 * m), y, w: cw + 2 * m, h: lh + 2 * m, m } }; y = o.rest.y + o.rest.h; return o;
  });
  const cv = make(); cv.width = Math.max(16 * at[0].w, ...large.map((o) => o.coin.x + o.coin.w)); cv.height = y;
  const g = cv.getContext('2d'); g.textBaseline = 'top'; g.textAlign = 'center'; g.imageSmoothingQuality = 'high';
  const [br, bg, bb] = rgbaOf(pal.bg).map((v) => Math.round(v * 255)); g.fillStyle = `rgb(${br},${bg},${bb})`; g.fillRect(0, 0, 4, 4);
  const row = (font, { m, y: top, w: step }, wide, [r, gr, b], blur = 0) => { g.font = font; g.fillStyle = `rgb(${r},${gr},${b})`; if (blur) { g.shadowColor = `rgba(${r},${gr},${b},0.8)`; g.shadowBlur = blur; } else { g.shadowColor = 'transparent'; g.shadowBlur = 0; } for (let i = 0; i < 16; i++) { g.setTransform(dpr, 0, 0, dpr, i * step + m, top + m); g.fillText(HEX[i], wide / 2 / dpr, 0); } };
  row(RAIN.font, at[0], w, pal.head); row(RAIN.font, at[1], w, pal.trail);
  for (const o of large) {
    const font = `700 ${o.size}px "JetBrains Mono", monospace`; row(font, o.gold, o.w, pal.gold, GLOW * dpr * (o.size / 14) * 0.8);
    g.setTransform(dpr, 0, 0, dpr, o.coin.x + o.coin.m, o.coin.y + o.coin.m); drawCoin(g, o.cw / 2 / dpr, 0, o.size); row(font, o.rest, o.w, pal.head.map((v) => Math.round(v + (255 - v) * 0.25)));
  }
  g.setTransform(1, 0, 0, 1, 0, 0); return { cv, at, w, dpr, large };
}

// Where everything is in this frame: put(from x, from y, wide, high, to x, to y, how strong, to be how wide, and how high), in the
// screen's own pixels, whole ones, so the letters are as sharp as they can be. In css pixels:
// columns: [{ x, drops: [{ y, chars, of (whose hash it is) }] }]; fresh: [{ x, y, chars, zeros, size (0 to 2), shown (0 to 1: how much of it is there, from its end up), a }]
export function placeRain(columns, fresh, H, { at: [head, trail], w, dpr, large }, put) {
  const step = RAIN.h;
  for (const col of columns) {
    const x0 = Math.round(col.x * dpr - w / 2);
    for (const d of col.drops) {
      const n = d.chars.length, last = n - 1;
      for (let i = Math.max(0, Math.ceil((-step - d.y) / step)), to = Math.min(last, Math.floor((H + step - d.y) / step)); i <= to; i++) { const r = i === last ? head : trail; put(AT[d.chars[i]] * r.w, r.y, r.w, r.h, x0 - r.m, Math.round((d.y + i * step) * dpr) - r.m, rainAlpha(i, n)); }
    }
  }
  for (const f of fresh) {
    const o = large[f.size], n = f.chars.length, from = Math.floor(n * (1 - f.shown)), x = Math.round(f.x * dpr), y = (i) => Math.round((f.y + i * o.step) * dpr), wide = Math.round(o.w + 7 * dpr);
    put(1, 1, 1, 1, x - Math.round(wide / 2), y(from) - Math.round(4 * dpr), 0.84 * f.a, wide, y(n + 1) - y(from) + Math.round(6 * dpr));      // the ground behind it
    for (let i = from; i < n; i++) { const r = i < f.zeros ? o.gold : o.rest, Y = y(i); if (Y > H * dpr || Y + o.step * dpr < 0) continue; put(AT[f.chars[i]] * r.w, r.y, r.w, r.h, x - o.w / 2 - r.m, Y - r.m, f.a); }
    put(o.coin.x, o.coin.y, o.coin.w, o.coin.h, x - o.cw / 2 - o.coin.m, y(n) - o.coin.m, f.a);
  }
}

// ── how it comes down ──
// The pool's hashrate says how many strands there are side by side and how fast they fall. One column has one speed and a
// strand waits for the one below it, so none runs through another and each can be read
export const paceOf = (ths) => (ths > 0 ? 35 + Math.min(120, ths * 0.8) : 14);
export const columnsOf = (ths, W) => Math.max(1, Math.min(Math.floor(W / 13), 10 + Math.floor(Math.max(0, ths) * 0.4)));
const zeros = (h) => { const n = h.search(/[^0]/); return n < 0 ? h.length : n; };
export function createRain(rnd = Math.random) {
  const columns = [], fresh = [];
  const strand = (from, y) => { const of = from[from.length - 1 - Math.floor(rnd() * Math.min(LATEST, from.length))], h = of.hash, n = Math.min(h.length, zeros(h) + 3 + Math.floor(rnd() * 5)); return { y: y - n * RAIN.h, chars: h.slice(0, n), of }; }, gap = () => 26 + rnd() * 120;
  // from: what comes down, [{ hash }], the latest last: the pool's shares. With none, nothing does
  function step(dt, W, H, ths, from) {
    const n = columnsOf(ths, W), v = paceOf(ths); while (columns.length > n) columns.pop();
    while (columns.length < n) columns.push({ v: 0.8 + rnd() * 0.45, drops: [], gap: gap(), empty: true });
    const wide = W / n; columns.forEach((c, i) => {
      // the first time it is full at once, as if it had been falling all along
      c.x = wide * (i + 0.5); if (c.empty && from.length) { c.empty = false; for (let y = H * (0.55 + 0.75 * rnd()); y > 0;) { const d = strand(from, y); c.drops.unshift(d); y = d.y - gap(); } }
      for (const d of c.drops) d.y += v * c.v * dt;
      if (from.length && (!c.drops.length || c.drops[0].y > c.gap)) { c.drops.unshift(strand(from, 0)); c.gap = gap(); }
      c.drops = c.drops.filter((d) => d.y < H);
    });
    const slow = Math.max(24, Math.min(58, v * 0.5)); for (const f of fresh) { f.y += slow * dt; f.shown = Math.min(1, f.shown + dt / 0.32); if (f.gone) f.a -= dt / 0.25; }
    for (let i = fresh.length - 1; i >= 0; i--) if (fresh[i].a <= 0 || fresh[i].y > H) fresh.splice(i, 1);
  }
  // A share that lands: hash: what its own begins with, f: how good it is. → where it ends, for what is said of it there
  function land({ hash, f = 0, share = null }, W, H, { at = null, shown = 0 } = {}) {
    if (!hash) return null; const size = f >= 0.55 ? 2 : f >= 0.25 ? 1 : 0, z = zeros(hash), chars = hash.slice(0, z + 6), high = LARGE[size] * 1.02, half = LARGE[size] * 0.7 + 4;
    const there = fresh.filter((o) => !o.gone), room = Math.max(3, Math.min(9, Math.floor(W / 62))); if (there.length >= room) (there.find((o) => o.size === 0) || there[0]).gone = true;
    // where there is the most room beside the others
    let x = at, far = -1; if (x == null) for (let k = 0; k < 9; k++) { const c = half + rnd() * Math.max(1, W - 2 * half), d = Math.min(W, ...there.map((o) => Math.abs(o.x - c) - LARGE[o.size] * 0.7)); if (d > far) { far = d; x = c; } }
    const end = H * (0.36 + 0.26 * rnd()), s = { x, y: end - (chars.length + 1) * high, chars, zeros: z, size, shown, a: 1, share }; fresh.push(s); return { x, y: end, half: LARGE[size] * 0.42 + 5 };
  }
  // the strand under a finger: a golden one before the others
  const golden = (x, y) => fresh.filter((f) => !f.gone && Math.abs(f.x - x) < Math.max(20, LARGE[f.size]) && y > f.y - 8 && y < f.y + (f.chars.length + 1) * LARGE[f.size] * 1.02 + 14).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
  function at(x, y) {
    const f = golden(x, y); if (f) return { x: f.x, of: f.share };
    for (const c of [...columns].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x)).slice(0, 2)) if (Math.abs(c.x - x) < 20) { const d = c.drops.find((q) => y > q.y - 8 && y < q.y + q.chars.length * RAIN.h + 8); if (d) return { x: c.x, of: d.of }; }
    return null;
  }
  return { columns, fresh, step, land, at };
}

export function paintRain(ctx, columns, fresh, W, H, sheet, bg) {
  ctx.save(); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); ctx.setTransform(1, 0, 0, 1, 0, 0);
  placeRain(columns, fresh, H, sheet, (sx, sy, sw, sh, x, y, a, dw = sw, dh = sh) => { ctx.globalAlpha = a; ctx.drawImage(sheet.cv, sx, sy, sw, sh, x, y, dw, dh); });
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
  me.paint = (columns, fresh, w, h, H, sheet, bg) => {
    if (canvas.width !== w) canvas.width = w; if (canvas.height !== h) canvas.height = h;
    if (on !== sheet) { on = sheet; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet.cv); gl.uniform2f(uS, sheet.cv.width, sheet.cv.height); }
    if (clear !== bg) { clear = bg; back = rgbaOf(bg); }
    let n = 0;
    placeRain(columns, fresh, H, sheet, (sx, sy, sw, sh, x, y, a, dw = sw, dh = sh) => {
      if (n >= quads) { if (n >= MOST) return; room(n + 1); }
      const X = x + dw, Y = y + dh, SX = sx + sw, SY = sy + sh; let i = n++ * 20;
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
    const now = performance.now(), bold = `700 ${LARGE[0]}px "JetBrains Mono"`; if (asked < 0) document.fonts.load(bold).catch(() => {}); if (now - asked > 500) { asked = now; try { font = document.fonts.check(RAIN.font) && document.fonts.check(bold); } catch { font = true; } }
    return font;
  };
  const paint = (ctx, glCanvas, columns, fresh, W, H, dpr, pal) => {
    const k = [dpr, pal.bg, pal.head, pal.trail, pal.gold, fontIn(), coinReady()].join('|');
    if (k !== key) { sheet = rainSheet(dpr, pal, drawCoin, coinReady() ? coinWide() : 1); key = k; }
    if (glCanvas) { card = card || rainGL(glCanvas); if (card.ok) { card.paint(columns, fresh, Math.round(W * dpr), Math.round(H * dpr), H, sheet, pal.bg); return true; } }
    paintRain(ctx, columns, fresh, W, H, sheet, pal.bg); return false;
  };
  paint.destroy = () => { if (card) card.destroy(); card = null; };
  return paint;
}
