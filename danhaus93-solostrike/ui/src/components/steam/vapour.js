// The steam from the engine's stack on the node's card (Engine.jsx). "Should the steam pass
// in front and not behind?" (Gavin, Dec 23): it was cut off where the engine's picture ends.
// It has a canvas of its own now, behind the engine but in front of the card's rows, up to
// the title; it leans with the draught and thins out as it climbs, so that what stands
// behind it can be read.
const TAU = Math.PI * 2;
export const MOUTH = [180.6, 26];             // where it comes out, on the engine's sheet (798 wide)
export const LIFE = 6.2, CLIMB = 94;          // seconds, and how fast it goes up (sheet units a second)

// a few billows, each lit from above: many small soft balls in one
function billows(cash, n = 4, S = 96) {
  const lit = cash ? '222,240,232' : '240,231,218', dark = cash ? '70,104,92' : '104,84,66';
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  return Array.from({ length: n }, () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = S; const q = cv.getContext('2d'), R = S / 2;
    const ball = (x, y, r, c, a) => { const g = q.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(0.55, `rgba(${c},${a * 0.42})`); g.addColorStop(1, `rgba(${c},0)`); q.fillStyle = g; q.fillRect(x - r, y - r, 2 * r, 2 * r); };
    for (let i = 0; i < 15; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * R * 0.5, r = R * (0.24 + rnd() * 0.22), x = R + Math.cos(a) * d, y = R + Math.sin(a) * d; ball(x + r * 0.16, y + r * 0.24, r, dark, 0.2); ball(x, y, r, lit, 0.36); }
    q.globalCompositeOperation = 'destination-in'; const m = q.createRadialGradient(R, R, R * 0.3, R, R, R); m.addColorStop(0, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = m; q.fillRect(0, 0, S, S);
    return cv;
  });
}

// how much of a billow is seen at e, 0..1 of its life: at once, then less and less
export const fade = (e) => Math.min(1, e / 0.07) * (1 - e) ** 1.25;

// over the rows, however many billows lie on each other, what stands behind them shows through.
// edge: where the rows begin, from the top of the canvas
export const VEIL = 0.56;
export function veil(g, w, h, edge) {
  const q = g.createLinearGradient(0, edge - 22, 0, edge + 10); q.addColorStop(0, `rgba(0,0,0,${VEIL})`); q.addColorStop(1, '#000');
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'; g.fillStyle = q; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
}

export function vapour(cash) {
  const art = billows(cash), all = []; let beat = 0;
  return {
    get size() { return all.length; },
    // v: how fast the wheel turns (3.1: at full steam)
    step(dt, v) {
      if (v > 0.3) {                          // a chuff with every stroke, a little in between
        beat = (beat + (dt * v) / Math.PI) % 1;
        for (let n = dt * (v / 3.1) * (5 + 21 * Math.max(0, Math.cos(beat * TAU)) ** 3); n > 0; n -= 1) if (Math.random() < n) all.push({ x: (Math.random() - 0.5) * 34, y: 0, r: 18 + Math.random() * 13, up: 0.86 + Math.random() * 0.3, puff: 40 + Math.random() * 50, lean: 0.8 + Math.random() * 0.5, turn: Math.random() * TAU, spin: (Math.random() - 0.5) * 0.7, art: Math.floor(Math.random() * art.length), t: 0, l: LIFE * (0.76 + Math.random() * 0.24) });
      }
      for (let i = all.length - 1; i >= 0; i--) {
        const p = all[i]; p.t += dt; if (p.t > p.l) { all.splice(i, 1); continue; }
        const e = p.t / p.l; p.y -= (CLIMB * p.up * (1 - 0.34 * e) + p.puff * Math.exp(-2.4 * p.t)) * dt; p.x += (5 + 40 * e * p.lean + 7 * Math.sin(p.t * 1.3 + p.turn)) * dt; p.turn += p.spin * dt;
      }
    },
    // on the sheet's scale; top: how far up there is room, as a (negative) height over the mouth
    draw(g, top) {
      for (const p of all) {
        const e = p.t / p.l, r = p.r * (1 + 3.5 * e ** 0.85), edge = Math.max(0, Math.min(1, (p.y - r * 0.6 - top) / 70)), a = 0.78 * fade(e) * edge;
        if (a < 0.004) continue;
        g.save(); g.globalAlpha = a; g.translate(MOUTH[0] + p.x, MOUTH[1] + p.y); g.rotate(p.turn); g.drawImage(art[p.art], -r, -r, 2 * r, 2 * r); g.restore();
      }
    },
  };
}
