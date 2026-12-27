// Top Miners (3.9.37): the three best shares on a podium, each miner standing on its step
// as it looks, and the rest of the crew below.
import { when } from '../../words.js';
import React from 'react';
import { fmtDiff, fmtHr } from './num.js';
import MinerArt from '../MinerArt.jsx';
import { isSteam } from '../steam/calm.js';
import { ART, PODIUM_H, STEPS } from '../steam/Pieces.jsx';
import { Podium } from './art.jsx';
import { Card, List, useBox } from './kit.jsx';
import FitLine from '../FitLine.jsx';

const Again = ({ on, title }) => <button type="button" onClick={(e) => { e.stopPropagation(); on(); }} title={title} aria-label={title} style={{ all: 'unset', cursor: 'pointer', flex: 'none', fontSize: '.72rem', lineHeight: 1, color: 'var(--dim)', padding: '5px 6px', margin: '-5px -4px' }}>⟲</button>;

// Gavin's painted podium: every miner stands on the top of its step, its place and share are struck into the metal
function PaintedSteps({ top, nameOf, onReset, onWorkerClick, tt }) {
  const [ref, W, H] = useBox(), foot = 30, w = Math.min(W, 380), room = Math.max(0, H - foot), h = Math.max(room * 0.42, Math.min(w * PODIUM_H, room - Math.min(108, w * 0.36)));
  return (
    <div ref={ref} style={{ height: '100%', position: 'relative', direction: 'ltr' }}>
      {H > 90 && (
        <div style={{ position: 'absolute', left: (W - w) / 2, bottom: 0, width: w, height: H }}>
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: foot, height: h, background: `url(${ART.podium}) center / 100% 100% no-repeat` }}/>
          {STEPS.map((q, k) => {
            const m = top[k], y = foot + h * (1 - q.top), art = Math.floor(Math.min(w * (k ? 0.29 : 0.35), H - y + 9)), plate = h * (k === 2 ? 0.27 : k ? 0.36 : 0.5), big = h * 0.27 > 29;
            return (
              <div key={k} className="lc-step" data-place={k + 1} data-free={m ? undefined : ''} onClick={m && onWorkerClick ? () => onWorkerClick(m) : undefined} style={{ position: 'absolute', left: w * (q.x - 1 / 6), width: w / 3, height: '100%', bottom: 0, zIndex: k ? 1 : 2, cursor: m && onWorkerClick ? 'pointer' : undefined, display: 'block' }}>
                {m && <div className="art" style={{ position: 'absolute', left: 0, right: 0, bottom: y - h * 0.045 - 7, margin: 0, display: 'flex', justifyContent: 'center' }}><MinerArt w={m} size={art} stand/></div>}
                <div className="lc-struck" style={{ position: 'absolute', left: w * (q.px - q.x), width: '100%', bottom: foot + h * (1 - q.plate), transform: 'translateY(50%)' }}>{big && <b style={{ fontSize: Math.min(30, plate * 0.42) }}>{k + 1}</b>}{m && <span>{fmtDiff(m.bestshare)}</span>}</div>
                {m && <Under m={m} foot={foot} nameOf={nameOf} onReset={onReset} tt={tt}/>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
const Under = ({ m, foot, nameOf, onReset, tt }) => (
  <div style={{ position: 'absolute', left: 2, right: 2, bottom: 0, height: foot, textAlign: 'center', paddingTop: 5, boxSizing: 'border-box' }}>
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 2, minWidth: 0 }}><FitLine className="lc-mono lc-cut" style={{ fontSize: '.62rem', fontWeight: 600, lineHeight: 1.2 }}>{nameOf(m.name)}</FitLine><Again on={() => onReset(m.name)} title={tt("Reset this miner's best difficulty")}/></div>
    <div className="lc-cut" style={{ fontSize: '.52rem', lineHeight: 1.2, color: m.status === 'offline' ? 'var(--dim)' : 'var(--text-2)' }}>{m.status === 'offline' ? tt('offline') : fmtHr(m.hashrate)}</div>
  </div>
);

function Steps({ top, nameOf, onReset, onWorkerClick, tt }) {
  const [ref, W, H] = useBox(), tall = [1, 0.74, 0.55], foot = 30, room = Math.max(0, H - foot), first = Math.min(190, room * 0.46), max = Math.min(128, (Math.min(W, 372) - 14) / 3);
  return (
    <div ref={ref} style={{ height: '100%', direction: 'ltr' }}>
      {H > 90 && (
        <div className="lc-pod">
          {[1, 0, 2].map((k) => { const w = top[k], h = Math.round(first * tall[k]), step = { flex: `0 1 ${max}px` };
            if (!w) return <div key={k} className="lc-step" data-place={k + 1} data-free="" aria-hidden="true" style={{ ...step, opacity: 0.32 }}><Podium place={k + 1} h={h}><b>{k + 1}</b></Podium><div style={{ height: foot }}/></div>;
            const s = Math.floor(Math.min(max * (k ? 0.94 : 1.12), room - h + 4)); return (
            <div key={w.name} className="lc-step" data-place={k + 1} onClick={onWorkerClick ? () => onWorkerClick(w) : undefined} style={{ ...step, cursor: onWorkerClick ? 'pointer' : undefined }}>
              <div className="art"><MinerArt w={w} size={s} stand/></div>
              <Podium place={k + 1} h={h}>{h >= 58 && <b>{k + 1}</b>}<span>{fmtDiff(w.bestshare)}</span></Podium>
              <div style={{ position: 'relative', height: foot, width: '100%' }}><Under m={w} foot={foot} nameOf={nameOf} onReset={onReset} tt={tt}/></div>
            </div>); })}
        </div>
      )}
    </div>
  );
}

export default function TopMiners({ workers, poolBest = 0, lifetime = 0, since = 0, onReset, onWorkerClick, nameOf = (x) => x, labelOf = () => '', lang = 'en', tt = (x) => x }) {
  const all = [...(workers || [])].filter((w) => (w.bestshare || 0) > 0).sort((a, b) => b.bestshare - a.bestshare), rest = all.slice(3);
  const reset = all.length > 0 && <button type="button" onClick={() => onReset(null)} title={tt("Reset every miner's best difficulty")} style={{ background: 'none', border: '1px solid var(--red)', color: 'var(--red)', fontFamily: 'var(--fd)', fontSize: '.52rem', letterSpacing: '.08em', padding: '3px 7px', borderRadius: 3, cursor: 'pointer', textTransform: 'uppercase', flex: 'none' }}>{tt('⟲ Reset All')}</button>;
  if (!all.length) return <Card id="best" title={tt('Top Miners')}><div className="lc-empty">{tt('No shares submitted yet')}<span style={{ color: 'var(--amber)', fontSize: '.65rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>{tt('Keep mining')} <img src="/pickaxe-icon.png" alt="" draggable={false} style={{ width: '.85rem', height: '.85rem', objectFit: 'contain' }}/></span></div></Card>;
  return (
    <Card id="best" title={tt('Top Miners')} right={reset}>
      <div className="lc-mid lc-lab t2">{since > 0 ? tt('best shares since {d}').replace('{d}', when(since, { month: 'long', day: 'numeric' }, lang)) : tt('best shares')}</div>
      <div className="lc-grow" style={{ minHeight: 150, flexGrow: 3 }}>{isSteam() ? <PaintedSteps top={all.slice(0, 3)} nameOf={nameOf} onReset={onReset} onWorkerClick={onWorkerClick} tt={tt}/> : <Steps top={all.slice(0, 3)} nameOf={nameOf} onReset={onReset} onWorkerClick={onWorkerClick} tt={tt}/>}</div>
      {rest.length > 0 && (
        <List style={{ flex: '0 1 auto', maxHeight: '34cqh', minHeight: 34 }}>
          {rest.map((w, i) => (
            <div key={w.name} className="lc-row lc-line" data-place={i + 4} onClick={onWorkerClick ? () => onWorkerClick(w) : undefined} style={{ padding: 'clamp(2px,.8cqh,6px) 2px', cursor: onWorkerClick ? 'pointer' : undefined }}>
              <span style={{ width: 18, flex: 'none', fontSize: '.7rem', fontWeight: 700, color: 'var(--text-2)' }}>{i + 4}</span>
              <MinerArt w={w} size={30}/>
              <div className="lc-w"><FitLine as="div" className="lc-mono lc-cut" style={{ fontSize: '.67rem', fontWeight: 600, lineHeight: 1.25 }}>{nameOf(w.name)}</FitLine><FitLine as="div" least={0.85} or={[w.status === 'offline' ? tt('offline') : fmtHr(w.hashrate)]} style={{ fontSize: '.52rem', lineHeight: 1.2, color: 'var(--dim)' }}>{[labelOf(w), w.status === 'offline' ? tt('offline') : fmtHr(w.hashrate)].filter(Boolean).join(' · ')}</FitLine></div>
              <b className="lc-a" style={{ fontSize: '.8rem', whiteSpace: 'nowrap' }}>{fmtDiff(w.bestshare)}</b><Again on={() => onReset(w.name)} title={tt("Reset this miner's best difficulty")}/>
            </div>
          ))}
        </List>
      )}
      <div className="lc-box lc-row" style={{ justifyContent: 'space-between' }}>
        <FitLine className="lc-lab" or={[tt('Best')]} beside={`${lifetime}|${poolBest}`}>{tt('Pool Best')}</FitLine>
        <span style={{ whiteSpace: 'nowrap' }}>{lifetime > poolBest && <span className="lc-note" style={{ marginInlineEnd: 10 }}>{tt('lifetime')} {fmtDiff(lifetime)}</span>}<b className="lc-a" style={{ fontSize: 'clamp(.9rem,3.2cqh,1.08rem)' }}>{fmtDiff(poolBest || 0)}</b></span>
      </div>
    </Card>
  );
}
