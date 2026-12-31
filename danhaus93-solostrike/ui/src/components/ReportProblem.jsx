// Settings → Help (3.9.64). Gavin: "Have a text box and ability to attach a screenshot? … Once fixed I can clear or close
// the issue?" and on Dec 30: "Should we not have it all in the app? Why make it open a github?" So it is: a text, a
// picture, Send. What goes along is written by the pool itself, without names or addresses, and stands here to be read
// first. How it travels: api/src/report-mail.js. Once an update fixes it, the list below says so, and ReportFixed too.
import React, { useEffect, useRef, useState } from 'react';
import { word, langNow } from '../words.js';
import { lsCopyOrShow } from '../clipboard.js';
import { APP_NAME } from '../coin.js';
import { pageFacts, pageOnly, factsText, chatText, smallPicture } from '../report.js';

const PICTURES = 2;
let draft = { said: '', who: '', pictures: [] };      // stays while the page is open, also when Settings are closed to look something up
const note = { fontFamily: 'var(--fm)', fontSize: '0.66rem', color: 'var(--text-2)', lineHeight: 1.5 };
const label = { display: 'block', fontFamily: 'var(--fd)', fontSize: '0.74rem', fontWeight: 700, lineHeight: 1.35, color: 'var(--text-1)', margin: '0 0 6px' };
const head = { fontFamily: 'var(--fd)', fontSize: '0.62rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--amber)', marginBottom: '0.5rem' };
const box = { padding: '0.75rem 0.8rem', background: 'var(--bg-raised)', border: '1px solid var(--border)', marginBottom: '0.9rem' };
const field = { width: '100%', boxSizing: 'border-box', padding: '0.6rem', background: 'var(--bg-deep)', border: '1px solid var(--border)', color: 'var(--text-1)', fontFamily: 'var(--fm)', fontSize: 16, lineHeight: 1.45, outline: 'none', borderRadius: 0 };
const big = (on, main) => ({ display: 'block', width: '100%', boxSizing: 'border-box', minHeight: 46, padding: '0.75rem', textAlign: 'center', fontFamily: 'var(--fd)', fontSize: '0.76rem', fontWeight: 700, letterSpacing: '0.06em', cursor: on ? 'pointer' : 'default', opacity: on ? 1 : 0.45, borderRadius: 0,
  background: main ? 'var(--amber)' : 'transparent', color: main ? 'var(--bg-deep)' : 'var(--text-1)', border: `1px solid ${main ? 'var(--amber)' : 'var(--border-hot, var(--border))'}` });
const dayOf = (t) => { try { return new Intl.DateTimeFormat(langNow(), { month: 'short', day: 'numeric' }).format(t); } catch (e) { return ''; } };

