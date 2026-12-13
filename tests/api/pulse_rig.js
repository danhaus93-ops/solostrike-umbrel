// A Pulse network on this machine, for tests/api/test_pulse_health.js (3.9.1).
//
//   node tests/api/pulse_rig.js '<scenario json>'
//
// Starts fake Nostr relays (and, if asked, a fake Tor SOCKS5 proxy), runs the
// real network-stats.js against them, and prints one JSON line with what Pulse
// reported. Each scenario runs in its own process: network-stats.js keeps
// timers going for as long as the API runs.
//
// Scenario:
//   relays   [{ kind: 'ok' | 'refuse' | 'hang', dateOffsetMs, upgradeDate }]
//            ok: a relay; its Date header is real time + dateOffsetMs, sent on
//                the WebSocket handshake unless upgradeDate is false (then
//                only on its NIP-11 info page)
//            refuse: nothing listening; hang: takes the TCP connection, never
//                answers
//   tor      null | 'ok' | 'fail' | 'hang' | 'down'
//            ok: a working SOCKS5 proxy; fail: answers its port, refuses every
//            connection (Tor without circuits); hang: answers its port and the
//            greeting, never the connection; down: nothing listening
//   privacy  merged into cfg.privacy; privateMode: Complete Privacy
//   timings  merged into the test timings below
//   until    stop waiting once health has these values; waitMs: the most to wait
//   settleMs keep running this long after that
'use strict';

const path = require('path');
const http = require('http');
const net = require('net');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const WebSocket = require(path.join(API, 'node_modules', 'ws'));
const sc = JSON.parse(process.argv[2] || '{}');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const listen = (srv) => new Promise((r) => srv.listen(0, '127.0.0.1', r));
const dated = (off) => new Date(Date.now() + (off || 0)).toUTCString();

async function fakeRelay(opt) {
  const r = { conns: 0, info: 0, url: null };
  if (opt.kind === 'refuse') {
    const srv = net.createServer();
    await listen(srv);
    r.url = `ws://127.0.0.1:${srv.address().port}`;
    await new Promise((done) => srv.close(done));
    return r;
  }
  if (opt.kind === 'hang') {
    const srv = net.createServer((c) => { r.conns++; c.on('error', () => {}); });
    await listen(srv);
    r.url = `ws://127.0.0.1:${srv.address().port}`;
    return r;
  }
  const server = http.createServer((req, res) => {         // the NIP-11 info page
    r.info++;
    res.setHeader('Date', dated(opt.dateOffsetMs));
    res.setHeader('Content-Type', 'application/nostr+json');
    res.end(JSON.stringify({ name: 'fake relay' }));
  });
  const wss = new WebSocket.Server({ server });
  wss.on('headers', (headers) => {
    if (opt.upgradeDate !== false) headers.push(`Date: ${dated(opt.dateOffsetMs)}`);
  });
  wss.on('connection', (ws) => {
    r.conns++;
    ws.on('message', (m) => {
      try {
        const msg = JSON.parse(m.toString());
        if (msg[0] === 'REQ') ws.send(JSON.stringify(['EOSE', msg[1]]));
      } catch {}
    });
  });
  await listen(server);
  r.url = `ws://127.0.0.1:${server.address().port}`;
  return r;
}

async function fakeTor(mode) {
  const t = { conns: 0, connects: 0 };
  const srv = net.createServer((c) => {
    t.conns++;
    c.on('error', () => {});
    c.once('data', () => {                                   // VER NMETHODS METHODS
      c.write(Buffer.from([5, 0]));                          // no authentication
      if (mode === 'hang') return;                           // never answers the CONNECT
      c.once('data', (req) => {                              // VER CMD RSV ATYP ADDR PORT
        t.connects++;
        if (mode === 'fail') { c.end(Buffer.from([5, 1, 0, 1, 0, 0, 0, 0, 0, 0])); return; }
        let host;
        let i;
        if (req[3] === 1) { host = [...req.slice(4, 8)].join('.'); i = 8; }
        else if (req[3] === 3) { const n = req[4]; host = req.slice(5, 5 + n).toString(); i = 5 + n; }
        else { c.end(Buffer.from([5, 8, 0, 1, 0, 0, 0, 0, 0, 0])); return; }
        const up = net.connect(req.readUInt16BE(i), host, () => {
          c.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]));
          up.pipe(c);
          c.pipe(up);
        });
        up.on('error', () => c.destroy());
      });
    });
  });
  await listen(srv);
  t.url = `socks5h://127.0.0.1:${srv.address().port}`;
  if (mode === 'down') await new Promise((done) => srv.close(done));
  return t;
}

(async () => {
  const relays = [];
  for (const opt of sc.relays || []) relays.push(await fakeRelay(opt));
  const tor = sc.tor ? await fakeTor(sc.tor) : null;
  if (tor) process.env.PULSE_TOR_URL = tor.url;

  const { startNetworkStats } = require(path.join(API, 'src', 'network-stats.js'));
  const state = { workers: {}, blocks: [], network: {}, shares: {} };
  const cfg = { networkStatsEnabled: false, privateMode: !!sc.privateMode, pulseTorEnabled: !!sc.tor,
                privacy: { registry: false, ...(sc.privacy || {}) } };
  const ctl = startNetworkStats({
    state, cfg, savePersist: () => {}, getLive: () => ({}),
    relays: relays.map((r) => r.url),
    timings: { grace: 400, torWatchdog: 1500, torRelayProbe: 1000, torRecovery: 10 * 60 * 1000, reconnect: 500,
               health: 100, handshake: 1500, ...(sc.timings || {}) },
  });

  const statuses = [];
  const matches = (h, want) => h && Object.entries(want).every(([k, v]) => JSON.stringify(h[k]) === JSON.stringify(v));
  const deadline = Date.now() + (sc.waitMs || 6000);
  let reached = !sc.until;
  while (Date.now() < deadline) {
    const h = state.networkStats.health;
    if (h && statuses[statuses.length - 1] !== h.status) statuses.push(h.status);
    if (sc.until && matches(h, sc.until)) { reached = true; break; }
    await sleep(50);
  }
  const end = Date.now() + (sc.settleMs || 0);
  while (Date.now() < end) {
    const h = state.networkStats.health;
    if (h && statuses[statuses.length - 1] !== h.status) statuses.push(h.status);
    await sleep(50);
  }
  const sec = ctl.securityStats();
  console.log(JSON.stringify({
    reached,
    health: state.networkStats.health,
    statuses,
    relayStatus: Object.values(state.networkStats.relayStatus),
    relaysVia: sec.relays,
    torHealth: sec.torHealth,
    relayConns: relays.map((r) => r.conns),
    relayInfo: relays.map((r) => r.info),
    tor: tor && { conns: tor.conns, connects: tor.connects },
  }));
  process.exit(0);
})().catch((e) => { console.log(JSON.stringify({ error: e.stack || String(e) })); process.exit(1); });
