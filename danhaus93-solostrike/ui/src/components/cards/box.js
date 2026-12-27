import { useCallback, useEffect, useRef, useState } from 'react';

// how large a box has become, in px: [ref, width, height]. Whenever the box comes: it used to be looked for once, when its
// card first appeared, and a card that waits for its data draws it only later. The trophy room stayed empty for
// everyone who opened the page in the first minute after the update that brought it, and so did the list of the
// Luckiest Striker once you joined Pulse from that card (3.9.54)
export function useBox() {
  const [box, set] = useState([0, 0]), [ref] = useState(() => {
    let ro = null;
    const take = (el) => {
      take.current = el; if (ro) { ro.disconnect(); ro = null; } if (!el || typeof ResizeObserver === 'undefined') return;
      const read = () => set((b) => { const w = el.clientWidth, h = el.clientHeight; return b[0] === w && b[1] === h ? b : [w, h]; });
      ro = new ResizeObserver(read); ro.observe(el); read();
    };
    take.current = null; return take;
  });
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

// A list with more of it below its edge is marked data-more: the looks let its last row fade
// out instead of cutting it in two (styles/looks.css), until it is scrolled to its end.
// → the ref for it
export function useMore() {
  const el = useRef(null), off = useRef(null), mark = () => { const e = el.current; if (e) e.toggleAttribute('data-more', e.scrollHeight - e.clientHeight - e.scrollTop > 3); };
  useEffect(mark);
  return useCallback((e) => {
    if (off.current) off.current();
    el.current = e; off.current = null; if (!e) return;
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(mark); if (ro) ro.observe(e);
    e.addEventListener('scroll', mark, { passive: true });
    off.current = () => { e.removeEventListener('scroll', mark); if (ro) ro.disconnect(); };
  }, []);
}