export function sendReport(body) {
  return fetch('/api/report/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json().catch(() => ({})).then((j) => (r.ok && j.ok ? j : { ok: false, error: j.error || 'not-sent' }))).catch(() => ({ ok: false, error: 'not-sent' }));
}

// those sent from this pool, the newest first
function Sent({ list, tt }) {
  if (!list.length) return null;
  return (
    <div data-reports-sent="">
      <div style={head}>▸ {tt('What you have sent')}</div>
      <ul style={{ ...box, listStyle: 'none', margin: 0, padding: '0.2rem 0.8rem' }}>
        {list.map((r, i) => (
          <li key={r.id} data-report-sent={r.id} style={{ display: 'flex', flexWrap: 'wrap', columnGap: 10, rowGap: 2, padding: '0.55rem 0', borderTop: i ? '1px solid var(--border)' : 0 }}>
            <bdi style={{ flex: '1 1 100%', minWidth: 0, fontFamily: 'var(--fm)', fontSize: '0.72rem', color: 'var(--text-1)', overflowWrap: 'anywhere' }}>{r.title}</bdi>
            <span style={{ ...note, flex: '1 1 auto' }}>{dayOf(r.at)} · <bdi>{r.id}</bdi></span>
            <span data-report-state={r.fixed ? 'fixed' : 'sent'} style={{ ...note, fontWeight: 700, color: r.fixed ? 'var(--green)' : 'var(--text-2)' }}>{r.fixed ? `✓ ${tt('Fixed in {version}').replace('{version}', r.fixed)}` : tt('Sent')}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ReportProblem({ tt = word, version, page = {}, privateMode = false }) {
  const [said, setSaid] = useState(draft.said), [who, setWho] = useState(draft.who), [pictures, setPictures] = useState(draft.pictures), [along, setAlong] = useState(true);
  const [facts, setFacts] = useState(null), [alone, setAlone] = useState(false), [list, setList] = useState([]), [state, setState] = useState('write'), [id, setId] = useState(''), [odd, setOdd] = useState(false), [copied, setCopied] = useState(false);
  const here = useRef(true), file = useRef(null), app = `${APP_NAME} ${version}`;
  useEffect(() => { draft = { said, who, pictures }; }, [said, who, pictures]);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const ask = () => {
    const mine = pageFacts(window, page);
    fetch('/api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mine) }).then((r) => r.json()).then((j) => { if (!j || !Array.isArray(j.parts)) throw new Error('no answer'); if (here.current) { setFacts(j); setAlone(false); setList(j.sent || []); } })
      .catch(() => { if (here.current) { setFacts({ parts: pageOnly(mine, app) }); setAlone(true); } });
  };
  useEffect(ask, []);      // eslint-disable-line react-hooks/exhaustive-deps

  const parts = along && facts ? facts.parts : [], ready = said.trim().length > 4 && (!along || !!facts) && state !== 'sending';
  const add = async (e) => {
    const files = [...(e.target.files || [])]; e.target.value = ''; setOdd(false);
    for (const f of files) { try { const u = await smallPicture(f); if (here.current) setPictures((l) => (l.length < PICTURES ? [...l, u] : l)); } catch (err) { if (here.current) setOdd(true); } }
  };
  const send = async () => {
    if (!ready) return; setState('sending');
    const r = await sendReport({ said, who, pictures, ...(along ? (facts.no ? { no: facts.no } : { page: pageFacts(window, page) }) : {}) });
    if (r.ok) draft = { said: '', who, pictures: [] };
    if (!here.current) return;
    if (r.ok) { setSaid(''); setPictures([]); setId(r.id); setList(r.sent || []); setState('sent'); } else setState(r.error === 'too-many' ? 'many' : 'failed');
  };
  const copy = () => { if (lsCopyOrShow(chatText(app, said, parts), tt('Copy this'))) { setCopied(true); setTimeout(() => { if (here.current) setCopied(false); }, 2000); } };

  if (state === 'sent') return (
    <section data-report="sent">
      <div style={head}>▸ {tt('Report a problem')}</div>
      <div style={{ ...box, borderColor: 'color-mix(in srgb, var(--green) 55%, transparent)' }}>
        <div role="status" style={{ fontFamily: 'var(--fd)', fontSize: '0.95rem', fontWeight: 700, color: 'var(--green)', marginBottom: 6 }}>✓ {tt('Sent. Thank you!')}</div>
        <div style={{ ...note, fontSize: '0.72rem' }}>{tt('Its number is {id}. Once an update fixes it, it says so here.').split('{id}').flatMap((x, i) => (i ? [<bdi key={i} data-report-id="" style={{ fontWeight: 700, color: 'var(--text-1)' }}>{id}</bdi>, x] : [x]))}</div>
        <button type="button" data-report-again="" onClick={() => { setState('write'); ask(); }} style={{ ...big(true, false), marginTop: 14 }}>{tt('Report another problem')}</button>
      </div>
      <Sent list={list} tt={tt}/>
    </section>
  );
  return (
    <section data-report="">
      <div style={head}>▸ {tt('Report a problem')}</div>
      <div style={box}>
        <label htmlFor="ls-report" style={label}>{tt('What went wrong?')}</label>
        <textarea id="ls-report" data-report-said="" value={said} maxLength={2000} rows={5} onChange={(e) => setSaid(e.target.value)} placeholder={tt('For example: my Nano 3S is shown as offline, but it is mining.')} style={{ ...field, resize: 'vertical' }}/>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, margin: '8px 0 14px' }}>
          {pictures.map((u, i) => (
            <span key={u.length + '-' + i} data-report-picture="" style={{ position: 'relative', display: 'block' }}>
              <img src={u} alt="" style={{ display: 'block', width: 74, height: 74, objectFit: 'cover', objectPosition: 'top', border: '1px solid var(--border-hot, var(--border))' }}/>
              <button type="button" data-report-picture-off="" aria-label={tt('Remove the picture')} onClick={() => setPictures((l) => l.filter((_, k) => k !== i))} style={{ position: 'absolute', top: -9, insetInlineEnd: -9, width: 30, height: 30, padding: 0, borderRadius: '50%', border: '1px solid var(--border-hot, var(--border))', background: 'var(--bg-deep)', color: 'var(--text-1)', fontSize: '0.95rem', lineHeight: 1, cursor: 'pointer' }}>×</button>
            </span>
          ))}
          {pictures.length < PICTURES && (<>
            <input ref={file} data-report-file="" type="file" accept="image/*" multiple onChange={add} hidden/>
            <button type="button" data-report-add="" onClick={() => file.current.click()} style={{ ...big(true, false), width: 'auto', flex: pictures.length ? '0 1 auto' : '1 1 100%' }}>+ {tt('Add a picture')}</button>
          </>)}
          {odd && <div role="alert" style={{ ...note, color: 'var(--amber)', flex: '1 1 100%' }}>{tt("This picture can't be opened. Try another one.")}</div>}
        </div>

        <label htmlFor="ls-report-who" style={label}>{tt('Your name on Discord or Reddit, if you want an answer')}</label>
        <input id="ls-report-who" data-report-who="" type="text" value={who} maxLength={80} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setWho(e.target.value)} style={field}/>

        <label style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '14px 0 4px', cursor: 'pointer', fontFamily: 'var(--fd)', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-1)' }}>
          <input type="checkbox" data-report-along="" checked={along} onChange={(e) => setAlong(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--amber)', flex: 'none', margin: 0 }}/>{tt('Add the facts from the app')}
        </label>
        <div style={note}>{tt('Versions, your miners’ models, what is switched on, and the last errors. No addresses, no IPs, no names.')}</div>
        {along && (
          <details data-report-facts="" style={{ marginTop: 8 }}>
            <summary style={{ ...note, color: 'var(--cyan)', cursor: 'pointer', padding: '4px 0' }}>{tt('Read what goes along')}</summary>
            <pre lang="en" dir="ltr" style={{ ...note, fontSize: '0.62rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', background: 'var(--bg-deep)', border: '1px solid var(--border)', padding: '0.6rem', margin: '4px 0 0', maxHeight: 300, overflowY: 'auto' }}>{facts ? factsText(facts.parts) : '…'}</pre>
          </details>
        )}
        {alone && along && <div style={{ ...note, color: 'var(--amber)', marginTop: 8 }}>{tt('Your pool does not answer, so only this page tells something about itself.')}</div>}

        <button type="button" data-report-send="" disabled={!ready} onClick={send} style={{ ...big(ready, true), marginTop: 14 }}>{state === 'sending' ? tt('Sending…') : tt('Send')}</button>
        {(state === 'failed' || state === 'many') && (
          <div role="alert" data-report-failed={state} style={{ margin: '10px 0 0' }}>
            <div style={{ ...note, fontSize: '0.72rem', color: 'var(--amber)', marginBottom: 8 }}>{state === 'many' ? tt('That was a lot of reports. Please try again in an hour.') : tt('It could not be sent. Try again later, or copy it and post it on Discord or Reddit.')}</div>
            {state === 'failed' && <button type="button" data-report-copy="" onClick={copy} style={big(true, false)}>{copied ? tt('COPIED') : tt('Copy for Discord or Reddit')}</button>}
          </div>
        )}
        <div style={{ ...note, marginTop: 10 }}>{tt('Only the maker of LoneStrike can open it. Nothing is sent before you press Send.')}{privateMode ? ' ' + tt('Complete Privacy is on: this one report is all that goes out.') : ''}</div>
      </div>
      <Sent list={list} tt={tt}/>
    </section>
  );
}
