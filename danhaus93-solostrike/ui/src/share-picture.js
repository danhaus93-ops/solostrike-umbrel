// Pictures to share (3.9.51): the big moments, drawn 1080 by 1350 on Gavin's paintings, as the Year
// in Review's is: your best share, your block, a rental's shot at one, and a trophy. What they say is
// worked out by whoever asks for one; the words come translated. Shown by components/ShareButton.jsx.
import { APP_NAME, IS_CASH } from './coin.js';
import { fmtDiff, fmtHr, fmtNum, ltr } from './components/cards/num.js';
import { smallPct } from './components/cards/stats.js';
import { CELL, glassColour, trophyPicture } from './trophy-art.js';
import { COINS } from './themeCoins.js';
import { when } from './words.js';

const W = 1080, H = 1350;
const ART = {
  strike: IS_CASH ? '/share/strike-cash.webp?v=5ececd81' : '/share/strike.webp?v=0eb53599', block: IS_CASH ? '/share/block-cash.webp?v=f7b0aff3' : '/share/block.webp?v=94d38e93',
  icon: '/icon-192.png?v=2', bill: '/cash-bill.png', rig: '/mine/rig.webp?v=080e0116', rock: '/mine/rock.webp?v=230c1e1d', sky: '/mine/sky.webp?v=9b722d1c', drill: '/mine/drill.webp?v=2f91e32b', heap: '/mine/heap.webp?v=e553ea1c',
};
// the paintings are gold in LoneStrike and green in LoneStrike Cash, whatever theme the dashboard wears: so are the words
const C = IS_CASH ? { a: '#34D399', rgb: '52,211,153', t: '#EFFFF8', s: '#A6DCC4', top: '#D9FFEF', low: '#12996A' } : { a: '#F5A623', rgb: '245,166,35', t: '#FFF3DC', s: '#DCCBAE', top: '#FFF0B8', low: '#D98A1C' };

const got = new Map();
const pic = (url) => { if (!got.has(url)) got.set(url, new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { got.delete(url); r(null); }; i.src = url; })); return got.get(url); };
const day = (t) => when(t || Date.now(), { month: 'long', day: 'numeric', year: 'numeric' });
const seed = (n) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };

function begin() {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), css = getComputedStyle(document.documentElement), v = (n, d) => css.getPropertyValue(n).trim() || d;
  g.direction = document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr'; g.fillStyle = '#060708'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.textBaseline = 'alphabetic';
  return { c, g, fd: v('--fd', 'sans-serif'), fm: v('--fm', 'monospace') };
}
const paint = async (g, url) => { const i = await pic(url); if (i) g.drawImage(i, 0, 0, W, H); };
// a soft dark patch behind the words
function shade(g, x, y, rx, ry, a) {
  g.save(); g.translate(x, y); g.scale(rx, ry); const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  f.addColorStop(0, `rgba(4,4,5,${a})`); f.addColorStop(0.6, `rgba(4,4,5,${a * 0.75})`); f.addColorStop(1, 'rgba(4,4,5,0)'); g.fillStyle = f; g.fillRect(-1, -1, 2, 2); g.restore();
}
// a line of words, made smaller until it fits
function text(g, s, x, y, font, fill, max = 940) { g.font = font; const w = g.measureText(s).width, k = w > max ? max / w : 1; g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = fill; g.fillText(s, 0, 0); g.restore(); }
function big(o, s, y, size) {
  const g = o.g, f = g.createLinearGradient(0, -size * 0.75, 0, 0); f.addColorStop(0, C.top); f.addColorStop(0.5, C.a); f.addColorStop(1, C.low);
  g.save(); g.shadowColor = `rgba(${C.rgb},.55)`; g.shadowBlur = 46; text(g, s, W / 2, y, `700 ${size}px ${o.fd}`, f, 900); g.restore();
}
// the frame, and whose it is
async function sign(o, tt, strip = false) {
  const g = o.g; g.textAlign = 'center';
  if (strip) { const f = g.createLinearGradient(0, H - 230, 0, H); f.addColorStop(0, 'rgba(4,4,5,0)'); f.addColorStop(0.5, 'rgba(4,4,5,.88)'); f.addColorStop(1, 'rgba(4,4,5,.95)'); g.fillStyle = f; g.fillRect(0, H - 230, W, 230); }
  g.strokeStyle = C.a; g.globalAlpha = 0.55; g.lineWidth = 3; g.strokeRect(28, 28, W - 56, H - 56); g.globalAlpha = 1;
  const i = await pic(ART.icon), s = `${APP_NAME} · ${tt('solo mining on my own node')}`; let size = 31; g.font = `600 ${size}px ${o.fd}`; while (g.measureText(s).width > W - 230 && size > 18) g.font = `600 ${--size}px ${o.fd}`;
  const w = g.measureText(s).width; if (i) { const x = W / 2 - w / 2 - 34, y = H - 108; g.save(); g.beginPath(); if (g.roundRect) g.roundRect(x, y, 52, 52, 13); else g.rect(x + 2, y + 2, 48, 48); g.clip(); g.drawImage(i, x - 1, y - 1, 54, 54); g.restore(); } g.fillStyle = C.t; g.fillText(s, W / 2 + 28, H - 71); return o.c;
}
// (from right to left, a name and a date each keep to themselves)
const line = (...a) => a.filter(Boolean).map((s) => (document.documentElement.dir === 'rtl' ? `\u2068${s}\u2069` : s)).join(' · ');

