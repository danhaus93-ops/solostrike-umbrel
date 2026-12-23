// The loading screens of the two looks: the safe's dial being tried, or a note's portrait in its turning lathe-work
import React from 'react';
export default function LookSplash({ note, text }) {
  return (
    <div className={`lk-splash ${note ? 'note' : 'vault'}`} role="status" aria-label={text}>
      {note && <><i className="lscc-ros a"/><i className="lscc-ros b"/></>}
      <div className="lk-mid">
        {note ? (
          <svg viewBox="0 0 300 360" width="100%"><defs><clipPath id="lks"><ellipse cx="150" cy="180" rx="107" ry="130.5"/></clipPath></defs>
            <g clipPath="url(#lks)"><rect x="40" y="46" width="220" height="270" fill="#c9d8bf"/>{Array.from({ length: 58 }, (_, i) => <rect key={i} x="40" y={48 + i * 4.7} width="220" height="1.5" fill="#123a2b" opacity=".5"/>)}<image href="/note/miner.webp?v=ef9f486a" x="-22" y="66" width="326" height="296"/></g>
            <image href="/note/oval.svg?v=b418d14c" width="300" height="360"/></svg>
        ) : <><img className="lk-dial" src="/vault/dial.webp?v=f11d54c8" alt=""/><i className="lk-mark"/></>}
      </div>
      <div className="lk-word">LONESTRIKE CASH</div>
      <div className="lk-sub">{text}</div>
    </div>
  );
}
