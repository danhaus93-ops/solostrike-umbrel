// LoneStrike's card for a hashrate rental (3.9.32), where LoneStrike Cash has VaultCard.jsx. It is there only while a rental
// is mining, ahead of the other cards on a phone and in Strike Velocity's place on a wide screen, and has the whole
// height of its slot: nothing on it scrolls.
//
// Its picture is Break the Block in the theme's own color (block/scene.js, 3.9.55; until then the
// drill of "Strike Gold"), and in Steampunk the Iron Mole (mole.js). Both have the ground's seven steps (scene.js).
//
// stats.js works out the numbers, which lie on the picture; this feeds both from poolState.rentals (api/src/rentals.js).
// A share goes to the scene as it comes in; a block opens it once the full-screen celebration over it is gone, and
// the numbers stay the finished round's until the next one has begun (rental/useRentalScene.js).
import ShareButton, { ShareIcon } from '../ShareButton.jsx';
import { drawRental } from '../../share-picture.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LAYER_COUNT, STRIKE } from './scene.js';
import { createMole, isMole, loadMole, mineTitle } from './mole.js';
import { BLOCK_WORDS, blockOf, placeBlock } from '../block/scene.js';
import { CRACK } from '../vault/scene.js';
import { mineStats, money, workerOf } from './stats.js';
import { oneDecimal } from '../rental/draw.js';
import { useRentalScene, useReducedMotion } from '../rental/useRentalScene.js';
import Odds from '../rental/Odds.jsx';
import { useFitWords } from '../rental/fitWords.js';
import Amount from '../Amount.jsx';
import { withPaintings } from '../rental/paintings.js';

const KINDS = { braiins: 'Braiins rental', nicehash: 'NiceHash rental', mrr: 'MRR rental', rental: 'Rental', preview: 'Preview' };
const SHORT = { braiins: 'Braiins', nicehash: 'NiceHash', mrr: 'MRR' };     // beside "1/2", where there is less room
const QUIET_MS = 75 * 1000;                                                 // no share for this long: the Iron Mole's screw stops turning

