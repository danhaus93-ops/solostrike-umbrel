// The trophy room (3.9.51): what this pool has reached, on shelves, painted for it. Gavin (Dec 26,
// having seen the previews): "What should gemini draw", and the two sheets he sent. A tap takes a
// trophy down; the ones to come stand there in the dark, with how far it is to them.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Card, useBox } from './kit.jsx';
import { calm } from '../steam/calm.js';
import { CELL, FOOT, trophyArt, trophyPicture } from '../../trophy-art.js';
import { loadSeen, shelf } from '../../trophies.js';
import { drawTrophy } from '../../share-picture.js';
import { when } from '../../words.js';
import { ltr } from './num.js';
import ShareButton from '../ShareButton.jsx';
import useEscape from '../../hooks/useEscape.js';
import '../../styles/trophies.css';

const [W, H] = CELL, LOW = { shield: 30, crown: 30, target: 30, block: 30 }, WIDE = { pick: 68, shield: 68, crown: 76, target: 70, block: 70 };
// how wide a word is on the plate, in ems of the size it is set in
const ems = (s) => [...String(s).replace(/[\u2066\u2069]/g, '')].reduce((n, c) => n + (/[\u1100-\uffdc]/.test(c) ? 1.02 : /[\u0400-\u04ff]/.test(c) ? 0.74 : /[\u0600-\u06ff\u0900-\u097f\u0e00-\u0e7f]/.test(c) ? 0.56 : c === ' ' ? 0.3 : 0.68), 0);

