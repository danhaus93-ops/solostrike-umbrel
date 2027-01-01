// The settings of an Antminer with TNA-OS. Since 3.9.73 all that its own page has. Gavin: "Theres actually alot of the setting left
// out. Pretty much EVERYTHING!!!!" Not here, because its firmware has only the switch and nothing behind it (its maker's own list says
// so): a fixed IP address, a password for its page (OTP), solar power. And its little screen: "The board dont have it anyways!"
import React, { useState } from 'react';
import NumberField from '../NumberField.jsx';
import { Field, Steps, Turn, keep, num, th } from './parts.jsx';

const twiceAt = (mhz, lim) => (lim > 0 && mhz > lim ? 100 * (1 - lim / mhz) : 0);      // how much of its work a speed does twice, in percent
// Too warm for its own limit: it takes 25 MHz off, and stays there until it is cooler. Gavin, at 435 of 460 MHz for an hour and a half: "Why wont it reach 460?"
export const slowed = (d) => d.temp.out >= d.temp.hot && d.mhz > 0 && d.mhz < d.target - 10;
export const Slowed = ({ d, tt }) => <b style={{ color: 'var(--warm)' }}>{tt('It is at {n}° now, so it runs slower than you set it.').replace('{n}', Math.round(d.temp.out))}</b>;
// what can stop or harm it: said where it is switched, and asked again before it is sent
const RISK = [
  ['fixed', false, 'Only for a power supply with a data cable to the miner. Without one it stops mining.'],
  ['oil', true, 'Only when it stands in oil: its fan plugs then drive a pump and a radiator, and it may get hotter.'],
  ['blind', true, 'It then goes on even when it can’t tell how hot it is. That can destroy it.'],
  ['free', true, 'It then no longer slows down when it is hot, and takes any speed and voltage. That can destroy it.'],
];

// Its own presets: a name for a speed and a voltage, kept in the miner. A tap fills them in, nothing is sent yet
function Presets({ list, v, fixed, go, put, tt }) {
  const [name, setName] = useState('');
  return (
    <section data-machine-presets={list.length}>
      <h4>{tt('Your presets')}</h4>
      {list.map((p) => <div className="own" key={p.name}><button type="button" className={v.mhz === p.mhz ? 'on' : ''} onClick={() => put({ mhz: p.mhz, ...(fixed || !p.mv ? null : { mv: p.mv }) })}><b>{p.name}</b><small>{p.mhz} MHz{p.mv > 0 && !fixed ? ` · ${(p.mv / 1000).toFixed(2)} V` : ''}</small></button><button type="button" className="x" aria-label={`${tt('Delete')}: ${p.name}`} onClick={() => go('forget', { name: p.name }, tt('Delete this preset?'))}>✕</button></div>)}
      <form className="add" onSubmit={async (e) => { e.preventDefault(); if (name.trim() && await go('keep', { name: name.trim(), mhz: v.mhz, mv: v.mv })) setName(''); }}>
        <Field label={tt('A name for {n} MHz').replace('{n}', v.mhz)} value={name} set={(t) => setName(t.slice(0, 40))} name="preset" autoCapitalize="words"/><button type="submit" className="go q" disabled={!name.trim()}>{tt('Save')}</button>
      </form>
    </section>
  );
}

