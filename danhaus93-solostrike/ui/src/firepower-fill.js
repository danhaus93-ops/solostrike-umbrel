// The fill under the Firepower chart's line (3.9.29), one for both layouts.
// The phone chart had its own, much fainter fill (28% fading to 2%), which all
// but disappeared on the holiday looks' busy backgrounds: "Why does my hash
// rate line not look like in your demo clip?" (Gavin, 2026-12-21). The clip
// was filmed on the wide-screen layout, whose fill this is: strong right under
// the line, fading to nothing at the bottom.
export const FP_FILL_STOPS = [
  { offset: '0%', color: 'var(--amber-hot, var(--amber))', opacity: 0.55 },
  { offset: '35%', color: 'var(--amber)', opacity: 0.34 },
  { offset: '100%', color: 'var(--amber)', opacity: 0.015 },
];
