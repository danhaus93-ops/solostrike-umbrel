// The Steampunk theme's loading screen: the great gear turns, and the needle climbs
// as the pressure builds. (LoneStrike Cash keeps its cube and its bills, in its green hall.)
import React, { useEffect, useState } from 'react';
import { calm } from './calm.js';
import Gauge from './Gauge.jsx';

const MARKS = [[0, ''], [.2, ''], [.4, ''], [.6, ''], [.8, ''], [1, '']];

export default function SteamSplash({ label = 'Connecting to pool' }) {
  const still = calm();
  const [v, setV] = useState(still ? .86 : .06);
  useEffect(() => { if (still) return undefined; const id = setTimeout(() => setV(.86), 60); return () => clearTimeout(id); }, [still]);
  return (
    <div className={'ls-splash' + (still ? ' ls-splash-still' : '')} role="status" aria-label={label}>
      <div className="ls-splash-ring">
        <span className="ls-splash-fire"/>
        <img className="ls-splash-gear" src="/steam/ring.webp?v=45cf95d1" alt="" draggable={false}/>
        {!still && [0, 1, 2].map((i) => <span key={i} className="ls-splash-puff" style={{ animationDelay: `${-i * 1.1}s`, left: `${[22, 70, 46][i]}%` }}/>)}
        <div className="ls-splash-dial">
          <Gauge v={v} marks={MARKS} warm={[.8, 1]} size={200} label={label}/>
          <img className="ls-splash-b" src="/steam/b.webp?v=fe5a2bbd" alt="" draggable={false}/>
        </div>
      </div>
      <div className="ls-splash-word">LONESTRIKE</div>
      <div className="ls-splash-sub">{label}…</div>
    </div>
  );
}
