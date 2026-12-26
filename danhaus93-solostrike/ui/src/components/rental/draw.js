// What the rental cards' pictures share (Crack the Vault, Strike Gold): numbers
// on their way somewhere, chance that repeats, and small canvas helpers. No
// React in here.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const EASE = {
  out: (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3),
  io: (t) => { const k = clamp(t, 0, 1); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; },
  back: (t) => { const k = clamp(t, 0, 1), c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
  drop: (t) => { const k = clamp(t, 0, 1); return k < 0.62 ? (k / 0.62) ** 2 : 1 - 0.16 * Math.sin(((k - 0.62) / 0.38) * Math.PI); },
};
// chance that comes out the same every time
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
export const lerpC = (a, b, t) => [Math.round(mix(a[0], b[0], t)), Math.round(mix(a[1], b[1], t)), Math.round(mix(a[2], b[2], t))];

// a difficulty in a few letters: "48.7 G"
export function shortDiff(d) {
  for (const [m, u] of [[1e15, 'P'], [1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'K']]) {
    if (d >= m * 0.9995) { const v = d / m; return (v >= 100 ? v.toFixed(0) : v >= 10 ? String(Math.round(v)) : v.toFixed(1)) + ' ' + u; }
  }
  return d >= 1 ? String(Math.round(d)) : d >= 0.01 ? d.toFixed(2) : d > 0 ? '<0.01' : '0';
}

// "48.7 G", "135 T": with a digit more than shortDiff; fine: "134.7 T" too
export function oneDecimal(d, fine = false) {
  for (const [m, u] of [[1e15, 'P'], [1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'K']]) if (d >= m * 0.9995) { const v = d / m; return (v >= 99.95 && !fine ? v.toFixed(0) : v.toFixed(1)) + ' ' + u; }
  return shortDiff(d);
}

// The B of the Cash mark (cash-mark.svg), centered on 0,0 in a box 1 high
export const MARK_D = 'M945 1409H972Q1230 1409 1362.5 1319.5Q1495 1230 1495 1055Q1495 935 1428.5 852.5Q1362 770 1226 741Q1397 721 1486.5 633.5Q1576 546 1576 402Q1576 210 1432.0 105.0Q1288 0 1032 0H948V-240H750V0H626V-240H419V0H137V207H327V1216H137V1409H416V1639H619V1409H743V1639H945ZM1198 1015Q1198 1110 1137.5 1150.0Q1077 1190 958 1190H622V841H960Q1085 841 1141.5 884.5Q1198 928 1198 1015ZM1280 425Q1280 623 996 623H622V219H1007Q1149 219 1214.5 270.5Q1280 322 1280 425Z';
let markPath = null;
export function drawMark(x) {
  if (!markPath) markPath = new Path2D(MARK_D);
  x.save(); x.scale(1 / 1879, -1 / 1879); x.translate(-856, -699); x.fill(markPath); x.restore();
}

export function rr(x, l, t, w, h, r) {
  x.beginPath();
  if (x.roundRect) x.roundRect(l, t, w, h, r); else x.rect(l, t, w, h);   // older Safari: square corners
}
export function glow(x, px, py, r, c, a) {
  const gr = x.createRadialGradient(px, py, 0, px, py, r);
  gr.addColorStop(0, rgba(c, a)); gr.addColorStop(0.45, rgba(c, a * 0.35)); gr.addColorStop(1, rgba(c, 0));
  x.fillStyle = gr; x.fillRect(px - r, py - r, r * 2, r * 2);
}

// the app's own fonts, on a canvas
export const FD = "'Chakra Petch','Rajdhani',sans-serif", FM = "'JetBrains Mono',ui-monospace,Menlo,monospace";

// a value on its way somewhere: from a to b, starting at t0, over d seconds
export const tween = (v) => ({ a: v, b: v, t0: -1e9, d: 0.001, e: EASE.io });
export const at = (w, t) => mix(w.a, w.b, w.e((t - w.t0) / w.d));
export const go = (w, v, t0, d, e, now = t0) => { w.a = at(w, now); w.b = v; w.t0 = t0; w.d = d; w.e = e; };
export const moving = (w, t) => t < w.t0 + w.d;
