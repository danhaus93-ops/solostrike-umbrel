// A rental card's picture on its canvas (either app's, in any theme): sized to
// the room it has, fed with the rental's shares and blocks as the API reports
// them, and drawn only while something on it moves and it can be seen.
//
// create()  makes the scene (looks/rental/steps.js, mine/mole.js): resize, setNet,
//           load, share, block, frame, state, setCalm, setText
// place()   says where it goes, from the card's layout: { w, h, box }
// mode      the custom property its CSS names the layout in
//
// said      an element over the picture's place: each share's difficulty rises there from where it lands (3.9.54).
//           Gavin: "Should all the rental cards for all themes both apps also show each shares difficulty?"
// sound     what its shares sound like while it is on the screen (sound-box.js)
// calm      true: nothing moves (Performance Mode), the picture goes by the pool's numbers. 'less': the device asks for less
//           motion (3.9.71), so a share's strike is there for a moment, but stands still
//
// Returns the finished round's numbers while a block pays out (paying: the scene
// is at it, the full-screen celebration gone): they stay on the card until the
// scene has moved on to the next round, else null.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cardShare, onBeatSoon, onRentalCard, strength } from '../../share-beat.js';
import { sayShare } from '../../hunt-said.js';

// the same share: its beat says five figures of its difficulty (api/src/share-beat.js), the pool's numbers all of them
const alike = (a, b) => Math.abs(a - b) <= 6e-5 * Math.max(a, b);
const PATIENCE = 1500;      // ms: a frame that was asked for and hasn't come by then most likely won't

