// The pools of an Antminer, to read and to change (3.9.74). Gavin on Jan 1, 2027, with this page on his phone: "So why did you leave
// out the pool settings from the new S19XP web page??????" It has a main pool and one or more behind it. A link copied from LoneStrike
// (its footer hands them out, with the key) fills the whole form
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { linkOf, missing } from '../../pool-link.js';
import { Field, Line, Turn, brief, num } from './parts.jsx';
import { fmtDiff } from '../cards/num.js';

const EMPTY = { host: '', port: '', v2: false, key: '', user: '', pass: 'x' };
const NO = { host: 'That is no address of a pool.', port: 'A number from 1 to 65535.', key: 'A pool with Stratum V2 has a key of about 50 letters and digits.', user: 'Without a name the pool doesn’t know who mines.' };
// how a change went: the pool tells it once the miner's mining has started again, and it has been asked what it has now
const WENT = { ok: '✓ The miner has taken it, and mines again.', later: '✓ Saved. Restart its mining to use it.', not_taken: 'The miner did not take it. It has its old pools.', half: 'The miner took only a part of it. Look at its pools on its own page.', silent: 'It has not come back yet. Look again in a few minutes.', busy: 'It is still busy with the last change.', empty: 'Nothing was changed.' };

// here: this LoneStrike itself, { app, host, sv1, sv2, key, user }: one tap fills it in
function Form({ was, first, here, send, drop, close, tt }) {
  const [v, setV] = useState({ ...was, port: String(was.port || '') }), [tried, setTried] = useState(false), no = missing(v), wrong = (k) => (tried && no === k ? tt(NO[k]) : ''), into = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  const address = (t) => { const l = /[:/]/.test(t.trim()) ? linkOf(t) : null; setV((o) => (l && l.port ? { ...o, host: l.host, port: String(l.port), ...(l.v2 === null ? null : { v2: l.v2, key: l.key || (l.v2 ? o.key : '') }) } : { ...o, host: t })); };
  const fill = () => setV((o) => ({ ...o, host: here.host, ...(here.key ? { port: String(here.sv2), v2: true, key: here.key } : { port: String(here.sv1), v2: false, key: '' }), user: here.user, pass: 'x' }));
  const save = () => { setTried(true); if (!no) send({ ...v, host: linkOf(v.host).host, port: Number(v.port), key: v.v2 ? v.key.trim() : '', user: v.user.trim() }); };
  const away = first && here && !no && !(linkOf(v.host).host === here.host && [here.sv1, here.sv2].some((p) => Number(p) === Number(v.port)));
  return (
    <form data-machine-form={first ? 'main' : 'more'} onSubmit={(e) => { e.preventDefault(); save(); }}>
      {here && <button type="button" className="go q" data-machine-here="" onClick={fill}>{tt('Fill in {n}').replace('{n}', here.app)}</button>}
      <Field label={tt('Address')} note={tt('A whole link can be pasted here, it fills in the rest.')} wrong={wrong('host')} value={v.host} set={address} inputMode="url" name="host"/>
      <Field label={tt('Port')} wrong={wrong('port')} value={v.port} set={(t) => into('port')(t.replace(/\D/g, '').slice(0, 5))} inputMode="numeric" name="port"/>
      <div className="two">{[['Stratum V1', false], ['Stratum V2', true]].map(([w, x]) => <button key={w} type="button" aria-pressed={v.v2 === x} className={'go q' + (v.v2 === x ? ' on' : '')} onClick={() => into('v2')(x)}>{w}</button>)}</div>
      {v.v2 && <Field label={tt('Pool key')} wrong={wrong('key')} value={v.key} set={into('key')} name="key"/>}
      <Field label={tt('Username')} note={tt('Your address, a dot, and the miner’s name.')} wrong={wrong('user')} value={v.user} set={into('user')} name="user"/>
      <Field label={tt('Password')} note={tt('Most pools don’t ask for one.')} value={v.pass} set={into('pass')} name="pass"/>
      <div className="two"><button type="button" className="go q" onClick={close}>{tt('Cancel')}</button><button type="submit" className="go">{tt('Save')}</button></div>
      <p>{tt('Its mining starts again to use it. That takes about a minute.')}{away ? ' ' + tt('It then mines there, and is offline here.') : ''}</p>
      {drop && <button type="button" className="go r" onClick={drop}>{tt('Remove this pool')}</button>}
    </form>
  );
}

