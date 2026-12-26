// The sounds themselves (3.9.51), made on the spot: there are no recordings, so there is nothing to load and nobody
// to ask. voices(ac, out) gives the players of one audio context; the rest keeps one context for the page.

// volume, then evening out, then a soft ceiling: nothing can crackle, however loud
export function desk(ac, to) {
  const vol = ac.createGain(), even = ac.createDynamicsCompressor(), less = ac.createGain(), soft = ac.createWaveShaper(), curve = new Float32Array(2049);
  even.threshold.value = -14; even.ratio.value = 7; even.attack.value = .002; even.knee.value = 12; less.gain.value = 1 / 3;
  for (let i = 0; i < 2049; i++) curve[i] = Math.tanh((i / 1024 - 1) * 3) * .97;
  soft.curve = curve; vol.connect(even); even.connect(less); less.connect(soft); soft.connect(to); return vol;
}
const panner = (ac, pan) => { if (!ac.createStereoPanner) return ac.createGain(); const p = ac.createStereoPanner(); p.pan.value = pan; return p; };

// how much each has to be raised, so that none is much louder or softer than it should be (measured)
const LOUD = {
  btc: { hit: 9.77, best: 1.25, back: 2.27, lost: 2.56, pulse: 1.82, block: 7.9 },
  steam: { hit: 1.16, best: 0.87, back: 1.61, lost: 2.59, pulse: 2.34, block: 4.71 },
  cash: { hit: 9.1, best: 1.93, back: 2.24, lost: 2.61, pulse: 2.52, block: 3.52 },
};
// how long each is heard, in seconds, with the room it rings in
export const LASTS = { hit: 3.5, best: 5, back: 4, lost: 4.5, pulse: 6, block: 10 };

