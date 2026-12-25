// Tests for the theme on Pulse broadcasts (3.9.46).
//
//   cd danhaus93-solostrike/api && npm ci && node --test ../../tests/api/test_pulse_theme.js
//
// Gavin, December 25, 2026: "Is it possible to see what theme users are on through pulse? Maybe
// have a badge next to the OS one that says it?" A theme is kept in the browser, so the dashboard
// tells the pool, and the pool sends its id along like the OS. What the dashboard makes of it is in
// tests/ui/test_theme_badge.mjs.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const { execFile } = require('node:child_process');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const { themeId } = require(path.join(API, 'src', 'pulse-theme.js'));
const { validateAndExtractEvent } = require(path.join(API, 'src', 'network-stats.js'));
const { finalizeEvent, generateSecretKey } = require(require.resolve('nostr-tools/pure', { paths: [API] }));
const WebSocket = require(require.resolve('ws', { paths: [API] }));
const RIG = path.join(__dirname, 'pulse_platform_rig.js');

const event = (content) => finalizeEvent({ kind: 30078, created_at: Math.floor(Date.now() / 1000), tags: [['t', 'solostrike-stats'], ['d', `t-${Math.random().toString(16).slice(2)}`]], content: JSON.stringify(content) }, generateSecretKey());
const census = (extra) => ({ hashrate: 1.2e12, workers: 1, version: '3.9.46', blocks: 0, ...extra });
const read = (extra) => validateAndExtractEvent(event(census(extra)), 'f'.repeat(64));

test('an id is an id: small letters, digits and dashes, 2 to 20 of them', () => {
  for (const id of ['classic', 'steampunk', 'holidays', 'cash', 'greenback', 'cash-jade', 'x1']) assert.equal(themeId(id), id);
  for (const id of ['', 'a', 'Steampunk', 'steam punk', '<img src=x>', 'x'.repeat(21), '1st', '-x', 7, null, undefined, ['classic'], { a: 1 }]) assert.equal(themeId(id), null, JSON.stringify(id));
});

test('a broadcast keeps its theme; anything that is no id reads as not said, and the pool still counts', () => {
  assert.equal(read({ theme: 'steampunk' }).payload.theme, 'steampunk');
  assert.equal(read({}).payload.theme, null, 'a version before 3.9.46');
  for (const theme of ['<b>x</b>', 'STEAM', 12, { a: 1 }, ['classic'], null, 'x'.repeat(500)]) {
    const r = read({ theme });
    assert.equal(r.ok, true); assert.equal(r.payload.theme, null, JSON.stringify(theme).slice(0, 40));
  }
});

async function relayServer() {
  const events = [], subs = new Map();
  const server = http.createServer((req, res) => res.end('{}')), wss = new WebSocket.Server({ server });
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
const pool = (scenario) => new Promise((resolve, reject) => {
  execFile(process.execPath, [RIG, JSON.stringify(scenario)], { env: { ...process.env, LS_PLATFORM: '' }, timeout: 30000 }, (err, out) => {
    const line = String(out).trim().split('\n').filter((l) => l.startsWith('{')).pop();
    if (!line) return reject(err || new Error('no output'));
    const r = JSON.parse(line);
    return r.error ? reject(new Error(r.error)) : resolve(r);
  });
});

test('over a relay: each pool sees the other one\'s theme, and how many wear which', async () => {
  const relay = await relayServer();
  try {
    relay.events.push(event(census({ version: '3.9.45' })), event(census({ theme: 'steampunk' })));      // one from before, and one more in Steampunk
    const [a, b] = await Promise.all([pool({ relay: relay.url, expect: 4, theme: 'steampunk' }), pool({ relay: relay.url, expect: 4, theme: 'galaxy' })]);
    for (const [r, own] of [[a, 'steampunk'], [b, 'galaxy']]) {
      assert.equal(r.connected, true);
      assert.equal(r.themeTaken, true); assert.equal(r.kept, own, 'kept with the settings'); assert.equal(r.ownTheme, own);
      assert.equal(r.pools, 4);
      assert.deepEqual(r.themes, { steampunk: 2, galaxy: 1, unknown: 1 });
      assert.deepEqual(r.peers.map((p) => p.theme || '-').sort(), ['-', 'galaxy', 'steampunk', 'steampunk']);
      assert.deepEqual(r.peers.filter((p) => p.isOwn).map((p) => p.theme), [own]);
    }
  } finally { await relay.close(); }
});

test('a pool nobody has opened yet says no theme, and nonsense is not kept', async () => {
  const relay = await relayServer();
  try {
    const none = await pool({ relay: relay.url, expect: 1 });
    assert.equal(none.ownTheme, null, 'null, not undefined: the dashboard goes by it');
    assert.equal(none.peers[0].theme, null);
    assert.ok(!('theme' in JSON.parse(relay.events[0].content)), 'nothing about it goes out');
    const bad = await pool({ relay: relay.url, expect: 1, theme: '<script>' });
    assert.equal(bad.themeTaken, false); assert.equal(bad.ownTheme, null); assert.equal(bad.kept, undefined);
  } finally { await relay.close(); }
});
