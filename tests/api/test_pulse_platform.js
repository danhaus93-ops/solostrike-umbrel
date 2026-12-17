// Tests for the OS tag on Pulse broadcasts (3.9.5).
//
//   cd danhaus93-solostrike/api && npm ci && node --test ../../tests/api/test_pulse_platform.js
//
// Each broadcast now says whether its pool runs on Umbrel or StartOS, so the
// Strikers list can badge it. Versions before 3.9.5 send nothing, and read only
// the fields they know, so they keep counting 3.9.5 pools. Broadcasts also had
// no size check: peers drop content over 2048 characters, and a fleet with
// many miner models could get there; the last benchmarks now give way.
//
// The last test runs two installs against a relay on this machine. With
// PULSE_OLD_API set to the api folder of a version before 3.9.5 (with its
// node_modules), one more test checks that version still counts both pools.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const { execFile } = require('node:child_process');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const { lsPlatform, platformFromBroadcast } = require(path.join(API, 'src', 'platform.js'));
const { fitCensusContent, validateAndExtractEvent, MAX_CONTENT_CHARS } = require(path.join(API, 'src', 'network-stats.js'));
const { finalizeEvent, generateSecretKey } = require(require.resolve('nostr-tools/pure', { paths: [API] }));
const WebSocket = require(require.resolve('ws', { paths: [API] }));

const RIG = path.join(__dirname, 'pulse_platform_rig.js');
const SOMEONE_ELSE = 'f'.repeat(64);   // not the events' key, so signatures are checked

function pulseEvent(content) {
  return finalizeEvent({
    kind: 30078,
    created_at: Math.floor(Date.now() / 1000),
    tags: [['t', 'solostrike-stats'], ['d', 'test-' + Math.random().toString(16).slice(2)]],
    content: typeof content === 'string' ? content : JSON.stringify(content),
  }, generateSecretKey());
}
const census = (extra) => ({ hashrate: 1.2e12, workers: 1, version: '3.9.5', blocks: 0, ...extra });
const accepted = (content) => validateAndExtractEvent(pulseEvent(content), SOMEONE_ELSE);

test('the OS comes from LS_PLATFORM: startos on StartOS, umbrel for anything else', () => {
  assert.equal(lsPlatform({ LS_PLATFORM: 'startos' }), 'startos');
  assert.equal(lsPlatform({ LS_PLATFORM: ' StartOS ' }), 'startos');
  assert.equal(lsPlatform({}), 'umbrel', 'Umbrel sets nothing');
  assert.equal(lsPlatform({ LS_PLATFORM: 'umbrel' }), 'umbrel');
  assert.equal(lsPlatform({ LS_PLATFORM: 'windows' }), 'umbrel');
});

test('a broadcast keeps its OS when it is umbrel or startos; anything else reads as not said', () => {
  for (const os of ['startos', 'umbrel']) {
    const r = accepted(census({ os }));
    assert.equal(r.ok, true, os);
    assert.equal(r.payload.os, os);
  }
  const old = accepted(census({ version: '3.9.4' }));
  assert.equal(old.ok, true, 'a broadcast from before 3.9.5 still counts');
  assert.equal(old.payload.os, null);
  for (const os of ['freebsd', 'StartOS', '<img src=x>', 7, { evil: 1 }, ['startos'], null]) {
    const r = accepted(census({ os }));
    assert.equal(r.ok, true, `still counted with os ${JSON.stringify(os)}`);
    assert.equal(r.payload.os, null, `os ${JSON.stringify(os)} is dropped`);
  }
  assert.equal(platformFromBroadcast(undefined), null);
});

