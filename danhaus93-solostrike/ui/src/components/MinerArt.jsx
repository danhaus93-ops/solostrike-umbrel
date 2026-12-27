// A miner's picture (miner-catalog.js), where The Crew showed a small symbol until
// 3.9.32. One that is offline stands in the dark. If the picture doesn't come,
// the symbol does. Where it stands large, it is the photo's larger copy (3.9.52).
// They are drawn together with the card: left to their own time, Safari shows them a moment later.
import React, { useState, useSyncExternalStore } from 'react';
import { ART_FEET, ART_SCALE, CREW_ART, CREW_BIG, minerKind, onMinerPick } from '../miner-catalog.js';

export default function MinerArt({ w, size = 36, stand = false, title, className, style }) {
  const kind = useSyncExternalStore(onMinerPick, () => minerKind(w)), off = !w || w.status === 'offline';
  const [failed, setFailed] = useState(false), big = typeof size !== 'number' || size > 64, k = ART_SCALE[kind] || 1, down = stand ? (ART_FEET[kind] || 0) * k : 0;
  if (failed) return <span className={className} title={title} style={{ width: size, textAlign: 'center', flexShrink: 0, fontSize: Math.round(size * 0.45), color: off ? 'var(--text-3)' : 'var(--cyan)', ...style }}>{(w && w.minerIcon) || '▪'}</span>;
  return (
    <img src={(big && CREW_BIG[kind]) || CREW_ART[kind]} data-miner-art={kind} className={className} width={size} height={size} alt="" title={title} draggable={false} decoding="sync" onError={() => setFailed(true)}
      style={{ width: size, height: size, flexShrink: 0, display: 'block', objectFit: 'contain', transform: [down && `translateY(${Math.round(down * 1000) / 10}%)`, k !== 1 && `scale(${k})`].filter(Boolean).join(' ') || undefined, filter: off ? 'grayscale(1) brightness(.8)' : 'drop-shadow(0 1px 2px rgba(0,0,0,.55))', opacity: off ? 0.85 : 1, transition: 'filter .4s, opacity .4s', ...style }}/>
  );
}
