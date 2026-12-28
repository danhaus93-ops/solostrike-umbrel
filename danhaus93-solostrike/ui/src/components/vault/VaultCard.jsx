// "Crack the Vault", LoneStrike Cash's card for a hashrate rental (3.9.31),
// where LoneStrike has Strike Force. It is there only while a rental is mining,
// ahead of the other cards on a phone and in Strike Velocity's place on a wide
// screen, and has the whole height of its slot: nothing on it scrolls.
//
// Four of LoneStrike Cash's looks have a scene and words of their own in the vault's
// place (looks/rental/): the same five steps, the same numbers, the same card.
//
// scene.js draws the vault and stats.js works out the numbers; this feeds both
// from poolState.rentals (api/src/rentals.js) and lays them out. A share goes to
// the scene as it comes in; a block opens the vault once the full-screen
// celebration over it is gone, and the numbers keep the cracked vault's until
// its door has shut (rental/useRentalScene.js).
import ShareButton, { ShareIcon } from '../ShareButton.jsx';
import { drawRental } from '../../share-picture.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createVault } from './scene.js';
import { vaultStats, money, workerOf } from './stats.js';
import { oneDecimal } from '../rental/draw.js';
import { useRentalScene, useReducedMotion } from '../rental/useRentalScene.js';
import Odds from '../rental/Odds.jsx';
import { useFitWords } from '../rental/fitWords.js';
import Amount from '../Amount.jsx';
import { paintings, withPaintings } from '../rental/paintings.js';
import { VAULT_WORDS, rentalLook } from '../looks/rental/index.js';

const KINDS = { braiins: 'Braiins rental', nicehash: 'NiceHash rental', mrr: 'MRR rental', rental: 'Rental', preview: 'Preview' };
const SHORT = { braiins: 'Braiins', nicehash: 'NiceHash', mrr: 'MRR' };     // beside "1/2", where there is less room