export default function Pools({ d, go, say, look, ask, here, tt }) {
  // all: with their keys and names, asked for when somebody looks here. waits: a change was sent, and how it went is still to be told
  const [all, setAll] = useState(null), [at, setAt] = useState(null), [busy, setBusy] = useState(false), waits = useRef(false), since = useRef(0), t = useRef(0), on = useRef(true), tell = useRef(null);
  tell.current = (job) => { look(); say(job.state === 'ok' ? { ok: true, text: tt(WENT[job.how === 'later' ? 'later' : 'ok']) } : { bad: true, text: tt(WENT[job.error] || 'Did not work. Try again.') }); };
  const read = useCallback(async () => {
    clearTimeout(t.current); let r = {}; try { r = await ask.pools(); } catch { /* the pool itself is away */ } if (!on.current) return;
    // no answer while a change is under way says nothing of how it went (its miner may take six minutes at most): asked again
    if (waits.current && !r.job && !r.pools && Date.now() - since.current < 8 * 60e3) { t.current = setTimeout(read, 4000); return; }
    const job = r.job, going = !!job && job.state === 'going'; setBusy(going);
    if (r.pools) setAll(r.pools); else if (!going) setAll((a) => a || (r.error === 'unknown' ? [] : null));
    if (job && !going && waits.current) tell.current(job);
    waits.current = going; if (going || (!r.pools && r.error !== 'unknown')) t.current = setTimeout(read, 4000);
  }, [ask]);
  useEffect(() => { on.current = true; read(); return () => { on.current = false; clearTimeout(t.current); }; }, [read]);
  const send = async (v) => { const r = await go('pools', v); if (!r) return; setAt(null); waits.current = true; since.current = Date.now(); setBusy(true); t.current = setTimeout(read, 1500); }, n = all ? all.length : d.pools.length;
  // the miner reaches this LoneStrike where it does already, whatever address this page was opened by
  // how it holds the line to them. "Your still missing things. Extra nonce, tcp keep alive????" It counts from the next connection
  const line = d.line || { extra: [], keep: null }, hold = (v) => { if (!busy && window.confirm(tt('Its mining starts again to use it. That takes about a minute.'))) send({ line: v }); };
  const ours = d.pools.findIndex((p, i) => p.mine && all && all[i]), me = here && (ours >= 0 ? { ...here, host: all[ours].host } : here);
  return (<>
    {busy && <section role="status" data-machine-busy=""><b>{tt('Its mining starts again with the new pools.')}</b><p>{tt('That takes about a minute. Then it is asked what it has taken.')}</p></section>}
    {Array.from({ length: n }, (_, i) => {
      const p = d.pools[i] || { alive: false }, q = all && all[i], state = p.used ? '● ' + tt('in use') : p.alive ? '○ ' + tt('ready') : '○ ' + tt('no answer');
      return (
        <section key={i} data-machine-pool={i}>
          <h4>{i ? tt('Backup pool') + (n > 2 ? ' ' + i : '') : tt('Main pool')}{!busy && <span style={{ color: p.used ? 'var(--green)' : p.alive ? 'var(--text-3)' : 'var(--red)' }}>{state}</span>}</h4>
          {at === i ? <Form was={q || EMPTY} first={i === 0} here={me} tt={tt} close={() => setAt(null)} send={(pool) => send({ at: i, pool })} drop={i ? () => { if (window.confirm(tt('Remove this pool?'))) send({ drop: i }); } : null}/> : <>
            <Line k={tt('Pool')} v={p.mine ? p.name : ''}/><Line k={tt('Address')} v={q ? <bdi>{q.host}:{q.port}</bdi> : p.name}/><Line k={tt('Protocol')} v={q ? (q.v2 ? 'Stratum V2' : 'Stratum V1') : p.what}/><Line k={tt('Username')} v={q && q.user && <bdi>{brief(q.user)}</bdi>}/>
            <Line k={tt('Difficulty')} v={p.diff > 0 && num(p.diff)}/><Line k={tt('Shares')} v={p.ok + p.no > 0 && `${num(p.ok)} ${tt('accepted')} · ${num(p.no)} ${tt('rejected')}`}/><Line k={tt('best share')} v={p.best > 0 && fmtDiff(p.best)}/>
            {q && q.v2 && typeof line.extra[i] === 'boolean' && <Line k={tt('Extranonce subscribe')} v={tt('built into V2')}/>}
            {q && !q.v2 && typeof line.extra[i] === 'boolean' && <Turn label={tt('Extranonce subscribe')} note={tt('the pool can then change it without a new connection')} on={line.extra[i]} set={(extra) => hold({ extra, at: i })}/>}
            <div className="two" style={{ marginTop: '.7rem' }}><button type="button" className="go q" disabled={!q || busy} onClick={() => setAt(i)}>{tt('Change')}</button><button type="button" className="go q" disabled={busy} onClick={() => go('ping', { pool: i })}>{tt('Test the connection')}</button></div>
          </>}
        </section>
      );
    })}
    {at === null && !busy && all && all.length === 1 && <button type="button" className="go q" data-machine-add="" onClick={() => setAt(1)}>{tt('Add a backup pool')}</button>}
    {at === 1 && all && all.length === 1 && <section data-machine-pool="1"><h4>{tt('Backup pool')}</h4><Form was={EMPTY} here={me} tt={tt} close={() => setAt(null)} send={(pool) => send({ at: 1, pool })}/></section>}
    {at === null && !busy && all && all.length > 1 && <button type="button" className="go q" data-machine-swap="" onClick={() => send({ swap: true })}>{tt('Swap main and backup pool')}</button>}
    {typeof line.keep === 'boolean' && <section data-machine-line=""><h4>{tt('Connection')}</h4><Turn label={tt('TCP keepalive')} note={tt('notices within two minutes when the line is dead')} on={line.keep} set={(keep) => hold({ keep })}/></section>}
    {all && !all.length && <section><p style={{ marginTop: 0 }}>{tt('It doesn’t tell its pools. Change them on its own page.')}</p></section>}
  </>);
}
export const wentWrong = (e) => WENT[e] || NO[e] || '';
