// "Crack the Vault", LoneStrike Cash's card for a hashrate rental (3.9.31),
// where LoneStrike has Strike Force. It is there only while a rental is mining,
// ahead of the other cards on a phone and in Strike Velocity's place on a wide
// screen, and has the whole height of its slot: nothing on it scrolls.
//
// scene.js draws the vault and stats.js works out the numbers; this feeds both
// from poolState.rentals (api/src/cash/rentals.js) and lays them out. A share
// goes to the scene as it comes in; a block opens the vault once the full-screen
// celebration over it is gone, and the numbers keep the cracked vault's until
// its door has shut.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createVault } from './scene.js';
import { vaultStats } from './stats.js';

const KINDS = { braiins: 'Braiins rental', nicehash: 'NiceHash rental', mrr: 'MRR rental', rental: 'Rental', fast: 'Big hashrate', preview: 'Preview' };
const SHORT = { braiins: 'Braiins', nicehash: 'NiceHash', mrr: 'MRR' };     // beside "1/2", where there is less room

const CSS = `
.vc{container:vault/size;direction:ltr;text-align:left;position:relative;height:640px;border-radius:16px;overflow:hidden;background:#06201a;color:#ecfdf5;box-shadow:0 8px 24px rgba(0,0,0,.6)}
.vc-in{--lab:clamp(8.2px,1.41cqh,10.4px);--val:clamp(12.6px,2.42cqh,18px);--unit:clamp(8.6px,1.54cqh,11.4px);--big:clamp(19px,3.96cqh,30px);--sub:clamp(8.8px,1.61cqh,12px);--ttl:clamp(9.6px,1.64cqh,12px);--gap:clamp(4px,1.32cqh,11px);--mut:#a3d9c3}
.ss-carousel .ss-card > .vc{flex:1 1 0;height:auto;min-height:340px}
.cs-slot > .vc{height:100%;border-radius:10px;box-shadow:none}
.vc::after{content:'';position:absolute;inset:0;border-radius:inherit;border:1px solid rgba(52,211,153,.38);pointer-events:none}
.vc-cv{position:absolute;left:0;top:0;display:block;pointer-events:none;-webkit-mask-image:linear-gradient(#000 88%,transparent);mask-image:linear-gradient(#000 88%,transparent)}
.vc-in{position:relative;box-sizing:border-box;height:100%;padding:clamp(11px,2.35cqh,17px) clamp(15px,5.6cqw,22px) clamp(9px,2.2cqh,16px);display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto auto auto;grid-template-areas:"head" "scene" "nums" "cells" "foot"}
.vc-head{grid-area:head;display:flex;justify-content:space-between;align-items:center;gap:10px;min-width:0;padding-bottom:7px;background:linear-gradient(90deg,rgba(52,211,153,.65),rgba(52,211,153,.5) 30%,rgba(52,211,153,.14) 70%,rgba(52,211,153,0)) bottom left/100% 1px no-repeat}
.vc-title{font-family:var(--fd);font-size:var(--ttl);font-weight:500;letter-spacing:.18em;line-height:1.2;text-transform:uppercase;color:#d3f3e6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.vc-chip{display:flex;align-items:center;gap:6px;flex-shrink:0;font-family:var(--fd);font-size:calc(var(--ttl) * .87);font-weight:600;letter-spacing:.07em;line-height:1.2;text-transform:uppercase;color:#c4ecdb;border:1px solid rgba(95,240,192,.4);border-radius:4px;background:rgba(3,22,16,.72);padding:3px 7px;white-space:nowrap}
.vc-chip i{width:6px;height:6px;border-radius:50%;background:#5eead4;box-shadow:0 0 6px rgba(94,234,212,.8)}
.vc-chip button{all:unset;cursor:pointer;color:#5ff0c0;padding:7px 8px;margin:-7px -8px -7px -2px}
.vc-chip button:focus-visible{outline:2px solid #5ff0c0;border-radius:4px}
.vc-scene{grid-area:scene;min-height:0;--vc-mode:tall}
.vc-nums{grid-area:nums;display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.vc-num{display:flex;flex-direction:column;gap:clamp(1px,.45cqh,4px);min-width:0}
.vc-num:nth-child(2){align-items:center}.vc-num:nth-child(3){align-items:flex-end}
.vc-lab{font-family:var(--fd);font-size:var(--lab);font-weight:500;letter-spacing:.09em;line-height:1.2;text-transform:uppercase;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.vc-big{font-family:var(--fd);font-size:var(--big);font-weight:700;line-height:1.08;white-space:nowrap}
.vc-sub{font-family:var(--fm);font-size:var(--sub);font-weight:500;line-height:1.25;color:var(--mut);white-space:nowrap}
.vc-title,.vc-chip span,.vc-lab,.vc-big,.vc-sub,.vc-val,.vc-foot span{unicode-bidi:plaintext}   /* Arabic reads its own way in a card laid out left to right */
.vc-cells{grid-area:cells;display:grid;grid-template-columns:1.16fr 1fr 1.02fr;gap:var(--gap) 10px;margin-top:clamp(5px,1.76cqh,14px)}
.vc-cell{display:flex;flex-direction:column;gap:clamp(0px,.4cqh,4px);min-width:0}
.vc-val{font-family:var(--fm);font-size:var(--val);font-weight:700;line-height:1.2;white-space:nowrap}
.vc-val small{font-size:var(--unit);font-weight:500;color:var(--mut);margin-left:.45em}
.vc .good{color:#5ff0c0}.vc .gold{color:#FCD34D}.vc .fair{color:#fcd34d}.vc .bad{color:#fb7185}
.vc-foot{grid-area:foot;display:flex;justify-content:space-between;gap:12px;border-top:1px solid rgba(95,240,192,.22);margin-top:clamp(5px,1.6cqh,13px);padding-top:clamp(4px,1.25cqh,10px)}
.vc-foot > *{min-width:0;overflow:hidden;text-overflow:ellipsis}.vc-foot b{font-weight:500;color:#ecfdf5}.vc-foot > :last-child{flex-shrink:0}
/* a short phone (Safari's own bars take a third of it): the vault beside its three big numbers */
@container vault (max-height:559px) and (max-width:699px){
  .vc-in{grid-template-columns:54% minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto auto;grid-template-areas:"head head" "scene nums" "cells cells" "foot foot"}
  .vc-scene{--vc-mode:short}
  .vc-nums{flex-direction:column;justify-content:center;align-items:flex-end;gap:clamp(5px,2.2cqh,14px);padding-left:10px}
  .vc-num,.vc-num:nth-child(2){align-items:flex-end}
  .vc-in{--big:clamp(17px,4.9cqh,26px);--val:clamp(12.4px,2.95cqh,16px);--lab:clamp(8px,1.85cqh,10px);--unit:clamp(8.2px,1.95cqh,10.6px);--sub:clamp(8.4px,2.05cqh,11px);--ttl:clamp(9.4px,2.2cqh,11.4px);--gap:clamp(3.5px,1.25cqh,8px)}
  .vc-cv{-webkit-mask-image:linear-gradient(#000 88%,transparent),linear-gradient(90deg,#000 46%,transparent 74%);-webkit-mask-composite:source-in;mask-image:linear-gradient(#000 88%,transparent),linear-gradient(90deg,#000 46%,transparent 74%);mask-composite:intersect}
}
@container vault (max-height:559px) and (min-width:460px) and (max-width:699px){
  .vc-cells{grid-template-columns:repeat(5,minmax(0,1fr));gap:clamp(4px,2cqh,12px) 8px}
  .vc-cell{order:var(--o)}
  .vc-in{grid-template-columns:58% minmax(0,1fr);--val:clamp(12px,3.9cqh,17px);--lab:clamp(7.6px,2.4cqh,10px);--unit:clamp(8px,2.5cqh,11px);--big:clamp(17px,6.6cqh,28px)}
  .vc-nums{gap:clamp(3px,1.6cqh,12px)}
}
/* a wide screen: the vault on the left, everything else beside it */
@container vault (min-width:700px){
  .vc-in{padding:clamp(8px,3.3cqh,22px) clamp(12px,2cqw,26px) clamp(8px,3.3cqh,22px) 0;grid-template-columns:min(46cqw,99cqh) minmax(0,1fr);column-gap:clamp(16px,1.5cqw,24px);grid-template-rows:auto minmax(0,1fr) auto auto;grid-template-areas:"scene head" "scene nums" "scene cells" "scene foot"}
  .vc-scene{--vc-mode:wide}
  .vc-nums{align-self:center}
  .vc-cells{grid-template-columns:1.1fr 1.02fr 1.05fr 1.03fr 1.03fr;gap:clamp(5px,4.4cqh,30px) clamp(6px,.8cqw,14px);margin-top:0}
  .vc-lab{letter-spacing:.06em}
  .vc-foot{margin-top:clamp(5px,3.6cqh,26px)}
  .vc-cell{order:var(--o)}
  .vc-in{--lab:clamp(7.8px,min(2.28cqh,1.07cqw),14px);--val:clamp(12.2px,min(4.03cqh,1.93cqw),27px);--unit:clamp(8px,min(2.54cqh,1.22cqw),16px);--big:clamp(20px,min(7.75cqh,3.72cqw),52px);--sub:clamp(8.6px,min(2.84cqh,1.36cqw),17px);--ttl:clamp(9.4px,min(2.84cqh,1.36cqw),16px)}
  .vc-cv{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 24px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 24px),transparent)}
}
/* a phone on its side, a very small window: a strip with the numbers that matter most */
@container vault (max-height:199px) or ((max-height:269px) and (max-width:699px)){
  .vc-in{padding:clamp(5px,3cqh,9px) 14px clamp(5px,3cqh,9px) 0;grid-template-columns:min(31cqw,92cqh) minmax(0,1fr);column-gap:14px;grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:"scene head" "scene nums" "scene cells";
    --ttl:clamp(9px,5.4cqh,12px);--lab:clamp(7.4px,4.4cqh,10px);--big:clamp(15px,11cqh,26px);--val:clamp(11.4px,7.4cqh,17px);--unit:clamp(7.6px,4.6cqh,11px)}
  .vc-scene{--vc-mode:strip}
  .vc-head{padding-bottom:3px}.vc-chip{padding:1px 6px}
  .vc-nums{flex-direction:row;justify-content:space-between;align-items:flex-start;align-self:center;padding:0;gap:8px}
  .vc-num:nth-child(1){align-items:flex-start}.vc-num:nth-child(2){align-items:center}
  .vc-num .vc-sub,.vc-foot,.vc-cell:not(.vc-first){display:none}
  .vc-cells{grid-template-columns:repeat(4,auto);justify-content:space-between;gap:clamp(1px,2.4cqh,8px) 8px;margin-top:0}
  .vc-lab{letter-spacing:.05em}
  .vc-cell{order:var(--o)}
  .vc-cv{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 24px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 24px),transparent);-webkit-mask-composite:source-over;mask-composite:add}
}
`;

