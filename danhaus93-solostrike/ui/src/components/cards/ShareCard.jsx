// Share Stats (3.9.37): the pool's shares, how many a minute, and what was refused, each
// reason in plain words. Reject Reasons and Shares / Second had a card of their own until
// then, three quarters of it empty.
import React, { useMemo } from 'react';
import { fmtDiff, fmtNum } from './num.js';
import { Card, Part, Stats } from './kit.jsx';
import { refused, shareBars, smallPct } from './stats.js';

const WHY = {
  'Above target': 'Just under the difficulty the pool asked for. Normal right after it changes.',
  Stale: 'It came in after a new block. Lots of these: a slow connection.',
  Duplicate: 'The miner sent the same share twice. Often too much overclock.',
  'Invalid JobID': 'For work that is over, usually after a reconnect.',
  'Ntime out of range': 'The miner’s clock is off.',
  'Invalid version mask': 'The miner changed bits it may not. Its firmware may need an update.',
};
const TONE = ['var(--amber)', 'var(--cyan)', 'var(--text-2)', 'var(--red)'];

export default function ShareCard({ shares, pool, hashrate = 0, bestshare = 0, bestshareLifetime = 0, since = 0, onOpen, lang = 'en', tt = (x) => x }) {
  const s = shares || {}, R = refused(s), W = (pool && pool.spsWindows) || {};
  const est = hashrate > 0 ? hashrate / 4294967296 : 0, min = (v) => { const x = v * 60; return x >= 1000 ? fmtNum(x) : x >= 100 ? x.toFixed(0) : x.toFixed(1); };
  const rates = [['1M', W.sps1m || s.sps1m], ['5M', W.sps5m], ['15M', W.sps15m], ['1H', W.sps1h]], real = rates.some(([, v]) => v > 0);
  const hist = s.spsHistory, last = hist && hist.length ? Math.floor(hist[hist.length - 1].ts / 60e3) : 0;
  const bars = useMemo(() => shareBars(hist, 72), [last, hist && hist.length]), top = Math.max(...bars.map((b) => b || 0), 1e-9);
  const good = R.pct == null ? null : R.pct < 1 ? 'g' : R.pct < 3 ? 'a' : 'r';
  const day = since > 0 ? new Date(since).toLocaleDateString(lang) : '';
  return (
    <Card id="shares" title={tt('Share Stats')} onClick={onOpen}
      right={<a href="/api/export/workers.csv" download onClick={(e) => e.stopPropagation()} style={{ flex: 'none', fontSize: '.6rem', letterSpacing: '.1em', color: 'var(--cyan)', textDecoration: 'none', whiteSpace: 'nowrap', padding: '4px 0 4px 8px', margin: '-4px 0' }}>{tt('⬇ CSV')}</a>}>
      <div className="lc-row" style={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div style={{ minWidth: 0 }}>
          <span className="lc-lab">{tt('Accepted Work')}</span>
          <div className="lc-g" style={{ fontSize: 'clamp(1.35rem,5.2cqh,1.95rem)', fontWeight: 700, lineHeight: 1.12, whiteSpace: 'nowrap' }}>{fmtDiff(s.accepted || 0)}</div>
          <div className="lc-note lc-cut" style={{ fontSize: '.55rem' }}>{s.rejected > 0 ? `${fmtDiff(s.rejected)} ${tt('rejected')}` : ''}</div>
        </div>
        <div style={{ minWidth: 0, textAlign: 'end' }}>
          <span className="lc-lab">{tt('Best Difficulty')}</span>
          <div className="lc-a" style={{ fontSize: 'clamp(1.35rem,5.2cqh,1.95rem)', fontWeight: 700, lineHeight: 1.12, whiteSpace: 'nowrap' }}>{fmtDiff(bestshare || 0)}</div>
          <div className="lc-note lc-cut" style={{ fontSize: '.55rem' }}>{bestshareLifetime > (bestshare || 0) ? `${tt('lifetime')} ${fmtDiff(bestshareLifetime)}` : day ? `${tt('since reset')} · ${day}` : tt('since reset')}</div>
        </div>
      </div>
      <Part title={tt('Shares a minute')} right={s.acceptedCount > 0 ? tt('{n} in all').replace('{n}', fmtNum(s.acceptedCount)) : null} grow>
        <Stats of={real ? rates.map(([l, v]) => [l, v > 0 ? min(v) : '—']) : [[tt('estimate'), min(est)]]}/>
        <div className="lc-fill" style={{ marginTop: 'clamp(3px,1cqh,8px)', minHeight: 18 }}>
          <div className="lc-bars" style={{ gap: 1.2 }} aria-hidden="true">{bars.map((b, i) => <i key={i} style={{ height: b == null ? 2 : `${Math.max(3, (b / top) * 100)}%`, opacity: b == null ? 0.15 : i > 68 ? 1 : 0.55 }}/>)}</div>
        </div>
        <div className="lc-row t2" style={{ justifyContent: 'space-between' }}><span className="lc-note" style={{ fontSize: '.5rem', color: 'var(--dim)' }}>{tt('24 hours ago')}</span><span className="lc-note" style={{ fontSize: '.5rem', color: 'var(--dim)' }}>{tt('now')}</span></div>
      </Part>
      <Part title={tt('Why shares get refused')}>
        <div className="lc-box lc-row" style={{ gap: 12 }}>
          <span className={good ? `lc-${good}` : undefined} data-refused="" style={{ fontSize: 'clamp(1.05rem,3.6cqh,1.4rem)', fontWeight: 700, whiteSpace: 'nowrap' }}>{smallPct(R.pct)}</span>
          <span className="lc-w lc-note" style={{ color: 'var(--text-1)' }}>{R.pct == null ? tt('No shares yet.') : good === 'g' ? tt('refused. Excellent: anything under 1% is fine.') : good === 'a' ? tt('refused. A little high: see why below.') : tt('refused. Too many: see why below.')}</span>
        </div>
        {R.list.length === 0 ? <div className="lc-note" style={{ marginTop: 6 }}>{tt('No rejected shares recorded.')}</div> : R.list.slice(0, 4).map((r, i) => (
          <div key={r.name} style={{ marginTop: 'clamp(4px,1.25cqh,10px)' }} data-reason={r.name}>
            <div className="lc-row">
              <span className="lc-cut" style={{ width: 104, flex: 'none', fontSize: '.64rem', fontWeight: 600 }}>{tt(r.name)}</span>
              <span className="lc-bar"><i style={{ width: `${r.pct}%`, background: TONE[i] }}/></span>
              <span className="lc-mono" style={{ fontSize: '.6rem', fontWeight: 600, whiteSpace: 'nowrap', minWidth: 58, textAlign: 'end' }}>{fmtNum(r.n)} · {r.pct < 1 ? '<1' : Math.round(r.pct)}%</span>
            </div>
            {WHY[r.name] && <div className={`lc-note ${i < 2 ? 't2' : 't1'}`} style={{ fontSize: '.56rem', marginTop: 2, color: 'var(--text-2)' }}>{tt(WHY[r.name])}</div>}
          </div>
        ))}
      </Part>
      {onOpen && <div className="t1" style={{ textAlign: 'center', fontSize: '.55rem', letterSpacing: '.14em', color: 'var(--cyan)', textTransform: 'uppercase' }}>{tt('Tap for diagnostics ↗')}</div>}
    </Card>
  );
}
