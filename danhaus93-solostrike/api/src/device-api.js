// ── Device API (v3.9.2) ─────────────────────────────────────────────────────
//
//   GET /api/device?key=<device key>
//
// One small JSON for gadgets that can't log in to Umbrel — a StackChan, an
// ESP32 screen, Home Assistant: the pool, each miner, the node, alerts, and a
// sentence ready to be spoken. Umbrel's login lets this one path through
// (PROXY_AUTH_WHITELIST in docker-compose.yml: both umbrelOS 1.x's app-proxy
// and 2.x's app gateway match the path without its query string, and a bare
// rule only that path). What opens it is the device key: separate from the
// dashboard's API key, good for this read and nothing else, and replaceable
// in Settings → Privacy → Device API. The API is off until a key is made.
//
// Miners are named by their worker name without the payout address
// (bc1q….rig1 → rig1).
//
// The sentence is in the language the dashboard is set to (say.js, 3.9.46).
// A gadget whose voice speaks another one asks for it: &lang=en

'use strict';

const fs = require('fs');
const crypto = require('crypto');
const { COIN } = require('./coin');
const { say: tell, inARow, numIn } = require('./say');
const { issueText } = require('./block-watcher');
const { ownName } = require('./worker-name');

const MAX_WORKERS = 64;
const RECENT_BLOCK_MS = 24 * 60 * 60 * 1000;   // "found block N!" for a day

// bc1q….rig1 → rig1; an address alone → bc1qex…7k2f
function shortName(name) {
  const n = String(name == null ? '' : name).replace(/[\u0000-\u001f\u007f-\u009f]/g, '');
  const own = ownName(n);
  if (!n.startsWith(own)) return own.slice(0, 48);
  return own.length > 14 ? `${own.slice(0, 6)}…${own.slice(-4)}` : own;      // it has none
}

const UNITS = [[1e18, 'EH/s', 'exahash'], [1e15, 'PH/s', 'petahash'], [1e12, 'TH/s', 'terahash'],
               [1e9, 'GH/s', 'gigahash'], [1e6, 'MH/s', 'megahash'], [1e3, 'KH/s', 'kilohash']];

function hashText(h) {
  const n = Number(h) || 0;
  for (const [v, u] of UNITS) if (n >= v) { const x = n / v; return `${x < 10 ? x.toFixed(2) : x < 100 ? x.toFixed(1) : x.toFixed(0)} ${u}`; }
  return `${Math.round(n)} H/s`;
}

// a number as it is spoken: 7.4, and 7,4 in Spanish; from 100 on without a fraction
const spoken = (x, lang) => numIn(lang, { maximumFractionDigits: x < 100 ? 1 : 0, useGrouping: false })(x);

// For speaking: "7.4 terahash", "270 gigahash"
function hashSpoken(h, lang = 'en') {
  const n = Number(h) || 0;
  for (const [v, , w] of UNITS) if (n >= v) return `${spoken(n / v, lang)} ${w}`;
  return `${Math.round(n)} hash`;
}

