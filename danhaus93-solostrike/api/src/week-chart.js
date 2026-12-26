// week-chart.js (3.9.51): the weekly report's picture (week-report.js), a bar for each day, as a PNG.
// The pool's container has no canvas and no fonts, so it is drawn here by hand: bars, and numbers from
// week-glyphs.js. Only numbers and units: they are the same in every language, the words stand beside it.
'use strict';
const zlib = require('zlib');
const { fonts, data } = require('./week-glyphs');

const W = 1040, H = 430, TOP = 118, FLOOR = 366, BAR = 92, STEP = 140, LEFT = 100;
let grey = null;
function letters() {
  if (!grey) { const all = zlib.inflateSync(Buffer.from(data, 'base64')); let at = 0; grey = {}; for (const [k, f] of Object.entries(fonts)) { grey[k] = all.subarray(at, at + f.w * f.h); at += f.w * f.h; } }
  return grey;
}
const CRC = Int32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? -306674912 ^ (n >>> 1) : n >>> 1; return n; });
const crc = (b) => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, body) { const b = Buffer.alloc(12 + body.length); b.writeUInt32BE(body.length, 0); b.write(type, 4, 'latin1'); body.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + body.length)), 8 + body.length); return b; }

// days: [{ day: 21, value: 12.6, best: '12.4 G' or null }], unit: 'EH', accent: [r, g, b] -> a PNG
function weekChart({ days, unit = '', accent = [245, 166, 35] }) {
  const px = Buffer.alloc((W * 3 + 1) * H), put = (x, y, r, g, b, a) => { if (x < 0 || y < 0 || x >= W || y >= H || !(a > 0)) return; const i = y * (W * 3 + 1) + 1 + x * 3; px[i] += (r - px[i]) * a; px[i + 1] += (g - px[i + 1]) * a; px[i + 2] += (b - px[i + 2]) * a; };
  for (let y = 0; y < H; y++) { const k = y / H, r = 24 - 11 * k, g = 26 - 12 * k, b = 31 - 14 * k; for (let x = 0; x < W; x++) { const i = y * (W * 3 + 1) + 1 + x * 3; px[i] = r; px[i + 1] = g; px[i + 2] = b; } }
  const G = letters();
  const wide = (font, s) => [...s].reduce((n, c) => n + (fonts[font].at[c] ? fonts[font].at[c][2] : 0), 0);
  const write = (font, s, x, y, [r, g, b], a = 1) => {      // x: its middle, y: its top
    const f = fonts[font], src = G[font]; let at = Math.round(x - wide(font, s) / 2);
    for (const c of s) { const m = f.at[c]; if (!m) continue; for (let j = 0; j < f.h; j++) for (let i = 0; i < m[1]; i++) { const v = src[j * f.w + m[0] + i]; if (v) put(at + i - 2, y + j, r, g, b, (v / 255) * a); } at += m[2]; }
  };
  const max = Math.max(...days.map((d) => d.value), 0), [ar, ag, ab] = accent;
  for (const k of [0, 0.5, 1]) { const y = Math.round(FLOOR - k * (FLOOR - TOP)); for (let x = 42; x < W - 42; x++) put(x, y, 255, 255, 255, k ? 0.05 : 0.16); }
  if (unit) write('m', unit, 62, 28, [150, 156, 166]);
  days.forEach((d, n) => {
    const mid = LEFT + n * STEP, h = max > 0 ? Math.max(d.value > 0 ? 4 : 0, (d.value / max) * (FLOOR - TOP)) : 0, y0 = FLOOR - h, r = Math.min(12, h), x0 = mid - BAR / 2, x1 = mid + BAR / 2, best = !!d.best;
    for (let y = Math.floor(y0); y < FLOOR; y++) {
      const k = (y - y0) / (FLOOR - TOP), a = 1 - 0.72 * Math.min(1, k), lift = best ? 0.5 * Math.max(0, 1 - k * 2.4) : 0;
      for (let x = Math.floor(x0); x < x1; x++) {      // round at the top
        const dx = Math.max(x0 + r - (x + 0.5), x + 0.5 - (x1 - r), 0), dy = Math.max(y0 + r - (y + 0.5), 0), c = Math.max(0, Math.min(1, dx && dy ? r - Math.hypot(dx, dy) + 0.5 : y + 1 - y0));
        put(x, y, ar + (255 - ar) * lift, ag + (255 - ag) * lift, ab + (255 - ab) * lift, a * c);
      }
    }
    write('m', String(d.day), mid, FLOOR + 22, best ? [255, 255, 255] : [176, 182, 192]);
    if (d.value > 0) write('m', d.value >= 100 ? String(Math.round(d.value)) : d.value.toFixed(1), mid, Math.round(y0) - fonts.m.h - 12, [208, 213, 220]);
    if (best) {      // the day of the best share: what it was, in the bright letters, and a bolt beside it
      const y = Math.round(y0) - fonts.m.h - fonts.b.h - 28, w = wide('b', d.best) + 34; write('b', d.best, mid + 17, y, [255, 255, 255]);
      const bx = mid - w / 2, P = [[14, 0], [0, 18], [10, 18], [6, 32], [22, 12], [12, 12], [19, 0]], S = fonts.b.h / 32;
      for (let y1 = 0; y1 < fonts.b.h; y1++) for (let x = 0; x < 24 * S; x++) { let hits = 0; for (let q = 0; q < 16; q++) { const u = (x + ((q % 4) + 0.5) / 4) / S, v = (y1 + (Math.floor(q / 4) + 0.5) / 4) / S; let inside = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > v !== P[j][1] > v && u < ((P[j][0] - P[i][0]) * (v - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) inside = !inside; hits += inside; } put(Math.round(bx) + x, y + y1, ar, ag, ab, hits / 16); }
    }
  });
  const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(px, { level: 7 })), chunk('IEND', Buffer.alloc(0))]);
}

module.exports = { weekChart, W, H };
