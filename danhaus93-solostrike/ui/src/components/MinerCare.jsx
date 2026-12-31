// Settings → My miners: a miner that hangs is started again (3.9.51; api/src/miner-care.js does it),
// and the few words the Crew card has for that. Gavin saw it as a preview on Dec 26: "A miner hangs
// at 3 am. The app restarts it and you read about it at breakfast."
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { when, word } from '../words.js';
import { emo } from './steam/Icon.jsx';

const DAY = 86400e3;
// care: what the pool says it did, { doing: { name: { phase, tries, hashing } }, past: [{ name, at, ok, tookMs }] }
export const careWeek = (care, name, now = Date.now()) => ((care && care.past) || []).filter((h) => h && now - h.at < 7 * DAY && (!name || h.name === name));
// what stands in place of "offline" while a miner is being looked after; null: nothing special
export const careWord = (care, name) => { const d = care && care.doing && care.doing[name]; return !d ? null : d.phase === 'stuck' ? 'needs you' : d.phase === 'back' ? null : d.phase === 'power' ? 'power is off…' : d.hashing ? 'hashing again…' : 'restarting…'; };
// none: the word when there is nothing special
export function OffWord({ care, name, tt = word, none = 'offline' }) {
  const k = careWord(care, name), ref = useRef(null), text = tt(k || none);
  // It stands where there is room for a hashrate. In some languages it is longer than one, and some phones' letters
  // are wide: then it is written smaller, on one line
  useLayoutEffect(() => {
    if (!k) return undefined;
    const fit = () => {
      const e = ref.current, box = e && e.parentElement; if (!box) return; e.style.fontSize = '';
      const c = getComputedStyle(box), room = box.clientWidth - (parseFloat(c.paddingLeft) || 0) - (parseFloat(c.paddingRight) || 0), wide = e.offsetWidth;
      if (room > 30 && wide > room) e.style.fontSize = `${Math.max(0.55, (room / wide) * 0.98).toFixed(3)}em`;
    };
    fit(); window.addEventListener('resize', fit); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); return () => window.removeEventListener('resize', fit);
  }, [k, text]);
  return <span ref={ref} data-care={k || none} data-sign={k ? (k === 'needs you' ? '⚠' : k === 'power is off…' ? '⚡' : '↻') : undefined} title={k ? tt(k) : undefined} style={k ? { color: k === 'needs you' ? 'var(--red)' : 'var(--warm)', display: 'inline-block', whiteSpace: 'nowrap' } : undefined}>{text}</span>;
}
export const tookWords = (ms, tt = word) => (!(ms > 0) ? '' : ms < 120e3 ? tt('{n} seconds').replace('{n}', Math.max(1, Math.round(ms / 1000))) : tt('{n} minutes').replace('{n}', Math.round(ms / 60e3)));

// On the Crew card, beside how many are online: how many times one was started again this week
export function CareCount({ care, tt = word }) {
  const n = careWeek(care).filter((h) => h.ok).length;
  return n > 0 ? <span data-care-count={n} title={tt('Miners restarted this week: {n}').replace('{n}', n)} style={{ marginRight: 9, whiteSpace: 'nowrap', color: 'var(--text-2)' }}>{emo('🔧')} {n}</span> : null;
}

