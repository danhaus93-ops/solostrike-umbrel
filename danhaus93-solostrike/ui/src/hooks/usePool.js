import { heardShares } from '../share-clock.js';
import { heardBeats } from '../share-beat.js';
import { sharesStale } from '../hunt-shares.js';
import { useState, useEffect, useRef, useCallback } from 'react';
import { tidy } from '../tidy.js';
import { blocksOf } from '../blockIssues.js';
// v3.3.0: the WebSocket carries the API key as a query param (headers aren't
// settable on the browser WebSocket constructor). Read it fresh at connect
// time from localStorage so a key pasted after page load still applies on the
// next reconnect. Kept in sync with App.jsx's LS_API_KEY.
const wsUrl = () => {
  let k = ''; try { k = localStorage.getItem('ss_api_key_v1') || ''; } catch (e) {}
  const base = `${location.protocol==='https:'?'wss':'ws'}://${location.host}/api/ws`;
  return k ? `${base}?key=${encodeURIComponent(k)}` : base;
};
const DEF = {
  config:    { poolName:'SoloStrike', hasAddress:false },
  status:    'loading',
  hashrate:  { current:0, history:[] },
  workers:   [],
  shares:    { accepted:0, rejected:0, stale:0 },
  blocks:    [],
  network:   { height:0, difficulty:0, hashrate:0 },
  odds:      { perBlock:0, expectedDays:null },
  luck:      { progress:0, blocksExpected:0, blocksFound:0, luck:null },
  retarget:  null,
  netBlocks: [],
  mempool:   { feeRate:null, size:null, unconfirmedCount:null },
  privateMode: false,
  uptime:    Date.now(),
  payoutAddress: null,
  sv2Address: null,      // where LoneStrike Cash's SV2 pool pays, while it is on (3.9.74)
  _loaded: false,
};

// a connection that is over for this page: nothing it still says is heard, and its end doesn't bring the next one
const letGo = (ws) => { if (!ws) return; ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch {} };

