import { useEffect, useRef, useState } from 'react';

// how large a box has become, in px: [ref, width, height]
export function useBox() {
  const ref = useRef(null), [box, set] = useState([0, 0]);
  useEffect(() => {
    const el = ref.current; if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const read = () => set((b) => { const w = el.clientWidth, h = el.clientHeight; return b[0] === w && b[1] === h ? b : [w, h]; });
    const ro = new ResizeObserver(read); ro.observe(el); read();
    return () => ro.disconnect();
  }, []);
  return [ref, box[0], box[1]];
}

// A card you have swiped past holds still: what moves on it (styles/cards.css) waits until
// it is back. → the ref for its element, which gets data-off while it is out of sight
let watch = null;
export function useOnScreen(tell) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    if (!watch) watch = new IntersectionObserver((list) => list.forEach((e) => { e.target.toggleAttribute('data-off', !e.isIntersecting); if (e.target.lcTell) e.target.lcTell(e.isIntersecting); }), { rootMargin: '40px' });
    el.lcTell = tell; watch.observe(el);
    return () => { watch.unobserve(el); el.lcTell = null; };
  }, []);
  return ref;
}
