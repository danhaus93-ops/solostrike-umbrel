// The rental card's picture in LoneStrike Cash's own looks: what the four have in common.
// Each is five steps (vault/scene.js), each 10x harder than the one before, the
// last of them a block, with the same timing and the same calls, so the card
// (vault/VaultCard.jsx) and what feeds it (rental/useRentalScene.js) need not know which one
// they have. A look brings a painter:
//
//   size    [wide, high], its own units; the scene is fitted into the room and centered
//   words   how the lettering over it looks; from: where the bills come out of; fly: how, if not to all sides
//   paint(view, pics, tools)  makes the parts that don't change, once per size
//   draw(x, S, art)           one frame; S says how things stand (below)
//   alive   something always moves in it, share or no share (or a function that says so, from what the card told setLook)
//   hit     how long a share is on its way, in seconds, when it is seen coming: only then a step is taken
//   lands   and until it is seen to land: seconds, by how near it comes (0 to 1)
//   spot    where that is: its difficulty rises from there (3.9.54). Without it the scene says it in its own way
//   scale   its steps, if they aren't the vault's five (3.9.55): count, how many of them a share can take, how hard each is
//   tall    how high what flies out is, of its width: a bill's half, or 1 for a coin
//   brief   the celebration that fills the screen has shown the same thing already: the card then takes the block's show up here, in seconds
// party: that celebration (block/BlockBreaks.jsx): it opens and stays open, and more comes out of it, further
import { TAU, clamp, mix, EASE, rng, rgba, drawMark, rr, tween, at, go, moving, shortDiff, oneDecimal } from '../../rental/draw.js';
import { CRACK, LOCK_COUNT, lockAt, locksOpened, nearBlock } from '../../vault/scene.js';

export { CRACK, LOCK_COUNT };
const VAULTS = { count: LOCK_COUNT, most: LOCK_COUNT - 1, at: lockAt, opened: locksOpened, near: nearBlock, part: (f, j) => f * LOCK_COUNT - j };
const STILL = 4.2;      // paid out where nothing may move: the picture of this moment (3.9.51: the lights went on fading with the time)
const STANDS = 0.5;      // 3.9.71: where the device asks for less motion, a share's strike is there for so many seconds, as it lands, and nothing moves

