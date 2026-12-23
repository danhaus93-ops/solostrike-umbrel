// News (3.9.25): the pop-up for news written into the release (news.js). It
// opens over the dashboard and closes only with GOT IT, not with a tap beside
// it, so it is read rather than brushed away. The app's own colours: orange
// on LoneStrike, green on LoneStrike Cash (--amber is each theme's accent).
// The news is shown as written: each item is written for one app already, and
// the dashboard's Cash wording (LoneStrike → LoneStrike Cash) would rename the
// stores it names.
//
// 3.9.30: an item can carry an action. The one action is 'join-pulse': a
// button that turns on Pulse broadcasting, as Settings → Pulse does. `pulse`
// says where this pool stands: { on, canJoin, blocked }.
import React, { useState } from 'react';
import { emo } from './steam/Icon.jsx';

function JoinPulse({ pulse, onAction, label, tt }) {
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState(false);
  const [err, setErr] = useState(false);
  const p = pulse || {};
  const box = {display:'block', width:'100%', margin:'0.15rem 0 0.7rem', padding:'0.66rem 0.8rem', boxSizing:'border-box',
    fontFamily:'var(--fd)', fontWeight:700, letterSpacing:'0.14em', fontSize:'0.7rem', textTransform:'uppercase', textAlign:'center'};
  if (p.on || joined) {
    return (
      <div data-ls-news-joined="" style={{...box, color:'var(--green)', border:'1px solid color-mix(in srgb, var(--green) 45%, transparent)',
        background:'color-mix(in srgb, var(--green) 10%, transparent)'}}>
        ✓ {tt("You're on Pulse")}
      </div>
    );
  }
  if (p.blocked) {
    return (
      <p style={{fontFamily:'var(--fm)', fontSize:'0.72rem', lineHeight:1.55, color:'var(--text-3)', margin:'0 0 0.7rem'}}>
        {tt('Pulse is off in Settings → Privacy, so it can’t be joined from here.')}
      </p>
    );
  }
  if (!p.canJoin || !onAction) return null;
  const go = async () => {
    if (busy) return;
    setBusy(true); setErr(false);
    try { await onAction('join-pulse'); setJoined(true); }
    catch (_) { setErr(true); }
    setBusy(false);
  };
  return (
    <>
      <button type="button" data-ls-news-action="join-pulse" onClick={go} disabled={busy}
        style={{...box, cursor: busy ? 'default' : 'pointer', color:'var(--amber)', background:'color-mix(in srgb, var(--amber) 12%, transparent)',
          border:'1px solid var(--amber)'}}>
        {emo('📡')} {busy ? tt('Joining…') : tt(label || 'Join Pulse')}
      </button>
      {err && (
        <p style={{fontFamily:'var(--fm)', fontSize:'0.7rem', color:'var(--red)', margin:'-0.35rem 0 0.7rem'}}>
          {tt('Couldn’t join Pulse from here. Try Settings → Pulse.')}
        </p>
      )}
    </>
  );
}

export default function NewsPopup({ items, onClose, tt = (x) => x, pulse = null, onAction = null }) {
  if (!Array.isArray(items) || !items.length) return null;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="ls-news-title" data-ls-news=""
      style={{position:'fixed', inset:0, zIndex:400, background:'rgba(6,7,8,0.88)',
        backdropFilter:'blur(4px)', WebkitBackdropFilter:'blur(4px)',
        display:'flex', alignItems:'center', justifyContent:'center',
        padding:'calc(env(safe-area-inset-top) + 1rem) 1rem calc(env(safe-area-inset-bottom) + 1rem)'}}>
      {/* width, not maxWidth: global.css caps every element at 100vw with
          !important, which outranks an inline max-width */}
      <div className="ls-pop" style={{background:'var(--bg-surface)', border:'1px solid var(--amber-dim)', width:'min(440px, 100%)',
        maxHeight:'100%', overflowY:'auto', padding:'1.25rem 1.15rem 1.05rem',
        boxShadow:'0 0 40px rgba(0,0,0,0.6), 0 0 28px color-mix(in srgb, var(--amber) 16%, transparent)'}}>
        {items.map((n, i) => (
          <section key={n.id} data-ls-news-item={n.id} style={i ? {marginTop:'1.1rem', paddingTop:'1.1rem', borderTop:'1px solid var(--border)'} : undefined}>
            {n.picture && <img src={n.picture.src} alt={n.picture.alt} draggable={false}
              style={{display:'block', width:'100%', aspectRatio:'2 / 1', objectFit:'cover', borderRadius:6, border:'1px solid var(--border)', margin:'0 0 0.85rem', background:'var(--bg-deep)'}}/>}
            <div style={{fontFamily:'var(--fd)', fontSize:'0.62rem', letterSpacing:'0.22em', textTransform:'uppercase',
              color:'var(--amber)', marginBottom:'0.55rem'}}>{emo('📣')} {tt(n.tag || 'News')}</div>
            <h2 id={i === 0 ? 'ls-news-title' : undefined} style={{fontFamily:'var(--fd)', fontSize:'1.08rem', fontWeight:700,
              letterSpacing:'0.03em', color:'var(--text-1)', margin:'0 0 0.65rem', lineHeight:1.3}}>{n.title}</h2>
            {(n.lines || []).map((l, j) => (
              <p key={j} style={{fontFamily:'var(--fm)', fontSize:'0.76rem', lineHeight:1.6, color:'var(--text-2)', margin:'0 0 0.6rem'}}>{l}</p>
            ))}
            {n.action && n.action.kind === 'join-pulse' && (
              <JoinPulse pulse={pulse} onAction={onAction} label={n.action.label} tt={tt}/>
            )}
            {n.link && n.link.href && (
              <a href={n.link.href} target="_blank" rel="noopener noreferrer"
                style={{fontFamily:'var(--fm)', fontSize:'0.74rem', color:'var(--amber)'}}>{n.link.label || n.link.href} ↗</a>
            )}
          </section>
        ))}
        <button type="button" onClick={onClose}
          style={{width:'100%', marginTop:'0.55rem', padding:'0.78rem', background:'var(--amber)', color:'var(--on-hot, #000)', border:'none',
            fontFamily:'var(--fd)', fontWeight:700, letterSpacing:'0.16em', fontSize:'0.74rem', textTransform:'uppercase', cursor:'pointer'}}>
          {tt('Got it')}
        </button>
      </div>
    </div>
  );
}