// your best share: { best, need (the network's difficulty), who, hr, at }
export async function drawBest({ best, need, who, hr, at }, tt) {
  const o = begin(), g = o.g; await paint(g, ART.strike); shade(g, W / 2, 930, 820, 330, 0.62); g.textAlign = 'center';
  text(g, tt('MY BEST SHARE YET'), W / 2, 782, `600 44px ${o.fd}`, C.s); big(o, fmtDiff(best), 948, 196);
  text(g, best >= need ? tt('enough for a block') : tt('{p} of a block').replace('{p}', smallPct((100 * best) / need)), W / 2, 1022, `400 42px ${o.fm}`, C.t);
  const x0 = 130, x1 = W - 130, y = 1070, k = Math.max(0.03, Math.min(1, (Math.log10(best) - 6) / (Math.log10(need) - 6))), bar = (w, f) => { g.fillStyle = f; g.beginPath(); if (g.roundRect) g.roundRect(x0, y, w, 24, 12); else g.rect(x0, y, w, 24); g.fill(); };
  bar(x1 - x0, `rgba(${C.rgb},.24)`); bar((x1 - x0) * k, C.a); const coin = await pic((IS_CASH ? COINS.bch.cash : COINS.btc.classic)[1]); if (coin) g.drawImage(coin, x0 + (x1 - x0) * k - 40, y - 28, 80, 80);
  g.textAlign = 'left'; text(g, tt('first share'), x0, y + 68, `400 28px ${o.fm}`, C.s, 380); g.textAlign = 'right'; text(g, `${tt('one block')}, ${fmtDiff(need)}`, x1, y + 68, `400 28px ${o.fm}`, C.s, 400); g.textAlign = 'center';
  text(g, line([who, hr > 0 && fmtHr(hr)].filter(Boolean).join(', '), day(at)), W / 2, 1196, `400 32px ${o.fm}`, C.t); return sign(o, tt);
}

// your block: { height, paid ("3.158 BTC"), who, hr, at }
export async function drawBlock({ height, paid, who, hr, at }, tt) {
  const o = begin(), g = o.g; await paint(g, ART.block); shade(g, W / 2, 985, 800, 300, 0.55); g.textAlign = 'center'; big(o, tt('I FOUND A BLOCK'), 922, 124);
  if (height) text(g, ltr(`#${fmtNum(height)}`), W / 2, 1006, `600 58px ${o.fd}`, C.t); if (paid) text(g, tt('{n}, all mine').replace('{n}', ltr(paid)), W / 2, 1084, `600 48px ${o.fd}`, C.t);
  text(g, line([who, hr > 0 && fmtHr(hr)].filter(Boolean).join(', '), day(at)), W / 2, 1158, `400 32px ${o.fm}`, C.t); return sign(o, tt);
}

