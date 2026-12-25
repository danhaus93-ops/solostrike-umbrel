// Hot Streak (3.9.37): how far this round is, how much work each block took, and the
// chance of the next one. Block Effort / Luck was a card of its own until then, an empty
// one for as long as no block was found.
import React from 'react';
import { fmtOddsInverse } from './num.js';
import { AnyGauge, Card, Part, Stats } from './kit.jsx';
import { smallPct } from './stats.js';

const N = 7;
const tone = (p) => (p < 100 ? 'var(--green)' : p <= 200 ? 'var(--amber)' : 'var(--red)');
// how many blocks this much work finds on average: "<0.01" long before the first one, never 1.5e-10 (3.9.47)
export const hope = (n) => (n >= 0.01 ? n.toFixed(2) : n > 0 ? '<0.01' : '0');
const chance = (p) => (p > 0.1 ? `${(p * 100).toFixed(0)}%` : fmtOddsInverse(p));

export default function LuckCard({ luck, odds, effort, sharesThisRound = 0, netDiff = 0, tt = (x) => x }) {
  const L = luck || {}, o = odds || {}, pct = Math.max(0, Math.min(100, L.progress || 0)), lp = L.luck;
  const done = (Array.isArray(effort) ? effort : []).filter((e) => e && Number.isFinite(e.effortPct)).slice(0, N - 1).reverse();
  const now = netDiff > 0 && sharesThisRound > 0 ? (sharesThisRound / netDiff) * 100 : null;
  const most = Math.min(400, now || 0), top = Math.max(100, ...done.map((e) => Math.min(400, e.effortPct)), most), over = top > 100 ? 1.16 : 1.02, H = (p) => `${Math.min(100, (Math.min(400, p) / top / over) * 100)}%`;
  const big = `${pct >= 10 || pct === 0 ? pct.toFixed(1) : smallPct(pct).slice(0, -1)}%`;
  const slot = { flex: '1 1 0', minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 3 };
  const num = { fontSize: '.55rem', fontWeight: 700, whiteSpace: 'nowrap', lineHeight: 1 };
  return (
    <Card id="luck" title={tt('Hot Streak')}>
      <AnyGauge v={pct / 100} marks={[[0, '0'], [0.25, '25'], [0.5, '50'], [0.75, '75'], [1, '100']]} warm={[0.85, 1]} big={big} small={tt('{p} to next').replace('{p}', '').trim()} label={tt('{p} to next').replace('{p}', big)} size={done.length ? 'min(37cqh, 66cqw, 216px)' : 'min(41cqh, 74cqw, 250px)'}/>
      <Stats className="lc-mid" of={[[tt('Expected'), hope(L.blocksExpected)], [tt('Found'), L.blocksFound || 0, '', 'c'],
        [tt('Streak'), lp != null ? `${lp.toFixed(0)}%` : '—', '', lp == null ? null : lp >= 100 ? 'g' : lp >= 50 ? 'a' : 'r']]}/>
      <Part title={tt('Work each block took')} right={tt('under 100% is lucky')} grow fill>
        <div style={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'column', direction: 'ltr' }}>
          <div style={{ position: 'relative', flex: '1 1 0', minHeight: 44, display: 'flex', alignItems: 'flex-end', gap: 6, borderBottom: '1px solid rgba(var(--amber-rgb),.35)' }}>
            <i aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: H(100), borderTop: '1px dashed rgba(var(--amber-rgb),.4)' }}/>
            {done.map((e) => <div key={e.height} style={slot} data-effort={e.effortPct}><span style={{ ...num, color: tone(e.effortPct) }}>{Math.round(e.effortPct)}%</span><i style={{ width: '100%', height: H(e.effortPct), minHeight: 3, borderRadius: '3px 3px 0 0', background: tone(e.effortPct) }}/></div>)}
            <div style={slot} data-effort="now"><span style={num}>{now == null ? '—' : now >= 1 ? `${now.toFixed(now < 10 ? 1 : 0)}%` : smallPct(now)}</span><i style={{ width: '100%', height: H(now || 0), minHeight: 5, boxSizing: 'border-box', borderRadius: '3px 3px 0 0', border: '1px solid var(--amber)', background: 'repeating-linear-gradient(45deg, var(--amber) 0 4px, transparent 4px 8px)' }}/></div>
            {Array.from({ length: Math.max(0, N - 1 - done.length) }, (_, i) => <div key={i} aria-hidden="true" style={{ flex: '1 1 0', height: H(100), boxSizing: 'border-box', border: '1px dashed rgba(var(--amber-rgb),.28)', borderBottom: 0, borderRadius: '3px 3px 0 0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(var(--amber-rgb),.42)', fontWeight: 700, fontSize: 'clamp(.7rem,3cqh,1.1rem)' }}>?</div>)}
          </div>
          <div style={{ display: 'flex', gap: 6, paddingTop: 3 }}>{[...done.map((e) => `#${String(e.height || '').slice(-4)}`), tt('NOW'), ...Array(Math.max(0, N - 1 - done.length)).fill('')].map((t, i) => <span key={i} style={{ flex: '1 1 0', minWidth: 0, textAlign: 'center', fontSize: '.48rem', color: 'var(--dim)', whiteSpace: 'nowrap' }}>{t}</span>)}</div>
        </div>
      </Part>
      {done.length === 0 && <div className="lc-note t1">{tt('No block yet: each one you find gets its bar here.')}</div>}
      <Part title={tt('Your chance of a block')}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'clamp(3px,1cqh,7px) 16px' }}>
          {[[tt('Today'), o.perDay], [tt('This week'), o.perWeek], [tt('This month'), o.perMonth], [tt('This year'), o.perYear]].map(([l, p]) => (
            <div key={l} className="lc-row" style={{ justifyContent: 'space-between', gap: 6 }}><span className="lc-lab" style={{ whiteSpace: 'normal', letterSpacing: '.07em', lineHeight: 1.2 }}>{l}</span><span className="lc-mono lc-a" style={{ fontSize: '.68rem', fontWeight: 600, whiteSpace: 'nowrap' }}>{chance(p)}</span></div>
          ))}
        </div>
      </Part>
    </Card>
  );
}