export function voices(ac, out) {
  const len = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.4; }
  const room = ac.createConvolver(), wet = ac.createGain(); room.buffer = ir; wet.gain.value = .55; wet.connect(room); room.connect(out);
  const hiss = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const rnd = (a, b) => a + Math.random() * (b - a); let level = 1;
  const end = (node, g, t, a, d, peak, pan, send) => {
    peak *= level; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(peak, .0002), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d);
    const p = panner(ac, pan); node.connect(g); g.connect(p); p.connect(out); if (send) { const s = ac.createGain(); s.gain.value = send; p.connect(s); s.connect(wet); }
  };
  const tone = (t, f, d, peak, { to, a = .003, type = 'sine', send = .25, lp, pan = 0, wob = 0 } = {}) => {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    if (wob) { const v = ac.createOscillator(), k = ac.createGain(); v.frequency.value = 5.6; k.gain.value = f * wob; v.connect(k); k.connect(o.frequency); v.start(t); v.stop(t + a + d + .1); }
    let n = o; if (lp) { const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(lp[0], t); q.frequency.exponentialRampToValueAtTime(lp[1], t + d); o.connect(q); n = q; }
    end(n, g, t, a, d, peak, pan, send); o.start(t); o.stop(t + a + d + .1);
  };
  const noise = (t, d, peak, f, { q = 1, to, a = .002, type = 'bandpass', send = .2, pan = 0 } = {}) => {
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = hiss; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d);
    s.connect(b); end(b, g, t, a, d, peak, pan, send); s.start(t, rnd(0, 1)); s.stop(t + a + d + .1);
  };
  const bell = (t, f, d, peak, parts = [[1, 1], [2, .5], [2.76, .35], [4.07, .22], [5.4, .12]], o = {}) => { for (const [m, k] of parts) tone(t, f * m, d / Math.sqrt(m), peak * k, { send: .45, ...o }); };
  const coin = (t, k = 1, send = .3) => { const f = rnd(3100, 4700), p = rnd(-.7, .7); for (const [m, x] of [[1, 1], [1.52, .7], [2.26, .4]]) tone(t, f * m, rnd(.07, .2), .05 * k * x, { send, pan: p }); };
  const brass = (t, f, d, peak) => { for (const x of [-7, 0, 7]) tone(t, f * 2 ** (x / 1200), d, peak / 3, { type: 'sawtooth', a: .03, lp: [Math.min(9000, f * 7), f * 1.6], send: .5, pan: x / 14 }); };
  const steam = (t, d, peak) => { noise(t, d, peak, 5200, { q: .6, a: .04, send: .4 }); noise(t, d, peak * .5, 2400, { q: 1.2, a: .05, send: .4 }); };
  const whistle = (t, d, peak) => { for (const f of [587, 740, 880]) tone(t, f, d, peak / 3, { type: 'square', a: .09, lp: [1900, 1500], wob: .004, send: .7 }); steam(t, d * .9, peak * .16); };
  const till = (t) => { noise(t, .035, .3, 2600, { q: 2 }); noise(t + .07, .05, .34, 1500, { q: 2 }); bell(t + .13, 2093, .9, .13); bell(t + .21, 2637, 1.1, .15); };
  const fanfare = (t) => {
    for (const [x, f, d] of [[0, 392, .16], [.17, 392, .16], [.34, 392, .16], [.51, 523.3, .52], [1.02, 659.3, .3], [1.33, 784, 1.9]]) brass(t + x, f, d, .3);
    for (const [x, f, d] of [[.51, 261.6, .5], [.51, 329.6, .5], [1.33, 261.6, 1.8], [1.33, 392, 1.8], [1.33, 523.3, 1.8]]) brass(t + x, f, d, .17);
    for (const x of [.51, 1.33]) { tone(t + x, 110, .5, .16, { to: 70, send: .4 }); noise(t + x, .9, .05, 7000, { type: 'highpass', q: .4, send: .5 }); }
  };
  const play = {
    // a pickaxe on rock; a hammer on an anvil; a till's key and two coins
    hit(set, t) {
      if (set === 'steam') { noise(t, .02, .3, 3000, { q: .7 }); bell(t, 940, 1.1, .2, [[1, 1], [1.41, .7], [2.09, .6], [2.95, .35], [4.2, .2]]); tone(t, 150, .1, .4, { to: 60 }); return; }
      if (set === 'cash') { noise(t, .05, .32, 700, { q: .8 }); coin(t + .01, 3); coin(t + .06, 1.6); tone(t, 170, .08, .3, { to: 80 }); return; }
      noise(t, .028, .55, 3400, { q: .6 }); for (const [f, d, k] of [[2350, .22, .15], [3420, .3, .12], [5180, .18, .08], [6900, .12, .05]]) tone(t, f, d, k); tone(t, 160, .1, .5, { to: 55 });
      for (let i = 0; i < 6; i++) noise(t + rnd(.07, .32), .018, rnd(.03, .1), rnd(1800, 5200), { q: 3, pan: rnd(-.6, .6) });
    },
    // two bells and a run upwards; the hall's bell twice; the till opens
    best(set, t) {
      if (set === 'steam') { bell(t, 740, 1.7, .26); bell(t + .32, 740, 2.1, .28); steam(t + .5, .7, .1); return; }
      if (set === 'cash') { till(t); for (let i = 0; i < 7; i++) coin(t + .3 + i * .055, 1.2); return; }
      bell(t, 1174.7, .9, .2); bell(t + .15, 1760, 1.6, .24); for (let i = 0; i < 6; i++) tone(t + .28 + i * .06, 2349 * 2 ** ([0, 4, 7, 12, 16, 19][i] / 12), .35, .035, { send: .6, pan: i / 4 - .6 });
    },
    back(set, t) { [523.3, 659.3, 784].forEach((f, i) => (set === 'steam' ? bell(t + i * .1, f, .6, .16) : tone(t + i * .095, f, .3, .24, { type: 'triangle', send: .3 }))); if (set === 'steam') steam(t + .28, .35, .07); if (set === 'cash') coin(t + .3, 2); },
    lost(set, t) { [784, 622.3, 440].forEach((f, i) => tone(t + i * .19, f, .42, .26, { type: 'triangle', lp: [2600, 900], send: .4 })); if (set === 'steam') steam(t + .4, 1.1, .1); },
    // thunder far away; a train far away; somebody else's coins
    pulse(set, t) {
      if (set === 'steam') { whistle(t, .5, .13); whistle(t + .62, 1.1, .15); return; }
      if (set === 'cash') { for (let i = 0; i < 16; i++) coin(t + i * rnd(.04, .07), .9, .9); bell(t + .1, 1046.5, 1.6, .07, undefined, { send: 1 }); return; }
      noise(t, 2, .3, 1900, { type: 'lowpass', q: .3, to: 180, a: .05, send: .9 }); for (const [x, f, k] of [[.12, 820, .16], [.42, 560, .2], [.78, 640, .13], [1.15, 430, .12]]) noise(t + x, .55, k, f, { q: .9, a: .08, to: f * .55, send: .9 }); bell(t + .5, 587.3, 1.9, .1, undefined, { send: 1 });
    },
    // the strike, the whistle or the banknote counter, then the fanfare, and coins all the while
    block(set, t) {
      let s = t;
      if (set === 'steam') { whistle(t, .9, .26); for (let i = 0; i < 9; i++) noise(t + .15 + i * .085, .02, .16, 2600, { q: 5 }); s = t + 1.05; }
      else if (set === 'cash') { for (let i = 0; i < 26; i++) noise(t + i * .034, .03, .05 + i * .006, 1700, { q: 1.4 }); till(t + .9); s = t + 1.3; }
      else { noise(t, .09, .75, 5200, { type: 'highpass', q: .3, send: .5 }); noise(t + .02, 1.8, .7, 2600, { type: 'lowpass', q: .3, to: 90, send: .7 }); tone(t, 74, 1.1, .2, { to: 38 }); s = t + .55; }
      fanfare(s); for (let i = 0; i < 48; i++) coin(s + .7 + (i / 48) ** .8 * 2.6 + rnd(0, .05), rnd(.4, 1.1), .4);
    },
  };
  return (kind, set, t = ac.currentTime + .03, k = 1) => { level = LOUD[set][kind] * k; play[kind](set, t); level = 1; };
}
export const gainOf = (vol) => (Math.max(0, Math.min(100, vol)) / 100) ** 1.5 * 1.3;