// a rental's shot at one: { hr, where ("Braiins · 3h 12m"), best, need, found, at }
export async function drawRental({ hr, where, best, need, found = 0, at }, tt) {
  const o = begin(), g = o.g;
  if (IS_CASH) {
    const wall = seed(77); for (let y = -20, j = 0; y < H; y += 150, j++) for (let x = -(j % 2) * 45; x < W; x += 90) { const v = 0.1 + wall() * 0.2 + (wall() < 0.04 ? 0.3 : 0), f = g.createLinearGradient(0, y, 0, y + 150); f.addColorStop(0, `rgb(${18 * v * 1.7},${118 * v * 1.7},${82 * v * 1.7})`); f.addColorStop(1, `rgb(${18 * v},${118 * v},${82 * v})`); g.fillStyle = f; g.fillRect(x + 3, y + 3, 84, 144); }
    const b = await pic(ART.bill), r = seed(19); shade(g, W / 2, 330, 900, 520, 0.55);
    if (b) for (let i = 0; i < 46; i++) { const s = 0.7 + r() * 1.2, y = 40 + r() * 1180; g.save(); g.translate(r() * W, y); g.rotate((r() - 0.5) * 2.4); g.globalAlpha = Math.min(1, 0.35 + s * 0.35); g.drawImage(b, -110 * s, -55 * s, 220 * s, 110 * s); g.restore(); }
    shade(g, W / 2, 700, 720, 520, 0.95); shade(g, W / 2, 700, 620, 430, 0.8);
  } else {
    // the Strike Gold card's own mine (mine/scene.js, 3.9.55), its drill a hand's breadth from the gold
    const [rig, rock, heap, sky, drill] = await Promise.all([pic(ART.rig), pic(ART.rock), pic(ART.heap), pic(ART.sky), pic(ART.drill)]), X = W / 2, Y = 455;
    g.fillStyle = '#140a04'; g.fillRect(0, 0, W, H); if (sky) g.drawImage(sky, 41, 0, 1144, 640, 0, Y - 566, W, 604);
    const cave = g.createRadialGradient(X, 1190, 20, X, 1160, 620); cave.addColorStop(0, '#ffb43a'); cave.addColorStop(0.4, '#7a3d08'); cave.addColorStop(1, '#140a04'); g.fillStyle = cave; g.fillRect(0, 860, W, H - 860);
    if (rock) g.drawImage(rock, 284, 0, 925, 530, 0, Y - 43, W, 594);
    const hole = g.createLinearGradient(X - 66, 0, X + 66, 0); hole.addColorStop(0, 'rgba(8,3,2,.96)'); hole.addColorStop(0.4, 'rgba(8,3,2,.72)'); hole.addColorStop(1, 'rgba(8,3,2,.92)'); g.fillStyle = hole; g.fillRect(X - 66, Y - 2, 132, 516);
    if (drill) { for (let y = 868; y > 70; y -= 83) g.drawImage(drill, 770, 776, 44, 117, X - 15.5, y - 83, 31, 83.5); }
    if (rig) g.drawImage(rig, X - 205, 6, 410, 465);
    if (heap) g.drawImage(heap, 100, 1010, 880, 247); shade(g, X, 745, 700, 330, 0.93); shade(g, X, 745, 600, 260, 0.7);
    if (drill) { g.drawImage(drill, 0, 0, 160, 212, X - 62, 852, 124, 164); const over = g.createLinearGradient(0, 880, 0, 938); over.addColorStop(0, 'rgba(6,4,3,.93)'); over.addColorStop(1, 'rgba(6,4,3,0)'); g.fillStyle = over; g.fillRect(X - 62, 852, 124, 86); }      // its head clear of the dark, its neck under the words
    const f = g.createLinearGradient(0, 1210, 0, H); f.addColorStop(0, 'rgba(4,3,2,0)'); f.addColorStop(0.45, 'rgba(4,3,2,.9)'); g.fillStyle = f; g.fillRect(0, 1210, W, H - 1210);
  }
  g.textAlign = 'center'; text(g, tt(found ? 'I TOOK A SHOT AND HIT' : 'I TOOK A SHOT AT A BLOCK'), W / 2, 600, `600 42px ${o.fd}`, C.s); big(o, fmtHr(hr), 744, 158);
  text(g, line(where, day(at)), W / 2, 806, `400 34px ${o.fm}`, C.t);
  const x = need / Math.max(1, best); text(g, found ? tt('BLOCK FOUND') : `${tt('best share')} ${fmtDiff(best)}, ${tt('{n}× short').replace('{n}×', ltr(`${x >= 10 ? fmtNum(x) : x.toFixed(1)}×`))}`, W / 2, 884, `600 44px ${o.fd}`, C.t); return sign(o, tt, true);
}

