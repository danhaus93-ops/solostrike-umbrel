'use strict';
// Relays that behave, or don't, and LoneStrikes that use them, each in a process of its own (3.9.66, for test_relays.js).
//   relay(how)   how: 'good', 'blocked' (turns every message away), 'mute' (never says whether it took one), 'deaf' (takes them and
//                passes nothing on), 'dead' (nobody there), 'shut' (won't let us listen). relay.how can be changed while it runs;
//                relay.stop() and relay.start() take it off the net and back
//   pool(...)    a LoneStrike of any version, its API folder given: sends every half second instead of every five minutes
const http = require('http'), path = require('path'), { spawn } = require('child_process');
const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api'), WebSocket = require(path.join(API, 'node_modules', 'ws'));
const open = [];

async function relay(how = 'good', { port = 0 } = {}) {
  const r = { how, events: new Map(), got: 0, conns: 0, url: null, port, server: null, wss: null, subs: new Map() };
  const fits = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && ['t', 'd'].every((t) => !f['#' + t] || e.tags.some((x) => x[0] === t && f['#' + t].includes(x[1])));
  r.start = () => new Promise((done, no) => {
    r.server = http.createServer((q, s) => { s.setHeader('Content-Type', 'application/nostr+json'); s.end('{"name":"test relay"}'); }); r.wss = new WebSocket.Server({ server: r.server });
    r.wss.on('connection', (ws) => {
      r.conns++; r.subs.set(ws, new Map()); ws.on('error', () => {}); ws.on('close', () => r.subs.delete(ws));
      ws.on('message', (raw) => {
        const m = JSON.parse(raw.toString()), say = (x) => { if (ws.readyState === 1) ws.send(JSON.stringify(x)); };
        if (m[0] === 'REQ') { if (r.how === 'shut') return say(['CLOSED', m[1], 'restricted: not for you']); r.subs.get(ws).set(m[1], m.slice(2)); if (r.how !== 'deaf') for (const e of r.events.values()) if (m.slice(2).some((f) => fits(f, e))) say(['EVENT', m[1], e]); return say(['EOSE', m[1]]); }
        if (m[0] !== 'EVENT') return undefined;
        const e = m[1]; r.got++; if (r.how === 'mute') return undefined; if (r.how === 'blocked') return say(['OK', e.id, false, 'blocked: pay first']); if (r.how === 'busy') return say(['OK', e.id, false, 'rate-limited: slow down']);
        say(['OK', e.id, true, '']); if (r.how === 'deaf') return undefined; r.put(e); return undefined;
      });
    });
    r.server.once('error', no); r.server.listen(r.port, '127.0.0.1', () => { r.port = r.server.address().port; r.url = `ws://127.0.0.1:${r.port}`; done(r); });
  });
  r.put = (e) => { r.events.set(`${e.pubkey}:${(e.tags.find((t) => t[0] === 'd') || [])[1]}`, e); for (const [ws, subs] of r.subs) for (const [id, f] of subs) if (ws.readyState === 1 && f.some((x) => fits(x, e))) ws.send(JSON.stringify(['EVENT', id, e])); };
  r.stop = () => new Promise((done) => { if (!r.server) return done(); for (const c of r.wss.clients) c.terminate(); r.wss.close(); r.server.close(() => done()); r.server.closeAllConnections(); r.server = null; return undefined; });
  await r.start(); if (how === 'dead') await r.stop(); open.push(r); return r;
}

// api: the folder of the version that is to run. list: what it is given (an old one takes all of it). saved: what an earlier run left
const CHILD = `
const o = JSON.parse(process.argv[1]), path = require('path'), { startNetworkStats } = require(path.join(o.api, 'src', 'network-stats.js')); const log = console.log; console.log = (...a) => { if (o.loud) log('#', ...a); }; console.warn = console.log;
const state = { workers: { a: { name: 'a', status: 'online' } }, hashrate: { current: o.hr }, blocks: [], network: {}, shares: {}, version: o.version }, cfg = { networkStatsEnabled: o.joins !== false, privateMode: false, pulseTorEnabled: false, privacy: { registry: false }, pulseRelays: o.saved || undefined }; let saved = o.saved || null;
const ctl = startNetworkStats({ state, cfg, savePersist: async (x) => { if (x.pulseRelays) saved = x.pulseRelays; }, getLive: () => ({}), relays: o.list, relayKey: o.key || '', relayCheck: (u) => (/^wss?:\\/\\//.test(u) ? u : null), timings: { grace: 400, reconnect: 60, reconnectMax: 1500, health: 50, handshake: 500, steady: 700, judge: 250, settle: 150, ...o.timings } });
if (o.joins !== false) setInterval(() => ctl.enable(), 500);
setInterval(() => { const n = state.networkStats, s = ctl.securityStats().relays; log(JSON.stringify({ pools: (n.peers || []).map((p) => p.hashrate).sort((a, b) => a - b), count: n.pools, relays: Object.fromEntries(Object.entries(n.relayStatus)), of: n.health && [n.health.relaysConnected, n.health.relaysConfigured], out: s.benched || [], renewed: s.renewed || null, status: n.health && n.health.status, order: ctl.relays ? ctl.relays() : [], saved })); }, 100);
`;
function pool({ api = API, ...o }) {
  const p = { last: null, lines: [], proc: spawn(process.execPath, ['-e', CHILD, JSON.stringify({ api, hr: 1e12, version: '3.9.66', ...o })], { stdio: ['ignore', 'pipe', 'inherit'] }) }; let rest = '';
  p.proc.stdout.on('data', (d) => { rest += d; const l = rest.split('\n'); rest = l.pop(); for (const x of l) if (x.startsWith('{')) p.last = JSON.parse(x); else p.lines.push(x); });
  p.stop = () => new Promise((r) => { if (p.proc.exitCode !== null || p.proc.signalCode) return r(); p.proc.once('exit', r); p.proc.kill('SIGKILL'); return undefined; }); open.push(p); return p;
}
const stopAll = async () => { for (const x of open.splice(0)) await x.stop(); };
module.exports = { relay, pool, stopAll, API };
