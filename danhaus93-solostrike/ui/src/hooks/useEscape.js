// Escape closes a window, and of several the one on top (3.9.53: only the health window and the pictures to share knew
// the key, and two that lay over each other both closed)
import { useEffect, useRef } from 'react';

const open = [];
const onKey = (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || !open.length) return;
  e.preventDefault(); open[open.length - 1].current(e);
};

export default function useEscape(onClose, on = true) {
  const now = useRef(onClose); now.current = onClose;
  useEffect(() => {
    if (!on) return undefined;
    if (!open.length) window.addEventListener('keydown', onKey);
    open.push(now);
    return () => { open.splice(open.lastIndexOf(now), 1); if (!open.length) window.removeEventListener('keydown', onKey); };
  }, [on]);
}
