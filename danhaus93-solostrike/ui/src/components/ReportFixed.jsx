// An update has fixed what somebody reported from this pool (3.9.64): said once on each device, the way the dashboard says
// that a miner is back. Which ones are fixed comes with the update (api/src/reports.js), nothing is asked outside.
import React, { useEffect, useState } from 'react';
import { word } from '../words.js';

const KEY = 'ls-reports-told';
const told = () => { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };

export default function ReportFixed({ ready, tt = word, onOpen }) {
  const [list, setList] = useState([]);
  useEffect(() => {
    if (!ready) return undefined; let here = true;
    fetch('/api/report').then((r) => r.json()).then((j) => { const was = told(), now = (j.sent || []).filter((r) => r.fixed && !was.includes(r.id)); if (here && now.length) setList(now); }).catch(() => {});
    return () => { here = false; };
  }, [ready]);
  if (!list.length) return null;
  const done = () => { try { localStorage.setItem(KEY, JSON.stringify([...told(), ...list.map((r) => r.id)].slice(-60))); } catch (e) { /* it says it again next time */ } setList([]); };
  // 3.9.66: in the middle by its margins. It was by a transform, and slideUp ends with one of its own: half of it hung off the
  // right side of a phone ("the notification at the app startup was cut off"). And it stands below what is wrong now, if anything is
  return (
    <div data-report-fixed="" role="status" style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top) + 4px + var(--ls-trouble-room, 0px) + var(--ls-off-room, 0px) + var(--ls-hot-room, 0px))', left: 0, right: 0, margin: '0 auto', zIndex: 239, width: 'calc(100% - 16px)', maxWidth: 480, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 10, padding: '0.6rem 0.75rem',
      background: 'rgba(6, 26, 12, 0.97)', border: '1px solid rgba(57,255,106,0.5)', borderRadius: 6, boxShadow: '0 4px 18px rgba(0,0,0,0.6)', animation: 'slideUp 0.3s ease both' }}>
      <span aria-hidden="true" style={{ color: '#39ff6a', fontFamily: 'var(--fd)', fontWeight: 800, fontSize: '0.95rem' }}>✓</span>
      <button type="button" data-report-fixed-open="" onClick={() => { done(); onOpen(); }} style={{ flex: 1, minWidth: 0, padding: 0, background: 'transparent', border: 0, textAlign: 'start', cursor: 'pointer', fontFamily: 'var(--fm)', fontSize: '0.72rem', lineHeight: 1.4, color: '#d9f7df' }}>{tt('What you reported is fixed in this version. Thank you!')}</button>
      <button type="button" data-report-fixed-close="" onClick={done} aria-label={tt('Close')} style={{ flex: 'none', width: 34, height: 34, padding: 0, background: 'transparent', border: 0, color: '#39ff6a', fontSize: '1.1rem', lineHeight: 1, cursor: 'pointer' }}>×</button>
    </div>
  );
}
