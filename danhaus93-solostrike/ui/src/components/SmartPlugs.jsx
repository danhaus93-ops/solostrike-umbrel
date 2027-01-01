// Settings → My miners: smart plugs (3.9.64; api/src/plugs switches them, miner-care.js says when).
// Gavin on Dec 30: "How could we integrate a smart plug for restarting?" and "Each one wont have to have a login will it?"
// It won't: a brand is asked for its login once, and only if one of its plugs wants it; then each plug is told which miners
// hang on it, and that is all there is to set. Logins go to the pool and never come back to a dashboard.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { word } from '../words.js';
import MinerArt from './MinerArt.jsx';
import { hostOnly } from '../miner-host.js';
import '../styles/plugs.css';

// What each brand needs before its plugs can be looked for. login: 'first', 'asked' (only if one of them wants it) or 'none'
const BRANDS = ['kasa', 'govee', 'shelly', 'tasmota', 'ha', 'url'], LABEL = { kasa: 'Kasa · Tapo', govee: 'Govee', shelly: 'Shelly', tasmota: 'Tasmota', ha: 'Home Assistant' };
const brandName = (id, tt) => LABEL[id] || tt('Another brand');
// written after their makers' papers, and tried on pretend ones; nobody has tried a real one yet
const UNTRIED = ['shelly', 'tasmota', 'ha'];
function brandOf(id, tt) {
  const pass = { login: 'asked', fields: [['pass', tt('Password'), 'password']], ask: tt('These want the password you gave them.'), kept: tt('It stays here on your own pool.'), how: tt('LoneStrike finds it in your network. There is nothing to type in, unless you gave it a password.') };
  return {
    kasa: { login: 'asked', fields: [['user', tt('Email'), 'email'], ['pass', tt('Password'), 'password']], how: tt('Set the plug up in the Kasa or Tapo app first. LoneStrike then finds it in your network.'),
      ask: tt('These want the login of your Kasa or Tapo app. Once is enough for all of them.'), kept: tt('Your password is not kept, only a code made from it, and that stays here on your own pool.') },
    govee: { login: 'first', fields: [['key', tt('API key'), 'password']], how: tt('Get a free key in the Govee app: Profile, Settings, Apply for API Key. It comes by email, and one key is enough for all your Govee plugs.'),
      kept: tt('The key stays here on your own pool. These plugs are switched through Govee, so they need the internet.') },
    shelly: pass, tasmota: pass,
    ha: { login: 'first', fields: [['url', tt('Address'), 'url'], ['key', tt('Token'), 'password']], how: tt('For every plug that Home Assistant can switch. You find the token there under your name, Security, Long-lived access tokens.'), kept: tt('It stays here on your own pool.') },
    url: { login: 'none', fields: [['name', tt('Name'), 'text'], ['off', tt('Address that switches it off'), 'url'], ['on', tt('Address that switches it on'), 'url']], how: tt('For any plug that can be switched by a web address.') },
  }[id];
}
const SECONDS = [5, 10, 20, 30, 60];
const watts = (n) => (n == null ? null : `${Math.round(n).toLocaleString('en-US')} W`);

async function ask(what, body) {
  const r = await fetch('/api/plugs' + (what ? '/' + what : ''), body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (!j) throw new Error('HTTP ' + r.status);
  return j;
}

// The plug itself: a socket with a small light. light: on, off, busy, bad
export function PlugFace({ light = 'off', size = 40 }) {
  return (
    <svg className={`ls-plug ${light}`} width={size} height={size} viewBox="0 0 44 44" aria-hidden="true">
      <rect className="b" x="3" y="3" width="38" height="38" rx="10"/>
      <circle className="r" cx="22" cy="20.5" r="13"/>
      <rect className="h" x="15" y="12.5" width="3" height="8.5" rx="1.2"/><rect className="h" x="26" y="13.5" width="3" height="6.8" rx="1.2"/>
      <path className="h" d="M19 28.6v-2.2a3 3 0 0 1 6 0v2.2z"/>
      <circle className="l" cx="35" cy="35" r="2.6"/>
    </svg>
  );
}
const lightOf = (p) => (p.doing ? 'busy' : p.error ? 'bad' : p.on ? 'on' : 'off');
const stateWord = (p, tt) => (p.doing ? (p.doing === 'off' ? tt('power is off…') : tt('on again')) : p.error === 'login' ? tt('needs the login') : p.error ? tt('no answer') : p.on ? tt('switched on') : p.on === false ? tt('switched off') : '');

function Field({ id, label, type, value, onChange, placeholder }) {
  return (
    <label className="ls-plug-field"><span>{label}</span>
      <input type={type === 'url' ? 'text' : type} inputMode={type === 'url' ? 'url' : undefined} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} data-plug-field={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}/>
    </label>
  );
}