export function useRentalScene({ create, place, mode, canvas, slot, rental, net, reward, unit, hold, calm, text, setup = null, said = null, sound = '' }) {
  const scene = useRef(null), feed = useRef({ q: [], say: [], pay: [], n: 0, blocks: 0, key: null, raf: 0, seen: true, last: 0, asked: 0, patience: PATIENCE, showing: false, beat: -1e9, at: null });
  const [showing, setShowing] = useState(null);         // the finished round's numbers, while its block pays out
  const latest = useRef({}); latest.current = { hold, place, rental, calm, sound };

  // the loop: runs from an event until nothing moves any more
  const wake = useRef(() => {});
  useLayoutEffect(() => {
    const V = scene.current = create({ calm, text }), f = feed.current;
    V.setNet(net);
    const ask = () => { f.asked = performance.now(); f.raf = requestAnimationFrame(frame); };
    const frame = (ms) => {
      f.raf = 0; f.patience = PATIENCE;
      const cv = canvas.current;
      if (!cv || document.hidden || !f.seen) return;     // woken again when it can be seen
      if (ms - f.last < 28 && ms >= f.last) { ask(); return; }
      f.last = ms;
      const t = ms / 1000, wait = latest.current.hold;
      if (f.pay.length && !wait && f.pay[0][0] <= t) { V.block(t, f.pay.shift()[1], !!f.held); f.held = false; f.opened = true;      // held: the celebration that fills the screen was there before it
        setShowing((s) => s && { ...s, paying: true }); }
      const old = f.q.filter((x) => x[0] < t - 3);       // from while the card was out of sight: the hardest will do
      if (old.length > 1) f.q.splice(0, old.length, [t, Math.max(...old.map((x) => x[1]))]);
      // each: [when, its difficulty, how many it stands for, when it is due to land, only to catch up]
      while (!f.pay.length && f.q.length && f.q[0][0] <= t) {
        const [, d, n = 1, due = 0, quiet] = f.q.shift(); if (quiet && V.state(t).best >= d) continue;
        const to = V.share(d, t), lands = due || t + (V.after ? V.after(d) : 0); if (to && !quiet) f.say.push([lands, d, n, to]); if (!due && !quiet && latest.current.calm !== true) cardShare({ d, at: lands * 1000 });
      }
      if (f.say.length) {
        const now = f.say.filter((x) => x[0] <= t); f.say = f.say.filter((x) => x[0] > t); const box = said && said.current, r = latest.current.rental, A = f.at;
        if (box && A && r) for (const [, d, n, to] of now) sayShare(box, { d, n, f: strength({ d }, r.hashrate) }, to.x - A.x, to.y - A.y, A.w, A.h, to.side);
      }
      const busy = V.frame(cv.getContext('2d'), t), paying = V.state(t).paying;
      // it is over: on to the next round's numbers
      if (f.showing && f.opened && !f.pay.length && !paying) { f.showing = f.opened = false; setShowing(null); }
      if (busy || f.say.length || (f.pay.length ? !wait : f.q.length)) ask();
      else if (paying) { clearTimeout(f.nap); f.nap = setTimeout(() => wake.current(), 500); }   // Static Mode: it stands open, and nothing moves
    };
    // 3.9.71: it looks after itself. A phone that had put the page to sleep can lose the frame that was asked for, or forget
    // to say that the card is back in view; until then the picture stood still from there on, while the numbers went on
    wake.current = () => {
      const cv = canvas.current; if (!f.seen && cv) { const r = cv.getBoundingClientRect(), e = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); f.seen = !!e && cv.parentElement.contains(e); }
      if (f.raf && !document.hidden && performance.now() - f.asked > f.patience) { cancelAnimationFrame(f.raf); f.raf = 0; f.patience = Math.min(60e3, f.patience * 2); }      // (longer each time: a slow one may only be late)
      if (!f.raf) ask();
    };
    const undo = setup ? setup(V, () => wake.current()) : null;
    const vis = () => { if (!document.hidden) wake.current(); };
    document.addEventListener('visibilitychange', vis);
    let io = null;
    if (typeof IntersectionObserver !== 'undefined' && canvas.current) {
      io = new IntersectionObserver((e) => { f.seen = e[e.length - 1].isIntersecting; if (f.seen) wake.current(); });
      io.observe(canvas.current);
    }
    return () => { cancelAnimationFrame(f.raf); clearTimeout(f.nap); f.raf = 0; document.removeEventListener('visibilitychange', vis); if (io) io.disconnect(); if (undo) undo(); scene.current = null; f.key = null; };
  }, []);

  // while it can be seen, its shares sound like it
  useEffect(() => onRentalCard(() => { const { rental: r, sound: made } = latest.current, e = canvas.current; return r && made && e && e.isConnected && feed.current.seen && !document.hidden ? { name: r.name, hashrate: r.hashrate, sound: made } : null; }), []);

  // 3.9.54: each of its shares at the moment it is heard, as The Hunt has them (share-beat.js)
  useEffect(() => onBeatSoon((b) => {
    const f = feed.current, V = scene.current, { rental: r, calm: still } = latest.current, own = r && b.rented.find((x) => x[0] === r.name); if (!V || !own || !(own[2] > 0) || still === true) return;      // (where nothing may move, the picture goes by the pool's numbers, below)
    f.beat = b.at; if (V.setLive) V.setLive(true); if (document.hidden || !f.seen || f.pay.length || V.state(b.at / 1000).paying) return;
    f.q.push([b.at / 1000 - (V.after ? V.after(own[2]) : 0), own[2], own[1], b.at / 1000]); f.q.sort((x, y) => x[0] - y[0]); wake.current();
  }), []);

  // its size, in the layout the card is in now
  useLayoutEffect(() => {
    const cv = canvas.current, el = slot.current, root = cv && cv.parentElement;
    if (!root || !el) return undefined;
    let timer = 0;
    const fit = () => {
      const V = scene.current; if (!V) return;
      const R = root.getBoundingClientRect(), S = el.getBoundingClientRect();
      const k = R.width / (root.offsetWidth || R.width) || 1;    // a scaled page (the desktop layout can be)
      const W = root.clientWidth, H = root.clientHeight, top = (S.top - R.top) / k, bottom = (S.bottom - R.top) / k;
      if (!(W > 0) || !(H > 0) || bottom - top < 40) return;
      const at = (e) => { const r = e.getBoundingClientRect(); return { l: (r.left - R.left) / k, r: (r.right - R.left) / k, t: (r.top - R.top) / k, b: (r.bottom - R.top) / k }; };
      feed.current.at = { x: (S.left - R.left) / k, y: top, w: S.width / k, h: bottom - top };
      const { w, h, box, fine } = latest.current.place({ mode: getComputedStyle(el).getPropertyValue(mode).trim(), W, H, top, bottom, right: (S.right - R.left) / k, root, at });
      // two pixels to one are plenty for most pictures; a painted one on a phone (fine) gets all the phone has
      const dpr = Math.min((window.devicePixelRatio || 1) * Math.max(1, k), fine ? Math.max(2, Math.min(3, Math.sqrt(2.5e6 / (w * h)))) : 2), pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      V.resize({ w, h, dpr, box });                      // draws its parts, which takes a moment: the old picture stays up
      if (cv.width !== pw || cv.height !== ph) {
        cv.width = pw; cv.height = ph;                   // which blanks it: a new picture at once, not at the next frame
        cv.style.width = w + 'px'; cv.style.height = h + 'px';
        V.frame(cv.getContext('2d'), performance.now() / 1000);
      }
      wake.current();
    };
    fit();
    // the app's own fonts are in: the words around it have their real widths, and its own lettering is drawn again
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (scene.current) { fit(); scene.current.setText({}); wake.current(); } });
    const later = () => { clearTimeout(timer); timer = setTimeout(fit, 90); };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(later) : null;
    if (ro) for (const e of [root, el, ...root.querySelectorAll('[data-fit]')]) ro.observe(e);   // [data-fit]: words the picture keeps clear of
    window.addEventListener('resize', later);
    return () => { clearTimeout(timer); if (ro) ro.disconnect(); window.removeEventListener('resize', later); };
  }, []);

  useEffect(() => { const V = scene.current; if (V) { V.setCalm(calm); V.setText(text); wake.current(); } }, [calm, text]);
  useEffect(() => { if (scene.current) { scene.current.setNet(net); wake.current(); } }, [net]);

  // what is new since the last look
  useEffect(() => {
    const V = scene.current, f = feed.current;
    if (!V || !rental) return;
    const tries = rental.tries || [], blocks = rental.blocks || [], best = (rental.vault.top || [])[0] || 0, deep = rental.vault.deep || {};
    const lastN = tries.length ? tries[tries.length - 1][0] : f.n;
    const key = rental.name + '|' + rental.since;
    if (f.key !== key) {                                 // another rental, or the first look: as it stands
      f.key = key; f.q = []; f.say = []; f.pay = []; f.n = lastN; f.blocks = blocks.length; f.vault = rental.vault; f.showing = f.opened = f.held = false;
      V.setNet(net); V.load({ best, cracked: blocks.length, deep, tries }); setShowing(null); wake.current();
      return;
    }
    const now = performance.now() / 1000;
    let fresh = tries.filter((x) => x[0] > f.n).map((x) => x[1]);
    f.n = Math.max(f.n, lastN);
    if (blocks.length < f.blocks) f.blocks = blocks.length;       // one was taken back, or the count started over
    if (blocks.length > f.blocks) {
      // a moment for the full-screen celebration to come up: the card waits behind it
      for (const b of blocks.slice(f.blocks)) f.pay.push([now + 1.2, `+${(Number(b.amount) || reward).toFixed(2)} ${unit}`]);
      f.blocks = blocks.length; f.showing = true; f.opened = false;
      f.q = []; f.say = [];                              // what comes now is for the next round
      // the finished round's numbers, with the share that solved it if it is new
      const was = f.vault || rental.vault, solve = Math.max(0, ...fresh.filter((d) => net > 0 && d >= net * 0.999));
      setShowing({ vault: solve ? { ...was, top: [solve, ...was.top].slice(0, 3) } : was, blocks: blocks.slice(0, blocks.length - 1) });
      fresh = fresh.filter((d) => d !== solve);
    }
    f.vault = rental.vault;
    // told one by one, as they land (above)
    const told = performance.now() - f.beat < 9000; if (told) fresh = []; else if (V.setLive) V.setLive(false);
    // a rental can send a dozen shares a second: show the hardest and a few of
    // the rest, spread over the time until the next look
    if (fresh.length > 8) {
      const max = Math.max(...fresh);
      fresh = fresh.filter((d, i) => d === max || i % Math.ceil(fresh.length / 7) === 0).slice(-8);
    }
    const step = fresh.length ? Math.min(0.5, 2.8 / fresh.length) : 0;
    fresh.forEach((d, i) => f.q.push([now + 0.05 + i * step, d]));
    if (f.q.length > 24) f.q = f.q.slice(-24);
    if (V.setDeep) V.setDeep(deep, f.q.map((x) => x[1]));
    // caught up with the best the API has, whatever was missed on the way
    if (!f.pay.length && !V.state(now).celebrating) {
      const shown = Math.max(V.state(now).best, ...f.q.map((x) => x[1]), 0);
      if (alike(best, shown)) { /* it has been seen */ } else if (best > shown) f.q.push(told ? [now + 3, best, 1, 0, true] : [now + 0.1 + fresh.length * step, best]);
      else if (!alike(best, V.state(now).best) && best < V.state(now).best && !blocks.length === !V.state(now).cracked) { f.q = []; V.load({ best, cracked: blocks.length, deep, tries }); }
    }
    wake.current();
  }, [rental, net]);

  // the full-screen celebration is gone: now the card's own
  useEffect(() => { if (hold) feed.current.held = true; else if (feed.current.pay.length) wake.current(); }, [hold]);
  return { showing, scene, wake };
}

// Does this device ask for less motion?
export function useReducedMotion() {
  const [still, setStill] = useState(() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } });
  useEffect(() => {
    let mq; try { mq = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (_) { return undefined; }
    const on = () => setStill(mq.matches);
    if (!mq.addEventListener) return undefined;
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return still;
}
