// Settings → Hunt's preview of LoneStrike Cash's rental card (3.9.31), for a pool with no
// rental running: the card itself, for a minute, over a made-up 10 PH/s rental
// some hours old. One of its tries takes the fourth step, then it finds a block
// and starts on the next round. Its chip says PREVIEW.
import React, { useEffect, useState } from 'react';
import VaultCard from './VaultCard.jsx';

export const PREVIEW_MS = 64000;
const T232 = 4294967296, HR = 10.2e15, BEFORE_MS = 13300000, BASE = 2870, EVERY = 1.7;
const RARE = { 6: 0.21, 14: 1.04, 25: 0.0016, 31: 0.013 }, BLOCK = 14;   // which try is how much of a block; the 14th is one

// The rental as it stands `now`, in the shape the API gives real ones
// (api/src/cash/rentals.js). The same at the same moment, every time.
export function previewRental(t0, now, net, reward) {
  const D = net > 0 ? net : 5.6e11, secs = Math.max(0, (now - t0) / 1000), since = t0 - BEFORE_MS;
  const all = [], n = Math.floor(secs / EVERY);
  let seed = 11;
  for (let i = 1; i <= n; i++) {
    seed = (seed * 16807) % 2147483647;
    all.push([BASE + i, Math.round(D * (RARE[i] || Math.min(1.7e-5 / Math.max(seed / 2147483647, 1e-3), 9e-3)))]);
  }
  const cracked = n >= BLOCK, at = t0 + BLOCK * EVERY * 1000;
  const work = (ms) => (HR * 0.993 * ms) / 1000 / T232;
  const mine = cracked ? all.slice(BLOCK).map((x) => x[1]) : [...all.map((x) => x[1]), Math.round(D * 0.031), Math.round(D * 0.012), Math.round(D * 0.0068)];
  return {
    name: 'preview.preview', kind: 'preview', proto: 'sv2', since, last: now,
    hashrate: HR * (1 + 0.012 * Math.sin(secs / 7)), average: HR * 0.993, accepted: BASE + n, rejected: 3, work: work(now - since), share: 0.98,
    vault: { since: cracked ? at : since, work: work(now - (cracked ? at : since)), top: mine.sort((a, b) => b - a).slice(0, 3) },
    blocks: cracked ? [{ height: 1, ts: at, amount: reward > 0 ? reward : 3.125 }] : [],
    tries: all.slice(-120),
  };
}

export default function VaultPreview({ t0, onEnd, network, blockReward, ...rest }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => { const t = Date.now(); if (t - t0 > PREVIEW_MS) onEnd(); else setNow(t); }, 1000);
    return () => clearInterval(id);
  }, [t0, onEnd]);
  const rental = previewRental(t0, Math.max(now, t0), Number(network && network.difficulty) || 0, Number(blockReward && blockReward.totalBtc) || 0);
  return <VaultCard {...rest} network={network} blockReward={blockReward} rentals={[rental]} />;
}
