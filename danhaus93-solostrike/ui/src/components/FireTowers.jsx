// Where a rental goes through the top of Firepower's chart: how high it went, beside it (3.9.54; fire-scale.js)
import React from 'react';
import { useBox } from './cards/kit.jsx';
import { fmtHr } from './cards/num.js';

const PX = 5.5;            // one letter of it
export default function FireTowers({ scale, n, style }) {
  const [box, W] = useBox(), put = [], runs = scale.over, x = (i) => (i / Math.max(1, n - 1)) * W;
  if (W > 0) for (const o of [...runs].sort((a, b) => b.peak - a.peak).slice(0, 3)) {
    const text = `▲ ${fmtHr(o.peak)}`, w = text.length * PX + 4, a = x(o.from), b = x(o.to);
    // beside it, right or left, and a line lower where another one stands
    const free = ([l, row]) => l >= 0 && l + w <= W && runs.every((r) => l + w < x(r.from) - 1 || l > x(r.to) + 1) && put.every((p) => p.row !== row || l + w < p.l - 4 || l > p.l + p.w + 4);
    const at = [[b + 5, 0], [a - w - 5, 0], [b + 5, 1], [a - w - 5, 1]].find(free); if (at) put.push({ l: at[0], row: at[1], w, text, end: at[0] < a }); else if (b - a > w + 6) put.push({ l: (a + b - w) / 2, row: 0, w, text });
  }
  return runs.length > 0 && (
    <div ref={box} aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 0, pointerEvents: 'none', direction: 'ltr', ...style }}>
      {put.map((p) => <span key={p.l} data-tower={p.text.slice(2)} style={{ position: 'absolute', left: p.l, top: p.row * 12, width: p.w, textAlign: p.end ? 'right' : 'left', whiteSpace: 'nowrap', fontFamily: 'var(--fm)', fontSize: '9px', lineHeight: 1.1, color: 'var(--text-2)' }}>{p.text}</span>)}
    </div>
  );
}
