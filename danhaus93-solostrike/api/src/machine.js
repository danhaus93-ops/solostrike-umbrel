'use strict';
// An Antminer with TNA-OS, for its page on a phone (3.9.70, ui/src/components/MachinePage.jsx). Gavin, with its own page in his
// hand: "Everything runs off the screen and is crammed on phones. Maybe make a mobile version?" It answers to a list of commands
// (github.com/CryptoIceMLH/TNA-OS-BITMAIN, API.md; his is a 0.8.1, older than any of it), so nothing is flashed: the pool asks it.
//
// And it says what the miner's own page doesn't. Above a certain speed its chips run into each other's range and do part of the work
// twice. On his S19 XP at 460 MHz that was 14 %: it said 45 TH/s, and 37 came in, the same as at 395 MHz, for 170 W more. The miner
// counts it itself, but only writes it into its log: "WorkMgr: stale=8 below_diff=N hw_err=0 dupes=M", every 30 seconds.
const http = require('http'), fsp = require('fs/promises'), path = require('path');
const { tnaRestart, tnaPowerOn } = require('./miner-control'), { isLan } = require('./miner-care'), P = require('./machine-pools');

const PORT = 80, WAIT_MS = 7000, MOST = 3e6, HOUR = 3600e3;
const num = (v) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null), keep = (n, a, b) => Math.max(a, Math.min(b, n));

// One question or command → { ok, status, json, unknown }. It answers with its web page to what it doesn't know, or not at all
function ask(ip, where, { method = 'GET', body = null, wait = WAIT_MS } = {}) {
  return new Promise((resolve) => {
    let done = false; const end = (o) => { if (!done) { done = true; resolve(o); } }, load = body ? JSON.stringify(body) : '';
    const req = http.request({ host: ip, port: PORT, path: where, method, timeout: wait, headers: load ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(load) } : {} }, (res) => {
      let t = ''; res.setEncoding('utf8'); res.on('data', (c) => { t += c; if (t.length > MOST) { req.destroy(); end({ ok: false, error: 'large' }); } });
      res.on('end', () => {
        let json = null; try { json = JSON.parse(t); } catch { /* its web page, or nothing */ }
        const s = res.statusCode, unknown = [404, 405, 501].includes(s) || (!json && /^\s*</.test(t));
        end({ ok: s >= 200 && s < 300 && !unknown && !(json && json.ok === false), status: s, json, unknown, message: json && (json.err || json.msg) });
      });
      res.on('close', () => end({ ok: false, error: 'cut_off' }));      // 3.9.71: it hung up in the middle of it
    });
    req.on('error', (e) => end({ ok: false, error: e.code || 'unknown' })); req.on('timeout', () => { req.destroy(); end({ ok: false, error: 'timeout' }); }); req.end(load);
  });
}

// ── What it does twice ──────────────────────────────────────────────────────
// Its log holds a hundred lines, at full speed not even two minutes: the counts are kept here from one look to the next
const COUNT = /below_diff=(\d+)\s+hw_err=\d+\s+dupes=(\d+)/g, counts = new Map();
function noteLog(name, text, mhz, now = Date.now()) {
  let c = counts.get(name); const had = c && c.rows.length ? c.rows[c.rows.length - 1] : null, rows = [];
  for (const m of String(text || '').matchAll(COUNT)) rows.push([+m[1], +m[2], now]);
  // another speed, or its program started again: what it counted before says nothing about now
  if (!c || Math.abs(c.mhz - mhz) > 3 || (had && rows.length && rows[rows.length - 1][0] < had[0])) { c = { mhz, rows: [], since: now }; counts.set(name, c); }
  for (const r of rows) if (!c.rows.length || r[0] > c.rows[c.rows.length - 1][0]) c.rows.push(r);
  while (c.rows.length > 41) c.rows.shift();      // about twenty minutes
  return c;
}
// → { pct, n } once there are three counts: the share of its answers that were an earlier one again
function twiceOf(c) {
  if (!c || c.rows.length < 3) return null;
  const a = c.rows[0], z = c.rows[c.rows.length - 1], fresh = z[0] - a[0], again = z[1] - a[1];
  return fresh > 0 && again >= 0 ? { pct: Math.round(1000 * again / (fresh + again)) / 10, n: c.rows.length } : null;
}
// The speed up to which nothing is done twice. Measured while it runs above it; what is known of a version is written down here
const KNOWN = [{ asic: 'BM1366', chips: 110, version: /^v?0\.8\./, mhz: 396 }];      // Gavin's S19 XP on Dec 31, 2026, at 395, 425 and 460 MHz
const known = (asic, chips, version) => { const k = KNOWN.find((x) => x.asic === asic && x.chips === chips && x.version.test(String(version || ''))); return k ? k.mhz : 0; };