function money(v, currency) {
  if (!(v > 0)) return null;
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'USD', maximumFractionDigits: v < 10 ? 2 : 0 }).format(v); }
  catch (_) { return '$' + (v < 10 ? v.toFixed(2) : Math.round(v)); }
}
const workerOf = (name) => { const s = String(name || '').replace(/ \(SV2\)$/, ''), i = s.indexOf('.'); return i >= 0 ? s.slice(i + 1) : s; };

// The vault on its canvas: sized to the room it has, fed with shares and blocks,
// and drawn only while something on it moves. Returns whether a cracked vault is
// still open (its numbers stay up until the door has shut).
function useVault({ canvas, slot, rental, net, reward, hold, calm, text }) {
  const vault = useRef(null), feed = useRef({ q: [], pay: [], n: 0, blocks: 0, key: null, raf: 0, seen: true, last: 0, showing: false });
  const [showing, setShowing] = useState(null);         // the cracked vault's numbers, while its door is open
  const latest = useRef({}); latest.current = { hold };

  // the loop: runs from an event until nothing moves any more
  const wake = useRef(() => {});
  useLayoutEffect(() => {
    const V = vault.current = createVault({ calm, text }), f = feed.current;
    const frame = (ms) => {
      f.raf = 0;
      const cv = canvas.current;
      if (!cv || document.hidden || !f.seen) return;     // woken again when it can be seen
      if (ms - f.last < 28) { f.raf = requestAnimationFrame(frame); return; }
      f.last = ms;
      const t = ms / 1000, wait = latest.current.hold;
      if (f.pay.length && !wait && f.pay[0][0] <= t) { V.block(t, f.pay.shift()[1]); f.opened = true; }
      const old = f.q.filter((x) => x[0] < t - 3);       // from while the card was out of sight: the hardest will do
      if (old.length > 1) f.q.splice(0, old.length, [t, Math.max(...old.map((x) => x[1]))]);
      while (!f.pay.length && f.q.length && f.q[0][0] <= t) V.share(f.q.shift()[1], t);
      const busy = V.frame(cv.getContext('2d'), t), paying = V.state(t).paying;
      // the door has shut: on to the next vault's numbers
      if (f.showing && f.opened && !f.pay.length && !paying) { f.showing = f.opened = false; setShowing(null); }
      if (busy || (f.pay.length ? !wait : f.q.length)) f.raf = requestAnimationFrame(frame);
      else if (paying) { clearTimeout(f.nap); f.nap = setTimeout(() => wake.current(), 500); }   // Static Mode: open, and nothing moves
    };
    wake.current = () => { if (!f.raf) f.raf = requestAnimationFrame(frame); };
    const vis = () => { if (!document.hidden) wake.current(); };
    document.addEventListener('visibilitychange', vis);
    let io = null;
    if (typeof IntersectionObserver !== 'undefined' && canvas.current) {
      io = new IntersectionObserver((e) => { f.seen = e[e.length - 1].isIntersecting; if (f.seen) wake.current(); });
      io.observe(canvas.current);
    }
    return () => { cancelAnimationFrame(f.raf); clearTimeout(f.nap); f.raf = 0; document.removeEventListener('visibilitychange', vis); if (io) io.disconnect(); vault.current = null; f.key = null; };
  }, []);

  // its size, in the layout the card is in now
  useLayoutEffect(() => {
    const cv = canvas.current, el = slot.current, root = cv && cv.parentElement;
    if (!root || !el) return undefined;
    let timer = 0;
    const fit = () => {
      const V = vault.current; if (!V) return;
      const R = root.getBoundingClientRect(), S = el.getBoundingClientRect();
      const k = R.width / (root.offsetWidth || R.width) || 1;    // a scaled page (the desktop layout can be)
      const mode = getComputedStyle(el).getPropertyValue('--vc-mode').trim() || 'tall';
      const top = (S.top - R.top) / k, bottom = (S.bottom - R.top) / k, right = (S.right - R.left) / k, W = root.clientWidth, H = root.clientHeight;
      if (!(W > 0) || !(H > 0) || bottom - top < 40) return;
      let w = W, h, box;
      // the wall's fade is 24px on a wide screen, 30 below the vault on a phone (the masks above)
      if (mode === 'wide') { w = Math.round(right + 14); h = H; box = { l: 6, t: H * 0.026, r: w - 26, b: H * 0.966, top: 22, hug: true }; }
      else if (mode === 'strip') { w = Math.round(right + 12); h = H; box = { l: 4, t: 3, r: w - 24, b: H - 5, top: 14, labels: false, hug: true }; }
      else if (mode === 'short') { h = Math.round(bottom + 14); box = { l: 4, t: top, r: right + 4, b: bottom - 2, top: 17, labels: false, hug: true }; }
      else { h = Math.round(bottom + 30); box = { l: 4, t: top - 4, r: W - 4, b: bottom - 6, top: 22 }; }
      const dpr = Math.min(window.devicePixelRatio || 1, 2), pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      V.resize({ w, h, dpr, box });                      // draws its parts, which takes a moment: the old picture stays up
      if (cv.width !== pw || cv.height !== ph) {
        cv.width = pw; cv.height = ph;                   // which blanks it: a new picture at once, not at the next frame
        cv.style.width = w + 'px'; cv.style.height = h + 'px';
        V.frame(cv.getContext('2d'), performance.now() / 1000);
      }
      wake.current();
    };
    fit();
    // the vault's lettering is drawn: once more when the app's own fonts are in
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (vault.current) { vault.current.setText({}); wake.current(); } });
    const later = () => { clearTimeout(timer); timer = setTimeout(fit, 90); };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(later) : null;
    if (ro) { ro.observe(root); ro.observe(el); }
    window.addEventListener('resize', later);
    return () => { clearTimeout(timer); if (ro) ro.disconnect(); window.removeEventListener('resize', later); };
  }, []);

  useEffect(() => { const V = vault.current; if (V) { V.setCalm(calm); V.setText(text); wake.current(); } }, [calm, text]);
  useEffect(() => { if (vault.current) { vault.current.setNet(net); wake.current(); } }, [net]);

  // what is new since the last look
  useEffect(() => {
    const V = vault.current, f = feed.current;
    if (!V || !rental) return;
    const tries = rental.tries || [], blocks = rental.blocks || [], best = (rental.vault.top || [])[0] || 0;
    const lastN = tries.length ? tries[tries.length - 1][0] : f.n;
    const key = rental.name + '|' + rental.since;
    if (f.key !== key) {                                 // another rental, or the first look: as it stands
      f.key = key; f.q = []; f.pay = []; f.n = lastN; f.blocks = blocks.length; f.vault = rental.vault; f.showing = f.opened = false;
      V.setNet(net); V.load({ best, cracked: blocks.length }); setShowing(null); wake.current();
      return;
    }
    const now = performance.now() / 1000;
    let fresh = tries.filter((x) => x[0] > f.n).map((x) => x[1]);
    f.n = Math.max(f.n, lastN);
    if (blocks.length < f.blocks) f.blocks = blocks.length;       // one was taken back, or the count started over
    if (blocks.length > f.blocks) {
      // a moment for the full-screen celebration to come up: the vault waits behind it
      for (const b of blocks.slice(f.blocks)) f.pay.push([now + 1.2, `+${(Number(b.amount) || reward).toFixed(2)} BCH`]);
      f.blocks = blocks.length; f.showing = true; f.opened = false;
      f.q = [];                                          // what comes now is for the next vault
      // the cracked vault's numbers, with the share that cracked it if it is new
      const was = f.vault || rental.vault, solve = Math.max(0, ...fresh.filter((d) => net > 0 && d >= net * 0.999));
      setShowing({ vault: solve ? { ...was, top: [solve, ...was.top].slice(0, 3) } : was, blocks: blocks.slice(0, blocks.length - 1) });
      fresh = fresh.filter((d) => d !== solve);
    }
    f.vault = rental.vault;
    // a rental can send a dozen shares a second: show the hardest and a few of
    // the rest, spread over the time until the next look
    if (fresh.length > 8) {
      const max = Math.max(...fresh);
      fresh = fresh.filter((d, i) => d === max || i % Math.ceil(fresh.length / 7) === 0).slice(-8);
    }
    const step = fresh.length ? Math.min(0.5, 2.8 / fresh.length) : 0;
    fresh.forEach((d, i) => f.q.push([now + 0.05 + i * step, d]));
    if (f.q.length > 24) f.q = f.q.slice(-24);
    // caught up with the best the API has, whatever was missed on the way
    if (!f.pay.length && !V.state(now).celebrating) {
      const shown = Math.max(V.state(now).best, ...f.q.map((x) => x[1]), 0);
      if (best > shown) f.q.push([now + 0.1 + fresh.length * step, best]);
      else if (best < V.state(now).best && !blocks.length === !V.state(now).cracked) { f.q = []; V.load({ best, cracked: blocks.length }); }
    }
    wake.current();
  }, [rental, net]);

  // the full-screen celebration is gone: open the vault
  useEffect(() => { if (!hold && feed.current.pay.length) wake.current(); }, [hold]);
  return showing;
}