const CSS = `
.vc{container:vault/size;direction:ltr;text-align:left;position:relative;height:640px;border-radius:16px;overflow:hidden;background:#06201a;color:#ecfdf5;box-shadow:0 8px 24px rgba(0,0,0,.6)}
.vc-in{--lab:clamp(8.2px,1.41cqh,10.4px);--val:clamp(12.6px,2.42cqh,18px);--unit:clamp(8.6px,1.54cqh,11.4px);--big:clamp(19px,3.96cqh,30px);--sub:clamp(8.8px,1.61cqh,12px);--ttl:clamp(9.6px,1.64cqh,12px);--gap:clamp(4px,1.32cqh,11px);--mut:#a3d9c3}
.ss-carousel .ss-card > .vc{flex:1 1 0;height:auto;min-height:340px}
.rent-slot > .vc{height:100%;border-radius:10px;box-shadow:none}
.vc::after{content:'';position:absolute;inset:0;border-radius:inherit;border:1px solid rgba(52,211,153,.38);pointer-events:none}
.vc-cv{position:absolute;left:0;top:0;display:block;pointer-events:none;-webkit-mask-image:linear-gradient(#000 88%,transparent);mask-image:linear-gradient(#000 88%,transparent)}
.vc-in{position:relative;box-sizing:border-box;height:100%;padding:clamp(11px,2.35cqh,17px) clamp(15px,5.6cqw,22px) clamp(9px,2.2cqh,16px);display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto auto auto;grid-template-areas:"head" "scene" "nums" "cells" "foot"}
.vc-head{grid-area:head;display:flex;justify-content:space-between;align-items:center;gap:10px;min-width:0;padding-bottom:7px;background:linear-gradient(90deg,rgba(52,211,153,.65),rgba(52,211,153,.5) 30%,rgba(52,211,153,.14) 70%,rgba(52,211,153,0)) bottom left/100% 1px no-repeat}
.vc-title{font-family:var(--fd);font-size:var(--ttl);font-weight:500;letter-spacing:.18em;line-height:1.2;text-transform:uppercase;color:#d3f3e6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.vc-chip{display:flex;align-items:center;gap:6px;flex-shrink:0;font-family:var(--fd);font-size:calc(var(--ttl) * .87);font-weight:600;letter-spacing:.07em;line-height:1.2;text-transform:uppercase;color:#c4ecdb;border:1px solid rgba(95,240,192,.4);border-radius:4px;background:rgba(3,22,16,.72);padding:3px 7px;white-space:nowrap}
.vc-chip i{width:6px;height:6px;border-radius:50%;background:#5eead4;box-shadow:0 0 6px rgba(94,234,212,.8)}
.vc-chip button{all:unset;cursor:pointer;color:#5ff0c0;padding:7px 7px 7px 8px;margin:-7px -7px -7px -2px}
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
.vc-need{display:none}   /* what a block takes is in the picture, where that has labels; the vault's always has this one */
.vc-val{font-family:var(--fm);font-size:var(--val);font-weight:700;line-height:1.2;white-space:nowrap}
.vc-val small{font-size:var(--unit);font-weight:500;color:var(--mut);margin-left:.45em}
.vc-val small.pre{margin:0 .5em 0 0}
.vc .good{color:#5ff0c0}.vc .gold{color:#FCD34D}.vc .fair{color:#fcd34d}.vc .bad{color:#fb7185}
.vc-foot{grid-area:foot;display:flex;justify-content:space-between;gap:12px;border-top:1px solid rgba(95,240,192,.22);margin-top:clamp(5px,1.6cqh,13px);padding-top:clamp(4px,1.25cqh,10px)}
.vc-foot > *{min-width:0;overflow:hidden;text-overflow:ellipsis}.vc-foot b{font-weight:500;color:#ecfdf5}.vc-foot > :last-child{flex-shrink:0;overflow:visible}
.rent-slot .vc-foot{justify-content:flex-start;gap:clamp(18px,5cqw,34px)}   /* the desktop's page dots come up over the card's right end */
.vc-chip b{font:inherit}.vc-few{display:none}
/* a phone: the Share button took some of the title's room, and "Braiins" says it, too; the smallest have less still */
@container vault (max-width:430px){.vc-title{letter-spacing:.14em}.vc-long{display:none}.vc-few{display:inline}}
@container vault (max-width:310px){.vc-title{letter-spacing:.08em}}
/* a short phone (Safari's own bars take a third of it): the vault beside its three big numbers */
@container vault (max-height:559px) and (max-width:699px){
  .vc-in{grid-template-columns:54% minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto auto;grid-template-areas:"head head" "scene nums" "cells cells" "foot foot"}
  .vc-scene{--vc-mode:short}
  .own .vc-need{display:flex}.own .vc-third{display:none}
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
  .vc-cells{grid-template-columns:1.09fr 1.01fr 1.05fr 1.062fr 1.022fr;gap:clamp(5px,4.4cqh,30px) clamp(6px,.8cqw,14px);margin-top:0}
  .vc-lab{letter-spacing:.05em}
  .vc-val small{margin-left:.36em}.vc-val small.pre{margin:0 .32em 0 0}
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
  .vc-head{padding-bottom:3px}.vc-chip{padding:1px 6px}.vc-chip button{padding-right:6px;margin-right:-6px}
  .vc-nums{flex-direction:row;justify-content:space-between;align-items:flex-start;align-self:center;padding:0;gap:8px}
  .vc-num:nth-child(1){align-items:flex-start}.vc-num:nth-child(2){align-items:center}
  .vc-num .vc-sub,.vc-foot,.vc-cell:not(.vc-first){display:none}
  .own .vc-cell.vc-need{display:flex}.own .vc-cell.vc-now{display:none}   /* the hashrate is on the card over this one */
  .vc-cells{grid-template-columns:repeat(4,auto);justify-content:space-between;gap:clamp(1px,2.4cqh,8px) 8px;margin-top:0}
  .vc-lab{letter-spacing:.05em}
  .vc-cell{order:var(--o)}
  .vc-cv{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 24px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 24px),transparent);-webkit-mask-composite:source-over;mask-composite:add}
}
`;

