// Tests for Pulse past 10 PH/s (3.9.28).
//
//   cd danhaus93-solostrike/api && npm ci && node --test ../../tests/api/test_pulse_hashrate.js
//
// Every version through 3.9.27 drops a Pulse broadcast whose hashrate is over
// 10 PH/s, and its own broadcast never stated more: a solo pool with a
// Braiins rental at 22.8 PH/s showed as 10.0 PH/s (Gavin, Cash Dev 1.5.15,
// 2026-12-20). From 3.9.28 a pool past 10 PH/s still states 10 PH/s in
// `hashrate`, so those versions keep counting it, and its full hashrate, up to
// 1 EH/s, in `hashrateFull`, which 3.9.28 reads.
//
// The relay tests run installs against a relay on this machine. With
// PULSE_PREV_API set to the api folder of a version before 3.9.28 (with its
// node_modules), one more test checks that version still counts the pool, at
// 10 PH/s. CI sets it to the version on main (.github/workflows/test-engine.yml).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const { execFile } = require('node:child_process');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const { censusHashrate, validateAndExtractEvent, MAX_HASHRATE_HPS, MAX_HASHRATE_FULL_HPS } =
  require(path.join(API, 'src', 'network-stats.js'));
const { finalizeEvent, generateSecretKey } = require(require.resolve('nostr-tools/pure', { paths: [API] }));
const WebSocket = require(require.resolve('ws', { paths: [API] }));

const RIG = path.join(__dirname, 'pulse_platform_rig.js');
const SOMEONE_ELSE = 'f'.repeat(64);   // not the events' key, so signatures are checked
const PH = 1e15;
const RENTAL = 22.8 * PH;              // Gavin's pool with the rental

function pulseEvent(content) {
  return finalizeEvent({
    kind: 30078,
    created_at: Math.floor(Date.now() / 1000),
    tags: [['t', 'solostrike-stats'], ['d', 'test-' + Math.random().toString(16).slice(2)]],
    content: typeof content === 'string' ? content : JSON.stringify(content),
  }, generateSecretKey());
}
const census = (extra) => ({ hashrate: 1.2e12, workers: 2, version: '3.9.28', blocks: 0, ...extra });
const read = (content) => validateAndExtractEvent(pulseEvent(content), SOMEONE_ELSE);

test('the ceilings: 10 PH/s for the old field, 1 EH/s for the full one', () => {
  assert.equal(MAX_HASHRATE_HPS, 10 * PH);
  assert.equal(MAX_HASHRATE_FULL_HPS, 1e18);
});

test('a pool under 10 PH/s states its hashrate as before, and nothing more', () => {
  assert.deepEqual(censusHashrate(1.2e12), { hashrate: 1.2e12 });
  assert.deepEqual(censusHashrate(9.99 * PH), { hashrate: 9.99 * PH });
  assert.deepEqual(censusHashrate(10 * PH), { hashrate: 10 * PH }, 'exactly 10 PH/s fits the old field');
  assert.deepEqual(censusHashrate(0), { hashrate: 0 });
  assert.deepEqual(censusHashrate(-5), { hashrate: 0 });
  assert.deepEqual(censusHashrate(NaN), { hashrate: 0 });
  assert.deepEqual(censusHashrate(undefined), { hashrate: 0 });
});

test('a pool past 10 PH/s states 10 PH/s for older versions and its full hashrate beside it', () => {
  assert.deepEqual(censusHashrate(RENTAL), { hashrate: 10 * PH, hashrateFull: RENTAL });
  assert.deepEqual(censusHashrate(10.5 * PH), { hashrate: 10 * PH, hashrateFull: 10.5 * PH });
  assert.deepEqual(censusHashrate(5e18), { hashrate: 10 * PH, hashrateFull: 1e18 }, 'no more than 1 EH/s');
});

test('3.9.28 reads the full hashrate of a pool past 10 PH/s', () => {
  const r = read(census(censusHashrate(RENTAL)));
  assert.equal(r.ok, true);
  assert.equal(r.payload.hashrate, RENTAL);
});

test('pools from versions through 3.9.27 count as they always did', () => {
  assert.equal(read(census({ hashrate: 4.2 * PH, version: '3.9.27' })).payload.hashrate, 4.2 * PH);
  // a 3.9.27 pool past 10 PH/s sends 10 PH/s and nothing more
  assert.equal(read(census({ hashrate: 10 * PH, version: '3.9.27' })).payload.hashrate, 10 * PH);
  // and a hashrate over 10 PH/s in the old field is still turned away, as every version does
  const over = read(census({ hashrate: RENTAL }));
  assert.equal(over.ok, false);
  assert.equal(over.reason, 'hashrate-range');
});

test('the full hashrate counts only beside the ceiling, at or above it, up to 1 EH/s', () => {
  const at = (hashrateFull, hashrate = 10 * PH) => read(census({ hashrate, hashrateFull })).payload.hashrate;
  assert.equal(at(RENTAL, 5 * PH), 5 * PH, 'a pool that stated 5 PH/s is at 5 PH/s, whatever else it says');
  assert.equal(at(3 * PH), 10 * PH, 'not below the ceiling it stated');
  assert.equal(at(2e18), 10 * PH, 'not over 1 EH/s');
  assert.equal(at(1e18), 1e18, '1 EH/s itself is fine');
  for (const bad of ['lots', null, -1, [RENTAL], { h: RENTAL }, Infinity]) {
    const r = read(census({ hashrate: 10 * PH, hashrateFull: bad }));
    assert.equal(r.ok, true, `still counted with hashrateFull ${JSON.stringify(bad)}`);
    assert.equal(r.payload.hashrate, 10 * PH, `hashrateFull ${JSON.stringify(bad)} is ignored`);
  }
  assert.equal(at(String(RENTAL)), RENTAL, 'a number written as text reads as one, as hashrate does');
});

