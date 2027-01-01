// ── network-stats.js ─────────────────────────────────────────────────────────
//
//   The SoloStrike Network — anonymous, opt-in census over nostr.
//
//   Publishes anonymous pool stats (hashrate, worker count, version,
//   blocks found, and since 3.9.5 whether it runs on Umbrel or StartOS)
//   to nostr relays. Subscribes to other SoloStrike
//   installs and aggregates live network totals locally.
//
//   THREAT MODEL & DEFENSE LAYERS:
//
//   Tier 1:   Per-pubkey rate limiting (block spam from one bad actor).
//             Median-Absolute-Deviation outlier filter (block one big
//             liar from skewing the totals). Range validation on every
//             field. Schema check before trusting any payload.
//   Tier 2:   Encrypted identity at rest (privkey encrypted with a
//             device-bound salt before saving). Identity rotation
//             every 90 days (auto). Independent read keypair (so the
//             relay can't correlate our subscriptions vs publishing).
//             Plaintext-to-encrypted migration runs once at boot.
//   Tier 3:   Diversified relay pool (8 independent operators that
//             work, from a longer list: relays.js). Per-
//             broadcast random subset (publish to 5 of 8 each cycle so
//             no single operator sees all our broadcasts). Timing
//             jitter (5min ± 90s) defeats timing correlation.
//             Optional Tor routing through Umbrel's tor_proxy.
//
// ─────────────────────────────────────────────────────────────────────────────

const WebSocket = require('ws');
const { getBestDiffTracker, sanitizeInboundBd, mergePeerBd } = require('./best-diff');
const crypto = require('crypto');
const fs = require('fs-extra');
const path = require('path');
const dns = require('dns').promises;
const net = require('net');
const { URL } = require('url');

// ── nostr-tools (CommonJS imports for older bundles) ────────────────────────
let finalizeEvent, generateSecretKey, getPublicKey, verifyEvent, getEventHash;
try {
  // Newer API path
  const pure = require('nostr-tools/pure');
  finalizeEvent     = pure.finalizeEvent;
  generateSecretKey = pure.generateSecretKey;
  getPublicKey      = pure.getPublicKey;
  verifyEvent       = pure.verifyEvent;
  getEventHash      = pure.getEventHash;
} catch (_) {
  // Fallback for older builds
  ({
    finalizeEvent,
    generateSecretKey,
    getPublicKey,
    verifyEvent,
    getEventHash,
  } = require('nostr-tools'));
}
const aliasReg = require('./alias-registry');
const { lsPlatform, platformFromBroadcast } = require('./platform');
const { themeId } = require('./pulse-theme');
const weekLuck = require('./week-luck');                          // 3.9.51: the Luckiest Striker race

// ── Optional Tor support via socks-proxy-agent ──────────────────────────────
// We require it inside a try so installs without socks-proxy-agent in their
// node_modules just get Pulse-without-Tor. The module is in package.json so
// this should always succeed on a clean build, but the guard keeps the
// service from crash-looping on a partially-installed container.
let SocksProxyAgent;
try {
  ({ SocksProxyAgent } = require('socks-proxy-agent'));
} catch (_) { /* Tor unavailable; toggle becomes a no-op */ }

// ── Constants ────────────────────────────────────────────────────────────────

// Which relays: relays.js, since 3.9.66. Eight at a time, from a longer list, those that work
const { createRelays, LIST: RELAY_LIST, KEY: RELAY_KEY } = require('./relays');
// Per-broadcast subset size — picks N random relays each cycle
const PUBLISH_SUBSET_SIZE = 5;

const PUBLISH_INTERVAL_MS = 5 * 60 * 1000;          // 5 minutes baseline
const PUBLISH_JITTER_MS   = 90 * 1000;              // ±90s random offset
const SUBSCRIBE_WINDOW_MS = 15 * 60 * 1000;         // count events from last 15 min
const RECONNECT_DELAY_MS  = 30 * 1000;              // 30s between reconnect attempts
// 3.9.21: a relay that keeps failing waits longer each time, 30 s doubling up to
// 15 min, and starts over at 30 s once a connection to it has stayed up a
// minute. Through Tor some relays refuse every time: on Gavin's Umbrel four of
// the eight logged an error every 30 s, all day (about 140 lines an hour).
const RECONNECT_MAX_MS    = 15 * 60 * 1000;
const RELAY_STEADY_MS     = 60 * 1000;

// ── v3.9.1: is Pulse actually working? ──────────────────────────────────────
// Until 3.9.1 the Pulse card said LIVE whenever the pool had joined, even with
// every relay out of reach, so it showed LIVE and 0 pools with nothing to say
// why. pulseHealth() is what the card shows now:
//   blocked     Complete Privacy, or Privacy → Pulse network, keeps it offline
//   connecting  (re)connecting, for up to CONNECT_GRACE_MS
//   no-relays   no relay connected: Tor, a firewall, DNS, no internet
//   clock       relays connected, but this machine's clock is off by more than
//               CLOCK_SKEW_LIMIT_SEC. Broadcasts count from the last 15 minutes
//               to 5 minutes ahead by this clock, so one 15 minutes fast sees
//               none, and one over 5 minutes slow drops the newest.
//   live        relays connected
// The clock is the relays': the Date header of their handshake, or of their
// NIP-11 info page when the handshake has none.
const CONNECT_GRACE_MS     = 45 * 1000;
const CLOCK_SKEW_LIMIT_SEC = 300;
const TOR_WATCHDOG_MS      = 90 * 1000;   // Tor answers, but no relay connects through it
const TOR_RELAY_PROBE_MS   = 30 * 1000;   // one relay through Tor before trusting Tor again

function medianOf(nums) {
  const a = (nums || []).filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2);
}

// This machine's clock against a Date header, in seconds; positive is fast.
function clockOffsetSec(dateHeader, localMs = Date.now()) {
  const t = Date.parse(dateHeader || '');
  return Number.isFinite(t) ? Math.round((localMs - t) / 1000) : null;
}

function pulseHealth({ blockedBy = null, relaysConfigured = 0, relaysConnected = 0, connectingSince = 0,
                       now = Date.now(), clockSkewSec = null, torState = 'off', torError = null,
                       graceMs = CONNECT_GRACE_MS } = {}) {
  const out = {
    relaysConfigured,
    relaysConnected,
    clockSkewSec: Number.isFinite(clockSkewSec) ? clockSkewSec : null,
    tor: torState && torState !== 'off' ? { state: torState, error: torError || null } : null,
  };
  if (blockedBy) return { status: 'blocked', reason: blockedBy, ...out };
  if (!relaysConnected) return { status: now - connectingSince < graceMs ? 'connecting' : 'no-relays', ...out };
  if (out.clockSkewSec !== null && Math.abs(out.clockSkewSec) > CLOCK_SKEW_LIMIT_SEC) return { status: 'clock', ...out };
  return { status: 'live', ...out };
}
const EVENT_KIND          = 30078;                  // parameterized replaceable
// Each app has its own Pulse network: LoneStrike keeps solostrike-stats, every
// pool's tag since 1.11; LoneStrike Cash broadcasts and listens on its own.
const TAG_NAME            = require('./coin').COIN.pulseTag;

// ── v2.x: Benchmark broadcast whitelist (FAIL-CLOSED) ────────────────────────
// The crowdsourced tuning benchmark will broadcast per-model aggregates. This
// is the SINGLE chokepoint every benchmark payload MUST pass through before it
// can leave this node. It is a WHITELIST, not a blocklist: only the fields
// named here can ever be emitted. Anything not on this list — identity (BTC
// address, hostname, MAC, ssid), IPs, the entire `live.advanced` blob, and any
// field added by future firmware — is dropped by default. This fails closed:
// forgetting to exclude a sensitive field cannot leak it, because nothing is
// included unless explicitly allowed here.
const BENCHMARK_BROADCAST_ALLOWED_FIELDS = Object.freeze([
  'model',         // e.g. "BitAxe Gamma" — hardware class, not identity
  'asic',          // e.g. "BM1370" — ASIC chip model, hardware class
  'boardVersion',  // e.g. "601" — hardware variant for bucketing
  'freq',          // MHz
  'coreVoltage',   // mV (set/target)
  'ths',           // reported hashrate, TH/s
  'jth',           // efficiency, J/TH
  'tempC',         // chip temp °C — an OUTCOME (measured), part of tuning picture
  'rejectPct',     // share reject %
  'fanRpm',        // fan speed RPM — measured cooling reading (non-identifying)
  'fanPct',        // fan duty % — measured cooling reading (non-identifying)
]);
// Sanitize a candidate benchmark payload down to only allowed numeric/string
// fields. Any object/array/identity value or unknown key is discarded.
function sanitizeBenchmarkPayload(candidate) {
  const out = {};
  if (!candidate || typeof candidate !== 'object') return out;
  for (const k of BENCHMARK_BROADCAST_ALLOWED_FIELDS) {
    const v = candidate[k];
    if (v == null) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'string') out[k] = v.slice(0, 40); // bounded, no nested objects
  }
  return out;
}

// v2.x: build this node's per-model benchmark summaries from local telemetry.
// One summary per BUCKET (model + ASIC chip + board revision), NOT per worker —
// a striker with 4 Nanos contributes one Nano summary, protecting fleet size
// and keeping the payload tiny. Only STABLE rigs are eligible: warmed up
// (uptime past the warm-up window), a real efficiency reading, and a low reject
// rate — because hashrate and power fluctuate, a fresh or unstable rig would
// post a misleading number. Each summary is routed through
// sanitizeBenchmarkPayload() so only whitelisted fields can ever leave.
const BENCH_MIN_UPTIME_SEC = 3600;   // 1h warmed up
const BENCH_MAX_REJECT_PCT = 2;      // exclude unstable rigs
function buildBenchmarkSummaries(liveMap) {
  if (!liveMap || typeof liveMap !== 'object') return [];
  const buckets = new Map();
  for (const w of Object.values(liveMap)) {
    if (!w) continue;
    if (w.efficiencyJTH == null || !(w.efficiencyJTH > 0)) continue;
    if (w.uptimeSec == null || w.uptimeSec < BENCH_MIN_UPTIME_SEC) continue;
    if (w.rejectPct != null && w.rejectPct > BENCH_MAX_REJECT_PCT) continue;
    if (w.frequencyMhz == null) continue; // voltage optional: LuxOS/Whatsminer don't expose it
    const model = (w.model || w.asicModel || 'unknown');
    const board = (w.boardVersion != null ? String(w.boardVersion) : '');
    const asic = (w.asicModel || '');
    const key = `${model}|${asic}|${board}`;
    if (!buckets.has(key)) buckets.set(key, { model, asic, board, rows: [] });
    const ths = (w.hashrateSustained != null ? w.hashrateSustained
                 : w.hr1d != null ? w.hr1d
                 : w.hashrateReported);
    // v2.x: derive efficiency from the SAME sustained hashrate we report as ths,
    // AND from smoothed power (powerSustained) — instantaneous power bounces, so
    // using it against a smoothed hashrate made J/TH swing (26→22 poll-to-poll).
    // Both sides now averaged → stable, believable efficiency.
    const thsVal = ths != null ? ths / 1e12 : null;
    const pw = (w.powerSustained != null ? w.powerSustained : w.powerW);
    const jth = (pw > 0 && thsVal > 0)
      ? +(pw / thsVal).toFixed(2)
      : (w.efficiencyJTH != null ? +w.efficiencyJTH.toFixed(2) : null);
    if (jth == null) continue; // can't benchmark without an efficiency figure
    // v2.x: SETTINGS half of the benchmark = the values a user would TYPE into
    // their miner. Core voltage must be the SET/target (coreVoltageSetMv), not the
    // measured/sagged reading (coreVoltageMv) — otherwise "copy the champion's
    // settings" hands people the wrong number. Avalon has no settable per-domain
    // voltage, so it falls back to its per-chip measured avg (frontend labels it
    // "not directly settable"). Temp/reject are OUTCOMES (measured), kept as-is.
    const setV = (w.coreVoltageSetMv != null ? w.coreVoltageSetMv : w.coreVoltageMv);
    const temp = (w.tempC != null ? w.tempC
                  : w.chipTempAvg != null ? w.chipTempAvg
                  : null);
    buckets.get(key).rows.push({
      freq: w.frequencyMhz,
      coreVoltage: setV,
      ths: thsVal != null ? +thsVal.toFixed(3) : null,
      jth,
      tempC: temp != null ? +Number(temp).toFixed(1) : null,
      // v2.x: do NOT coerce unknown reject to 0 — that fabricates a "0%" reading
      // for miners we don't capture reject data from (e.g. Avalon/cgminer). Keep
      // null so the UI shows "—" (unknown) instead of an invented clean rate.
      rejectPct: w.rejectPct != null ? +w.rejectPct.toFixed(3) : null,
      // Fan is a MEASURED cooling reading (usually auto, not a set knob). Ride it
      // along like temp/reject; null stays null so fanless/passive rigs show "—".
      fanRpm: w.fanRpm != null ? Math.round(w.fanRpm) : null,
      fanPct: w.fanPct != null ? Math.round(w.fanPct) : null,
    });
  }
  const med = (arr) => {
    const a = arr.filter(x => x != null && Number.isFinite(x)).sort((x, y) => x - y);
    if (!a.length) return null;
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  };
  const out = [];
  for (const b of buckets.values()) {
    const summary = sanitizeBenchmarkPayload({
      model: b.model,
      asic: b.asic || undefined,
      boardVersion: b.board || undefined,
      freq: Math.round(med(b.rows.map(r => r.freq))),
      coreVoltage: (() => { const m = med(b.rows.map(r => r.coreVoltage)); return m != null ? Math.round(m) : undefined; })(),
      ths: +(med(b.rows.map(r => r.ths)) || 0).toFixed(3),
      jth: +(med(b.rows.map(r => r.jth)) || 0).toFixed(2),
      tempC: +(med(b.rows.map(r => r.tempC)) || 0).toFixed(1) || undefined,
      rejectPct: (() => { const m = med(b.rows.map(r => r.rejectPct)); return m != null ? +m.toFixed(3) : undefined; })(),
      fanRpm: (() => { const m = med(b.rows.map(r => r.fanRpm)); return m != null ? Math.round(m) : undefined; })(),
      fanPct: (() => { const m = med(b.rows.map(r => r.fanPct)); return m != null ? Math.round(m) : undefined; })(),
    });
    if (summary.freq > 0 && summary.jth > 0) out.push(summary);
  }
  return out.slice(0, 12);
}


