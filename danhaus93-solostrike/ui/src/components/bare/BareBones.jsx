// BareBones (3.9.71): the page LoneStrike Cash had until 1.4.82, as a theme. u/DarkRoastJedi on r/Bitcoincash: "Is there a
// way to get the old UI? I just want a simple mining pool." Gavin: "Can we add it to themes and call it BareBones?", "I dont
// need it on BTC. Also it had all the settings on the main screen. Didnt have an options menu if I recall."
//
// So it is one plain page with the old page's parts in their order, and every setting of the pool right on it. New are the
// small gear, which opens the same Settings as in the other themes (one has to be able to leave), and that a tap on a
// miner's name opens its window. The numbers are those the other themes show, in the dashboard's language. "Live best
// rebuild" is gone: what it switched on is always on by now (api/src/cash/engine-config.js, ensureLogShares).
import React, { useEffect, useRef, useState } from 'react';
import { explorerBlockUrl } from '../../coin.js';
import { blockFeedRows } from '../../blockIssues.js';
import { lsCopyOrShow } from '../../clipboard.js';
import { useCashPool, twoAddresses, shortAddress } from '../../hooks/useCashPool.js';
import { WHY } from '../../reject-reasons.js';
import { stateWord } from '../../trouble.js';
import { fmtOdds, isValidBchAddress } from '../../utils.js';
import { said } from '../../words.js';
import { fmtAgoShort, fmtDurationMs, fmtFiat, fmtHr, fmtNum, ltr, parts } from '../cards/num.js';
import { fleetPower, windowsOf } from '../cards/stats.js';
import FitLine from '../FitLine.jsx';
import LastShare from '../LastShare.jsx';
import NumberField from '../NumberField.jsx';
import { addresses, closeness, diffSays, effort, effortSays, effortTone, electricity, nodeSays, onFor, shortHash, sparkPoints } from './bare.js';
import './bare.css';

// Where donations go, if anybody likes to (Gavin's own, since 3.9.71: a fresh one only for them)
export const DONATE = 'qrnn5cc0fs7t3chwtgp7vnchxuafk2ad2vmu9aetpt';
const PAGE = 25, ROUND = 2 * Math.PI * 100;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0), fmtDiff = (v) => ltr(diffSays(v));
// a sentence around one thing that looks different: "network needs {d} to mine a block"
const around = (s, key) => { const i = s.indexOf(key); return i < 0 ? [`${s} `, ''] : [s.slice(0, i), s.slice(i + key.length)]; };
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });

const Gear = () => <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3.3"/><circle cx="12" cy="12" r="6.6"/>{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <path key={i} d="M12 2.6v3" transform={`rotate(${i * 45} 12 12)`}/>)}</svg>;
const Say = ({ m, className = '' }) => (m ? <div className={`bb-say ${m.ok === undefined ? '' : m.ok ? 'ok' : 'bad'} ${className}`} role="status">{m.text}</div> : null);

// What can't be taken back asks once: the first tap turns the button into a question for two and a half seconds
function Sure({ onYes, ask, className = '', children, ...rest }) {
  const [armed, arm] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { if (!armed) return undefined; const t = setTimeout(() => arm(false), 2500); return () => clearTimeout(t); }, [armed]);
  const tap = async () => { if (!armed) { arm(true); return; } arm(false); setBusy(true); try { await onYes(); } finally { setBusy(false); } };
  return <button type="button" {...rest} disabled={busy} className={`${className}${armed ? ' ask' : ''}`} onClick={tap}>{busy ? '…' : armed ? ask : children}</button>;
}

// A line of a panel: what it is, what it says, and a button that copies it
function Line({ k, v, copy, mark, tt }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return undefined; const t = setTimeout(() => setDone(false), 1200); return () => clearTimeout(t); }, [done]);
  return <div className="bb-row"><div className="k">{k}</div><div className="v" dir="auto">{v}</div>{copy && <button type="button" className="bb-btn" data-copy={mark} onClick={() => { if (lsCopyOrShow(copy)) setDone(true); }}>{done ? tt('Copied') : tt('Copy')}</button>}</div>;
}

// What a column holds: one line that gets smaller where a language, or a phone's letters for it, need more room
const Heads = ({ of }) => <div className="h">{of.map((x, i) => <div key={i} className={i ? 'e' : undefined}>{x && <FitLine least={0.7}>{x}</FitLine>}</div>)}</div>;

