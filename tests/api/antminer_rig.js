'use strict';
// Two Antminers with TNA-OS: Gavin's S19 XP as it answered on Dec 31, 2026 (version 0.8.1; its keys and addresses made up), and an S21
// as TNA's own API.md describes it. For test_machine.js here; and, run by itself, it says what the pool would send of them to their page
// on a phone, for tests/ui/test_machine_browser.py:   node tests/api/antminer_rig.js
const path = require('path');
const KEY = '9bXiEd8boQVhq7WddEcERUL5tyyJVFYdU8th3HfbNXK3Yw6GRXh', USER = 'bc1qexampleexampleexampleexampleexample00.S19XP';
const EMPTY = (id) => ({ asicModel: '', chips: 0, connector: '', enabled: true, faultReason: null, frequency: 0, hashrate: 0, id, runtimeState: 'empty', state: 'empty', temp1: 0, temp2: 0 });
const INFO = {
  ASICModel: 'BM1366', deviceModel: 'Antminer S19 XP', asicCount: 110, version: '0.8.1', hostname: 'TNA-Miner', autofanspeed: 1, fanspeed: 81, manualFanSpeed: 81, fanrpm: 0, fanRpm: [265914, 7507, 0, 0], pidTargetTemp: 55, overheat_temp: 75,
  bestDiff: 3946841922.48, bestSessionDiff: 3946841922.48, hashRate: 44761.8, hashRate_10m: 43086.67, hashRate_1h: 44796.33, frequency: 425, defaultFrequency: 425, coreVoltage: 12940, coreVoltageActual: 12500, minVoltage: 11.88, maxVoltage: 15.12, psuBypass: true, power: 863.28,
  cpuFreqMhz: 667, cpuTemp: 45, cpuLoad1m: 2.2, ramUsedMb: 54, ramTotalMb: 228, ethConnected: 1, ethLinkUp: 1, ethRxTotalMB: 14.63, ethTxTotalMB: 82.89, oledEnabled: true, oledBrightness: 207, sharesAccepted: 10265, sharesRejected: 45, systemUptimeSecs: 51146, uptimeSeconds: 40382,
  thermalThresholds: { normal: { danger: 75, hot: 62, warn: 60 }, rebootCooldown: 50 }, bypassVoltage: 12500, ignoreTempSensorFault: false, immersionMode: false, immersionConfig: { pumpChannel: 2, pumpSpeed: 100, radiatorChannel: 1, tempOffset: 15 },
  bdocMode: false, bdocOverheatTemp: 95, pidP: 8, pidI: 0.3, pidD: 0.5, smallCoreCount: 98340, ethMac: '02:dc:ce:cb:be:59', ethRxKbps: 1.39, ethTxKbps: 0, cpuLoad5m: 2.34, cpuLoad15m: 2.35, otp: false, solar: { enabled: false, source: 'none' }, stratumEnonceSubscribe: 0, fallbackStratumEnonceSubscribe: 0, stratum_keep: 0,
  boards: [EMPTY(0), EMPTY(1), { asicModel: 'BM1366', chips: 110, chipsPerBoard: 110, chipTemps: Array(110).fill(0), connector: 'J12', enabled: true, faultReason: null, frequency: 425, hashrate: 43332, id: 2, runtimeState: 'active', state: 'active', targetFreqMhz: 425, freqOverride: false, freqOverrideMhz: 0, nonces30s: 1131, temp1: 46.44, temp2: 64 }],
  stratum: { poolMode: 0, activePoolMode: 0, usingFallback: false, pools: [{ accepted: 10262, bestDiff: 3946841922.48, connected: true, host: `sv2://192.168.50.228:3336/${KEY}`, pass: 'x', poolDifficulty: 37529, port: 3336, protocol: 'v2', quota: 1, rejected: 45, status: 'alive', url: `sv2://192.168.50.228:3336/${KEY}`, user: USER }, { accepted: 3, bestDiff: 21000, connected: true, host: 'stratum+tcp://192.168.50.228:3333', pass: 'x', poolDifficulty: 1000, port: 3333, protocol: 'v1', quota: 1, rejected: 0, status: 'alive', url: 'stratum+tcp://192.168.50.228:3333', user: USER }] },
};
// a line of its log: work it had done before is counted there, too
const line = (below, dupes) => `[2026-12-31T16:17:39Z INFO  tna_miner::work] WorkMgr: stale=8 below_diff=${below} hw_err=0 dupes=${dupes}`;
// three boards of 108, whose chips have a thermometer each; one of them has lost a chip
const S21 = (() => {
  const b = (id, n = 108) => ({ ...INFO.boards[2], id, connector: 'J' + (id + 1), asicModel: 'BM1368', chips: n, chipsPerBoard: 108, frequency: 490, targetFreqMhz: 490, hashrate: 66700, temp1: 38.2, temp2: 58.1, chipTempsSupported: true, chipTemps: Array.from({ length: n }, (_, i) => 60.4 + i / 10 + (id === 1 && i === 50 ? 21 : 0)), chipHashrateGhs: Array.from({ length: n }, (_, i) => (id === 1 && i === 3 ? 0 : 600.4 + i)), chipSilentSecs: Array.from({ length: n }, (_, i) => (id === 1 && i === 3 ? 420 : 0)) });
  return { ...INFO, version: '0.12.25', ASICModel: 'BM1368', deviceModel: 'Antminer S21', asicCount: 323, psuBypass: false, power: 3510, powerMeasured: true, coreVoltageActual: 13620, frequency: 490, targetFrequency: 490, hashRate: 200100, hashRate_10m: 200200, hashRate_1h: 200300, boards: [b(0), b(1, 107), b(2)] };
})();
module.exports = { EMPTY, INFO, KEY, S21, USER, line };

