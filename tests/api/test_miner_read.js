// Tests for what a failed miner read records (3.9.4).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_miner_read.js
//
// A NerdNOS (a NerdMiner with a BM1397) showed "Miner API disabled" with code
// http_404: its NerdMiner-based firmware serves only its Wi-Fi setup page, so
// there is no API to read and nothing for its owner to fix. Firmware that
// says it is NerdMiner or NerdNOS now records "no-api" when a read fails, and
// every other miner keeps the code that tells its owner what went wrong.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { failedReadAlignment } = require(path.join(SRC, 'miner-poller.js'));
const { detectMinerBest } = require(path.join(SRC, 'miner-detect.js'));

const http404 = { ok: false, alignmentStatus: 'disabled', error: 'http_404' };
const refused = { ok: false, alignmentStatus: 'disabled', error: 'ECONNREFUSED' };
const timeout = { ok: false, alignmentStatus: 'unreachable', error: 'timeout' };

test('a NerdNOS is recognized by the user agent its firmware sends', () => {
  const d = detectMinerBest('bc1qexample.CryptoMachineNerd', 'NerdNOS/V2.0.2');
  assert.equal(d.type, 'NerdNOS');
  assert.equal(d.source, 'user-agent');
  // NerdMiner's own user agent still reads as a NerdMiner
  assert.equal(detectMinerBest('bc1qexample.desk', 'NerdMinerV2/V1.8.3').type, 'NerdMiner');
});

test('NerdMiner-family firmware has no API, so a failed read is not a problem', () => {
  for (const ua of ['NerdNOS/V2.0.2', 'NerdMinerV2/V1.8.3', 'HAN_SOLOminer/v1.0', ' nerdnos/2.5.0']) {
    for (const r of [http404, refused, timeout]) {
      assert.deepEqual(failedReadAlignment(r, ua), { status: 'no-api', error: r.error }, `${ua} ${r.error}`);
    }
  }
});

test('every other miner keeps the status and code of its failed read', () => {
  const others = ['bitaxe/BM1370/v2.9.0', 'NerdQAxe++/v1.0.37', 'nerdaxe/v1.0', 'cgminer/4.11.1',
    'gekkoaxe', '', null, undefined];
  for (const ua of others) {
    assert.deepEqual(failedReadAlignment(http404, ua), { status: 'disabled', error: 'http_404' }, String(ua));
    assert.deepEqual(failedReadAlignment(refused, ua), { status: 'disabled', error: 'ECONNREFUSED' }, String(ua));
    assert.deepEqual(failedReadAlignment(timeout, ua), { status: 'unreachable', error: 'timeout' }, String(ua));
  }
  // a read that failed without a status is "unreachable", as before
  assert.deepEqual(failedReadAlignment({ ok: false, error: 'EHOSTUNREACH' }, null),
    { status: 'unreachable', error: 'EHOSTUNREACH' });
});

test('only the start of the user agent counts', () => {
  // a worker name or a later token that mentions a NerdMiner is not the firmware
  assert.equal(failedReadAlignment(http404, 'bitaxe/BM1370 (nerdminerv2/ fan build)').status, 'disabled');
  assert.equal(failedReadAlignment(http404, 'my-nerdnos/1').status, 'disabled');
});
