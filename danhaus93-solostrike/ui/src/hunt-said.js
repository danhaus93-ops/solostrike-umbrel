// What a share was worth, rising from where it struck in The Hunt (3.9.54). Gavin: "Can it also include the shares
// difficulty? Like you did for the Greenbacks rental card tip the scale?" Words over the picture, for some of the
// pictures are the graphics card's, which has no letters.
import { GOLD } from './share-beat.js';

const LASTS = 1500, MOST = 6;
// 1.2K, 27.5K, 4.09M, 310M: three figures, so that it can be read in passing
export const short = (d) => { const v = Number(d) || 0, [div, u] = v >= 1e15 ? [1e15, 'P'] : v >= 1e12 ? [1e12, 'T'] : v >= 1e9 ? [1e9, 'G'] : v >= 1e6 ? [1e6, 'M'] : v >= 1e3 ? [1e3, 'K'] : [1, '']; const x = v / div; return (div === 1 ? String(Math.round(x)) : String(Number(x.toPrecision(3)))) + u; };
// b: a beat, with its strength f. More than one share in it: how many came with the best one. Without a difficulty, how many they are
export const wordsFor = (b) => (b.d > 0 ? [short(b.d), b.n > 1 ? `+${b.n - 1}` : ''] : [b.n > 1 ? `×${b.n}` : '', '']);

// Where a new one goes so that it doesn't rise through one that is still there: a little to the side or below, for it
// belongs to the place it was struck at. Where that isn't enough, the older ones have to go (over: which), but a great
// one stays, unless the new one is great as well.
// all: [{ x, y, w, h, age in ms, great }], x and y: where the new one is to be, half: half of its width, h: its height
export function clearOfOthers(all, x, y, half, h, W, H, great = false) {
  const top = (at, high, age) => at - high * (0.55 + 1.35 * Math.min(1, age / 1400)), hold = (v) => Math.max(half, Math.min(W - half, v));
  const on = (q, v, u) => { const dx = (q.w / 2 + half + 3) - Math.abs(q.x - v), dy = (q.h + h) * 0.44 - Math.abs(top(q.y, q.h, q.age) - top(u, h, 0)); return q.age < 1400 && dx > 0 && dy > 0 ? dx * dy * (q.great ? 20 : 1) : 0; }, over = (v, u) => all.reduce((n, q) => n + on(q, v, u), 0);
  let best = [hold(x), y], least = over(...best); const low = Math.min(H - h * 0.6, y + h * 1.1);
  for (const [a, u] of [[0.6, y], [-0.6, y], [1.2, y], [-1.2, y], [0, low], [0.6, low], [-0.6, low]]) { const v = hold(x + a * (half + 6)), n = over(v, u); if (n < least) { best = [v, u]; least = n; } }
  return { x: best[0], y: best[1], over: all.flatMap((q, k) => (on(q, ...best) > 0 && (great || !q.great) ? [k] : [])) };
}

// side: the words stand beside x, to its right (1) or left (-1); without it, over it
export function sayShare(box, b, x, y, W, H, side = 0) {
  const [big, more] = wordsFor(b); if (!box || !big) return null;
  const e = document.createElement('span'), a = document.createElement('b'); a.textContent = big; e.append(a);
  if (more) { const i = document.createElement('i'); i.textContent = more; e.append(i); }
  e.className = 'hunt-said' + (b.best ? ' best' : b.f >= GOLD ? ' gold' : ''); e.dir = 'ltr'; e.style.fontSize = `${(Math.min(1.25, Math.max(1, W / 420)) * (14 + 12 * b.f)).toFixed(1)}px`;
  box.append(e); const w = e.offsetWidth / 2 + 3, h = e.offsetHeight, up = h * 1.7;      // it rises that far, and stays inside
  const now = performance.now(), great = !!b.best || b.f >= GOLD, there = [...box.children].filter((c) => c.saidAt && !c.saidAt.gone), { x: px, y: py, over } = clearOfOthers(there.map((c) => ({ ...c.saidAt, age: now - c.saidAt.t })), x + side * w, Math.max(up + h * 0.6, Math.min(H - h * 0.6, y)), w, h, W, H, great);
  for (const i of over) { const c = there[i]; c.saidAt.gone = true; if (c.animate) c.animate([{ opacity: getComputedStyle(c).opacity }, { opacity: 0 }], { duration: 130, fill: 'forwards' }).onfinish = () => c.remove(); else c.remove(); }
  e.saidAt = { x: px, y: py, w: w * 2, h, t: now, great }; e.style.left = `${px.toFixed(1)}px`; e.style.top = `${py.toFixed(1)}px`;
  while (box.childElementCount > MOST) box.firstElementChild.remove(); setTimeout(() => e.remove(), LASTS); return e;
}

// A share that was tapped, in the Nonce Field or the Hash Ticker (3.9.55): whose it is, how good, when it came, and its nonce
// or its hash. It stays for a few seconds, beside a ring round the spot; the next one takes its place
export function tellOf(box, { x, y, head = '', great = false, who = '', ago = '', code = '' }, W, H) {
  if (!box) return null; for (const o of box.querySelectorAll('.hunt-tell, .hunt-ring')) o.remove();
  const ring = document.createElement('span'), e = document.createElement('span'), bit = (tag, text) => { const n = document.createElement(tag); n.textContent = text; n.dir = 'auto'; return n; };
  ring.className = `hunt-ring${great ? ' gold' : ''}`; ring.style.left = `${x.toFixed(1)}px`; ring.style.top = `${y.toFixed(1)}px`;
  e.className = `hunt-tell${great ? ' gold' : ''}`; e.append(bit('b', head), bit('i', [who, ago].filter(Boolean).join(' · ')), bit('code', code)); box.append(ring, e);
  // over it, or under it where there is no room; and inside
  const w = e.offsetWidth, h = e.offsetHeight, top = y - h - 13 >= 2 ? y - h - 13 : Math.min(H - h - 2, y + 13); e.style.left = `${Math.max(3, Math.min(W - w - 3, x - w / 2)).toFixed(1)}px`; e.style.top = `${Math.max(2, top).toFixed(1)}px`;
  setTimeout(() => { ring.remove(); e.remove(); }, 6500); return e;
}