const Tile = ({ k, v, unit, more, tone = '' }) => <div className="bb-tile"><div className="k">{k}</div><div className={`v ${tone}`}><bdi dir="ltr">{v}{unit && <small>{unit}</small>}</bdi></div><div className="m">{more}</div></div>;

// Electricity: folded, as it was. kwhPrice: what a kWh costs, for every theme; rigWatts: what the rigs draw, where nobody
// measures it. Both go to the API a moment after the last key, and what was typed counts here at once
function Electricity({ kwhPrice, rigWatts, measured, days, currency, save, tt }) {
  const [open, setOpen] = useState(false), [put, setPut] = useState({}), [bad, setBad] = useState(false), late = useRef({ t: 0, v: {} });
  const rate = put.kwhPrice !== undefined ? put.kwhPrice : kwhPrice, typed = put.rigWatts !== undefined ? put.rigWatts : rigWatts;
  const e = electricity({ price: rate, typed, measured, days }), money = (v) => (v > 0 ? fmtFiat(v, currency, { whole: v >= 100 }) : '—'), [c0, c1] = around(tt('Average cost of the power to find one block: {m}'), '{m}');
  const send = useRef(null); send.current = () => { const v = late.current.v; clearTimeout(late.current.t); late.current = { t: 0, v: {} }; if (Object.keys(v).length) save(v).then(() => setBad(false), () => setBad(true)); };
  const set = (v) => { setPut((p) => ({ ...p, ...v })); clearTimeout(late.current.t); late.current = { v: { ...late.current.v, ...v }, t: setTimeout(() => send.current(), 600) }; };
  useEffect(() => () => send.current(), []);
  return (
    <>
      <button type="button" className="bb-sec" aria-expanded={open} data-part="power" onClick={() => setOpen(!open)}>{tt('Electricity')}<i aria-hidden="true">▾</i></button>
      {open && <div>
        <div className="bb-fields">
          <label className="bb-field up">{tt('Price per kWh')}<NumberField className="bb-in" decimal none={0} value={num(rate)} data-field="rate" onValue={(n) => set({ kwhPrice: n || null })} fit={(n) => Math.min(1000, Math.max(0, n))}/></label>
          <label className="bb-field up">{tt('Rig power (W)')}<NumberField className="bb-in" none={0} value={num(typed)} data-field="watts" placeholder={measured > 0 ? String(Math.round(measured)) : ''} onValue={(n) => set({ rigWatts: n || null })} fit={(n) => Math.min(1e7, Math.max(0, n))}/></label>
        </div>
        {!(num(typed) > 0) && measured > 0 && <div className="bb-say" style={{ marginTop: 6 }}>{tt('Left empty, it takes what your miners report.')}</div>}
        {bad && <Say m={{ ok: false, text: tt('Could not save') }}/>}
        <div className="bb-three">{[['a day', e.day], ['a week', e.week], ['a month', e.month]].map(([w, v]) => <div key={w}><b><bdi>{money(v)}</bdi></b><span>{tt(w)}</span></div>)}</div>
        <div className="bb-hint bb-cost">{e.block > 0 ? <>{c0}<b className="a"><bdi>{money(e.block)}</bdi></b>{c1}</> : tt('Enter your price and your rigs’ watts above.')}</div>
      </div>}
    </>
  );
}

