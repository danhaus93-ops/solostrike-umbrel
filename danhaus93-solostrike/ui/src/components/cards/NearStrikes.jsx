// Near Strikes (3.9.37): how high each miner's best share got, in a column with a block at
// its top (by the number of digits: every step up is ten times as hard), each with its
// stone (near-strikes.js), and the best of the last 48 hours. Best Share Trend was a card
// of its own until then, and in LoneStrike it read "0.00 P" for a miner at home.
import { LookPiece } from '../looks/Found.jsx';
import ShareButton, { ShareIcon } from '../ShareButton.jsx';
import { drawBest } from '../../share-picture.js';
import React, { useMemo } from 'react';
import { fmtAgoShort, fmtDiff, timeAgo } from './num.js';
import { classifyShareTier } from '../../near-strikes.js';
import MinerArt from '../MinerArt.jsx';
import { isSteam } from '../steam/calm.js';
import { ART } from '../steam/Pieces.jsx';
import { Card, Part, useBox } from './kit.jsx';
import Tier from './Tier.jsx';
import FitLine from '../FitLine.jsx';
import { bestSteps, smallPct, spread, strikeScale } from './stats.js';

const short = (d) => fmtDiff(d).replace(/\.00(?= )/, '').replace(/(\.\d)0(?= )/, '$1');
const times = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(0)}K` : Math.round(n).toLocaleString());

function Column({ list, netDiff, workers, nameOf, tt }) {
  const [ref, W, H] = useBox(), brass = isSteam(), X = 45, TW = 30, CW = 38, EDGE = brass ? 27 : 13, HEAD = EDGE + 53, best = list[0].diff, S = strikeScale(netDiff, list[list.length - 1].diff);
  const y0 = EDGE, y1 = H - EDGE, y = (d) => y1 - S.at(d) * (y1 - y0), fit = Math.max(1, Math.floor((H - HEAD - 4) / 30)), rows = list.slice(0, fit);
  const gap = Math.max(30, Math.min(50, (H - HEAD - 4) / rows.length)), at = spread(rows.map((c) => y(c.diff)), HEAD + gap / 2, H - gap / 2 - 1, gap), art = Math.min(34, gap - 4), left = H - at[at.length - 1] - gap / 2;
  const byName = new Map((workers || []).map((w) => [w.name, w])), need = best > 0 ? netDiff / best : 0;
  return (
    <div ref={ref} style={{ position: 'relative', height: '100%', direction: 'ltr' }}>
      {W > 0 && H > 120 && (<>
        <svg width={W} height={H} aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
          <defs>
            <linearGradient id="lcTube" x1="0" x2="1"><stop offset="0" style={{ stopColor: '#000', stopOpacity: .75 }}/><stop offset=".24" style={{ stopColor: 'var(--bg-elevated)' }}/><stop offset=".55" style={{ stopColor: 'var(--bg-deep)' }}/><stop offset="1" style={{ stopColor: '#000', stopOpacity: .8 }}/></linearGradient>
            <linearGradient id="lcFill" x1="0" x2="1"><stop offset="0" style={{ stopColor: 'var(--lo)' }}/><stop offset=".3" style={{ stopColor: 'var(--hi)' }}/><stop offset=".55" style={{ stopColor: 'var(--amber)' }}/><stop offset="1" style={{ stopColor: 'var(--lo)' }}/></linearGradient>
            <clipPath id="lcIn"><rect x={X + 2} y={y0 - 2} width={TW - 4} height={y1 - y0 + 4} rx={(TW - 4) / 2}/></clipPath>
          </defs>
          {!brass && <rect x={X} y={y0 - 4} width={TW} height={y1 - y0 + 8} rx={TW / 2} fill="url(#lcTube)" stroke="rgba(var(--amber-rgb),.45)" strokeWidth="1.5"/>}
          {brass && <image href={ART.tubeGlass} x={X - 4} y={18} width={CW} height={Math.max(0, H - 36)} preserveAspectRatio="none"/>}
          <g clipPath={brass ? undefined : 'url(#lcIn)'}>
            <rect x={X + (brass ? 3.4 : 2)} y={y(best)} width={TW - (brass ? 6.4 : 4)} height={Math.max(0, y1 - y(best) + 6)} fill="url(#lcFill)" opacity={brass ? 0.94 : 1}/>
            <ellipse cx={X + TW / 2 + (brass ? 0.2 : 0)} cy={y(best)} rx={TW / 2 - (brass ? 3.2 : 2)} ry="3.2" style={{ fill: 'var(--hi)' }}/>
          </g>
          <rect x={X + (brass ? 5.6 : 6)} y={y0 + 8} width={brass ? 2.4 : 3.4} height={Math.max(0, y1 - y0 - 20)} rx="1.7" fill="#fff" opacity={brass ? 0.32 : 0.14}/>
          {brass && <><image href={ART.tubeTop} x={X - 4} y={0} width={CW} height={CW * 0.629} preserveAspectRatio="none"/><image href={ART.tubeFoot} x={X - 4} y={H - CW * 0.598} width={CW} height={CW * 0.598} preserveAspectRatio="none"/></>}
          {S.ticks.map((d) => <g key={d}><path d={`M${X - 7} ${y(d)}H${X - 1}`} stroke="var(--amber)" strokeWidth="1.3"/><text x={X - 10} y={y(d) + 3.2} textAnchor="end" fontFamily="var(--fd)" fontSize="9" fill="var(--text-2)">{short(d)}</text></g>)}
          <path d={`M${X - 7} ${y0}H${X + TW + 8}`} stroke="var(--green)" strokeWidth="2"/>
          {rows.map((c, i) => <g key={c.workerName + c.ts}><path d={`M${X + TW} ${y(c.diff)}L${X + TW + 14} ${at[i]}H${X + TW + 20}`} fill="none" stroke={i ? 'rgba(var(--amber-rgb),.42)' : 'var(--amber)'} strokeWidth={i ? 1 : 1.6}/><circle cx={X + TW} cy={y(c.diff)} r={i ? 2.3 : 3.6} fill={i ? 'var(--amber)' : 'var(--spark, #fff)'}/></g>)}
        </svg>
        <div style={{ position: 'absolute', left: X + TW + 12, right: 0, top: y0 - 9, height: HEAD - y0 + 9, overflow: 'hidden' }}>
          <div style={{ fontSize: '.72rem', lineHeight: 1.2, fontWeight: 700, whiteSpace: 'nowrap' }} className="lc-g">{tt('BLOCK')} <span className="lc-mono" style={{ fontSize: '.58rem', fontWeight: 400, color: 'var(--text-2)' }}>{short(netDiff)}</span></div>
          {need > 1 ? <div style={{ paddingInlineStart: 8, marginTop: 2 }}><b style={{ fontSize: 'clamp(.95rem,3.5cqh,1.35rem)', lineHeight: 1.1 }}>{times(need)}×</b><div className="lc-note" style={{ fontSize: '.56rem', lineHeight: 1.3 }}>{tt('your best share would be a block')}</div></div>
            : <div className="lc-note lc-g" style={{ paddingInlineStart: 8, marginTop: 4 }}>{tt('Your best share was enough for a block.')}</div>}
        </div>
        {rows.map((c, i) => {
          const pct = (c.diff / netDiff) * 100, t = classifyShareTier(pct), w = byName.get(c.workerName) || { name: c.workerName, minerType: c.minerType, status: 'online' };
          return (
            <div key={c.workerName + c.ts} data-near={i} className="lc-row" style={{ position: 'absolute', left: X + TW + 22, right: 0, top: at[i] - gap / 2, height: gap, gap: 7 }}>
              <MinerArt w={w} size={art}/>
              <div className="lc-w">
                <FitLine as="div" className="lc-mono lc-cut" title={c.workerName} style={{ fontSize: '.67rem', fontWeight: 600, lineHeight: 1.2 }}>{nameOf(c.workerName)}</FitLine>
                <FitLine as="div" style={{ fontSize: '.52rem', lineHeight: 1.25, color: 'var(--dim)' }}><b style={{ color: t.color, letterSpacing: '.06em' }}>{tt(t.label)}</b>{c.ts ? ` · ${W > 285 ? timeAgo(c.ts) : fmtAgoShort(c.ts)}` : ''}</FitLine>
              </div>
              {W > 285 && <Tier t={t}/>}
              <div style={{ flex: 'none', textAlign: 'end' }}>
                <div style={{ fontSize: i ? '.76rem' : '.92rem', fontWeight: 700, lineHeight: 1.15, whiteSpace: 'nowrap', color: i ? 'var(--amber)' : 'var(--green)' }}>{fmtDiff(c.diff)}</div>
                <div className="lc-note" style={{ fontSize: '.5rem', lineHeight: 1.2, color: 'var(--dim)' }}>{smallPct(pct)}</div>
              </div>
            </div>
          );
        })}
        {left > 60 && <div style={{ position: 'absolute', right: 4, bottom: 0, width: 96, height: Math.min(76, left - 6), display: 'flex' }}><LookPiece k="near" h={70} least={50}/></div>}
      </>)}
    </div>
  );
}

// the steps of the last 48 hours: every rise a dot
function Steps({ pts, rose }) {
  const [ref, W, H] = useBox();
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1, lo = Math.log10(Math.min(...pts.map((p) => p.d))) - 0.06, hi = Math.log10(Math.max(...pts.map((p) => p.d))) + 0.06;
  const x = (t) => 3 + ((t - t0) / Math.max(1, t1 - t0)) * (W - 6), y = (d) => H - 3 - ((Math.log10(d) - lo) / Math.max(0.01, hi - lo)) * (H - 8), d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.d).toFixed(1)}`).join('');
  return (
    <div ref={ref} style={{ height: 'clamp(26px,8.5cqh,52px)', direction: 'ltr' }} data-rose={rose || ''}>
      {W > 0 && <svg width={W} height={H} aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}><path d={`${d}L${x(t1)} ${H}L${x(t0)} ${H}Z`} fill="var(--amber)" opacity=".15"/><path d={d} fill="none" stroke="var(--amber)" strokeWidth="2" strokeLinejoin="round"/>{pts.filter((p) => p.up).map((p) => <circle key={p.t} cx={x(p.t)} cy={y(p.d)} r="2.6" fill="var(--spark, #fff)"/>)}</svg>}
    </div>
  );
}

