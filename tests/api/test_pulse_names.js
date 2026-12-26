// Names, weeks and new pools on Pulse (3.9.51).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_pulse_names.js
//
//   - a pool sends the name it reserved along with its numbers. Until 3.9.51 the others read it and
//     dropped it, so everybody was a "striker-1a2b" to everybody else. A name counts only if the
//     signed registry says it is that pool's own.
//   - its week, for the Luckiest Striker race (api/src/week-luck.js; what counts there is in
//     test_week_luck.js), and who won the last one.
//   - a page that stays open gets the pools that came since: they were only in the first message a
//     page got, so new ones never showed up on it.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFile } = require('node:child_process');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const { finalizeEvent, generateSecretKey, getPublicKey } = require(require.resolve('nostr-tools/pure', { paths: [API] }));
const WebSocket = require(require.resolve('ws', { paths: [API] }));
const L = require(path.join(API, 'src', 'week-luck.js'));
const { validateAndExtractEvent } = require(path.join(API, 'src', 'network-stats.js'));
const { transformState } = require(path.join(API, 'src', 'state-transform.js'));
const RIG = path.join(__dirname, 'pulse_platform_rig.js');

const event = (content, key) => finalizeEvent({ kind: 30078, created_at: Math.floor(Date.now() / 1000), tags: [['t', 'solostrike-stats'], ['d', `t-${getPublicKey(key).slice(0, 8)}`]], content: JSON.stringify(content) }, key);
const census = (extra) => ({ hashrate: 1.2e12, workers: 1, version: '3.9.51', blocks: 0, ...extra });