// Where the pool's blocks go
function Payout({ saved, elsewhere, sv2Other, save, tt }) {
  const [typed, setTyped] = useState(null), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false);
  const go = async () => {
    const a = (typed === null ? saved : typed).trim();
    if (!isValidBchAddress(a)) { setMsg({ ok: false, text: tt('Invalid BCH address') }); return; }
    setBusy(true); setMsg(null);
    try { await save({ payoutAddress: a, everywhere: true }); setTyped(null); setMsg({ ok: true, text: tt('Saved. The pool restarts with it (about 5 seconds); miners reconnect on their own.') }); }
    catch (e) { setMsg({ ok: false, text: said(e.message) || tt('Could not save') }); }
    finally { setBusy(false); }
  };
  return (
    <div className="bb-panel"><div className="bb-row" style={{ flexWrap: 'wrap', gap: 9 }}>
      <input className="bb-in addr" style={{ flex: '1 1 200px', width: 'auto' }} value={typed === null ? saved : typed} onChange={(e) => { setTyped(e.target.value); setMsg(null); }} onKeyDown={(e) => { if (e.key === 'Enter') go(); }}
        aria-label={tt('Payout address')} data-field="address" dir="ltr" inputMode="text" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} placeholder="bitcoincash:q…"/>
      <button type="button" className="bb-btn big" data-save="address" disabled={busy} onClick={go}>{busy ? tt('SAVING…') : tt('Save')}</button>
      <div style={{ flexBasis: '100%', minHeight: 14 }}>
        <Say m={msg}/>
        {(typed !== null || (msg && msg.ok)) && <div className="bb-say" style={{ marginTop: 4 }}>{tt('A found block pays the address in the username of the miner that found it. If you change this one, change it in your miners, too.')}</div>}
        {sv2Other && <div className="bb-say warn" data-pays-two="" style={{ marginTop: 4 }}>⚠ {tt('Your SV2 pool still pays another address: {a}. Save, and it pays this one, too.').replace('{a}', () => sv2Other)}</div>}
        {elsewhere.length > 0 && <div className="bb-say warn" data-elsewhere={elsewhere.length} style={{ marginTop: 4 }}>⚠ {tt('These miners pay another address: {names}').replace('{names}', () => elsewhere.slice(0, 6).join(', ') + (elsewhere.length > 6 ? '…' : ''))}</div>}
      </div>
    </div></div>
  );
}

// The Stratum V2 pool, and the V1 pool's range of difficulty: both save with the engine (useCashPool.js)
function PoolSettings({ host, ports, crew, main, tt }) {
  const p = useCashPool(tt, main), on = p.on && !p.down, url = p.url(host, ports.sv2);
  const words = p.down ? p.noEngine : p.sv2 == null ? tt('Loading…') : !on ? tt('Off: save a payout address to turn it on') : crew.n ? `${tt('On')} · ${tt('Miners online')}: ${crew.n} · ${fmtHr(crew.hr)}` : `${tt('On')} · ${tt('no miner on it yet')}`;
  const field = (k, label, ph, mode) => <label key={k} className="bb-field" style={{ flex: '1 1 30%' }}>{label}<input className="bb-in" type="text" inputMode={mode} value={p.form[k]} placeholder={ph} data-field={k} dir="ltr" onChange={p.setField(k)}/></label>;
  return (
    <>
      <h2 className="bb-sec" data-part="sv2"><span>Stratum V2</span><small>{tt('self-hosted · encrypted')}</small></h2>
      <div className="bb-panel">
        <div className="bb-row"><div className="k">{tt('Status')}</div><div className="v words" data-sv2={on ? 'on' : 'off'}>{words}</div><i className={`bb-dot${on ? ' on' : ''}`} style={{ '--is': p.down ? 'var(--bb-red)' : on ? '#10B981' : 'var(--bb-dim)', marginInlineEnd: 8 }}/></div>
        <Line k={tt('SV2 URL')} v={url || '—'} copy={url} mark="sv2url" tt={tt}/>
        <Line k={tt('Pool key')} v={(on && p.sv2.authorityPub) || '—'} copy={on ? p.sv2.authorityPub : ''} mark="sv2key" tt={tt}/>
      </div>
      <div className="bb-fields" style={{ marginTop: 10 }}>
        {[['spm', tt('Shares per minute'), '18', 'decimal'], ['xn', tt('Extranonce2 bytes'), '16', 'numeric'], ['ttl', tt('Idle worker timeout (min)'), '', 'numeric']].map((f) => field(...f))}
      </div>
      <div className="bb-say" style={{ marginTop: 8 }}>{tt('What you save here counts within seconds: the SV2 pool starts again with it, and your miners reconnect on their own.')}</div>
      {p.pending.length > 0 && <div className="bb-note">{p.pending.join(' ')} {tt('It counts within seconds.')}</div>}
      <div className="bb-fields" style={{ marginTop: 10 }}>
        <label className="bb-field" style={{ flex: '1 1 220px' }}>{tt('Payout address')}<input className="bb-in addr" value={p.form.address} data-field="sv2address" dir="ltr" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} placeholder="bitcoincash:q…" onChange={p.setField('address')}/></label>
        <button type="button" className="bb-btn big" data-save="sv2" disabled={p.sv2Busy} onClick={p.saveSv2}>{p.sv2Busy ? tt('SAVING…') : tt('Save')}</button>
        {on && <><button type="button" className="bb-btn big" onClick={() => p.downloadLog(false)}>{tt('Download log')}</button><button type="button" className="bb-link" onClick={() => p.downloadLog(true)}>{tt('raw')}</button></>}
      </div>
      {p.other && <div className="bb-say warn" data-pays-two="" style={{ marginTop: 8 }}>⚠ {tt('The Stratum card and your V1 pool have another address: {a}. Save, and this one counts for both pools.').replace('{a}', () => p.other)}</div>}
      <Say m={p.sv2Msg}/>{p.logMsg && <Say m={{ ok: false, text: p.logMsg }}/>}
      <p className="bb-hint">{tt('The same payout address as above. Saving it turns SV2 on; its pool key is made the first time. To turn SV2 off, empty the field and save.')}</p>

      <h2 className="bb-sec" data-part="difficulty"><span>{tt('Pool difficulty')} · SV1</span></h2>
      <div className="bb-fields">
        {[['min', tt('Min'), 1], ['start', tt('Start'), 1], ['max', tt('Max (0 = none)'), 0]].map(([k, label, least]) => <label key={k} className="bb-field up">{label}<input className="bb-in" type="number" inputMode="numeric" min={least} value={p.diff[k]} data-field={k} dir="ltr" onChange={(e) => p.setDiff({ ...p.diff, [k]: e.target.value })}/></label>)}
        <button type="button" className="bb-btn big" data-save="difficulty" disabled={p.diffBusy} onClick={p.saveDiff}>{p.diffBusy ? tt('SAVING…') : tt('Save')}</button>
      </div>
      <Say m={p.diffMsg}/>
      <p className="bb-hint">{tt('Where vardiff starts each miner, and the range it keeps it in. Saving restarts the pool (about 5 seconds); miners reconnect on their own.')}</p>
    </>
  );
}