// Where the vault goes in the layout the card is in. The wall fades out into the
// card: 24px on a wide screen, 30 below the vault on a phone (the masks above)
// A look with a frame of its own (styles/looks.css) says how wide it is: the scene keeps inside it, and has no wall to go on behind it
function place({ mode, W, H, top, bottom, right, root }) {
  const css = getComputedStyle(root), f = parseFloat(css.getPropertyValue('--f')) || 0, gap = parseFloat(css.getPropertyValue('--head-gap')) || 0;   // the head can be a plate, to keep clear of
  if (mode === 'wide') { const w = Math.round(right + 14); return { w, h: H, box: { l: 6 + f, t: Math.max(H * 0.026, f + 3), r: w - 26, b: Math.min(H * 0.966, H - f - 3), top: 22, hug: true } }; }
  if (mode === 'strip') { const w = Math.round(right + 12); return { w, h: H, box: { l: 4 + f, t: 3 + f, r: w - 24, b: H - 5 - f, top: 14, labels: false, hug: true } }; }
  if (mode === 'short') return { w: W, h: Math.round(bottom + 14), box: { l: 4 + f, t: top + gap, r: right + 4, b: bottom - 2, top: 17, labels: false, hug: true } };
  return { w: W, h: Math.round(bottom + 30), box: { l: 4 + f, t: top - 4 + gap * 2, r: W - 4 - f, b: bottom - (f ? 2 : 6), top: 22 } };
}

// The paintings (their own address when they change: the browser keeps them)
const loadPaintings = paintings({ wall: '/vault/wall.webp?v=2861e2b5', inside: '/vault/inside.webp?v=7285145a', wheel: '/vault/wheel.webp?v=783103e6', bolt: '/vault/bolt.webp?v=db967250', cash: '/vault/cash.webp?v=a7539c0b', pin: '/vault/pin.webp?v=9445349d', arm: '/vault/arm.webp?v=aa7cbfe0', leaf: '/vault/leaf.webp?v=e680e563' });

