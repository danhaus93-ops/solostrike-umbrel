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
const LOUD = {      // bolt: a share's sound while The Hunt shows it as lightning
  btc: { bolt: 5.2, hit: 9.77, best: 1.25, back: 2.27, lost: 2.56, pulse: 1.82, block: 7.9 },
  steam: { bolt: 4.2, hit: 1.16, best: 0.87, back: 1.61, lost: 2.59, pulse: 2.34, block: 4.71 },
  cash: { bolt: 5, hit: 9.1, best: 1.93, back: 2.24, lost: 2.61, pulse: 2.52, block: 3.52 },
};
// A rental's card has a picture of its own, and its shares sound like what is seen there (3.9.54). Gavin: "Shouldnt the
// make it rain rental card sound like an actual tesla coil or electrical of some kind? Not pings!" and "Make each themes
// rental share sound match?" Which card has which: components/mine/MineCard.jsx, components/vault/VaultCard.jsx
const OF_CARDS = { zap: 1.55, mole: 3.1, tumbler: 3.5, iron: 1.75, chips: 4.6, stone: 6.2, crystal: 4.4 };      // by how much each is raised
export const CARD_SOUNDS = Object.keys(OF_CARDS);
// how long each is heard, in seconds, with the room it rings in
export const LASTS = { bolt: 3.5, hit: 3.5, best: 5, back: 4, lost: 4.5, pulse: 6, block: 10, ...Object.fromEntries(CARD_SOUNDS.map((k) => [k, 3.8])) };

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
  // An arc that stays: the bolt's own tearing (below), going on. Each tear is a short burst of noise in a band of its own,
  // and the next one comes when it likes: evenly, a hundred times a second, it was a buzz. Gavin: "No!  The tesla coil
  // sounds like farts!!!", then, of bare sparks: "Should it be close to the lightening strikes but more continuous?"
  let arc = null; const tears = () => {
    if (arc) return arc; const R = ac.sampleRate; arc = ac.createBuffer(1, Math.floor(R * 2.3), R); const d = arc.getChannelData(0); let top = 0;
    for (let i = 0; i < d.length; i += Math.floor(R * rnd(.004, .017))) {
      const deep = Math.random() < .36, w = 2 * Math.PI * (deep ? 380 * 4.2 ** Math.random() : 1500 * 4.6 ** Math.random()) / R, q = Math.sin(w) / 2.4, c = -2 * Math.cos(w), k = (deep ? 1.5 : 1) * rnd(.3, 1) * (Math.random() < .12 ? 1.9 : 1), fall = R * (deep ? rnd(.007, .016) : rnd(.003, .010));
      for (let j = 0, n = Math.floor(fall * 5), x1 = 0, x2 = 0, y1 = 0, y2 = 0; j < n; j++) { const x = (Math.random() * 2 - 1) * k * Math.exp(-j / fall), y = (q * x - q * x2 - c * y1 - (1 - q) * y2) / (1 + q); x2 = x1; x1 = x; y2 = y1; y1 = y; d[(i + j) % d.length] += y; }
    }
    for (const x of d) top = Math.max(top, Math.abs(x)); for (let i = 0; i < d.length; i++) d[i] /= top; return arc;
  };
  const run = (t, d, peak, { rate = 1, pan = 0, send = .3, to = .5 } = {}) => {
    const s = ac.createBufferSource(), g = ac.createGain(), p = panner(ac, pan), r = ac.createGain(); s.buffer = tears(); s.loop = true; s.playbackRate.value = rate; peak *= level; r.gain.value = send;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .003); g.gain.linearRampToValueAtTime(peak * to, t + d * .8); g.gain.exponentialRampToValueAtTime(.0001, t + d + .12); s.connect(g); g.connect(p); p.connect(out); p.connect(r); r.connect(wet); s.start(t, rnd(0, 2)); s.stop(t + d + .2);
  };
  // n small pieces of it, from .. to seconds on, each as long as d, between two pitches
  const bits = (t, n, from, to, d, peak, f0, f1, o = {}) => { for (let i = 0; i < n; i++) noise(t + rnd(from, to), rnd(d * .6, d * 1.4), peak * rnd(.4, 1), rnd(f0, f1), { q: 1.6, a: .001, pan: rnd(-.6, .6), send: .15, ...o }); };
  // a splinter of crystal, falling on others
  const shard = (x, k) => { const f = rnd(2900, 7200), pan = rnd(-.7, .7); noise(x, .004, .22 * k, rnd(5000, 8500), { q: 1.1, a: .0006, pan }); tone(x, f, rnd(.014, .05), .07 * k, { a: .0008, pan, send: .35 }); tone(x, f * rnd(1.45, 1.7), rnd(.01, .03), .04 * k, { a: .0008, pan, send: .3 }); };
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
    // a bolt that comes down close by: a snap, the air tearing, and the bang falling off; with a hum of the coils, or a coin
    bolt(set, t) {
      noise(t, .012, .8, 6200, { type: 'highpass', q: .4, a: .001 }); for (let i = 0; i < 6; i++) noise(t + .01 + i * rnd(.009, .017), .02, rnd(.18, .42) * (1 - i / 8), rnd(2400, 7200), { q: 1.3, a: .001, pan: rnd(-.6, .6) });
      noise(t + .012, .36, .5, 3600, { type: 'lowpass', q: .4, to: 240, send: .5 }); tone(t, 128, .17, .34, { to: 46 });
      if (set === 'steam') for (const f of [100, 201]) tone(t + .02, f, .3, .1, { type: 'sawtooth', lp: [2600, 500], send: .3 });
      if (set === 'cash') coin(t + .07, 2.4);
    },
    // ── the rental cards'. p: how good the share is, 0 to 1
    // Make It Rain: it strikes like the bolt, and the arc stays and goes on tearing at the air, the longer the better the
    // share is. A great one strikes three times on the way, and thunders
    zap(set, t, p) {
      const d = .4 + .8 * p + rnd(0, .08), crack = (x, k) => { noise(x, .012, .8 * k, 6200, { type: 'highpass', q: .4, a: .001 }); noise(x + .006, .3, .46 * k, 3600, { type: 'lowpass', q: .4, to: 240, send: .5 }); };
      crack(t, 1); tone(t, 128, .13, .24, { to: 50 }); run(t + .004, d, .8, { pan: -.3 }); run(t + .012, d * .92, .55, { pan: .4, rate: 1.23 });
      if (p > .5) { crack(t + d * .36, .7); crack(t + d * .66, .85); run(t + d * .66, d * .4, .7, { rate: .86 }); noise(t + .02, 1.1, .5 * p, 700, { type: 'lowpass', q: .3, to: 80, a: .012, send: .7 }); }
    },
    // Break the Block: the pick bites into the crystal and splinters fall; of a great one the crack runs on, and it booms
    crystal(set, t, p) {
      const blow = (x, k) => { noise(x, .008, .8 * k, 4200, { type: 'highpass', q: .5, a: .0006 }); noise(x + .001, .07 + .06 * p, .62 * k, 1500, { q: .55, a: .001, to: 520, send: .35 }); tone(x, 168, .13 + .1 * p, .52 * k, { to: 50, send: .3 }); for (const [f, d, a] of [[1870, .16, .1], [2630, .13, .085], [3910, .1, .06], [5420, .07, .045]]) tone(x + .002, f * rnd(.97, 1.03), d * (1 + p), a * k, { a: .001, send: .5, pan: rnd(-.4, .4) }); };
      blow(t, 1); const n = 5 + Math.round(17 * p); for (let i = 0; i < n; i++) shard(t + .045 + rnd(0, 1) ** 1.5 * (.26 + .5 * p), rnd(.45, 1.1));
      if (p > .5) { for (let i = 0; i < 6; i++) { const x = t + .13 + i * .05 + rnd(0, .012); noise(x, .006, .5 * p, 3000, { q: .7, a: .0006, send: .3, pan: i / 5 - .5 }); noise(x, .03, .32 * p, 1300, { q: .8, a: .001, pan: i / 5 - .5 }); } noise(t + .45, 1.1, .5 * p, 800, { type: 'lowpass', q: .3, to: 80, a: .008, send: .8 }); tone(t + .45, 92, .5, .42 * p, { to: 36, send: .5 }); }
    },
    // The Iron Mole: slower and heavier, iron on rock, and a puff of steam
    mole(set, t, p) {
      bell(t, rnd(300, 330), .4 + .4 * p, .12, [[1, 1], [1.71, .8], [2.62, .6], [3.94, .4], [5.8, .22]], { send: .4, a: .0015 }); const n = 2 + Math.round(3 * p);
      for (let i = 0; i < n; i++) { const x = t + (i ? i * .082 + rnd(-.006, .006) : 0), k = i ? rnd(.55, .8) : 1; noise(x, .007, .5 * k, 1900, { q: .8, a: .0006 }); noise(x, .034, .6 * k, rnd(420, 640), { q: .9, a: .001 }); tone(x, 150, .045, .34 * k, { to: 76 }); tone(x, rnd(820, 960), .05, .08 * k, { a: .001 }); }
      bits(t, 4 + Math.round(9 * p), .08, .3 + .3 * p, .022, .2, 420, 1700); steam(t + .05, .2 + .42 * p, .13 + .09 * p); if (p > .5) noise(t + n * .082, .55, .4 * p, 760, { type: 'lowpass', q: .3, to: 100, a: .006, send: .5 });
    },
    // Crack the Vault, the round one of steel: tumblers as big as fists, and the wheel
    tumbler(set, t, p) {
      const thud = (x, k, f) => { noise(x, .016, .6 * k, 1150, { q: .7, a: .001, send: .3 }); tone(x, f * .74, .09, .5 * k, { to: f * .32, send: .3 }); bell(x, f, .34 + .4 * p, .11 * k, [[1, 1], [1.58, .8], [2.24, .6], [3.7, .4], [5.1, .28]], { send: .5 }); }; thud(t, 1, rnd(255, 275)); thud(t + .085, .55, rnd(330, 370));
      const n = Math.round(1 + 6 * p); for (let i = 0; i < n; i++) { const x = t + .15 + i * .052 + rnd(0, .008); noise(x, .005, .4, 1900, { q: 1.4, a: .0008 }); tone(x, 980, .018, .13, { a: .001 }); }
      if (p > .5) { const x = t + .15 + n * .052 + .04; noise(x, .32, .4 * p, 800, { type: 'lowpass', q: .5, to: 120, send: .6 }); tone(x, 104, .42, .32 * p, { to: 44, send: .4 }); bell(x, 131, 1.2, .1 * p, [[1, 1], [1.5, .7], [2.24, .5], [3.6, .35], [5.2, .2]], { send: .7 }); }
    },
    // Tip the Scales: the pickaxe on the iron weight, and the chains of the pan; a great one throws a weight off
    iron(set, t, p) {
      const f = rnd(690, 820); noise(t, .005, .7, 5600, { type: 'highpass', q: .4, a: .0006 }); noise(t, .016, .4, 2300, { q: .7, a: .001 }); bell(t, f, .4 + .5 * p, .2, [[1, 1], [1.47, .8], [2.09, .6], [2.56, .45], [3.39, .32], [4.6, .2]], { send: .4, a: .001 }); tone(t, 230, .05, .3, { to: 110 });
      for (let i = 0; i < 4 + Math.round(8 * p); i++) { const x = t + rnd(.06, .3 + .3 * p); tone(x, rnd(3200, 6400), rnd(.012, .035), rnd(.03, .07), { a: .001, send: .2, pan: rnd(-.6, .6) }); noise(x, .004, .07, 5200, { q: 1.2, a: .0008 }); }
      if (p > .5) { const x = t + .34; tone(x, 112, .17, .6 * p, { to: 44, send: .4 }); noise(x, .06, .4 * p, 480, { type: 'lowpass', q: .6, send: .4 }); bell(x, 236, .7, .12 * p, [[1, 1], [1.47, .7], [2.56, .45], [4.1, .25]]); }
    },
    // Royal Flush: chips of clay on the pile
    chips(set, t, p) {
      const chip = (x, k) => { const f = rnd(2650, 3500), pan = rnd(-.5, .5); noise(x, .0035, .5 * k, rnd(3600, 5200), { q: .9, a: .0006, send: .12, pan }); tone(x, f, .024, .26 * k, { a: .0008, send: .14, pan }); tone(x, f * 1.72, .015, .13 * k, { a: .0008, send: .1, pan }); tone(x, rnd(560, 720), .02, .2 * k, { a: .001, send: .1, pan }); };
      let x = t; const n = 3 + Math.round(9 * p); for (let i = 0; i < n; i++) { chip(x, i ? .85 - .45 * (i / n) + rnd(-.1, .1) : 1.15); x += rnd(.026, .07) * (1 - .4 * (i / n)); } tone(t, 150, .05, .2, { to: 90 });
      if (p > .5) { for (let i = 0; i < 26; i++) chip(x + i * .0125, .34 + .3 * (i / 26)); for (let i = 0; i < 5; i++) coin(x + .33 + i * .05, 1.1 * p); }
    },
    // Break the Seals: the stone cracks and crumbles; behind a great one a gong answers
    stone(set, t, p) {
      noise(t, .018, .75, 1500, { q: .5, a: .0008 }); noise(t + .002, .13 + .14 * p, .55, 2600, { type: 'lowpass', q: .4, to: 240, send: .35 }); tone(t, 176, .1, .46, { to: 66 }); bits(t, 4 + Math.round(7 * p), .015, .2 + .1 * p, .009, .42, 1300, 4200); bits(t, 5 + Math.round(12 * p), .12, .42 + .4 * p, .022, .13, 700, 2600);
      if (p > .5) { tone(t, 84, .34, .24 * p, { to: 38, send: .3 }); bell(t + .05, 174.6, 2, .08 * p, [[1, 1], [1.49, .7], [2.31, .5], [3.12, .35], [4.4, .2]], { send: .8, a: .02 }); }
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
    // p: the block breaks open on the screen (block/BlockBreaks.jsx, 3.9.55): struck, it gives way a second later, and the
    // fanfare comes with what is in it
    block(set, t, p) {
      let s = t;
      if (p) {
        const L = level; level = OF_CARDS.crystal * (L / LOUD[set].block); play.crystal(set, t + .62, 1); noise(t + .95, .7, .3, 300, { q: .6, to: 1500, a: .62, send: .4 });
        const x = t + 1.62; noise(x, .02, .9, 3800, { type: 'highpass', q: .4, a: .0006 }); noise(x + .003, 1.3, .8, 1700, { type: 'lowpass', q: .3, to: 70, a: .004, send: .8 }); tone(x, 98, .7, .55, { to: 32, send: .5 }); for (let i = 0; i < 40; i++) shard(x + rnd(0, 1) ** 1.6 * 1.1, rnd(.5, 1.3));
        level = L; if (set === 'cash') till(x + .25); s = x + (set === 'cash' ? .6 : .3);
      } else if (set === 'steam') { whistle(t, .9, .26); for (let i = 0; i < 9; i++) noise(t + .15 + i * .085, .02, .16, 2600, { q: 5 }); s = t + 1.05; }
      else if (set === 'cash') { for (let i = 0; i < 26; i++) noise(t + i * .034, .03, .05 + i * .006, 1700, { q: 1.4 }); till(t + .9); s = t + 1.3; }
      else { noise(t, .09, .75, 5200, { type: 'highpass', q: .3, send: .5 }); noise(t + .02, 1.8, .7, 2600, { type: 'lowpass', q: .3, to: 90, send: .7 }); tone(t, 74, 1.1, .2, { to: 38 }); s = t + .55; }
      fanfare(s); for (let i = 0; i < 48; i++) coin(s + .7 + (i / 48) ** .8 * 2.6 + rnd(0, .05), rnd(.4, 1.1), .4);
    },
  };
  return (kind, set, t = ac.currentTime + .03, k = 1, p = 0) => { level = (OF_CARDS[kind] || LOUD[set][kind]) * k; play[kind](set, t, p); level = 1; };
}
export const gainOf = (vol) => (Math.max(0, Math.min(100, vol)) / 100) ** 1.5 * 1.3;