export default function NearStrikes({ closestCalls, netDiff = 0, workers, trend, history, nameOf = (x) => x, tt = (x) => x }) {
  const list = (closestCalls || []).filter((c) => c && c.diff > 0), n = (trend && trend.length) || 0, last = n ? trend[n - 1].ts : 0, m = (history && history.length) || 0, lastH = m ? history[m - 1].ts : 0;
  const steps = useMemo(() => bestSteps(trend, history), [n, last, m, lastH]);
  if (!list.length || !(netDiff > 0)) {
    return <Card id="near" title={tt('Near Strikes')}><div className="lc-empty">{list.length ? tt('awaiting net diff…') : tt('Building leaderboard…')}<span style={{ color: 'var(--amber)', fontSize: '.65rem' }}>{tt('Shares tracked as they come in')}</span></div></Card>;
  }
  return (
    <Card id="near" title={tt('Near Strikes')} right={<span className="lc-hr"><ShareButton className="lc-link lc-share" kind="best-share" tt={tt} draw={() => { const c = list[0], w = (workers || []).find((x) => x.name === c.workerName); return drawBest({ best: c.diff, need: netDiff, who: nameOf(c.workerName), hr: w ? w.hashrate24h || w.hashrate1h || w.hashrate || 0 : 0, at: c.ts }, tt); }}>{tt('Share')} <ShareIcon/></ShareButton></span>}>
      <div className="lc-grow" style={{ position: 'relative' }}><Column list={list} netDiff={netDiff} workers={workers} nameOf={nameOf} tt={tt}/></div>
      <Part title={tt('Best share, 48 hours')} right={steps.rose ? tt('new best {t}').replace('{t}', timeAgo(steps.rose)) : null} className="t3">
        {steps.pts.length > 1 ? <Steps pts={steps.pts} rose={steps.rose}/> : <div className="lc-note">{tt('Collecting data…')}</div>}
      </Part>
    </Card>
  );
}
