// "Hashrate, 7 days" (3.9.37): the pool's week hour by hour, when it dipped and which miner
// was off then, and its averages. Until then two cards had this, each mostly empty: Hashrate
// Windows (the averages, which Firepower shows too) and Hashrate Stability (a day's line).
import React, { useMemo } from 'react';
import { fmtHr, fmtDurationMs, ltr, parts } from './num.js';
import { Card, Part, Stats, redTheme } from './kit.jsx';
import { barScale, hashDips, heat, steadiness, usualHr, weekMap, windowsOf } from './stats.js';

const WINDOWS = [['1M', 'hr1m'], ['5M', 'hr5m'], ['15M', 'hr15m'], ['1H', 'hr1h'], ['6H', 'hr6h'], ['1D', 'hr1d'], ['7D', 'hr7d']];
const say = (d, lang, how) => { try { return d.toLocaleString(lang, how); } catch (_) { return d.toLocaleString('en', how); } };

export default function HashWeek({ hashrate, pool, outages, crew = 0, nameOf = (x) => x, lang = 'en', tt = (x) => x }) {
  const week = hashrate && hashrate.week, history = hashrate && hashrate.history, last = week && week.length ? Math.floor(week[week.length - 1].ts / 60e3) : 0;
  const { map, dips, even, usual } = useMemo(() => {
    const now = Date.now(), m = weekMap(week, now), often = usualHr(week);
    // an hour with a dip in it has a mark of that colour, or the list below names hours that look like any other (3.9.44)
    const all = hashDips(week, outages, m, now, Infinity);
    for (const r of m.rows) for (const c of r.hours) if (c && !c.dip && !c.burst) c.part = all.some((d) => d.from < c.at + 36e5 && d.to > c.at);
    return { map: m, dips: all.slice(0, 3), even: steadiness(history, often), usual: often };
  }, [last, week && week.length, outages, Math.floor(Date.now() / 36e5)]);      // a new point, a new outage, a new hour
  const w = windowsOf(hashrate, pool), rates = WINDOWS.map(([, k]) => w[k] || 0), bars = rates.map(barScale(rates, { usual }));
  const white = redTheme(), hr = (v) => parts(fmtHr(v));
  const who = (d) => (!d.who.length ? '' : crew > 1 && d.who.length >= crew ? tt('the whole crew') : d.who.slice(0, 2).map(nameOf).join(', ') + (d.who.length > 2 ? ` +${d.who.length - 2}` : ''));
  return (
    <Card id="hashweek" title={tt('Hashrate, 7 days')} right={even ? tt('{p} steady').replace('{p}', `${even.pct.toFixed(1)}%`) : null}>
      <Stats of={[
        [tt('Now'), ...hr((hashrate && hashrate.current) || 0)],
        [tt('Best hour'), ...(map.best ? hr(map.best.v) : ['—', '']), 'g'],
        [tt('Lowest'), ...(map.low ? hr(map.low.v) : ['—', '']), map.low && map.low.dip ? 'r' : null],
        [tt('Swing'), ...(even ? hr(even.sd).map((x, i) => (i ? x : `±${x}`)) : ['—', ''])],
      ]}/>
      <Part title={tt('Your week, hour by hour')} grow fill>
        <div className={`lc-week${white ? ' white' : ''}`} role="img" aria-label={tt('Your week, hour by hour')}>
          {map.rows.map((r, i) => (
            <React.Fragment key={r.day}>
              <span className={i === 6 ? 'today' : undefined}>{i === 6 ? tt('Today') : say(new Date(r.day), lang, { weekday: 'short' })}</span>
              {r.hours.map((c, h) => (c
                ? <i key={h} data-hour={h} className={[c.dip && 'dip', c.burst && 'burst', c.part && 'part', c.now && 'now'].filter(Boolean).join(' ') || undefined} title={`${say(new Date(c.at), lang, { weekday: 'short', hour: 'numeric' })}: ${fmtHr(c.v)}`}><b style={{ opacity: +(0.2 + 0.8 * heat(c.q)).toFixed(2) }}/></i>
                : <i key={h} className="no"/>))}
            </React.Fragment>
          ))}
          <span/>{[0, 6, 12, 18].map((h) => <small key={h}>{say(new Date(2024, 0, 1, h), lang, { hour: 'numeric' })}</small>)}
          {/* what the colours say. Gavin: "should the 7 day hash rate have a color code?" */}
          <div className="lc-key" data-week-key="">
            <span>{tt('less')} {[0, .25, .5, .75, 1].map((q) => <i key={q}><b style={{ opacity: +(0.2 + 0.8 * q).toFixed(2) }}/></i>)} {tt('more')}</span>
            <span><i className="dip"/> {tt('dip')}</span>
            <span><i className="burst"/> {tt('spike')}</span>
          </div>
        </div>
      </Part>
      <Part title={tt('When it dipped')} className="t3">
        {dips.length === 0 ? <div className="lc-note">{map.hours < 24 ? tt('Your week fills in as you mine.') : tt('Not one dip in seven days.')}</div>
          : dips.map((d, i) => (
            <div key={d.from} className={`lc-row${i < 2 ? ' lc-line' : ''}${i === 2 ? ' t1' : ''}`} data-dip="" style={{ padding: 'clamp(2px,.75cqh,5px) 0' }}>
              <span className="lc-dot"/>
              <span style={{ fontSize: '.66rem', fontWeight: 600, whiteSpace: 'nowrap' }}>{say(new Date(d.from), lang, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>
              <span className="lc-w lc-note lc-cut">{[who(d), fmtDurationMs(d.to - d.from)].filter(Boolean).join(' · ')}</span>
              <span className="lc-mono lc-r" style={{ fontSize: '.68rem', fontWeight: 600, whiteSpace: 'nowrap' }}>{fmtHr(d.low)}</span>
            </div>
          ))}
      </Part>
      <Part title={tt('Averages')} right={bars.some((b) => b.over) ? null : tt('of your peak')}>
        <div className="lc-avg">
          {WINDOWS.map(([l, k], i) => [l, k, bars[i]]).map(([l, k, b]) => (
            <div key={k} className="lc-row" style={{ gap: 6 }}>
              <span className="lc-lab" style={{ width: 23, flex: 'none' }}>{l}</span>
              <span className="lc-bar"><i className={b.over ? 'ls-over' : undefined} style={{ width: `${b.pct}%` }}/></span>
              <span className="lc-mono" style={{ fontSize: '.64rem', fontWeight: 600, whiteSpace: 'nowrap', minWidth: 58, textAlign: 'end' }}>{fmtHr(w[k])}</span>
              <span className="lc-mono lc-pct">{ltr(b.says)}</span>
            </div>
          ))}
        </div>
      </Part>
    </Card>
  );
}
