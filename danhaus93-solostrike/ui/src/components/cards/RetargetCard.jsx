// Difficulty Retarget (3.9.37, LoneStrike only: BCH adjusts at every block): how much the
// next change will be, when it comes, and the last twelve, from the node's own headers.
import { when as whenIs } from '../../words.js';
import React from 'react';
import { fmtDurationMs, fmtNum } from './num.js';
import { AnyGauge, Card, Part } from './kit.jsx';
import { epochChanges } from './stats.js';
import FitLine from '../FitLine.jsx';

const say = (d, lang, how) => whenIs(d, how, lang);
const signed = (v, n = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(n)}`;

export default function RetargetCard({ retarget, lang = 'en', tt = (x) => x }) {
  if (!retarget || !Number.isFinite(retarget.difficultyChange)) return <Card id="retarget" title={tt('Difficulty Retarget')}><div className="lc-empty">{tt('Collecting data…')}</div></Card>;
  const { progressPercent = 0, difficultyChange: chg = 0, remainingBlocks = 0, remainingTime = 0, prevDifficultyChange: prev = null, history } = retarget;
  const pct = Math.max(0, Math.min(100, progressPercent)), top = [4, 10, 20, 50, 100].find((x) => Math.abs(chg) <= x * 0.97) || 300, when = remainingTime > 0 ? new Date(Date.now() + remainingTime) : null;
  const past = epochChanges(history, 12), bars = [...past, { next: true, chg }], mx = Math.max(1, ...bars.map((b) => Math.abs(b.chg))), up = Math.max(0, ...bars.map((b) => b.chg)), dn = Math.max(0, ...bars.map((b) => -b.chg)), all = Math.max(up + dn, mx * 0.3);
  const days = 14, done = (pct / 100) * days;
  return (
    <Card id="retarget" title={tt('Difficulty Retarget')}>
      <AnyGauge v={0.5 + chg / top / 2} zero={0.5} tone={chg >= 0 ? 'var(--red)' : 'var(--green)'} marks={[[0, `−${top}`], [0.25, `−${top / 2}`], [0.5, '0'], [0.75, `+${top / 2}`], [1, `+${top}`]]} good={[0, 0.5]} warm={[0.5, 1]}
        big={`${signed(chg)}%`} small={tt('estimated change')} label={`${signed(chg)}% ${tt('estimated change')}`} size="min(37cqh, 66cqw, 216px)"/>
      <div className="lc-box">
        <div className="lc-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div className="lc-w"><span className="lc-lab">{tt('Next change')}</span><b style={{ display: 'block', marginTop: 2, fontSize: 'clamp(.82rem,2.9cqh,1.02rem)', lineHeight: 1.2 }}>{when ? say(when, lang, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric' }) : '—'}</b>
            <span className="lc-note">{tt('in {n}').replace('{n}', fmtDurationMs(remainingTime))}</span></div>
          <div style={{ textAlign: 'end' }}><span className="lc-lab">{tt('Remaining Blocks')}</span><b className="lc-a" style={{ display: 'block', marginTop: 2, fontSize: 'clamp(.82rem,2.9cqh,1.02rem)', lineHeight: 1.2 }}>{fmtNum(remainingBlocks)}</b>
            <span className="lc-note lc-c">{pct.toFixed(1)}%</span></div>
        </div>
        <div style={{ display: 'flex', gap: 3, marginTop: 'clamp(4px,1.3cqh,9px)', direction: 'ltr' }} aria-hidden="true">{Array.from({ length: days }, (_, i) => <i key={i} style={{ flex: 1, height: 'clamp(7px,2.1cqh,13px)', borderRadius: 2, background: `linear-gradient(90deg, var(--cyan) ${Math.max(0, Math.min(1, done - i)) * 100}%, rgba(255,255,255,.07) 0)` }}/>)}</div>
      </div>
      {past.length > 0 ? (
        <Part title={tt('The changes before it')} right={tt('red: harder, green: easier')} grow fill>
          <div style={{ height: '100%', minHeight: 60, display: 'flex', flexDirection: 'column', direction: 'ltr' }}>
            <div style={{ flex: '1 1 0', minHeight: 0, position: 'relative', margin: '9px 0' }}>
              <i aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: `${(up / all) * 100}%`, borderTop: '1px solid rgba(var(--amber-rgb),.4)' }}/>
              {bars.map((b, i) => { const w = 100 / bars.length, plus = b.chg >= 0, h = (Math.abs(b.chg) / all) * 100, y = (up / all) * 100, col = plus ? 'var(--red)' : 'var(--green)'; return (
                <div key={i} data-change={b.chg.toFixed(2)} style={{ position: 'absolute', left: `${i * w}%`, width: `${w}%`, top: 0, bottom: 0 }}>
                  <i style={{ position: 'absolute', left: '11%', right: '11%', top: `${plus ? y - h : y}%`, height: `${h}%`, minHeight: 2, boxSizing: 'border-box', borderRadius: 2.5, ...(b.next ? { border: `1px solid ${col}`, background: `repeating-linear-gradient(45deg, ${col} 0 3px, transparent 3px 6px)` } : { background: col, opacity: 0.86 }) }}/>
                  <span style={{ position: 'absolute', left: -4, right: -4, textAlign: 'center', fontSize: '.48rem', fontWeight: 600, lineHeight: 1, whiteSpace: 'nowrap', ...(plus ? { bottom: `calc(${100 - (y - h)}% + 2px)` } : { top: `calc(${y + h}% + 2px)` }) }}>{signed(b.chg, 1)}</span>
                </div>); })}
            </div>
            <div style={{ display: 'flex' }}>{bars.map((b, i) => <FitLine key={i} or={['']} style={{ flex: '1 1 0', minWidth: 0, textAlign: 'center', fontSize: '.46rem', color: b.next ? 'var(--text-1)' : 'var(--dim)', textOverflow: 'clip', ...(b.next && { marginLeft: -5 }) }}>{b.next ? tt('NEXT') : i && new Date(b.t).getMonth() === new Date(bars[i - 1].t).getMonth() ? '' : say(new Date(b.t), lang, { month: 'short' })}</FitLine>)}</div>
          </div>
        </Part>
      ) : prev != null && <div className="lc-note lc-mid">{tt('Last epoch')}: <b className={prev >= 0 ? 'lc-r' : 'lc-g'}>{signed(prev)}%</b></div>}
    </Card>
  );
}
