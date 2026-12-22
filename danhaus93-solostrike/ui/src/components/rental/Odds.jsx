// A chance as it reads best (rental/numbers.js `chances`): "1 in 656", the number big,
// whichever side of it a language puts the rest, or a percentage from 5% up.
import React from 'react';

export default function Odds({ c, tt = (x) => x }) {
  if (!c.oneIn) return c.pct;
  const [before, after] = tt('1 in {n}').split('{n}').map((x) => x.trim());
  return <>{before ? <small className="pre">{before}</small> : null}{c.oneIn}{after ? <small>{after}</small> : null}</>;
}