const CSS = `
.mc{--c1:245,166,35;--dk:10,5,1;--ink:#F3E6D2;--mut:#d8c3a4;--a1:#FFB534;--a2:#FFC94D;--cy:#00FFD1;container:mine/size;direction:ltr;text-align:left;position:relative;height:640px;border-radius:16px;overflow:hidden;background:var(--ground,#0f0b08);color:var(--ink);box-shadow:0 8px 24px rgba(0,0,0,.6)}
.mc-in{--lab:clamp(8.2px,1.41cqh,10.6px);--val:clamp(12.6px,2.35cqh,18px);--unit:clamp(8.6px,1.53cqh,11.6px);--big:clamp(19px,3.96cqh,30px);--sub:clamp(8.8px,1.61cqh,12px);--ttl:clamp(9.6px,1.64cqh,12px);--gap:clamp(3.5px,1.03cqh,9px)}
.ss-carousel .ss-card > .mc{flex:1 1 0;height:auto;min-height:340px}
.rent-slot > .mc{height:100%;border-radius:10px;box-shadow:none}
.mc::after{content:'';position:absolute;inset:0;border-radius:inherit;border:1px solid rgba(var(--c1),.38);pointer-events:none}
.mc-cv{position:absolute;left:0;top:0;display:block;pointer-events:none}
.mc-in{position:relative;box-sizing:border-box;height:100%;padding:clamp(11px,2.35cqh,17px) clamp(15px,5.6cqw,22px) clamp(6px,1.25cqh,10px);display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto auto auto;grid-template-areas:"head" "scene" "nums" "cells" "foot"}
.mc-nums,.mc-cells,.mc-foot{text-shadow:0 1px 2px rgba(var(--dk),.95),0 0 7px rgba(var(--dk),.75)}
.mc-head{grid-area:head;display:flex;justify-content:space-between;align-items:center;gap:10px;min-width:0;padding-bottom:7px}
.mc-title{font-family:var(--fd);font-size:var(--ttl);font-weight:500;letter-spacing:.18em;line-height:1.2;text-transform:uppercase;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;text-shadow:0 1px 3px rgba(var(--dk),.9)}
.mc-chip{display:flex;align-items:center;gap:6px;flex-shrink:0;font-family:var(--fd);font-size:calc(var(--ttl) * .87);font-weight:600;letter-spacing:.07em;line-height:1.2;text-transform:uppercase;color:var(--ink);border:1px solid rgba(var(--c1),.45);border-radius:4px;background:rgba(var(--dk),.76);padding:3px 7px;white-space:nowrap}
.mc-chip i{width:6px;height:6px;border-radius:50%;background:var(--cy);box-shadow:0 0 6px var(--cy)}
.mc-chip button{all:unset;cursor:pointer;color:var(--a2);padding:7px 7px 7px 8px;margin:-7px -7px -7px -2px}
.mc-chip b{font:inherit}.mc-few{display:none}
@container mine (max-width:430px){.mc-title{letter-spacing:.14em}.mc-long{display:none}.mc-few{display:inline}}   /* a phone: the Share button took some of the room. "Braiins" says it, too */
.mc-chip button:focus-visible{outline:2px solid var(--a2);border-radius:4px}
.mc-scene{grid-area:scene;min-height:0;--mc-mode:tall}
.mc-nums{grid-area:nums;display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.mc-num{display:flex;flex-direction:column;gap:clamp(1px,.4cqh,3px);min-width:0}
.mc-num:nth-child(2){align-items:center}.mc-num:nth-child(3){align-items:flex-end}
.mc-lab{font-family:var(--fd);font-size:var(--lab);font-weight:500;letter-spacing:.09em;line-height:1.2;text-transform:uppercase;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.mc-big{font-family:var(--fd);font-size:var(--big);font-weight:700;line-height:1.08;white-space:nowrap}
.mc-sub{font-family:var(--fm);font-size:var(--sub);font-weight:500;line-height:1.25;color:var(--mut);white-space:nowrap}
.mc-title,.mc-chip span,.mc-lab,.mc-big,.mc-sub,.mc-val,.mc-foot span{unicode-bidi:plaintext}   /* Arabic reads its own way in a card laid out left to right */
.mc-cells{grid-area:cells;display:grid;grid-template-columns:1.1fr 1.06fr .98fr;gap:var(--gap) 8px;margin-top:clamp(4px,1.32cqh,11px)}
.mc-cell{display:flex;flex-direction:column;gap:clamp(0px,.38cqh,3px);min-width:0}
.mc-need{display:none}   /* what a block takes is in the picture (goalPlate), where that has labels */
.mc-val{font-family:var(--fm);font-size:var(--val);font-weight:700;line-height:1.2;white-space:nowrap}
.mc-val small{font-size:var(--unit);font-weight:500;color:var(--mut);margin-left:.45em}
.mc-val small.pre{margin:0 .5em 0 0}
.mc .amb{color:var(--a1)}.mc .gold{color:#FFC94D}.mc .cy{color:var(--cy)}.mc .good{color:#5BFF86}.mc .fair{color:#FFD257}.mc .bad{color:#FF7A6B}
.mc-foot{grid-area:foot;display:flex;justify-content:space-between;gap:12px;border-top:1px solid rgba(var(--c1),.26);margin-top:clamp(4px,1.32cqh,11px);padding-top:clamp(3px,1.03cqh,8px)}
.mc-foot > *{min-width:0;overflow:hidden;text-overflow:ellipsis}.mc-foot b{font-weight:500;color:var(--ink)}.mc-foot > :last-child{flex-shrink:0;overflow:visible}
.rent-slot .mc-foot{justify-content:flex-start;gap:clamp(18px,5cqw,34px)}   /* the desktop's page dots come up over the card's right end */
/* a very short phone (a small one, under Safari's own bars): the rig beside its three big numbers */
@container mine (max-height:429px) and (max-width:699px){
  .mc-in{grid-template-columns:54% minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto auto;grid-template-areas:"head head" "scene nums" "cells cells" "foot foot"}
  .mc-scene{--mc-mode:side}
  .mc.blk .mc-need{display:flex}.mc.blk .mc-third{display:none}   /* the block's lamps have no labels here */
  .mc-nums{flex-direction:column;justify-content:center;align-items:flex-end;gap:clamp(4px,2cqh,12px);padding-left:10px}
  .mc-num,.mc-num:nth-child(2){align-items:flex-end}
  .mc-in{--big:clamp(17px,4.9cqh,26px);--val:clamp(12.2px,2.95cqh,16px);--lab:clamp(8px,1.85cqh,10px);--unit:clamp(8.2px,1.95cqh,10.6px);--sub:clamp(8.4px,2.05cqh,11px);--ttl:clamp(9.4px,2.2cqh,11.4px);--gap:clamp(3px,1cqh,8px)}
}
/* wider than a phone is tall: the smaller numbers in five columns */
@container mine (max-height:559px) and (min-width:460px) and (max-width:699px){
  .mc-cells{grid-template-columns:repeat(5,minmax(0,1fr));gap:clamp(4px,2cqh,12px) 8px}
  .mc-cell{order:var(--o)}
  .mc-in{--val:clamp(12px,3.4cqh,17px);--lab:clamp(7.6px,2.1cqh,10px);--unit:clamp(8px,2.2cqh,11px)}
}
/* a wide screen: the rig on the left, everything else beside it on more of the same ground */
@container mine (min-width:700px){
  .mc-in{padding:clamp(8px,3.35cqh,22px) clamp(12px,2.2cqw,26px) clamp(8px,3.35cqh,22px) 0;grid-template-columns:min(46cqw,101cqh) minmax(0,1fr);column-gap:clamp(10px,1.4cqw,22px);grid-template-rows:auto minmax(0,1fr) auto auto;grid-template-areas:"scene head" "scene nums" "scene cells" "scene foot"}
  .mc-scene{--mc-mode:wide}
  .mc-head{background:linear-gradient(90deg,rgba(var(--c1),.7),rgba(var(--c1),.52) 30%,rgba(var(--c1),.15) 70%,rgba(var(--c1),0)) bottom left/100% 1px no-repeat}
  .mc-nums{align-self:center}
  .mc-cells{grid-template-columns:1.04fr 1.04fr 1.1fr .96fr 1fr;gap:clamp(5px,4.4cqh,30px) clamp(5px,.75cqw,14px);margin-top:0}
  .mc-lab{letter-spacing:.05em}
  .mc-val small{margin-left:.36em}.mc-val small.pre{margin:0 .32em 0 0}
  .mc-foot{margin-top:clamp(5px,3.6cqh,26px)}
  .mc-cell{order:var(--o)}
  .mc-in{--lab:clamp(7.6px,min(2.2cqh,1.01cqw),14px);--val:clamp(12px,min(3.8cqh,1.77cqw),26px);--unit:clamp(7.8px,min(2.4cqh,1.08cqw),15px);--big:clamp(20px,min(7.75cqh,3.72cqw),52px);--sub:clamp(8.6px,min(2.84cqh,1.36cqw),17px);--ttl:clamp(9.4px,min(2.84cqh,1.36cqw),16px)}
}
/* a phone on its side, a very small window: a strip with the numbers that matter most */
@container mine (max-height:199px) or ((max-height:269px) and (max-width:699px)){
  .mc-in{padding:clamp(5px,3cqh,9px) 14px clamp(5px,3cqh,9px) 0;grid-template-columns:min(31cqw,92cqh) minmax(0,1fr);column-gap:14px;grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:"scene head" "scene nums" "scene cells";
    --ttl:clamp(9px,5.4cqh,12px);--lab:clamp(7.4px,4.4cqh,10px);--big:clamp(15px,11cqh,26px);--val:clamp(11.4px,7.4cqh,17px);--unit:clamp(7.6px,4.6cqh,11px)}
  .mc-scene{--mc-mode:strip}
  .mc-head{padding-bottom:3px}.mc-chip{padding:1px 6px}.mc-chip button{padding-right:6px;margin-right:-6px}
  .mc-nums{flex-direction:row;justify-content:space-between;align-items:flex-start;align-self:center;padding:0;gap:8px}
  .mc-num:nth-child(1){align-items:flex-start}.mc-num:nth-child(2){align-items:center}
  .mc-num .mc-sub,.mc-foot,.mc-cell:not(.mc-first){display:none}
  .mc-cell.mc-need{display:flex}.mc-cell.mc-now{display:none}   /* the hashrate is on the card over this one */
  .mc-cells{grid-template-columns:repeat(4,auto);justify-content:space-between;gap:clamp(1px,2.4cqh,8px) 8px;margin-top:0}
  .mc-lab{letter-spacing:.05em}
  .mc-cell{order:var(--o)}
}
/* Steampunk: in the riveted frame its other cards have (3.9.40) */
:root[data-theme="steampunk"] .mc{--f:9px;--fw:30px;border-radius:6px}
:root[data-theme="steampunk"] .rent-slot > .mc{--f:7px;--fw:24px}
:root[data-theme="steampunk"] .mc::after{border:var(--f) solid transparent;border-image:var(--steam-frame) 90 / var(--fw) / 0 round}
:root[data-theme="steampunk"] .mc-title{letter-spacing:.1em}@container mine (max-width:430px){:root[data-theme="steampunk"] .mc-title{letter-spacing:.08em}}
:root[data-theme="steampunk"] .mc-in{padding:calc(var(--f) + clamp(2px,1.5cqh - 1px,9px)) clamp(19px,5.6cqw,24px) calc(var(--f) + clamp(1px,.7cqh - 1px,6px))}
@container mine (min-width:700px){:root[data-theme="steampunk"] .mc-in{padding:calc(var(--f) + clamp(2px,2cqh,14px)) clamp(16px,2.2cqw,26px) calc(var(--f) + clamp(2px,2cqh,14px)) 0}}
@container mine (max-height:199px) or ((max-height:269px) and (max-width:699px)){:root[data-theme="steampunk"] .mc-in{padding:calc(var(--f) + clamp(0px,1.4cqh,3px)) 18px calc(var(--f) + clamp(0px,1.4cqh,3px)) 0}}
`;

