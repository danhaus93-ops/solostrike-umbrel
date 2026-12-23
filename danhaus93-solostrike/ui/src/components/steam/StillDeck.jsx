// Performance Mode's Strike Mesh in the themes that have a deck: the same pieces standing
// still on it (looks/pulse.js), drawn once and again only when a pool comes or goes.
import React, { useEffect, useRef } from 'react';
import { pulseArt } from '../looks/pulse.js';

export default function StillDeck({ counts, children }) {
  const ref = useRef(null);
  const key = counts.join();
  useEffect(() => {
    const cv = ref.current, box = cv && cv.parentElement, art = pulseArt(), deck = cv && art && art.deck(cv);
    if (!deck) return undefined;
    const draw = () => { if (box.clientWidth > 40 && box.clientHeight > 40) deck.update({ dpr: Math.min(3, window.devicePixelRatio || 1), width: box.clientWidth, height: box.clientHeight, poolWorkers: key.split(',').map(Number) }); };
    draw();
    const off = art.painted(draw), ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(draw);
    if (ro) ro.observe(box);
    return () => { off(); if (ro) ro.disconnect(); deck.destroy(); };
  }, [key]);
  return (
    <div data-still-deck="" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}>
      <canvas ref={ref} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}/>
      {children}
    </div>
  );
}