// One miner of the list. Its name opens its window; a tap on its refused shares says why they were
function Miner({ w, name, on, up, onOpen, tt }) {
  const [why, setWhy] = useState(false), e = w.shareEvents || {}, bad = num(e.rejected) + num(e.stale), line = on ? sparkPoints(w) : null, hour = num(w.hashrate1h);
  const reasons = Object.entries(e.rejectReasons || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  return (
    <div className="r" data-miner={w.name}>
      <div>
        <div className="n">
          {!on && <span className="off" aria-hidden="true">●</span>}<button type="button" className="who" title={name} onClick={() => onOpen(w)}>{name}</button>
          {w.protocol === 'sv2' && <span className="tag">SV2</span>}
        </div>
        <small><bdi dir="ltr"><span className="ok">✓ {fmtNum(num(e.accepted))}</span> {bad > 0 ? <button type="button" className="no" aria-expanded={why} onClick={() => setWhy(!why)}>✕ {fmtNum(bad)}</button> : <span className="ok">✕ 0</span>}</bdi></small>
        {up && <small className="up">{tt('up {n}').replace('{n}', up)}</small>}
      </div>
      <div className="e a">{line && <svg width="46" height="19" viewBox="0 0 46 19" aria-hidden="true"><polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>}{on ? <bdi>{fmtHr(num(w.hashrate))}</bdi> : <span className="off">{tt('offline')}</span>}{on && hour > 0 && <small><bdi>1h {fmtHr(hour)}</bdi></small>}</div>
      <div className="e g"><bdi>{num(w.bestshare) > 0 ? fmtDiff(w.bestshare) : '—'}</bdi></div>
      <div className="e mut"><LastShare w={w}/></div>
      <div className="does">
        <Sure className="bb-small" ask="?" data-reset={w.name} aria-label={tt('Reset best')} title={tt('Reset best')} onYes={() => post('/api/reset-best-diff', { worker: w.name })}>⟲</Sure>
        {!on && <Sure className="bb-small x" ask="?" data-remove={w.name} aria-label={tt('Remove from the list')} title={tt('Remove from the list')} onYes={() => post(`/api/miners/remove/${encodeURIComponent(w.name)}`)}>✕</Sure>}
      </div>
      {why && <p className="why">{reasons.length ? reasons.map(([r, n]) => <span key={r} style={{ display: 'block' }}><b>{tt(r)} {fmtNum(n)}</b>{WHY[r] ? `: ${tt(WHY[r])}` : ''}</span>) : tt('The pool gave no reason.')}</p>}
    </div>
  );
}

const Head = ({ dot, word, onSettings, tt, pulse = false }) => (
  <header className="bb-head">
    <img className="bb-logo" src="/cash-logo.svg" alt="" draggable={false}/>
    <div className="bb-brand"><h1 lang="en" translate="no"><FitLine least={0.68} beside={word}>LoneStrike Cash</FitLine></h1><FitLine className="sub" least={0.84} wrap beside={word}>{tt('BCH solo pool · zero fee')}</FitLine></div>
    <div className="bb-status"><i className={`bb-dot${pulse ? ' on' : ''}`} style={{ '--is': dot }}/><span data-state-word="">{word}</span></div>
    {onSettings && <button type="button" className="bb-gear" data-settings="" onClick={onSettings} aria-label={tt('Settings')} title={tt('Settings')}><Gear/></button>}
  </header>
);
// until the pool has said something: no loading screen, as it was
export const BareLoading = ({ tt = (x) => x }) => <div className="bare" data-bare="loading"><div className="bb-top"><Head dot="var(--bb-dim)" word={`${tt('Connecting to pool')}…`} tt={tt}/></div></div>;

export default function BareBones({ state, connected = true, workers, nameOf = (n) => n, node, engine, version, ports = {}, host = '', currency = 'USD', party, onParty, onPreview, onSettings, onWorker = () => {}, save, top = null, tt = (x) => x }) {
  const s = state || {}, sh = s.shares || {}, list = (Array.isArray(workers) ? workers : []).filter((w) => w && w.name), isOn = (w) => w.status !== 'offline', on = list.filter(isOn), need = num(s.network && s.network.difficulty), best = num(s.bestshare);
  const [word, tone] = stateWord({ ...s, workers: list }), avg = windowsOf(s.hashrate, s.pool), speed = avg.hr5m || num(s.hashrate && s.hashrate.current), [hr, unit] = parts(fmtHr(speed)), done = effort(num(sh.accepted) - num(s._sharesAtLastBlock), need);
  const days = num(s.odds && s.odds.expectedDays), power = fleetPower(list, 0), sv2 = on.filter((w) => w.protocol === 'sv2'), rows = [...list].sort((a, b) => isOn(b) - isOn(a) || num(b.hashrate) - num(a.hashrate));
  const found = blockFeedRows(s.blocks, s.blockIssues, s.blocksElsewhere), took = new Map(((s.snapshots && s.snapshots.blockEffort) || []).filter(Boolean).map((e) => [e.height, e.effortPct])), [shown, setShown] = useState(PAGE), pays = addresses(list);
  const [now, setNow] = useState(() => Date.now()); useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const [thanks, setThanks] = useState(false); useEffect(() => { if (!thanks) return undefined; const t = setTimeout(() => setThanks(false), 1500); return () => clearTimeout(t); }, [thanks]);
  const bar = useRef(null); useEffect(() => { const look = () => { if (bar.current) bar.current.classList.toggle('over', window.scrollY > 6); }; look(); window.addEventListener('scroll', look, { passive: true }); return () => window.removeEventListener('scroll', look); }, []);
  const share = need > 0 && best > 0 ? best / need : 0, [p0, p1] = around(tt('{p} of a block'), '{p}'), [n0, n1] = around(tt('network needs {d} to mine a block'), '{d}'), [d0, d1] = around(tt('donations never expected, always fuel: {a}'), '{a}');
  const user = s.payoutAddress || '', url = `stratum+tcp://${host}:${ports.main}`;
  return (
    <div className="bare" data-bare="">
      <div className="bb-top" ref={bar}>
        {top}
        <Head dot={connected ? tone : 'var(--bb-dim)'} word={connected ? tt(word) : tt('RECONNECTING')} pulse={connected && word === 'Mining'} onSettings={onSettings} tt={tt}/>
      </div>
      <main className="bb-wrap">
        <section className="bb-hero" data-part="strike">
          <div className="k">{tt('Closest strike')}</div>
          <div className="bb-ring">
            <svg viewBox="0 0 232 232" aria-hidden="true"><defs><linearGradient id="bb-arc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#10B981"/><stop offset="1" stopColor="#FCD34D"/></linearGradient></defs>
              <circle cx="116" cy="116" r="100" fill="none" stroke="#0e3b30" strokeWidth="13"/><circle className="arc" cx="116" cy="116" r="100" fill="none" stroke="url(#bb-arc)" strokeWidth="13" strokeLinecap="round" strokeDasharray={ROUND} strokeDashoffset={ROUND * (1 - Math.min(1, Math.max(share, 0.004)))}/></svg>
            <div><span className="p">{p0}<bdi dir="ltr">{closeness(best, need)}</bdi>{p1}</span><b><bdi>{best > 0 ? fmtDiff(best) : '—'}</bdi></b><span className="l">{tt('best share diff')}</span></div>
          </div>
          <div className="f">{n0}<b><bdi>{need > 0 ? fmtDiff(need) : '—'}</bdi></b>{n1}</div>
          <Sure className="bb-btn" ask={tt('Sure?')} data-reset="all" onYes={() => post('/api/reset-best-diff')}>{tt('Reset best')}</Sure>
        </section>

        <div className="bb-four" data-part="numbers">
          <Tile k={tt('Pool Hashrate')} v={hr} unit={unit} tone="a" more={<>{tt('5-minute average')}{avg.hr1h > 0 && <> · <bdi dir="ltr" style={{ whiteSpace: 'nowrap' }}>1h {fmtHr(avg.hr1h)}</bdi></>}</>}/>
          <Tile k={tt('Miners online')} v={on.length} more={pays === 1 ? tt('1 address') : tt('{n} addresses').replace('{n}', pays)}/>
          <Tile k={tt('Blocks found')} v={(s.blocks || []).length} tone="g" more={tt('all-time')}/>
          <Tile k={tt('Shares')} v={fmtNum(num(sh.acceptedCount))} more={`${tt('rejected')}: ${fmtNum(num(sh.rejectedCount) + num(sh.stale))}`}/>
        </div>

        <h2 className="bb-sec" data-part="effort"><span>{tt('Round effort')}</span></h2>
        <div className="bb-effort"><b style={{ color: effortTone(done) }}><bdi dir="ltr">{effortSays(done)}</bdi></b><span>{tt('{a} shares this round against a difficulty of {b}').replace('{a}', () => fmtDiff(Math.max(0, num(sh.accepted) - num(s._sharesAtLastBlock)))).replace('{b}', () => (need > 0 ? fmtDiff(need) : '—'))}</span></div>
        <div className="bb-bar"><i style={{ width: `${Math.min(100, done)}%` }}/></div>
        {days > 0 && <p className="bb-hint">{tt('At this speed a block takes {t} on average. Every share is a lottery ticket.').replace('{t}', () => fmtOdds(days))}</p>}

        <Electricity kwhPrice={s.kwhPrice} rigWatts={s.rigWatts} measured={power.watts} days={days} currency={currency} save={save} tt={tt}/>

        <h2 className="bb-sec" data-part="payout"><span>{tt('Payout address')}</span></h2>
        <Payout saved={user} sv2Other={twoAddresses(s.payoutAddress, s.sv2Address) ? shortAddress(s.sv2Address) : ''} elsewhere={list.filter((w) => w.pays).map((w) => nameOf(w.name))} save={save} tt={tt}/>

        <h2 className="bb-sec" data-part="connect"><span>{tt('Point your miner here')}</span></h2>
        <div className="bb-panel">
          <Line k={tt('Stratum URL')} v={url} copy={url} mark="url" tt={tt}/>
          <Line k={tt('Username')} v={<span className="a">{user}</span>} copy={user} mark="user" tt={tt}/>
          <Line k={tt('Password')} v="x" copy="x" mark="pass" tt={tt}/>
        </div>

        <PoolSettings main={s.payoutAddress} host={host} ports={ports} crew={{ n: sv2.length, hr: sv2.reduce((a, w) => a + num(w.hashrate), 0) }} tt={tt}/>

        <h2 className="bb-sec" data-part="workers"><span>{tt('Workers')}</span></h2>
        <div className="bb-list">
          <Heads of={[tt('Worker'), tt('Hashrate'), tt('Best'), tt('Last'), '']}/>
          {rows.map((w) => { const u = onFor(w, s.outages, now); return <Miner key={w.name} w={w} name={nameOf(w.name)} on={isOn(w)} up={!u ? '' : u.more ? `${fmtAgoShort(now - u.ms, now)}+` : fmtDurationMs(u.ms)} onOpen={onWorker} tt={tt}/>; })}
          {!rows.length && <div className="bb-none">{tt('No miners connected yet. Point one at the address above.')}</div>}
        </div>

        <h2 className="bb-sec" data-part="blocks"><span>{tt('Blocks found')}</span><span className="end"><label><input type="checkbox" checked={party} data-party="" onChange={(e) => onParty(e.target.checked)}/>{tt('Celebration')}</label><button type="button" className="bb-link" data-preview="" onClick={onPreview}>{tt('Preview')}</button></span></h2>
        <div className="bb-list blocks">
          <Heads of={[tt('Height'), tt('When'), tt('Effort'), tt('Best'), tt('Block')]}/>
          {found.slice(0, shown).map((r) => {
            const b = r.block || r.issue, lost = r.kind === 'lost', pct = lost || r.kind === 'elsewhere' ? null : b.effortPct ?? took.get(b.height), hash = shortHash(b.hash);
            return <div className="r" key={r.key} data-block={r.kind}>
              <div><span className={lost ? 'off' : 'g'}>{b.height ? fmtNum(b.height) : '—'}</span><small className="up">{lost ? <span className="off">{said(b.title)}</span> : r.kind === 'elsewhere' ? tt('found on another pool, paid to you') : b.finder ? nameOf(b.finder) : ''}</small></div>
              <div className="e mut">{r.ts ? tt('{n} ago').replace('{n}', () => fmtAgoShort(r.ts, now)) : '—'}</div>
              <div className="e" style={{ color: pct == null ? 'var(--bb-muted)' : effortTone(pct) }}>{pct == null ? '—' : <bdi dir="ltr">{effortSays(pct)}</bdi>}</div>
              <div className="e a"><bdi>{num(b.shareDiff) > 0 ? fmtDiff(b.shareDiff) : '—'}</bdi></div>
              <div className="e">{hash ? <a href={explorerBlockUrl(b.hash)} target="_blank" rel="noopener noreferrer" dir="ltr">{hash}</a> : '—'}</div>
            </div>;
          })}
          {!found.length && <div className="bb-none">{tt('No blocks yet. Keep striking.')}</div>}
        </div>
        {found.length > shown && <div className="bb-more"><button type="button" className="bb-btn" onClick={() => setShown(shown + PAGE)}>{tt('Show more ({n})').replace('{n}', found.length - shown)}</button></div>}

        <h2 className="bb-sec" data-part="node"><span>{tt('Backing node')}</span></h2>
        <div className="bb-panel">
          <div className="bb-row"><div className="k">{tt('Node')}</div><div className="v words" dir="auto">{nodeSays(node)}</div><i className={`bb-dot${s.nodeInfo && s.nodeInfo.connected ? ' on' : ''}`} style={{ '--is': s.nodeInfo && s.nodeInfo.connected ? '#10B981' : 'var(--bb-red)', marginInlineEnd: 8 }}/></div>
          <Line k={tt('Block Height')} v={fmtNum(s.network && s.network.height)} tt={tt}/>
          <Line k={tt('Difficulty')} v={need > 0 ? fmtDiff(need) : '—'} tt={tt}/>
        </div>

        <footer className="bb-foot">
          <span className="badge">{tt('solo')}</span><span className="badge">{tt('zero fee')}</span><span className="badge">{tt('your node')}</span>
          <div>v{version} · {engine}</div>
          <small>{tt('Stratum V2 runs on the Stratum V2 project’s pool and LoneStrike’s own bridge to your node')}</small>
          <small>{d0}<button type="button" data-donate="" dir="ltr" onClick={() => { if (lsCopyOrShow(DONATE)) setThanks(true); }}>{thanks ? tt('Copied') : DONATE}</button>{d1}</small>
        </footer>
      </main>
    </div>
  );
}