// Outbound throttle: we never broadcast our own pool more than once every 4 min,
// regardless of how many times we get poked
const MIN_OWN_BROADCAST_INTERVAL_MS = 4 * 60 * 1000;

// Inbound rate limit: any single pubkey can't deliver more than 1 event / 4min
// (otherwise we drop it as spam — typical legitimate broadcast is one per 5min)
// Tier 1 — Per-pubkey rate limit (block spam from one bad actor)
const MIN_PUBKEY_INTERVAL_SEC = 240;                 // 4 min between events from same pubkey
const PUBKEY_HISTORY_TTL_MS   = 30 * 60 * 1000;     // forget pubkeys we haven't seen in 30 min

// Hard ceilings — anything above these is plainly bogus
const MAX_HASHRATE_HPS  = 10e15;                    // 10 PH/s
// 3.9.28: the ceiling for a pool's full hashrate (hashrateFull, censusHashrate).
// 10 PH/s was "impossible for a home pool" until hashrate rentals: a solo pool
// with a Braiins rental ran 22.8 PH/s (Gavin, Cash Dev, 2026-12-20) and showed
// as 10 PH/s. 1 EH/s still turns away a plainly bogus figure.
const MAX_HASHRATE_FULL_HPS = 1e18;                 // 1 EH/s
const MAX_WORKERS       = 1000;
const MAX_BLOCKS        = 1e6;                       // sanity cap
const MAX_VERSION_LEN   = 16;                        // version strings are short
// Peers drop a broadcast whose content is longer than this, so ours has to
// fit (fitCensusContent).
const MAX_CONTENT_CHARS = 2048;

// Outlier filtering — Median Absolute Deviation, drop entries > 5×MAD from median.
// v1.11.x: DISABLED. Pulse is an ambient, opt-in community visualization, not an
// audited statistic. The MAD filter dropped genuinely-large-but-real miners (a
// 1 PH/s rig among hobbyists is ~250,000× MAD from the median — no sane multiplier
// keeps it), so legitimate participants vanished from the globe. We now show all
// self-reported entries that pass the absolute MAX_HASHRATE_HPS ceiling, and the
// Strikers modal carries a disclaimer that figures are self-reported / unverified.
// Flip OUTLIER_FILTER_ENABLED back to true to restore the old behavior.
const OUTLIER_FILTER_ENABLED = false;
const OUTLIER_MAD_MULTIPLIER = 5;
const OUTLIER_MIN_SAMPLES    = 5;                    // need >= 5 to compute median meaningfully

// Identity rotation
const KEY_ROTATION_INTERVAL_MS = 90 * 24 * 60 * 60 * 1000;  // 90 days
const ENCRYPTION_VERSION       = 'v1';

