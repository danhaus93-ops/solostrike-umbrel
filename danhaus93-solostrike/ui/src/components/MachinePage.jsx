// An Antminer S19 XP with TNA-OS, all of it on a phone (3.9.70). Gavin on Dec 31, with its own page in his hand: "Everything runs off the
// screen and is crammed on phones. Maybe make a mobile version?" It answers to a list of commands, so nothing is flashed: the pool
// asks it (api/src/machine.js), and this shows it. And it says what the miner's own page doesn't: how much of its work it does twice.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { word } from '../words.js';
import { heat } from '../heat.js';
import { WHY, toneOf } from '../reject-reasons.js';
import useEscape from '../hooks/useEscape.js';
import { fmtDiff } from './cards/num.js';
import { Ring } from './cards/Crew.jsx';
import { Field, Steps, Turn, keep, num, th } from './machine/parts.jsx';
import Pools, { wentWrong } from './machine/Pools.jsx';
import Settings, { Slowed, slowed } from './machine/Settings.jsx';
import '../styles/machine.css';

const mb = (n) => (n >= 1000 ? (n / 1024).toFixed(1) + ' GB' : Math.round(n) + ' MB'), clock = (t) => new Date(t * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const EVERY = 6000, RING = 'min(88px,25vw)';

// ── one line over the last hour, or two, or over the whole day: one thing at a time, so there is one scale ─────────────────────────────────────────
function Chart({ d, came, tt }) {
  const [k, set] = useState('work'), [long, setLong] = useState(false), day = d.chart.day || [], whole = long && k === 'work' && day.length > 1, kinds = [['work', 'Hashrate', 'TH/s'], ['temp', 'Temperature', '°C'], ['fan', 'Fans', '%']], [, title, unit] = kinds.find((x) => x[0] === k), says = d.chart.says.map(([t, v]) => [t, v / 1e12]);
  const smooth = says.map(([t], i) => { const s = says.slice(Math.max(0, i - 2), i + 3); return [t, s.reduce((a, x) => a + x[1], 0) / s.length]; });
  const lines = (whole ? [{ name: 'the miner says', color: 'var(--warm)', at: day.map(([t, v]) => [t, v / 1e12]) }] : k === 'work' ? [{ name: 'Really arrives', color: 'var(--green)', at: (came || []).map(([t, v]) => [t, v / 1e12]) }, { name: 'the miner says', color: 'var(--warm)', at: smooth, thin: true }] : [{ name: title, color: k === 'temp' ? 'var(--warm)' : 'var(--cyan)', at: d.chart[k] }]).filter((l) => l.at.length > 1);
  const all = lines.flatMap((l) => l.at), t1 = Math.max(...all.map((p) => p[0])), t0 = Math.min(...all.map((p) => p[0])), most = Math.max(...all.map((p) => p[1]));
  const top = k === 'fan' ? 100 : k === 'temp' ? Math.max(80, Math.ceil(most / 10) * 10) : Math.max(1, Math.ceil(most / 10) * 10), low = k === 'temp' ? Math.min(40, Math.floor(Math.min(...all.map((p) => p[1])) / 10) * 10) : 0;
  const X = (t) => ((t - t0) / Math.max(1, t1 - t0)) * 300, Y = (v) => 104 - ((v - low) / (top - low)) * 98, way = (at) => at.map(([t, v], i) => (i ? 'L' : 'M') + X(t).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
  return (
    <section data-machine-chart={k}>
      <div className="pick" role="tablist">{kinds.map(([id, w]) => <button key={id} role="tab" aria-selected={id === k} className={id === k ? 'on' : ''} onClick={() => set(id)}>{tt(w)}</button>)}</div>
      {!lines.length ? <p style={{ marginTop: 0 }}>{tt('The line starts in a few minutes.')}</p> : <>
        <div className="graph" dir="ltr"><svg viewBox="0 0 300 108" preserveAspectRatio="none" role="img" aria-label={tt(title)}>
          {[0, 0.5, 1].map((q) => <path key={q} d={`M0 ${Y(low + (top - low) * q)}H300`} className="grid"/>)}
          <path d={`${way(lines[0].at)}L${X(lines[0].at[lines[0].at.length - 1][0])} 104L${X(lines[0].at[0][0])} 104Z`} fill={lines[0].color} opacity=".12"/>
          {lines.slice().reverse().map((l) => <path key={l.name} d={way(l.at)} className="line" stroke={l.color} strokeDasharray={l.thin ? '3 3' : undefined} strokeWidth={l.thin ? 1.3 : 2}/>)}
        </svg><span className="hi">{top} {unit}</span><span className="lo">{low}</span></div>
        <div className="when" dir="ltr"><span>{clock(t0)}</span><span>{clock((t0 + t1) / 2)}</span><span>{clock(t1)}</span></div>
        {k === 'work' && day.length > 1 && <div className="pick duo" role="tablist" data-machine-span={whole ? 'day' : 'hour'}>{[['1 hour', false], ['24 hours', true]].map(([w, x]) => <button key={w} role="tab" aria-selected={long === x} className={long === x ? 'on' : ''} onClick={() => setLong(x)}>{tt(w)}</button>)}</div>}
        {k === 'work' && <div className="leg">{lines.map((l) => <span key={l.name}><i style={{ background: l.color, height: l.thin ? 2 : 4, width: 14, verticalAlign: 3 }}/>{tt(l.name)}</span>)}</div>}
      </>}
    </section>
  );
}

function Overview({ d, more, go, to, tt }) {
  // (they stood there in red from the first one on, and 42 of 15,000 looked as if something were wrong)
  const part = 100 * d.shares.no / Math.max(1, d.shares.ok + d.shares.no), bad = part >= 1 && d.shares.no >= 20;
  const real = more && more.hour ? more.hour : d.real, seen = d.twice, pct = seen ? seen.pct : 0, best = pct >= 1 && d.limit ? Math.floor(d.limit / 5) * 5 : 0;
  return (<>
    <section data-machine-real="">
      <h4>{tt('Really arrives')}<span>{tt('last hour')}</span></h4>
      <div className="big">{real > 0 ? th(real) : '—'}<em>TH/s</em></div>
      {seen && <div className="bar"><i style={{ flex: 100 - pct }}/>{pct >= 1 && <i style={{ flex: pct }}/>}</div>}
      <div className="key"><span>{seen && pct >= 1 ? tt('new work') : ''}</span><span>{tt('the miner says')} {th(d.says)}</span></div>
      {d.should > 0 && <p data-machine-should="">{tt('At {m} MHz its chips can do {n} TH/s.').replace('{m}', num(d.mhz)).replace('{n}', th(d.should))}</p>}
      {!seen ? null : pct >= 1 ? <>
        <p><b>{tt('{p} % of its work is done twice.').replace('{p}', pct.toFixed(0))}</b> {tt('At this speed, each chip runs into the range of the next one. Slower, it finds just as much, with less power.')}</p>
        {best > 0 && <button className="go" onClick={() => go('set', { mhz: best })}>{tt('Set it to {n} MHz').replace('{n}', best)}</button>}
      </> : <p>{tt('None of its work is done twice.')}</p>}
    </section>
    <section><div className="rings" data-machine-rings="">
      <Ring v={d.mhz / d.maxMhz} big={num(d.mhz)} unit={d.target > d.mhz ? `/ ${num(d.target)} MHz` : 'MHz'} label={tt('Speed')} color="var(--green)" size={RING}/>
      <Ring v={d.volt.hi > d.volt.lo ? (d.volt.mv - d.volt.lo) / (d.volt.hi - d.volt.lo) : d.volt.mv / 15000} big={d.volt.mv ? (d.volt.mv / 1000).toFixed(2) : '—'} unit="V" label={tt('Voltage')} color="var(--green)" size={RING}/>
      <Ring v={d.temp.out / 90} big={`${Math.round(d.temp.out)}°`} unit="C" label={tt('Temperature')} color={heat(d.temp.out, { amber: d.temp.warn, red: d.temp.danger })} size={RING}/>
      <Ring v={d.fan.pct / 100} big={`${d.fan.pct}%`} unit={d.fan.rpm ? `${num(d.fan.rpm)} rpm` : ''} label={tt('Fans')} color="var(--cyan)" size={RING}/>
      <Ring v={d.chips.of ? d.chips.n / d.chips.of : 0} big={num(d.chips.n)} unit={d.chips.kind} label={tt('Chips')} color={d.chips.n < d.chips.of ? 'var(--warm)' : 'var(--green)'} size={RING}/>
      <Ring v={d.watts / 1200 / Math.max(1, d.boards)} big={d.watts ? (d.guessed ? '≈' : '') + num(d.watts) : '—'} unit={tt('watts')} label={tt('Power')} color="var(--amber)" size={RING}/>
    </div>{slowed(d) && <button type="button" className="hint" data-machine-slowed="" onClick={() => to('Settings')}><Slowed d={d} tt={tt}/> ›</button>}</section>
    <Chart d={d} came={more && more.arrived} tt={tt}/>
    <section>
      <h4>{tt('Shares')}</h4>
      <div className="three"><div><b>{num(d.shares.ok)}</b><small>{tt('accepted')}</small></div><div data-machine-no={bad ? 'bad' : ''}><b style={{ color: bad ? 'var(--red)' : undefined }}>{num(d.shares.no)}</b><small>{tt('rejected')}{d.shares.no > 0 && <> · <bdi>{part < 0.1 ? '<0.1' : part.toFixed(1)}%</bdi></>}</small></div><div><b style={{ color: 'var(--amber)' }}>{fmtDiff(d.best)}</b><small>{tt('best share')}</small></div></div>
      {d.bestNow > 0 && d.bestNow < d.best && <div className="kv" style={{ marginTop: '.6rem' }} data-machine-best-now=""><span>{tt('Best since its start')}</span><b>{fmtDiff(d.bestNow)}</b></div>}
      {more && more.refused && more.refused.of.length > 0 && <div className="why" data-machine-refused=""><h4>{tt('Why they were rejected')}{more.refused.all ? null : <span>{back(more, tt)}</span>}</h4>
        {more.refused.of.map((r) => <div key={r.why}><p><b style={{ color: toneOf(r.why) }}>{r.why ? tt(r.why) : tt('no reason given')}</b><span>{num(r.n)}</span></p>{WHY[r.why] && <small>{tt(WHY[r.why])}</small>}</div>)}</div>}
    </section>
    <section>
      <h4>{tt('Pools')}</h4>
      {d.pools.map((p, i) => <div className="pool" key={i}><div><b>{p.name}{p.backup ? `, ${tt('backup')}` : ''}</b><span style={{ color: p.used ? 'var(--green)' : p.alive ? 'var(--text-3)' : 'var(--red)' }}>{p.used ? '● ' + tt('in use') : p.alive ? '○ ' + tt('ready') : '○ ' + tt('no answer')}</span></div><small><span>{p.what}</span><span>{p.diff ? `${tt('Difficulty')} ${num(p.diff)}` : ''}</span></small></div>)}
      <button className="go q" data-machine-to-pools="" onClick={() => to('Pools')}>{tt('Change the pools')}</button>
    </section>
  </>);
}

const TONES = { good: 'var(--green)', less: 'var(--warm, #ff8b3d)', none: 'var(--red)' };
const SAID = { mining: ['mining', 'var(--green)'], starting: ['starting', 'var(--warm)'], fault: ['has a fault', 'var(--red)'], off: ['switched off', 'var(--text-3)'], empty: ['empty', 'var(--text-3)'] };
const back = (more, tt) => (more.hours > 1 ? tt('last {n} hours').replace('{n}', more.hours) : tt('last hour'));      // LoneStrike Cash has them only since its last start
const mean = (l) => (l && l.length ? l.reduce((a, x) => a + x, 0) / l.length : 0);
// One square for each chip, with its number inside. What it finds: from the shares of six hours, as its part of what really arrives; when
// they can't be told apart (two boards, another chip), as a newer TNA-OS counts it itself. And its temperature, if it can tell it at all.
// "For the boards does the chips change colors for the state?" Orange: less than half of what the others find in six hours, which
// chance alone hardly ever does. Red: next to nothing in the last two, so a chip that stops is seen soon and not only tomorrow
function Chips({ at, d, more, tt }) {
  const found = d.boards === 1 && more ? more.chips : null, does = found || at.own, [view, setView] = useState('work'), [one, setOne] = useState(null), box = useRef(null);
  if (!does && !at.heat) return more && more.soon ? <section data-machine-soon=""><h4>{at.chips} × {at.chip}</h4><p style={{ marginTop: 0 }}>{tt('What each chip finds is shown here once about 600 shares have come in. That takes half an hour.')}</p></section> : null;
  const hot = !!at.heat && (view === 'heat' || !does), avg = mean(does), late = found ? more.late : null, avgLate = mean(late), real = (more && more.hour) || d.real, gh = found ? found.map((x) => x / avg / found.length * real / 1e9) : does, big = mean(gh) >= 1000;
  const tone = (i) => (hot ? (at.heat[i] >= 100 ? 'none' : at.heat[i] >= 85 ? 'less' : 'good') : (found ? found[i] < avg * 0.1 || (avgLate >= 15 && late[i] < avgLate * 0.1) : at.quiet && at.quiet[i] >= 300) ? 'none' : does[i] < avg * 0.5 ? 'less' : 'good');
  const say = (x) => (big ? (x / 1000).toFixed(1) : String(Math.round(x))), unit = big ? 'TH/s' : 'GH/s', tones = (hot ? at.heat : gh).map((x, i) => tone(i)), many = (k) => tones.filter((x) => x === k).length;
  const go = (e) => { const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 10, ArrowUp: -10 }[e.key], to = by && keep((one ?? 0) + by, 0, tones.length - 1); if (!by) return; e.preventDefault(); setOne(to); box.current.querySelectorAll('button')[to].focus(); };
  const kv = (k, v) => <div className="kv"><span>{tt(k)}</span><b>{v}</b></div>, last = found && more.last ? more.last[one] : 0;
  return (
    <section data-machine-chips={tones.length}>
      {at.heat && does && <div className="pick duo" role="tablist">{[['work', 'Hashrate'], ['heat', 'Temperature']].map(([k, w]) => <button key={k} role="tab" aria-selected={hot === (k === 'heat')} className={hot === (k === 'heat') ? 'on' : ''} onClick={() => setView(k)}>{tt(w)}</button>)}</div>}
      <h4>{tones.length} × {at.chip}, {hot ? '°C' : unit}<span>{hot ? '' : found ? back(more, tt) : tt('last minute')}</span></h4>
      <div className="chips" ref={box} onKeyDown={go}>{tones.flatMap((k, i) => { const x = hot ? at.heat[i] : gh[i], c = <button key={i} type="button" data-chip={k} className={i === one ? 'at' : ''} tabIndex={i === (one ?? 0) ? 0 : -1} aria-pressed={i === one} aria-label={`${tt('Chip {n}').replace('{n}', i + 1)}: ${hot ? `${x} °C` : `${say(x)} ${unit}`}`} style={{ '--c': TONES[k], '--o': k !== 'good' ? '40%' : hot ? '30%' : `${Math.round(18 + keep((does[i] / avg - 0.5) * 24, 0, 24))}%` }} onClick={() => setOne(i === one ? null : i)}>{hot ? x : say(x)}</button>; return i % 10 ? [c] : [<u key={'r' + i}>{i + 1}</u>, c]; })}</div>
      <div className="leg">{(hot ? [['good', '< 85°'], ['less', '≥ 85°'], ['none', '≥ 100°']] : [['good', tt('work as they should')], ['less', tt('find less')], ['none', tt('find nothing')]]).map(([k, w]) => <span key={k} style={many(k) ? undefined : { opacity: .5 }}><i style={{ background: TONES[k] }}/>{w}: {many(k)}</span>)}</div>
      {one !== null && one < tones.length ? <div className="one" data-machine-one={one + 1}>
        <h4>{tt('Chip {n}').replace('{n}', one + 1)}</h4>
        {does && kv('Hashrate', `${say(gh[one])} ${unit}`)}{does && kv('Average', `${say(mean(gh))} ${unit}`)}{found && kv('Shares', num(found[one]))}{last > 0 && kv('Last share', clock(last))}{at.heat && kv('Temperature', `${at.heat[one]} °C`)}
        {!at.heat && <p>{tt('This kind of chip can’t tell its own temperature or voltage.')}</p>}
      </div> : <p>{does && !hot ? tt(found ? 'Counted from the shares that each chip has sent to your pool, not from what the miner says.' : 'As the miner counts it itself.') + ' ' + tt('A third more or less is just luck.') + ' ' : ''}{tt('Tap a chip for more.')}</p>}
    </section>
  );
}

// "Freq override" on its own page: this board at another speed than the others
function Apart({ at, d, go, tt }) {
  const [on, setOn] = useState(at.apart.on), [mhz, setMhz] = useState(at.apart.mhz || at.mhz || d.target), other = on && (!at.apart.on || mhz !== at.apart.mhz);
  return <><Turn label={tt('A speed of its own')} note={on ? '' : tt('otherwise it runs like all boards')} on={on} set={(x) => { setOn(x); if (!x && at.apart.on) go('apart', { board: at.id, on: false }); }}/>
    {on && <Steps label={tt('Speed')} value={mhz} set={setMhz} lo={100} hi={d.maxMhz} step={5} unit="MHz"/>}{other && <button className="go" onClick={() => go('apart', { board: at.id, on: true, mhz })}>{tt('Apply')}</button>}</>;
}
function Board({ d, more, go, tt }) {
  const [pick, setPick] = useState(null), at = d.slots.find((s) => s.id === pick) || d.slots.find((s) => s.chips > 0) || d.slots[0]; if (!at) return <section><p style={{ marginTop: 0 }}>{tt('It shows no boards.')}</p></section>;
  const name = (s) => s.name || `${tt('Slot')} ${s.id + 1}`, [said, tone] = SAID[at.state];
  return (<>
    <div className="slots" role="tablist">{d.slots.map((s) => <button key={s.id} role="tab" aria-selected={s === at} className={(s.chips > 0 ? 'on' : '') + (s === at ? ' at' : '')} style={{ '--c': SAID[s.state][1] }} onClick={() => setPick(s.id)}><small>{name(s)}</small><b>{s.state === 'mining' ? th(s.th) + ' TH/s' : tt(SAID[s.state][0])}</b></button>)}</div>
    <section>
      <h4>{tt('Board')} {name(at)}<span style={{ color: tone }}>● {tt(said)}</span></h4>
      {at.chips > 0 ? <div className="air"><span><b style={{ color: 'var(--mild)' }}>{at.in.toFixed(0)}°</b><small>{tt('cool side')}</small></span><s/><span style={{ textAlign: 'end' }}><b style={{ color: heat(at.out, { amber: d.temp.warn, red: d.temp.danger }) }}>{at.out.toFixed(0)}°</b><small>{tt('hot side')}</small></span></div> : <p style={{ marginTop: 0 }}>{tt('No board is plugged in here.')}</p>}
    </section>
    {at.chips > 0 && <Chips key={at.id} at={at} d={d} more={more} tt={tt}/>}
    {(at.chips > 0 || !at.on) && <section>
      {at.chips > 0 && <><div className="kv"><span>{tt('Chips')}</span><b>{at.chips} × {at.chip}</b></div><div className="kv"><span>{tt('Speed')}</span><b>{at.mhz} MHz</b></div><div className="kv"><span>{tt('Voltage')}</span><b>{d.volt.fixed ? tt('set by your power supply') : (d.volt.mv / 1000).toFixed(2) + ' V'}</b></div>{at.hits > 0 && <div className="kv"><span>{tt('Nonces in 30 seconds')}</span><b>{num(at.hits)}</b></div>}</>}
      <Turn label={tt('This board mines')} on={at.on} set={(on) => go('enable', { board: at.id, on }, on ? '' : tt('Switch this board off?'))}/>
      {at.chips > 0 && <Apart key={at.id + '-' + at.apart.on + at.apart.mhz} at={at} d={d} go={go} tt={tt}/>}
      <button className="go q" onClick={() => go('board', { board: at.id }, tt('Restart this board?'))}>{tt('Restart this board')}</button>
    </section>}
  </>);
}

// its name in the network. It answers to a new one after a restart
function Name({ now, go, tt }) {
  const [v, setV] = useState(null), fine = v !== null && /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/i.test(v.trim());
  if (v === null) return <div className="kv"><span>{tt('Name')}</span><b>{now || '—'} <button type="button" className="chg" onClick={() => setV(now)}>{tt('Change')}</button></b></div>;
  return <form onSubmit={async (e) => { e.preventDefault(); if (fine && await go('set', { name: v.trim() })) setV(null); }}><Field label={tt('Name')} note={tt('Letters, digits and hyphens. It takes the new name when the whole miner restarts.')} wrong={v.trim() && !fine ? tt('Only letters, digits and hyphens.') : ''} value={v} set={(t) => setV(t.slice(0, 32))} name="hostname"/>
    <div className="two"><button type="button" className="go q" onClick={() => setV(null)}>{tt('Cancel')}</button><button type="submit" className="go" disabled={!fine || v.trim() === now}>{tt('Save')}</button></div></form>;
}
function System({ d, go, tt }) {
  const s = d.sys, kv = (k, v) => v && <div className="kv"><span>{tt(k)}</span><b>{v}</b></div>, up = Math.floor(d.up / 60), days = Math.floor(up / 1440), ago = [days && `${days} d`, `${Math.floor(up / 60) % 24} h`, !days && `${up % 60} min`].filter(Boolean).join(' ');
  return (<>
    <section>
      <h4>{tt('Restart')}</h4>
      <div className="two"><button className="go q" onClick={() => go('restart')}>{tt('Only the mining')}<small>30 s</small></button><button className="go q" onClick={() => go('reboot', {}, tt('Restart the whole miner?'))}>{tt('The whole miner')}<small>2–4 min</small></button></div>
      {d.power && (/idle|off/i.test(d.power) ? <button className="go" onClick={() => go('on')}>{tt('Start mining')}</button> : <><button className="go r" onClick={() => go('off', {}, tt('Stop mining until you start it again?'))}>{tt('Stop mining')}</button><p>{tt('Its fans go on until it is cool. Its page and this one stay up.')}</p></>)}
    </section>
    <section>
      <h4>{tt('Network')}</h4>
      <Name now={s.name} go={go} tt={tt}/>
      {kv('Address', s.ip)}{kv('Connection', s.cable ? tt('cable') : 'Wi-Fi')}{kv('MAC address', s.mac)}{s.down != null && kv('Right now', `↓ ${Math.round(s.down)} · ↑ ${Math.round(s.up || 0)} kbps`)}{s.got != null && kv('Received, sent', `${mb(s.got)} · ${mb(s.sent || 0)}`)}
      <p>{tt('Your router gives it this address. To keep it the same, reserve it there for the MAC address.')}</p>
    </section>
    <section>
      <h4>{tt('Inside')}</h4>
      {kv('Firmware', 'TNA-OS ' + d.version)}{kv('Control board', s.cpuMhz && `${s.cpuMhz} MHz${s.cpuTemp ? ` · ${Math.round(s.cpuTemp)}°` : ''}`)}{kv('Load', s.load != null && [s.load, ...(s.loads || [])].filter((x) => x != null).join(' · '))}{kv('Memory', s.ram[1] && `${s.ram[0]} / ${s.ram[1]} MB`)}{kv('Running for', d.up > 0 && ago)}
    </section>
    {d.log.length > 0 && <section>
      <h4>{tt('What it writes down')}</h4>
      <pre>{d.log.join('\n')}</pre>
    </section>}
    <a className="go q" style={{ textAlign: 'center', textDecoration: 'none' }} href={d.url} target="_blank" rel="noopener noreferrer">{tt('Open its own page')} ↗</a>
  </>);
}

// the pool asks the miner; a preview puts its own three in here
const POOL = (name) => { const at = `/api/miners/machine/${encodeURIComponent(name)}`, get = (u, o) => fetch(u, o).then((r) => r.json()); return {
  look: () => get(at, { cache: 'no-store' }), shares: (d) => get(`${at}/shares?chip=${encodeURIComponent((d.slots.find((s) => s.chips > 0) || {}).chip || '')}&chips=${(d.slots.find((s) => s.chips > 0) || {}).chips || 0}&up=${d.run || 0}`, { cache: 'no-store' }),
  pools: () => get(`${at}/pools`, { cache: 'no-store' }),
  tell: (what, v) => get(at, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...v, what }) }) }; };
