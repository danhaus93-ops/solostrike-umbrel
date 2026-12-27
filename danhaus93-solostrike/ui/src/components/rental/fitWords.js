// A rental card's small labels stand three or five abreast. "Best share" has room there, "Mejor
// participación" had not: it ended in dots, or ran into the next one (3.9.46). A word too long for
// its place gets its letters closer together, and if that isn't enough smaller ones, never below
// three quarters: under that nobody reads them.
import { useLayoutEffect } from 'react';

export function fitWords(root, sel) {
  const all = [...root.querySelectorAll(sel)];
  for (const e of all) if (e.style.fontSize || e.style.letterSpacing) e.style.fontSize = e.style.letterSpacing = '';
  // how many times its room it takes. Measured to the fraction: by whole numbers one that was a pixel too long stayed
  // as it was, and ended in dots all the same (3.9.53)
  const text = document.createRange(), wide = (x) => x.getBoundingClientRect().width, takes = (e) => { text.selectNodeContents(e); return wide(text) / wide(e); };
  const long = () => all.filter((e) => e.clientWidth > 0 && takes(e) > 1.002);
  // twice: the three big numbers share one row, and what one gives up the others get
  for (let i = 0, now = long(); i < 2 && now.length; i++, now = long()) {
    for (const e of now) e.style.letterSpacing = '0';
    for (const e of long()) e.style.fontSize = `${parseFloat(getComputedStyle(e).fontSize) * Math.max(0.75, 0.985 / takes(e))}px`;
  }
}

// root(): the card's element; deps: what its words are made from
export function useFitWords(root, sel, deps) {
  useLayoutEffect(() => {
    const card = root();
    if (!card) return undefined;
    let gone = false, ro = null, size = '';
    const fit = () => { if (!gone) fitWords(card, sel); };
    fit();
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => { const s = `${Math.round(card.clientWidth)}x${Math.round(card.clientHeight)}`; if (s !== size) { size = s; fit(); } });
      ro.observe(card);
    }
    try { document.fonts.ready.then(fit); } catch (_) { /* a browser without it draws them right away */ }
    return () => { gone = true; if (ro) ro.disconnect(); };
  }, deps);   // eslint-disable-line react-hooks/exhaustive-deps
}