// ---- over a relay ------------------------------------------------------------
// A relay that keeps every event and passes each one to every subscription,
// the sender's included (Pulse counts its own pool from that echo), as in
// test_pulse_platform.js.
async function startRelay() {
  const events = [];
  const subs = new Map();
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/nostr+json');
    res.end(JSON.stringify({ name: 'test relay' }));
  });
  const wss = new WebSocket.Server({ server });
  wss.on('connection', (ws) => {
    subs.set(ws, new Set());
    ws.on('message', (m) => {
      let msg;
      try { msg = JSON.parse(m.toString()); } catch { return; }
      if (msg[0] === 'REQ') {
        subs.get(ws).add(msg[1]);
        for (const ev of events) ws.send(JSON.stringify(['EVENT', msg[1], ev]));
        ws.send(JSON.stringify(['EOSE', msg[1]]));
      } else if (msg[0] === 'EVENT') {
        events.push(msg[1]);
        ws.send(JSON.stringify(['OK', msg[1].id, true, '']));
        for (const [c, ids] of subs) {
          for (const id of ids) if (c.readyState === WebSocket.OPEN) c.send(JSON.stringify(['EVENT', id, msg[1]]));
        }
      } else if (msg[0] === 'CLOSE') {
        subs.get(ws).delete(msg[1]);
      }
    });
    ws.on('close', () => subs.delete(ws));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    url: `ws://127.0.0.1:${server.address().port}`,
    events,
    close: () => new Promise((r) => { for (const c of wss.clients) c.terminate(); wss.close(); server.close(r); }),
  };
}

function runRig(scenario) {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [RIG, JSON.stringify(scenario)], { env: { ...process.env, LS_PLATFORM: '' }, timeout: 30000 },
      (err, stdout) => {
        const line = String(stdout).trim().split('\n').filter((l) => l.startsWith('{')).pop();
        if (!line) return reject(err || new Error('no output from the rig'));
        const out = JSON.parse(line);
        if (out.error) return reject(new Error(out.error));
        resolve(out);
      });
  });
}
const contentOf = (ev) => { try { return JSON.parse(ev.content); } catch { return {}; } };
const rentalIn = (r) => r.peers.find((p) => p.hashrate >= 10 * PH);

test('over a relay: a pool at 22.8 PH/s shows at 22.8 PH/s, to itself and to another pool', async () => {
  const relay = await startRelay();
  try {
    const [big, small] = await Promise.all([
      runRig({ relay: relay.url, expect: 2, hashrate: RENTAL }),
      runRig({ relay: relay.url, expect: 2 }),
    ]);
    for (const [name, r] of [['the rental pool', big], ['the other pool', small]]) {
      assert.equal(r.connected, true, `${name}: reached the relay`);
      assert.equal(r.peers.length, 2, `${name}: counts both pools`);
      assert.equal(rentalIn(r) && rentalIn(r).hashrate, RENTAL, `${name}: sees the rental pool in full`);
      assert.equal(r.hashrate, RENTAL + 1.2e12, `${name}: the Pulse total adds it in full`);
    }
    assert.equal(big.peers.find((p) => p.isOwn).hashrate, RENTAL, 'its own row (YOU) shows it in full');
    const sent = relay.events.map(contentOf).filter((c) => c.hashrateFull !== undefined);
    assert.ok(sent.length >= 1, 'the rental pool broadcast its full hashrate');
    for (const c of sent) {
      assert.equal(c.hashrate, 10 * PH, 'stating 10 PH/s for versions through 3.9.27');
      assert.equal(c.hashrateFull, RENTAL);
    }
    assert.ok(relay.events.map(contentOf).filter((c) => c.hashrateFull === undefined).every((c) => c.hashrate === 1.2e12),
      'the small pool sends only hashrate');
  } finally {
    await relay.close();
  }
});

test('a version before 3.9.28 still counts the pool, at 10 PH/s',
  { skip: !process.env.PULSE_PREV_API && 'set PULSE_PREV_API to the api folder of a version before 3.9.28' }, async () => {
    const relay = await startRelay();
    try {
      const [big, , prev] = await Promise.all([
        runRig({ relay: relay.url, expect: 3, hashrate: RENTAL }),
        runRig({ relay: relay.url, expect: 3 }),
        runRig({ relay: relay.url, expect: 3, apiDir: process.env.PULSE_PREV_API }),
      ]);
      assert.equal(prev.connected, true, 'the older version reached the relay');
      assert.equal(prev.peers.length, 3, 'it counts all three pools: none was turned away');
      assert.equal(rentalIn(prev) && rentalIn(prev).hashrate, 10 * PH, 'it sees the rental pool at 10 PH/s, as before');
      assert.equal(rentalIn(big).hashrate, RENTAL, 'while 3.9.28 sees it in full');
      assert.equal(big.peers.length, 3, '3.9.28 counts the older pool too');
    } finally {
      await relay.close();
    }
  });