// the times one was restarted: whose, when, and whether that helped. names: only for a list of several
function CareList({ past, care = null, nameOf = null, tt }) {
  return past.map((h) => (
    <div key={`${h.name}${h.at}`} style={{ ...note, display: 'flex', gap: 12, justifyContent: 'space-between', alignItems: 'baseline', padding: '3px 0' }}>
      <span style={{ flex: '0 1 auto', minWidth: 0 }}>
        {nameOf && <span style={{ display: 'block', color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nameOf(h.name)}</span>}
        <span style={{ whiteSpace: 'nowrap', fontSize: nameOf ? '0.6rem' : undefined }}>{when(h.at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
      </span>
      <span style={{ textAlign: 'end', color: h.ok ? 'var(--green)' : h.ok === false ? 'var(--red)' : 'var(--text-2)' }}>{h.how === 'power' && emo('⚡ ')}{h.ok ? (h.tookMs > 0 ? tt('back after {t}').replace('{t}', tookWords(h.tookMs, tt)) : tt('online')) : h.ok === false ? tt('did not help') : tt(careWord(care, h.name) || 'restarting…')}</span>
    </div>
  ));
}

// On a miner's own page, when there is something to say
export function CareLines({ care, name, tt = word, title }) {
  const past = [...careWeek(care, name)].reverse().slice(0, 3), now = care && care.doing && care.doing[name];
  return past.length ? <div data-care-lines="" style={{ marginBottom: '1rem' }}><div style={title}>▸ {tt('Miner restarted')}</div><CareList past={past} care={care} tt={tt}/>{now && now.hashing && <div data-care-hashing="" style={{ ...note, color: 'var(--text-1)', marginTop: 4 }}>{tt('It is hashing again. Only its first share is still missing.')}</div>}</div> : null;
}

const box = { padding: '0.75rem 0.8rem', background: 'var(--bg-raised)', border: '1px solid var(--border)', marginBottom: '0.9rem' };
const note = { fontFamily: 'var(--fm)', fontSize: '0.66rem', color: 'var(--text-2)', lineHeight: 1.5 };
const MINUTES = [5, 10, 20, 30, 60];

export default function MinerCareSection({ settings, care, save, nameOf = (x) => x, tt = word }) {
  const [mine, setMine] = useState(null), [err, setErr] = useState(''), timer = useRef(0);
  const now = { restart: false, afterMin: 10, ...(settings || {}), ...(mine || {}) }, past = [...careWeek(care)].reverse().slice(0, 5);
  useEffect(() => () => clearTimeout(timer.current), []);
  const set = async (v) => {
    setErr(''); setMine({ ...now, ...v });
    try { await save({ care: v }); timer.current = setTimeout(() => setMine(null), 8000); } catch (e) { setMine(null); setErr(tt('Did not work. Try again.')); }      // until the pool says the same
  };
  return (
    <section data-miner-care="">
      <div style={{ fontFamily: 'var(--fd)', fontSize: '0.62rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--amber)', marginBottom: '0.5rem' }}>▸ {tt('Miner care')}</div>
      <div style={box}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ flex: 1, minWidth: 0, fontFamily: 'var(--fd)', fontSize: '0.82rem', fontWeight: 700, color: now.restart ? 'var(--cyan)' : 'var(--text-1)', lineHeight: 1.3 }}>{tt('Restart a miner that hangs')}</div>
          <button type="button" role="switch" aria-checked={!!now.restart} aria-label={tt('Restart a miner that hangs')} data-care-switch="" onClick={() => set({ restart: !now.restart })}
            style={{ width: 46, height: 26, borderRadius: 13, background: now.restart ? 'var(--cyan)' : 'var(--bg-deep)', border: '1px solid var(--border)', position: 'relative', cursor: 'pointer', flexShrink: 0, padding: 0 }}>
            <span style={{ position: 'absolute', top: 2, left: now.restart ? 22 : 2, width: 20, height: 20, borderRadius: '50%', background: now.restart ? 'var(--on-hot, #000)' : 'var(--text-2)', transition: 'left 0.2s' }}/>
          </button>
        </div>
        <div style={{ ...note, marginTop: 8 }}>{tt('For Bitaxe, NerdQAxe, Avalon, and Antminers with TNA-OS. When no share comes from one of them any more and the rest of your pool is fine, it is restarted: three tries, ten minutes apart. If that does not help, you get a message.')}</div>
        {now.restart && (
          <div style={{ marginTop: 12 }}>
            <div style={{ ...note, marginBottom: 6 }}>{tt('Minutes without a share before that')}</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[...new Set([...MINUTES, now.afterMin])].sort((a, b) => a - b).map((m) => (
                <button key={m} type="button" data-care-min={m} aria-pressed={m === now.afterMin} onClick={() => set({ afterMin: m })} style={{ minWidth: 46, minHeight: 38, fontFamily: 'var(--fd)', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', background: m === now.afterMin ? 'rgba(var(--amber-rgb),0.18)' : 'transparent', border: `1px solid ${m === now.afterMin ? 'var(--amber)' : 'var(--border)'}`, color: m === now.afterMin ? 'var(--amber)' : 'var(--text-2)' }}>{m}</button>
              ))}
            </div>
            <div style={{ ...note, marginTop: 8 }}>{tt('A slow miner gets longer: five times as long as its next share should take. It never touches one that mines for another pool, stands by, or got too hot.')}</div>
          </div>
        )}
        {err && <div role="alert" style={{ ...note, color: 'var(--red)', marginTop: 8 }}>⚠ {err}</div>}
        {past.length > 0 && (
          <div data-care-past="" style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <CareList past={past} care={care} nameOf={nameOf} tt={tt}/>
          </div>
        )}
      </div>
    </section>
  );
}