if (require.main === module) {
  const { tidy } = require(path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src', 'machine.js')), { poolsOf } = require(path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src', 'machine-pools.js')), now = Date.now(), M = 60e3, ports = { main: '3333', sv2: '3336' };
  // a value every five minutes, as its own memory has them
  const history = { timestampBase: now - 135 * 5 * M, timestamps_1d: Array.from({ length: 135 }, (_, i) => i * 5 * M), hashrate_1d: Array.from({ length: 135 }, (_, i) => (i < 4 ? i * 11000 : 44700 + 400 * Math.sin(i / 9) - (i > 60 && i < 72 ? 9000 : 0))) };
  const samples = Array.from({ length: 60 }, (_, i) => ({ ts: now - (59 - i) * M, hr: (43 + Math.sin(i / 5)) * 1e12, t: 62 + Math.sin(i / 9), f: 75 + Math.round(3 * Math.sin(i / 7)) })), of = (info, o = {}) => tidy({ info: { ...info, history }, asic: { absMaxFrequency: 585, userPresets: [{ name: 'Night', frequency: 350, voltage: 12.5 }, { name: 'All it can', frequency: 460, voltage: 12.9 }] }, log: [line(1000, 0), line(2131, 0)].join('\n'), real: 38.2e12, best: 3946841922, ports, samples, ip: '192.168.50.8', limit: 396, twice: { pct: 0, n: 7 }, now, ...o });
  const at = (mhz, set, o = {}) => ({ ...INFO, frequency: mhz, defaultFrequency: set, boards: INFO.boards.map((b) => (b.chips ? { ...b, frequency: mhz, targetFreqMhz: set } : b)), ...o });
  // what each of its chips found in six hours; the 8th only a third of it, the 24th nothing for two hours
  const chips = Array.from({ length: 110 }, (_, i) => (i === 7 ? 20 : i === 23 ? 40 : 60 + (i * 7) % 11 - 5)), late = chips.map((n, i) => (i === 23 ? 0 : Math.round(n / 3))), t = Math.floor(now / 1000), sum = chips.reduce((a, b) => a + b, 0);
  const shares = { ok: true, hours: 6, shares: sum, chips, late, last: chips.map((_, i) => (i === 23 ? t - 3 * 3600 : t - 60 - i)), arrived: Array.from({ length: 12 }, (_, i) => [t - (11 - i) * 300 - 450, (37.5 + Math.sin(i)) * 1e12]), hour: 38.4e12, refused: { all: false, of: [{ why: 'Stale', n: 3, last: now - 5 * M }, { why: 'Above target', n: 1, last: now - 9 * M }, { why: '', n: 1, last: now - 50 * M }] } };
  console.log(JSON.stringify({ KEY, USER, pools: { ok: true, pools: poolsOf(INFO), job: null }, his: of(at(395, 395)), hot: of(at(370, 395)), twice: of(at(460, 460, { bestSessionDiff: 41020000 }), { twice: { pct: 14, n: 7 } }), s21: of(S21, { real: 199e12, limit: 0, twice: { pct: 0, n: 5 }, power: 'running' }), shares, others: { ...shares, chips: null, late: null, last: null, hour: 199e12, refused: { all: true, of: [] } } }));
}
