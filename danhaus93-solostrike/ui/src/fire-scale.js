// How high Firepower's line stands (3.9.54): on its card, on the computer page and on the wall.
//
// Gavin, of the computer page, his line along the floor: "I think it shouldn't be flat!" It was measured by the highest
// of the pool's own averages, and seven days after a hashrate rental 7D still had it: 416 TH/s, beside the 1.19 TH/s he
// mines at home. In LoneStrike Cash, whose pool had started over, the same number was 5.58 TH/s under a rental's tower.
//
// So: the peak is the highest point of what is drawn, and your own miners set the height. A rental is a tower that goes
// out through the top, and how high it went stands beside it (components/FireTowers.jsx). While one mines, it is what
// there is to see, and everything is to scale.
const FAR = 4, ROOM = 1.15, TOWER = 1.75;     // so many times what is usual here is a rental; the picture's height, in heights of the line, and with a tower in it
const MINE = 1.6;                             // up to here it is your own miners: a rental's way up and down is not

// values: what is drawn, the newest last; usual: what the pool makes otherwise (usualHr, cards/stats.js)
// → { top: your line's highest, peak: the highest there is, room: the picture's height, over: [{ from, to, peak }]: the towers }
export function fireScale(values, usual = 0) {
  const v = (values || []).map((x) => (Number.isFinite(x) ? x : 0)), n = v.length, peak = Math.max(0, ...v), all = { top: peak, peak, room: ROOM, over: [] };
  if (n < 5 || !(usual > 0) || !(peak > FAR * usual) || v[n - 1] > FAR * usual) return all;
  const own = v.filter((x) => x > 0 && x <= MINE * usual); if (own.length < Math.max(3, n * 0.15)) return all;
  const top = Math.max(...own), lid = top * ROOM, over = [];
  for (let i = 0; i < n; i++) {
    if (v[i] <= lid) continue; let to = i; while (to + 1 < n && v[to + 1] > lid) to++;
    const last = over[over.length - 1], high = Math.max(...v.slice(i, to + 1));
    if (last && i - last.to <= Math.max(2, n * 0.02)) { last.to = to; last.peak = Math.max(last.peak, high); } else over.push({ from: i, to, peak: high });      // a short dip in it
    i = to;
  }
  return { top, peak, room: TOWER, over: over.filter((o) => o.peak > FAR * usual) };
}
// what is drawn: a little out of the picture at most, or the line's fill would be stretched as high as the rental
export const drawnAt = (x, scale) => Math.min(x, scale.top * scale.room * 1.1);
// a tower fades towards the top, over the highest of your own points. px: where the picture begins
export const fadeOut = (scale, px = 0) => (scale.over.length ? { WebkitMaskImage: `linear-gradient(to bottom, transparent ${px}px, #000 calc(${px}px + 26%))`, maskImage: `linear-gradient(to bottom, transparent ${px}px, #000 calc(${px}px + 26%))` } : null);