export default function Settings({ d, more, go, tt }) {
  const was = { mhz: d.target || d.mhz, auto: d.fan.auto, target: d.fan.target, hand: d.fan.hand, warn: d.temp.warn, hot: d.temp.hot, danger: d.temp.danger, cool: d.temp.cool, blind: d.temp.blind, fixed: d.volt.fixed, typed: d.volt.typed || d.volt.mv, mv: d.volt.set || d.volt.mv, oil: d.oil.on, more: d.oil.more, pump: d.oil.pump || 2, speed: d.oil.speed || 100, cooler: d.oil.cooler || 1, free: d.free.on, freeAt: d.free.at, early: d.early, ...(d.fan.pid && { p: d.fan.pid[0], i: d.fan.pid[1], d: d.fan.pid[2] }) };
  const [fine, setFine] = useState(false), [mine, setMine] = useState({}), v = { ...was, ...mine }, put = (o) => setMine((m) => ({ ...m, ...o })), change = (k) => (x) => put({ [k]: x }), changed = Object.keys(mine).filter((k) => mine[k] !== was[k]);
  const lo = Math.min(200, was.mhz), hi = v.free ? Math.max(d.maxMhz, 800) : d.maxMhz, lim = d.limit, at = (x) => ((x - lo) / (hi - lo)) * 100, fit = (n) => keep(Math.round(n / 5) * 5, lo, hi), base = lim ? Math.floor(lim / 5) * 5 : was.mhz;
  const now = (more && more.hour) || d.real, real = (m) => (d.mhz ? now * Math.min(m, lim || m) / Math.min(d.mhz, lim || d.mhz) : 0), watts = (m) => (d.mhz ? d.watts * m / d.mhz : 0), over = twiceAt(v.mhz, lim);
  const risks = RISK.filter(([k, x]) => changed.includes(k) && v[k] === x).map(([, , w]) => tt(w)), risk = (k) => { const r = RISK.find((x) => x[0] === k); return changed.includes(k) && v[k] === r[1] ? <p className="risk">{tt(r[2])}</p> : null; };
  const apply = async () => { const b = Object.fromEntries(changed.map((k) => [k, mine[k]])); if (b.auto === false) b.hand = v.hand; if (await go('set', b, risks.join('\n\n'))) setMine({}); };
  return (<>
    <section>
      <h4>{tt('Speed')}<span>{tt('now')} {d.mhz} MHz</span></h4>
      <div className="set"><button onClick={() => change('mhz')(fit(v.mhz - 5))} aria-label={tt('Speed') + ' −'}>−</button><label><NumberField aria-label={tt('Speed')} value={v.mhz} onValue={change('mhz')} fit={fit}/><em>MHz</em></label><button onClick={() => change('mhz')(fit(v.mhz + 5))} aria-label={tt('Speed') + ' +'}>+</button></div>
      <input type="range" aria-label={tt('Speed')} min={lo} max={hi} step="5" value={v.mhz} onChange={(e) => change('mhz')(+e.target.value)}/>
      <div className="ends"><span>{lo}</span>{lim > lo && lim < hi && <em style={{ insetInlineStart: at(lim) + '%' }}>▲ {tt('best')}</em>}<span>{hi}</span></div>
      {lim > 0 && <div className="preset">{[['Quiet', 0.76], ['Middle', 0.88], ['Best', 1]].map(([w, q]) => { const m = Math.floor(base * q / 5) * 5; return <button key={w} className={v.mhz === m ? 'on' : ''} onClick={() => change('mhz')(m)}><b>{tt(w)}</b><small>{th(real(m))} TH/s</small><small>{d.watts ? '≈ ' + num(watts(m)) + ' W' : m + ' MHz'}</small></button>; })}</div>}
      {now > 0 && <p>{tt('About {n} TH/s would really arrive.').replace('{n}', th(real(v.mhz)))}{over >= 1 ? <> <b style={{ color: 'var(--warm)' }}>{tt('{p} % would be done twice.').replace('{p}', over.toFixed(0))}</b></> : ''}</p>}
    </section>
    {d.presets && <Presets list={d.presets} v={v} fixed={v.fixed} go={go} put={put} tt={tt}/>}
    <section>
      <h4>{tt('Fans')}<span>{d.fan.rpm ? num(d.fan.rpm) + ' rpm' : d.fan.pct + ' %'}</span></h4>
      <div className="two"><button className={'go q' + (v.auto ? ' on' : '')} aria-pressed={v.auto} onClick={() => change('auto')(true)}>{tt('By themselves')}</button><button className={'go q' + (v.auto ? '' : ' on')} aria-pressed={!v.auto} onClick={() => change('auto')(false)}>{tt('By hand')}</button></div>
      {v.auto ? <Steps label={tt('Hold the board at')} value={v.target} set={change('target')} lo={40} hi={70} unit="°C"/>
        : <Steps label={tt('Always at')} value={v.hand} set={change('hand')} lo={20} hi={100} step={5} unit="%"/>}
      {v.auto && d.fan.pid && (fine ? <><Steps label="P" note={tt('how hard they react')} value={v.p} set={change('p')} lo={0} hi={50} step={0.5} unit=""/><Steps label="I" note={tt('corrects what stays too warm')} value={v.i} set={change('i')} lo={0} hi={10} step={0.05} unit=""/><Steps label="D" note={tt('damps quick swings')} value={v.d} set={change('d')} lo={0} hi={20} step={0.1} unit=""/></>
        : <button type="button" className="go q" data-machine-pid="" onClick={() => setFine(true)}>{`${tt('Fine tuning')} (PID)`}</button>)}
    </section>
    <section>
      <h4>{tt('When it gets hot')}</h4>
      {v.free ? <Steps label={tt('Switch off')} note={tt('the only limit that is left')} value={v.freeAt} set={change('freeAt')} lo={50} hi={120} unit="°C"/> : <>
        <Steps label={tt('Fans to full')} value={v.warn} set={change('warn')} lo={40} hi={v.hot} unit="°C"/>
        <Steps label={tt('Slow down')} note={tt('takes 25 MHz off')} value={v.hot} set={change('hot')} lo={v.warn} hi={v.danger} unit="°C"/>
        <Steps label={tt('Switch off')} value={v.danger} set={change('danger')} lo={Math.max(50, v.hot)} hi={85} unit="°C"/></>}
      <Steps label={tt('Before a restart, cool down to')} value={v.cool} set={change('cool')} lo={20} hi={80} unit="°C"/>
      {slowed(d) && <p><Slowed d={d} tt={tt}/></p>}
      <Turn label={tt('Mine on when a sensor fails')} on={v.blind} set={change('blind')}/>{risk('blind')}
      <Turn label={tt('No limits (BDOC)')} note={changed.includes('free') && v.free ? '' : tt('any speed, and it only stops when it gets far too hot')} on={v.free} set={change('free')}/>{risk('free')}
    </section>
    <section>
      <h4>{tt('Power supply')}</h4>
      <div className="two"><button className={'go q' + (v.fixed ? '' : ' on')} aria-pressed={!v.fixed} onClick={() => change('fixed')(false)}>{tt('The miner sets it')}</button><button className={'go q' + (v.fixed ? ' on' : '')} aria-pressed={v.fixed} onClick={() => change('fixed')(true)}>{tt('Fixed')}<small>{'bypass'}</small></button></div>
      {risk('fixed')}
      {v.fixed ? <Steps label={tt('Its voltage')} note={tt('Not measured. It only works out the watts with it.')} value={Math.round(v.typed / 100) / 10} set={(x) => change('typed')(Math.round(x * 1000))} lo={10} hi={16} step={0.1} unit="V"/>
        : <Steps label={tt('Voltage')} note={d.volt.hi > d.volt.lo ? `${(d.volt.lo / 1000).toFixed(2)}–${(d.volt.hi / 1000).toFixed(2)} V` : ''} value={v.mv} set={change('mv')} lo={d.volt.lo || 10000} hi={d.volt.hi || 16000} step={50} unit="mV"/>}
      {d.early !== null && <Turn label={tt('Mine as soon as it has power')} note={v.early ? '' : tt('otherwise it waits until you start it')} on={v.early} set={change('early')}/>}
    </section>
    <section>
      <h4>{tt('In oil')}</h4>
      <Turn label={tt('It stands in oil, not in the air')} on={v.oil} set={change('oil')}/>{risk('oil')}
      {v.oil && <><Steps label={tt('All limits higher by')} value={v.more} set={change('more')} lo={0} hi={30} unit="°C"/><Steps label={tt('Pump on fan plug')} value={v.pump} set={change('pump')} lo={1} hi={4} unit=""/><Steps label={tt('Pump at')} value={v.speed} set={change('speed')} lo={20} hi={100} step={5} unit="%"/><Steps label={tt('Radiator on fan plug')} value={v.cooler} set={change('cooler')} lo={1} hi={4} unit=""/></>}
    </section>
    {changed.length > 0 && <div className="apply"><button className="go q" onClick={() => setMine({})}>{tt('Undo')}</button><button className="go" onClick={apply}>{tt('Apply')} · {changed.length}</button></div>}
  </>);
}