async function relayServer(events) {
  const subs = new Map(), server = http.createServer((req, res) => res.end('{}')), wss = new WebSocket.Server({ server });
  wss.on('connection', (ws) => {
    subs.set(ws, new Set());
    ws.on('message', (m) => {
      const msg = JSON.parse(m.toString());
      if (msg[0] === 'REQ') { subs.get(ws).add(msg[1]); for (const ev of events) ws.send(JSON.stringify(['EVENT', msg[1], ev])); ws.send(JSON.stringify(['EOSE', msg[1]])); }
      if (msg[0] === 'EVENT') { events.push(msg[1]); ws.send(JSON.stringify(['OK', msg[1].id, true, ''])); for (const [c, ids] of subs) for (const id of ids) if (c.readyState === 1) c.send(JSON.stringify(['EVENT', id, msg[1]])); }
    });
    ws.on('close', () => subs.delete(ws));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `ws://127.0.0.1:${server.address().port}`, events, close: () => new Promise((r) => { for (const c of wss.clients) c.terminate(); wss.close(); server.close(r); }) };
}
const pool = (scenario, env = {}) => new Promise((resolve, reject) => {
  execFile(process.execPath, [RIG, JSON.stringify(scenario)], { env: { ...process.env, LS_PLATFORM: '', ...env }, timeout: 30000 }, (err, out) => {
    const line = String(out).trim().split('\n').filter((l) => l.startsWith('{')).pop(); if (!line) return reject(err || new Error('no output'));
    const r = JSON.parse(line); return r.error ? reject(new Error(r.error)) : resolve(r);
  });
});

test('over a relay: names that are really theirs, everybody\'s week, and last week\'s winner', async () => {
  const [authority, rocky, thief, nobody, old] = Array.from({ length: 5 }, generateSecretKey), pk = getPublicKey, w = L.weekOf(Date.now());
  const registry = finalizeEvent({ kind: 30079, created_at: Math.floor(Date.now() / 1000), tags: [], content: JSON.stringify({ updated: 1, entries: [{ name: 'Rocky Hash', pubkey: pk(rocky) }] }) }, authority);
  const wl = (luck, h, last) => [w, luck * 1e6, 1e6, h, last * 2e6, 2e6, 168];
  const relay = await relayServer([
    event(census({ alias: 'rocky hash', rf: 'US-TX', wl: wl(4, 168, 3) }), rocky), event(census({ alias: 'Rocky Hash', wl: wl(9, 168, 7) }), thief),
    event(census({ alias: 'Lucky Hour', wl: [w, 5e8, 1e6, 0] }), nobody), event(census({ version: '3.9.49', alias: 'Old One' }), old)]);
  try {
    const r = await pool({ relay: relay.url, expect: 5, alias: 'My Pool', wl: [2.5e6, 1e6, 168], registry }, { SS_REGISTRY_PUBKEY: pk(authority) });
    assert.equal(r.pools, 5);
    const by = (k) => r.peers.find((p) => p.alias === k), own = r.peers.find((p) => p.isOwn);
    assert.deepEqual(r.peers.map((p) => p.aliasState).sort(), ['impostor', 'unverified', 'unverified', 'unverified', 'verified']);
    const real = r.peers.find((p) => p.aliasState === 'verified'), fake = r.peers.find((p) => p.aliasState === 'impostor');
    assert.equal(real.alias, 'Rocky Hash', 'written the way it was reserved'); assert.deepEqual(real.week, { luck: 4, best: 4e6, h: 168, in: true });
    assert.equal(fake.week.luck, 9); assert.equal(by('Old One').week, null, 'a version that does not say'); assert.equal(own.week.luck, 2.5); assert.equal(own.week.in, true);
    // a lucky hour alone is not the race (in a week's first hours it is all there is)
    const hours = (Date.now() - L.weekStart(w)) / 3600e3; assert.equal(by('Lucky Hour').week.in, false); assert.equal(by('Lucky Hour').week.luck, 500);
    assert.equal(r.race.w, w); assert.equal(r.race.ends, L.weekStart(w + 1));
    if (hours < 1) assert.equal(r.race.last, null);
    else {
      assert.equal(r.race.last.w, w - 1); assert.equal(r.race.last.racers, 3);
      assert.deepEqual(r.race.last.top.map((x) => [x.luck, x.alias, x.rf]), [[7, null, null], [5, 'My Pool', null], [3, 'Rocky Hash', 'US-TX']], 'a name that is not its own is not said, the luck counts');
      assert.equal(r.race.last.top[1].id, 'you');
    }
    // what it sent itself
    const mine = relay.events.map((e) => JSON.parse(e.content)).find((c) => c.alias === 'My Pool'); assert.deepEqual(mine.wl, [w, 2.5e6, 1e6, 168, 5e6, 1e6, 168]);
  } finally { await relay.close(); }
});

test('a week that cannot be reads as not said, and the pool still counts', () => {
  for (const wl of ['x', {}, [1], [L.weekOf(Date.now()), 1e30, 1, 1], [L.weekOf(Date.now()) - 9, 5, 5, 5]]) {
    const r = validateAndExtractEvent(event(census({ wl }), generateSecretKey()), 'f'.repeat(64)); assert.equal(r.ok, true); assert.equal(r.payload.wl, null, JSON.stringify(wl));
  }
});

test('a page that stays open: the list of pools comes again when it has changed, twice a minute at most', async (t) => {
  const { startStatusPoller } = require(path.join(API, 'src', 'status-poller.js')), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'peers-')); fs.mkdirSync(path.join(dir, 'pool')); fs.mkdirSync(path.join(dir, 'users'));
  fs.writeFileSync(path.join(dir, 'pool', 'pool.status'), ['{"runtime": 60, "lastupdate": 1, "Users": 0, "Workers": 0}', '{"hashrate1m": "0"}', '{"diff": 0.0, "accepted": 0, "rejected": 0}'].join('\n'));
  const real = Date.now, timer = global.setInterval; let skew = 0, tick = null; Date.now = () => real() + skew; global.setInterval = (f) => { tick = tick || f; return { unref() {} }; };
  t.after(() => { Date.now = real; global.setInterval = timer; fs.rmSync(dir, { recursive: true, force: true }); });
  const peer = (k) => ({ pubkey: k, hashrate: 1, lastSeenAgoSec: 5 }), sent = [], state = { workers: {}, shares: {}, hashrate: { history: [], week: [] }, pool: {}, blocks: [], network: {}, networkStats: { pools: 1, peers: [peer('a')] } };
  startStatusPoller(state, (m) => sent.push(JSON.parse(JSON.stringify(m.data.networkStats))), dir, () => {});
  const next = async (ms) => { skew += ms; const n = sent.length; await tick(); for (let i = 0; i < 100 && sent.length === n; i++) await new Promise((r) => setTimeout(r, 10)); return sent.at(-1); };
  let m = await next(0); if (!m.peers) m = sent[0]; assert.deepEqual(m.peers.map((p) => p.pubkey), ['a'], 'the first message after a start has them');
  m = await next(4000); assert.ok(!m.peers, 'not again while nothing has changed'); assert.deepEqual(m.peerHeartbeats, [['a', 5]]);
  state.networkStats = { pools: 2, peers: [peer('a'), peer('b')] }; m = await next(4000); assert.ok(!m.peers, 'not yet: half a minute has to pass');
  m = await next(30000); assert.deepEqual(m.peers.map((p) => p.pubkey), ['a', 'b']); m = await next(31000); assert.ok(!m.peers);
  // a crowd, less often: what goes out stays small
  state.networkStats = { pools: 200, peers: Array.from({ length: 200 }, (_, i) => peer(`p${i}`)) }; m = await next(31000); assert.ok(!m.peers); m = await next(60000); assert.equal(m.peers.length, 200);
  // and only then: the usual message has the pools' keys and when they were heard, no more
  assert.ok(!('peers' in transformState(state, { compact: true }).networkStats)); assert.equal(transformState(state, {}).networkStats.peers.length, 200);
});
