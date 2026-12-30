// metrics.js — Customizable Top Strip metric registry
// Each metric defines how to read it from state + how to render it
import { fmtHr, fmtDiff, fmtNum, fmtOdds, fmtPct, fmtBtc, fmtFiat, fmtUptime, timeAgo, fmtAgoShort, fmtDurationMs } from './utils.js';
import { IS_CASH, TICKER } from './coin.js';
import { priceIn } from './money.js';
import { word, localeOf } from './words.js';
import { ownName } from './workerName.js';

// Helpers used by some metrics
// 3.9.30: the pool's own share rate (ckpool's sps1m), as the Shares card and
// Strike Velocity show it. The ticker worked it out as hashrate / 2^32, the
// rate of difficulty-1 shares, which no miner sends: 11.5 TH/s read 160652.6
// a minute and a 1 PH/s rental millions, beside Strike Velocity's ~30.
// Before the pool reports a rate there is no number to show.
export function sharesPerMin(s) {
  const v = (Number(s?.shares?.sps1m) || 0) * 60;
  if (v > 0) return v >= 100 ? fmtNum(v) : v.toFixed(1);
  return (s?.hashrate?.current || 0) > 0 ? '—' : '0';
}

function workerHealthBreakdown(workers) {
  const w = workers || [];
  let g = 0, a = 0, r = 0;
  for (const x of w) {
    if (x.status === 'offline') { r++; continue; }
    if (x.health === 'green') g++;
    else if (x.health === 'amber') a++;
    else if (x.health === 'red') r++;
  }
  return { green: g, amber: a, red: r };
}

function hashrateTrend(history) {
  const h = history || [];
  if (h.length < 10) return { pct: 0, direction: 'flat' };
  const recent = h.slice(-5).reduce((s, p) => s + (p.hr || 0), 0) / 5;
  const older  = h.slice(-60, -10);
  if (!older.length) return { pct: 0, direction: 'flat' };
  const olderAvg = older.reduce((s, p) => s + (p.hr || 0), 0) / older.length;
  if (!olderAvg) return { pct: 0, direction: 'flat' };
  const pct = ((recent - olderAvg) / olderAvg) * 100;
  return { pct, direction: Math.abs(pct) < 1 ? 'flat' : pct > 0 ? 'up' : 'down' };
}

function stabilityIndex(history) {
  const h = (history || []).slice(-60);
  if (h.length < 5) return null;
  const vals = h.map(p => p.hr || 0);
  const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
  if (!mean) return null;
  const variance = vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / vals.length;
  const cv = Math.sqrt(variance) / mean; // coefficient of variation
  return cv;
}

function mempoolCongestion(feeRate) {
  if (feeRate == null) return null;
  if (feeRate >= 100) return 'HIGH';
  if (feeRate >= 30)  return 'MEDIUM';
  return 'LOW';
}

function daysUntilHalving(currentHeight) {
  if (!currentHeight) return null;
  const nextHalvingHeight = Math.ceil(currentHeight / 210000) * 210000;
  const blocksLeft = nextHalvingHeight - currentHeight;
  const minutesLeft = blocksLeft * 10;
  return Math.round(minutesLeft / 60 / 24);
}

function topWorker(workers) {
  const w = (workers || []).filter(x => x.status !== 'offline');
  if (!w.length) return null;
  return w.reduce((best, x) => (x.hashrate || 0) > (best.hashrate || 0) ? x : best, w[0]);
}

function avgLastShareAge(workers) {
  const w = (workers || []).filter(x => x.status !== 'offline' && x.lastSeen);
  if (!w.length) return null;
  const now = Date.now();
  const sum = w.reduce((s, x) => s + (now - x.lastSeen), 0);
  return sum / w.length;
}

