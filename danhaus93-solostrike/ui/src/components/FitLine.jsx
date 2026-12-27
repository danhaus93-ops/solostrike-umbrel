// One line of words in the room it has (3.9.53). Where that is too little, its letters get smaller, down to `least` of
// their size; if it is still too long, the next shorter way of saying it (`or`) gets its turn; and only what is left
// after that ends in dots, or with `hide` isn't shown at all, or with `wrap` goes on in a second line.
//
// A look at every card in 17 looks and 19 languages found some thirty words that ended in dots on a phone:
// "Recompensa de Bl…", "BRAIINS REN…", "Activo · último blo…".
import React, { useLayoutEffect, useRef } from 'react';

const wide = (x) => x.getBoundingClientRect().width;
// says: the ways to say it, the longest first; one that is null is what stands there already
// (scrollWidth is a whole number: a tenth of a pixel too much, and the line ended in dots all the same)
export function fitLine(e, says, least, hide = false, size = '', wrap = false) {
  const text = document.createRange();
  e.style.display = ''; if (wrap) e.style.whiteSpace = '';
  for (const s of says) {
    if (s != null && e.textContent !== s) e.textContent = s;
    e.style.fontSize = size; text.selectNodeContents(e);
    if (wide(text) <= wide(e) + 0.05) return;
    const full = parseFloat(getComputedStyle(e).fontSize) || 16;
    for (let k = 1, i = 0; i < 5 && k > least && wide(text) > wide(e) + 0.05; i++) { k = Math.max(least, k * (wide(e) / wide(text)) * 0.985); e.style.fontSize = `${(full * k).toFixed(2)}px`; }
    if (wide(text) <= wide(e) + 0.05) return;
  }
  if (hide) e.style.display = 'none';
  if (wrap) {
    if (says[0] != null && e.textContent !== says[0]) e.textContent = says[0];
    e.style.fontSize = size; e.style.whiteSpace = 'normal'; text.selectNodeContents(e);
    const full = parseFloat(getComputedStyle(e).fontSize) || 16, lines = () => new Set([...text.getClientRects()].map((r) => Math.round(r.top / 4))).size;
    for (let k = 1; k > least && lines() > 2;) { k = Math.max(least, k * 0.93); e.style.fontSize = `${(full * k).toFixed(2)}px`; }      // two lines, not three
  }
}

// They look again when the window changes; whenever letters have come in, for those of another look or language are wider or
// narrower and are only fetched once something is written in them; and when their room has got wider or narrower, like
// when a scroll bar comes up (3.9.54: "Estadísticas de particip…", four pixels too long, on the big pages)
const all = new Map(), again = () => { for (const f of all.values()) f(); }; let watch = null, kept = false;
function keep(e, fit) {
  if (!kept) {
    kept = true; window.addEventListener('resize', again); if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', again);
    // (not within its call: what gets another size there counts as an error, "ResizeObserver loop …")
    const due = new Set(), then = () => { const l = [...due]; due.clear(); for (const e of l) { const f = all.get(e); if (f) f(true); } };
    if (typeof ResizeObserver !== 'undefined') watch = new ResizeObserver((list) => { if (!due.size) requestAnimationFrame(then); for (const { target } of list) due.add(target); });
  }
  // one whose own size goes by its letters changes with every look: four times in a row, and it is left as it is
  let was = wide(e), n = 0, t0 = 0;
  const look = (room) => { if (room === true) { if (Math.abs(wide(e) - was) < 0.5) return; const t = performance.now(); n = t - t0 > 1500 ? 1 : n + 1; t0 = t; if (n > 4) return; } fit(); was = wide(e); };
  all.set(e, look); if (watch) watch.observe(e); return () => { all.delete(e); if (watch) watch.unobserve(e); };
}

const textOf = (x) => (x == null || typeof x === 'boolean' ? '' : Array.isArray(x) ? x.map(textOf).join('') : typeof x === 'object' ? textOf(x.props && x.props.children) : String(x));
// children: words, or words with tags among them (then without `or`). An `or` of '' shows nothing and keeps the place. beside: what stands next to it and leaves it more
// room or less, so that it looks again when that changes
export default function FitLine({ children, or = [], least = 0.75, beside = '', hide = false, wrap = false, as: E = 'span', className = 'lc-cut', style, ...rest }) {
  const ref = useRef(null), first = textOf(children), plain = ![].concat(children).some((x) => x && typeof x === 'object'), says = plain ? [first, ...or.filter((x) => x != null && x !== false)] : [null];
  const own = style && style.fontSize, size = own == null ? '' : typeof own === 'number' ? `${own}px` : own, look = typeof document === 'undefined' ? '' : document.documentElement.dataset.theme;
  useLayoutEffect(() => {
    const fit = () => { if (ref.current) fitLine(ref.current, says, least, hide, size, wrap); };
    fit(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    return keep(ref.current, fit);
  }, [first, says.join('\n'), beside, least, hide, wrap, size, look]);
  return <E className={className} style={style} ref={ref} {...rest}>{plain ? first : children}</E>;
}