// ── The page's own context ─────────────────────────────────────────────────────
// A browser lets a page be heard only once somebody has tapped it: ready() is called from a tap. In between it rests,
// or the phone's audio would stay awake for a share now and then
let ac = null, out = null, ring = null, rest = 0, rested = false, last = {};
const Ctx = () => (typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null);
export function ready() {
  if (!ac) { const C = Ctx(); if (!C) return false; try { ac = new C(); out = desk(ac, ac.destination); ring = voices(ac, out); } catch (_) { ac = null; return false; } }
  if (ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } rested = false; nap(2); return true;
}
// a tap anywhere, while the sounds are on: needed the first time, and after a call or another app took the sound away
export function tapped() { if (!ac || (ac.state !== 'running' && !rested)) ready(); }
const nap = (secs) => { clearTimeout(rest); rest = setTimeout(() => { if (ac && ac.state === 'running') { rested = true; const p = ac.suspend(); if (p && p.catch) p.catch(() => {}); } }, secs * 1000 + 1500); };
// soft: a share among many. → was it heard?
export async function sound(kind, set, { vol = 70, soft = false } = {}) {
  if (!ac || !ring) return false; const now = Date.now(); if (kind === 'hit' && soft && now - (last.hit || 0) < 1200) return false; last[kind] = now;
  try { if (ac.state !== 'running') await Promise.race([ac.resume(), new Promise((ok) => setTimeout(ok, 700))]); } catch (_) { /* seen below */ }
  rested = false; if (ac.state !== 'running') return false;      // the next tap wakes it
  out.gain.value = gainOf(vol); ring(kind, set, undefined, soft ? 0.45 : 1); nap(LASTS[kind]);
  try { window.dispatchEvent(new CustomEvent('ls-sound', { detail: { kind, set } })); } catch (_) { /* nobody listens */ } return true;
}
