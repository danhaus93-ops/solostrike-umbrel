// The Crew with one, two or three miners (3.9.37): each one large, as it looks, with its
// heat, fan and watts; and the line of totals under a longer crew's list.
import React from 'react';
import { fmtDiff, fmtHr, fmtNum, ltr, parts } from './num.js';
import MinerArt from '../MinerArt.jsx';
import { Card, Stats, useTick } from './kit.jsx';
import { crewTotals, minerDay } from './stats.js';
import { CareCount, CareOften, OffWord } from '../MinerCare.jsx';
import { heat } from '../../heat.js';
import LastShare from '../LastShare.jsx';
import RemoveMiner from '../RemoveMiner.jsx';

const nice = (w) => [25, 50, 100, 250, 500, 1000, 2000, 4000, 8000].find((x) => w <= x * 0.92) || w * 1.2;
export function Ring({ v = 0, big, unit, label, color, size }) {
  const C = 2 * Math.PI * 28;
  return (
    <div style={{ minWidth: 0, textAlign: 'center' }}>
      <svg viewBox="2 4 66 62" aria-hidden="true" style={{ display: 'block', margin: '0 auto', width: size, height: `calc(${size} * .94)` }}>
        {[[1, 'rgba(var(--amber-rgb),.18)'], [Math.max(0.01, Math.min(1, v)), color]].map(([p, c], i) => <circle key={i} cx="35" cy="35" r="28" fill="none" stroke={c} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${C * 0.75 * p} ${C}`} transform="rotate(135 35 35)" style={{ transition: 'stroke-dasharray .8s ease' }}/>)}
        <text x="35" y="39" textAnchor="middle" fontFamily="var(--fd)" fontWeight="700" fontSize={String(big).length > 4 ? 14 : 17} fill="var(--text-1)">{big}</text>
        <text x="35" y="50" textAnchor="middle" fontFamily="var(--fd)" fontSize="7.6" fill="var(--text-2)">{unit}</text>
      </svg>
      <span className="lc-lab">{label}</span>
    </div>
  );
}

function rings(w, th, tt) {
  const L = w.live || {}, out = [];
  if (L.tempC > 0) out.push({ v: L.tempC / 100, big: `${Math.round(L.tempC)}°`, unit: 'C', label: tt('Chip'), color: heat(L.tempC, th) });
  if (L.fanPct > 0 || L.fanRpm > 0) out.push({ v: L.fanPct > 0 ? L.fanPct / 100 : Math.min(1, L.fanRpm / 7000), big: L.fanPct > 0 ? `${Math.round(L.fanPct)}%` : fmtNum(L.fanRpm), unit: L.fanPct > 0 && L.fanRpm > 0 ? ltr(`${fmtNum(L.fanRpm)} rpm`) : 'rpm', label: tt('Fan'), color: 'var(--cyan)' });
  if (L.powerW > 0) out.push({ v: L.powerW / nice(L.powerW), big: L.powerW >= 100 ? fmtNum(L.powerW) : L.powerW.toFixed(L.powerW < 10 ? 1 : 0), unit: tt('watts'), label: tt('Power'), color: 'var(--amber)' });
  return out;
}
const Day = ({ w, outages, now }) => { const d = minerDay(w, outages, now); return <div className="lc-day" aria-hidden="true">{d.slots.map((s, i) => <i key={i} className={s == null ? 'no' : s ? undefined : 'off'}/>)}</div>; };

// care: what is being done for a miner that hangs (3.9.51). tempFor(name): the temperatures it is told off at; tag(w): the SV2 mark and the like
export function CrewHero({ workers, care = null, outages, nameOf = (x) => x, labelOf = () => '', tempFor = () => ({ amber: 75, red: 80 }), tag = () => null, onWorkerClick, tt = (x) => x }) {
  const now = useTick(10000), on = workers.filter((w) => w.status !== 'offline').length, one = workers.length === 1;
  return (
    <Card id="crew" title={tt('The Crew')} right={<span className="lc-hr" style={{ color: 'var(--amber)' }}><CareCount care={care} tt={tt}/>{on}/{workers.length} {tt('online')}</span>}>
      {workers.map((w) => {
        const off = w.status === 'offline', R = rings(w, tempFor(w.name), tt), last = <LastShare w={w}/>, hr = parts(fmtHr(w.hashrate));
        const speeds = [['5M', w.hashrate5m], ['1H', w.hashrate1h], ['24H', w.hashrate24h || w.hashrate1d]].map(([l, v]) => [l, ...(v > 0 ? parts(fmtHr(v)) : ['—'])]);
        const tap = onWorkerClick ? () => onWorkerClick(w) : undefined;
        if (one) return (
          <div key={w.name} className={off ? 'lc-grow lc-off' : 'lc-grow'} data-hero={w.name} onClick={tap} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 'var(--g)', cursor: tap && 'pointer' }}>
            <RemoveMiner w={w} name={nameOf(w.name)} care={care} tt={tt} style={{ position: 'absolute', top: 0, insetInlineEnd: 0, zIndex: 1 }}/>
            <div style={{ flex: '1 1 0', minHeight: 0, position: 'relative', containerType: 'size' }}>
              <div aria-hidden="true" style={{ position: 'absolute', left: '14%', right: '14%', bottom: 0, height: '13%', borderRadius: '50%', background: `radial-gradient(closest-side, rgba(var(--amber-rgb),${off ? 0.12 : 0.42}), transparent)` }}/>
              <MinerArt w={w} size="min(94cqh, 250px, 86cqw)" stand style={{ position: 'absolute', left: 0, right: 0, bottom: '3%', margin: '0 auto' }}/>
            </div>
            <div className="lc-mid" style={{ flex: 'none' }}>
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 7 }}><b className="lc-mono lc-cut" style={{ fontSize: '.95rem', lineHeight: 1.25 }}>{nameOf(w.name)}</b>{tag(w)}<CareOften care={care} name={w.name} tt={tt}/></div>
              <div className="lc-lab" style={{ marginTop: 1 }}>{[labelOf(w), w.live && w.live.firmwareVersion].filter(Boolean).join(' · ')}</div>
              <div style={{ marginTop: 'clamp(1px,.7cqh,5px)', fontSize: 'clamp(1.5rem,6.6cqh,2.25rem)', fontWeight: 700, lineHeight: 1.1, color: off ? 'var(--text-2)' : 'var(--amber)' }}>{off ? <OffWord care={care} name={w.name} tt={tt}/> : <bdi dir="ltr">{hr[0]} <span style={{ fontSize: '.42em' }}>{hr[1]}</span></bdi>}</div>
            </div>
            {R.length > 0 ? <div style={{ flex: 'none', display: 'grid', gridTemplateColumns: `repeat(${R.length}, 1fr)` }}>{R.map((r) => <Ring key={r.label} {...r} size="clamp(50px,14.5cqh,84px)"/>)}</div> : <Stats className="lc-mid" of={speeds}/>}
            <div style={{ flex: 'none' }} className="t3"><div className="lc-s"><span>{tt('The last 24 hours')}</span></div><Day w={w} outages={outages} now={now}/></div>
            <div style={{ flex: 'none' }}><Stats of={[[tt('Best share'), fmtDiff(w.bestshare || 0), '', 'a'], [tt('Accepted'), w.sharesCount > 0 ? fmtNum(w.sharesCount) : fmtDiff(w.shares || 0)], [tt('Last share'), last, '', off ? 'r' : 'g']]}/></div>
          </div>
        );
        return (
          <div key={w.name} className={off ? 'lc-grow lc-box lc-off' : 'lc-grow lc-box'} data-hero={w.name} onClick={tap} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly', gap: 4, cursor: tap && 'pointer' }}>
            <div className="lc-row" style={{ gap: 12 }}>
              <MinerArt w={w} size={workers.length === 2 ? 'clamp(72px,25cqh,132px)' : 'clamp(58px,16cqh,92px)'}/>
              <div className="lc-w">
                <div className="lc-row" style={{ gap: 6 }}><b className="lc-mono lc-cut" style={{ fontSize: '.82rem' }}>{nameOf(w.name)}</b>{tag(w)}<CareOften care={care} name={w.name} tt={tt}/></div>
                <div className="lc-lab">{labelOf(w)}</div>
                <div style={{ fontSize: 'clamp(1.05rem,4.2cqh,1.5rem)', fontWeight: 700, lineHeight: 1.2, color: off ? 'var(--text-2)' : 'var(--amber)' }}>{off ? <OffWord care={care} name={w.name} tt={tt}/> : <bdi dir="ltr">{hr[0]} <span style={{ fontSize: '.52em' }}>{hr[1]}</span></bdi>}</div>
                {/* the button stands at the end of the small line, which can be cut: the word above needs its room (3.9.63) */}
                <div className="lc-row" style={{ gap: 8 }}><div className="lc-w lc-note lc-cut">{[...(workers.length === 2 && R.length ? [] : [w.live && w.live.tempC > 0 ? <b key="t" style={{ color: heat(w.live.tempC, tempFor(w.name)), fontWeight: 600 }}>{Math.round(w.live.tempC)}°C</b> : '', w.live && w.live.powerW > 0 ? ltr(`${w.live.powerW >= 100 ? fmtNum(w.live.powerW) : w.live.powerW.toFixed(1)} W`) : '']), `★ ${fmtDiff(w.bestshare || 0)}`, last].filter(Boolean).map((x, i) => <React.Fragment key={i}>{i > 0 && ' · '}{x}</React.Fragment>)}</div><RemoveMiner w={w} name={nameOf(w.name)} care={care} tt={tt}/></div>
              </div>
            </div>
            {workers.length === 2 && R.length > 0 && <div className="t2" style={{ display: 'grid', gridTemplateColumns: `repeat(${R.length}, 1fr)` }}>{R.map((r) => <Ring key={r.label} {...r} size="clamp(42px,11cqh,64px)"/>)}</div>}
            <Day w={w} outages={outages} now={now}/>
          </div>
        );
      })}
    </Card>
  );
}

// under the list: what the whole crew does together
export function CrewTotals({ workers, nameOf = (x) => x, tt = (x) => x }) {
  const T = crewTotals(workers);
  if (T.on < 2) return null;
  return (
    <div data-crew-totals="" style={{ flex: 'none', marginTop: '.45rem', paddingTop: '.45rem', borderTop: '1px solid rgba(var(--amber-rgb),.25)', fontFamily: 'var(--fd)' }}>
      <Stats className="lc-sum" of={[[tt('Total'), ...parts(fmtHr(T.hr)), 'a'], T.watts > 0 && [tt('Power'), T.watts >= 10000 ? (T.watts / 1000).toFixed(1) : fmtNum(T.watts), T.watts >= 10000 ? 'kW' : 'W'], T.temp && [tt('Average'), `${Math.round(T.temp)}°`], T.hot && [tt('Hottest'), `${Math.round(T.hot.t)}°`, nameOf(T.hot.w.name)]]}/>
    </div>
  );
}
