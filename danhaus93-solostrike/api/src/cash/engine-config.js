'use strict';
// LoneStrike Cash's engine settings live in files its pool container watches
// (pool/entrypoint.sh in umbrel-bch-apps): the payout address and difficulty
// range restart the pool when they change, and the logshares flag adds -L.
// Same files and formats as Cash 1.4.x, so an update keeps what was set.
const fs = require('fs');
const path = require('path');
const { isValidBchAddress } = require('../validators');

const POOL_DIR = process.env.CASH_POOL_DIR || '/pool';
const SV2_DIR = process.env.CASH_SV2_DIR || '/sv2';
const FILES = {
  address: path.join(POOL_DIR, 'config', 'bch_address'),
  diff: path.join(POOL_DIR, 'config', 'diff'),
  logshares: path.join(POOL_DIR, 'config', 'logshares'),
  sv2Address: path.join(SV2_DIR, 'payout_address'),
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
// the share logs, so Cash keeps them on; the janitor keeps them to a day.
function ensureLogShares() {
  if (logSharesOn()) return false;
  writeText(FILES.logshares, '1');
  return true;
}

module.exports = { FILES, readAddress, writeAddress, readSv2Address, readDiff, writeDiff, logSharesOn, ensureLogShares };