// ── THE REGISTRY ─────────────────────────────────────────────────────────────
// Each entry: { id, label, category, color, render(state, currency, uptime) }
// render() returns { value: string, prefix?: string }
const ALL_METRICS = [
  // ── PERFORMANCE ──
  { id: 'pool_hashrate', label: 'Pool Hashrate', category: 'Performance', color: 'var(--amber)',
    render: (s) => ({ prefix: 'POOL', value: fmtHr(s.hashrate?.current) }) },
  { id: 'hashrate_trend', label: 'Hashrate Trend', category: 'Performance', color: 'var(--cyan)',
    render: (s) => {
      const t = hashrateTrend(s.hashrate?.history);
      if (t.direction === 'flat') return { prefix: 'TREND', value: '—' };
      const arrow = t.direction === 'up' ? '📈' : '📉';
      return { prefix: 'TREND', value: `${arrow} ${t.pct>=0?'+':''}${t.pct.toFixed(1)}%` };
    } },
  { id: 'stability', label: 'Stability', category: 'Performance', color: 'var(--cyan)',
    render: (s) => {
      const cv = stabilityIndex(s.hashrate?.history);
      if (cv == null) return { prefix: 'STABILITY', value: '—', valClass: 'cyan' };
      const label = cv < 0.1 ? 'ROCK SOLID' : cv < 0.25 ? 'STEADY' : cv < 0.5 ? 'FLUX' : 'VOLATILE';
      return { prefix: 'STABILITY', value: label, valClass: 'cyan' };
    } },
  { id: 'accept_rate', label: 'Accept Rate', category: 'Performance', color: 'var(--green)',
    render: (s) => {
      const a = s.shares?.accepted || 0, r = s.shares?.rejected || 0;
      const t = a + r || 1;
      return { prefix: 'ACCEPT', value: `${((a/t)*100).toFixed(2)}%`, valClass: 'green' };
    } },
  { id: 'shares_per_min', label: 'Shares/Min', category: 'Performance', color: 'var(--text-1)',
    render: (s) => ({ prefix: 'SHARES/M', value: sharesPerMin(s) }) },
  { id: 'best_share_today', label: 'Best Diff', category: 'Performance', color: 'var(--amber)',
    render: (s) => ({ prefix: 'BEST', value: fmtDiff(s.bestshare || 0) }) },

  // ── WORKERS ──
  { id: 'worker_health', label: 'Worker Health', category: 'Workers', color: 'var(--text-1)',
    render: (s) => {
      const h = workerHealthBreakdown(s.workers);
      return { prefix: 'WORKERS', value: `🟢${h.green} 🟡${h.amber} 🔴${h.red}` };
    } },
  { id: 'workers_offline', label: 'Workers Offline', category: 'Workers', color: 'var(--red)',
    render: (s) => {
      const off = (s.workers || []).filter(w => w.status === 'offline').length;
      return { prefix: 'OFFLINE', value: `${off}` };
    } },
  { id: 'avg_share_age', label: 'Avg Share Age', category: 'Workers', color: 'var(--cyan)',
    render: (s) => {
      const avg = avgLastShareAge(s.workers);
      if (avg == null) return { prefix: 'AVG AGE', value: '—', valClass: 'cyan' };
      return { prefix: 'AVG AGE', value: fmtAgoShort(Date.now() - avg), valClass: 'cyan' };
    } },
  { id: 'top_performer', label: 'Top Performer', category: 'Workers', color: 'var(--amber)',
    render: (s, aliases) => {
      const w = topWorker(s.workers);
      if (!w) return { prefix: 'TOP', value: '—' };
      const name = (aliases && aliases[w.name]) || ownName(w.name);
      return { prefix: 'TOP', value: `${name} ${fmtHr(w.hashrate)}` };
    } },

  // ── ODDS / LUCK ──
  { id: 'per_day', label: 'Per Day Odds', category: 'Odds', color: 'var(--text-1)',
    render: (s) => {
      const p = s.odds?.perDay;
      return { prefix: 'PER DAY', value: p ? fmtPct(p*100, 4) : '—' };
    } },
  { id: 'per_week', label: 'Per Week Odds', category: 'Odds', color: 'var(--text-1)',
    render: (s) => {
      const p = s.odds?.perWeek;
      return { prefix: 'PER WEEK', value: p ? fmtPct(p*100, 3) : '—' };
    } },
  { id: 'per_month', label: 'Per Month Odds', category: 'Odds', color: 'var(--cyan)',
    render: (s) => {
      const p = s.odds?.perMonth;
      return { prefix: 'PER MONTH', value: p ? fmtPct(p*100, 2) : '—', valClass: 'cyan' };
    } },
  { id: 'pool_share', label: 'Pool Share %', category: 'Odds', color: 'var(--cyan)',
    render: (s) => {
      const pool = s.hashrate?.steady ?? s.hashrate?.current ?? 0, net = s.network?.hashrate || 0;   // 3.9.45: both without the jumps
      if (!pool || !net) return { prefix: 'POOL SHARE', value: '—', valClass: 'cyan' };
      // iter28: auto-scaled decimal precision instead of scientific notation
      const pct = (pool / net) * 100;
      let formatted;
      if (pct >= 0.0001) formatted = pct.toFixed(6) + '%';
      else {
        const decimals = Math.min(10, Math.max(4, -Math.floor(Math.log10(pct)) + 1));
        formatted = pct.toFixed(decimals) + '%';
      }
      return { prefix: 'POOL SHARE', value: formatted, valClass: 'cyan' };
    } },

  // ── NETWORK ──
  { id: 'next_block_prize', label: 'Next Block Prize', category: 'Network', color: 'var(--amber)',
    render: (s, aliases, currency) => {
      const br = s.blockReward;
      const [price, money] = priceIn(s.prices, currency);
      if (!br) return { prefix: '🏆 PRIZE', value: '—' };
      const fiat = price ? ` · ${fmtFiat(br.totalBtc * price, money)}` : '';
      return { prefix: '🏆 PRIZE', value: `${fmtBtc(br.totalBtc, 3)}${fiat}` };
    } },
  { id: 'btc_price', label: 'BTC Price', category: 'Network', color: 'var(--cyan)',
    render: (s, aliases, currency) => {
      const [price, money] = priceIn(s.prices, currency);
      if (s.privateMode) {
        // v3.1.0: UTXOracle -- locally derived prev-UTC-day price, safe to show
        if (s.prices?._oracle && price) return { prefix: `${TICKER} \u26d3`, value: fmtFiat(price, money), valClass: 'cyan' };
        return { prefix: TICKER, value: `\ud83d\udd12 ${word('hidden')}`, valClass: 'cyan' };
      }
      return { prefix: TICKER, value: price ? fmtFiat(price, money) : '—', valClass: 'cyan' };
    } },
  { id: 'mempool_txs', label: 'Mempool TXs', category: 'Network', color: 'var(--text-1)',
    render: (s) => ({ prefix: 'MEMPOOL', value: word('{n} TX', { n: fmtNum(s.nodeInfo?.mempoolCount || 0) }) }) },
  { id: 'priority_fee', label: 'Priority Fee', category: 'Network', color: 'var(--amber)',
    render: (s) => {
      const f = s.mempool?.feeRate;
      return { prefix: 'FEE', value: f != null ? `${f} sat/vB` : '—' };
    } },
    { id: 'congestion', label: 'Mempool Congestion', category: 'Network', color: 'var(--amber)',
    render: (s) => {
      const c = mempoolCongestion(s.mempool?.feeRate);
      const color = c === 'HIGH' ? '🔴' : c === 'MEDIUM' ? '🟡' : c === 'LOW' ? '🟢' : '—';
      return { prefix: 'CONGESTION', value: c ? `${color} ${word(c)}` : '—' };
    } },
  { id: 'halving', label: 'Days to Halving', category: 'Network', color: 'var(--amber)',
    render: (s) => {
      const d = daysUntilHalving(s.network?.height);
      return { prefix: 'HALVING IN', value: d ? `${fmtNum(d)}d` : '—' };
    } },

  // ── INFRASTRUCTURE ──
  { id: 'node_sync', label: 'Node Sync %', category: 'Infrastructure', color: 'var(--green)',
    render: (s) => {
      const p = s.sync?.progress;
      if (p == null) return { prefix: 'SYNC', value: '—', valClass: 'green' };
      return { prefix: 'SYNC', value: p >= 0.9999 ? '✓ 100%' : `${(p*100).toFixed(2)}%`, valClass: 'green' };
    } },
  { id: 'node_peers', label: 'Node Peers', category: 'Infrastructure', color: 'var(--cyan)',
    render: (s) => {
      const n = s.nodeInfo;
      if (!n) return { prefix: 'PEERS', value: '—', valClass: 'cyan' };
      return { prefix: 'PEERS', value: `${n.peers||0} (${n.peersOut||0}↑ ${n.peersIn||0}↓)`, valClass: 'cyan' };
    } },
  { id: 'node_connected', label: 'Node Status', category: 'Infrastructure', color: 'var(--green)',
    render: (s) => ({ prefix: 'NODE', value: s.nodeInfo?.connected ? `🟢 ${word('LIVE')}` : `🔴 ${word('DOWN')}`, valClass: 'green' }) },
  { id: 'private_mode', label: 'Private Mode', category: 'Infrastructure', color: 'var(--cyan)',
    render: (s) => ({ prefix: 'PRIVATE', value: s.privateMode ? `🔒 ${word('ON')}` : word('OFF'), valClass: 'cyan' }) },

  // ── SESSION ──
  { id: 'pool_uptime', label: 'Pool Uptime', category: 'Session', color: 'var(--text-1)',
    render: (s, aliases, currency, uptime) => ({
      prefix: 'UPTIME', value: uptime ? fmtUptime(uptime) : '—'
    }) },
  { id: 'blocks_found_total', label: 'Blocks Found', category: 'Session', color: 'var(--green)',
    render: (s) => ({ prefix: 'BLOCKS FOUND', value: `${(s.blocks || []).length}`, valClass: 'green' }) },
  // ── PULSE (v1.6.0) ──
  { id: 'pulse', label: 'Pulse', category: 'Pulse', color: 'var(--amber)',
    render: (s) => {
      const ns = s.networkStats;
      if (!ns || !ns.enabled) return { prefix: '📡 PULSE', value: word('OFF') };      // 3.9.62: it said DISCOVERING, also to who had not joined
      if (!ns.pools) return { prefix: '📡 PULSE', value: word('CONNECTING') };
      const hr = ns.hashrate || 0;
      let hrText;
      if (hr >= 1e15) hrText = (hr/1e15).toFixed(2) + ' PH/s';
      else if (hr >= 1e12) hrText = (hr/1e12).toFixed(1) + ' TH/s';
      else if (hr >= 1e9) hrText = (hr/1e9).toFixed(1) + ' GH/s';
      else hrText = (hr/1e6).toFixed(0) + ' MH/s';
      return {
        prefix: '📡 PULSE',
        value: word(ns.pools === 1 ? '{n} POOL · {hr} · {m} MINERS' : '{n} POOLS · {hr} · {m} MINERS', { n: ns.pools, hr: hrText, m: ns.workers || 0 }),
      };
    } },

  // ── RETARGET (v1.11.46): difficulty change indicator ──
  // Promoted from header into ticker. RED if positive (harder), GREEN if negative.
  { id: 'retarget_pct', label: 'Difficulty Retarget', category: 'Network', color: 'var(--btc-orange)',
    render: (s) => {
      const pct = s?.retarget?.difficultyChange;
      if (pct == null) return { prefix: 'RETARGET', value: '—' };
      const sign = pct > 0 ? '+' : '';
      const valClass = pct > 0 ? 'red' : (pct < 0 ? 'green' : null);
      return { prefix: 'RETARGET', value: `${sign}${pct.toFixed(2)}%`, valClass };
    } },

  // ── COMPOSITE (v1.11.44): latest block info as a single ticker pill ──
  // Includes the outlined ₿ cube glyph (rendered inline in App.jsx Ticker
  // when render() returns glyph:true), plus height, miner, age.
  { id: 'latest_block', label: 'Latest Block', category: 'Network', color: 'var(--btc-orange)',
    render: (s) => {
      const latest = s.netBlocks?.[0];
      if (!latest) return { prefix: 'LATEST', value: '—', glyph: true, valClass: 'cyan' };
      const height = `#${fmtNum(latest.height)}`;
      const miner = latest.pool || '—';
      const age = latest.timestamp ? timeAgo(latest.timestamp * 1000).toLocaleUpperCase(localeOf()) : '—';
      return { prefix: 'LATEST',
        value: `${height} · ${miner} · ${age}`,
        glyph: true, valClass: 'cyan' };
    } },
];