// Where the Iron Mole's ground is in the layout the card is in: it fills the card, dug from the card's top down, and the
// numbers lie on the dimmed gold under it
function placeMole({ mode, W, H, top, bottom, right, root, at }) {
  const inset = 15;                                      // px: clear of the riveted frame
  if (mode === 'wide' || mode === 'strip') {
    const tall = mode === 'wide', g = Math.round(right + (tall ? 2 : 4)), s = g / 369, cy = H - Math.min(45 * s, H * 0.14);
    return { w: W, h: H, fine: true, box: { ground: g, inset, sy: H * (tall ? 0.075 : 0.05), cy, under: H - cy - 8, labels: tall, dim: { right: g - (tall ? 52 * s : 26) }, words: { x: g / 2, y: H * 0.413 + (cy - H * 0.413) * 0.52, k: Math.max(s, 0.42) } } };
  }
  const h = bottom - top, sy = top + 3;
  if (mode === 'side') {
    const cy = bottom - Math.min(18, h * 0.09), to = at(root.querySelector('.mc-nums')).r - Math.min(W * 0.36, 190);
    return { w: W, h: H, fine: true, box: { ground: Math.round(right + 6), inset, sy, cy, under: bottom - cy, dim: { down: bottom - 14, right: to, much: 0.82 }, words: { x: Math.max(to, 60) / 2, y: sy + (cy - sy) * 0.5, k: Math.min(Math.min(W / 369, 1.2) * 0.86, h / 210) } } };
  }
  const s = W / 369, cy = bottom - Math.min(36 * s, h * 0.107), y0 = top + h * 0.426;
  return { w: W, h: H, fine: true, box: { ground: W, inset, sy, cy, under: bottom - cy, dim: { down: bottom - Math.min(28 * s, h * 0.083) }, words: { x: W / 2, y: sy + (cy - sy) * 0.5, k: Math.min(s, 1.5, Math.max((cy - y0) / 105, 0.62)) } } };
}