export default function VaultCard({ rentals, network, blockReward, fiatPrice, currency, aliases, hold = false, calm = false, tt = (x) => x }) {
  const [pick, setPick] = useState(null);
  const list = Array.isArray(rentals) ? rentals.filter(Boolean) : [];
  const at = Math.max(0, list.findIndex((r) => r.name === pick));
  const rental = list[at] || null;
  // stay on the one that is showing: two alike in speed would keep trading places
  useEffect(() => { if (rental && rental.name !== pick) setPick(rental.name); }, [rental && rental.name]);
  const net = Number(network && network.difficulty) || 0;
  const reward = Number(blockReward && blockReward.totalBtc) || 3.125;
  const canvas = useRef(null), slot = useRef(null), said = useRef(null);
  const still = useReducedMotion();
  const up = (s) => tt(s).toLocaleUpperCase();
  const own = rentalLook(), say = own ? own.words : VAULT_WORDS, sum = reward.toFixed(2);   // the page loads again when the theme is changed
  const text = useMemo(() => ({ open: up(say.open), block: up('Block'), vault: up(say.name), fresh: up(say.fresh), sum }), [tt, sum]);
  const { showing } = useRentalScene({ create: own ? own.create : createVault, place, mode: '--vc-mode', canvas, slot, said, sound: own ? own.sound : 'latch', rental, net, reward, unit: 'BCH', hold, calm: calm || still, text,
    setup: withPaintings(own ? own.load : loadPaintings) });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 20000); return () => clearInterval(id); }, []);
  useFitWords(() => canvas.current && canvas.current.parentElement, '.vc-lab,.vc-big,.vc-val,.vc-sub,.vc-foot > :first-child', [tt, rental, showing]);
  if (!rental) return null;

  const s = vaultStats({ rental: showing ? { ...rental, ...showing } : rental, net, reward, price: Number(fiatPrice) || 0, now: Math.max(now, rental.last) });
  const locks = showing && !hold ? 5 : s.locks;
  const worker = (aliases && aliases[rental.name]) || (rental.kind === 'preview' ? tt('Preview') : workerOf(rental.name));
  const cell = (label, value, order, { unit, cls, title, first, also } = {}) => (
    <div className={'vc-cell' + (first ? ' vc-first' : '') + (also ? ' ' + also : '')} style={{ '--o': order }} title={title}>
      <div className="vc-lab">{tt(label)}</div>
      <div className={'vc-val' + (cls ? ' ' + cls : '')}>{value}{unit ? <small>{unit}</small> : null}</div>
    </div>
  );
  const [everyN, everyU] = s.every, need = net > 0 ? oneDecimal(net, true).split(' ') : ['–'];
  return (
    <div className={own ? 'vc own' : 'vc'} data-rental={rental.kind}>
      <style>{CSS}</style>
      <canvas ref={canvas} className="vc-cv" role="img" aria-label={`${tt(say.title)}: ${tt('{n} of 5').replace('{n}', locks)} ${tt(say.steps)}, ${tt('Block')} ${need.join(' ')}`} />
      <div className="vc-in">
        <div className="vc-head">
          <div className="vc-title">▸ {tt(say.title)}</div>
          <div className="vc-chip"><i /><span>{list.length > 1 || !SHORT[rental.kind] ? SHORT[rental.kind] || tt(KINDS[rental.kind] || KINDS.rental) : <><b className="vc-long">{tt(KINDS[rental.kind])}</b><b className="vc-few">{SHORT[rental.kind]}</b></>} · {rental.proto === 'sv2' ? 'SV2' : 'SV1'}</span>
            {list.length > 1 && <button type="button" aria-label={tt('Next rental')} onClick={() => setPick(list[(at + 1) % list.length].name)}>{at + 1}/{list.length} ›</button>}
            {rental.kind !== 'preview' && <ShareButton className="" kind="rental" tt={tt} draw={() => drawRental({ hr: Math.max(rental.hashrate || 0, rental.average || 0), where: `${SHORT[rental.kind] || tt(KINDS.rental)} · ${s.time}`, best: (rental.vault.top || [])[0] || 0, need: net, found: (rental.blocks || []).length, at: rental.last }, tt)}><ShareIcon/></ShareButton>}
          </div>
        </div>
        <div className="vc-scene" ref={slot}><div className="rent-said" ref={said} aria-hidden="true"/></div>
        <div className="vc-nums">
          <div className="vc-num"><div className="vc-lab">{tt(say.steps)}</div><div className="vc-big good">{tt('{n} of 5').replace('{n}', locks)}</div><div className="vc-sub">{tt('each 10× harder')}</div></div>
          <div className="vc-num"><div className="vc-lab">{tt(say.won)}</div><div className="vc-big">{s.cracked}</div><div className="vc-sub">{s.cracked ? `+${s.won.toFixed(2)} BCH` : tt('so far')}</div></div>
          <div className="vc-num"><div className="vc-lab">{tt(say.prize)}</div><div className="vc-big gold">{reward.toFixed(2)} BCH</div><div className="vc-sub">{money(reward * (Number(fiatPrice) || 0), currency) || '\u00a0'}</div></div>
        </div>
        <div className="vc-cells">
          {cell('Chance so far', <Odds c={s.chances[0]} tt={tt}/>, 0, { first: true, cls: 'good', title: tt(say.tip) })}
          {cell('This hour', <Odds c={s.chances[1]} tt={tt}/>, 1, { first: true })}
          {cell('Next 24 hours', <Odds c={s.chances[2]} tt={tt}/>, 2, { first: true })}
          {cell('Best try', s.top[0][0], 5, { first: true, unit: s.top[0][1], cls: 'gold', title: s.ofBlock ? tt('{p} of a block').replace('{p}', s.ofBlock) : undefined })}
          {cell('2nd best', s.top[1][0], 6, { unit: s.top[1][1] })}
          {cell('3rd best', s.top[2][0], 7, { unit: s.top[2][1], also: 'vc-third' })}
          {cell('Block', need[0], 7, { also: 'vc-need', unit: need[1], cls: 'gold' })}
          {cell('Speed now', s.speed[0], 10, { first: true, unit: s.speed[1], also: 'vc-now' })}
          {cell('Average', s.average[0], 11, { unit: s.average[1], title: tt('What it has delivered since it started') })}
          {cell('Rejected', s.rejected, 12, { first: true, cls: s.rejected === '–' ? '' : s.rejectLevel })}
          {cell('Tries', s.tries, 8)}
          {cell('A minute', s.perMin, 9)}
          {cell('Work done', s.work[0], 13, { first: true, unit: s.work[1] })}
          {cell('Block every', everyN, 3, { first: true, unit: everyU ? tt(everyU) : '', title: tt('On average, at this speed') })}
          {cell('Expected pay', s.paysFiat ? <Amount wide={.606}>{money(s.paysFiat, currency)}</Amount> : s.pays > 0 ? s.pays.toFixed(3) : '–', 4, { unit: !s.paysFiat && s.pays > 0 ? 'BCH' : '', title: tt('What this much work earns on average') })}
          {cell('Of your pool', s.share, 14)}
        </div>
        <div className="vc-foot vc-sub"><span>{tt('worker')} <b>{worker}</b></span><span>{tt('This rental')} · {tt('{t} in').replace('{t}', s.time)}</span></div>
      </div>
    </div>
  );
}
