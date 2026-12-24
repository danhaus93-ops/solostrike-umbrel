// What stands on the Hunt card for a day after you found a block (huntFound.js): a plate with
// BLOCK FOUND and its number, in the theme's own metal, and over it the block as the Solo
// Strikes case shows it. Where the theme has a storm of its own (components/looks/strikes.js)
// the plate is enough: there the whole place lights up. When it is new it comes down out of
// one great strike; in Performance Mode it is just there.
import React, { useEffect, useRef } from 'react';
import { fmtNum } from './cards/num.js';
import { Trophy } from './cards/art.jsx';
import { Plate } from './steam/Pieces.jsx';
import { isSteam } from './steam/calm.js';
import { look } from './looks/look.js';
import { lookPick } from '../ore-art.js';
import '../styles/hunt-found.css';

export default function HuntFound({ found, storm = false, pick = false, still = false, box, tt = (x) => x }) {
  const ref = useRef(null), steam = isSteam(), own = pick && !still ? lookPick() : null;
  // tells the Hunt where it stands, so its strikes land beside it, and lightning on it
  useEffect(() => {
    const el = ref.current; if (!el || !box) return undefined;
    const read = () => {
      const home = el.getBoundingClientRect(), at = [...el.querySelectorAll('[data-trophy], .hf-plate')].map((q) => q.getBoundingClientRect()).filter((r) => r.width > 0);
      if (!home.width || !at.length) return;
      const x = Math.min(...at.map((r) => r.left)), y = Math.min(...at.map((r) => r.top)), k = el.clientWidth / home.width;
      box.current = { x: (x - home.left) * k, y: (y - home.top) * k, w: (Math.max(...at.map((r) => r.right)) - x) * k, h: (home.bottom - y) * k };
    };
    read(); const later = setTimeout(read, 1700);      // once it stands
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read); if (ro) ro.observe(el);
    return () => { clearTimeout(later); if (ro) ro.disconnect(); box.current = null; };
  }, [found.key, storm, box]);
  const words = <><b>{tt('BLOCK FOUND')}</b><span dir="ltr">#{fmtNum(found.height)}</span></>;
  return (
    <div ref={ref} key={found.key} className={`hf${storm ? ' storm' : ''}${still ? ' still' : ''}${pick ? ' pick' : ''}`} data-hunt-found={found.height} data-look={look() || (steam ? 'steam' : '')} role="img" aria-label={`${tt('BLOCK FOUND')} #${fmtNum(found.height)}`}>
      {!storm && (
        <div className="hf-stand">
          <i className="hf-glow"/><i className="hf-ring"/>
          <div className="hf-block"><Trophy main r={{ block: found.block, ts: found.ts }}/></div>
          {pick && !still && <div className={`hf-pick${own ? ' own' : ''}`}><img src={own || '/splash-pickaxe.png'} alt="" draggable={false}/></div>}
        </div>
      )}
      {steam ? <Plate h={38} className="hf-plate" style={{ padding: '0 4px' }}>{words}</Plate> : <div className="hf-plate lc-plate">{words}</div>}
    </div>
  );
}