// again(): run before the page shows anything, if the pool wasn't up at first: what was asked for
// once, as the page loaded (the ports), got no answer then
let kept = null;      // 3.9.56: a new look draws everything anew in the same page (main.jsx), with what was known already
export function usePool(again) {
  const [state, setState]           = useState(() => kept || DEF);
  const [connected, setConnected]   = useState(() => !!kept);
  useEffect(() => { if (state._loaded) kept = state; }, [state]);
  const [blockAlert, setBlockAlert] = useState(null);
  const wsRef       = useRef(null);
  const retryRef    = useRef(null);
  const retryCount  = useRef(0);
  const heardRef    = useRef(false);   // the WebSocket has brought the pool's state

  useEffect(() => {
    // v1.10.1 SECURITY: payoutAddress no longer comes from /api/state (which
    // is on Umbrel's auth whitelist for read-only access). It now comes from
    // /api/config which requires an Umbrel session. Both fetches happen in
    // parallel; their results are merged into state. The webhooks tab and
    // settings flow still use /api/config for cfg.payoutAddress, /api/state
    // for everything else.
    //
    // v1.11.9: 8s abort timeout on these initial fetches. Without this, if
    // iOS suspended the page mid-fetch and resumed later, the dead TCP
    // connection holds the request for 20-30s before the browser gives up.
    // 8s is generous for local Umbrel (which responds in <500ms typically)
    // while killing zombie requests fast.
    //
    // 3.9.43: no answer isn't an answer. While an update starts the pool, the page
    // is up before the API is: the two came back empty, which read as "no payout
    // address", and a pool that had one for months asked for it again until the
    // WebSocket got through. Now it asks again and the loading screen stays. (A 401
    // is an answer: the unlock page. And if the WebSocket has brought the state by
    // the fifth try, that will do.)
    let ctrl = null, timer = null, gone = false, tries = 0;
    const load = () => {
      const mine = ctrl = new AbortController();
      const killTimer = setTimeout(() => mine.abort(), 8000);
      const get = (url) => fetch(url, { signal: mine.signal })
        .then((r) => (r.ok || r.status === 401 ? r.json().catch(() => null) : null)).catch(() => null);
      Promise.all([get('/api/state'), get('/api/config')]).then(([stateData, configData]) => {
        clearTimeout(killTimer);
        if (gone) return;
        if ((!stateData || !configData) && !(++tries >= 5 && heardRef.current)) { timer = setTimeout(load, 2000); return; }
        const show = () => { if (!gone) setState(p => ({
          ...p,
          ...(tidy(stateData) || {}),
          // Merge payoutAddress from /api/config (auth-gated).
          payoutAddress: configData ? configData.payoutAddress || null : p.payoutAddress,
          sv2Address: configData ? configData.sv2Address || null : p.sv2Address,
          _loaded: true,
        })); };
        if (tries && again) again().then(show, show); else show();
      });
    };
    load();
    return () => { gone = true; clearTimeout(timer); if (ctrl) ctrl.abort(); };
  }, []);

  const connect = useCallback(() => {
    const ws = new WebSocket(wsUrl()); wsRef.current = ws;
    // v1.11.39: instrumentation — count every WS spawn to detect duplicates
    // in production. If wsSpawnCount climbs while only one socket is expected,
    // we have a bug. Visible in window._ssDebug.wsSpawnCount and in the
    // debug dump's `wsSpawnCount` field.
    if (typeof window !== 'undefined' && window._ssDebug) {
      window._ssDebug.wsSpawnCount = (window._ssDebug.wsSpawnCount || 0) + 1;
      window._ssDebug.wsSpawnLog = window._ssDebug.wsSpawnLog || [];
      window._ssDebug.wsSpawnLog.push({
        ts: Date.now(),
        spawn: window._ssDebug.wsSpawnCount,
        reason: window._ssDebug.__lastSpawnReason || 'connect()',
      });
      if (window._ssDebug.wsSpawnLog.length > 20) window._ssDebug.wsSpawnLog.shift();
      window._ssDebug.__lastSpawnReason = null;
    }
    ws.onopen = () => {
      setConnected(true); sharesStale();      // 3.9.55: the shares that came while the line was down (hunt-shares.js)
      retryCount.current = 0;
      clearTimeout(retryRef.current);
    };
    ws.onmessage = e => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'SHARES') { heardShares(msg.data); return; }      // 3.9.54: "Last share" (share-clock.js)
        if (msg.type === 'BEATS') { heardBeats(msg.data); return; }       // and each share's beat (share-beat.js)
        if (msg.type === 'STATE_UPDATE') {
          heardRef.current = true;
          // v1.11.39: compact WS broadcasts strip 4 heavy fields to keep
          // payload small. Was 132KB → should now be ~10-15KB total.
          // Initial /api/state load delivers the full payload; subsequent
          // WS updates preserve last-known values for:
          //   - hashrate.history (1440 pts = ~43KB) and hashrate.week (up to 300KB!)
          //   - snapshots (90-day daily history)
          //   - networkStats.peers (per-peer list, up to 75KB)
          //   - blocks beyond the latest 20 (full mined-blocks history)
          setState(p => {
            const newData = tidy(msg.data);
            const merged = { ...p, ...newData };
            // Preserve snapshots if WS update doesn't include them
            if (!newData.snapshots && p.snapshots) {
              merged.snapshots = p.snapshots;
            } else if (newData.snapshots && p.snapshots) {
              // 3.9.37: only its near strikes and block efforts, after one of them changed
              merged.snapshots = { ...p.snapshots, ...newData.snapshots };
            }
            // For networkStats: if new data has it but lacks peers (compact),
            // merge in old peers list. If new data omits networkStats entirely,
            // keep the old object.
            //
            // v1.11.39: BUT also apply peerHeartbeats updates to the preserved
            // peers — this updates each peer's lastSeenAgoSec, which is what
            // the share-synthesis effect in App.jsx watches for "peer just
            // rebroadcast" events. Without this update, peer firing stops
            // after 4 minutes (SCHEDULE_DURATION_MS) since the synthesis
            // schedule never gets restarted.
            if (newData.networkStats) {
              if (!newData.networkStats.peers && p.networkStats?.peers) {
                // Build heartbeat map
                const heartbeats = Array.isArray(newData.networkStats.peerHeartbeats)
                  ? new Map(newData.networkStats.peerHeartbeats)
                  : null;
                // Apply updated lastSeenAgoSec to preserved peers
                const updatedPeers = heartbeats
                  ? p.networkStats.peers.map(peer => {
                      const hb = heartbeats.get(peer.pubkey);
                      return Number.isFinite(hb)
                        ? { ...peer, lastSeenAgoSec: hb }
                        : peer;
                    })
                  : p.networkStats.peers;
                // Strip peerHeartbeats from merged (it's transport-only)
                const { peerHeartbeats: _hb, ...nsRest } = newData.networkStats;
                merged.networkStats = { ...nsRest, peers: updatedPeers };
              }
            } else if (p.networkStats) {
              merged.networkStats = p.networkStats;
            }
            // v1.11.39: shares.spsHistory works just like hashrate.history —
            // compact mode ships spsHistoryTail (last 2 entries), client
            // appends them to existing array (deduped by ts). StrikeVelocity
            // chart stays live, payload drops ~46KB.
            if (newData.shares) {
              const oldShares = p.shares || {};
              const oldSpsHistory = Array.isArray(oldShares.spsHistory) ? oldShares.spsHistory : [];
              const newTail = Array.isArray(newData.shares.spsHistoryTail) ? newData.shares.spsHistoryTail : [];

              // v1.12.0: bestHistory (Best Share Trend) merges identically.
              const oldBestHistory = Array.isArray(oldShares.bestHistory) ? oldShares.bestHistory : [];
              const newBestTail = Array.isArray(newData.shares.bestHistoryTail) ? newData.shares.bestHistoryTail : [];
              const mergeBest = () => {
                if (newBestTail.length) {
                  const lastTs = oldBestHistory.length ? oldBestHistory[oldBestHistory.length - 1].ts : 0;
                  const fresh = newBestTail.filter(e => e && Number.isFinite(e.ts) && e.ts > lastTs);
                  return fresh.length ? [...oldBestHistory, ...fresh].slice(-1440) : oldBestHistory;
                }
                return newData.shares.bestHistory || oldBestHistory;
              };

              if (newTail.length) {
                const lastTs = oldSpsHistory.length ? oldSpsHistory[oldSpsHistory.length - 1].ts : 0;
                const fresh = newTail.filter(e => e && Number.isFinite(e.ts) && e.ts > lastTs);
                const newSpsHistory = fresh.length
                  ? [...oldSpsHistory, ...fresh].slice(-1440)
                  : oldSpsHistory;
                // Drop *Tail fields from output, restore full arrays
                const { spsHistoryTail, bestHistoryTail, ...sharesRest } = newData.shares;
                merged.shares = { ...sharesRest, spsHistory: newSpsHistory, bestHistory: mergeBest() };
              } else if (oldSpsHistory.length && !newData.shares.spsHistory) {
                // No new tail and no full array — preserve old
                const { bestHistoryTail, ...sharesRest } = newData.shares;
                merged.shares = { ...sharesRest, spsHistory: oldSpsHistory, bestHistory: mergeBest() };
              } else {
                // full arrays present (initial /api/state) — still fold bestHistory
                const { bestHistoryTail, ...sharesRest } = newData.shares;
                merged.shares = { ...sharesRest, bestHistory: mergeBest() };
              }
            } else if (p.shares) {
              merged.shares = p.shares;
            }

            // v1.11.39: workers — compact broadcasts strip per-worker
            // statusHistory (3.7KB × 13 workers = 48KB) and ship the last 2
            // entries as statusHistoryTail. Append them to existing history
            // (deduped by ts) so UptimeSparkline stays live. shareEvents is
            // still in compact (small) so striker animations keep working.
            if (Array.isArray(newData.workers) && Array.isArray(p.workers)) {
              const oldByName = new Map(p.workers.map(w => [w.name, w]));
              merged.workers = newData.workers.map(w => {
                const oldW = oldByName.get(w.name);
                const { statusHistoryTail, ...wRest } = w;
                // Build the new statusHistory: append new tail entries to
                // existing array, deduped by ts, capped at 96 entries.
                let mergedHistory = Array.isArray(oldW?.statusHistory) ? oldW.statusHistory : [];
                if (Array.isArray(statusHistoryTail) && statusHistoryTail.length) {
                  const lastTs = mergedHistory.length ? mergedHistory[mergedHistory.length - 1].ts : 0;
                  const newEntries = statusHistoryTail.filter(e => e && Number.isFinite(e.ts) && e.ts > lastTs);
                  if (newEntries.length) {
                    mergedHistory = [...mergedHistory, ...newEntries].slice(-96);
                  }
                }
                // If new data has a full statusHistory (from /api/state), use it
                if (Array.isArray(w.statusHistory)) {
                  mergedHistory = w.statusHistory;
                }
                return { ...wRest, statusHistory: mergedHistory };
              });
            }

            // v1.11.39: for hashrate: compact mode ships current+averages
            // plus historyTail/weekTail (last 2 entries each). Append new
            // points to existing arrays so the chart curve stays live.
            // Dedup by timestamp — most broadcasts re-ship duplicate tails
            // (history only grows once per minute, broadcasts fire every ~3s).
            if (newData.hashrate) {
              const oldHr = p.hashrate || {};
              const oldHistory = Array.isArray(oldHr.history) ? oldHr.history : [];
              const oldWeek    = Array.isArray(oldHr.week)    ? oldHr.week    : [];

              // Append entries with ts greater than last existing entry's ts
              const lastHistTs = oldHistory.length ? oldHistory[oldHistory.length - 1].ts : 0;
              const lastWeekTs = oldWeek.length    ? oldWeek[oldWeek.length - 1].ts       : 0;

              const histTail = Array.isArray(newData.hashrate.historyTail) ? newData.hashrate.historyTail : [];
              const weekTail = Array.isArray(newData.hashrate.weekTail)    ? newData.hashrate.weekTail    : [];

              const histNew = histTail.filter(e => e && Number.isFinite(e.ts) && e.ts > lastHistTs);
              const weekNew = weekTail.filter(e => e && Number.isFinite(e.ts) && e.ts > lastWeekTs);

              // v1.11.39 SAFETY LOG: if we receive a tail with a huge gap
              // from our existing history (>5 min), something's wrong. Log
              // once via console.warn so it appears in consoleLog stream of
              // the next debug dump. Self-healing — chart still renders.
              // v1.11.39: gap-warned flag resets on any successful contiguous
              // append (gap < 90s) so future gaps after recovery get logged.
              if (oldHistory.length > 0 && histNew.length > 0) {
                const gapMs = histNew[0].ts - lastHistTs;
                if (gapMs > 5 * 60 * 1000
                    && typeof window !== 'undefined'
                    && !window.__ssHrGapWarned) {
                  window.__ssHrGapWarned = true;
                  console.warn('[hashrate-merge] gap detected:', Math.round(gapMs/1000), 's between old tail and new tail — chart may show jump');
                } else if (gapMs < 90 * 1000 && typeof window !== 'undefined' && window.__ssHrGapWarned) {
                  // Recovery — reset flag so the next gap event gets logged
                  window.__ssHrGapWarned = false;
                }
              }

              // Build merged hashrate: take new fields, restore arrays, drop tail keys
              const { historyTail, weekTail: _wt, ...newHrRest } = newData.hashrate;
              merged.hashrate = {
                ...newHrRest,
                history: histNew.length ? [...oldHistory, ...histNew].slice(-1440) : oldHistory,
                week:    weekNew.length ? [...oldWeek,    ...weekNew].slice(-10080) : oldWeek,
              };
            } else if (p.hashrate) {
              merged.hashrate = p.hashrate;
            }
            // For blocks: a compact broadcast has the latest 20 only — keep the longer history.
            // 3.9.63: one with fewer has them all, and what it hasn't is no block of yours any more:
            // it stood there, and was counted, until the page was loaded again
            merged.blocks = blocksOf(p.blocks, newData.blocks);
            return merged;
          });
        }
        else if (msg.type === 'BLOCK_FOUND') {
          setBlockAlert(msg.data);
          // 3.9.43: into the list at once. The full-screen party goes by it, and the next update
          // that has it can be five seconds away
          const b = msg.data;
          if (b && Number.isFinite(b.height)) setState(p => (!p._loaded || (p.blocks || []).some(x => x.height === b.height) ? p : { ...p, blocks: [b, ...(p.blocks || [])] }));
          setTimeout(() => setBlockAlert(null), 8000);
        }
        else if (msg.type === 'CONFIG') {
          // Merge privateMode to top-level so header badge + cards read it consistently.
          // v1.10.1 SECURITY: payoutAddress now arrives via auth-gated CONFIG message
          // (ws path is not on the auth whitelist). Merge to top-level so the
          // StratumPanel and onboarding flow keep working unchanged.
          setState(p => ({
            ...p,
            config: { ...p.config, ...msg.data },
            privateMode: msg.data.privateMode === true,
            payoutAddress: msg.data.payoutAddress != null ? msg.data.payoutAddress : p.payoutAddress,
            sv2Address: 'sv2Address' in msg.data ? msg.data.sv2Address || null : p.sv2Address,
          }));
        }
      } catch {}
    };
    ws.onclose = () => {
      setConnected(false);
      const delay = Math.min(30000, 3000 * Math.pow(2, retryCount.current));
      retryCount.current = Math.min(4, retryCount.current + 1);
      retryRef.current = setTimeout(() => {
        if (typeof window !== 'undefined' && window._ssDebug) {
          window._ssDebug.__lastSpawnReason = 'onclose-retry';
        }
        connect();
      }, delay);
    };
    ws.onerror = () => { try { ws.close(); } catch {} };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && window._ssDebug) {
      window._ssDebug.__lastSpawnReason = 'initial-mount';
    }
    connect();
    // v1.11.9: After iOS Safari suspend, the WebSocket can be silently
    // dead while readyState still reports OPEN — iOS freezes JS execution
    // so the onclose handler never fires even when TCP is killed at the
    // network level. The previous rev70d fix bailed early if readyState
    // looked healthy, leaving users stuck on a zombie socket for 20-30s
    // until the browser's own keep-alive timeout finally noticed.
    //
    // Fix: on every transition to 'visible', ALWAYS force-close any
    // existing socket and reconnect fresh. Closing a zombie socket is
    // a no-op; closing a healthy socket and reopening costs ~50ms on
    // local network. Net effect: reconnect is near-instant when user
    // returns to the app instead of taking up to 30s.
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      // Reset backoff state — any timer queued from a prior onclose
      // would otherwise extend the reconnect wait.
      clearTimeout(retryRef.current);
      retryCount.current = 0;
      // v1.11.39 FIX — duplicate-socket bug. ws.close() is async: it puts
      // the socket into CLOSING state but doesn't fire onclose synchronously.
      // If we immediately call connect(), we get Socket #2. Then Socket #1's
      // onclose fires later and schedules ITS OWN retry via setTimeout —
      // which creates Socket #3. End result: 2 (or more) parallel sockets
      // all receiving broadcasts → JSON.parse + setState run TWICE per
      // server broadcast → main thread saturated → ticker drops frames.
      //
      // Fix: detach the OLD socket's onclose/onerror handlers BEFORE closing
      // it. Without the onclose handler, the old socket can die in peace
      // and won't queue a competing reconnect.
      letGo(wsRef.current);
      // v1.11.39: tag the spawn reason so wsSpawnLog explains each event
      if (typeof window !== 'undefined' && window._ssDebug) {
        window._ssDebug.__lastSpawnReason = 'visibilitychange';
      }
      connect();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearTimeout(retryRef.current);
      letGo(wsRef.current);      // 3.9.56: a new look takes this page's place. The end of its line must not bring another
    };
  }, [connect]);

  const saveConfig = useCallback(async (payload) => {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const e = await res.json().catch(()=>({})); throw new Error(e.error || 'Failed'); }
    return res.json();
  }, []);

  const getConfig = useCallback(() => fetch('/api/config').then(r => r.json()), []);

  return { state, connected, blockAlert, saveConfig, getConfig };
}