// For speaking: "1.2 billion", "345 million", "12 thousand". Other languages count their own way
// ("1,2 Milliarden", "12億"), and Intl knows how
function countSpoken(d, lang = 'en') {
  const n = Number(d) || 0;
  if (lang !== 'en') return numIn(lang, { notation: 'compact', compactDisplay: 'long', maximumFractionDigits: n < 1000 ? 0 : 1 })(n);
  for (const [v, w] of [[1e15, 'quadrillion'], [1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]) if (n >= v) return `${spoken(n / v, lang)} ${w}`;
  return String(Math.round(n));
}

function listSpoken(names, lang = 'en') {
  if (names.length > 1 && lang !== 'en') try { return new Intl.ListFormat(lang, { type: 'conjunction' }).format(names); } catch (_) { /* as in English, then */ }
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

// The JSON. getLive(name) gives a miner's own telemetry (temperature), if read.
function buildDeviceSummary(state, { now = Date.now(), getLive = () => null, lang = 'en' } = {}) {
  const s = state || {};
  const t = (text, vars) => tell(lang, text, vars), num = numIn(lang), app = COIN.app;
  const all = Object.values(s.workers || {}).filter(Boolean);
  const workers = all.map((w) => {
    let live = null;
    try { live = getLive(w.name) || null; } catch {}
    const tempC = live && Number.isFinite(live.tempC) ? Math.round(live.tempC) : null;
    return {
      name: shortName(w.name),
      online: w.status !== 'offline',
      hashrate: Number(w.hashrate) || 0,
      hashrateText: hashText(w.hashrate),
      hashrate1h: Number(w.hashrate1h) || 0,
      lastShareAgoSec: w.lastSeen ? Math.max(0, Math.round((now - w.lastSeen) / 1000)) : null,
      bestShare: Number(w.bestever) || Number(w.bestshare) || 0,
      tempC,
    };
  }).sort((a, b) => (b.online - a.online) || (b.hashrate - a.hashrate)).slice(0, MAX_WORKERS);
  const online = workers.filter((w) => w.online);
  const offline = workers.filter((w) => !w.online);

  const blocks = Array.isArray(s.blocks) ? s.blocks : [];
  const last = blocks[0] || null;
  const lastTs = last ? (last.ts || last.timestamp || 0) : 0;
  const issues = (Array.isArray(s.blockIssues) ? s.blockIssues : []).filter((i) => i && !i.ack);
  const submitting = !!(s.blockSubmit && s.blockSubmit.status === 'retrying');
  const node = s.nodeInfo || {};
  const sync = s.sync || {};
  // null until the node has been asked (just after a start); false once a poll
  // has failed, even if it never answered since the start
  const nodeConnected = s.nodeInfo ? node.connected !== false : (s.nodeFailingSince ? false : null);
  const syncing = !!sync.warn;
  const hashrate = Number(s.hashrate && s.hashrate.current) || 0;
  const best = Number(s.bestshare) || 0;

  // The sentence: what needs attention first, then how mining is going
  const say = [];
  const lost = issues.length ? (issues[0].kind ? issueText(issues[0], t, num).title : issues[0].title) || t('Block rejected') : null;
  if (submitting) say.push(t("Warning: {app} found a block and your Bitcoin node isn't answering.", { app }));
  if (lost) say.push(t('Warning: {what}.', { what: lost.replace(/\.$/, '') }));
  if (last && Number.isFinite(last.height) && now - lastTs < RECENT_BLOCK_MS) say.push(t('{app} found block {n}!', { app, n: num(last.height) }));
  if (nodeConnected === false) say.push(t("Your Bitcoin node isn't answering."));
  else if (syncing) say.push(t('Your Bitcoin node is syncing, {n} percent.', { n: Math.floor((Number(sync.progress) || 0) * 100) }));
  if (!online.length) {
    say.push(!workers.length ? t('No miners are connected.') : workers.length === 1 ? t('No miners are mining; your miner is offline.')
      : t('No miners are mining; all {n} are offline.', { n: workers.length }));
  } else {
    const rate = hashSpoken(hashrate, lang);
    say.push(workers.length === 1 ? t('Mining at {rate}, 1 of 1 miner online.', { rate }) : t('Mining at {rate}, {a} of {b} miners online.', { rate, a: online.length, b: workers.length }));
    if (offline.length === 1) say.push(t('{who} is offline.', { who: offline[0].name }));
    else if (offline.length > 1 && offline.length <= 3) say.push(t('{list} are offline.', { list: listSpoken(offline.map((w) => w.name), lang) }));
    else if (offline.length > 3) say.push(t('{n} miners are offline.', { n: offline.length }));
  }
  if (best > 0) say.push(t('Best share {n}.', { n: countSpoken(best, lang) }));

  return {
    v: 1,
    ts: now,
    app,
    version: s.version || null,
    say: inARow(...say),
    pool: {
      hashrate,
      hashrateText: hashText(hashrate),
      workersOnline: online.length,
      workersTotal: workers.length,
      bestShare: best,
      blocksFound: blocks.length,
      lastBlock: last ? { height: last.height ?? null, hash: last.hash || null, ts: lastTs || null,
                          finder: last.finder ? shortName(last.finder) : null } : null,
      lastShareAgoSec: s.shares && s.shares.lastShareAt ? Math.max(0, Math.round((now - s.shares.lastShareAt) / 1000)) : null,
    },
    network: {
      height: Number(s.network && s.network.height) || null,
      difficulty: Number(s.network && s.network.difficulty) || null,
      hashrate: Number(s.network && s.network.hashrate) || null,
    },
    odds: {
      perDay: s.odds && Number.isFinite(s.odds.perDay) ? s.odds.perDay : null,
      expectedDays: s.odds && Number.isFinite(s.odds.expectedDays) ? s.odds.expectedDays : null,
    },
    node: { connected: nodeConnected, syncing, syncProgress: Number.isFinite(sync.progress) ? sync.progress : null },
    alerts: {
      blockSubmitting: submitting,
      lostBlocks: issues.length,
      lostBlock: issues[0] ? { title: lost, height: issues[0].height ?? null } : null,
    },
    workers,
  };
}

// ── the device key ───────────────────────────────────────────────────────────
// A file of its own (mode 0600), apart from the dashboard's api-key.
function createDeviceKeys(file) {
  const read = () => {
    try { return fs.readFileSync(file, 'utf8').trim() || null; } catch { return null; }
  };
  let key = read();
  const write = () => {
    key = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(file, `${key}\n`, { mode: 0o600 });
    return key;
  };
  return {
    get: () => key,
    create: () => key || write(),
    regenerate: write,
    off: () => { key = null; try { fs.unlinkSync(file); } catch {} },
    matches(candidate) {
      if (!key || typeof candidate !== 'string') return false;
      const a = Buffer.from(candidate);
      const b = Buffer.from(key);
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    },
  };
}

module.exports = { buildDeviceSummary, createDeviceKeys, shortName, hashText, hashSpoken, countSpoken };