// One of the user's plugs: what it does now, and, open, which miners are on it
function Plug({ p, workers, nameOf, tt, open, onOpen, act }) {
  const [says, setSays] = useState(null), on = workers.filter((w) => p.miners.includes(w.name)), lost = p.miners.filter((n) => !workers.some((w) => w.name === n));
  const names = [...on.map((w) => nameOf(w.name)), ...lost.map((n) => nameOf(n))];
  const run = async (what, body) => {
    setSays({ busy: what });
    try {
      const j = await act(what, { id: p.id, ...body });
      setSays(what !== 'test' ? null : j.ok ? { ok: true, text: j.on === false ? tt('It answers. It is off.') : j.watts != null ? tt('It answers. It is on and uses {w}.').replace('{w}', watts(j.watts)) : tt('It answers. It is on.') } : { text: j.error === 'login' ? tt('It answers, but it wants another login.') : tt('No answer. Is it plugged in, and in the same network?') });
    } catch (e) { setSays({ text: tt('Did not work. Try again.') }); }
  };
  const cut = () => { if (window.confirm(tt('Cut the power of {name} for {n} seconds now?').replace('{n}', p.seconds).replace('{name}', () => names.join(', ') || p.name))) run('cycle'); };
  return (
    <div className="ls-plug-one" data-plug={p.id}>
      <button type="button" className="top" aria-expanded={open} onClick={() => onOpen(open ? null : p.id)}>
        <PlugFace light={lightOf(p)}/>
        <span className="who">
          <b>{p.name}</b>
          <span className={names.length ? 'on-it' : 'on-it none'}>{names.length ? <>{on.slice(0, 3).map((w) => <MinerArt key={w.name} w={{ ...w, status: 'online' }} size={18}/>)}<span>{names.join(', ')}</span></> : tt('No miner chosen yet')}</span>
        </span>
        <span className="now"><b>{watts(p.watts) || brandName(p.brand, tt)}</b><i className={lightOf(p)}>{stateWord(p, tt)}</i></span>
      </button>
      {open && (
        <div className="more">
          <div className="q">{tt('Which miners are on it?')}</div>
          <div className="chips">
            {workers.map((w) => { const yes = p.miners.includes(w.name); return (
              <button key={w.name} type="button" className="chip" aria-pressed={yes} data-plug-miner={w.name} onClick={() => act('set', { id: p.id, miners: yes ? p.miners.filter((n) => n !== w.name) : [...p.miners, w.name] })}><MinerArt w={{ ...w, status: 'online' }} size={24}/><span>{nameOf(w.name)}</span></button>); })}
          </div>
          <div className="q">{tt('Seconds without power')}</div>
          <div className="chips">
            {[...new Set([...SECONDS, p.seconds])].sort((a, b) => a - b).map((n) => <button key={n} type="button" className="chip num" aria-pressed={n === p.seconds} data-plug-seconds={n} onClick={() => act('set', { id: p.id, seconds: n })}>{n}</button>)}
          </div>
          <div className="does">
            <button type="button" data-plug-test="" disabled={!!(says && says.busy)} onClick={() => run('test')}>{says && says.busy === 'test' ? '…' : tt('TEST')}</button>
            <button type="button" className="cut" data-plug-cut="" disabled={!!p.doing || !!(says && says.busy)} onClick={cut}>{tt('Off and on again')}</button>
            <button type="button" className="bin" data-plug-remove="" onClick={() => { if (window.confirm(tt('Remove this plug?'))) act('remove', { id: p.id }); }}>{tt('REMOVE')}</button>
          </div>
          {p.unread && p.unread.length > 0 && <div className="note" data-plug-unread="">{tt('Only by hand: {list} says nothing about itself, so LoneStrike can not tell whether it hangs or mines somewhere else.').replace('{list}', () => p.unread.map((n) => nameOf(n)).join(', '))}</div>}
          {says && says.text && <div role="status" className={says.ok ? 'says ok' : 'says'}>{says.ok ? '✓ ' : '⚠ '}{says.text}</div>}
        </div>
      )}
    </div>
  );
}

