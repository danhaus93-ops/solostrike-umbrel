// The Steampunk theme's small pictures, from Gavin's painted sheet. In every other theme
// the emoji stay: emo('🔑') is the key drawn in brass (green copper in LoneStrike Cash)
// here and the plain emoji there, and emo(a text with an emoji in it) swaps it in place.
import React from 'react';
import { IS_CASH } from '../../coin.js';
import { isSteam } from './calm.js';

const SHEET = IS_CASH ? '/steam/icons-cash.webp?v=c97b81d4' : '/steam/icons.webp?v=1f5c16f6';
const PRIZE = IS_CASH ? '/steam/prize-cash.webp?v=fd6dad4a' : '/steam/prize.webp?v=04481d70';
const AT = ['trophy', 'bolt', 'lock', 'dish', 'globe', 'bag', 'key', 'onion', 'safe', 'horn', 'bulb', 'bell', 'chest', 'ore', 'cash', 'medal1', 'medal2', 'medal3'];   // six in a row, three rows
const EMOJI = { '🏆': 'trophy', '⚡': 'bolt', '🔒': 'lock', '📡': 'dish', '🌐': 'globe', '💰': 'bag', '🔑': 'key', '🧅': 'onion', '🏦': 'safe', '📣': 'horn', '💡': 'bulb', '🔔': 'bell', '💎': IS_CASH ? 'cash' : 'ore' };
const ANY = new RegExp(`(${Object.keys(EMOJI).join('|')})\\uFE0F?`, 'u');

export function Icon({ k, size = '1.55em', style }) {
  const i = AT.indexOf(k); if (i < 0) return null;
  return <span className="ls-ico" data-ico={k} aria-hidden="true" style={{ display: 'inline-block', flexShrink: 0, width: size, height: size, verticalAlign: '-.42em', backgroundImage: `url(${SHEET})`, backgroundSize: '600% 300%', backgroundPosition: `${(i % 6) * 20}% ${Math.floor(i / 6) * 50}%`, ...style }}/>;
}
export function emo(text, size) {
  if (!isSteam() || typeof text !== 'string') return text;
  const parts = text.split(ANY); if (parts.length < 2) return text;
  return parts.map((p, i) => (i % 2 ? <Icon key={i} k={EMOJI[p]} size={size}/> : p));
}
// the strongbox of what the next block pays: glowing ore, or Cash's banknotes
export const Prize = ({ size = 58 }) => <img className="ls-prize" src={PRIZE} alt="" draggable={false} style={{ width: size, height: size * 189 / 176, flexShrink: 0, display: 'block', filter: 'drop-shadow(0 3px 6px rgba(0,0,0,.6))' }}/>;
// first, second and third place, their number struck on the blank medal
export function Medal({ place, size = 46 }) {
  return (
    <span className="ls-medal" role="img" aria-label={`#${place}`} style={{ position: 'relative', display: 'inline-block', width: size * .66, height: size, flexShrink: 0 }}>
      <Icon k={`medal${place}`} size={size} style={{ position: 'absolute', left: size * -.17, top: 0, verticalAlign: 'baseline' }}/>
      <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: size * .49, textAlign: 'center', fontFamily: 'var(--fd)', fontWeight: 700, fontSize: size * .3, lineHeight: 1.1, color: ['#4a3208', '#2f343a', '#45200f'][place - 1], textShadow: '0 1px 0 rgba(255,255,255,.45)' }}>{place}</span>
    </span>
  );
}
