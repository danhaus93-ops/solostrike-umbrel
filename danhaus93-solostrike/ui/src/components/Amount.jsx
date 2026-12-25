// An amount of money in the room it has: smaller letters instead of a cut, a second line or a push at its neighbour
// (3.9.47). Dollars never needed it; a block is "IRR 564,434,946,240" in Tehran and "7.213.151.616 ₫" in Hanoi.
import React from 'react';

// wide: how wide a letter is, of its height; a little more than the widest of the looks' fonts
export default function Amount({ children, size = '1em', wide = .66, style }) {
  const text = Array.isArray(children) ? children.join('') : String(children), n = [...text.replace(/[\u2066\u2069]/g, '')].length;
  return (
    <span style={{ display: 'block', containerType: 'inline-size', minWidth: 0 }}>
      <span data-amount="" style={{ fontSize: `min(${size}, calc(100cqw / ${(Math.max(1, n) * wide).toFixed(2)}))`, whiteSpace: 'nowrap', ...style }}>{text}</span>
    </span>
  );
}