// On a miner's own page: the plug it hangs on, what it says, and the button for it
export function PlugLine({ care, name, nameOf = (x) => x, title, tt = word }) {
  const p = care && care.plugs && care.plugs[name], [busy, setBusy] = useState(false), [err, setErr] = useState(false); if (!p) return null;
  const cut = async () => {
    if (!window.confirm(tt('Cut the power of {name} for {n} seconds now?').replace('{n}', p.seconds).replace('{name}', () => (p.miners || [name]).map((n) => nameOf(n)).join(', ')))) return;
    setBusy(true); setErr(false);
    try { const j = await ask('cycle', { id: p.id }); if (!j.ok) setErr(true); } catch (e) { setErr(true); } finally { setBusy(false); }
  };
  return (
    <div data-plug-line="" style={{ marginBottom: '1rem' }}>
      <div style={title}>▸ {tt('Smart plug')}</div>
      <div className="ls-plugs line">
        <PlugFace light={lightOf(p)} size={34}/>
        <span className="who"><b>{p.name}</b><span className={`state ${lightOf(p)}`}>{[watts(p.watts), stateWord(p, tt)].filter(Boolean).join(' · ')}</span></span>
        <button type="button" className="cut" data-plug-cut="" disabled={busy || !!p.doing} onClick={cut}>{tt('Off and on again')}</button>
      </div>
      {err && <div role="alert" className="ls-plugs-says">⚠ {tt('No answer. Is it plugged in, and in the same network?')}</div>}
    </div>
  );
}

// Adding: the brand, its login if it needs one, and the plugs it found
function AddPlugs({ all, nameOf, tt, act, onAdded, onClose }) {
  const [brand, setBrand] = useState(null), [v, setV] = useState({}), [found, setFound] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(null), [byHand, setByHand] = useState(false);
  const b = brand && brandOf(brand, tt), typed = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  const pick = (id) => { setBrand(id); setFound(null); setErr(null); setByHand(false); setV(id === 'ha' ? { url: `http://${window.location.hostname}:8123` } : {}); };
  const look = async (more = {}) => {
    setBusy(true); setErr(null);
    try {
      const j = await act('find', { brand, ...v, ...more });
      if (j.ok) { setFound(j); if (!j.wants) setV((o) => ({ ...o, pass: '', key: '' })); } else setErr(j.error);
    } catch (e) { setErr('failed'); } finally { setBusy(false); }
  };
  const take = async (body) => { setBusy(true); setErr(null); try { const j = await act('add', body); if (j.ok) onAdded(j.id); else setErr(j.error); } catch (e) { setErr('failed'); } finally { setBusy(false); } };
  const why = { login: tt('That was not accepted.'), key: tt('That was not accepted.'), web: tt('That is not a web address.'), failed: tt('Did not work. Try again.'), silent: tt('No answer from there.'), address: tt('That is not an address in your home network.'), private: tt('Private mode is on, so nothing goes out to the internet.') };
  if (!b) return (
    <div className="ls-plug-add" data-plug-add="">
      <div className="q">{tt('Which brand?')}</div>
      <div className="brands">{BRANDS.map((x) => <button key={x} type="button" data-plug-brand={x} onClick={() => pick(x)}>{brandName(x, tt)}{UNTRIED.includes(x) && <i className="new">{tt('NEW')}</i>}</button>)}</div>
      <button type="button" className="back" onClick={onClose}>{tt('Cancel')}</button>
    </div>
  );
  const wants = found && found.wants > 0, form = b.login === 'first' || b.login === 'none' || wants, ready = b.fields.every(([k]) => String(v[k] || '').trim());
  const list = found ? found.found : [];
  return (
    <div className="ls-plug-add" data-plug-add={brand}>
      <div className="q name">{brandName(brand, tt)}</div>
      <div className="note">{b.how}</div>
      {UNTRIED.includes(brand) && <div className="note untried" data-plug-untried="">{tt('New, and not tried on a real plug yet. If yours does not work, please tell us.')}</div>}
      {list.length > 0 && (
        <>
          <div className="q">{tt('{n} found. Tap the ones that have a miner on them.').replace('{n}', list.length)}</div>
          {list.map((p) => { const mine = all.some((x) => x.id === p.id); return (
            <button key={p.id} type="button" className="hit" disabled={mine || p.login || busy} data-plug-hit={p.id} onClick={() => take({ id: p.id })}>
              <PlugFace light={p.login ? 'ask' : p.on ? 'on' : 'off'} size={32}/><span className="who"><b>{p.name}</b><span>{[p.model !== p.name && p.model, p.host].filter(Boolean).join(' · ')}</span></span>
              <em>{mine ? '✓' : p.login ? tt('needs the login') : '+'}</em>
            </button>); })}
        </>
      )}
      {found && !list.length && <div className="says">{tt('None found. Is it switched on, and in the same network as your miners?')}</div>}
      {form && (
        <form onSubmit={(e) => { e.preventDefault(); if (ready && !busy) (b.login === 'none' ? take({ brand, ...v }) : look()); }}>
          {wants && <div className="q">🔑 {b.ask}</div>}
          {b.fields.map(([k, label, type]) => <Field key={k} id={k} label={label} type={type} value={v[k] || ''} onChange={typed(k)}/>)}
          {b.kept && <div className="note">🔒 {b.kept}</div>}
          <button type="submit" className="go" data-plug-go="" disabled={!ready || busy}>{busy ? tt('Looking…') : b.login === 'none' ? tt('Add') : tt('Find my plugs')}</button>
        </form>
      )}
      {!form && !list.length && <button type="button" className="go" data-plug-go="" disabled={busy} onClick={() => look()}>{busy ? tt('Looking…') : tt('Find my plugs')}</button>}
      {found && !wants && ['kasa', 'shelly', 'tasmota'].includes(brand) && (byHand
        ? <form className="hand" onSubmit={(e) => { e.preventDefault(); if (hostOnly(v.host)) look({ host: hostOnly(v.host) }); }}><Field id="host" label={tt('Address of the plug')} type="url" value={v.host || ''} onChange={typed('host')} placeholder="192.168.1.50"/><button type="submit" className="go" disabled={!v.host || busy}>{busy ? tt('Looking…') : tt('Find my plugs')}</button></form>
        : <button type="button" className="back" onClick={() => setByHand(true)}>{tt('One is missing? Type in its address')}</button>)}
      {err && <div role="alert" className="says">⚠ {why[err] || why.failed}</div>}
      <button type="button" className={list.length && !form ? 'go' : 'back'} data-plug-back="" onClick={() => (found ? onClose() : setBrand(null))}>{found ? tt('Done') : tt('Back')}</button>
    </div>
  );
}