// ── What it says of itself, in order ────────────────────────────────────────
// its pool stands in the same house: an address of the home network, or a name without a domain. Since its pools can be set here, a pool
// outside with our port (and 3333 is everybody's) would have been called LoneStrike
const atHome = (host) => isLan(host) || /^[a-z0-9-]+(?:\.(?:local|lan|home))?$/i.test(host);
const LONG = /\b((?:bitcoincash:)?(?:bc1|[13qp])[a-zA-Z0-9]{5})[a-zA-Z0-9]{16,}([a-zA-Z0-9]{4})\b/g;      // addresses in its log: a picture of this page may be shown around
// Which miners it is for. Gavin, asked about the others it was never tried on: "Yes lets keep it only on S19XP for now."
const triedOn = (model) => /^(antminer )?s19 ?xp$/i.test(String(model || '').trim());
// Gavin: "Can the individual chips list the temps and voltage inside the squares?" Only an S21's and a T21's have a thermometer that can
// be read; all others say 0, as his S19 XP's 110 do. No chip tells its voltage. A newer TNA-OS also counts what each of them does itself
function ofChips(b) {
  const list = (k, f = Math.round) => (Array.isArray(b[k]) && b[k].length === num(b.chips) && b[k].some((x) => num(x) > 0) ? b[k].map((x) => f(num(x) || 0)) : null);
  const heat = b.chipTempsSupported === false ? null : list('chipTemps'), own = list('chipHashrateGhs'); return { ...(heat && { heat }), ...(own && { own, quiet: list('chipSilentSecs') }) };
}
function tidy({ info: i, asic: a = {}, log = '', real = 0, best = 0, ports = {}, coin = 'LoneStrike', samples = [], twice = null, limit = 0, power = null, now = Date.now(), ip = '' }) {
  a = a || {}; const boards = Array.isArray(i.boards) ? i.boards : [], live = boards.filter((b) => num(b.chips) > 0), first = live[0] || {}, th = i.thermalThresholds && i.thermalThresholds.normal ? i.thermalThresholds.normal : {};
  const mhz = num(first.frequency) || num(i.frequency) || 0, pools = i.stratum && Array.isArray(i.stratum.pools) ? i.stratum.pools.filter((p, n) => !n || (p && (p.host || p.url))) : [], ours = new Set(Object.values(ports).map(Number));
  const rpm = Array.isArray(i.fanRpm) ? Math.max(0, ...i.fanRpm.map(Number).filter((r) => r > 0 && r < 9000)) : num(i.fanrpm) || 0;      // his say 265,914, 11,521 and 7,507: none of its kind turns faster than about 7,500
  const temp = (k) => Math.max(0, ...live.map((b) => num(b[k]) || 0)), says = num(i.hashRate_1h) > 0 && now - (num(i.uptimeSeconds) || 0) * 1000 < now - HOUR ? num(i.hashRate_1h) : num(i.hashRate_10m) || num(i.hashRate) || 0;
  const sink = i.immersionConfig || {}, all = i.thermalThresholds || {}, h = i.history || {}, t0 = num(h.timestampBase), day = t0 && Array.isArray(h.hashrate_1d) && Array.isArray(h.timestamps_1d) && h.hashrate_1d.length === h.timestamps_1d.length ? h.timestamps_1d.map((t, k) => [Math.round((t0 + num(t)) / 1000), Math.round((num(h.hashrate_1d[k]) || 0) * 1e9)]).filter(([t, v]) => v > 0 && t * 1000 > now - 25 * HOUR && t * 1000 <= now + 60e3) : [];
  const line = (k) => samples.filter((s) => s && now - s.ts < HOUR + 60e3 && Number.isFinite(s[k]) && s[k] > 0).map((s) => [Math.round(s.ts / 1000), Math.round(s[k] * 10) / 10]);
  return {
    model: i.deviceModel || i.minerModel || i.ASICModel || '', version: String(i.version || ''), boards: live.length, url: `http://${ip}/`, up: num(i.systemUptimeSecs) || num(i.uptimeSeconds) || 0, run: num(i.uptimeSeconds) || 0,
    real: Math.round(real), says: Math.round(says * 1e9), mhz: Math.round(mhz), target: Math.round(num(i.targetFrequency) || num(i.defaultFrequency) || num(first.targetFreqMhz) || mhz), maxMhz: num(a.absMaxFrequency) || 600, twice, limit,
    watts: Math.round(num(i.power) || 0), guessed: i.powerMeasured === false || (i.powerMeasured === undefined && i.psuBypass === true), best: Math.max(best || 0, num(i.bestDiff) || 0), bestNow: num(i.bestSessionDiff) || 0,
    should: Math.round((num(i.smallCoreCount) || 0) * mhz * 1e6),      // each of its cores, once a cycle: what it can do at this speed
    temp: { in: temp('temp1'), out: temp('temp2') || num(i.temp) || 0, warn: num(th.warn) || 60, hot: num(th.hot) || 62, danger: num(th.danger) || num(i.overheat_temp) || 75, cool: num(all.rebootCooldown) || 50, blind: i.ignoreTempSensorFault === true },
    fan: { pct: Math.round(num(i.fanspeed) || 0), rpm, auto: !!Number(i.autofanspeed), target: Math.round(num(i.pidTargetTemp) || 55), hand: Math.round(num(i.manualFanSpeed) || num(i.fanspeed) || 60), pid: [i.pidP, i.pidI, i.pidD].every((x) => num(x) !== null) ? [num(i.pidP), num(i.pidI), num(i.pidD)] : null }, early: typeof i.autoPowerOn === 'boolean' ? i.autoPowerOn : null,
    slots: boards.map((b) => ({ id: num(b.id) || 0, name: b.connector || '', chips: num(b.chips) || 0, chip: b.asicModel || '', th: Math.round((num(b.hashrate) || 0) * 1e9), mhz: Math.round(num(b.frequency) || 0), in: num(b.temp1) || 0, out: num(b.temp2) || 0, hits: num(b.nonces30s), ...ofChips(b),
      on: b.enabled !== false, apart: { on: b.freqOverride === true, mhz: Math.round(num(b.freqOverrideMhz) || 0) }, state: !(num(b.chips) > 0) ? (b.enabled === false ? 'off' : 'empty') : b.enabled === false ? 'off' : /fault|error/i.test(`${b.runtimeState} ${b.state}`) || b.faultReason ? 'fault' : num(b.hashrate) > 0 ? 'mining' : 'starting' })),
    shares: { ok: num(i.sharesAccepted) || 0, no: num(i.sharesRejected) || 0 },
    pools: pools.map((p, n) => {
      const host = (P.linkOf(p.url) || P.linkOf(p.host) || {}).host || '', mine = ours.has(Number(p.port)) && atHome(host);
      return { name: mine ? coin : host || '?', mine, backup: n > 0, what: `${/2/.test(String(p.protocol)) ? 'SV2' : 'SV1'} · ${p.port}`, diff: num(p.poolDifficulty) || 0, ok: num(p.accepted) || 0, no: num(p.rejected) || 0, best: num(p.bestDiff) || 0, alive: p.status ? p.status === 'alive' : p.connected !== false, used: (i.stratum.usingFallback ? 1 : 0) === n };
    }),
    line: { extra: P.LINE.slice(0, 2).map((k) => (num(i[k]) === null ? null : !!num(i[k]))), keep: num(i.stratum_keep) === null ? null : !!num(i.stratum_keep) },      // null: it doesn't know it
    chart: { says: line('hr').map(([t, v]) => [t, v]), temp: line('t'), fan: line('f'), day },
    volt: { fixed: i.psuBypass === true, mv: num(i.coreVoltageActual) || num(i.voltage) || 0, lo: Math.round(num(i.minVoltage) * 1000), hi: Math.round(num(i.maxVoltage) * 1000), set: Math.round(num(i.targetVoltage) || num(i.coreVoltage) || 0), typed: Math.round(num(i.bypassVoltage) || 0) },      // fixed: it can't measure it either, and says what was typed in
    oil: { on: i.immersionMode === true, more: num((all.immersion || {}).offset) ?? num(sink.tempOffset) ?? 15, pump: num(sink.pumpChannel), speed: num(sink.pumpSpeed), cooler: num(sink.radiatorChannel) },
    free: { on: i.bdocMode === true, at: num((all.bdoc || {}).bdocOverheat) || num(i.bdocOverheatTemp) || 95 },
    presets: Array.isArray(a.userPresets) ? a.userPresets.filter((p) => p && p.name).slice(0, 24).map((p) => ({ name: String(p.name).slice(0, 40), mhz: Math.round(num(p.frequency) || 0), mv: Math.round((num(p.voltage) || 0) * (num(p.voltage) < 100 ? 1000 : 1)) })) : null,
    chips: { n: live.reduce((k, b) => k + num(b.chips), 0) || num(i.asicCount) || 0, of: live.reduce((k, b) => k + Math.max(num(b.chipsPerBoard) || 0, num(b.chips)), 0), kind: first.asicModel || i.ASICModel || '' },
    sys: { name: i.hostname || '', ip, cable: !!Number(i.ethConnected ?? i.ethLinkUp ?? 1), got: num(i.ethRxTotalMB), sent: num(i.ethTxTotalMB), down: num(i.ethRxKbps), up: num(i.ethTxKbps), mac: String(i.ethMac || i.macAddr || ''), dhcp: i.ethUseDHCP === undefined ? null : !!Number(i.ethUseDHCP), cpuMhz: num(i.cpuFreqMhz), cpuTemp: num(i.cpuTemp), load: num(i.cpuLoad1m), loads: [num(i.cpuLoad5m), num(i.cpuLoad15m)], ram: [num(i.ramUsedMb), num(i.ramTotalMb)] },
    log: String(log || '').split('\n').filter((l) => l.trim()).slice(-14).map((l) => l.replace(/\u001b\[[0-9;]*m/g, '').replace(LONG, '$1…$2').slice(0, 160)),
    power,      // null: it has no switch for its boards, 'running' or 'idle'
  };
}

// Everything its page shows, asked now → { ok, page } or { ok: false, error }
async function look(ip, name, of = {}) {
  const [info, asic, logs, state] = await Promise.all([ask(ip, '/api/system/info'), ask(ip, '/api/system/asic'), ask(ip, '/api/system/logs'), ask(ip, '/api/power/state')]);
  if (!info.ok || !info.json || !Array.isArray(info.json.boards)) return { ok: false, error: info.ok || info.unknown ? 'other' : info.error || 'silent' };
  const i = info.json, log = logs.json && typeof logs.json.logs === 'string' ? logs.json.logs : Array.isArray(logs.json && logs.json.logs) ? logs.json.logs.join('\n') : '', b = i.boards.find((x) => num(x.chips) > 0) || {};
  const mhz = num(b.frequency) || num(i.frequency) || 0, twice = twiceOf(noteLog(name, log, mhz)), kn = known(b.asicModel || i.ASICModel, num(b.chips), i.version);
  // the limit measured, remembered or known. None any more (-1) once it runs above it and does nothing twice: its chips have been told
  // the right size of their slices since. It is there again as soon as something is done twice
  const was = of.limit || kn, over = !!twice && twice.pct >= 2 && mhz > 0, free = !!twice && twice.n >= 4 && twice.pct < 1 && was > 0 && mhz > was + 5;
  const limit = over ? Math.round(mhz * (1 - twice.pct / 100)) : free ? 0 : Math.max(0, was); if ((over || free) && of.found) of.found(over ? limit : -1);
  const p = state.ok && state.json ? String(state.json.powerState || '') || null : i.powerState || null;
  return { ok: true, page: tidy({ ...of, info: i, asic: asic.json || {}, log, twice, limit, power: p, ip }) };
}

// ── Which of its chips found your shares ────────────────────────────────────
// The number a share was found with tells the place it came from. In a BM1366 its upper 7 bits are the core, 0 to 111, and a chip counts
// through the lower 25: TNA-OS 0.8.1 gives each of an S19 XP's 110 chips the next 200th of them. So it was in 5,492 of his shares: all
// even up to 55 % of the way, and not one from beyond. (The miner's own count of it is wrong: it starts again at 64.)
const CHIPS = { BM1366: { cores: 112, part: 200 } }, swap = (n) => (((n & 255) << 24) | ((n >>> 8 & 255) << 16) | ((n >>> 16 & 255) << 8) | (n >>> 24)) >>> 0;
function placeOf(nonces, chip, many) {
  const c = CHIPS[chip]; if (!c || !(many > 0) || many > c.part || nonces.length < many * 5) return null;
  const at = (n) => (n & 0x1ffffff) / 2 ** 25 * c.part, odd = (f) => nonces.reduce((k, n) => k + (at(f(n)) >= many + 0.25 || f(n) >>> 25 >= c.cores ? 1 : 0), 0), f = odd(swap) <= odd((n) => n) ? swap : (n) => n;
  // null: they don't lie there, or don't reach the end of it: other pieces than these. Rather nothing than something wrong
  if (odd(f) > nonces.length * 0.02 || nonces.reduce((m, n) => Math.max(m, at(f(n)) < many + 0.25 ? at(f(n)) : 0), 0) < many * 0.95) return null;
  return (n) => Math.min(many - 1, Math.floor(at(f(n))));
}
function chipsFrom(nonces, chip, many) {
  const of = placeOf(nonces, chip, many); if (!of) return null;
  const found = Array(many).fill(0); for (const n of nonces) found[of(n)]++; return found;
}
// ... and when each of them found its last, in seconds
function lastOf(shares, chip, many) {
  const of = placeOf(shares.map((s) => s[1]), chip, many); if (!of) return null;
  const last = Array(many).fill(0); for (const s of shares) { const k = of(s[1]); if (s[0] > last[k]) last[k] = Math.round(s[0]); } return last;
}
// → { good: [[when, its number, difficulty]], bad: [[when, why]] }, the oldest first
async function sharesOf(dir, name, hours, now = Date.now()) {
  const from = now - hours * HOUR, good = [], bad = [], out = { good, bad }, tail = String(name).split('.').pop(); let dirs = []; try { dirs = await fsp.readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const d of dirs.filter((x) => x.isDirectory() && /^[0-9a-f]{8}$/.test(x.name))) {
    let files = []; const p = path.join(dir, d.name); try { if ((await fsp.stat(p)).mtimeMs < from - HOUR) continue; files = (await fsp.readdir(p)).filter((f) => f.endsWith('.sharelog')); } catch { continue; }
    for (const f of files) {
      let t = ''; try { const s = await fsp.stat(path.join(p, f)); if (s.mtimeMs < from || s.size > 64e6) continue; t = await fsp.readFile(path.join(p, f), 'utf8'); } catch { continue; }
      for (const l of t.split('\n')) {
        if (!l.includes(tail)) continue; let o; try { o = JSON.parse(l); } catch { continue; }
        if (!o || String(o.workername || '') !== name) continue;
        const at = num(String(o.createdate || '').split(',')[0]), n = parseInt(o.nonce, 16); if (at * 1000 < from) continue;
        if (o.result !== true) bad.push([at, String(o['reject-reason'] || (o.error !== 'Valid' && o.error) || '').slice(0, 60)]); else if (Number.isFinite(n)) good.push([at, n >>> 0, num(o.diff) || 0]);
      }
    }
  }
  const early = (x, y) => x[0] - y[0]; good.sort(early); bad.sort(early); return out;
}
// Gavin: "Will it say the reasons for rejections." → [{ why, n, last }], those that come most often first
function refused(bad, from = 0) {
  const of = new Map(); for (const [at, why] of bad) if (at * 1000 >= from) { const r = of.get(why) || { why, n: 0, last: 0 }; r.n++; r.last = Math.max(r.last, at * 1000); of.set(why, r); }
  return [...of.values()].sort((a, b) => b.n - a.n).slice(0, 6);
}
// what came in, in steps of five minutes over the last hour, each the middle of a quarter: H/s
function arrived(shares, now = Date.now()) {
  const t = Math.floor(now / 1000), out = []; if (!shares.length) return out;
  for (let k = 11; k >= 0; k--) { const z = t - k * 300, a = z - 900; let s = 0; if (a < shares[0][0]) continue; for (const x of shares) if (x[0] > a && x[0] <= z) s += x[2]; out.push([z - 450, Math.round(s * 2 ** 32 / 900)]); }
  return out;
}

// ... and over the whole hour, or since it began
function hourOf(shares, now = Date.now()) {
  const t = now / 1000, of = shares.filter((x) => x[0] > t - 3600); if (!of.length) return 0;
  const span = shares[0][0] <= t - 3600 ? 3600 : Math.max(600, t - shares[0][0]); return Math.round(of.reduce((s, x) => s + x[2], 0) * 2 ** 32 / span);
}

// ── What it is told ─────────────────────────────────────────────────────────
// Only what was changed, each within its bounds. → { ok, error?, message? }. Not its little screen: "The board dont have it anyways!"
const whole = (v, a, b) => (num(v) === null ? null : keep(Math.round(num(v)), a, b)), NAME = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/i;
// i: what it says of itself. Its pump and its radiator are one thing for it, so what isn't changed goes along
function writes(v = {}, i = {}) {
  const sys = {}, heat = {}, normal = {}, sink = {}; let m;
  const into = (o, k, x, a, b) => { if ((m = whole(x, a, b)) !== null) o[k] = m; }, yes = (k, x) => { if (typeof x === 'boolean') sys[k] = x; };
  into(sys, 'frequency', v.mhz, 100, 1200);
  if (v.auto !== undefined) sys.autofanspeed = v.auto ? 1 : 0;
  if (v.auto !== true) into(sys, 'fanspeed', v.hand, 20, 100);
  into(sys, 'pidTargetTemp', v.target, 40, 70);
  // 3.9.74, the rest of what its own page has: the power supply, oil instead of air, a sensor that fails, no limits, its name
  yes('psuBypass', v.fixed); into(sys, 'bypassVoltage', v.typed, 10000, 16000); into(sys, 'coreVoltage', v.mv, 10000, 16000);
  yes('immersionMode', v.oil); into(sink, 'pumpChannel', v.pump, 1, 4); into(sink, 'pumpSpeed', v.speed, 20, 100); into(sink, 'radiatorChannel', v.cooler, 1, 4); into(sink, 'tempOffset', v.more, 0, 30); if (Object.keys(sink).length) sys.immersionConfig = { ...(i && i.immersionConfig), ...sink };
  yes('ignoreTempSensorFault', v.blind); yes('bdocMode', v.free); into(sys, 'bdocOverheatTemp', v.freeAt, 50, 120); yes('autoPowerOn', v.early);
  for (const [k, x, b] of [['pidP', v.p, 50], ['pidI', v.i, 10], ['pidD', v.d, 20]]) if (num(x) !== null) sys[k] = Math.round(keep(num(x), 0, b) * 100) / 100;      // how its fans follow the heat
  if (typeof v.name === 'string' && NAME.test(v.name.trim())) sys.hostname = v.name.trim();
  for (const [k, a, b] of [['warn', 40, 85], ['hot', 40, 85], ['danger', 50, 90]]) into(normal, k, v[k], a, b);
  if (Object.keys(normal).length) heat.normal = normal; if ((m = whole(v.more, 0, 30)) !== null) heat.immersion = { offset: m }; if ((m = whole(v.freeAt, 50, 120)) !== null) heat.bdoc = { bdocOverheat: m }; into(heat, 'rebootCooldown', v.cool, 20, 80);
  return { sys, heat };
}
// It says "ok" to what it doesn't know, too. What it then shows differently was not taken → the first of them, or ''
const SHOWN = ['psuBypass', 'bypassVoltage', 'immersionMode', 'ignoreTempSensorFault', 'bdocMode', 'bdocOverheatTemp', 'autoPowerOn', 'pidP', 'pidI', 'pidD'];
const refusedOf = (sys, i) => SHOWN.find((k) => k in sys && k in i && (typeof sys[k] === 'number' ? Math.abs(Number(i[k]) - sys[k]) > 0.02 * Math.max(1, sys[k]) : i[k] !== sys[k])) || '';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// its pools (machine-pools.js): that takes as long as its mining needs to start again
const setPools = (ip, v, o = {}) => P.setPools(ip, v, { ask, restart: (at) => tnaRestart(at, false), ...o });
async function tell(ip, what, v = {}, wait = 1200) {
  const say = (r) => (r.ok ? { ok: true, ...(r.how ? { how: r.how } : {}) } : { ok: false, error: r.unknown ? 'unknown' : r.error || 'http_' + r.status, message: r.message || undefined });
  if (what === 'set') {
    const had = ['pump', 'speed', 'cooler', 'more'].some((k) => k in v) ? (await ask(ip, '/api/system/info')).json : null, { sys, heat } = writes(v, had || {}), n = heat.normal || {}; if (!Object.keys(sys).length && !Object.keys(heat).length) return { ok: false, error: 'empty' };
    if (n.warn > n.hot || n.hot > n.danger || n.warn > n.danger) return { ok: false, error: 'order' };
    if (Object.keys(sys).length) { const r = await ask(ip, '/api/system', { method: 'PATCH', body: sys }); if (!r.ok) return say(r); }
    if (Object.keys(heat).length) { const r = await ask(ip, '/api/thermal/thresholds', { method: 'PATCH', body: heat }); if (!r.ok) return say(r); }
    if (SHOWN.some((k) => k in sys)) { await pause(wait); const i = await ask(ip, '/api/system/info'); if (i.json && refusedOf(sys, i.json)) return { ok: false, error: 'not_taken' }; }
    return { ok: true };
  }
  // its own presets: a name for a speed and a voltage. It keeps them for each kind of chip
  if (what === 'keep' || what === 'forget') {
    const name = String(v.name || '').trim().slice(0, 40); if (!name) return { ok: false, error: 'empty' };
    if (what === 'forget') return say(await ask(ip, `/api/presets/${encodeURIComponent(name)}`, { method: 'DELETE' }));
    const i = (await ask(ip, '/api/system/info')).json || {}, mhz = whole(v.mhz, 100, 1200), mv = whole(v.mv, 10000, 16000) || Math.round(num(i.coreVoltage) || 0); if (mhz === null || !i.ASICModel) return { ok: false, error: 'silent' };
    return say(await ask(ip, '/api/presets', { method: 'POST', body: { name, chip: i.ASICModel, frequency: mhz, voltage: mv / 1000 } }));
  }
  const id = whole(v.board, 0, 7);
  if (what === 'restart' || what === 'reboot') return say((await tnaRestart(ip, what === 'reboot')) || { ok: false, error: 'silent' });
  if (what === 'off') return say(await ask(ip, '/api/power/off', { method: 'POST', body: {} }));
  if (what === 'on') return say(await tnaPowerOn(ip));
  if (what === 'board' && id !== null) return say(await ask(ip, `/api/board/${id}/reset`, { method: 'POST', body: {} }));
  if (what === 'apart' && id !== null) { const mhz = whole(v.mhz, 100, 1200); return v.on && mhz === null ? { ok: false, error: 'empty' } : say(await ask(ip, `/api/board/${id}/frequency`, { method: 'POST', body: { override: !!v.on, ...(mhz === null ? null : { mhz }) } })); }
  if (what === 'enable' && id !== null) return say(await ask(ip, `/api/board/${id}/enable`, { method: 'POST', body: { enabled: !!v.on } }));
  if (what === 'ping') {
    const i = await ask(ip, '/api/system/info'), p = i.json && i.json.stratum && Array.isArray(i.json.stratum.pools) ? i.json.stratum.pools.find((x, n) => n === (whole(v.pool, 0, 7) || 0)) : null, host = p && (P.linkOf(p.url) || P.linkOf(p.host) || {}).host;
    if (!host) return { ok: false, error: 'none' }; const r = await ask(ip, '/api/system/ping', { method: 'POST', body: { target: host }, wait: 12000 });
    return r.ok && r.json && r.json.success ? { ok: true, ms: Math.round((num(r.json.rtt) || 0) * 10) / 10 } : { ok: false, error: r.unknown ? 'unknown' : 'silent' };
  }
  return { ok: false, error: 'bad_action' };
}

// its pools as they are, for the form on its page: with its keys and names, so only when it is opened
async function poolsNow(ip) { const r = await ask(ip, '/api/system/info'), l = P.poolsOf(r.json); return l ? { ok: true, pools: l.map(({ quota, pass, ...p }) => ({ ...p, pass: pass === null ? '' : pass })) } : { ok: false, error: r.ok || r.unknown ? 'unknown' : r.error || 'silent' }; }

module.exports = { triedOn, ask, look, tidy, tell, writes, setPools, createPoolJobs: P.createPoolJobs, poolsNow, noteLog, twiceOf, known, chipsFrom, lastOf, sharesOf, arrived, hourOf, refused, counts };
