// Your own photo of a miner (3.9.52): take one with the phone's camera or choose one, move and zoom it in the
// frame, and save. The browser makes a small square picture of it, without what else a phone writes into a photo
// (where it was taken, say), and that goes to the API and stays there (api/src/miner-photos.js).
//
// The camera is the phone's own, through a file field: that works on http://umbrel.local too, where a page may not
// open a camera itself. A picture that is transparent already, like a subject lifted out of a photo on an iPhone,
// is taken whole and stands free like the photos LoneStrike comes with. Any other one the app tries to cut out by
// itself (cutout.js), and its owner says which looks better: the miner alone, or the photo in its frame.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { cutOut } from '../cutout.js';
import { keepPhoto } from '../miner-photos.js';
import { setMinerPhoto } from '../miner-catalog.js';

const SIDE = 480, WORK = 1600, FAR = 6;                // what is saved, what is worked on, how far in one can zoom
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const load = (file) => new Promise((done, no) => { const url = URL.createObjectURL(file), img = new Image(); img.onload = () => { done(img); setTimeout(() => URL.revokeObjectURL(url), 1000); }; img.onerror = () => { URL.revokeObjectURL(url); no(new Error('unreadable')); }; img.src = url; });

// the photo no larger than it has to be, turned by quarters; and whether it is transparent around its middle
function prepare(img, turns = 0) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, WORK / Math.max(w, h)), side = turns % 2 === 1;
  const c = canvas((side ? h : w) * k, (side ? w : h) * k), x = c.getContext('2d');
  x.imageSmoothingQuality = 'high'; x.translate(c.width / 2, c.height / 2); x.rotate((turns * Math.PI) / 2); x.drawImage(img, (-w * k) / 2, (-h * k) / 2, w * k, h * k);
  return c;
}
// where something is in a transparent picture: [x, y, w, h], or null when it isn't one
function subject(c) {
  const n = 200, k = n / Math.max(c.width, c.height), s = canvas(c.width * k, c.height * k), x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, s.width, s.height);
  const d = x.getImageData(0, 0, s.width, s.height).data; let x0 = s.width, y0 = s.height, x1 = -1, y1 = -1, clear = 0;
  for (let y = 0; y < s.height; y++) for (let a = 0; a < s.width; a++) { if (d[(y * s.width + a) * 4 + 3] < 40) clear++; else { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  return x1 < 0 || clear < s.width * s.height * 0.08 ? null : [x0 / k, y0 / k, (x1 - x0 + 1) / k, (y1 - y0 + 1) / k];
}
// a miner alone, in the middle of its square, with the same thin light around it that LoneStrike's own photos have
function free(x, S, p) {
  const [a, b, w, h] = p.box, k = (S * 0.95) / Math.max(w, h);
  x.save(); x.shadowColor = 'rgba(214,224,232,.6)'; x.shadowBlur = S / 130; x.drawImage(p.c, a, b, w, h, (S - w * k) / 2, (S - h * k) / 2, w * k, h * k); x.restore();
}
// as the browser can: WebP, or else (Safari) JPEG for a photo, and PNG, a little smaller, for a transparent one
const pack = async (draw, clear) => {
  for (const [side, type, q] of clear ? [[SIDE, 'image/webp', 0.88], [400, 'image/png'], [300, 'image/png']] : [[SIDE, 'image/webp', 0.86], [SIDE, 'image/jpeg', 0.86]]) {
    const c = canvas(side, side); draw(c); const b = await new Promise((r) => c.toBlob(r, type, q));
    if (b && b.type === type && b.size < 390 * 1024) return b;
  }
  throw new Error('no picture');
};

// one of the two to choose from, as it will look
function Look({ draw, free, name, disabled, onClick }) {
  const c = useRef(null); useEffect(() => { draw(c.current); }, [draw]);
  return (
    <button type="button" data-photo-look={free ? 'cut' : 'photo'} disabled={disabled} onClick={onClick} style={{ flex: '1 1 0', minWidth: 0, padding: 10, cursor: 'pointer', borderRadius: 8, background: 'var(--bg-raised)', border: '1px solid var(--border-hot)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <canvas ref={c} width={300} height={300} aria-hidden="true" style={{ display: 'block', width: '100%', maxWidth: 150, aspectRatio: '1', borderRadius: free ? 0 : '15%' }}/>
      <span style={{ fontFamily: 'var(--fd)', fontSize: '0.68rem', fontWeight: 600, lineHeight: 1.2, color: 'var(--amber)', overflowWrap: 'anywhere' }}>{name}</span>
    </button>
  );
}

export default function MinerPhoto({ w, onSaved, onBack, tt = (x) => x }) {
  const camera = useRef(null), library = useRef(null), view = useRef(null), src = useRef(null), alone = useRef(null), at = useRef({ x: 0, y: 0, z: 1 }), fingers = useRef(new Map());
  const [ready, setReady] = useState(null), [zoom, setZoom] = useState(1), [note, setNote] = useState(''), [busy, setBusy] = useState(false);      // ready: 'photo' | 'cut', and 'choose' between the two
  const touch = navigator.maxTouchPoints > 0;             // a phone or a tablet: it has a camera to open

  // the square of the photo the frame shows, always inside the photo
  const frame = () => { const c = src.current.c, s = Math.min(c.width, c.height) / at.current.z; return { s, x: Math.min(c.width - s, Math.max(0, at.current.x - s / 2)), y: Math.min(c.height - s, Math.max(0, at.current.y - s / 2)) }; };
  const draw = useCallback((to) => {
    const x = to.getContext('2d'), S = to.width, p = src.current; if (!p) return;
    x.clearRect(0, 0, S, S); x.imageSmoothingQuality = 'high';
    if (p.box) return free(x, S, p);
    const f = frame(); x.drawImage(p.c, f.x, f.y, f.s, f.s, 0, 0, S, S);
  }, []);
  const drawAlone = useCallback((to) => { const x = to.getContext('2d'); x.clearRect(0, 0, to.width, to.width); x.imageSmoothingQuality = 'high'; free(x, to.width, alone.current); }, []);
  const show = useCallback(() => { if (view.current && src.current) draw(view.current); }, [draw]);
  useEffect(show, [ready, show]);

  const settle = () => { const f = frame(); at.current.x = f.x + f.s / 2; at.current.y = f.y + f.s / 2; };
  const zoomTo = (z, px = 0.5, py = 0.5) => {           // px, py: the point of the frame that stays where it is
    const f = frame(), X = f.x + f.s * px, Y = f.y + f.s * py; at.current.z = Math.min(FAR, Math.max(1, z));
    const s = Math.min(src.current.c.width, src.current.c.height) / at.current.z; at.current.x = X + s * (0.5 - px); at.current.y = Y + s * (0.5 - py); settle(); setZoom(at.current.z); show();
  };
  const move = (dx, dy) => { const f = frame(); at.current.x -= dx * f.s; at.current.y -= dy * f.s; settle(); show(); };       // in parts of the frame

  const take = async (e) => {
    const file = e.target.files && e.target.files[0]; e.target.value = ''; if (!file) return;
    setNote('');
    try { const img = await load(file), c = prepare(img), box = subject(c); src.current = { img, turns: 0, c, box }; at.current = { x: c.width / 2, y: c.height / 2, z: 1 }; setZoom(1); setReady(box ? 'cut' : 'photo'); show(); }
    catch (err) { setNote(tt("This picture can't be opened. Try another one.")); }
  };
  const turn = () => { const p = src.current, f = frame(), c = p.c, u = (f.x + f.s / 2) / c.width, v = (f.y + f.s / 2) / c.height; p.turns = (p.turns + 1) % 4; p.c = prepare(p.img, p.turns); p.box = p.box && subject(p.c); at.current.x = (1 - v) * p.c.width; at.current.y = u * p.c.height; settle(); show(); };
  // the miner out of what the frame shows; when there is no telling it from the room, the photo it is
  const next = async () => {
    setBusy(true); setNote('');
    await new Promise((r) => setTimeout(r, 60));                       // the button says so first: it takes a moment
    let ok = false;
    try { const c = canvas(SIDE, SIDE), x = c.getContext('2d', { willReadFrequently: true }); draw(c); const d = x.getImageData(0, 0, SIDE, SIDE), share = cutOut(d.data, SIDE); x.putImageData(d, 0, 0); const box = subject(c); if (share > 0.04 && share < 0.88 && box) { alone.current = { c, box }; ok = true; } } catch (e) { /* then without */ }
    if (!ok) return save(false);
    setBusy(false); setReady('choose');
  };
  const save = async (cut) => {
    setBusy(true); setNote('');
    try {
      const blob = await pack(ready === 'choose' && cut ? drawAlone : draw, cut);
      const r = await fetch(`/api/miner-photos?miner=${encodeURIComponent(w.name)}${cut ? '&cut=1' : ''}`, { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob }), said = await r.json().catch(() => ({}));
      if (!r.ok || !said.id) throw new Error(said.error || 'HTTP ' + r.status);
      await keepPhoto(said.id, blob); setMinerPhoto(w.name, said.id);                 // here at once; the API's next state says the same
      onSaved();
    } catch (err) { setNote(err.message === 'too-many' ? tt('There is room for 24 photos. Take one off another miner first.') : tt('That could not be saved. Try again.')); setBusy(false); }
  };

  const on = {
    onPointerDown: (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); fingers.current.set(e.pointerId, [e.clientX, e.clientY]); },
    onPointerMove: (e) => {
      const f = fingers.current, was = f.get(e.pointerId); if (!was || ready !== 'photo') return;
      const r = e.currentTarget.getBoundingClientRect(), now = [e.clientX, e.clientY], other = [...f].find(([id]) => id !== e.pointerId); f.set(e.pointerId, now);
      if (!other) return move((now[0] - was[0]) / r.width, (now[1] - was[1]) / r.height);
      // two fingers: apart or together zooms around the middle between them, and both together move it
      const [ox, oy] = other[1], far = (p) => Math.hypot(p[0] - ox, p[1] - oy) || 1, mid = (p) => [((p[0] + ox) / 2 - r.left) / r.width, ((p[1] + oy) / 2 - r.top) / r.height], a = mid(was), b = mid(now);
      move(b[0] - a[0], b[1] - a[1]); zoomTo((at.current.z * far(now)) / far(was), b[0], b[1]);
    },
    onPointerUp: (e) => fingers.current.delete(e.pointerId), onPointerCancel: (e) => fingers.current.delete(e.pointerId),
    onKeyDown: (e) => {
      const k = { ArrowLeft: [0.05, 0], ArrowRight: [-0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key];
      if (ready !== 'photo') return; if (k) { e.preventDefault(); move(...k); } else if (e.key === '+' || e.key === '=') zoomTo(at.current.z * 1.15); else if (e.key === '-') zoomTo(at.current.z / 1.15);
    },
  };
  // the wheel, not passive: the page behind must not scroll along
  useEffect(() => {
    const v = view.current; if (!v || ready !== 'photo') return undefined;
    const wheel = (e) => { e.preventDefault(); const r = v.getBoundingClientRect(); zoomTo(at.current.z * Math.exp(-e.deltaY / 400), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
    v.addEventListener('wheel', wheel, { passive: false }); return () => v.removeEventListener('wheel', wheel);
  }, [ready]);

  const btn = (main) => ({ flex: '1 1 0', minWidth: 0, minHeight: 44, padding: '0.55rem 0.5rem', cursor: 'pointer', borderRadius: 6, fontFamily: 'var(--fd)', fontSize: '0.7rem', fontWeight: 600, lineHeight: 1.2, letterSpacing: '0.03em',
    background: main ? 'var(--amber)' : 'var(--bg-raised)', color: main ? 'var(--bg-deep)' : 'var(--text-1)', border: `1px solid ${main ? 'var(--amber)' : 'var(--border-hot)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, overflowWrap: 'anywhere' });
  const Camera = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" style={{ flex: 'none' }}><path d="M3 8.5h4l1.7-2.8h6.6L17 8.5h4v11H3z"/><circle cx="12" cy="13.6" r="3.6"/></svg>;
  const Pictures = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" style={{ flex: 'none' }}><rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M3.5 17l5-5 4 4 3-2.6 5 4.4"/><circle cx="15.6" cy="9" r="1.5"/></svg>;
  const small = { fontFamily: 'var(--fm)', fontSize: '0.62rem', color: 'var(--text-2)', lineHeight: 1.45 };
  return (
    <div data-miner-photo={ready || 'start'}>
      <input ref={camera} data-photo-camera="" type="file" accept="image/*" capture="environment" onChange={take} hidden/>
      <input ref={library} data-photo-library="" type="file" accept="image/*" onChange={take} hidden/>
      {ready === 'choose' && (<>
        <div style={{ ...small, marginBottom: 8 }}>{tt('Which one do you like better?')}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Look draw={drawAlone} free name={tt('Cut out')} disabled={busy} onClick={() => save(true)}/>
          <Look draw={draw} name={tt('With its background')} disabled={busy} onClick={() => save(false)}/>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}><button type="button" data-photo-frame="" disabled={busy} onClick={() => { setReady('photo'); setNote(''); }} style={btn(false)}>{busy ? tt('Saving…') : tt('Back')}</button></div>
      </>)}
      {ready && ready !== 'choose' && (<>
        <canvas ref={view} width={SIDE} height={SIDE} tabIndex={0} role="img" aria-label={tt('Your own photo')} {...on}
          style={{ display: 'block', width: 'min(100%, 300px)', aspectRatio: '1', margin: '0 auto', borderRadius: ready === 'cut' ? 10 : '15%', background: ready === 'cut' ? 'var(--bg-raised)' : '#000', border: '1px solid var(--border-hot)', boxSizing: 'border-box', touchAction: ready === 'photo' ? 'none' : 'auto', cursor: ready === 'photo' ? 'grab' : 'default' }}/>
        {ready === 'photo' && (<>
          <div style={{ ...small, textAlign: 'center', margin: '8px 0 4px' }}>{tt('Move and zoom it until your whole miner just fits in the frame.')}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, maxWidth: 300, margin: '0 auto 10px' }}>
            <input type="range" min={0} max={100} step={1} value={Math.round((Math.log(zoom) / Math.log(FAR)) * 100)} onChange={(e) => zoomTo(FAR ** (Number(e.target.value) / 100))} aria-label={tt('Zoom')} style={{ flex: 1, minWidth: 0, height: 32, accentColor: 'var(--amber)' }}/>
            <button type="button" data-photo-turn="" onClick={turn} title={tt('Turn it')} aria-label={tt('Turn it')} style={{ ...btn(false), flex: 'none', width: 44, padding: 0 }}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20.5 3v4.5H16"/></svg></button>
          </div>
        </>)}
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <button type="button" data-photo-again="" disabled={busy} onClick={() => { setReady(null); setNote(''); }} style={btn(false)}>{tt('Another photo')}</button>
          {ready === 'cut' ? <button type="button" data-photo-save="" disabled={busy} onClick={() => save(true)} style={btn(true)}>{busy ? tt('Saving…') : tt('Save')}</button>
            : <button type="button" data-photo-next="" disabled={busy} onClick={next} style={btn(true)}>{busy ? tt('Cutting it out…') : tt('Continue')}</button>}
        </div>
      </>)}
      {!ready && (<>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {touch && <button type="button" onClick={() => camera.current.click()} style={{ ...btn(true), flex: '1 1 130px' }}>{Camera}{tt('Take a photo')}</button>}
          <button type="button" onClick={() => library.current.click()} style={{ ...btn(!touch), flex: '1 1 130px' }}>{Pictures}{tt('Choose a photo')}</button>
        </div>
        <div style={{ ...small, marginTop: 8 }}>{tt('It stays on your node, and all your devices show it.')}</div>
      </>)}
      {note && <div role="alert" style={{ ...small, color: 'var(--red)', marginTop: 8 }}>{note}</div>}
      {!busy && <button type="button" data-photo-back="" onClick={onBack} style={{ ...small, background: 'none', border: 0, padding: '10px 0 2px', cursor: 'pointer', textDecoration: 'underline', color: 'var(--text-2)' }}>{tt('Back to the list')}</button>}
    </div>
  );
}
