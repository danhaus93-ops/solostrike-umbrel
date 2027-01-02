// Tests for what a failed miner read records (3.9.4).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_miner_read.js
//
// A NerdNOS (a NerdMiner with a BM1397) showed "Miner API disabled" with code
// http_404: its NerdMiner-based firmware serves only its Wi-Fi setup page, so
// there is no API to read and nothing for its owner to fix. Firmware that
// says it is NerdMiner or NerdNOS now records "no-api" when a read fails, and
// every other miner keeps the code that tells its owner what went wrong.
//
// And a reply that makes no sense (3.9.43) is a miner that can't be read, not a
// reading that never ends.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const poller = require(path.join(SRC, 'miner-poller.js'));
const { failedReadAlignment } = poller;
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

test('a miner that answers nonsense gets a record that says so, every time', async () => {
  const net = require('net'), fs = require('fs'), os = require('os');
  let say = {};
  const srv = net.createServer((s) => {
    s.on('error', () => {});
    s.on('data', (d) => {
      const c = JSON.parse(d.toString()).command;
      s.end(JSON.stringify(c in say ? say[c] : { STATUS: [{ STATUS: 'S', Description: 'cgminer 4.11' }], [c.toUpperCase()]: [] }));
    });
  });
  await new Promise((r, no) => srv.once('error', no).listen(4028, '127.0.0.2', r));     // the port every miner answers on
  const real = global.setInterval;
  global.setInterval = (...a) => { const t = real(...a); t.unref(); return t; };     // its rounds would keep the test from ending
  try {
    await poller.startMinerPoller({ getMeta: () => [{ name: 'odd', ip: '127.0.0.2', userAgent: 'cgminer' }], getPayoutAddress: () => 'bc1qexample',
      getWorkerVendor: () => 'Bitmain', configDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ls-odd-')), enabled: false });
    global.setInterval = real;
    const read = () => Promise.race([poller.pollOne('odd'), new Promise((r) => { setTimeout(() => r('no end'), 9000).unref(); })]);
    for (const c of ['pools', 'summary', 'stats', 'devs']) {
      say = { [c]: null };
      const r = await read();
      assert.equal(r.alignment && r.alignment.status, 'unreachable', `${c}: ${JSON.stringify(r)}`);
      assert.match(r.error, /unreadable reply/);
    }
    say = { pools: { STATUS: [], POOLS: [null, { URL: 'stratum+tcp://umbrel.local:3333', User: 'bc1qexample.odd', 'Stratum Active': true }] } };
    assert.equal((await read()).alignment.configuredPools.length, 1);
    say = {};
    assert.equal((await read()).error, null, 'and a good reply after it is read');
  } finally { global.setInterval = real; srv.close(); }
});

test('the home miners of 3.9.52, by what they send and by their name', () => {
  const { detectFromUserAgent } = require(path.join(SRC, 'ua-patterns.js'));
  const { detectFromWorkername } = require(path.join(SRC, 'miner-detect.js'));
  const sends = { 'NerdOCTAXE-γ/BM1370/v1.0.36': 'NerdOctaxe', 'NerdQAxe++/BM1370/v1.0.36': 'NerdQaxe++', 'NerdAxe/BM1370/v1.0': 'NerdAxe', 'NerdQX/BM1370/v1': 'NerdQX', 'bitaxe/BM1370/v2.12': 'BitAxe', 'LuckyMiner/2.1': 'Lucky Miner', 'Hammer BC04/1.0': 'Hammer BC04' };
  for (const [ua, type] of Object.entries(sends)) assert.equal((detectFromUserAgent(ua) || {}).type, type, ua);
  const named = { nerdaxe: 'NerdAxe', nerdqaxe: 'NerdQaxe++', 'nerd-qx': 'NerdQX', nerdoctaxe: 'NerdOctaxe', nerdminer1: 'NerdMiner', 'hammer-bc01': 'Hammer BC01', bc04: 'Hammer BC04', bc08: 'Hammer BC08', 'thor-x1': 'Hammer Thor', lv07: 'Lucky Miner', jingle: 'Jingle Miner', bitaxe601: 'BitAxe Gamma', s19xp: 'Antminer S19 XP', thor: null, hammer: null, white1: null };
  for (const [name, type] of Object.entries(named)) assert.equal(detectFromWorkername('bc1qexample.' + name).type, type, name);
});

test('a miner with a Bitaxe\'s chip that does not say its model is what it is called, and what its chip says otherwise', () => {
  const { applyAsicModelUpgrade } = require(path.join(SRC, 'state-transform.js'));
  const four = { ASICModel: 'BM1370', asicCount: 4 }, one = { ASICModel: 'BM1370', asicCount: 1 };
  const see = (name, d, ua = 'bitaxe/BM1370/v2.9') => { const live = poller.extractEspMinerLive(d), w = applyAsicModelUpgrade({ name: 'bc1qexample.' + name, userAgent: ua, minerType: null, minerIcon: '▪', live }, live); return [w.minerType, w.live.model]; };
  assert.deepEqual(see('bc04', four), ['Hammer BC04', 'Hammer BC04']);
  assert.deepEqual(see('lv07', { ASICModel: 'BM1366', asicCount: 2 }), ['Lucky Miner', 'Lucky Miner']);
  assert.deepEqual(see('desk', { ...one, hostname: 'jingle-solo' }), ['Jingle Miner', 'Jingle Miner']);
  assert.deepEqual(see('desk', four), ['NerdQaxe++', 'NerdQAxe++'], 'by its chips, when nothing else is known');
  assert.deepEqual(see('desk', one), ['BitAxe Gamma', 'BitAxe Gamma']);
  // it says so itself: a name does not change that
  assert.deepEqual(see('bc04', { ...four, deviceModel: 'NerdQAxe++' }), ['NerdQaxe++', 'NerdQAxe++']);
  assert.deepEqual(see('nerdaxe', { ...one, deviceModel: 'Gamma' }), ['BitAxe Gamma', 'BitAxe Gamma']);
});

// Report FSJUY5 (Jan 1), the first one somebody else sent: of three miners two were an "unknown miner", and a board with eight
// BM1368 was a NerdQaxe+. What a Zyber says is in its firmware: main/device_config.h and stratum_api.c of TinyChipHub's ESP-Miner-Zyber
test('the three miners of report FSJUY5, by what they say', () => {
  const { applyAsicModelUpgrade } = require(path.join(SRC, 'state-transform.js')), { scrubber } = require(path.join(SRC, 'problem-report.js'));
  const see = (ua, d, name = 'one') => {
    const known = detectMinerBest('bitcoincash:qexample.' + name, ua), w = { name: 'bitcoincash:qexample.' + name, userAgent: ua, minerType: known.type, minerIcon: known.icon, minerVendor: known.vendor };
    if (!d) return [w.minerType, w.minerVendor];
    const live = poller.extractEspMinerLive(d), x = applyAsicModelUpgrade({ ...w, live }, live); return [x.minerType, x.minerVendor, x.live.model];
  };
  assert.deepEqual(see('apollo-miner-3/3.0.1'), ['FutureBit Apollo III', 'FutureBit']);
  assert.deepEqual(see('apollo-miner/2.1'), ['FutureBit Apollo', 'FutureBit']);
  assert.deepEqual(see('futurebit/1'), ['FutureBit Apollo', 'FutureBit'], 'was an Ebang');
  assert.deepEqual(see('ebit/1'), ['Ebang', 'Ebang']);
  assert.deepEqual(see('chippyos/1.0.2'), ['Heatbit Bitair', 'Heatbit']);
  const s8 = { ASICModel: 'BM1368', asicCount: 8, deviceModel: 'Zyber8S', boardVersion: '1000' }, g8 = { ASICModel: 'BM1370', asicCount: 8, deviceModel: 'Zyber8G', boardVersion: '1110' };
  assert.deepEqual(see('Zyber8S/v2.11.8-Zyber', s8), ['Zyber 8S', 'TinyChipHub', 'Zyber8S'], 'was a NerdQaxe+; and its settings are still told under the name they always had on Pulse');
  assert.deepEqual(see('Zyber8G/v2.11.8-Zyber', g8), ['Zyber 8G', 'TinyChipHub', 'Zyber8G'], 'was a NerdQaxe++');
  assert.deepEqual(see('Zyber8S/v2.11.8-Zyber'), ['Zyber 8S', 'TinyChipHub'], 'before its page is read');
  assert.deepEqual(see('', null, 'zyber8g'), ['Zyber 8G', 'TinyChipHub'], 'by its name'); assert.deepEqual(see('', null, 'apollo3'), ['FutureBit Apollo', 'FutureBit']);
  // what it is stays what it is
  assert.deepEqual(see('bitaxe/BM1368/v2.11', { ASICModel: 'BM1368', asicCount: 4 }), ['NerdQaxe+', 'Shufps', 'NerdQAxe+']);
  assert.deepEqual(see('', null, 'apollonia'), [null, null]);
  // and a miner named after what it is is no secret: the report said 'says "miner 2/v2.11.8-Zyber"'
  const clean = scrubber({ workers: ['bitcoincash:qexample.Zyber8S', 'bitcoincash:qexample.apollo-3', 'bitcoincash:qexample.garage-tom'] });
  assert.equal(clean('Zyber8S/v2.11.8-Zyber apollo-3 garage-tom'), 'Zyber8S/v2.11.8-Zyber apollo-3 miner 3');
});

// The first report from a real Umbrel (Gavin, Dec 30): "miner 2: BitAxe Hex, says TNA-OS/S19-XP". An Antminer has the chips the Bitaxes
// took over from it, a hundred of them, and by the chip alone it was a Bitaxe Hex of the maker "OSS"
test('an Antminer is what it says it is, not a Bitaxe with its chip', () => {
  const { applyAsicModelUpgrade } = require(path.join(SRC, 'state-transform.js'));
  const see = (d, ua, name = 'rig') => {
    const live = poller.extractEspMinerLive(d), known = detectMinerBest('bc1qexample.' + name, ua);
    const w = applyAsicModelUpgrade({ name: 'bc1qexample.' + name, userAgent: ua, minerType: known.type, minerIcon: known.icon, minerVendor: known.vendor, live }, live);
    return [w.minerType, w.minerVendor, w.live.model];
  };
  assert.deepEqual(see({ ASICModel: 'BM1366', asicCount: 110, activeBoards: 1, deviceModel: 'Antminer S19 XP' }, 'TNA-OS/S19-XP'), ['Antminer S19 XP', 'Bitmain', 'Antminer S19 XP']);
  assert.deepEqual(see({ ASICModel: 'BM1366', asicCount: 330, deviceModel: 'Antminer S19 XP' }, 'sv2'), ['Antminer S19 XP', 'Bitmain', 'Antminer S19 XP'], 'by its page, when it calls itself nothing at the pool');
  assert.deepEqual(see({ ASICModel: 'BM1368', asicCount: 324, deviceModel: 'Antminer S21' }, 'TNA-OS'), ['Antminer S21', 'Bitmain', 'Antminer S21'], 'was a NerdQaxe+');
  assert.deepEqual(see({ ASICModel: 'BM1370', asicCount: 273, deviceModel: 'Antminer S21 XP' }, 'TNA-OS'), ['Antminer S21 XP', 'Bitmain', 'Antminer S21 XP'], 'was a NerdQaxe++');
  // its page does not say: what it says at the pool, then its name, and never a Bitaxe
  assert.deepEqual(see({ ASICModel: 'BM1366', asicCount: 110 }, 'TNA-OS/S19-XP'), ['Antminer S19 XP', 'Bitmain', 'ASIC (BM1366)']);
  assert.deepEqual(see({ ASICModel: 'BM1366', asicCount: 110 }, 'TNA-OS', 's19xp'), ['Antminer S19 XP', 'Bitmain', 'ASIC (BM1366)']);
  assert.deepEqual(see({ ASICModel: 'BM1370', asicCount: 91 }, ''), [null, null, 'ASIC (BM1370)']);
  // an 8-chip board that says what it is was a NerdQaxe++, too
  assert.deepEqual(see({ ASICModel: 'BM1370', asicCount: 8, deviceModel: 'NerdOCTAXE-γ' }, 'sv2'), ['NerdOctaxe', 'Shufps', 'NerdOCTAXE-γ']);
  // the home boards with the most chips stay what they are
  assert.deepEqual(see({ ASICModel: 'BM1366', asicCount: 6, deviceModel: 'hex', boardVersion: '302' }, 'bitaxe/BM1366/v2.12'), ['BitAxe Hex', 'OSS', 'BitAxe Hex']);
  assert.deepEqual(see({ ASICModel: 'BM1370', asicCount: 12 }, 'NerdEKO/BM1370/v1.0.36'), ['NerdEKO', 'Shufps', 'NerdEKO']);
});
