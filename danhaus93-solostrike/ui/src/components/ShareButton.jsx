// "Share" (3.9.51): draws the picture (share-picture.js) and holds it up over the page. An app on
// Umbrel is opened over plain http, where a phone has no share sheet for it: there the picture is
// saved with a button, or held with a finger, which puts it among the photos.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IS_CASH } from '../coin.js';
import '../styles/trophies.css';

export const ShareIcon = ({ size = 13 }) => <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block', flex: 'none' }}><path d="M8 10V1.8M5 4.4 8 1.5l3 2.9M4.6 7H3v7.2h10V7h-1.6"/></svg>;
export const fileName = (kind) => `${IS_CASH ? 'lonestrike-cash' : 'lonestrike'}-${kind}.png`;
const isTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;

// pic: { url, blob, name }
export function SharePicture({ pic, onClose, tt = (x) => x }) {
  const [msg, setMsg] = useState(''), close = useRef(null), file = typeof File !== 'undefined' ? new File([pic.blob], pic.name, { type: 'image/png' }) : null;
  const sheet = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
  useEffect(() => {
    if (close.current) close.current.focus({ preventScroll: true });
    const key = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, []);
  const save = () => {
    const a = document.createElement('a'); a.href = pic.url; a.download = pic.name; document.body.appendChild(a); a.click(); a.remove(); setMsg(tt('Saved'));
  };
  return createPortal(
    <div className="sh-over" data-share-picture={pic.name} role="dialog" aria-label={tt('Share')} onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <img src={pic.url} alt={tt('Picture to share')} data-share-img=""/>
      {isTouch() && <p>{tt('Hold the picture with your finger to put it among your photos.')}</p>}
      <div className="tr-acts">
        {sheet && <button type="button" className="ls-btn main" onClick={() => navigator.share({ files: [file] }).catch(() => {})}>{tt('Share')}</button>}
        <button type="button" className={`ls-btn${sheet ? '' : ' main'}`} data-share-save="" onClick={save}>{msg || tt('Save')}</button>
        <button ref={close} type="button" className="ls-btn" data-share-close="" onClick={onClose}>{tt('Close')}</button>
      </div>
    </div>, document.body);
}

// draw: () => a canvas, or a promise of one; kind: for the file's name
export default function ShareButton({ kind, draw, tt = (x) => x, className = 'ls-btn main', children, ...rest }) {
  const [pic, setPic] = useState(null), [busy, setBusy] = useState(false), [bad, setBad] = useState(false);
  const url = pic && pic.url; useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const go = async (e) => {
    e.stopPropagation(); if (busy) return; setBusy(true); setBad(false);
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const c = await draw(), blob = c && await new Promise((r) => c.toBlob(r, 'image/png')); if (!blob) throw new Error('no picture');
      setPic({ url: URL.createObjectURL(blob), blob, name: fileName(kind) });
    } catch (_) { setBad(true); }
    setBusy(false);
  };
  return (<>
    <button type="button" className={className} data-share={kind} disabled={busy} onClick={go} aria-label={children ? tt('Share') : undefined} title={bad ? tt('Sharing isn’t available here') : undefined} {...rest}>{children || (bad ? tt('Sharing isn’t available here') : tt('Share'))}</button>
    {pic && <SharePicture pic={pic} tt={tt} onClose={() => setPic(null)}/>}
  </>);
}