// ── LoneStrike Cash ──
// BCH has no fee market and no 2016-block retarget, so those three stay out
// of Cash's ticker; these three tell its network story.
export const BTC_ONLY_METRICS = new Set(['priority_fee', 'congestion', 'retarget_pct']);
const fmtBytes = (b) => (b >= 1e6 ? `${(b / 1e6).toFixed(b >= 1e7 ? 0 : 1)} MB` : `${Math.max(0, Math.round(b / 1e3))} KB`);
export const CASH_METRICS = [
  // ASERT moves difficulty every block: how far it went over the last 144
  { id: 'difficulty_24h', label: 'Difficulty 24h', category: 'Network', color: 'var(--cyan)',
    render: (s) => {
      const pct = s?.difficulty24h;
      if (pct == null || !isFinite(pct)) return { prefix: 'DIFF 24H', value: '—' };
      const sign = pct > 0 ? '+' : '';
      return { prefix: 'DIFF 24H', value: `${sign}${pct.toFixed(2)}%`, valClass: pct > 0 ? 'red' : (pct < 0 ? 'green' : null) };
    } },
  // how full the next block is against the node's own size limit (adaptive since 2024)
  { id: 'next_block_fill', label: 'Next Block Fill', category: 'Network', color: 'var(--cyan)',
    render: (s) => {
      const nb = s?.nextBlock;
      if (!nb || !(nb.txs >= 0)) return { prefix: 'NEXT BLOCK', value: '—' };
      const pct = nb.limit > 0 ? ` · ${((nb.bytes / nb.limit) * 100).toFixed(nb.bytes / nb.limit < 0.001 ? 3 : 2)}%` : '';
      return { prefix: 'NEXT BLOCK', value: `${word('{n} TX', { n: fmtNum(nb.txs) })} · ${fmtBytes(nb.bytes || 0)}${pct}` };
    } },
  { id: 'mempool_size', label: 'Mempool Size', category: 'Network', color: 'var(--text-1)',
    render: (s) => ({ prefix: 'MEMPOOL', value: s?.nodeInfo?.mempoolBytes != null ? fmtBytes(s.nodeInfo.mempoolBytes) : '—' }) },
];

export const METRICS = IS_CASH
  ? [...ALL_METRICS.filter((m) => !BTC_ONLY_METRICS.has(m.id)), ...CASH_METRICS]
  : ALL_METRICS;

// Map for quick lookup by id
export const METRIC_MAP = Object.fromEntries(METRICS.map(m => [m.id, m]));

// Category order for the settings UI
export const METRIC_CATEGORIES = ['Performance', 'Workers', 'Odds', 'Network', 'Infrastructure', 'Session', 'Pulse'];

export const DEFAULT_CHUNK_SIZE   = 2;
export const DEFAULT_FADE_MS      = 5000;