test('a broadcast always fits what peers accept, and only benchmarks give way', () => {
  const small = census({ os: 'startos', alias: 'garage' });
  assert.equal(fitCensusContent(small), JSON.stringify(small), 'a broadcast that fits is sent as it is');

  const bench = Array.from({ length: 12 }, (_, i) => ({
    model: `Some long miner model name ${String(i).padStart(2, '0')}`, asic: 'BM1370', boardVersion: '601',
    freq: 600 + i, coreVoltage: 1150, ths: 1.234, jth: 15.25, tempC: 58.5, rejectPct: 0.125, fanRpm: 4500, fanPct: 60,
  }));
  const big = census({ os: 'umbrel', alias: 'garage', firstSeen: 1765000000, bd: { d: 123456789, t: 1765000000 }, benchmarks: bench });
  const raw = JSON.stringify(big);
  assert.ok(raw.length > MAX_CONTENT_CHARS, `the test fleet is too big as it is (${raw.length})`);
  assert.equal(accepted(raw).reason, 'bad-content-size', 'before 3.9.5 peers dropped this broadcast');

  const fitted = fitCensusContent(big);
  assert.ok(fitted.length <= MAX_CONTENT_CHARS, `fits (${fitted.length})`);
  const got = JSON.parse(fitted);
  for (const k of ['hashrate', 'workers', 'version', 'blocks', 'os', 'alias', 'firstSeen', 'bd']) {
    assert.deepEqual(got[k], big[k], `${k} is kept`);
  }
  assert.ok(got.benchmarks.length > 0 && got.benchmarks.length < 12, `${got.benchmarks.length} benchmarks left`);
  assert.deepEqual(got.benchmarks, bench.slice(0, got.benchmarks.length), 'the first ones stay, in order');
  // The one fewer that didn't fit really wouldn't have.
  const oneMore = JSON.stringify({ ...big, benchmarks: bench.slice(0, got.benchmarks.length + 1) });
  assert.ok(oneMore.length > MAX_CONTENT_CHARS);
  const r = accepted(fitted);
  assert.equal(r.ok, true, 'and a peer accepts it');
  assert.equal(r.payload.os, 'umbrel');

  assert.equal(fitCensusContent(census({ alias: 'x'.repeat(3000) })), null, 'nothing to trim: not sent');
});

// A relay that keeps every event and passes each one to every subscription,
// the sender's included (Pulse counts its own pool from that echo).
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

function runRig(platform, scenario) {
  const env = { ...process.env, LS_PLATFORM: platform };
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [RIG, JSON.stringify(scenario)], { env, timeout: 30000 }, (err, stdout) => {
      const line = String(stdout).trim().split('\n').filter((l) => l.startsWith('{')).pop();
      if (!line) return reject(err || new Error('no output from the rig'));
      const out = JSON.parse(line);
      if (out.error) return reject(new Error(out.error));
      resolve(out);
    });
  });
}

const contentOf = (ev) => { try { return JSON.parse(ev.content); } catch { return {}; } };

test('over a relay: a StartOS pool, an Umbrel pool and one from before 3.9.5 each count all three, by OS', async () => {
  const relay = await startRelay();
  try {
    relay.events.push(pulseEvent(census({ version: '3.9.4', workers: 3 })));   // a pool on an older version
    const [startos, umbrel] = await Promise.all([
      runRig('startos', { relay: relay.url, expect: 3 }),
      runRig('', { relay: relay.url, expect: 3 }),
    ]);
    for (const [name, r, own, other] of [['StartOS', startos, 'startos', 'umbrel'], ['Umbrel', umbrel, 'umbrel', 'startos']]) {
      assert.equal(r.connected, true, `${name}: reached the relay`);
      assert.equal(r.pools, 3, `${name}: counts 3 pools`);
      assert.deepEqual(r.platforms, { umbrel: 1, startos: 1, unknown: 1 }, `${name}: one of each`);
      assert.deepEqual(r.peers.filter((p) => p.isOwn).map((p) => p.os), [own], `${name}: its own pool`);
      assert.deepEqual(r.peers.filter((p) => !p.isOwn).map((p) => p.os).sort(),
        [other, null].sort(), `${name}: the other pool, and the older one with no OS`);
    }
    const sent = relay.events.map(contentOf).map((c) => c.os).sort();
    assert.deepEqual(sent, ['startos', 'umbrel', undefined].sort(), 'what went over the wire');
  } finally {
    await relay.close();
  }
});

test('a version before 3.9.5 still counts 3.9.5 pools and ignores the OS',
  { skip: !process.env.PULSE_OLD_API && 'set PULSE_OLD_API to the api folder of an older version' }, async () => {
    const relay = await startRelay();
    try {
      const [, , old] = await Promise.all([
        runRig('startos', { relay: relay.url, expect: 3 }),
        runRig('', { relay: relay.url, expect: 3 }),
        runRig('', { relay: relay.url, expect: 3, apiDir: process.env.PULSE_OLD_API }),
      ]);
      assert.equal(old.connected, true);
      assert.equal(old.pools, 3, 'the older version counts all three');
      assert.equal(old.platforms, undefined, 'and knows nothing about OSes');
      assert.equal(old.peers.length, 3);
      const sent = relay.events.map(contentOf);
      assert.equal(sent.filter((c) => c.os === 'startos').length, 1);
      assert.equal(sent.filter((c) => c.os === 'umbrel').length, 1);
      assert.equal(sent.filter((c) => c.os === undefined).length, 1, 'the older version sends no OS');
    } finally {
      await relay.close();
    }
  });