// ── Utility — random subset selection ───────────────────────────────────────
function shuffled(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ── Outlier filtering — Median Absolute Deviation ──────────────────────────
// MAD is more robust than stddev because a single huge value can't poison
// the median. If a hostile broadcaster says "1 EH/s", the median is unmoved
// and the broadcast gets clipped.
function medianAbsoluteDeviation(values) {
  if (values.length === 0) return { median: 0, mad: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const deviations = sorted.map(v => Math.abs(v - median));
  deviations.sort((a, b) => a - b);
  const mad = deviations[Math.floor(deviations.length / 2)];
  return { median, mad };
}

function isOutlier(value, median, mad) {
  if (mad === 0) return false; // can't determine outlier with zero deviation
  return Math.abs(value - median) > OUTLIER_MAD_MULTIPLIER * mad;
}

// ── Pool pin location (privacy-preserving 5° grid snap) ────────────────────
// Users can opt into broadcasting a coarse approximate location for the
// network globe. We always SNAP server-side too — never store/transmit
// finer than 5° (~500km cells, US-state-sized regions). Even if a malicious
// client sent precise coordinates, this re-snap step discards the precision.
const LOC_GRID_DEG = 5;
function snapToLocGrid(lat, lon) {
  return [
    Math.round(lat / LOC_GRID_DEG) * LOC_GRID_DEG,
    Math.round(lon / LOC_GRID_DEG) * LOC_GRID_DEG,
  ];
}

// ── Identity encryption (Tier 2 hardening) ─────────────────────────────────
// Encrypt the privkey at rest with a device-bound salt that we store in the
// same config file. This is NOT a security boundary against an attacker who
// can read the file (they have both halves), but it's defense against casual
// disk inspection: viewing the JSON doesn't immediately leak the private key.
function getDeviceSalt(cfg) {
  if (cfg.pulseDeviceSalt && /^[0-9a-f]{64}$/.test(cfg.pulseDeviceSalt)) {
    return Buffer.from(cfg.pulseDeviceSalt, 'hex');
  }
  // First-time generation — random, stable for the lifetime of this install
  const salt = crypto.randomBytes(32);
  cfg.pulseDeviceSalt = salt.toString('hex');
  return salt;
}

function encryptIdentityKey(plaintextHex, cfg) {
  const salt = getDeviceSalt(cfg);
  const key = crypto.scryptSync(salt, 'solostrike-pulse-v1', 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(Buffer.from(plaintextHex, 'hex')), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTION_VERSION}:${iv.toString('base64')}${enc.toString('base64')}${tag.toString('base64')}`;
}

function decryptIdentityKey(stored, cfg) {
  if (!stored || typeof stored !== 'string') return null;
  // Migration: old plaintext keys (64 hex chars) — accept but trigger re-encrypt
  if (/^[0-9a-f]{64}$/.test(stored)) {
    return { plaintext: stored, needsMigration: true };
  }
  if (!stored.startsWith(`${ENCRYPTION_VERSION}:`)) return null;
  try {
    const body = stored.slice(`${ENCRYPTION_VERSION}:`.length);
    // iv is 12 bytes → 16 base64 chars; tag is 16 bytes → 24 base64 chars
    const ivB64  = body.slice(0, 16);
    const tagB64 = body.slice(-24);
    const encB64 = body.slice(16, -24);
    const iv  = Buffer.from(ivB64, 'base64');
    const tag = Buffer.from(tagB64, 'base64');
    const enc = Buffer.from(encB64, 'base64');
    const salt = getDeviceSalt(cfg);
    const key = crypto.scryptSync(salt, 'solostrike-pulse-v1', 32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const dec = Buffer.concat([decipher.update(enc), decipher.final()]);
    return { plaintext: dec.toString('hex'), needsMigration: false };
  } catch (e) {
    console.warn('[network-stats] Identity decryption failed:', e.message);
    return null;
  }
}

// ── Schema validation (Tier 1 hardening) ───────────────────────────────────
// Run on every inbound event before trusting any field. Drops malformed,
// out-of-range, or unsigned events. Returns parsed payload + accept flag.
function validateAndExtractEvent(ev, ourPubkey) {
  // Basic shape
  if (!ev || typeof ev !== 'object') return { ok: false, reason: 'bad-event-shape' };
  if (typeof ev.id !== 'string' || !/^[0-9a-f]{64}$/.test(ev.id)) {
    return { ok: false, reason: 'bad-id' };
  }
  if (typeof ev.pubkey !== 'string' || !/^[0-9a-f]{64}$/.test(ev.pubkey)) {
    return { ok: false, reason: 'bad-pubkey' };
  }
  if (typeof ev.kind !== 'number' || ev.kind !== EVENT_KIND) {
    return { ok: false, reason: 'wrong-kind' };
  }
  if (typeof ev.created_at !== 'number') {
    return { ok: false, reason: 'bad-timestamp' };
  }

  // Time window — drop anything older than our subscription window or further
  // in the future than 5 min (clock skew tolerance)
  const nowSec = Math.floor(Date.now() / 1000);
  const ageSec = nowSec - ev.created_at;
  if (ageSec > Math.floor(SUBSCRIBE_WINDOW_MS / 1000)) {
    return { ok: false, reason: 'too-old' };
  }
  if (ageSec < -300) {
    return { ok: false, reason: 'future-timestamp' };
  }

  // Tag presence — must have ['t', 'solostrike-stats'] for filter narrowing
  if (!Array.isArray(ev.tags) || !ev.tags.some(t => Array.isArray(t) && t[0] === 't' && t[1] === TAG_NAME)) {
    return { ok: false, reason: 'missing-tag' };
  }

  // Content — JSON, has the four fields with valid ranges
  if (typeof ev.content !== 'string' || ev.content.length > MAX_CONTENT_CHARS) {
    return { ok: false, reason: 'bad-content-size' };
  }
  let data;
  try { data = JSON.parse(ev.content); } catch { return { ok: false, reason: 'bad-content-json' }; }
  if (!data || typeof data !== 'object') return { ok: false, reason: 'bad-content-type' };

  const hashrate = Number(data.hashrate);
  if (!Number.isFinite(hashrate) || hashrate < 0 || hashrate > MAX_HASHRATE_HPS) {
    return { ok: false, reason: 'hashrate-range' };
  }
  // 3.9.28: a pool past the 10 PH/s ceiling states the ceiling in `hashrate`,
  // for versions through 3.9.27, and its full hashrate in `hashrateFull`
  // (censusHashrate). It's read only from a broadcast that stated the ceiling
  // itself, and only at or above it, up to MAX_HASHRATE_FULL_HPS; any other
  // value leaves the pool at the hashrate it stated.
  let fullHashrate = hashrate;
  if (hashrate === MAX_HASHRATE_HPS && (typeof data.hashrateFull === 'number' || typeof data.hashrateFull === 'string')) {
    const f = Number(data.hashrateFull);
    if (Number.isFinite(f) && f >= MAX_HASHRATE_HPS && f <= MAX_HASHRATE_FULL_HPS) fullHashrate = Math.round(f);
  }
  const workers = Number(data.workers);
  if (!Number.isFinite(workers) || workers < 0 || workers > MAX_WORKERS) {
    return { ok: false, reason: 'workers-range' };
  }
  const blocks = Number(data.blocks);
  if (!Number.isFinite(blocks) || blocks < 0 || blocks > MAX_BLOCKS) {
    return { ok: false, reason: 'blocks-range' };
  }
  const version = typeof data.version === 'string' && data.version.length <= MAX_VERSION_LEN
    ? data.version
    : 'unknown';

  // Optional pool location. Validate range; always re-snap server-side
  // even if the broadcaster pre-snapped, so the privacy invariant (≤5°
  // resolution) is enforced regardless of whether peers respect it.
  let loc = null;
  if (data.loc !== undefined) {
    if (Array.isArray(data.loc) && data.loc.length === 2) {
      const [latRaw, lonRaw] = data.loc;
      if (Number.isFinite(latRaw) && Number.isFinite(lonRaw)
          && latRaw >= -90 && latRaw <= 90
          && lonRaw >= -180 && lonRaw <= 180) {
        loc = snapToLocGrid(latRaw, lonRaw);
      }
    }
  }

  // vX: optional self-declared roster flag — a region code the peer chose to
  // show on the roster/globe instead of the geo-guess. Country ("US") or
  // subdivision ("US-TX"). No coordinates — just a short region code. Strict
  // format whitelist; the UI re-validates against known codes before render.
  let rf = null;
  if (typeof data.rf === 'string' && /^[A-Z]{2}(-[A-Z]{2,3})?$/.test(data.rf)) {
    rf = data.rf;
  }

  // v1.12.x: optional lastStrike — most recent block this peer claims found.
  // Validated for shape + sanity ranges. Block height bounded to current
  // chain tip + 1000 (defense against forged future blocks).
  let lastStrike = null;
  if (data.lastStrike !== undefined && data.lastStrike !== null) {
    if (typeof data.lastStrike === 'object'
        && Number.isFinite(data.lastStrike.height)
        && Number.isFinite(data.lastStrike.ts)
        && data.lastStrike.height >= 1
        && data.lastStrike.height <= 10_000_000  // sanity: way beyond current chain
        && data.lastStrike.ts >= 1_230_000_000   // post-genesis
        && data.lastStrike.ts <= (Date.now() / 1000) + 600) { // ≤10min future
      lastStrike = {
        height: Math.floor(data.lastStrike.height),
        ts: Math.floor(data.lastStrike.ts),
      };
    }
  }

  // v1.12.x: optional firstSeen — when this peer claims to have first
  // activated. Defensive: must be ≥ 2024-01-01 (after SoloStrike existed)
  // and ≤ event created_at. We don't trust this blindly — see the merge
  // logic in the consumer.
  let firstSeen = null;
  if (data.firstSeen !== undefined && Number.isFinite(data.firstSeen)) {
    if (data.firstSeen >= 1704067200 && data.firstSeen <= ev.created_at) {
      firstSeen = Math.floor(data.firstSeen);
    }
  }

  // v3.7.0: optional bd — peer's best accepted-share diff record. Shape,
  // range and timestamp validated; monotonic merge happens in the consumer.
  const bd = sanitizeInboundBd(data.bd, ev.created_at);

  // v2.x: optional benchmarks — peer's per-bucket tuning summaries. Each entry
  // is independently shape-validated and range-clamped; anything malformed is
  // dropped. Hard sanity ceilings defend against forged "champion" numbers (the
  // consumer also applies MAD + per-model floor).
  let benchmarks = null;
  if (Array.isArray(data.benchmarks)) {
    const clean = [];
    for (const b of data.benchmarks.slice(0, 12)) {
      if (!b || typeof b !== 'object') continue;
      const model = typeof b.model === 'string' ? b.model.slice(0, 40) : null;
      if (!model) continue;
      const freq = Number(b.freq), cv = Number(b.coreVoltage);
      const ths = Number(b.ths), jth = Number(b.jth), rej = Number(b.rejectPct);
      const tmp = Number(b.tempC);
      if (!Number.isFinite(freq) || freq <= 0 || freq > 2000) continue;
      if (!Number.isFinite(jth) || jth <= 0 || jth > 500) continue;
      if (!Number.isFinite(ths) || ths < 0 || ths > 2000) continue;
      clean.push({
        model,
        asic: typeof b.asic === 'string' ? b.asic.slice(0, 24) : '',
        boardVersion: typeof b.boardVersion === 'string' ? b.boardVersion.slice(0, 16) : '',
        freq: Math.round(freq),
        coreVoltage: (Number.isFinite(cv) && cv > 0 && cv < 20000) ? Math.round(cv) : null,
        ths: +ths.toFixed(3),
        jth: +jth.toFixed(2),
        tempC: (Number.isFinite(tmp) && tmp > 0 && tmp < 200) ? +tmp.toFixed(1) : null,
        rejectPct: (Number.isFinite(rej) && rej >= 0 && rej <= 100) ? +rej.toFixed(3) : null,
        // v2.x: carry the peer's cooling reading so runner-up leaderboard rows
        // show fan too (was previously stripped here → only champion had fan).
        fanRpm: (() => { const n = Number(b.fanRpm); return (Number.isFinite(n) && n >= 0 && n < 30000) ? Math.round(n) : null; })(),
        fanPct: (() => { const n = Number(b.fanPct); return (Number.isFinite(n) && n >= 0 && n <= 100) ? Math.round(n) : null; })(),
      });
    }
    if (clean.length) benchmarks = clean;
  }

  // Signature — verify last (most expensive). Skip our own (we trust local).
  if (ev.pubkey === ourPubkey) {
    // Echo of our own broadcast — fine, accept
  } else {
    if (typeof verifyEvent === 'function' && !verifyEvent(ev)) {
      return { ok: false, reason: 'bad-signature' };
    }
  }

  return {
    ok: true,
    pubkey: ev.pubkey,
    created_at: ev.created_at,
    payload: { hashrate: fullHashrate, workers, blocks, version: version || 'unknown', loc, rf, lastStrike, firstSeen, benchmarks, bd,
      // v3.9.5: the OS the pool runs on, 'umbrel' or 'startos'; null from
      // versions before 3.9.5 and for any value this version doesn't know.
      os: platformFromBroadcast(data.os),
      // 3.9.47: the theme its dashboard wears; null from older versions
      theme: themeId(data.theme),
      // 3.9.51: its week so far and the one before, for the Luckiest Striker race; null from older versions
      wl: weekLuck.readWeek(data.wl, ev.created_at * 1000),
      alias: (typeof data.alias === 'string' && /^[A-Za-z0-9](?:[A-Za-z0-9 ._'\-]{0,22}[A-Za-z0-9])?$/.test(data.alias.trim().replace(/\s+/g,' ')) ? data.alias.trim().replace(/\s+/g,' ') : null) },
  };
}

// ── Main controller factory ─────────────────────────────────────────────────
// week: this pool's own week (week-luck.js, createWeek); champions: who won the last one (createChampions)
// relays: the list to go down, best first; relayKey, relayCheck: who may renew it, and what an address may look like (tests)
function startNetworkStats({ state, cfg, savePersist, getLive, relays = RELAY_LIST, relayKey = RELAY_KEY, relayCheck, timings = {}, week = null, champions = null, strikes = null }) {
  const T = { grace: CONNECT_GRACE_MS, torWatchdog: TOR_WATCHDOG_MS, torRelayProbe: TOR_RELAY_PROBE_MS,
              torRecovery: 5 * 60 * 1000, reconnect: RECONNECT_DELAY_MS, health: 5000, handshake: 30 * 1000,
              reconnectMax: RECONNECT_MAX_MS, steady: RELAY_STEADY_MS, judge: 25 * 1000, settle: 60 * 1000,
              ...timings };
  // ── Identity bootstrap ─────────────────────────────────────────────────
  // First boot: generate and encrypt. Existing install: decrypt. Plaintext
  // legacy keys get re-encrypted on first save.
  const sockets = new Map();        // url -> WebSocket
  const reconnectTimers = new Map(); // url -> Timer
  // 3.9.21: failures in a row per relay (the backoff), and when each socket opened
  const relayFails = new Map();      // url -> count
  const openedAt = new WeakMap();    // ws -> ms
  // the wait before the next try: T.reconnect, doubled per failure, up to T.reconnectMax
  const backoffMs = (n) => Math.min(T.reconnectMax, T.reconnect * Math.pow(2, Math.min(n, 16)));
  // log a failure only as a streak starts, and once more when it has reached the slowest retry
  const logFailure = (n) => n === 0 || (backoffMs(n) >= T.reconnectMax && backoffMs(n - 1) < T.reconnectMax);
  const subId = 'solostrike-' + crypto.randomBytes(4).toString('hex');
  // 3.9.66: who is in use and who sits out, and why
  const pool = createRelays({ list: relays, key: relayKey, verify: verifyEvent, ...(relayCheck ? { check: relayCheck } : null), saved: cfg.pulseRelays,
    save: (o) => { cfg.pulseRelays = o; if (typeof savePersist === 'function') try { Promise.resolve(savePersist({ pulseRelays: o })).catch(() => {}); } catch { /* the next time */ } }, log: (l) => console.log(`[network-stats] ${l}`) });
  const isOpen = (u) => sockets.has(u) && sockets.get(u).readyState === WebSocket.OPEN, openCount = () => [...sockets.keys()].filter(isOpen).length;
  let round = null;                  // our latest message, and what became of it at each relay it went to

  function saveIdentity() {
    if (typeof savePersist === 'function') {
      try {
        savePersist({
          nostrPrivkey: cfg.nostrPrivkey,
          nostrInstallId: cfg.nostrInstallId,
          pulseDeviceSalt: cfg.pulseDeviceSalt,
          networkStatsEnabled: !!cfg.networkStatsEnabled,
          pulseTorEnabled: !!cfg.pulseTorEnabled,
          // v1.12.x: persist when this install first joined the network. Used
          // for the "Joined Nd ago" badge in the Strikers modal and broadcast
          // to peers so they can show it for us. Rotates on identity rotation
          // (every 90 days) — that's intentional, fresh identity = fresh start.
          pulseFirstSeen: cfg.pulseFirstSeen,
          // v3.6.3: THE missing field. The claim handler set cfg.pulseAlias and
          // called saveIdentity(), but the payload never included it — so every
          // API restart silently dropped the name from broadcasts and peers saw
          // bare striker-XXXX again. Registry looked perfect the whole time.
          pulseAlias: cfg.pulseAlias || null,
        });
      } catch (e) {
        console.warn('[network-stats] saveIdentity failed:', e.message);
      }
    }
  }

  let plaintextForBackup = null;
  let privkeyBytes;

  const decrypted = decryptIdentityKey(cfg.nostrPrivkey, cfg);
  if (decrypted && decrypted.plaintext) {
    plaintextForBackup = decrypted.plaintext;
    privkeyBytes = Buffer.from(decrypted.plaintext, 'hex');
    if (decrypted.needsMigration) {
      cfg.nostrPrivkey = encryptIdentityKey(decrypted.plaintext, cfg);
      console.log('[network-stats] Migrated plaintext identity → encrypted v1');
    }
    if (!cfg.nostrInstallId) {
      cfg.nostrInstallId = crypto.randomUUID();
    }
  } else {
    // Fresh install or unrecoverable — generate
    const sk = generateSecretKey();
    plaintextForBackup = Buffer.from(sk).toString('hex');
    privkeyBytes = sk;
    cfg.nostrPrivkey = encryptIdentityKey(plaintextForBackup, cfg);
    cfg.nostrInstallId = crypto.randomUUID();
  }

  // v1.12.x: stamp pulseFirstSeen if not yet recorded. For brand-new identities
  // this is now-ish (matches "0d ago"). For users upgrading from v1.11.x, this
  // ALSO stamps now — so existing peers will show "0d ago" on first upgrade.
  // That's a one-time cosmetic acceptable tradeoff (we don't know when they
  // really first activated; we never persisted it before).
  if (!Number.isFinite(cfg.pulseFirstSeen) || cfg.pulseFirstSeen <= 0) {
    cfg.pulseFirstSeen = Math.floor(Date.now() / 1000);
  }

  const pubkey = getPublicKey(privkeyBytes);
  const installId = cfg.nostrInstallId;

  const ephemeralReadKey = generateSecretKey();
  const ephemeralReadPubkey = getPublicKey(ephemeralReadKey);

  console.log(`[network-stats] Identity: pubkey=${pubkey.slice(0,16)}... installId=${installId.slice(0,8)}... readkey=${ephemeralReadPubkey.slice(0,8)}...`);

  const seenEvents = new Map();
  const lastSeenPerPubkey = new Map();
  const droppedReasons = new Map();
  let lastOwnBroadcastAt = 0;

  state.networkStats = {
    enabled: !!cfg.networkStatsEnabled,
    pools: 0,
    hashrate: 0,
    workers: 0,
    blocks: 0,
    versions: {},
    lastUpdate: 0,
    relayStatus: {},
    // Per-peer breakdown for the Strikers modal. Each entry is anonymous —
    // pubkey is the only stable handle and is never exposed to the UI here.
    // Includes BOTH filtered and outlier entries; the UI decides what to show.
    peers: [],
    benchmarks: [],  // v2.x: per-bucket crowdsourced tuning aggregates
    ownPubkey: '',  // populated below once pubkey closure var exists
    ownTheme: themeId(cfg.pulseTheme),   // 3.9.47: null until a dashboard says which theme it wears
    // v1.11.6: network historical stats — restored from persist.json if present
    peakHashrate: cfg.networkStatsPeakHashrate || 0,
    peakHashrateTs: cfg.networkStatsPeakHashrateTs || 0,
    totalStrikesEver: cfg.networkStatsTotalStrikesEver || 0,
    // strikesSeen is a Set of block heights we've already counted toward
    // totalStrikesEver, to avoid double-counting if a peer rebroadcasts
    // their lastStrike or multiple peers claim the same block.
    security: {
      eventsAccepted: 0,
      eventsDropped: 0,
      droppedReasons: {},
      outliersFiltered: 0,
      torEnabled: false,
    },
  };
  // v1.11.6: in-memory dedup set for strike-counting (re-built from persist on restart)
  const strikesSeen = new Set(cfg.networkStatsStrikesSeen || []);
  // 3.9.63: a strike counts, and is shown, once our own node has said that the block was found with LoneStrike
  // (strike-check.js). Older versions also tell of blocks that another pool found and that paid their owner
  const ownStrikes = () => (Array.isArray(state.blocks) ? state.blocks : []).filter((b) => b && !b.external && b.state !== 'orphaned' && Number.isFinite(b.height));
  const ownStrike = () => { const b = ownStrikes()[0]; return b && Number.isFinite(b.timestamp) ? { height: b.height, ts: Math.floor(b.timestamp / 1000) } : null; };
  const strikeOf = (e, own) => {
    if (own) return ownStrike();
    const at = e.lastStrike && strikes ? strikes.of(e.lastStrike.height) : 0; return at > 0 ? { height: e.lastStrike.height, ts: at } : null;
  };
  if (strikes) strikes.tell(() => recomputeAggregates());
  state.networkStats.ownPubkey = pubkey;

  // ── Tier 3: Tor support with reachability test + auto-fallback ──────────
  // Default URL points at Umbrel's tor_proxy container on umbrel_main_network.
  // Override via cfg.pulseTorUrl or env var PULSE_TOR_URL for non-Umbrel installs.
  const TOR_DEFAULT_URL = process.env.PULSE_TOR_URL || 'socks5h://tor_proxy:9050';

  // Tor health state machine — tracks whether Tor is actually working RIGHT NOW
  //   "off"        — user toggle is off, nothing to check
  //   "checking"   — actively probing reachability
  //   "ready"      — last probe succeeded, Tor is the path
  //   "fallback"   — toggle is on but probes fail; using direct, retrying in background
  const torHealth = {
    state: 'off',
    lastProbeAt: 0,
    lastProbeOk: null,
    consecutiveFailures: 0,
    activeUrl: TOR_DEFAULT_URL,
    lastError: null,
  };
  // Lightweight TCP probe to the SOCKS port. Doesn't actually open a SOCKS
  // session — just verifies the port accepts TCP. Cheap, ~50ms, reliable.
  function testSocksReachable(socksUrl, timeoutMs = 3000) {
    return new Promise((resolve) => {
      try {
        const u = new URL(socksUrl);
        const port = parseInt(u.port || '9050', 10);
        const host = u.hostname;
        const sock = new net.Socket();
        let done = false;
        const finish = (ok, err) => {
          if (done) return;
          done = true;
          try { sock.destroy(); } catch {}
          resolve({ ok, error: err || null });
        };
        sock.setTimeout(timeoutMs);
        sock.once('connect', () => finish(true));
        sock.once('timeout', () => finish(false, 'timeout'));
        sock.once('error', (e) => finish(false, e.code || e.message));
        sock.connect(port, host);
      } catch (e) {
        resolve({ ok: false, error: 'bad-url:' + e.message });
      }
    });
  }

  function buildSocketOptions(targetUrl) {
    // Returns the agent + headers config for a relay connection.
    // When Tor is healthy: route through SOCKS5. Otherwise: direct.
    const useTor = cfg.pulseTorEnabled && torHealth.state === 'ready' && SocksProxyAgent;
    if (useTor) {
      try {
        const agent = new SocksProxyAgent(torHealth.activeUrl);
        return { agent, headers: {}, mode: 'tor' };
      } catch (e) {
        console.warn(`[network-stats] Failed to construct SocksProxyAgent: ${e.message} — falling back to direct`);
        return { agent: undefined, headers: {}, mode: 'direct-fallback' };
      }
    }
    return { agent: undefined, headers: {}, mode: 'direct' };
  }

  function recordDrop(reason) {
    state.networkStats.security.eventsDropped++;
    droppedReasons.set(reason, (droppedReasons.get(reason) || 0) + 1);
    state.networkStats.security.droppedReasons = Object.fromEntries(droppedReasons);
  }

  // ── v3.9.1: Pulse health ─────────────────────────────────────────────────
  const relayClock = new Map();          // url -> this machine's offset from the relay, s
  let connectingSince = Date.now();
  let torWatchdog = null;

  function updateHealth() {
    const blockedBy = cfg.privateMode ? 'lockdown' : (cfg.privacy && cfg.privacy.pulse === false) ? 'privacy' : null;
    const open = [...sockets.entries()].filter(([, w]) => w.readyState === WebSocket.OPEN);
    const offsets = open.map(([u]) => relayClock.get(u)).filter(Number.isFinite);
    state.networkStats.health = pulseHealth({
      blockedBy, relaysConfigured: pool.want, relaysConnected: Math.min(open.length, pool.want), connectingSince, now: Date.now(),
      clockSkewSec: medianOf(offsets), torState: cfg.pulseTorEnabled ? torHealth.state : 'off',
      torError: torHealth.lastError,
      // through Tor, connecting may take until the watchdog's verdict
      graceMs: cfg.pulseTorEnabled && torHealth.state === 'ready' ? T.torWatchdog + 5000 : T.grace,
    });
  }

  // A relay's NIP-11 info page, for its Date header (a 101 handshake may have
  // none; an origin server must date the rest).
  function relayInfoDate(url, agent) {
    return new Promise((resolve) => {
      let u;
      try { u = new URL(url.replace(/^ws/, 'http')); } catch { return resolve(null); }
      const mod = u.protocol === 'https:' ? require('https') : require('http');
      let req;
      try {
        req = mod.get(u, { agent, headers: { Accept: 'application/nostr+json' }, timeout: 10000 }, (res) => {
          const d = res.headers && res.headers.date;
          res.resume();
          res.destroy();
          resolve(d || null);
        });
      } catch { return resolve(null); }
      req.on('timeout', () => { req.destroy(); resolve(null); });
      req.on('error', () => resolve(null));
    });
  }

  // Tor's port can answer while Tor itself gets nowhere (no circuits, every
  // relay refusing its exits). Before 3.9.1 Pulse then kept every relay on Tor
  // and never connected. If none connects through Tor within T.torWatchdog,
  // go direct; the recovery loop tries Tor again only once a relay answers
  // through it.
  function armTorWatchdog() {
    clearTimeout(torWatchdog);
    torWatchdog = null;
    if (!(cfg.pulseTorEnabled && torHealth.state === 'ready')) return;
    if (cfg.privateMode || (cfg.privacy && cfg.privacy.pulse === false)) return;
    torWatchdog = setTimeout(() => {
      torWatchdog = null;
      if (!(cfg.pulseTorEnabled && torHealth.state === 'ready')) return;
      const viaTor = [...sockets.values()].some(w => w._pulseMode === 'tor' && w.readyState === WebSocket.OPEN);
      if (viaTor) return;
      torHealth.state = 'fallback';
      torHealth.consecutiveFailures++;
      torHealth.lastError = 'no relay connected through Tor';
      state.networkStats.security.torEnabled = false;
      console.warn(`[network-stats] Tor answers at ${torHealth.activeUrl} but no relay connected through it in `
        + `${Math.round(T.torWatchdog / 1000)}s — connecting direct; will retry Tor every ${Math.round(T.torRecovery / 60000)}min`);
      closeAllSockets('tor-dead');
    }, T.torWatchdog);
  }

  // One relay through Tor: does Tor really get anywhere?
  function testTorRelay(url, timeoutMs) {
    return new Promise((resolve) => {
      let ws = null;
      let done = false;
      const finish = (ok, error) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { if (ws) ws.terminate(); } catch {}
        resolve({ ok, error: error || null });
      };
      const timer = setTimeout(() => finish(false, 'timeout'), timeoutMs);
      try { ws = new WebSocket(url, { agent: new SocksProxyAgent(torHealth.activeUrl), maxPayload: 2 * 1024 * 1024 }); }
      catch (e) { finish(false, e.message); return; }
      ws.once('open', () => finish(true));
      ws.once('error', (e) => finish(false, e.message));
      ws.once('close', () => finish(false, 'closed'));
    });
  }

  // ── Relay connection management ─────────────────────────────────────────
  function connectRelay(url) {
    // v3.4.0: Private Mode is a MASTER kill-switch over all Pulse networking.
    // Every connect path (startup bootstrap, resubscribe, reconnect timers)
    // funnels through here, so this one gate blocks them all.
    if (cfg.privateMode || (cfg.privacy && cfg.privacy.pulse === false)) return;
    if (sockets.has(url)) {
      try { sockets.get(url).close(); } catch {}
    }
    if (reconnectTimers.has(url)) {
      clearTimeout(reconnectTimers.get(url));
      reconnectTimers.delete(url);
    }

    const { agent, headers, mode } = buildSocketOptions(url);
    let ws;
    try {
      // v3.9.1: a relay (or Tor) that takes the connection but never answers
      // the handshake used to hold it open forever
      // (3.9.71: no note is larger than a few kB; the default let a relay send a hundred megabytes at once)
      ws = new WebSocket(url, { agent, headers, handshakeTimeout: T.handshake, maxPayload: 2 * 1024 * 1024 });
      ws._pulseMode = mode; // for debug + securityStats
    } catch (e) {
      console.log(`[network-stats] WebSocket construction failed for ${url}: ${e.message}`);
      scheduleReconnect(url);
      return;
    }

    sockets.set(url, ws);
    state.networkStats.relayStatus[url] = 'connecting';
    relayClock.delete(url);

    // v3.9.1: the relay's clock, from its handshake's Date header
    ws.on('upgrade', (res) => {
      const off = clockOffsetSec(res && res.headers && res.headers.date);
      if (off !== null && sockets.get(url) === ws) relayClock.set(url, off);
    });

    ws.on('open', () => {
      openedAt.set(ws, Date.now());
      if (openCount() === 1) backOnline(url);
      state.networkStats.relayStatus[url] = 'connected';
      console.log(`[network-stats] Connected to ${url} (mode=${mode})`);
      // v3.9.1: a relay reached through Tor proves Tor works
      if (mode === 'tor') { clearTimeout(torWatchdog); torWatchdog = null; }
      if (!relayClock.has(url)) {
        relayInfoDate(url, mode === 'tor' ? buildSocketOptions(url).agent : undefined).then((d) => {
          const off = clockOffsetSec(d);
          if (off !== null && sockets.get(url) === ws) { relayClock.set(url, off); updateHealth(); }
        });
      }
      updateHealth();
      // Subscribe to events with our tag from the last 15 min
      const sinceSec = Math.floor((Date.now() - SUBSCRIBE_WINDOW_MS) / 1000);
      const filter = {
        kinds: [EVENT_KIND],
        '#t': [TAG_NAME],
        since: sinceSec,
      };
      const lists = pool.filter();       // and the newest list of relays, signed by us (relays.js)
      ws.send(JSON.stringify(['REQ', subId, filter, ...(lists ? [lists] : [])]));
    });

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { recordDrop('bad-frame'); return; }
      if (!Array.isArray(msg)) { recordDrop('bad-frame-shape'); return; }

      if (msg[0] === 'EVENT') {
        // ['EVENT', subId, event]
        const ev = msg[2];
        if (ev && relayKey && ev.pubkey === relayKey) { if (pool.renew(ev)) settle(); return; }
        if (ev && round && ev.id === round.id && round.at[url]) round.at[url].heard = true;
        handleIncomingEvent(ev);
      } else if (msg[0] === 'NOTICE') {
        // Relay-level notice — log but don't drop
        if (msg[1]) console.log(`[network-stats] NOTICE from ${url}: ${msg[1]}`);
      } else if (msg[0] === 'OK') {
        const r = round && msg[1] === round.id && round.at[url];      // taken, or turned away and why
        if (r) { r.why = String(msg[3] || '').slice(0, 120); r.ok = msg[2] === true || /^duplicate/i.test(r.why); }
      } else if (msg[0] === 'CLOSED') {
        if (msg[1] === subId && sockets.get(url) === ws && pool.closed(url, String(msg[2] || '').slice(0, 120), openCount() - 1)) { drop(url); settle(); }
      } else if (msg[0] === 'EOSE') {
        // End of stored events — fine
      } else {
        // Unknown frame type — ignore
      }
    });

    ws.on('error', (e) => {
      ws._pulseWhy = e.message;
      const n = relayFails.get(url) || 0;
      if (logFailure(n)) {
        const next = backoffMs(n);
        console.log(`[network-stats] Relay ${url} error: ${e.message}` +
          (n === 0 ? '' : ` (still failing; retrying every ${next >= 60000 ? Math.round(next / 60000) + ' min' : Math.round(next / 1000) + ' s'})`));
      }
    });

    ws.on('close', () => {
      // v3.9.1: a socket already replaced (closeAllSockets, a reconnect) leaves
      // its successor alone; before, it took the new one out of the pool.
      if (sockets.has(url) && sockets.get(url) !== ws) { updateHealth(); return; }
      sockets.delete(url);
      state.networkStats.relayStatus[url] = 'disconnected';
      relayClock.delete(url);
      // a connection that held a minute means the relay works: start over
      const up = openedAt.has(ws) ? Date.now() - openedAt.get(ws) : -1;
      if (up >= T.steady) { relayFails.delete(url); pool.held(url); }
      else if (!ws._pulseClosedByUs) {
        relayFails.set(url, (relayFails.get(url) || 0) + 1);
        if (pool.failed(url, ws._pulseWhy || 'hangs up', openCount())) { drop(url); settle(); updateHealth(); return; }
      }
      scheduleReconnect(url);
      updateHealth();
    });
  }

  // ── 3.9.66: eight that work ──────────────────────────────────────────────
  // Connects to those that are wanted now. One that no longer is stays until all of them have shown that they work, so
  // there is never a moment with too few
  function settle() {
    if (cfg.privateMode || (cfg.privacy && cfg.privacy.pulse === false)) return;
    pool.route(cfg.pulseTorEnabled && torHealth.state === 'ready' ? 'tor' : 'direct');
    const want = pool.active(), works = (u) => isOpen(u) && (pool.proven(u) || !cfg.networkStatsEnabled);
    for (const u of want) if (!sockets.has(u) && !reconnectTimers.has(u)) connectRelay(u);
    for (const u of reconnectTimers.keys()) if (!want.includes(u)) drop(u);
    const extra = [...sockets.keys()].filter((u) => !want.includes(u)), room = want.length + 3;
    if (extra.length && want.every(works)) extra.forEach(drop);
    else if (sockets.size > room) extra.sort((a, b) => pool.all().indexOf(b) - pool.all().indexOf(a)).slice(0, sockets.size - room).forEach(drop);
  }
  function drop(url) {
    clearTimeout(reconnectTimers.get(url)); reconnectTimers.delete(url);
    const ws = sockets.get(url); sockets.delete(url);
    if (ws) { ws._pulseClosedByUs = true; try { ws.close(); } catch { /* gone already */ } }
    relayFails.delete(url); relayClock.delete(url); delete state.networkStats.relayStatus[url];
  }
  // the first one to answer after none did: the others don't sit out the rest of their wait, up to a quarter of an hour
  function backOnline(first) {
    for (const u of [...reconnectTimers.keys()]) if (u !== first) { clearTimeout(reconnectTimers.get(u)); reconnectTimers.delete(u); relayFails.delete(u); connectRelay(u); }
  }

  function scheduleReconnect(url) {
    if (reconnectTimers.has(url)) return;
    // relayFails counts this failure already (close); the first wait is T.reconnect
    const t = setTimeout(() => {
      reconnectTimers.delete(url);
      connectRelay(url);
    }, backoffMs(Math.max(0, (relayFails.get(url) || 1) - 1)));
    reconnectTimers.set(url, t);
  }

  function closeAllSockets(reason) {
    for (const [url, ws] of sockets.entries()) {
      ws._pulseClosedByUs = true;   // 3.9.21: not the relay's failure
      try { ws.close(); } catch {}
      sockets.delete(url);
    }
    relayFails.clear();             // a new route (Tor or direct): every relay starts over
    for (const [url, t] of reconnectTimers.entries()) {
      clearTimeout(t);
      reconnectTimers.delete(url);
    }
    console.log(`[network-stats] All sockets closed (${reason}) — reconnecting…`);
    connectingSince = Date.now();
    updateHealth();
    setTimeout(() => { settle(); armTorWatchdog(); }, 250);
  }

  // ── Event handling ──────────────────────────────────────────────────────
  function handleIncomingEvent(ev) {
    const result = validateAndExtractEvent(ev, pubkey);
    if (!result.ok) {
      recordDrop(result.reason);
      return;
    }

    // Per-pubkey rate limit (Tier 1) — exempt our own pubkey since we
    // publish to 5/8 relays and receive 5 echoes back per cycle. The
    // dedup-on-created_at check below already handles the duplicate
    // echoes; no need to throttle ourselves out of our own visibility.
    if (result.pubkey !== pubkey) {
      const lastSeen = lastSeenPerPubkey.get(result.pubkey);
      if (lastSeen && (result.created_at - lastSeen) < MIN_PUBKEY_INTERVAL_SEC) {
        recordDrop('rate-limited-pubkey');
        return;
      }
      lastSeenPerPubkey.set(result.pubkey, result.created_at);
    }


    const existing = seenEvents.get(result.pubkey);
    if (existing && existing.receivedAt >= result.created_at) {
      recordDrop('dedup-older');
      return;
    }

    // v1.12.x: track firstSeen — the timestamp we first observed this peer.
    // Preserved across updates so we can show "Joined Nd ago" in the UI.
    // If the peer broadcasts its OWN firstSeen (data.firstSeen), prefer
    // that value when older than what we have (true network-wide first-seen).
    const observedFirstSeen = (existing && existing.firstSeen) || result.created_at;
    let peerFirstSeen = observedFirstSeen;
    if (Number.isFinite(result.payload.firstSeen)
        && result.payload.firstSeen > 0
        && result.payload.firstSeen < result.created_at
        && result.payload.firstSeen < peerFirstSeen) {
      peerFirstSeen = Math.floor(result.payload.firstSeen);
    }

    seenEvents.set(result.pubkey, {
      hashrate: result.payload.hashrate,
      workers: result.payload.workers,
      blocks: result.payload.blocks,
      version: result.payload.version,
      loc: result.payload.loc,  // null if not broadcast by peer
      rf: result.payload.rf,    // self-declared region code, or null
      os: result.payload.os,    // v3.9.5: 'umbrel' / 'startos', or null (older version)
      theme: result.payload.theme,   // 3.9.47: the id of its dashboard's theme, or null (older version)
      receivedAt: result.created_at,
      firstSeen: peerFirstSeen,
      // v1.12.x: most recent block this peer claims to have found
      lastStrike: result.payload.lastStrike || (existing && existing.lastStrike) || null,
      benchmarks: result.payload.benchmarks || (existing && existing.benchmarks) || null,
      // v3.7.0: best-diff record only ever rises (replay/reset defense).
      bd: mergePeerBd(existing && existing.bd, result.payload.bd),
      // 3.9.51: its reserved name was read and then dropped here, so everybody was a "striker-1a2b" to everybody else
      alias: result.payload.alias || null,
      wl: result.payload.wl || null,
    });
    if (champions && result.pubkey !== pubkey && result.payload.wl) champions.hear(result.pubkey, { ...publicName(result.payload.alias, result.pubkey), rf: result.payload.rf }, result.payload.wl);
    state.networkStats.security.eventsAccepted++;
    recomputeAggregates();
  }

  // v2.x: aggregate per-bucket benchmark data across all peers (+ ourself).
  // Bucket key = model|asic|boardVersion (strict). Per bucket: apply a per-model
  // J/TH sanity floor, MAD outlier rejection on efficiency (reuses the census
  // anti-gaming approach), then compute champion (best efficiency), median, and
  // a ranked leaderboard. Sample count is returned raw so the UI confidence
  // slider can label/threshold client-side. Our own rigs are injected from fresh
  // local telemetry so we always appear even before a peer echoes us back.
  // resolve a pool's broadcast alias against the signed registry
  const aliasInfo = (r) => {
    const a = r && r.alias ? r.alias : null;
    if (!a) return { alias: null, aliasState: null };
    const owner = aliasReg.resolve(a);
    if (owner && owner.pubkey === r.pk) return { alias: owner.display || a, aliasState: 'verified' };
    if (owner) return { alias: a, aliasState: 'impostor' };
    return { alias: a, aliasState: 'unverified' };
  };
  // a name for a list of names: the reserved one if it is really that pool's
  const publicName = (alias, pk) => { const i = aliasInfo({ alias, pk }); return { alias: i.aliasState === 'verified' ? i.alias : null }; };
  // its week as the race shows it; `in`: it has mined enough of the week to be in it
  const weekOfPool = (x) => { const now = Date.now(); return x && x.w === weekLuck.weekOf(now) && x.k > 0 ? { luck: +weekLuck.luckOf(x).toFixed(2), best: x.b, h: x.h, in: weekLuck.enough(x, now) } : null; };
  const BENCH_JTH_FLOOR = 10;
  function aggregateBenchmarks(entries, ownPk) {
    const buckets = new Map();
    let ownRows = [];
    if (typeof getLive === 'function') {
      try { ownRows = buildBenchmarkSummaries(getLive()) || []; } catch { ownRows = []; }
    }
    for (const b of ownRows) {
      const key = `${b.model}|${b.asic || ''}|${b.boardVersion || ''}`;
      if (!buckets.has(key)) buckets.set(key, { model: b.model, asic: b.asic || '', boardVersion: b.boardVersion || '', rows: [] });
      buckets.get(key).rows.push({ ...b, pk: ownPk, isOwn: true, alias: cfg.pulseAlias || null });
    }
    for (const [pk, e] of entries) {
      if (pk === ownPk) continue;
      if (!Array.isArray(e.benchmarks)) continue;
      for (const b of e.benchmarks) {
        if (!b || b.jth == null || b.jth < BENCH_JTH_FLOOR) continue;
        // v2.x: drop stale pre-label entries — older nodes (or our own pre-patch
        // broadcasts echoed back by relays) sent model="unknown" or the raw chip
        // name ("BM1370") with no friendly model. These pollute the view until
        // they TTL out of seenEvents, so skip any entry without a real model.
        const m = (b.model || '').trim();
        if (!m || m.toLowerCase() === 'unknown' || /^BM\d{3,4}$/i.test(m)) continue;
        const key = `${b.model}|${b.asic || ''}|${b.boardVersion || ''}`;
        if (!buckets.has(key)) buckets.set(key, { model: b.model, asic: b.asic || '', boardVersion: b.boardVersion || '', rows: [] });
        buckets.get(key).rows.push({ ...b, pk, isOwn: false, alias: (e && typeof e.alias === 'string') ? e.alias : null });
      }
    }
    const out = [];
    for (const bk of buckets.values()) {
      let rows = bk.rows;
      if (rows.length >= OUTLIER_MIN_SAMPLES) {
        const jths = rows.map(r => r.jth);
        const { median: m, mad } = medianAbsoluteDeviation(jths);
        if (mad > 0) rows = rows.filter(r => !isOutlier(r.jth, m, mad));
      }
      if (!rows.length) continue;
      const sorted = [...rows].sort((a, b) => a.jth - b.jth);
      const champ = sorted[0];
      const { median: medJth } = medianAbsoluteDeviation(rows.map(r => r.jth));
      out.push({
        model: bk.model, asic: bk.asic, boardVersion: bk.boardVersion,
        sampleCount: rows.length,
        medianJth: +Number(medJth).toFixed(2),
        bestJth: champ.jth,
        champion: {
          jth: champ.jth, ths: champ.ths, freq: champ.freq,
          coreVoltage: champ.coreVoltage, tempC: champ.tempC, rejectPct: champ.rejectPct,
          fanRpm: champ.fanRpm, fanPct: champ.fanPct,
          isOwn: champ.isOwn,
          handle: 'striker-' + String(champ.pk || '').slice(0, 4),
          ...aliasInfo(champ),
        },
        leaderboard: sorted.slice(0, 25).map(r => ({
          jth: r.jth, ths: r.ths, freq: r.freq, coreVoltage: r.coreVoltage,
          tempC: r.tempC, rejectPct: r.rejectPct, fanRpm: r.fanRpm, fanPct: r.fanPct,
          isOwn: r.isOwn, handle: 'striker-' + String(r.pk || '').slice(0, 4),
          ...aliasInfo(r),
        })),
      });
    }
    return out.sort((a, b) => b.sampleCount - a.sampleCount);
  }

  // 3.9.51: the race this week: when it ends, and who won the last one
  function raceView() {
    const now = Date.now(), w = weekLuck.weekOf(now);
    return { w, ends: weekLuck.weekStart(w + 1), last: champions ? champions.last() : null };
  }

  function recomputeAggregates() {
    const cutoffSec = Math.floor((Date.now() - SUBSCRIBE_WINDOW_MS) / 1000);

    for (const [pk, e] of seenEvents) {
      if (e.receivedAt < cutoffSec) seenEvents.delete(pk);
    }
    const histCutoff = Math.floor((Date.now() - PUBKEY_HISTORY_TTL_MS) / 1000);
    for (const [pk, t] of lastSeenPerPubkey) {
      if (t < histCutoff) lastSeenPerPubkey.delete(pk);
    }

    const all = [...seenEvents.entries()];
    let activeEntries = all;
    let outliersFilteredThisRound = 0;

    if (OUTLIER_FILTER_ENABLED && all.length >= OUTLIER_MIN_SAMPLES) {
      const hashrates = all.map(([, e]) => e.hashrate);
      const workersArr = all.map(([, e]) => e.workers);
      const { median: hrMed, mad: hrMad } = medianAbsoluteDeviation(hashrates);
      const { median: wMed, mad: wMad } = medianAbsoluteDeviation(workersArr);

      activeEntries = all.filter(([, e]) => {
        const hashOutlier = isOutlier(e.hashrate, hrMed, hrMad);
        const workersOutlier = isOutlier(e.workers, wMed, wMad);
        if (hashOutlier || workersOutlier) {
          outliersFilteredThisRound++;
          return false;
        }
        return true;
      });
    }

    let hashrate = 0, workers = 0, blocks = 0;
    const versions = {};
    // v3.9.5: counted pools by OS; 'unknown' is a version before 3.9.5
    const platforms = { umbrel: 0, startos: 0, unknown: 0 };
    // 3.9.47: and by theme; no name of a theme can be 'unknown' here that is one
    const themes = {};
    for (const [, e] of activeEntries) {
      hashrate += e.hashrate;
      workers += e.workers;
      blocks += e.blocks;
      versions[e.version] = (versions[e.version] || 0) + 1;
      platforms[e.os || 'unknown']++;
      const theme = e.theme && e.theme !== 'unknown' ? e.theme : 'unknown';
      themes[theme] = (themes[theme] || 0) + 1;
    }

    // Build per-peer list for the Strikers modal. Marks outlier-filtered peers
    // so the UI can hide them by default (with toggle to reveal).
    const filteredPubkeys = new Set(activeEntries.map(([pk]) => pk));
    const peers = all.map(([pk, e]) => ({
      pubkey: pk,
      hashrate: e.hashrate,
      workers: e.workers,
      bd: e.bd || null,
      blocks: e.blocks,
      version: e.version,
      loc: e.loc || null,  // [lat, lon] on 5° grid, or null
      rf: e.rf || null,    // self-declared region code ("US"/"US-TX"), or null
      os: e.os || null,    // v3.9.5: 'umbrel' / 'startos', or null (older version)
      theme: e.theme || null,   // 3.9.47: the id of its theme, or null (older version)
      ...aliasInfo({ alias: e.alias, pk }),      // 3.9.51: { alias, aliasState }
      week: weekOfPool(pk === pubkey && week ? week.get().cur : e.wl && e.wl.cur),      // 3.9.51
      lastSeenAgoSec: Math.max(0, Math.floor(Date.now() / 1000 - e.receivedAt)),
      filtered: !filteredPubkeys.has(pk),
      isOwn: pk === pubkey,
      // v1.12.x: new fields surfaced for the Strikers modal
      firstSeen: e.firstSeen || e.receivedAt,
      lastStrike: strikeOf(e, pk === pubkey),
    })).sort((a, b) => b.hashrate - a.hashrate);

    state.networkStats.pools = activeEntries.length;
    state.networkStats.hashrate = hashrate;
    state.networkStats.workers = workers;
    state.networkStats.blocks = blocks;
    state.networkStats.versions = versions;
    state.networkStats.platforms = platforms;
    state.networkStats.themes = themes;
    state.networkStats.ownTheme = themeId(cfg.pulseTheme);
    state.networkStats.peers = peers;
    state.networkStats.race = raceView();
    // v2.x: benchmark aggregation is a display feature — it must NEVER be able
    // to crash the api (which feeds the whole pool dashboard). Isolate it: on
    // any error, log once and keep the last good value rather than throwing.
    try {
      state.networkStats.benchmarks = aggregateBenchmarks(activeEntries, pubkey);
    } catch (e) {
      console.warn('[network-stats] benchmark aggregation skipped:', e && e.message);
      if (!Array.isArray(state.networkStats.benchmarks)) state.networkStats.benchmarks = [];
    }
    state.networkStats.lastUpdate = Date.now();
    state.networkStats.security.outliersFiltered += outliersFilteredThisRound;

    // v1.12.x: rolling hashrate history for trend arrow in UI.
    // Push current aggregate, keep last 60 samples. recomputeAggregates fires
    // roughly once per minute (on every accepted event or publish cycle),
    // giving us ~60 minutes of history. UI consumes via networkStats.hashrateHistory
    // and computes trend = (now - 1h_ago) / 1h_ago * 100.
    if (!Array.isArray(state.networkStats.hashrateHistory)) {
      state.networkStats.hashrateHistory = [];
    }
    const HASHRATE_HISTORY_MAX = 60;
    state.networkStats.hashrateHistory.push({ ts: Date.now(), hr: hashrate });
    if (state.networkStats.hashrateHistory.length > HASHRATE_HISTORY_MAX) {
      state.networkStats.hashrateHistory.splice(0, state.networkStats.hashrateHistory.length - HASHRATE_HISTORY_MAX);
    }

    // v1.11.6: track all-time-high network hashrate. Persist to disk via
    // existing persist mechanism so a restart doesn't lose the ATH.
    if (hashrate > (state.networkStats.peakHashrate || 0)) {
      state.networkStats.peakHashrate = hashrate;
      state.networkStats.peakHashrateTs = Date.now();
      cfg.networkStatsPeakHashrate = hashrate;
      cfg.networkStatsPeakHashrateTs = state.networkStats.peakHashrateTs;
      // 3.9.24: with the values (savePersist() saved nothing new); server.js
      // loads them back into cfg at start
      if (typeof savePersist === 'function') {
        savePersist({ networkStatsPeakHashrate: hashrate, networkStatsPeakHashrateTs: state.networkStats.peakHashrateTs });
      }
    }

    // v1.11.6: total cumulative strikes (block-find events) across all peers, each height once.
    // Persisted to survive restart. 3.9.63: of the heights told of, those that were found with
    // LoneStrike; until the node has said so of each, the number stays as it is
    const ours = new Set(ownStrikes().map((b) => b.height)), heard = new Set([...strikesSeen, ...ours]), sure = [], rest = [];
    for (const [, e] of activeEntries) if (e.lastStrike && Number.isFinite(e.lastStrike.height)) heard.add(Math.floor(e.lastStrike.height));
    let open = false;
    for (const h of heard) {
      const at = ours.has(h) ? 1 : strikes ? strikes.of(h) : undefined;
      if (at > 0) sure.push(h); else if (at !== 0) rest.push(h);
      if (at === undefined) open = true;
    }
    const heights = [...rest.slice(-64), ...sure.slice(-256)], total = open ? state.networkStats.totalStrikesEver || 0 : sure.length;
    if (total !== state.networkStats.totalStrikesEver || heights.join() !== [...strikesSeen].join()) {
      strikesSeen.clear(); for (const h of heights) strikesSeen.add(h);
      state.networkStats.totalStrikesEver = total;
      cfg.networkStatsStrikesSeen = heights;
      cfg.networkStatsTotalStrikesEver = total;
      if (typeof savePersist === 'function') savePersist({ networkStatsStrikesSeen: heights, networkStatsTotalStrikesEver: total });
    }
  }

  function publishOurStats() {
    if (cfg.privateMode || (cfg.privacy && cfg.privacy.pulse === false)) return;   // v3.4.0/v3.6.0 kill-switches
    if (!cfg.networkStatsEnabled) return;

    const now = Date.now();
    if (now - lastOwnBroadcastAt < MIN_OWN_BROADCAST_INTERVAL_MS) {
      console.warn('[network-stats] Outbound throttle: skipping (last broadcast ' +
        Math.floor((now - lastOwnBroadcastAt) / 1000) + 's ago)');
      return;
    }

    const counts = ownCensusCounts(state);
    if (!counts) return;   // 3.8.6: no miners online, nothing to say (see ownCensusCounts)
    const ourHashrate = counts.hashrate;
    const ourWorkers = counts.workers;
    const ourBlocks = ownStrikes().length;      // 3.9.63: not those that another pool found
    const ourVersion = state.version || 'unknown';

    const ourHashrateFields = censusHashrate(ourHashrate);   // 3.9.28: in full past 10 PH/s
    const safeWorkers = Math.min(Math.max(0, Math.round(ourWorkers)), MAX_WORKERS);
    const safeBlocks = Math.min(Math.max(0, Math.round(ourBlocks)), MAX_BLOCKS);
    const safeVersion = String(ourVersion).slice(0, MAX_VERSION_LEN);

    // v3.9.5: fitCensusContent keeps the event within what peers accept.
    const content = fitCensusContent({
      ...ourHashrateFields,
      workers: safeWorkers,
      version: safeVersion,
      blocks: safeBlocks,
      // v3.9.5: which OS this pool runs on, for the Strikers list's badge.
      // Versions before 3.9.5 read only the fields they know and ignore it.
      os: lsPlatform(),
      // 3.9.47: the theme picked last on this pool's dashboard (pulse-theme.js)
      ...(themeId(cfg.pulseTheme) ? { theme: cfg.pulseTheme } : {}),
      // Optional: only include if user has opted into broadcasting their
      // approximate pool location. Always re-snapped to 5° grid here as a
      // belt-and-suspenders against any UI bug that might submit finer
      // resolution.
      ...(Array.isArray(cfg.poolLocation) && cfg.poolLocation.length === 2
          && Number.isFinite(cfg.poolLocation[0]) && Number.isFinite(cfg.poolLocation[1])
        ? { loc: snapToLocGrid(cfg.poolLocation[0], cfg.poolLocation[1]) }
        : {}),
      // vX: optional self-declared roster flag — broadcast the region code so
      // peers render our chosen flag instead of guessing from the pin.
      ...(typeof cfg.rosterFlag === 'string' && /^[A-Z]{2}(-[A-Z]{2,3})?$/.test(cfg.rosterFlag)
        ? { rf: cfg.rosterFlag }
        : {}),
      // v1.12.x: broadcast our most recent found block so peers can show
      // "Recent Strikes" in their Pulse modal. state.blocks[0] is the latest.
      ...(ownStrike() ? { lastStrike: ownStrike() } : {}),
      // v1.12.x: broadcast when this install joined the network. Lets peers
      // show our "Joined Nd ago" badge in their UI.
      ...(Number.isFinite(cfg.pulseFirstSeen) && cfg.pulseFirstSeen > 0
        ? { firstSeen: cfg.pulseFirstSeen }
        : {}),
      // v3.7.0: best accepted-share diff (+ when struck) for the Best Diff
      // leaderboard. Sourced from the sharelog-fed tracker, never client
      // input; bounds re-clamped inside forBroadcast(). Rides the same
      // opt-in Pulse gate as everything else in this event.
      ...((() => { const t = getBestDiffTracker(); const bd = t && t.forBroadcast(); return bd ? { bd } : {}; })()),
      // v2.x: crowdsourced tuning benchmarks — ALWAYS shared (no opt-in toggle).
      // Per-bucket summaries only, each already passed through
      // sanitizeBenchmarkPayload() (fail-closed whitelist). Only Tier-3 operator
      // data (address, hostname, MAC, the live.advanced blob) is ever withheld.
      ...(typeof getLive === 'function'
        ? (() => { try { const b = buildBenchmarkSummaries(getLive());
            return (Array.isArray(b) && b.length) ? { benchmarks: b } : {}; }
          catch { return {}; } })()
        : {}),
      // 3.9.51: the luck of the week (week-luck.js)
      ...((() => { const wl = week && week.forBroadcast(); return wl ? { wl } : {}; })()),
      ...(cfg.pulseAlias ? { alias: cfg.pulseAlias } : {}),
    });
    if (content === null) {
      console.warn(`[network-stats] Broadcast skipped: longer than ${MAX_CONTENT_CHARS} characters even without benchmarks`);
      return;
    }

    const template = {
      kind: EVENT_KIND,
      created_at: Math.floor(Date.now() / 1000),
      tags: [['t', TAG_NAME], ['d', installId]],
      content,
    };

    let signed;
    try { signed = finalizeEvent(template, privkeyBytes); }
    catch (e) { console.log(`[network-stats] Sign failed: ${e.message}`); return; }

    const connected = [...sockets.keys()].filter(isOpen);
    const subset = pool.choose(connected, PUBLISH_SUBSET_SIZE, shuffled);

    const payload = JSON.stringify(['EVENT', signed]), mine = round = { id: signed.id, at: {}, over: new Map() };
    let publishedTo = 0;
    for (const url of subset) {
      const ws = sockets.get(url); mine.at[url] = { ok: undefined, why: '', heard: false }; mine.over.set(url, ws);
      try { ws.send(payload); publishedTo++; }
      catch (e) { console.log(`[network-stats] Publish to ${url} failed: ${e.message}`); }
    }
    // who took it, and passed it on? One whose connection broke meanwhile is not judged by it
    setTimeout(() => {
      for (const [u, ws] of mine.over) if (sockets.get(u) !== ws || ws.readyState !== WebSocket.OPEN) delete mine.at[u];
      pool.judged(mine.at).forEach(drop); settle(); updateHealth();
    }, T.judge);
    lastOwnBroadcastAt = now;
    console.log(`[network-stats] Published own stats to ${publishedTo}/${subset.length} relays (${connected.length} connected total)`);
  }

  function schedulePublish(initialDelayMs = PUBLISH_INTERVAL_MS) {
    const jitter = Math.floor((Math.random() * 2 - 1) * PUBLISH_JITTER_MS);
    const delay = Math.max(5000, initialDelayMs + jitter);
    setTimeout(() => {
      publishOurStats();
      schedulePublish(PUBLISH_INTERVAL_MS);
    }, delay);
  }

  // ── v2.x: alias registry — seed last-known-good, then refresh periodically ─
  try { if (cfg.pulseRegistryCache) aliasReg.seedFromEvent(cfg.pulseRegistryCache); } catch {}
  if (aliasReg.isConfigured()) {
    const refreshRegistry = async () => {
      try {
        const r = await aliasReg.fetchRegistry();
        if (r && r.signedEvent) { cfg.pulseRegistryCache = r.signedEvent; try { saveIdentity(); } catch {} }
        // v3.6.3 self-heal: installs that claimed a name before this version
        // lost it on restart (never persisted). The signed registry already
        // maps our pubkey to the name, so re-adopt it by reverse lookup — no
        // re-claim needed. Also broadcasts immediately so peers see it.
        if (!cfg.pulseAlias && r && r.byFolded) {
          for (const entry of r.byFolded.values()) {
            if (entry && entry.pubkey === pubkey) {
              cfg.pulseAlias = entry.display;
              try { saveIdentity(); } catch {}
              lastOwnBroadcastAt = 0;
              console.log('[network-stats] re-adopted claimed alias from registry:', entry.display);
              break;
            }
          }
        }
      } catch {}
    };
    // v3.4.0: registry refresh is an external HTTPS fetch — gated per tick so
    // toggling Private Mode later stops it without a restart.
    const registryAllowed = () => !cfg.privateMode && !(cfg.privacy && cfg.privacy.registry === false);
    if (registryAllowed()) refreshRegistry();
    setInterval(() => { if (registryAllowed()) refreshRegistry(); }, 30 * 60 * 1000);
  }

  // ── Public controller API ───────────────────────────────────────────────
  const controller = {
    // v3.4.0: called by the /api/config route whenever cfg.privateMode flips.
    // ON: close every relay socket and cancel every reconnect timer NOW —
    // previously existing connections survived until the next API restart.
    // (Close events may schedule reconnects, but connectRelay's gate no-ops
    // them.) OFF: resume the relay pool immediately.
    applyPrivacy() {
      if (cfg.privateMode || (cfg.privacy && cfg.privacy.pulse === false)) {
        for (const t of reconnectTimers.values()) { try { clearTimeout(t); } catch (e) {} }
        reconnectTimers.clear();
        for (const ws of sockets.values()) { try { ws.close(); } catch (e) {} }
        sockets.clear();
        console.log('[network-stats] Private Mode ON — all relay connections closed');
        clearTimeout(torWatchdog);
      } else {
        console.log('[network-stats] Private Mode OFF — resuming relay connections');
        connectingSince = Date.now();
        settle();
        armTorWatchdog();
      }
    },
    enable() {
      cfg.networkStatsEnabled = true;
      state.networkStats.enabled = true;
      lastOwnBroadcastAt = 0;
      publishOurStats();
      saveIdentity();
    },
    async submitAliasClaim(name) {
      if (cfg.privateMode || (cfg.privacy && cfg.privacy.registry === false)) return { ok: false, error: 'private_mode', message: 'Privacy settings block external connections.' };
      const display = String(name || '').trim().replace(/\s+/g, ' ');
      if (!/^[A-Za-z0-9](?:[A-Za-z0-9 ._'\-]{0,22}[A-Za-z0-9])?$/.test(display)) {
        return { ok: false, error: 'invalid_name', message: '1\u201324 chars; letters, digits, space . _ - \' only.' };
      }
      if (!aliasReg.isConfigured()) return { ok: false, error: 'registry_not_configured' };
      // NIP-13 proof-of-work: mine a nonce so the claim event id has >= POW_BITS
      // leading zero bits. The registry Worker requires this so mass-claiming
      // names (Sybil spam) costs real CPU instead of being free.
      const POW_BITS = 18;
      const lz = (idHex) => { let b = 0; for (let i = 0; i < idHex.length; i++) { const n = parseInt(idHex[i], 16); if (n === 0) { b += 4; continue; } b += Math.clz32(n) - 28; break; } return b; };
      let evt;
      try {
        const pubkeyHex = getPublicKey(privkeyBytes);
        const content = JSON.stringify({ name: display, ts: Math.floor(Date.now() / 1000) });
        const created_at = Math.floor(Date.now() / 1000);
        let nonce = 0, base;
        for (;;) {
          base = { pubkey: pubkeyHex, kind: 30080, created_at, tags: [['t', 'solostrike-alias-claim'], ['nonce', String(nonce), String(POW_BITS)]], content };
          if (lz(getEventHash(base)) >= POW_BITS) break;
          nonce++;
          if (nonce > 8000000) return { ok: false, error: 'pow_timeout', message: 'proof-of-work took too long \u2014 try again' };
        }
        evt = finalizeEvent(base, privkeyBytes);
      } catch (e) { return { ok: false, error: 'sign_failed', message: e.message }; }
      const res = await aliasReg.postClaim(evt);
      if (res && res.ok) {
        cfg.pulseAlias = display;
        try { saveIdentity(); } catch {}
        lastOwnBroadcastAt = 0;            // re-broadcast so peers see the new alias
        aliasReg.fetchRegistry().then(r => { if (r && r.signedEvent) { cfg.pulseRegistryCache = r.signedEvent; try { saveIdentity(); } catch {} } }).catch(() => {});
      }
      return res;
    },
    getAliasStatus() {
      const a = cfg.pulseAlias || null;
      let state2 = null;
      if (a) { const o = aliasReg.resolve(a); state2 = o ? (o.pubkey === pubkey ? 'verified' : 'impostor') : 'unverified'; }
      return { alias: a, pubkey, handle: 'striker-' + pubkey.slice(0, 4), state: state2, configured: aliasReg.isConfigured(), registry: aliasReg.current() };
    },
    // 3.9.47: the dashboard says which theme it wears; true when that is a theme's id
    setTheme(id) {
      const theme = themeId(id);
      if (!theme) return false;
      if (theme === cfg.pulseTheme) return true;
      cfg.pulseTheme = theme;
      if (state.networkStats) state.networkStats.ownTheme = theme;
      lastOwnBroadcastAt = 0;      // on its way with the next broadcast
      return true;
    },
    setRosterFlag(code) {
      // code: null/'' to clear, or a region code ("US" / "US-TX"). Strict
      // format check; the UI further validates against the known-code table.
      if (code === null || code === '' || code === 'auto') {
        cfg.rosterFlag = null;
      } else if (typeof code === 'string' && /^[A-Z]{2}(-[A-Z]{2,3})?$/.test(code)) {
        cfg.rosterFlag = code;
      } else {
        return false;
      }
      // Force re-broadcast on next cycle so the new flag propagates fast
      lastOwnBroadcastAt = 0;
      return true;
    },
    setPoolLocation(loc) {
      // loc: null to clear, or [lat, lon] in decimal degrees (will be snapped to 5°)
      if (loc === null) {
        cfg.poolLocation = null;
      } else if (Array.isArray(loc) && loc.length === 2) {
        const [lat, lon] = loc;
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
        if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;
        cfg.poolLocation = snapToLocGrid(lat, lon);
      } else {
        return false;
      }
      // Force re-broadcast on next cycle so the new pin propagates fast
      lastOwnBroadcastAt = 0;
      return true;
    },
    disable() {
      cfg.networkStatsEnabled = false;
      state.networkStats.enabled = false;
      seenEvents.delete(pubkey);
      recomputeAggregates();
      saveIdentity();
    },
    regenerateIdentity() {
      seenEvents.delete(pubkey);
      const sk = generateSecretKey();
      const plaintext = Buffer.from(sk).toString('hex');
      cfg.nostrPrivkey = encryptIdentityKey(plaintext, cfg);
      cfg.nostrInstallId = crypto.randomUUID();
      saveIdentity();
      console.log('[network-stats] Regenerated identity — restart API to apply');
    },
    exportBackup() {
      return {
        privkeyHex: plaintextForBackup,
        installId,
        pubkey,
        warning: 'This is your Pulse identity. Anyone with this key can sign events as you. Store it offline.',
      };
    },
    securityStats() {
      const connected = [...sockets.values()].filter(w => w.readyState === WebSocket.OPEN);
      const torConnections = connected.filter(w => w._pulseMode === 'tor').length;
      const directConnections = connected.filter(w => w._pulseMode === 'direct').length;
      return {
        relays: {
          ...pool.view(),
          configured: pool.want,
          connected: connected.length,
          tor: torConnections,
          direct: directConnections,
        },
        eventsAccepted: state.networkStats.security.eventsAccepted,
        eventsDropped: state.networkStats.security.eventsDropped,
        droppedReasons: { ...state.networkStats.security.droppedReasons },
        outliersFiltered: state.networkStats.security.outliersFiltered,
        torEnabled: state.networkStats.security.torEnabled,
        torAvailable: !!SocksProxyAgent,
        torHealth: {
          state: torHealth.state,
          activeUrl: torHealth.activeUrl,
          lastProbeAt: torHealth.lastProbeAt,
          lastProbeOk: torHealth.lastProbeOk,
          consecutiveFailures: torHealth.consecutiveFailures,
          lastError: torHealth.lastError,
        },
        health: state.networkStats.health,
        ratelimitedPubkeys: lastSeenPerPubkey.size,
        encryption: ENCRYPTION_VERSION,
      };
    },
    // 3.9.64: a report somebody sends goes over the same relays, the same way: through Tor when Pulse does
    relays: () => pool.inOrder(),
    route: (url) => { const { agent, headers } = buildSocketOptions(url); return { agent, headers }; },
    async setTorEnabled(enabled) {
      if (!SocksProxyAgent) {
        return { ok: false, mode: 'unavailable', error: 'socks-proxy-agent not installed' };
      }
      if (!enabled) {
        cfg.pulseTorEnabled = false;
        torHealth.state = 'off';
        torHealth.consecutiveFailures = 0;
        torHealth.lastError = null;
        state.networkStats.security.torEnabled = false;
        saveIdentity();
        closeAllSockets('tor-off');
        return { ok: true, mode: 'direct' };
      }

      // Enabling — probe first
      torHealth.state = 'checking';
      const probe = await testSocksReachable(torHealth.activeUrl, 3000);
      torHealth.lastProbeAt = Date.now();
      torHealth.lastProbeOk = probe.ok;
      if (!probe.ok) {
        // 3.9.43: it stays off then, and says so: 'fallback' is for a Tor that is on and can't be
        // reached for now, and Settings showed the switch as on the next time
        torHealth.state = cfg.pulseTorEnabled ? 'fallback' : 'off';
        torHealth.consecutiveFailures++;
        torHealth.lastError = 'probe-failed:' + (probe.error || 'unknown');
        state.networkStats.security.torEnabled = false;
        console.warn(`[network-stats] Tor probe failed at ${torHealth.activeUrl}: ${probe.error}`);
        return {
          ok: false,
          mode: 'unreachable',
          via: torHealth.activeUrl,
          error: probe.error || 'probe-failed',
        };
      }

      cfg.pulseTorEnabled = true;
      torHealth.state = 'ready';
      torHealth.consecutiveFailures = 0;
      torHealth.lastError = null;
      state.networkStats.security.torEnabled = true;
      saveIdentity();
      closeAllSockets('tor-on');
      console.log(`[network-stats] Tor enabled and reachable via ${torHealth.activeUrl} — reconnecting all relays`);
      return { ok: true, mode: 'tor', via: torHealth.activeUrl };
    },
  };

  // ── Boot ─────────────────────────────────────────────────────────────────
  (async () => {
    if (cfg.pulseTorEnabled && SocksProxyAgent) {
      const probe = await testSocksReachable(torHealth.activeUrl, 3000);
      torHealth.lastProbeAt = Date.now();
      torHealth.lastProbeOk = probe.ok;
      if (probe.ok) {
        torHealth.state = 'ready';
        state.networkStats.security.torEnabled = true;
        console.log(`[network-stats] Tor reachable at boot via ${torHealth.activeUrl}`);
      } else {
        torHealth.state = 'fallback';
        torHealth.lastError = 'boot-probe-failed:' + (probe.error || 'unknown');
        state.networkStats.security.torEnabled = false;
        console.warn(`[network-stats] Tor configured but unreachable (${probe.error}). Boot connecting direct; will retry Tor every 5min.`);
      }
    }
    settle();
    armTorWatchdog();
    setInterval(settle, T.settle);        // whose time on the bench is up gets another try
  })();

  // Background Tor health check — recovery loop.
  setInterval(async () => {
    if (!cfg.pulseTorEnabled || !SocksProxyAgent) return;
    if (torHealth.state === 'ready') return;
    if (cfg.privateMode || (cfg.privacy && cfg.privacy.pulse === false)) return;
    let probe = await testSocksReachable(torHealth.activeUrl, 3000);
    // v3.9.1: Tor's port answering isn't enough (see armTorWatchdog)
    if (probe.ok) {
      pool.route('tor'); const some = pool.active(), r = await testTorRelay(some[Math.floor(Math.random() * some.length)], T.torRelayProbe); pool.route('direct');
      if (!r.ok) {
        probe = { ok: false, error: r.error };
        torHealth.lastError = 'no relay connected through Tor';
      }
    }
    torHealth.lastProbeAt = Date.now();
    torHealth.lastProbeOk = probe.ok;
    if (probe.ok && torHealth.state !== 'ready') {
      torHealth.state = 'ready';
      torHealth.consecutiveFailures = 0;
      torHealth.lastError = null;
      state.networkStats.security.torEnabled = true;
      console.log('[network-stats] Tor recovered — switching all relays back to Tor routing');
      closeAllSockets('tor-recovered');
    }
  }, T.torRecovery);

  // v3.9.1: keep the health current (the grace period ends, clocks arrive)
  updateHealth();
  setInterval(updateHealth, T.health);

  setInterval(recomputeAggregates, 60 * 1000);

  schedulePublish(15 * 1000);

  // Auto-rotation disabled. The original 90-day interval (7.776e9 ms) exceeds
  // setInterval's MAX_INT32 ceiling (~2.147e9 ms / 24.8 days), so Node silently
  // clamps it to 1ms and fires the rotation thousands of times per second —
  // continuously regenerating the identity, thrashing persist.json, and making
  // the install invisible in its own Strikers roster.
  //
  // If you want long-term rotation, gate it on a wall-clock check at boot:
  // load lastRotatedAt from persist.json; if (Date.now() - lastRotatedAt) >
  // 90 days, rotate once at startup. NEVER schedule with setInterval beyond
  // ~24 days. For now, manual rotation only via the UI button.


  saveIdentity();

  console.log(`[network-stats v1.7.3] Started: participating=${!!cfg.networkStatsEnabled}, ` +
    `relays=${pool.want} of ${pool.all().length}, tor=${cfg.pulseTorEnabled ? torHealth.state : 'off'}, ` +
    `torUrl=${torHealth.activeUrl}, encryption=v1`);

  return controller;
}

// What this install tells the census about itself: its hashrate and the
// miners that aren't offline, or null to skip the broadcast.
//
// 3.8.6: null while no miners are online. Right after the app restarts, every
// miner starts out offline until the status check finds it again, so a
// broadcast in those first moments went out with the saved hashrate and 0
// miners, and every Pulse drew the pool empty for up to 15 minutes. Skipping
// it costs nothing: peers keep the last broadcast until it ages out, and the
// next one goes out on schedule. A pool whose miners have all stopped now
// drops out of Pulse instead of lingering with 0 miners.
function ownCensusCounts(state) {
  const hashrate = (state && state.hashrate && state.hashrate.current) || 0;
  const list = Array.isArray(state && state.workers)
    ? state.workers
    : (state && state.workers && typeof state.workers === 'object' ? Object.values(state.workers) : []);
  const workers = list.filter(w => w && w.status !== 'offline').length;
  if (workers === 0) return null;
  return { hashrate, workers };
}

// The hashrate fields of this install's broadcast (3.9.28).
//
// Every version through 3.9.27 drops a broadcast whose hashrate is over 10
// PH/s (MAX_HASHRATE_HPS), so a pool past it states exactly 10 PH/s there, and
// they count it at that. Its full hashrate, up to MAX_HASHRATE_FULL_HPS, goes
// in hashrateFull: those versions ignore a field they don't know, and 3.9.28
// reads it (validateAndExtractEvent). A pool under 10 PH/s sends only hashrate.
function censusHashrate(hps) {
  const h = Math.max(0, Math.round(Number(hps) || 0));
  if (h <= MAX_HASHRATE_HPS) return { hashrate: h };
  return { hashrate: MAX_HASHRATE_HPS, hashrateFull: Math.min(h, MAX_HASHRATE_FULL_HPS) };
}

// The broadcast's content as JSON, short enough for peers to accept, or null.
//
// 3.9.5: peers drop any broadcast longer than MAX_CONTENT_CHARS, and nothing
// checked ours: a fleet with many miner models could send up to 12 benchmark
// summaries and go over without anyone noticing. Benchmarks are the only part
// that grows with the fleet, so the last ones go first; the census numbers and
// everything else stay. null only if even that isn't enough.
function fitCensusContent(body, limit = MAX_CONTENT_CHARS) {
  let out = JSON.stringify(body);
  if (out.length <= limit) return out;
  const bench = Array.isArray(body.benchmarks) ? body.benchmarks.slice() : [];
  const trimmed = { ...body };
  while (out.length > limit && bench.length) {
    bench.pop();
    if (bench.length) trimmed.benchmarks = bench;
    else delete trimmed.benchmarks;
    out = JSON.stringify(trimmed);
  }
  return out.length <= limit ? out : null;
}

module.exports = { startNetworkStats, ownCensusCounts, pulseHealth, clockOffsetSec, medianOf, CLOCK_SKEW_LIMIT_SEC,
  fitCensusContent, validateAndExtractEvent, MAX_CONTENT_CHARS,
  censusHashrate, MAX_HASHRATE_HPS, MAX_HASHRATE_FULL_HPS };
