// Whether the window is like that just now (a media query), for a component: yes or no, and again whenever that changes.
// 3.9.71: each asked when it was first drawn, and only then began to listen. What happened in between nobody heard of: a phone
// that was turned while the page was loading. The app went on with the computer's pages, those saw a phone and drew nothing,
// and the page stayed empty until it was loaded again.
import { useSyncExternalStore } from 'react';

export const PHONE = '(max-width: 599px)';      // the cards side by side, one at a time; wider than that, the computer's pages

const asked = new Map();
function store(query) {
  let s = asked.get(query);
  if (!s) {
    const m = window.matchMedia(query);
    s = {
      get: () => m.matches,
      listen: (tell) => {
        if (m.addEventListener) { m.addEventListener('change', tell); return () => m.removeEventListener('change', tell); }
        m.addListener(tell); return () => m.removeListener(tell);      // Safari 13 and older
      },
    };
    asked.set(query, s);
  }
  return s;
}
export function useMatch(query) {
  const s = store(query);
  return useSyncExternalStore(s.listen, s.get);      // (it asks once more as soon as it listens)
}
