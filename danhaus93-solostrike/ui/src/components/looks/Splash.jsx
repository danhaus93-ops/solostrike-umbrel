// The loading screens of LoneStrike Cash's own looks: the safe's dial being tried, a note's
// portrait in its turning lathe-work, the roulette wheel with its ball on the way round, or
// the temple's round door in a turning ring, light in its crack
import React from 'react';
import { Roulette } from './Roll.jsx';
const MID = {
  note: () => (
    <svg viewBox="0 0 300 360" width="100%"><defs><clipPath id="lks"><ellipse cx="150" cy="180" rx="107" ry="130.5"/></clipPath></defs>
      <g clipPath="url(#lks)"><rect x="40" y="46" width="220" height="270" fill="#c9d8bf"/>{Array.from({ length: 58 }, (_, i) => <rect key={i} x="40" y={48 + i * 4.7} width="220" height="1.5" fill="#123a2b" opacity=".5"/>)}<image href="/note/miner.webp?v=ef9f486a" x="-22" y="66" width="326" height="296"/></g>
      <image href="/note/oval.svg?v=b418d14c" width="300" height="360"/></svg>
  ),
  vault: () => <><img className="lk-dial" src="/vault/dial.webp?v=f11d54c8" alt=""/><i className="lk-mark"/></>,
  roll: () => (
    <svg viewBox="0 0 300 300" width="100%" style={{ display: 'block', overflow: 'visible' }}><Roulette id="lkroll" size={300} className="lkr-wheel" ball={false}/>
      <g className="lkr-ball"><circle cx="153" cy="40.4" r="8.4" fill="#000" opacity=".45"/><circle cx="150" cy="37" r="8" fill="#eef0ea" stroke="#5e625c" strokeWidth="1.2"/><circle cx="147.6" cy="34.4" r="2.6" fill="#fff"/></g></svg>
  ),
  jade: () => <><i className="lkj-ring"/><i className="lkj-light"/><img className="lkj-door" src="/jade/door.webp?v=f7801874" alt=""/><i className="lkj-crack"/></>,
};
export default function LookSplash({ kind, text }) {
  const Mid = MID[kind] || MID.vault;
  return (
    <div className={`lk-splash ${kind}`} role="status" aria-label={text}>
      {kind === 'note' && <><i className="lscc-ros a"/><i className="lscc-ros b"/></>}
      <div className="lk-mid"><Mid/></div>
      <div className="lk-word">LONESTRIKE CASH</div>
      <div className="lk-sub">{text}</div>
    </div>
  );
}
