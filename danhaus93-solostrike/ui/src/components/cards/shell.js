// The look of every card on the phone (it was App.jsx's until 3.9.37): App.jsx's own cards
// and the ones in this folder wear it.
import { IS_CASH } from '../../coin.js';

export const card = {
  background:
    /* Hot amber edge along the top (centered, fading out at the sides) —
       v2.0.x: opacity now scales with --card-chrome so the decorative
       overlays fade out as the card approaches fully transparent. */
    (IS_CASH
      ? 'linear-gradient(90deg, rgba(var(--amber-rgb),calc(0.30 * var(--card-chrome,1))) 0%, rgba(var(--amber-rgb),calc(0.95 * var(--card-chrome,1))) 50%, rgba(var(--amber-rgb),calc(0.30 * var(--card-chrome,1))) 100%) top center / 100% 1.5px no-repeat, '
      : 'linear-gradient(90deg, transparent 10%, rgba(var(--amber-rgb),calc(0.45 * var(--card-chrome,1))) 50%, transparent 90%) top center / 100% 1.5px no-repeat, ') +
    /* Soft inner glow fading from the top edge into the card */
    'radial-gradient(ellipse 70% 90px at 50% 0%, rgba(var(--amber-rgb),calc(0.13 * var(--card-chrome,1))) 0%, transparent 70%), ' +
    /* Base vertical fill — v1.11.66: translucent fill driven by the
       --card-fill CSS var (set by the Display → Card Frost slider; falls back
       to 60% = the default frosted look). Mirrors the desktop .panel frost. */
    'linear-gradient(180deg, color-mix(in srgb, var(--bg-raised) var(--card-fill, 60%), transparent) 0%, color-mix(in srgb, var(--bg-surface) var(--card-fill, 60%), transparent) 100%)',
  /* v1.11.66: frosted-glass blur, also slider-driven via --card-blur. */
  backdropFilter: 'blur(var(--card-blur, 7px))',
  WebkitBackdropFilter: 'blur(var(--card-blur, 7px))',
  border:'1px solid rgba(var(--amber-rgb),calc(0.22 * var(--card-chrome,1)))',
  borderRadius:'16px',
  padding:'1.3rem',
  boxShadow:
    'inset 0 1px 0 rgba(var(--amber-rgb),calc(0.18 * var(--card-chrome,1))), '   /* sheen along very top edge */ +
    'inset 0 0 0 1px rgba(0,0,0,calc(0.4 * var(--card-chrome,1))), '       /* dark inner ring (depth) */ +
    '0 8px 24px rgba(0,0,0,calc(0.6 * var(--card-chrome,1))), '            /* main drop shadow */ +
    '0 0 32px rgba(var(--amber-rgb),calc(0.06 * var(--card-chrome,1)))',         /* faint amber halo */
};
