// A miner's picture (miner-catalog.js), where The Crew showed a small symbol until
// 3.9.32. One that is offline stands in the dark. If the picture doesn't come,
// the symbol does. Where it stands large, it is the photo's larger copy (3.9.52).
// They are drawn together with the card: left to their own time, Safari shows them a moment later.
// 3.9.52: a photo its owner took of it comes first (miner-photos.js): in a frame, or free when it was cut out.
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { ART_FEET, ART_SCALE, CREW_ART, CREW_BIG, minerKind, minerPhoto, onMinerPick } from '../miner-catalog.js';
import { askPhoto, photoNow } from '../miner-photos.js';

export default function MinerArt({ w, size = 36, stand = false, title, className, style }) {
  const kind = useSyncExternalStore(onMinerPick, () => minerKind(w)), id = useSyncExternalStore(onMinerPick, () => minerPhoto(w)), own = useSyncExternalStore(onMinerPick, () => photoNow(id));
  const off = !w || w.status === 'offline', [failed, setFailed] = useState(false), big = typeof size !== 'number' || size > 64;
  useEffect(() => { askPhoto(id); }, [id]);
  const framed = !!own && id.startsWith('photo-'), k = own ? (framed ? 0.88 : 1.08) : ART_SCALE[kind] || 1, down = stand ? (own ? own.feet : ART_FEET[kind] || 0) * k : 0;
  if (failed && !own) return <span className={className} title={title} style={{ width: size, textAlign: 'center', flexShrink: 0, fontSize: Math.round(size * 0.45), color: off ? 'var(--text-3)' : 'var(--cyan)', ...style }}>{(w && w.minerIcon) || '▪'}</span>;
  return (
    <img src={own ? own.url : (big && CREW_BIG[kind]) || CREW_ART[kind]} data-miner-art={own ? id : kind} className={className} width={size} height={size} alt="" title={title} draggable={false} decoding="sync" onError={() => { if (!own) setFailed(true); }}
      style={{ width: size, height: size, flexShrink: 0, display: 'block', objectFit: 'contain', transform: [down && `translateY(${Math.round(down * 1000) / 10}%)`, k !== 1 && `scale(${k})`].filter(Boolean).join(' ') || undefined, filter: off ? 'grayscale(1) brightness(.8)' : 'drop-shadow(0 1px 2px rgba(0,0,0,.55))', opacity: off ? 0.85 : 1, transition: 'filter .4s, opacity .4s',
        ...(framed ? { borderRadius: '15%', objectFit: 'cover', boxSizing: 'border-box', border: '1px solid rgba(140,140,140,.55)' } : {}), ...(id && own === undefined ? { visibility: 'hidden' } : {}), ...style }}/>
  );
}
