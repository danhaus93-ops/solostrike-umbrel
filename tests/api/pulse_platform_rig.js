// One Pulse install for tests/api/test_pulse_platform.js (3.9.5).
//
//   LS_PLATFORM=startos node tests/api/pulse_platform_rig.js '<scenario json>'
//
// Runs the real network-stats.js against the relay the test started, with one
// miner online so the census has something to broadcast. Once the relay is
// connected it joins Pulse, which broadcasts at once, then waits until it has
// heard from `expect` pools (itself included) and prints one JSON line with
// what its Pulse holds. Each install runs in its own process: network-stats.js
// keeps timers going for as long as the API runs.
//
// Scenario:
//   relay    the relay's ws:// URL
//   expect   how many pools to wait for
//   waitMs   the most to wait (default 10000)
//   apiDir   another copy of the API to run (to check an older version);
//            default this repository's
//   hashrate the pool's hashrate in H/s (default 1.2e12; 3.9.28)
//   theme    what its dashboard says it wears before Pulse is joined (3.9.46)
//   alias    the name it reserved, and wl, the week of it [best, work, hours], for the Luckiest
//            Striker race (3.9.51); registry: the signed list of names it has
'use strict';

const path = require('path');

const sc = JSON.parse(process.argv[2] || '{}');
const API = sc.apiDir || path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const { startNetworkStats } = require(path.join(API, 'src', 'network-stats.js'));
  const state = {
    workers: [{ name: 'bitaxe', status: 'online' }],
    hashrate: { current: sc.hashrate || 1.2e12 },
    blocks: [], network: {}, shares: {},
  };
  const cfg = { networkStatsEnabled: false, privateMode: false, pulseTorEnabled: false, privacy: { registry: false } };
  if (sc.alias) cfg.pulseAlias = sc.alias;
  if (sc.registry) require(path.join(API, 'src', 'alias-registry.js')).seedFromEvent(sc.registry);
  let week = null, champions = null;
  if (sc.wl) {
    const L = require(path.join(API, 'src', 'week-luck.js')), w = L.weekOf(Date.now()), [b, k, h] = sc.wl;
    week = L.createWeek({ saved: { cur: { w, b, k, h }, before: { w: w - 1, b: 5 * k, k, h: 168 } } }); champions = L.createChampions();
    champions.hear('you', { alias: sc.alias || null, rf: null }, week.get());
  }
  const ctl = startNetworkStats({
    state, cfg, savePersist: () => {}, getLive: () => ({}), week, champions,
    relays: [sc.relay],
    timings: { grace: 400, reconnect: 500, health: 100, handshake: 1500 },
  });

  const themeTaken = sc.theme !== undefined && ctl.setTheme ? ctl.setTheme(sc.theme) : null;
  const deadline = Date.now() + (sc.waitMs || 10000);
  while (Date.now() < deadline && state.networkStats.relayStatus[sc.relay] !== 'connected') await sleep(20);
  const connected = state.networkStats.relayStatus[sc.relay] === 'connected';
  if (connected) ctl.enable();
  while (Date.now() < deadline && ((state.networkStats.peers || []).length < (sc.expect || 1))) await sleep(50);

  console.log(JSON.stringify({
    connected,
    pools: state.networkStats.pools,
    platforms: state.networkStats.platforms,
    themes: state.networkStats.themes, ownTheme: state.networkStats.ownTheme, themeTaken, kept: cfg.pulseTheme,
    hashrate: state.networkStats.hashrate,
    peers: (state.networkStats.peers || []).map((p) => ({ isOwn: p.isOwn, os: p.os, workers: p.workers, version: p.version,
      hashrate: p.hashrate, theme: p.theme, alias: p.alias, aliasState: p.aliasState, week: p.week })),
    race: state.networkStats.race,
  }));
  process.exit(0);
})().catch((e) => { console.log(JSON.stringify({ error: e.stack || String(e) })); process.exit(1); });
