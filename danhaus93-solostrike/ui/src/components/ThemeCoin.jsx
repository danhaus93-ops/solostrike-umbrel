// A theme's coin (3.9.47, themeCoins.js). In a list it lies still. On its own (`big`) it comes in spinning, and
// spins once more for whoever taps it. Performance Mode and a phone set to less motion leave it lying there.
import React, { useState } from 'react';
import { BLANK } from '../themeCoins.js';
import { calm } from './steam/calm.js';

// Both faces are the struck one, so the ₿ is never a mirror image; the layers between them are the edge.
// (The fade is on the outside: a browser flattens what it fades, and a flat coin shows its back mirrored.)
const CSS = `.ls-coin{display:block;position:relative;flex-shrink:0}
.ls-coin::after{content:'';position:absolute;left:14%;right:14%;bottom:-7%;height:13%;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.55),transparent)}
.ls-coin-in{display:block;position:relative;z-index:1;width:100%;height:100%;transform-style:preserve-3d}
.ls-coin-in img{position:absolute;inset:0;width:100%;height:100%;display:block;user-select:none;-webkit-user-drag:none}
@keyframes ls-coin-fade{0%{opacity:0}}
@keyframes ls-coin-in{0%{transform:translateY(-34%) rotateY(-1080deg) scale(.55)}100%{transform:none}}
@keyframes ls-coin-spin{0%{transform:rotateY(0)}35%{transform:translateY(-16%) rotateY(430deg)}100%{transform:rotateY(1080deg)}}`;

export default function ThemeCoin({ art = BLANK, size = 40, big = false, name = '' }) {
  const [taps, setTaps] = useState(0);
  if (!big) return <img src={art[0]} width={size} height={size} alt={name} title={name || undefined} draggable={false} decoding="async" style={{ width: size, height: size, display: 'block', flexShrink: 0, filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.45))' }}/>;
  const still = calm(), t = Math.max(2, Math.round(size / 34)), face = { backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' };
  return (
    <span className="ls-coin" role="img" aria-label={name || undefined} aria-hidden={name ? undefined : 'true'} title={name || undefined} onClick={still ? undefined : () => setTaps((n) => n + 1)} style={{ width: size, height: size, perspective: size * 5, animation: still ? undefined : 'ls-coin-fade .2s ease-out', cursor: still ? undefined : 'pointer' }}>
      <style>{CSS}</style>
      <span key={taps} className="ls-coin-in" style={{ animation: still ? 'none' : `${taps ? 'ls-coin-spin 1.15s cubic-bezier(.3,.1,.25,1)' : 'ls-coin-in 1.3s cubic-bezier(.16,.72,.22,1)'} both` }}>
        {!still && Array.from({ length: 2 * t - 1 }, (_, i) => <img key={i} src={art[1]} alt="" draggable={false} style={{ transform: `translateZ(${i - t + 1}px)`, filter: 'brightness(.42)' }}/>)}
        <img src={art[1]} alt="" draggable={false} style={{ ...face, transform: still ? 'none' : `translateZ(${t}px)` }}/>
        {!still && <img src={art[1]} alt="" draggable={false} style={{ ...face, transform: `rotateY(180deg) translateZ(${t}px)` }}/>}
      </span>
    </span>
  );
}