// ── The page's own context ─────────────────────────────────────────────────────
// A browser lets a page be heard only once somebody has tapped it: ready() is called from a tap. In between it rests,
// or the phone's audio would stay awake for a share now and then.
// A phone can take the sound away for good (a call, another app, the page a while in the background): then the context
// can't be woken, or it says that it runs and its clock stands still. That is asked twice, as a loudspeaker on Bluetooth
// takes its time. Then the page says that it needs a tap ("ls-mute", Sounds.jsx), and the tap makes a new one (3.9.56)
let ac = null, out = null, ring = null, rest = 0, rested = false, last = {}, dead = false, eye = 0;
const lost = () => { if (document.visibilityState === 'hidden') return; dead = true; try { window.dispatchEvent(new Event('ls-mute')); } catch (_) { /* nobody listens */ } };
const watch = (ms, more = 1) => {
  if (eye || !ac) return; const mine = ac, was = mine.currentTime;
  eye = setTimeout(() => { eye = 0; if (ac !== mine || rested || (mine.state === 'running' && mine.currentTime !== was)) return; if (more) watch(ms, more - 1); else lost(); }, ms);
};
const Ctx = () => (typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null);
export function ready() {
  if (dead && ac) { const p = ac.close(); if (p && p.catch) p.catch(() => {}); ac = null; } dead = false;
  if (!ac) { const C = Ctx(); if (!C) return false; try { ac = new C(); out = desk(ac, ac.destination); ring = voices(ac, out); } catch (_) { ac = null; return false; } }
  if (ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } rested = false; nap(2); watch(900); return true;
}
// a tap anywhere, while the sounds are on: needed the first time, and after a call or another app took the sound away. The
// end of a swipe is none: no browser takes it for one
export function tapped() { const u = navigator.userActivation; if ((!u || u.isActive) && (!ac || dead || (ac.state !== 'running' && !rested))) ready(); }
// can it be heard? Not before the first tap (or after a call, until the next one)
export const awake = () => !!ac && !dead && (ac.state === 'running' || rested);
const nap = (secs) => { clearTimeout(rest); rest = setTimeout(() => { if (ac && ac.state === 'running') { rested = true; const p = ac.suspend(); if (p && p.catch) p.catch(() => {}); } }, secs * 1000 + 1500); };
// at: when it is due (performance.now()), if that is still to come: a share's, which has to be heard as it strikes. The
// audio is woken now and the sound put to that moment, less the time it takes to the ear. k: how loud, of 1; how:
// 'bolt' for a share that is seen as lightning, or the sound of a rental's card (OF_CARDS), with how good it was. → was it heard?
export async function sound(kind, set, { vol = 70, k = 1, at = 0, how = '', good = 0 } = {}) {
  const clock = () => performance.now(); if (!ac || !ring) return false; if (kind === 'hit' && at && at - (last.hit ?? -1e9) < 300) return false; last[kind] = at || clock();
  try { if (ac.state !== 'running') await Promise.race([ac.resume(), new Promise((ok) => setTimeout(ok, 700))]); } catch (_) { /* seen below */ }
  rested = false; if (!ac || ac.state !== 'running') { nap(3); watch(900); return false; } dead = false; watch(400);
  const wait = at ? Math.max(0, at - clock()) / 1000 : 0, way = Math.min(0.3, Number(ac.outputLatency) || Number(ac.baseLatency) || 0);
  const made = kind === 'hit' && (how === 'bolt' || OF_CARDS[how]) ? how : kind; out.gain.value = gainOf(vol); ring(made, set, wait > 0 ? ac.currentTime + Math.max(0.005, wait - way) : undefined, k, good); nap(LASTS[made] + wait);
  const told = () => { try { window.dispatchEvent(new CustomEvent('ls-sound', { detail: { kind, set, how, k } })); } catch (_) { /* nobody listens */ } }; if (wait > 0) setTimeout(told, wait * 1000); else told(); return true;
}
