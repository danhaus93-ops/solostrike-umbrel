// A block you found: in Greenback a banknote of its own, printed with its height, what it
// paid, who found it and when; in The Vault a drawer of cash; in High Roller the jackpot
// machine with its three signs in line; in Jade Temple the treasure behind the door
import React from 'react';
import { fmtNum } from '../cards/num.js';
import { useBox } from '../cards/box.js';
import { calm } from '../steam/calm.js';
import { look } from './look.js';
import { word, when, localeOf } from '../../words.js';
import { JACKPOT, Jackpot } from './Roll.jsx';
import { ownName } from '../../workerName.js';
const INK = '#123a2b', PAPER = '#eff4e6', RED = '#a5341f';

const lastPart = (s) => ownName(String(s || '').replace(/ \(SV2\)$/, ''));
// a line of the note's small print: in a language that needs more room its letters get
// smaller, and where letters join up (Arabic, Hindi, Thai) they are not spaced apart
let ruler = null;
const wide = (s, font) => { try { ruler = ruler || document.createElement('canvas').getContext('2d'); ruler.font = font; return ruler.measureText(s).width; } catch (_) { return s.length * parseFloat(font) * 0.6; } };
function Print({ s, size, gap = 0, max, weight = 400, face = 'Old Standard TT', ...rest }) {
  const joined = /[\u0600-\u0e7f]/.test(s), g = joined ? 0 : gap, w = wide(s, `${weight} ${size * 4}px "${face}", serif`) / 4 + g * s.length, k = Math.min(1, max / Math.max(w, 1));
  return <text {...rest} fontFamily={`${face}, serif`} fontWeight={weight} fontSize={size * k} letterSpacing={g * k}>{s}</text>;
}
export function NoteBill({ block, at, style, blank = false }) {
  const h = block && block.height != null ? Number(block.height) : 0, sum = block && (Number(block.reward) > 1e5 ? Number(block.reward) / 1e8 : Number(block.reward)) || 3.125, who = lastPart(block && (block.finder || block.worker)) || word('solo');
  const d = new Date(at || (block && (block.ts || (block.foundAt || block.time || 0) * 1000)) || Date.now()), serial = blank ? 'LS 000 000 A' : `LS ${String(h).padStart(6, '0').replace(/(\d{3})(\d+)/, '$1 $2')} A`;
  const pay = sum.toFixed(3), T = { textAnchor: 'middle', fill: INK }, up = (s, v, loud = true) => (loud ? word(s, v).toLocaleUpperCase(localeOf()) : word(s, v));
  return (
    <div className={`nb-bill${blank ? ' blank' : ''}`} style={style} role="img" aria-label={blank ? word('Reserved for your first block') : `${up('Block {n}', { n: fmtNum(h) }, false)}, ${pay} BCH, ${who}`}>
      <svg viewBox="0 -7 640 276" width="100%" style={{ display: 'block', direction: 'ltr' }}>
        <image href="/note/wash.svg?v=ba25e9db" x="175" y="-14" width="290" height="290" opacity=".9"/>
        <image href="/note/wash.svg?v=ba25e9db" x="-90" y="-10" width="290" height="290" opacity=".55"/><image href="/note/wash.svg?v=ba25e9db" x="440" y="-10" width="290" height="290" opacity=".55"/>
        <text {...T} x="321" y="25" fontFamily="Old Standard TT" fontWeight="700" fontSize="24" letterSpacing="5.6">LONESTRIKE CASH</text>
        <Print {...T} x="320" y="40" size={9.6} gap={2.6} max={318} s={up('Mined solo, on my own node')}/>
        <text x="38" y="47" fontFamily="Courier Prime" fontWeight="700" fontSize="17.5" fill={RED}>{serial}</text><text x="600" y="247" textAnchor="end" fontFamily="Courier Prime" fontWeight="700" fontSize="17.5" fill={RED}>{serial}</text>
        <image href="/note/medal.svg?v=8623683f" x="-2" y="60" width="226" height="113"/>
        <text x="113.5" y="135" textAnchor="middle" fontFamily="Abril Fatface" fontSize="50" fill="#071d14" stroke="#071d14" strokeWidth="6" strokeLinejoin="round">{pay}</text>
        <text x="111" y="132.5" textAnchor="middle" fontFamily="Abril Fatface" fontSize="50" fill={PAPER} stroke={INK} strokeWidth="5" strokeLinejoin="round" paintOrder="stroke">{pay}</text>
        <rect x="27" y="168" width="168" height="19" rx="1.5" fill={PAPER} stroke={INK} strokeWidth="1.3"/><text {...T} x="111" y="181.4" fontFamily="Old Standard TT" fontWeight="700" fontSize="10.6" letterSpacing="2">BITCOIN CASH</text>
        {/* the miner, clear of the line above him */}
        <g transform="translate(320 223) scale(.94) translate(-320 -223)">
        <clipPath id="nbf"><ellipse cx="320" cy="128" rx="55.5" ry="67.5"/></clipPath>
        <g clipPath="url(#nbf)"><rect x="262" y="58" width="116" height="140" fill="#c9d8bf"/>{Array.from({ length: 54 }, (_, i) => <rect key={i} x="262" y={58 + i * 2.6} width="116" height=".8" fill={INK} opacity=".5"/>)}<image href="/note/miner.webp?v=ef9f486a" x="231" y="66" width="168" height="152.5"/></g>
        <image href="/note/oval.svg?v=b418d14c" x="241" y="34.6" width="158" height="189.6"/>
        </g>
        {/* the green seal's lines in red ink: a stencil, because an iPhone knows no color filter on a part of a drawing (3.9.52) */}
        <mask id="nbs" style={{ maskType: 'alpha' }}><image href="/note/seal.svg?v=fbd64878" x="444" y="44" width="146" height="146"/></mask><rect x="444" y="44" width="146" height="146" fill="#622317" mask="url(#nbs)"/>
        {Array.from({ length: 40 }, (_, i) => { const t = i / 40 * 6.2832; return <circle key={i} cx={517 + 46.5 * Math.cos(t)} cy={117 + 46.5 * Math.sin(t)} r="3.5" fill={RED}/>; })}<circle cx="517" cy="117" r="46.5" fill={RED}/>
        <circle cx="517" cy="117" r="42" fill="#e6eedd" stroke={RED} strokeWidth="1.6"/><image href="/note/picks.webp?v=42a29a22" x="477" y="82" width="80" height="70.3"/>
        <Print {...T} x="320" y="247" face="Abril Fatface" size={25} gap={1.4} max={250} s={up('Block {n}', { n: blank ? '______' : fmtNum(h) })}/>
        <path d="M40 226H186M440 211H604" stroke={INK} strokeWidth="1"/>
        <text x="113" y="220.5" textAnchor="middle" fontFamily="Courier Prime" fontWeight="700" fontSize="19" fill={INK}>{blank ? '' : who.slice(0, 14)}</text><Print {...T} x="113" y="237" size={9.5} gap={2} max={150} s={up('Found by')}/>
        <text x="522" y="206" textAnchor="middle" fontFamily="Courier Prime" fontWeight="700" fontSize="17" fill={INK}>{blank ? '' : when(d, { month: 'short', day: 'numeric', year: 'numeric' }).toLocaleUpperCase(localeOf())}</text><Print {...T} x="522" y="222" size={9.5} gap={2} max={162} s={up('Series of {n}', { n: d.getFullYear() })}/>
        {blank && <Print s={up('Specimen')} face="Abril Fatface" size={74} gap={11} max={560} x="320" y="152" textAnchor="middle" fill="none" stroke={RED} strokeWidth="2.4" transform="rotate(-9 320 131)"/>}
      </svg>
    </div>
  );
}
// r: the block; none: what waits for your first one: a note without its numbers, a shut box,
// a jackpot machine with nothing on its reels, a door that is still closed
export function LookTrophy({ r, main = true, i = 0, of = 1 }) {
  const b = r && r.block, kind = look(), high = kind === 'jade' ? [[108, 56, 42], [34, 34, 24]] : [[108, 96, 64], [40, 40, 36]];      // for one, two and three of them
  if (kind === 'note') return <div data-trophy={b ? (main ? 'main' : '') : undefined} style={{ position: 'absolute', left: '50%', top: b ? '50%' : 'calc(50% - 21px)', width: b ? 'min(94cqw, 208cqh)' : 'min(92cqw, calc(208cqh - 100px))', transform: `translate(-50%, -50%) rotate(${main ? -2 : i % 2 ? 5 : -7}deg)`, zIndex: 3 - i }}><NoteBill block={b} at={r && r.ts} blank={!b}/></div>;
  const stands = { 'data-trophy': b ? (main ? 'main' : '') : undefined, style: { flex: 'none', height: main ? `min(calc(100cqh - 52px), ${high[0][of - 1]}cqw, 250px)` : `min(62cqh, ${high[1][of - 1]}cqw, 140px)`, filter: `drop-shadow(0 5px 5px rgba(0,0,0,.8))${b ? '' : ' brightness(.86)'}` } };
  if (kind === 'roll') return <div {...stands}><Jackpot blank={!b} lit={!!b} style={{ height: '100%', width: 'auto', aspectRatio: `${JACKPOT.w} / ${JACKPOT.h}` }}/></div>;
  if (kind === 'jade') return <div {...stands}><img src={b ? '/jade/treasure.webp?v=c8a0f675' : '/jade/door.webp?v=f7801874'} alt="" draggable={false} style={{ display: 'block', height: '100%', aspectRatio: '720 / 721', filter: b ? 'drop-shadow(0 0 18px rgba(255,214,130,.45))' : undefined }}/></div>;
  return b ? <Box k="drawer" main={main} of={of} lit/> : <Box k="box" main/>;
}
// The Vault's: a deposit box, its drawer full of cash, or shut until the first block. It
// stands on the case's steel shelf (--shelf in looks.css)
const BOX = { drawer: 450 / 422, box: 423 / 409 }, BOXES = { drawer: '/vault/drawer.webp?v=c856bc05', box: '/vault/box.webp?v=023ace66' };
function Box({ k, main, lit, of = 1 }) {
  return <img src={BOXES[k]} alt="" draggable={false} data-trophy={lit ? (main ? 'main' : '') : undefined} style={{ display: 'block', height: main ? `min(calc(100cqh - 60px), ${([76, 63, 42][of - 1] / BOX[k]).toFixed(1)}cqw, ${k === 'box' ? 170 : 216}px)` : `min(56cqh, ${of > 2 ? 21 : 25}cqw, 110px)`, aspectRatio: String(BOX[k]), filter: `drop-shadow(0 5px 5px rgba(0,0,0,.85))${lit ? ' drop-shadow(0 0 16px rgba(80,240,170,.35))' : ''}` }}/>;
}
// a picture in the room a card leaves, and how wide it is to its height
const PIECE = {
  note: { stratum: ['/note/mine.webp?v=224f7b72', 1.08], health: ['/note/bank.webp?v=dc4a1a7b', 1.42], near: ['/note/anvil.webp?v=a76ff8e5', .7] },
  vault: { stratum: ['/vault/keys.webp?v=d24810b3', .83], health: ['/vault/timelock.webp?v=77c0b98e', 1.33], near: ['/vault/bell.webp?v=a9180edb', .58] },
  roll: { stratum: ['/roll/keys.webp?v=c6c0db25', 1.04], health: ['/roll/cage.webp?v=0c1ff67c', 1], near: ['/roll/slot.webp?v=b612b7c6', .605] },
  jade: { stratum: ['/jade/door.webp?v=f7801874', 1], health: ['/jade/bowl.webp?v=3864884f', .8, 'fire'], near: ['/jade/jaguar.webp?v=24dd55e8', .598] },
};
export function LookPiece({ k, h = 118, least = 56, style, className = '' }) {
  // it takes the room that is left on the card, whole and never over anything, or stays away
  const [ref, W, H] = useBox(), set = PIECE[look()], p = set && set[k];
  if (!p) return null;
  const t = Math.floor(Math.min(h, H - 2, W / p[1]));
  return (
    <div ref={ref} className={`lk-room ${className}`.trim()} style={style}>
      {t >= least && (p[2] ? <Fire src={p[0]} k={k} w={t * p[1]} h={t}/> : <img src={p[0]} alt="" draggable={false} data-look-piece={k} style={{ height: t, width: t * p[1], filter: look() === 'note' ? undefined : 'drop-shadow(0 5px 6px rgba(0,0,0,.75))' }}/>)}
    </div>
  );
}
// the temple's bowl with its green fire: the bowl .6 of the height across (330 x 273), the
// fire's foot in it, a fifth of the way down from its rim
const Fire = ({ src, k, w, h }) => {
  const b = h * 0.6, rim = h - b * 273 / 330, F = rim + b * 0.18;
  return (
    <div style={{ position: 'relative', flex: 'none', width: w, height: h, background: 'radial-gradient(closest-side, rgba(84,232,160,.26), rgba(84,232,160,.07) 56%, transparent) 50% 0 / 100% 78% no-repeat' }} data-look-piece={k}>
      <img src={src} alt="" draggable={false} style={{ position: 'absolute', left: (w - b) / 2, bottom: 0, width: b, filter: 'drop-shadow(0 5px 6px rgba(0,0,0,.75))' }}/>
      <i className={`lkj-fire${calm() ? ' still' : ''}`} style={{ left: (w - F / 1.5) / 2, top: 0, width: F / 1.5, height: F }}/>
    </div>
  );
};