// parts drawn once: rect x0,y0..x1,y1 in the scene's units, as sharp as it is shown (k: sharper)
export const toolsFor = (v) => {
  const R = v.dpr * v.s, layer = (x0, y0, x1, y1, draw, k = 1) => {
    const c = document.createElement('canvas'), q = R * k; c.width = Math.max(1, Math.ceil((x1 - x0) * q)); c.height = Math.max(1, Math.ceil((y1 - y0) * q));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.scale(q, q); x.translate(-x0, -y0); draw(x); return { c, x0, y0, w: c.width / q, h: c.height / q };
  };
  return { R, layer, disc: (r, draw, k) => layer(-r, -r, r, r, draw, k) };
};
export const put = (x, L) => x.drawImage(L.c, L.x0, L.y0, L.w, L.h);
export const circle = (x, r, cx = 0, cy = 0) => { x.beginPath(); x.arc(cx, cy, r, 0, TAU); };
export const shine = (x, px, py, r, c, a) => { if (a <= 0) return; x.save(); x.globalCompositeOperation = 'lighter'; const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, rgba(c, a)); g.addColorStop(0.45, rgba(c, a * 0.35)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); x.restore(); };
// a picture that fills its room: cut off at the card's frame, and gone before the words under it
export function inFrame(x, v, draw) {
  const m = 5.5 / v.s; x.save(); x.beginPath(); x.rect(v.l - m, v.y0 - 1, v.r - v.l + m * 2, v.b - v.y0 + 4); x.clip(); draw(); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-out'; const g = x.createLinearGradient(0, v.b - 12, 0, v.b + 1); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(v.x0 - 9, v.b - 12, v.x1 - v.x0 + 18, 30); x.restore();
}
// a backdrop, where the numbers stand beside the picture (hug): it thins out towards them
export function thinOut(x, v) { if (!v.hug) return; const a = v.r - 34, e = v.r + 5 / v.s, f = x.createLinearGradient(a, 0, e, 0); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, '#000'); x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = f; x.fillRect(a, v.y0 - 9, v.x1 - a + 18, v.y1 - v.y0 + 18); x.restore(); }
// a small plate with a word on it, its middle at px, py
export function tag(x, word, px, py, { size = 9, font, fill = 'rgba(2,14,9,.82)', line = 'rgba(224,186,116,.75)', ink = '#f3dfb4', pad = 5, least = 0, r = 2.5 } = {}) {
  x.font = `700 ${size}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = Math.max(least, x.measureText(word).width + pad * 2), h = size * 1.42;
  rr(x, px - w / 2, py - h / 2, w, h, r); if (fill) { x.fillStyle = fill; x.fill(); } if (line) { x.strokeStyle = line; x.lineWidth = 0.8; x.stroke(); } x.fillStyle = ink; x.fillText(word, px, py + size * 0.06); return w;
}
// one bill, front
export const billArt = (x) => {
  const g = x.createLinearGradient(0, 0, 64, 0); for (const [q, c] of [[0, '#15795a'], [0.3, '#2aa77e'], [0.5, '#34d399'], [0.7, '#2aa77e'], [1, '#15795a']]) g.addColorStop(q, c); rr(x, 0, 0, 64, 32, 3.4); x.fillStyle = g; x.fill();
  rr(x, 3.6, 3.4, 56.8, 25.2, 3); x.strokeStyle = 'rgba(214,255,240,.62)'; x.lineWidth = 1.2; x.stroke(); x.fillStyle = 'rgba(214,255,240,.38)'; for (const [a, b] of [[8.6, 8.2], [51, 8.2], [8.6, 21.4], [51, 21.4]]) { rr(x, a, b, 4.4, 2.6, 1); x.fill(); }
  circle(x, 10.2, 32, 16); x.fillStyle = '#0d5a42'; x.fill(); x.lineWidth = 0.8; x.strokeStyle = 'rgba(214,255,240,.4)'; x.stroke(); x.save(); x.translate(32, 16); x.scale(14.6, 14.6); x.fillStyle = '#7ff5cf'; drawMark(x); x.restore();
};
const chance = rng(41), BILLS = Array.from({ length: 130 }, (_, i) => ({ at: CRACK.bills + (i / 130) ** 0.9 * 3.2, a: chance() * TAU, v: 50 + chance() * 130, up: 26 + chance() * 66, w: 26 + chance() * 36, spin: (chance() - 0.5) * 3.4, flip: 3 + chance() * 7, ph: chance() * TAU, life: 2.5 + chance() * 1.1 }));

export const stepScene = (look) => function createSteps(options = {}) {
  const SC = look.scale || VAULTS, COUNT = SC.count, LAST = COUNT - 1;
  const text = { open: '', block: 'BLOCK', vault: '', fresh: '', ...(options.text || {}) };
  const party = !!options.party; let calm = !!options.calm, less = options.calm === 'less', view = null, art = null, pics = options.pics || null, net = 0, best = 0, won = 0, waiting = 0;
  const fill = tween(0), locks = Array.from({ length: COUNT }, () => tween(0)), spin = tween(0), pile = tween(0), runs = [], queue = [];
  let crack = null, steps = [], shakes = [], flash = -1e9, noteT0 = -1e9, dirty = true, count = 0, extra = {};

  const paint = () => { const T = toolsFor(view); art = { ...look.paint(view, pics || {}, T, text), bill: T.layer(0, 0, 64, 64 * (look.tall || 0.5), look.bill || billArt, 1.6) }; };
  function resize({ w, h, dpr = 1, box }) {
    const b = { l: 0, t: 0, r: w, b: h, labels: true, hug: false, ...(box || {}) }, [W0, H0] = look.size, W = b.r - b.l, H = b.b - b.t, s = Math.max(0.15, Math.min(W / W0, H / H0));
    const cx = b.hug && b.labels === false ? b.l + (W0 * s) / 2 + Math.max(0, W - W0 * s) * 0.3 : (b.l + b.r) / 2, cy = (b.t + b.b) / 2;
    if (view && art && view.w === w && view.h === h && view.dpr === dpr && Math.abs(view.s - s) < 0.001 && Math.abs(view.cx - cx) < 0.5 && Math.abs(view.cy - cy) < 0.5) return;
    view = { w, h, dpr, s, cx, cy, hug: !!b.hug, labels: b.labels !== false && s > 0.52, x0: -cx / s, y0: -cy / s, x1: (w - cx) / s, y1: (h - cy) / s, l: (b.l - cx) / s, r: (b.r - cx) / s, t: (b.t - cy) / s, b: (b.b - cy) / s }; paint(); dirty = true;
  }
  function setNet(d) { if (!(d > 0) || d === net) return; const first = !net; net = d; dirty = true; if (first && best) settle(); }
  function settle() { const n = Math.min(SC.opened(best, net), SC.most); fill.a = fill.b = SC.near(best, net); fill.t0 = -1e9; locks.forEach((l, j) => { l.a = l.b = j < n ? 1 : 0; l.t0 = -1e9; }); dirty = true; }
  function load({ best: b = 0, cracked: c = 0 } = {}) { best = b; won = c; waiting = 0; crack = null; steps = []; queue.length = 0; runs.length = 0; shakes = []; pile.a = pile.b = c; pile.t0 = -1e9; settle(); }
  // the steps a best try has earned; one once taken stays, though the difficulty moves a little
  function earn(t, wait = 0) { const n = Math.min(SC.opened(best, net), SC.most), f = SC.near(best, net); let k = 0; locks.forEach((l, j) => { if (j < n && l.b < 1) { go(l, 1, t + wait + 0.12 * k++, look.turn || 0.5, EASE.io, t); } }); if (f > fill.b) go(fill, f, t + wait * 0.4, 0.6, EASE.out, t); }
  function share(sd, t) {
    if (!(sd > 0)) return; if (crack) { waiting = Math.max(waiting, sd); return; }
    const isBest = sd > best; if (isBest) best = sd; dirty = true; count++; if (calm) { if (isBest) settle(); if (!less) return; }
    const f = Math.max(SC.near(sd, net), 0.05); if (!less) go(spin, spin.b + 0.35 + f * 1.5, t, 0.42, EASE.back); runs.push({ t0: t, f, sd, best: isBest && f > 0.12, seed: count }); if (runs.length > (look.keep || 8)) runs.shift(); if (isBest && !less) earn(t, look.hit || 0.14 + 0.36 * f); if (!look.spot || !view) return null; const [px, py] = look.spot(runs[runs.length - 1]); return { x: view.cx + px * view.s, y: view.cy + py * view.s };
  }
  function block(at0, amount, after = false) {
    if (crack) { queue.push(amount); return; } const brief = after && look.brief ? look.brief : 0, t = at0 - (calm && brief ? 5 : brief); dirty = true; crack = { t0: t, amount: brief ? '' : amount || '', brief }; noteT0 = -1e9; const T = (s) => t + s;
    if (calm) { steps = [[t, () => { locks.forEach((l) => go(l, 1, t, 0.001, EASE.io)); fill.a = fill.b = 1; }], ...(party ? [] : [[T(8), () => { won++; pile.a = pile.b = won; best = waiting; waiting = 0; crack = null; settle(); next(T(8)); }]])]; return; }
    if (!brief) runs.push({ t0: t, f: 1, best: true, seed: ++count }); go(fill, 1, t, 0.5, EASE.out); go(spin, spin.b + 3, t, 1.2, EASE.io);
    steps = [
      [T(CRACK.unlock), () => { let k = 0; locks.forEach((l, j) => { if (l.b < 1) go(l, 1, look.hit ? T(look.hit + 0.09 * k++) : T(CRACK.unlock) - (j === LAST ? 0.12 : 0.3 - 0.05 * j), look.turn || 0.5, EASE.io, T(CRACK.unlock) - 0.3); }); const w = (look.hit || CRACK.unlock) + 0.12; flash = look.hit ? -1e9 : T(w); shakes.push(T(w)); }],
      [T(CRACK.closed - 0.1), () => { won++; go(pile, won, T(CRACK.closed - 0.1), 0.6, EASE.drop); }],
      [T(CRACK.closed), () => { const c = T(CRACK.closed); best = 0; noteT0 = c; go(fill, 0, c, 0.9, EASE.io); locks.forEach((l, j) => go(l, 0, c + 0.05 + 0.08 * (LAST - j), 0.4, EASE.io, c)); go(spin, spin.b + 4, c, 1.6, EASE.io, c); }],
      [T(CRACK.end), () => { crack = null; best = waiting; waiting = 0; if (best) earn(T(CRACK.end)); next(T(CRACK.end)); }],
    ]; if (party) steps.length = 1;
  }
  function next(t) { if (queue.length) block(t, queue.shift()); }

  function words(x, a, sc, big, small, bigPx, smallPx) {
    if (a <= 0.01 || !(big || small)) return; const W = look.words, [px, py] = W.at || [0, 0], wide = view.r - view.l; x.save(); x.globalAlpha = a; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.translate(px, py + 6); x.scale(sc, sc);
    const g = x.createRadialGradient(0, 0, 10, 0, 0, 150); g.addColorStop(0, rgba(W.patch, W.solid || 0.82)); g.addColorStop(0.55, rgba(W.patch, 0.5)); g.addColorStop(1, rgba(W.patch, 0)); x.save(); x.scale(1.06, 0.46); x.fillStyle = g; x.fillRect(-170, -170, 340, 340); x.restore();
    x.lineJoin = 'round'; x.lineWidth = 5; x.strokeStyle = rgba(W.patch, 0.75); x.font = `${W.weight || 700} ${bigPx * (W.size || 1)}px ${W.font}`; x.strokeText(big, 0, -2, wide * 0.94); x.fillStyle = W.big; if (W.glow) { x.shadowColor = W.glow; x.shadowBlur = 14 * view.dpr * view.s; } x.fillText(big, 0, -2, wide * 0.94);
    x.shadowBlur = 0; x.font = `700 ${smallPx}px ${W.under || W.font}`; x.strokeText(small, 0, smallPx + 4, wide * 0.9); x.fillStyle = W.small; x.fillText(small, 0, smallPx + 4, wide * 0.9); x.restore();
  }
  function bill(x, px, py, w, rot, flip, alpha) { const c = Math.cos(flip), h = w * (look.tall || 0.5); x.save(); x.globalAlpha = alpha; x.translate(px, py); x.rotate(rot); x.scale(1, Math.max(Math.abs(c), 0.07)); x.drawImage(art.bill.c, -w / 2, -h / 2, w, h); const d = c < 0 ? 0.34 : 0.26 * (1 - Math.abs(c)); if (d > 0.02 && !look.tall) { x.globalAlpha = alpha * d; x.fillStyle = '#03231a'; rr(x, -w / 2, -h / 2, w, h, w * 0.05); x.fill(); } x.restore(); }

  // how long a share is on its way
  function lands(sd) { return look.hit || (look.lands ? look.lands(Math.max(SC.near(sd, net), 0.05)) : 0.14); }
  function frame(x, t) {
    if (!view || !art) return false; while (steps.length && steps[0][0] <= t) steps.shift()[1](); while (runs.length && t - runs[0].t0 > (less ? STANDS : 1.8)) runs.shift(); shakes = shakes.filter((s) => t - s < 0.5);
    const still = calm && crack, blk = still ? STILL : crack ? t - crack.t0 : -1, f = at(fill, t);
    const open = still ? 1 : blk > CRACK.shut && !party ? 1 - EASE.io((blk - CRACK.shut) / (CRACK.closed - CRACK.shut)) : blk > CRACK.open ? EASE.io((blk - CRACK.open) / 1.5) : 0;
    let shake = 0; for (const s of shakes) { const d = t - s; if (d > 0) shake += Math.sin(d * 70) * 2.4 * Math.exp(-d * 9); }
    const k = view.dpr * view.s; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, Math.ceil(view.w * view.dpr), Math.ceil(view.h * view.dpr)); x.setTransform(k, 0, 0, k, view.cx * view.dpr, view.cy * view.dpr); x.imageSmoothingQuality = 'high';
    // how things stand: which round this is, how near the best try came (0 to 1), each step taken (0 to 1) and how far along the next is, the shares coming in, a block's own time and how far it is open; t: the time, for what goes on by itself (it stands still where nothing should move)
    const S = { t: calm ? 0 : t, calm, look: extra, px: 1 / view.s, view, net, best, won, pile: at(pile, t), f, step: (j) => clamp(at(locks[j], t), 0, 1), part: (j) => clamp(SC.part(f, j, net), 0, 1), diff: (j) => (net > 0 ? shortDiff(SC.at(j, net)) : ''), need: () => (net > 0 ? oneDecimal(net, true) : ''), runs: runs.map((r) => ({ ...r, age: less ? lands(r.sd) + 0.04 : t - r.t0 })), spin: at(spin, t), blk, open, fresh: t - noteT0, text, still };
    x.save(); x.translate(shake, shake * 0.4); look.draw(x, S, art);
    if (blk > 1.2 && !calm && !crack.brief) {
      const fade = blk > CRACK.shut - 0.6 && !party ? 1 - EASE.io(blk - CRACK.shut + 0.6) : 1, [ox, oy] = look.from || [0, 0];
      if (fade > 0) for (const b of BILLS) { const d = blk - (party ? 1.2 + ((b.at - CRACK.bills) / 3.2) ** 1.7 * 4 : b.at); if (d < 0) continue; const age = d % (b.life + 0.5); if (age > b.life) continue; const q = age / b.life; const [px, py] = party ? [ox + Math.cos(b.a) * (24 + b.v * 0.85) * Math.max(1, view.x1 / 185) * age, oy - (b.up * 2.6 + 150) * age + 165 * age * age] : look.fly ? look.fly(b, age, q) : [ox + Math.cos(b.a) * b.v * age * (0.6 + q), oy + Math.sin(b.a) * b.v * 0.55 * age - b.up * age + 46 * age * age]; bill(x, px, py, b.w * (0.35 + 1.05 * q), b.ph + b.spin * age, b.ph + b.flip * age, clamp(age * 5, 0, 1) * clamp((1 - q) * 4, 0, 1) * fade); }
      words(x, EASE.out((blk - CRACK.title) / 0.45) * fade, mix(1.35, 1, EASE.back((blk - CRACK.title) / 0.5)), text.open, crack.amount, 38, 25);
    }
    if (still) words(x, 1, 1, text.open, crack.amount, 38, 25);
    const n = t - noteT0; if (n > 0.25 && n < 3.1) words(x, EASE.out((n - 0.25) / 0.3) * (1 - EASE.io((n - 2.5) / 0.6)), 1, `${text.vault} ${won + 1}`, text.fresh, 30, 15);
    const fl = t - flash; if (fl > -0.08 && fl < 0.8) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(230,255,240,${0.55 * Math.exp(-(fl + 0.08) * 7)})`; x.fillRect(view.x0 - 9, view.y0 - 9, view.x1 - view.x0 + 18, view.y1 - view.y0 + 18); x.globalCompositeOperation = 'source-over'; }
    x.restore(); dirty = false; return busy(t);
  }
  const alive = () => !calm && !!(typeof look.alive === 'function' ? look.alive(extra) : look.alive), busy = (t) => dirty || alive() || (!!crack && !calm) || (steps.length > 0 && !calm) || runs.length > 0 || shakes.length > 0 || t - noteT0 < 3.2 || moving(fill, t) || moving(spin, t) || moving(pile, t) || locks.some((l) => moving(l, t));
  return {
    resize, setNet, load, share, after: (sd) => (less ? 0 : lands(sd)), block, frame, busy,
    setArt: (a) => { pics = a || null; if (view) paint(); dirty = true; }, setCalm: (v) => { calm = !!v; less = v === 'less'; dirty = true; }, setText: (o) => { Object.assign(text, o || {}); if (view) paint(); dirty = true; }, setLook: (o) => { extra = { ...extra, ...(o || {}) }; dirty = true; }, setActive: () => {},      // look: what else the card says of it (block/scene.js: dress); active: the mole's, whether shares still come
    state: (t) => ({ best, cracked: won, celebrating: !!crack, paying: !!crack && t - crack.t0 < (calm ? 8 : CRACK.closed), open: locks.filter((l) => at(l, t) > 0.5).length }),
  };
};