const MINE_WORDS = { steps: 'Layers down', each: 'each 10× harder', won: 'Gold strikes', prize: 'Down there', tip: 'For this block, from the work done on it' };

export default function MineCard({ rentals, network, blockReward, fiatPrice, currency, aliases, hold = false, calm = false, dress = true, tt = (x) => x }) {
  const [pick, setPick] = useState(null);
  const list = Array.isArray(rentals) ? rentals.filter(Boolean) : [];
  const at = Math.max(0, list.findIndex((r) => r.name === pick));
  const rental = list[at] || null;
  // stay on the one that is showing: two alike in speed would keep trading places
  useEffect(() => { if (rental && rental.name !== pick) setPick(rental.name); }, [rental && rental.name]);
  const net = Number(network && network.difficulty) || 0;
  const reward = Number(blockReward && blockReward.totalBtc) || 3.125;
  const canvas = useRef(null), slot = useRef(null), said = useRef(null);
  const still = useReducedMotion(), [B] = useState(() => (isMole() ? null : blockOf() || blockOf('classic'))), say = B ? BLOCK_WORDS : MINE_WORDS, title = mineTitle();      // the page loads again when the theme is changed
  const text = useMemo(() => { const up = (s) => tt(s).toLocaleUpperCase(); return { deep: up('Shares this deep'), togo: tt('{n}× to go'), block: up('Block'), strike: up('Gold strike!'), ...(B ? { open: up(say.open), vault: up(say.name), fresh: up(say.fresh) } : null) }; }, [tt]);
  const { showing, scene, wake } = useRentalScene({ create: B ? B.create : createMole, place: B ? placeBlock : placeMole, mode: '--mc-mode', canvas, slot, said, sound: B ? 'crystal' : 'mole', rental, net, reward, unit: 'BTC', hold, calm: calm || (still && 'less'), text,
    setup: withPaintings(B ? B.load : loadMole) });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 20000); return () => clearInterval(id); }, []);
  useEffect(() => { if (scene.current) { scene.current.setLook({ dress }); wake.current(); } }, [dress]);      // Halloween's bats and spiders, while its decorations are on
  const mining = !!rental && Math.max(now, rental.last) - rental.last < QUIET_MS;
  useEffect(() => { if (scene.current) { scene.current.setActive(mining); wake.current(); } }, [mining]);
  // a strike is counted as the gold comes down, not before
  const paying = !!(showing && showing.paying);
  const [counted, setCounted] = useState(false);
  useEffect(() => {
    if (!paying) { setCounted(false); return undefined; }
    const id = setTimeout(() => setCounted(true), (B ? CRACK : STRIKE).title * 1000);
    return () => clearTimeout(id);
  }, [paying]);
  useFitWords(() => canvas.current && canvas.current.parentElement, '.mc-lab,.mc-big,.mc-val,.mc-sub,.mc-foot > :first-child', [tt, rental, showing, counted]);
  if (!rental) return null;

  const s = mineStats({ rental: showing ? { ...rental, vault: showing.vault, blocks: counted ? rental.blocks : showing.blocks } : rental, net, reward, price: Number(fiatPrice) || 0, now: Math.max(now, rental.last) });
  const layers = paying ? LAYER_COUNT : s.layers;
  const worker = (aliases && aliases[rental.name]) || (rental.kind === 'preview' ? tt('Preview') : workerOf(rental.name));
  const cell = (label, value, order, { unit, cls, title, first, also } = {}) => (
    <div className={'mc-cell' + (first ? ' mc-first' : '') + (also ? ' ' + also : '')} style={{ '--o': order }} title={title}>
      <div className="mc-lab">{tt(label)}</div>
      <div className={'mc-val' + (cls ? ' ' + cls : '')}>{value}{unit ? <small>{unit}</small> : null}</div>
    </div>
  );
  const [everyN, everyU] = s.every, need = net > 0 ? oneDecimal(net, true).split(' ') : ['–'];
  return (
    <div className={B ? 'mc blk' : 'mc'} style={B ? B.css : undefined} data-rental={rental.kind}>
      <style>{CSS}</style>
      <canvas ref={canvas} className="mc-cv" role="img" aria-label={`${tt(title)}: ${tt(say.steps)} ${layers}/${LAYER_COUNT}, ${tt('Block')} ${need.join(' ')}`} />
      <div className="mc-in">
        <div className="mc-head">
          <div className="mc-title" data-fit>▸ {tt(title)}</div>
          <div className="mc-chip" data-fit><i /><span>{list.length > 1 || !SHORT[rental.kind] ? SHORT[rental.kind] || tt(KINDS[rental.kind] || KINDS.rental) : <><b className="mc-long">{tt(KINDS[rental.kind])}</b><b className="mc-few">{SHORT[rental.kind]}</b></>} · {rental.proto === 'sv2' ? 'SV2' : 'SV1'}</span>
            {list.length > 1 && <button type="button" aria-label={tt('Next rental')} onClick={() => setPick(list[(at + 1) % list.length].name)}>{at + 1}/{list.length} ›</button>}
            {rental.kind !== 'preview' && <ShareButton className="" kind="rental" tt={tt} draw={() => drawRental({ hr: Math.max(rental.hashrate || 0, rental.average || 0), where: `${SHORT[rental.kind] || tt(KINDS.rental)} · ${s.time}`, best: (rental.vault.top || [])[0] || 0, need: net, found: (rental.blocks || []).length, at: rental.last }, tt)}><ShareIcon/></ShareButton>}
          </div>
        </div>
        <div className="mc-scene" ref={slot}><div className="rent-said" ref={said} aria-hidden="true"/></div>
        <div className="mc-nums">
          <div className="mc-num"><div className="mc-lab">{tt(say.steps)}</div><div className="mc-big amb">{tt('{n} of 7').replace('{n}', layers)}</div><div className="mc-sub">{tt(say.each)}</div></div>
          <div className="mc-num"><div className="mc-lab">{tt(say.won)}</div><div className="mc-big">{s.found}</div><div className="mc-sub">{s.found ? `+${s.won.toFixed(2)} BTC` : tt('so far')}</div></div>
          <div className="mc-num"><div className="mc-lab">{tt(say.prize)}</div><div className="mc-big gold">{reward.toFixed(2)} BTC</div><div className="mc-sub">{money(reward * (Number(fiatPrice) || 0), currency) || '\u00a0'}</div></div>
        </div>
        <div className="mc-cells">
          {cell('Chance so far', <Odds c={s.chances[0]} tt={tt}/>, 0, { first: true, cls: 'cy', title: tt(say.tip) })}
          {cell('This hour', <Odds c={s.chances[1]} tt={tt}/>, 1, { first: true })}
          {cell('Next 24 hours', <Odds c={s.chances[2]} tt={tt}/>, 2, { first: true })}
          {cell('Best share', s.top[0][0], 5, { first: true, unit: s.top[0][1], cls: 'amb', title: s.ofBlock ? tt('{p} of a block').replace('{p}', s.ofBlock) : undefined })}
          {cell('2nd best', s.top[1][0], 6, { unit: s.top[1][1] })}
          {cell('3rd best', s.top[2][0], 7, { unit: s.top[2][1], also: 'mc-third' })}
          {cell('Block', need[0], 7, { also: 'mc-need', unit: need[1], cls: 'gold' })}
          {cell('Speed now', s.speed[0], 10, { first: true, unit: s.speed[1], also: 'mc-now' })}
          {cell('Average', s.average[0], 11, { unit: s.average[1], title: tt('What it has delivered since it started') })}
          {cell('Rejected', s.rejected, 12, { first: true, cls: s.rejected === '–' ? '' : s.rejectLevel })}
          {cell('Shares', s.tries, 8)}
          {cell('A minute', s.perMin, 9)}
          {cell('Work done', s.work[0], 13, { first: true, unit: s.work[1] })}
          {cell('Block every', everyN, 3, { first: true, unit: everyU ? tt(everyU) : '', title: tt('On average, at this speed') })}
          {cell('Expected pay', s.paysFiat ? <Amount wide={.606}>{money(s.paysFiat, currency)}</Amount> : s.pays > 0 ? s.pays.toFixed(4) : '–', 4, { unit: !s.paysFiat && s.pays > 0 ? 'BTC' : '', title: tt('What this much work earns on average') })}
          {cell('Of your pool', s.share, 14)}
        </div>
        <div className="mc-foot mc-sub"><span>{tt('worker')} <b>{worker}</b></span><span>{tt('This rental')} · {tt('{t} in').replace('{t}', s.time)}</span></div>
      </div>
    </div>
  );
}