// One trophy on its base, all to the same scale. off: not reached yet
export function Cup({ id, plate = '', off = false, label, ...rest }) {
  const a = trophyArt(id), [pic, setPic] = useState(a.glass && !off ? null : a);
  useEffect(() => {
    if (!a.glass || off) { setPic(a); return undefined; }
    let on = true; trophyPicture(id).then((p) => { if (on) setPic(p || a); }); return () => { on = false; };
  }, [id, off, a.url]);
  const low = LOW[id] || 26.5, size = Math.min(14, (WIDE[id] || 55) / Math.max(1, ems(plate)));
  return (
    <svg className={`tr-cup${off ? ' off' : ''}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label || plate} data-cup={id} {...rest}>
      <ellipse cx={W / 2} cy={FOOT} rx={id === 'crown' ? 114 : 92} ry="8" fill="url(#trShade)"/>
      {pic && <image href={pic.url} x={W / 2 - pic.cx} y={FOOT - pic.h} width={pic.w} height={pic.h}/>}
      <g textAnchor="middle" fontFamily="var(--fd)" fontWeight="700" fontSize={size.toFixed(1)}>
        <text x={W / 2} y={FOOT - low + size * 0.36 + 0.8} fill="#fff" fillOpacity=".45">{plate}</text>
        <text x={W / 2} y={FOOT - low + size * 0.36} fill="#241503">{plate}</text>
      </g>
    </svg>
  );
}
export const Shade = () => <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}><defs><radialGradient id="trShade"><stop offset="0" stopColor="#000" stopOpacity=".75"/><stop offset="1" stopColor="#000" stopOpacity="0"/></radialGradient></defs></svg>;

const day = (t, year = false) => when(t, { month: 'short', day: 'numeric', ...(year || new Date(t).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : null) });
// where that is too wide (from New Year's Day on, last year's dates have their year with them, and ran into each other on a
// phone held sideways): without the year as long as it can only be one, else the month and the year
export const brief = (t, now = Date.now()) => when(t, now - t < 300 * 86400e3 ? { month: 'short', day: 'numeric' } : { month: 'short', year: 'numeric' });
// what it says under a trophy that is taken down
export function since(x, tt) {
  if (!x.got) return tt('Not yet: {t}').replace('{t}', x.text);
  if (!x.at) return tt('Yours since before there was a trophy room');
  return tt(x.by ? 'Yours since {date} or earlier' : 'Yours since {date}').replace('{date}', day(x.at, true));
}

// How wide each of these words is, in the letters this look sets them in: rem high, of its face --fd or --fm. Counted
// by its letters the longest name seemed to need a second line where it fits on one, and every date stood a line too
// low (3.9.52)
let ruler = null;
function useWidths(names, box, there, rem, face, weight) {
  const [px, set] = useState(null), look = typeof document === 'undefined' ? '' : document.documentElement.dataset.theme;
  useLayoutEffect(() => {
    let on = true;
    const read = () => {
      if (!on || !box.current) return;
      ruler = ruler || document.createElement('canvas').getContext('2d'); if (!ruler) return;
      ruler.font = `${weight} ${(rem * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16)).toFixed(2)}px ${getComputedStyle(box.current).getPropertyValue(face) || 'sans-serif'}`;
      set(names.map((n) => ruler.measureText(n).width));
    };
    read(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(read);
    return () => { on = false; };
  }, [names.join('|'), look, there]);
  return px && px.length === names.length ? px : names.map((n) => n.length * rem * 9.5);      // before it was read: a guess
}

// How the twelve stand in a box of w by h: the way that lets them be largest. widest: the widest name, in px. two: it
// needs two lines; one that is only a little too wide for one is set a little smaller instead (LEAST)
const LEAST = 0.88, room = (cw) => cw - 5;
export function layout(w, h, widest) {
  let best = null;
  for (const cols of [3, 4, 6, 12]) {
    const rows = 12 / cols, cw = w / cols, two = widest * LEAST > room(cw), text = (two ? 25 : 13) + 15, ch = h / rows, size = Math.min(cw * 0.99, (ch - text - 14) * (W / H));
    if (!best || size > best.size + 1) best = { cols, rows, size, two, text: true };
  }
  if (best.size >= 34) return best;
  for (const cols of [6, 12]) { const size = Math.min((w / cols) * 0.99, (h / (12 / cols) - 14) * (W / H)); if (size > best.size + 1) best = { cols, rows: 12 / cols, size, two: false, text: false }; }      // no room for words
  return best;
}

// On two lines a name is as wide as the wider of them, wherever it may break. "Самый удачливый Striker" broke after its
// first word and lost its last one: a little smaller, it stands on two (3.9.53)
export const halves = (s) => { const w = String(s).split(' '); return w.slice(1).map((_, i) => [w.slice(0, i + 1).join(' '), w.slice(i + 1).join(' ')]); };
const anywhere = /[\u0e00-\u0e7f\u3000-\ud7af]/;      // languages that need no space to break a line

// Taken down: large, turning a little in the light
export function Close({ x, onClose, fresh = false, who = '', tt }) {
  const back = useRef(null); useEffect(() => { if (back.current) back.current.focus({ preventScroll: true }); }, []);
  useEscape(onClose);
  return (
    <div className="tr-veil" data-trophy-open={x.id} role="dialog" aria-label={x.name} ref={back} tabIndex={-1}>
      {!calm() && x.got && <i className="tr-ray" aria-hidden="true"/>}
      {fresh && <div className="tr-new">{tt('New trophy!')}</div>}
      <div className={`tr-big${calm() || !x.got ? '' : fresh ? ' drop' : ' sway'}`}><Cup id={x.id} plate={x.plate} off={!x.got} label={x.name}/></div>
      <h3>{x.name}{x.n > 1 ? <> {ltr(`×${x.n}`)}</> : null}</h3>
      <p>{fresh && who ? tt('Thanks to {who}.').replace('{who}', who) : fresh ? null : since(x, tt)}{!fresh && x.got && who ? <><br/>{tt('Thanks to {who}.').replace('{who}', who)}</> : null}</p>
      <div className="tr-acts">
        {x.got && <ShareButton kind={`trophy-${x.id}`} draw={() => drawTrophy({ ...x, who, at: x.by ? null : x.at }, tt)} tt={tt}/>}
        <button type="button" className="ls-btn" data-trophy-back="" onClick={onClose}>{tt(fresh ? 'Put it on the shelf' : 'Put it back')}</button>
      </div>
    </div>
  );
}

export default function TrophyCard({ state, nameOf = (x) => x, tt = (x) => x }) {
  const list = useMemo(() => shelf(state, tt), [state, tt]), n = list.filter((x) => x.got).length, [open, setOpen] = useState(null), [box, w, h] = useBox();      // open: { id, card }, the card it covers
  // the first time this browser sees the shelf they come down on it one by one
  const [first] = useState(() => !calm() && !loadSeen());
  const said = (t) => `${t.name}${t.n > 1 ? ` ×${t.n}` : ''}`, wide = useWidths(list.map(said), box, w > 0, 0.6, '--fd', 600), far = useWidths(list.map((t) => (!t.got ? t.text : t.at ? day(t.at) : '')), box, w > 0, 0.52, '--fm', 400), near = useWidths(list.map((t) => (t.got && t.at ? brief(t.at) : '')), box, w > 0, 0.52, '--fm', 400);
  const cuts = list.map((t) => halves(said(t))), parts = useWidths(cuts.flat(2), box, w > 0, 0.6, '--fd', 600);
  let at = 0; const narrow = cuts.map((c, i) => Math.min(wide[i] * (anywhere.test(list[i].name) ? 0.62 : 1), ...c.map(() => Math.max(parts[at++], parts[at++]))));
  const L = w > 0 && h > 60 ? layout(w, h, Math.max(...wide)) : null, x = open && list.find((t) => t.id === open.id);
  if (!state) return <Card id="trophies" title={tt('Trophy room')}><div className="lc-empty">{tt('Collecting data…')}</div></Card>;
  return (
    <Card id="trophies" title={tt('Trophy room')} right={<span className="lc-hr" style={{ color: 'var(--text-2)' }}>{tt('{n} of {m}').replace('{n}', n).replace('{m}', list.length)}</span>}>
      <Shade/>
      <div className="lc-grow" ref={box}>
        {L && (
          <div className={`tr-room${first ? ' first' : ''}`} data-cols={L.cols} style={{ '--tw': `${L.size.toFixed(1)}px` }}>
            {Array.from({ length: L.rows }, (_, r) => (
              <div key={r} className="tr-shelf" style={{ gridTemplateColumns: `repeat(${L.cols}, minmax(0, 1fr))` }}>
                {list.slice(r * L.cols, (r + 1) * L.cols).map((t, i, _, k = r * L.cols + i, fit = room(w / L.cols) / (L.two ? narrow[k] * 1.02 : wide[k])) => (
                  <button key={t.id} type="button" className={`tr${t.got ? '' : ' no'}`} data-trophy={t.id} data-got={t.got || undefined} style={{ '--i': k }} onClick={(e) => setOpen({ id: t.id, card: e.currentTarget.closest('.lc') })}>
                    <Cup id={t.id} plate={t.plate} off={!t.got} label={t.name}/>
                    {L.text && <b className={L.two ? 'two' : undefined} style={fit < 1 ? { fontSize: `calc(.6rem * ${Math.max(0.7, fit).toFixed(3)})` } : undefined}>{said(t)}</b>}
                    {L.text && (t.got ? (!t.at ? <small>✓</small> : far[k] <= w / L.cols - 7 ? <small>{day(t.at)}</small> : <small style={{ fontSize: `calc(.52rem * ${Math.min(1, (w / L.cols - 7) / Math.max(1, near[k])).toFixed(3)})` }}>{brief(t.at)}</small>) : <small style={{ fontSize: `calc(.52rem * ${Math.min(1, (w / L.cols - 7) / Math.max(1, far[k])).toFixed(3)})` }}>{t.text}{t.p > 0 && <i className="tr-pg"><i style={{ width: `${(t.p * 100).toFixed(1)}%` }}/></i>}</small>)}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
      {x && createPortal(<Close x={x} who={x.who ? nameOf(x.who) : ''} tt={tt} onClose={() => setOpen(null)}/>, open.card)}
    </Card>
  );
}
