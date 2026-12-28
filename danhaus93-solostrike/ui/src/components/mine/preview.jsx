// Settings → Hunt's preview of LoneStrike's rental card (3.9.32), for a pool with no rental
// running: the card itself, for a minute, over a made-up 10 PH/s rental some hours
// old. One of its shares gets a layer and a half deeper than any before, then it
// finds a block and starts on the next round. Its chip says PREVIEW.
import React, { useEffect, useState } from 'react';
import MineCard from './MineCard.jsx';
import { surfaceOf } from './scene.js';

export const PREVIEW_MS = 64000;
const T232 = 4294967296, HR = 10.2e15, BEFORE_MS = 22320000, BASE = 4812, EVERY = 1.7;
const RARE = { 5: 0.0143, 13: 1.27, 24: 1.9e-5, 31: 4.4e-4 }, BLOCK = 13;      // which share is how much of a block; the 13th is one
const BEFORE = [3.62e-4, 1.58e-4, 1.1e-4], DEEP = { 6: 3680, 7: 605, 8: 474, 9: 48, 10: 5 };   // what it had done before you looked

// The rental as it stands `now`, in the shape the API gives real ones
// (api/src/rentals.js). The same at the same moment, every time.
export function previewRental(t0, now, net, reward) {
  const D = net > 0 ? net : 1.3468e14, secs = Math.max(0, (now - t0) / 1000), since = t0 - BEFORE_MS, start = surfaceOf(D);
  const all = [], n = Math.floor(secs / EVERY);
  let seed = 11;
  for (let i = 1; i <= n; i++) {
    seed = (seed * 16807) % 2147483647;
    all.push([BASE + i, Math.round(RARE[i] ? D * RARE[i] : Math.min((start * 1.05) / Math.max(seed / 2147483647, 1e-3), D * 1.6e-4))]);
  }
  const found = n >= BLOCK, at = t0 + BLOCK * EVERY * 1000;
  const work = (ms) => (HR * 0.993 * ms) / 1000 / T232;
  const mine = found ? all.slice(BLOCK).map((x) => x[1]) : [...all.map((x) => x[1]), ...BEFORE.map((x) => Math.round(D * x))];
  const deep = found ? {} : { ...DEEP };
  for (const [, d] of found ? all.slice(BLOCK) : all) { const k = Math.floor(Math.log10(d) + 1e-9); deep[k] = (deep[k] || 0) + 1; }
  return {
    name: 'preview.preview', kind: 'preview', proto: 'sv2', since, last: now,
    hashrate: HR * (1 + 0.012 * Math.sin(secs / 7)), average: HR * 0.993, accepted: BASE + n, rejected: 4, work: work(now - since), share: 0.98,
    vault: { since: found ? at : since, work: work(now - (found ? at : since)), top: mine.sort((a, b) => b - a).slice(0, 3), deep },
    blocks: found ? [{ height: 1, ts: at, amount: reward > 0 ? reward : 3.125 }] : [],
    tries: all.slice(-120),
  };
}

export default function MinePreview({ t0, onEnd, network, blockReward, ...rest }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => { const t = Date.now(); if (t - t0 > PREVIEW_MS) onEnd(); else setNow(t); }, 1000);
    return () => clearInterval(id);
  }, [t0, onEnd]);
  const rental = previewRental(t0, Math.max(now, t0), Number(network && network.difficulty) || 0, Number(blockReward && blockReward.totalBtc) || 0);
  return <MineCard {...rest} network={network} blockReward={blockReward} rentals={[rental]} />;
}
