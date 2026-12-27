// Which miner is this? (3.9.34) The picture in a miner's details is a button: it opens
// the list of the miners LoneStrike knows (miner-catalog.js), for one the app can't
// tell, or got wrong. The pick is kept with the app's settings, so every device shows it.
// 3.9.52: first in the list, its owner's own photo of it (MinerPhoto.jsx), and those of their other miners.
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import MinerArt from './MinerArt.jsx';
import MinerPhoto from './MinerPhoto.jsx';
import { TO_PICK, CREW_ART, ART_SCALE, guessModel, minerPhoto, onMinerPick, photosInUse, pickedModel, setMinerModel, setMinerPhoto } from '../miner-catalog.js';
import { askPhoto, photoNow } from '../miner-photos.js';

export function MinerPictureButton({ w, open, onToggle, tt = (x) => x }) {
  return (
    <button type="button" data-miner-pick="" aria-expanded={open} title={tt('Which miner is it?')} aria-label={tt('Which miner is it?')} onClick={onToggle}
      style={{ position: 'relative', background: 'none', border: 0, padding: 0, margin: '1px 4px 9px 0', cursor: 'pointer', flexShrink: 0, lineHeight: 0 }}>
      <MinerArt w={w} size={56}/>
      <span aria-hidden="true" style={{ position: 'absolute', right: -3, bottom: 0, width: 18, height: 18, borderRadius: '50%', background: 'var(--bg-raised)', border: `1px solid ${open ? 'var(--amber)' : 'var(--border-hot)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="var(--amber)" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d="M10.8 2.4l2.8 2.8L5.6 13.2l-3.4.6.6-3.4z"/></svg>
      </span>
    </button>
  );
}

export default function MinerPicker({ w, onDone, tt = (x) => x }) {
  const [busy, setBusy] = useState(null), [failed, setFailed] = useState(false), [own, setOwn] = useState(false);
  const now = pickedModel(w), guess = guessModel(w), photo = minerPhoto(w), others = photosInUse().filter((id) => id !== photo);
  useSyncExternalStore(onMinerPick, () => others.map((id) => (photoNow(id) ? 1 : 0)).join());       // they come one by one
  useEffect(() => { others.forEach(askPhoto); }, [others.join()]);
  const keep = async (body, key, here) => {
    setBusy(key); setFailed(false);
    try {
      const r = await fetch('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      here();                               // here at once; the API's next state says the same
      onDone();
    } catch (e) { setFailed(true); }
    setBusy(null);
  };
  // a model from the list takes a photo's place: its picture is what was tapped
  const pick = (id) => keep({ minerModels: { [w.name]: id }, ...(photo ? { minerPhotos: { [w.name]: null } } : {}) }, id || 'auto', () => { setMinerModel(w.name, id); if (photo) setMinerPhoto(w.name, null); });
  const wear = (id) => keep({ minerPhotos: { [w.name]: id } }, id, () => setMinerPhoto(w.name, id));
  const cell = (id, art, name, small, on) => (
    <button key={id || 'auto'} type="button" data-miner-model={id || 'auto'} aria-pressed={on} disabled={!!busy} onClick={() => pick(id)}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, minWidth: 0, padding: '0.45rem 0.25rem', cursor: 'pointer', borderRadius: 6,
        background: on ? 'rgba(var(--amber-rgb),0.14)' : 'var(--bg-raised)', border: `1px solid ${on ? 'var(--amber)' : 'var(--border)'}`, opacity: busy && busy !== (id || 'auto') ? 0.5 : 1 }}>
      <img src={CREW_ART[art]} width={46} height={46} alt="" draggable={false} loading="lazy" style={{ width: 46, height: 46, objectFit: 'contain', transform: ART_SCALE[art] ? `scale(${ART_SCALE[art]})` : undefined, filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.5))' }}/>
      <span style={{ fontFamily: 'var(--fd)', fontSize: '0.6rem', fontWeight: 600, lineHeight: 1.15, color: on ? 'var(--amber)' : 'var(--text-1)', textAlign: 'center', overflowWrap: 'anywhere' }}>{name}</span>
      {small && <span style={{ fontFamily: 'var(--fm)', fontSize: '0.5rem', lineHeight: 1.15, color: 'var(--text-3)', textAlign: 'center' }}>{small}</span>}
    </button>
  );
  const tile = (on) => ({ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, minWidth: 0, minHeight: 78, padding: '0.45rem 0.25rem', cursor: 'pointer', borderRadius: 6, background: on ? 'rgba(var(--amber-rgb),0.14)' : 'var(--bg-raised)', border: `1px ${on === null ? 'dashed' : 'solid'} ${on || on === null ? 'var(--amber)' : 'var(--border)'}` });
  const under = { fontFamily: 'var(--fd)', fontSize: '0.6rem', fontWeight: 600, lineHeight: 1.15, textAlign: 'center', overflowWrap: 'anywhere' };
  return (
    <div data-miner-models="" style={{ padding: '0.85rem 1.25rem 1rem', borderBottom: '1px solid var(--border)', background: 'var(--bg-deep)' }}>
      <div style={{ fontFamily: 'var(--fd)', fontSize: '0.66rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--amber)', marginBottom: 4 }}>{tt('Which miner is it?')}</div>
      {own ? <MinerPhoto w={w} tt={tt} onBack={() => setOwn(false)} onSaved={onDone}/> : (<>
      <div style={{ fontFamily: 'var(--fm)', fontSize: '0.62rem', color: 'var(--text-2)', lineHeight: 1.45, marginBottom: 8 }}>{tt('Pick it here if the app got it wrong. All your devices show the same.')}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))', gap: 6 }}>
        <button type="button" data-miner-own="" aria-pressed={!!photo} disabled={!!busy} onClick={() => setOwn(true)} style={tile(photo ? true : null)}>
          {photo ? <MinerArt w={{ ...w, status: 'online' }} size={46}/> : <svg width="34" height="34" viewBox="0 0 34 34" fill="none" stroke="var(--amber)" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M17 7v20M7 17h20"/></svg>}
          <span style={{ ...under, color: 'var(--amber)' }}>{photo ? tt('Your own photo') : tt('Add your own photo')}</span>
        </button>
        {others.map((id) => { const p = photoNow(id); return p ? (
          <button key={id} type="button" data-miner-wear={id} disabled={!!busy} onClick={() => wear(id)} style={tile(false)}>
            <img src={p.url} width={46} height={46} alt="" draggable={false} style={{ width: 46, height: 46, objectFit: 'contain', borderRadius: id.startsWith('photo-') ? '15%' : 0 }}/>
            <span style={{ ...under, color: 'var(--text-1)' }}>{tt('Your own photo')}</span>
          </button>) : null; })}
        {cell(null, guess.art, tt('Automatic'), tt(guess.name), !now && !photo)}
        {TO_PICK.map((m) => cell(m.id, m.art, tt(m.name), m.look && tt(m.look), !!now && now.id === m.id && !photo))}
      </div>
      </>)}
      {failed && <div style={{ fontFamily: 'var(--fm)', fontSize: '0.62rem', color: 'var(--red)', marginTop: 8 }}>{tt('That could not be saved. Try again.')}</div>}
    </div>
  );
}