export default function SmartPlugsSection({ workers, settings, save, nameOf = (x) => x, tt = word }) {
  const [got, setGot] = useState(null), [open, setOpen] = useState(null), [adding, setAdding] = useState(false), [mine, setMine] = useState(null), [err, setErr] = useState(''), timer = useRef(0);
  const load = useCallback(() => ask('').then((j) => { if (Array.isArray(j.plugs)) setGot(j); }).catch(() => {}), []);
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 5000); return () => { clearInterval(t); clearTimeout(timer.current); }; }, [load]);
  const plugs = (got && got.plugs) || [], sorted = [...(workers || [])].sort((a, b) => nameOf(a.name).localeCompare(nameOf(b.name)));
  const act = async (what, body) => {
    if (what === 'set') setGot((g) => g && { ...g, plugs: g.plugs.map((p) => (p.id === body.id ? { ...p, ...body } : p)) });      // at once, the pool follows
    const j = await ask(what, body); if (what !== 'find') await load(); return j;
  };
  const care = { restart: false, power: false, ...(settings || {}), ...(mine || {}) }, on = care.restart && care.power;
  const flip = async () => {
    const v = on ? { power: false } : { restart: true, power: true };      // it comes after a restart, so that is switched on along with it
    setErr(''); setMine(v);
    try { await save({ care: v }); timer.current = setTimeout(() => setMine(null), 8000); } catch (e) { setMine(null); setErr(tt('Did not work. Try again.')); }
  };
  return (
    <section data-smart-plugs="">
      <div style={{ fontFamily: 'var(--fd)', fontSize: '0.62rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--amber)', marginBottom: '0.5rem' }}>▸ {tt('Smart plugs')}</div>
      <div className="ls-plugs">
        <div className="switch">
          <div style={{ color: on ? 'var(--cyan)' : 'var(--text-1)' }}>{tt('Cut the power when a restart fails')}</div>
          <button type="button" role="switch" aria-checked={on} aria-label={tt('Cut the power when a restart fails')} data-plug-switch="" onClick={flip}
            style={{ width: 46, height: 26, borderRadius: 13, background: on ? 'var(--cyan)' : 'var(--bg-deep)', border: '1px solid var(--border)', position: 'relative', cursor: 'pointer', flexShrink: 0, padding: 0 }}>
            <span style={{ position: 'absolute', top: 2, left: on ? 22 : 2, width: 20, height: 20, borderRadius: '50%', background: on ? 'var(--on-hot, #000)' : 'var(--text-2)', transition: 'left 0.2s' }}/>
          </button>
        </div>
        <div className="note">{tt('For a miner that hangs so badly that a restart does not help, or that can not be restarted from here, like most Antminers. Its plug goes off for a few seconds and on again, twice at most. If that does not help either, you get a message.')}</div>
        {err && <div role="alert" className="says">⚠ {err}</div>}
        {plugs.map((p) => <Plug key={p.id} p={p} workers={sorted} nameOf={nameOf} tt={tt} open={open === p.id} onOpen={setOpen} act={act}/>)}
        {adding ? <AddPlugs all={plugs} nameOf={nameOf} tt={tt} act={act} onAdded={(id) => { setOpen(id); }} onClose={() => setAdding(false)}/>
          : <button type="button" className="go line" data-plug-new="" onClick={() => setAdding(true)}>+ {tt('Add plugs')}</button>}
        <div className="note warn">{tt('Never put your pool, your node or your router on one of these plugs: nothing could switch it on again.')}</div>
      </div>
    </section>
  );
}
