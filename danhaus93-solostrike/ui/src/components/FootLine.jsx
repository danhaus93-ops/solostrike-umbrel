// The line at the bottom (3.9.57): the app's version, the engine that mines and that one's version, the code on GitHub, the
// ports. Gavin: "should we also add back ck pool solo and the current engine version to the footer?  Make sure it fits and
// nothings cut off." So it looks whether everything has room, and where it hasn't, it takes the next of these steps. The
// version, Private, MIN and the ports never go. What each word does is in global.css (.ls-foot).
import React, { useLayoutEffect, useRef } from 'react';
import { IS_CASH } from '../coin.js';

const STEPS = [
  [],
  ['close'],                                          // all of it moves together
  ['plain'],                                          // the word "Ports" goes, the numbers stay
  ['closer', 'plain'],
  ['closer', 'plain', 'edge'],                        // narrower margins at both ends
  ['closer', 'plain', 'edge', 'short'],               // the engine by its short name: ckpool
  ['closer', 'plain', 'edge', 'short', 'dots'],       // no dots between the ports, and narrower tags
  ['closer', 'plain', 'edge', 'short', 'dots', 'alone'],      // and at last without the engine
];
// of: a ref to the line, for whoever measures it, too. says: what stands in it that can change; it looks again then
export default function FootLine({ of, says, children, ...rest }) {
  const own = useRef(null), ref = of || own;
  useLayoutEffect(() => {
    const e = ref.current; if (!e) return undefined;
    const whole = (x) => x.scrollWidth <= x.clientWidth + 0.5;
    // between the margins, too: scrollWidth only grows once something stands past them
    const inside = () => { const r = e.getBoundingClientRect(), c = getComputedStyle(e), L = r.left + parseFloat(c.paddingLeft) - 1, R = r.right - parseFloat(c.paddingRight) + 1; return [...e.children].every((x) => { const b = x.getBoundingClientRect(); return !b.width || (b.left >= L && b.right <= R); }); };
    // once more when anything in it gets another width: the letters of a theme come in after the line is there, and a phone is turned
    const widths = () => [e, ...e.children].map((x) => Math.round(2 * x.getBoundingClientRect().width)).join(); let was = '';
    const fit = () => { for (const step of STEPS) { e.dataset.fit = step.join(' '); if (whole(e) && inside() && [...e.querySelectorAll('[data-foot]')].every(whole)) break; } was = widths(); };
    fit(); if (typeof ResizeObserver === 'undefined') return undefined;
    let next = 0; const see = new ResizeObserver(() => { if (widths() !== was) { cancelAnimationFrame(next); next = requestAnimationFrame(fit); } }); for (const x of [e, ...e.children]) see.observe(x);
    return () => { cancelAnimationFrame(next); see.disconnect(); };
  }, [says]);      // eslint-disable-line react-hooks/exhaustive-deps
  return <footer ref={ref} {...rest}>{children}</footer>;
}

// what the engine that runs says of itself (api/src/engine-name.js); one from before says no version
export const engineOf = (state) => (state && state.engine && state.engine.name ? state.engine : { name: IS_CASH ? 'asicseer-pool' : 'ckpool-solo', version: null });
export function EngineName({ engine }) {
  const [short, ...rest] = engine.name.split('-');
  return <span className="ls-foot-engine" lang="en" data-engine={`${engine.name} ${engine.version || ''}`.trim()}>{short}{rest.length > 0 && <i>-{rest.join('-')}</i>}{engine.version ? ` ${engine.version}` : ''}</span>;
}