const TABS = [['Overview', Overview], ['Board', Board], ['Pools', Pools], ['Settings', Settings], ['System', System]], FIRST = (t) => Math.max(0, TABS.findIndex(([x]) => x === t));
const WRONG = { other: 'This page is only for an Antminer S19 XP with TNA-OS.', unknown: 'Its firmware doesn’t know this command.', order: 'The three temperatures have to rise from one to the next.', not_taken: 'The miner did not take it. Nothing has changed.' };

export default function MachinePage({ worker, title, onClose, tt = word, pool = null, first = 'Overview', here = null }) {
  const name = worker.name, [tab, setTab] = useState(() => FIRST(first)), [d, setD] = useState(null), [more, setMore] = useState(null), [lost, setLost] = useState(null), [note, setNote] = useState(null), ask = useRef(null), away = useRef(0), top = useRef(null), Page = TABS[tab][1];
  if (!ask.current) ask.current = pool || POOL(name);
  useEscape(onClose);
  const look = useCallback(async () => { try { const r = await ask.current.look(); if (r.ok) { setD(r.page); setLost(null); return r.page; } setLost(r.error || 'silent'); } catch { setLost('silent'); } return null; }, []);
  useEffect(() => {
    let on = true, t = 0, n = 0;
    const beat = async () => { if (document.visibilityState !== 'hidden') { const p = await look(); if (on && p && n++ % 20 === 0) ask.current.shares(p).then((r) => { if (on && r.ok) setMore(r); }).catch(() => {}); } if (on) t = setTimeout(beat, EVERY); };
    beat(); return () => { on = false; clearTimeout(t); };
  }, [look]);
  useEffect(() => { if (!note) return undefined; const t = setTimeout(() => setNote(null), note.text.length > 30 ? 9000 : 4200); return () => clearTimeout(t); }, [note]);
  const go = async (what, v = {}, sure = '') => {
    if (sure && !window.confirm(sure)) return false; setNote({ text: tt('Sending…') });
    let r = {}; try { r = await ask.current.tell(what, v); } catch { r = { ok: false }; }
    // the whole miner: it first waits until its board is below 50° (its API.md: 'rebootCooldown', two minutes at most). Gavin, after two: "I dont think the command restarted it!"
    if (r.ok && /^re|^pools/.test(what)) away.current = Date.now() + (what === 'restart' ? 2 : 6) * 60e3;
    const sent = what !== 'reboot' ? '✓ Sent' : r.how === 'restart' ? 'Its TNA-OS can only restart the mining. It does that now.' : 'It cools down first, then it restarts. That takes up to 4 minutes.';
    setNote(r.ok ? { ok: true, text: what === 'ping' ? tt('It answers in {n} ms.').replace('{n}', r.ms) : r.said || tt(sent) } : { bad: true, text: tt((what === 'pools' && wentWrong(r.error)) || WRONG[r.error] || (what === 'ping' ? 'No answer from the pool.' : 'Did not work. Try again.')) });
    if (r.ok && what !== 'ping') setTimeout(look, 1500); return r.ok ? r : false;
  };
  const turn = (t) => { setTab(FIRST(t)); if (top.current) top.current.scrollTop = 0; };
  const gone = !!lost && Date.now() < away.current, again = tt('restarting…');      // it was told to
  return (
    <div className="ls-mp" data-machine={name} ref={top}><div>
      <header>
        <div className="hd"><i style={lost ? { background: `var(--${gone ? 'amber' : 'red'})`, boxShadow: `0 0 7px var(--${gone ? 'amber' : 'red'})` } : undefined}/><div><b>{title}</b><small>{d ? `${d.model} · ${tt(d.boards === 1 ? '{n} board' : '{n} boards').replace('{n}', d.boards)}` : ' '}</small></div><button onClick={onClose} aria-label={tt('Close')}>✕</button></div>
        <nav>{TABS.map(([t], i) => <button key={t} className={i === tab ? 'on' : ''} aria-current={i === tab ? 'page' : undefined} onClick={() => turn(t)}>{tt(t)}</button>)}</nav>
      </header>
      {lost && (gone ? <section role="status">{again[0].toUpperCase() + again.slice(1)}</section> : <section className="lost" role="alert">{tt(WRONG[lost] || 'It doesn’t answer right now. Trying again…')}</section>)}
      {d ? <Page d={d} more={more} go={go} say={setNote} look={look} to={turn} ask={ask.current} here={here} tt={tt}/> : !lost && <section><p style={{ marginTop: 0 }}>{tt('Asking the miner…')}</p></section>}
      {note && <div className={'note' + (note.bad ? ' bad' : note.ok ? ' ok' : '')} role="status">{note.text}</div>}
    </div></div>
  );
}
