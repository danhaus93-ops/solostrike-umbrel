// The hall behind the cards in the Steampunk theme (3.9.37). His painting of it is the
// page's background (global.css); this is what moves in it: the great gear turns, the
// lamps flicker, steam drifts, and in the corners a train of gears runs, each tooth in
// the other's gap. All of it is a few pictures turned by CSS, nothing is drawn. In
// Performance Mode, or with less motion asked for, it is there and stands still.
import { IS_CASH } from '../../coin.js';
import { calm } from './calm.js';

const PIC = IS_CASH ? { a: '/steam/gear-a-cash.webp?v=b54e9f34', b: '/steam/gear-b-cash.webp?v=c028b674', c: '/steam/gear-c-cash.webp?v=69df93c6', great: '/steam/hall-gear-cash.webp?v=88ac18ac' }
  : { a: '/steam/gear-a.webp?v=6ef98d52', b: '/steam/gear-b.webp?v=8558dab9', c: '/steam/gear-c.webp?v=8b100a38', great: '/steam/hall-gear.webp?v=248c31c1' };
// a gear's teeth, its outside against gear-a's (so that all teeth are one size), and how
// much of that is out to the middle of its teeth
const KIND = { a: { n: 36, r: 1, p: 0.966 }, b: { n: 18, r: 0.5166, p: 0.935 }, c: { n: 28, r: 0.7847, p: 0.9575 } };
const rad = Math.PI / 180, mod = (x, m) => ((x % m) + m) % m;

// list: [kind, the gear it runs on, where on it (degrees, clockwise from the right)]; the
// first one stands at 0, 0. → [{ kind, x, y, r, turn, dir, n }], in gear-a's outsides
export function train(list) {
  const out = [];
  for (const [kind, on, at] of list) {
    const k = KIND[kind], P = out[on];
    if (!P) { out.push({ kind, x: 0, y: 0, r: k.r, turn: 0, dir: 1, n: k.n }); continue; }
    const q = KIND[P.kind], d = q.r * q.p + k.r * k.p, pp = 360 / q.n, pk = 360 / k.n;
    const u = mod((at - P.turn) / pp, 1);                                        // half: a tooth of the other one is there
    out.push({ kind, x: P.x + d * Math.cos(at * rad), y: P.y + d * Math.sin(at * rad), r: k.r, turn: mod(at + 180 - pk * mod(0.5 - u, 1), 360), dir: -P.dir, n: k.n });
  }
  return out;
}
const TRAINS = [['right', [['a'], ['b', 0, 222], ['c', 1, 182], ['b', 0, 118], ['b', 0, 287]]], ['left', [['c'], ['b', 0, 310], ['a', 1, 338]]], ['low', [['c'], ['b', 0, 12], ['a', 1, 40]]]];      // left: on a phone; low: on a wide screen
const LAMPS = [[17.6, 34.2, 9, 0], [83.6, 31.4, 9, 1.3], [15.6, 53, 6, 2.1], [22, 23.8, 7, 3.4]];                // in the painting, %
const STEAM = [[14, 72, 30, 0, 13], [84, 56, 26, 4, 15], [30, 66, 34, 7, 17], [72, 76, 30, 2.5, 14], [92, 40, 24, 9, 16]];

const el = (cls, css, parent) => { const e = document.createElement('i'); e.className = cls; if (css) e.style.cssText = css; if (parent) parent.appendChild(e); return e; };
export function mountHall() {
  const hall = el('', ''); hall.id = 'ls-hall'; hall.setAttribute('aria-hidden', 'true'); if (calm()) hall.setAttribute('data-still', '');
  const wall = el('ls-hall-wall', '', hall);
  el('ls-hall-great', `background-image:url(${PIC.great})`, wall);
  for (const [x, y, s, t] of LAMPS) el('ls-hall-lamp', `left:${x}%;top:${y}%;width:${s * 2.4}%;animation-delay:${-t}s`, wall);
  for (const [side, list] of TRAINS) {
    const box = el(`ls-hall-train ls-hall-${side}`, '', hall);
    for (const g of train(list)) {
      const w = el('', `position:absolute;left:calc(var(--u) * ${(g.x - g.r).toFixed(4)});top:calc(var(--u) * ${(g.y - g.r).toFixed(4)});width:calc(var(--u) * ${(2 * g.r).toFixed(4)});height:calc(var(--u) * ${(2 * g.r).toFixed(4)});transform:rotate(${g.turn.toFixed(3)}deg)`, box);
      el('ls-hall-gear', `background-image:url(${PIC[g.kind]});animation-duration:${g.n * 2.6}s;animation-direction:${g.dir > 0 ? 'normal' : 'reverse'}`, w);
    }
  }
  for (const [x, y, s, t, d] of STEAM) el('ls-hall-steam', `left:${x}%;top:${y}%;width:${s}vmax;animation-duration:${d}s;animation-delay:${-t}s`, hall);
  document.body.insertBefore(hall, document.body.firstChild);
  return hall;
}
