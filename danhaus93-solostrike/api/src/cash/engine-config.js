'use strict';
// LoneStrike Cash's engine settings live in files its pool container watches
// (pool/entrypoint.sh in umbrel-bch-apps): the payout address and difficulty
// range restart the pool when they change, and the logshares flag adds -L.
// Same files and formats as Cash 1.4.x, so an update keeps what was set.
const fs = require('fs');
const path = require('path');
const { isValidBchAddress, asSaved } = require('../validators');

const POOL_DIR = process.env.CASH_POOL_DIR || '/pool';
const SV2_DIR = process.env.CASH_SV2_DIR || '/sv2';
const FILES = {
  address: path.join(POOL_DIR, 'config', 'bch_address'),
  diff: path.join(POOL_DIR, 'config', 'diff'),
  logshares: path.join(POOL_DIR, 'config', 'logshares'),
  sv2Address: path.join(SV2_DIR, 'payout_address'),
  sv2Pub: path.join(SV2_DIR, 'keys', 'authority.pub'),
};

const readText = (f) => { try { return fs.readFileSync(f, 'utf8').trim(); } catch (_) { return ''; } };
function writeText(f, text) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = f + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, f);   // the pool never reads half a file
}

function readAddress() {
  const a = readText(FILES.address).replace(/\s+/g, '');
  return isValidBchAddress(a) ? a : '';
}
// Only rewrite when it changed: every write the supervisor sees restarts the pool.
function writeAddress(a) {
  const want = String(a || '').trim();
  if (!isValidBchAddress(want)) throw new Error('invalid BCH address');
  if (readText(FILES.address).replace(/\s+/g, '') === want) return false;
  writeText(FILES.address, want);
  return true;
}

function readSv2Address() {
  const a = readText(FILES.sv2Address);
  return isValidBchAddress(a) ? a : '';
}
// 3.9.74: one payout address for both pools. Until then each had its own, set in two places, and the Stratum card showed the V1
// pool's. Gavin had put a new one into Settings → Pool: "Why do the stratum cards have the pay address hard coded??? This should
// change when it is entered/updated through the pool setting menu???" → true when the SV2 pool got another one by this. It never
// switches SV2 on: that is done in the Pool tab
function sv2PaysToo(a) {
  const has = readSv2Address();
  if (!has || !isValidBchAddress(a) || asSaved(a, has) === has) return false;
  writeText(FILES.sv2Address, a);
  return true;
}

// The SV2 pool's authority key, for the stratum2+tcp://host:33333/<key>
// address SV2 miners need: made by the SV2 pool's helper on its first start
// (sv2/pool/sv2-helpers in umbrel-bch-apps). Only while SV2 is on, which it is
// once it has a payout address, as Cash 1.4.x showed it.
function sv2PubkeyIfOn() {
  if (!readSv2Address()) return null;
  const k = readText(FILES.sv2Pub);
  return /^[1-9A-HJ-NP-Za-km-z]{40,120}$/.test(k) ? k : null;
}

// "min start max", as the supervisor reads it; 0 max means none.
function readDiff() {
  const [mi, st, mx] = readText(FILES.diff).split(/\s+/).map(Number);
  return { min: mi || 1, start: st || 42, max: mx || 0 };
}
function writeDiff({ min, start, max } = {}) {
  const mi = Math.max(1, parseInt(min, 10) || 1);
  const st = Math.max(mi, parseInt(start, 10) || 42);
  let mx = parseInt(max, 10) || 0;
  if (mx && mx < st) mx = 0;
  writeText(FILES.diff, `${mi} ${st} ${mx}`);
  return { min: mi, start: st, max: mx };
}

function logSharesOn() { return fs.existsSync(FILES.logshares); }
// The shared dashboard reads miners' IPs, Near Strikes and reject reasons from
// the share logs, so Cash keeps them on. They never pile up: Cash's engine
// service deletes each one two minutes after its last write, and the share
// watcher reads new ones every few seconds.
function ensureLogShares() {
  if (logSharesOn()) return false;
  writeText(FILES.logshares, '1');
  return true;
}

module.exports = { FILES, readAddress, writeAddress, readSv2Address, sv2PaysToo, sv2PubkeyIfOn, readDiff, writeDiff, logSharesOn, ensureLogShares };