// a trophy, large on its shelf: { id, name, plate, n, at, who }
export async function drawTrophy({ id, name, plate, n = 1, at, who }, tt) {
  const o = begin(), g = o.g, [r, gr, b] = glassColour(), p = await trophyPicture(id), base = 905, h = 700, k = h / CELL[1];
  const back = g.createRadialGradient(W / 2, 560, 40, W / 2, 620, 900); back.addColorStop(0, `rgb(${22 + r * 0.24},${22 + gr * 0.24},${24 + b * 0.24})`); back.addColorStop(0.55, '#121519'); back.addColorStop(1, '#060708'); g.fillStyle = back; g.fillRect(0, 0, W, H);
  g.save(); g.translate(W / 2, 560); for (let i = 0; i < 18; i++) { g.rotate(Math.PI / 9); const f = g.createRadialGradient(0, 0, 60, 0, 0, 700); f.addColorStop(0, `rgba(${C.rgb},.16)`); f.addColorStop(1, `rgba(${C.rgb},0)`); g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.lineTo(760, -62); g.lineTo(760, 62); g.fill(); } g.restore();
  const f = g.createLinearGradient(0, base - 2, 0, base + 30); f.addColorStop(0, 'rgba(255,255,255,.7)'); f.addColorStop(0.09, C.a); f.addColorStop(0.5, C.low); f.addColorStop(1, '#0a0806'); g.fillStyle = f; g.fillRect(90, base - 2, W - 180, 30); shade(g, W / 2, base + 58, 520, 44, 0.9);
  shade(g, W / 2, base - 1, 330, 24, 0.85);
  if (p) {
    g.save(); g.translate(W / 2, base); g.scale(k, k); g.drawImage(p.img, -p.cx, -p.h, p.w, p.h);
    const low = /shield|crown|target|block/.test(id) ? 30 : 26.5, wide = { pick: 68, shield: 68, crown: 76, target: 70, block: 70 }[id] || 55; let s = 14; g.textAlign = 'center'; g.font = `700 100px ${o.fd}`; s = Math.min(14, (wide / g.measureText(plate).width) * 100); g.font = `700 ${s}px ${o.fd}`;
    g.fillStyle = 'rgba(255,255,255,.45)'; g.fillText(plate, 0, -low + s * 0.36 + 0.8); g.fillStyle = '#241503'; g.fillText(plate, 0, -low + s * 0.36); g.restore();
  }
  g.textAlign = 'center'; big(o, name + (n > 1 ? ` ${ltr(`×${n}`)}` : ''), 1066, 96); text(g, line(who, at ? day(at) : null), W / 2, 1136, `400 34px ${o.fm}`, C.t); return sign(o, tt);
}
