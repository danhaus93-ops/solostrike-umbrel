// Connections (3.9.37): who is mining, and the last 24 hours of every miner, a quarter of
// an hour a square, with how long it was off and when it came back. Connection States and
// Reliability, two cards with the same counts, until then.
import React, { useMemo } from 'react';
import { fmtDurationMs } from './num.js';
import { IS_CASH } from '../../coin.js';
import MinerArt from '../MinerArt.jsx';
import { Card, Part, useTick } from './kit.jsx';
import { crewOnline, minerDay } from './stats.js';

const IDLE = IS_CASH ? 'var(--gold)' : 'var(--amber)';       // Cash's amber is its green, the same as Active's
const clock = (t, lang) => { try { return new Date(t).toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' }); } catch (_) { return new Date(t).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' }); } };

export default function Connections({ workers, outages, pool, nameOf = (x) => x, onWorkerClick, lang = 'en', tt = (x) => x }) {
  const now = useTick(30000), all = Array.isArray(workers) ? workers : Object.values(workers || {});
  const crew = useMemo(() => [...all].sort((a, b) => (a.status === 'offline' ? 0 : 1) - (b.status === 'offline' ? 0 : 1) || (b.hashrate || 0) - (a.hashrate || 0)).map((w) => ({ w, d: minerDay(w, outages, now) })), [workers, outages, now]);
  const active = all.filter((w) => w && w.status !== 'offline').length, idle = (pool && pool.idle) || 0, disc = (pool && pool.disconnected) || 0, sum = active + idle + disc || 1;
  const a = (active / sum) * 100, b = a + (idle / sum) * 100, on = crewOnline(crew.map((c) => c.d));
  return (
    <Card id="connections" title={tt('Connections')} right={<span className="lc-hr" style={active === all.length ? undefined : { color: 'var(--amber)' }}>{active}/{all.length} {tt('online')}</span>}>
      <div className="lc-row" style={{ gap: 15 }}>
        <div aria-hidden="true" style={{ position: 'relative', width: 'clamp(66px,16cqh,92px)', aspectRatio: '1', flex: 'none', borderRadius: '50%', background: all.length ? `conic-gradient(var(--green) 0 ${a}%, ${IDLE} ${a}% ${b}%, var(--red) ${b}% 100%)` : 'var(--bg-deep)' }}>
          <div style={{ position: 'absolute', inset: '21%', borderRadius: '50%', background: 'var(--bg-surface)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <b style={{ fontSize: 'clamp(1rem,3.6cqh,1.35rem)', lineHeight: 1 }}>{active}</b><span className="lc-lab" style={{ fontSize: '.43rem', letterSpacing: '.06em' }}>{tt('Active')}</span>
          </div>
        </div>
        <div className="lc-w" style={{ display: 'grid', gap: 'clamp(3px,.95cqh,7px)' }}>
          {[[tt('Pool uptime'), fmtDurationMs(((pool && pool.runtimeSec) || 0) * 1000)], [tt('Online, 24 h'), on == null ? '—' : `${on > 99.95 ? 100 : on.toFixed(1)}%`, on == null ? '' : on > 99 ? 'lc-g' : on > 90 ? 'lc-a' : 'lc-r'],
            [tt('Idle'), idle, '', idle ? IDLE : undefined], [tt('Disconnected'), disc, disc ? 'lc-r' : '']].map(([l, v, c, col]) => (
            <div key={l} className="lc-row" style={{ justifyContent: 'space-between' }}><span className="lc-lab">{l}</span><span className={`lc-mono ${c || ''}`} style={{ fontSize: '.72rem', fontWeight: 600, color: col }}>{v}</span></div>
          ))}
        </div>
      </div>
      <Part title={tt('The last 24 hours')} right={tt('15 min a square')} grow>
        {crew.length === 0 ? <div className="lc-empty">{tt('No miners connected yet.')}</div> : (
          <div className="lc-fill lc-scroll" style={{ display: 'flex', flexDirection: 'column' }}>
            {crew.map(({ w, d }) => (
              <div key={w.name} className="lc-row lc-line" data-miner-day={w.name} onClick={onWorkerClick ? () => onWorkerClick(w) : undefined}
                style={{ flex: '1 0 auto', maxHeight: 92, padding: 'clamp(3px,1cqh,8px) 0', cursor: onWorkerClick ? 'pointer' : undefined }}>
                <MinerArt w={w} size={34}/>
                <div className="lc-w">
                  <div className="lc-row" style={{ justifyContent: 'space-between' }}>
                    <span className="lc-mono lc-cut" style={{ fontSize: '.68rem', fontWeight: 600 }}>{nameOf(w.name)}</span>
                    <span className="lc-note lc-cut" style={{ flex: '0 1 auto', fontSize: '.54rem', color: d.since || d.offMs ? 'var(--red)' : 'var(--dim)' }}>
                      {w.status === 'offline' ? (d.since ? tt('off since {t}').replace('{t}', clock(d.since, lang)) : tt('offline'))
                        : d.offMs ? tt('off {n}, back {t}').replace('{n}', fmtDurationMs(d.offMs)).replace('{t}', clock(d.back || now, lang)) : d.known >= 90 ? tt('never off') : ''}
                    </span>
                  </div>
                  <div className="lc-day" style={{ marginTop: 'clamp(2px,.7cqh,5px)' }} aria-hidden="true">{d.slots.map((s, i) => <i key={i} className={s == null ? 'no' : s ? undefined : 'off'}/>)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        {crew.length > 0 && <div className="lc-row" style={{ justifyContent: 'space-between', paddingInlineStart: 43, paddingTop: 3, direction: 'ltr' }}><span className="lc-note" style={{ fontSize: '.5rem', color: 'var(--dim)' }}>{clock(now - 864e5, lang)}</span><span className="lc-note" style={{ fontSize: '.5rem', color: 'var(--dim)' }}>{tt('now')}</span></div>}
      </Part>
    </Card>
  );
}
