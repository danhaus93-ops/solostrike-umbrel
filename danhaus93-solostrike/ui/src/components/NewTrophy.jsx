// The moment a trophy is new (3.9.51): it comes down over the page, once for every browser that looks,
// one after the other when there are several, and goes on its shelf (components/cards/TrophyCard.jsx).
import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Close, Shade } from './cards/TrophyCard.jsx';
import { loadSeen, markSeen, saveSeen, shelf, unseen } from '../trophies.js';

const AT_ONCE = 3;
// Which ones to show now. show: is the card among this browser's at all? What it has not seen is no news to it then
export function useNewTrophies(state, show) {
  const [queue, setQueue] = useState([]), got = state && state.got;
  useEffect(() => {
    if (!got) return;
    const news = show ? unseen(state) : [];
    if (!news.length) { if (!queue.length) { const seen = loadSeen(); if (!seen || Object.keys(got).some((id) => seen[id] !== (got[id].n || 1))) saveSeen(state); } return; }
    if (news.length > AT_ONCE) markSeen(state, news.slice(AT_ONCE));      // a long time away: the newest, the rest stand on the shelf
    if (news.slice(0, AT_ONCE).some((id) => !queue.includes(id))) setQueue(news.slice(0, AT_ONCE));
  }, [state, show]);
  const done = useCallback(() => { if (queue[0]) markSeen(state, [queue[0]]); setQueue(queue.slice(1)); }, [state, queue]);
  return [queue[0] || null, done];
}

export default function NewTrophy({ id, state, nameOf = (x) => x, onClose, tt = (x) => x }) {
  const x = shelf(state, tt).find((t) => t.id === id);
  useEffect(() => { const key = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, [onClose]);
  if (!x || !x.got) return null;
  return createPortal(
    <div className="tr-moment" data-new-trophy={id} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div><Shade/><Close key={id} x={x} fresh who={x.who ? nameOf(x.who) : ''} tt={tt} onClose={onClose}/></div>
    </div>, document.body);
}
