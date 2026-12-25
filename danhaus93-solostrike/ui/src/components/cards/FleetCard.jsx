// Fleet Efficiency (3.9.37): what the crew draws, what that costs a day at your own price,
// and every miner's joules a terahash, the most efficient first.
import React, { useEffect, useState } from 'react';
import { fiatOf, fmtFiat, fmtNum, ltr } from './num.js';
import MinerArt from '../MinerArt.jsx';
import { isSteam } from '../steam/calm.js';
import { Meter } from '../steam/Pieces.jsx';
import { Card, List, Part, Stats } from './kit.jsx';
import { fleetPower } from './stats.js';

const watts = (w) => (w >= 10000 ? [(w / 1000).toFixed(1), 'kW'] : [w >= 100 ? fmtNum(w) : w.toFixed(1), 'W']);

export default function FleetCard({ workers, price, currency = 'USD', onPrice, onWorkerClick, nameOf = (x) => x, tt = (x) => x }) {
  const F = fleetPower(workers, price), [edit, setEdit] = useState(false), [text, setText] = useState(''), [busy, setBusy] = useState(false), top = Math.max(1, ...F.list.map((r) => r.j || 0));
  useEffect(() => { if (edit) setText(price > 0 ? String(price) : ''); }, [edit]);
  const save = async (e) => { e.preventDefault(); setBusy(true); const ok = onPrice ? await onPrice(text.trim() === '' ? null : text.trim()) : false; setBusy(false); if (ok) setEdit(false); };
  const unit = tt('{p} a kWh').replace('{p}', () => fiatOf(price, currency));
  if (!F.list.length) {
    return <Card id="fleet" title={tt('Fleet Efficiency')}><div className="lc-empty"><span style={{ fontSize: '2rem', lineHeight: 1 }} aria-hidden="true">🔌</span><span style={{ maxWidth: 270 }}>{tt("No power data yet. Efficiency (J/TH) needs each rig's local API to report watts (ESP-Miner, LuxOS, Avalon, etc.).")}</span></div></Card>;
  }
  return (
    <Card id="fleet" title={tt('Fleet Efficiency')}>
      <Stats of={[[tt('Power'), ...watts(F.watts)], [tt('Avg J/TH'), F.jth ? F.jth.toFixed(1) : '—', '', 'a'], [tt('A day'), F.kwh >= 100 ? fmtNum(F.kwh) : F.kwh.toFixed(1), 'kWh']]}/>
      <div className="lc-box" onClick={(e) => e.stopPropagation()}>
        {edit || !(price > 0) ? (
          <form onSubmit={save} className="lc-row" style={{ gap: 8, flexWrap: 'wrap' }} data-price-form="">
            <label className="lc-w" style={{ fontSize: '.7rem', lineHeight: 1.3, flex: '1 1 110px' }} htmlFor="lc-kwh">{tt('What do you pay for a kWh?')}</label>
            <input id="lc-kwh" inputMode="decimal" autoComplete="off" value={text} placeholder="0.12" onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, '').slice(0, 8))}
              style={{ width: 66, boxSizing: 'border-box', padding: '6px 8px', fontFamily: 'var(--fm)', fontSize: 16, color: 'var(--text-1)', background: 'var(--bg-deep)', border: '1px solid rgba(var(--amber-rgb),.45)', borderRadius: 5 }}/>
            <button type="submit" disabled={busy} style={{ padding: '7px 11px', fontFamily: 'var(--fd)', fontSize: '.62rem', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--on-hot, #000)', background: 'var(--amber)', border: 0, borderRadius: 5, cursor: 'pointer' }}>{tt('Save')}</button>
          </form>
        ) : (
          <div className="lc-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 2 }}>      {/* a long amount sends the month onto a line of its own */}
            {isSteam() && <Meter watts={F.watts} size="clamp(44px,11.6cqh,62px)"/>}
            <div style={{ flex: '1 0 auto', maxWidth: '100%' }}><span className="lc-lab">{tt('Electricity')}</span><div style={{ whiteSpace: 'nowrap' }}><b className="lc-g" data-cost="" style={{ fontSize: 'clamp(1.15rem,4.2cqh,1.55rem)', lineHeight: 1.15 }}>{fmtFiat(F.cost, currency)}</b> <span style={{ fontSize: '.62rem', color: 'var(--text-2)' }}>{tt('a day')}</span></div></div>
            <div style={{ textAlign: 'end', flex: '0 0 auto', marginInlineStart: 'auto' }}><div style={{ fontSize: '.72rem', fontWeight: 600, whiteSpace: 'nowrap' }}>{tt('{p} a month').replace('{p}', () => fmtFiat(F.cost * 30.44, currency, { whole: true }))}</div>
              <button type="button" className="lc-link lc-note" onClick={() => setEdit(true)} style={{ color: 'var(--cyan)', fontFamily: 'var(--fm)', fontSize: '.66rem', padding: '7px 0 5px 12px', margin: '-3px 0 -5px', whiteSpace: 'nowrap' }}>{unit} ✎</button></div>
          </div>
        )}
      </div>
      <Part title={tt('Most efficient first')} right="J/TH" grow>
        <List className="lc-fill" style={{ display: 'flex', flexDirection: 'column' }}>
          {F.list.map((r, i) => {
            const col = F.list.length > 1 && i === 0 ? 'var(--green)' : F.list.length > 2 && i === F.list.length - 1 ? 'var(--red)' : 'var(--amber)';
            return (
              <div key={r.w.name} className="lc-row lc-line" data-rig={r.w.name} onClick={onWorkerClick ? () => onWorkerClick(r.w) : undefined} style={{ flex: '1 0 auto', maxHeight: 88, padding: 'clamp(3px,1.05cqh,9px) 0', cursor: onWorkerClick ? 'pointer' : undefined }}>
                <MinerArt w={r.w} size={36}/>
                <div className="lc-w">
                  <div className="lc-row" style={{ justifyContent: 'space-between' }}><span className="lc-mono lc-cut" style={{ fontSize: '.68rem', fontWeight: 600 }}>{nameOf(r.w.name)}</span><span className="lc-note" style={{ whiteSpace: 'nowrap' }}>{r.watts ? ltr(watts(r.watts).join(' ')) : ''}</span></div>
                  <div className="lc-row" style={{ gap: 8, marginTop: 'clamp(1px,.7cqh,5px)' }}><span className="lc-bar"><i style={{ width: `${r.j ? (r.j / top) * 100 : 0}%`, background: col }}/></span><b className="lc-mono" style={{ fontSize: '.68rem', minWidth: 30, textAlign: 'end', color: col === 'var(--amber)' ? 'var(--text-1)' : col }}>{r.j ? r.j.toFixed(1) : '—'}</b></div>
                </div>
              </div>
            );
          })}
        </List>
      </Part>
    </Card>
  );
}
