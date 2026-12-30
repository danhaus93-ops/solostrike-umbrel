// Found and lost blocks on the dashboard (3.9.0).
//
// The API's block watcher (api/src/block-watcher.js) records a block the node
// accepted in state.blocks and one that was lost in state.blockIssues (rejected
// by the node, never submitted because no node answered, or a winning share
// ckpool would not submit), each with the title and message its webhook also
// sends. state.blockSubmit is set while ckpool retries a block its node isn't
// answering. These helpers decide what the red alert at the top and the Solo
// Strikes list show.

import { word } from './words.js';

// A block's time: `timestamp` from the API (`ts` since 3.9.0 too).
export const blockTime = (b) => (b && (b.ts || b.timestamp)) || 0;

// The alert at the top: a block still being retried first (it can still be
// saved), then the newest lost block not yet dismissed. Null when neither.
export function blockAlertFor(state, now = Date.now()) {
  const live = state && state.blockSubmit;
  if (live && live.status === 'retrying') {
    const secs = Math.max(0, Math.round((now - (Number(live.since) || now)) / 1000));
    return {
      tone: 'retrying', id: null,
      title: word('Submitting a block: your node isn’t answering'),
      message: word('ckpool found a block and has been trying to submit it for {n} s. It keeps trying for 5 minutes: check that your Bitcoin node is running.', { n: secs }),
      finder: null, ts: Number(live.since) || 0, more: 0,
    };
  }
  const open = (Array.isArray(state && state.blockIssues) ? state.blockIssues : []).filter(i => i && !i.ack);
  if (!open.length) return null;
  const i = open[0];
  return { tone: 'lost', id: i.id || null, title: i.title || word('Block lost'), message: i.message || '',
           finder: i.finder || null, ts: Number(i.ts) || 0, more: open.length - 1 };
}

// The blocks after an update: `next` is all of them, or the latest 20 of more (state-transform.js).
// Of what was there (`had`), only what is older than those is still wanted then.
const LATEST = 20;
export function blocksOf(had, next) {
  if (!Array.isArray(next)) return had;
  if (!Array.isArray(had) || next.length < LATEST || had.length <= next.length) return next;
  const oldest = Math.min(...next.map((b) => (b && Number.isFinite(b.height) ? b.height : Infinity)));
  return [...next, ...had.filter((b) => b && b.height < oldest)];
}

// Solo Strikes rows, newest first: found blocks and lost ones, and those that paid you but were
// found on another pool (LoneStrike Cash, 3.9.63). Only found blocks count toward the total.
export function blockFeedRows(blocks, issues, elsewhere) {
  const rows = [];
  (Array.isArray(elsewhere) ? elsewhere : []).forEach((b, n) => {
    if (b) rows.push({ kind: 'elsewhere', key: `e:${b.hash || b.height}:${blockTime(b) || n}`, ts: blockTime(b), block: b });
  });
  (Array.isArray(blocks) ? blocks : []).forEach((b, n) => {
    if (b) rows.push({ kind: 'found', key: `b:${b.hash || b.height}:${blockTime(b) || n}`, ts: blockTime(b), block: b });
  });
  (Array.isArray(issues) ? issues : []).forEach((i, n) => {
    if (i) rows.push({ kind: 'lost', key: `i:${i.id || n}`, ts: Number(i.ts) || 0, issue: i });
  });
  return rows.sort((a, b) => b.ts - a.ts);
}

// A hash worth linking to a block explorer: 64 hex characters.
export const linkableHash = (h) => typeof h === 'string' && /^[0-9a-f]{64}$/i.test(h);

// The full-screen block-found celebration: given the newest height already
// seen (null until the state has loaded), which block to celebrate, if any.
// What is there when the page loads is not celebrated. Until 3.9.0 an empty
// list at load kept the marker at null, so the first block ever found (the
// one that matters most) was taken for "already there" and never celebrated.
export function celebrationStep(lastHeight, blocks, loaded) {
  if (!loaded || !Array.isArray(blocks)) return { lastHeight, celebrate: null };
  const newest = blocks[0];
  if (!newest || typeof newest.height !== 'number') {
    return { lastHeight: lastHeight === null ? 0 : lastHeight, celebrate: null };
  }
  if (lastHeight === null) return { lastHeight: newest.height, celebrate: null };
  if (newest.height > lastHeight) return { lastHeight: newest.height, celebrate: newest };
  return { lastHeight, celebrate: null };
}