export default function VaultCard({ rentals, network, blockReward, fiatPrice, currency, aliases, hold = false, calm = false, tt = (x) => x }) {
  const [pick, setPick] = useState(null);
  const list = Array.isArray(rentals) ? rentals : [];
  const at = Math.max(0, list.findIndex((r) => r.name === pick));
  const rental = list[at] || null;
  // stay on the one that is showing: two alike in speed would keep trading places
  useEffect(() => { if (rental && rental.name !== pick) setPick(rental.name); }, [rental && rental.name]);
  const net = Number(network && network.difficulty) || 0;
  const reward = Number(blockReward && blockReward.totalBtc) || 3.125;
  const canvas = useRef(null), slot = useRef(null);
  const [still, setStill] = useState(() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } });
  useEffect(() => {
    let mq; try { mq = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (_) { return undefined; }
    const on = () => setStill(mq.matches);
    if (!mq.addEventListener) return undefined;
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const up = (s) => tt(s).toLocaleUpperCase();
  const text = useMemo(() => ({ open: up('Vault open'), block: up('Block'), vault: up('Vault'), fresh: up('New combination') }), [tt]);
  const showing = useVault({ canvas, slot, rental, net, reward, hold, calm: calm || still, text });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 20000); return () => clearInterval(id); }, []);
  if (!rental) return null;

  const s = vaultStats({ rental: showing ? { ...rental, ...showing } : rental, net, reward, price: Number(fiatPrice) || 0, now: Math.max(now, rental.last) });
  const locks = showing && !hold ? 5 : s.locks;
  const worker = (aliases && aliases[rental.name]) || workerOf(rental.name);
  const cell = (label, value, order, { unit, cls, title, first } = {}) => (
    <div className={'vc-cell' + (first ? ' vc-first' : '')} style={{ '--o': order }} title={title}>
      <div className="vc-lab">{tt(label)}</div>
      <div className={'vc-val' + (cls ? ' ' + cls : '')}>{value}{unit ? <small>{unit}</small> : null}</div>
    </div>
  );
  const [everyN, everyU] = s.every;
  return (
    <div className="vc" data-rental={rental.kind}>
      <style>{CSS}</style>
      <canvas ref={canvas} className="vc-cv" role="img" aria-label={`${tt('Crack the Vault')}: ${tt('{n} of 5').replace('{n}', locks)} ${tt('Locks open')}`} />
      <div className="vc-in">
        <div className="vc-head">
          <div className="vc-title">▸ {tt('Crack the Vault')}</div>
          <div className="vc-chip"><i /><span>{(list.length > 1 && SHORT[rental.kind]) || tt(KINDS[rental.kind] || KINDS.rental)} · {rental.proto === 'sv2' ? 'SV2' : 'SV1'}</span>
            {list.length > 1 && <button type="button" aria-label={tt('Next rental')} onClick={() => setPick(list[(at + 1) % list.length].name)}>{at + 1}/{list.length} ›</button>}
          </div>
        </div>
        <div className="vc-scene" ref={slot} />
        <div className="vc-nums">
          <div className="vc-num"><div className="vc-lab">{tt('Locks open')}</div><div className="vc-big good">{tt('{n} of 5').replace('{n}', locks)}</div><div className="vc-sub">{tt('each 10× harder')}</div></div>
          <div className="vc-num"><div className="vc-lab">{tt('Cracked')}</div><div className="vc-big">{s.cracked}</div><div className="vc-sub">{s.cracked ? `+${s.won.toFixed(2)} BCH` : tt('so far')}</div></div>
          <div className="vc-num"><div className="vc-lab">{tt('In the vault')}</div><div className="vc-big gold">{reward.toFixed(2)} BCH</div><div className="vc-sub">{money(reward * (Number(fiatPrice) || 0), currency) || '\u00a0'}</div></div>
        </div>
        <div className="vc-cells">
          {cell('Chance so far', s.chance, 0, { first: true, cls: 'good', title: tt('For this vault, from the work done on it') })}
          {cell('This hour', s.hourOneIn ? tt('1 in {n}').replace('{n}', s.hourOneIn) : s.hour, 1, { first: true })}
          {cell('Next 24 hours', s.day, 2, { first: true })}
          {cell('Best try', s.top[0][0], 5, { first: true, unit: s.top[0][1], cls: 'gold', title: s.ofBlock ? tt('{p} of a block').replace('{p}', s.ofBlock) : undefined })}
          {cell('2nd best', s.top[1][0], 6, { unit: s.top[1][1] })}
          {cell('3rd best', s.top[2][0], 7, { unit: s.top[2][1] })}
          {cell('Speed now', s.speed[0], 10, { first: true, unit: s.speed[1] })}
          {cell('Average', s.average[0], 11, { unit: s.average[1], title: tt('What it has delivered since it started') })}
          {cell('Rejected', s.rejected, 12, { first: true, cls: s.rejected === '–' ? '' : s.rejectLevel })}
          {cell('Tries', s.tries, 8)}
          {cell('A minute', s.perMin, 9)}
          {cell('Work done', s.work[0], 13, { first: true, unit: s.work[1] })}
          {cell('Block every', everyN, 3, { first: true, unit: everyU ? tt(everyU) : '', title: tt('On average, at this speed') })}
          {cell('Expected pay', s.paysFiat ? money(s.paysFiat, currency) : s.pays > 0 ? s.pays.toFixed(3) : '–', 4, { unit: !s.paysFiat && s.pays > 0 ? 'BCH' : '', title: tt('What this much work earns on average') })}
          {cell('Of your pool', s.share, 14)}
        </div>
        <div className="vc-foot vc-sub"><span>{tt('worker')} <b>{worker}</b></span><span>{tt('{t} in').replace('{t}', s.time)}</span></div>
      </div>
    </div>
  );
}
