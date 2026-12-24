// What Pulse's decks that are built in 3D (forge.js) have in common: the floors and the walls
// between them, the shadows on them, which way a thing turns, and when nothing needs to be
// drawn again. High Roller's casino (casino.js) and Jade Temple (ruins.js) stand on it.
import { Shape, createForge, mat } from './forge.js';

const TAU = Math.PI * 2;
const BLACK = mat('#000000');
const PATCH = () => new Shape().quad([[-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5]], [0, 1, 0], BLACK);
const DISC = () => { const s = new Shape(), n = 96, m = mat('#ffffff', 0, 0.42, 0, 1), c = s.p([0, 0, 0], [0, 1, 0], m, 0.5, 0.5); let a = null; for (let i = 0; i <= n; i++) { const t = (i / n) * TAU, q = s.p([Math.cos(t), 0, Math.sin(t)], [0, 1, 0], m, 0.5 + 0.5 * Math.cos(t), 0.5 + 0.5 * Math.sin(t)); if (a != null) s.tri(c, a, q); a = q; } return s; };

// parts: how each thing is built, by name; paint: its paintings, by name, each made when `ready`
// says something else; rim, foot: the edge of a floor and the foot of the lowest, as lathe
// outlines [[how far out, how high]...] and what they are made of
export function createStage({ parts, paint, rim, foot, bays = 0.5 }) {
  const F = createForge(); if (!F) return null;
  const kept = {}, P = {}; let at = null, last = 0, seen = '', was = null, rest = false;
  const shape = (k, make) => kept[k] || (kept[k] = F.shape(make()));
  const S = (k, a) => shape(a == null ? k : `${k}|${a}`, () => (k === 'patch' ? PATCH() : k === 'disc' ? DISC() : parts[k](a)));
  const ring = ([P0, m], R, k) => shape(k + R.toFixed(3), () => new Shape().turned(0, 0, 0, P0.map(([x, y]) => [R + x, y]), m, 96));
  const wall = (R, H) => shape(`wall${R.toFixed(3)}${H.toFixed(2)}`, () => new Shape().turned(0, 0, 0, [[R - 0.012, -H], [R - 0.012, -0.05]], mat('#ffffff', 0, 0.96, 0, 1), 96, Math.max(10, Math.round((R * TAU) / (H * bays)))));
  return {
    F, S, P,
    // a new picture. false: the last one is still good (nobody turns it and it is a moment old,
    // a big tower's a little longer; or `idle`: nothing in it moves or shines, and it was drawn so)
    begin(E, t, ready, idle = false) {
      const now = ready(), view = `${E.yaw}|${E.zoom}|${E.cs.p}|${E.at(0, 0, 0).y}|${E.W}x${E.H}@${E.D}|${now}`;
      if (E.pools === was && view === seen && ((idle && rest) || t - last < (E.pools.length > 9 ? 30 : 15))) return false;
      was = E.pools; seen = view; rest = idle; if (now !== at) { at = now; for (const k of Object.keys(paint)) { const [cv, wrap] = paint[k](now) || []; if (cv) P[k] = F.painting(cv, !!wrap); } }
      F.begin(E);
      E.floors.forEach((f, i) => { const y = f.y; F.draw(S('disc'), { y, stretch: [f.R, 1, f.R], painting: P.floor }); F.draw(ring(rim, f.R, 'ring'), { y }); if (i === E.floors.length - 1) F.draw(ring(foot, f.R, 'foot'), { y }); else F.draw(wall(f.R, E.tall), { y, painting: P.bay }); });
      F.flush(); return true;
    },
    // how long since the last picture, for what turns by itself
    step(t) { const d = Math.min(60, t - last); last = t; return d; },
    shade(x, y, z, w, d, turn, dark) { F.draw(S('patch'), { x, y: y + 0.0025, z, stretch: [w, 1, d], turn, glow: dark }); },
    // things look at you, those at the side a little less: they turn as the deck does, and never show their backs
    facing(E, a, much = 0.95) { const v = Math.PI / 2 - E.yaw; return v + much * Math.sin(a - v); },
    lost: F.lost, destroy: F.destroy, canvas: F.canvas,
  };
}
// a point of a thing that stands at x, z, turned by `turn`: from its own measures to the deck's
export const from = (x, z, turn, k, [a, b]) => [x + (a * Math.sin(turn) + b * Math.cos(turn)) * k, z + (b * Math.sin(turn) - a * Math.cos(turn)) * k];
