// How long ago a miner's latest share landed, counting by itself (3.9.54; share-clock.js). ago: "5s ago"
import { useEffect, useRef, useState } from 'react';
import { eachSecond, lastShare } from '../share-clock.js';
import { word } from '../words.js';

export default function LastShare({ w, ago = false }) {
  const mine = useRef(w), [, set] = useState(''), s = lastShare(w); mine.current = w;
  useEffect(() => eachSecond(() => set(lastShare(mine.current))), []);
  return ago && s !== '—' ? word('{n} ago', { n: s }) : s;
}
