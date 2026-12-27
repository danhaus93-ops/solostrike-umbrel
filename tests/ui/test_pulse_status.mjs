// Tests for what the Pulse card and Settings → Pulse say (ui/src/pulseStatus.js, 3.9.1).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_pulse_status.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const { pulseStatus, torLine } = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'pulseStatus.js')).href);

const ns = (health) => ({ enabled: true, pools: 0, health });
const H = (o) => ({ status: 'live', relaysConfigured: 8, relaysConnected: 5, clockSkewSec: 0, tor: null, ...o });

test('LIVE only when relays are connected, and nothing to explain', () => {
  const s = pulseStatus(ns(H({})));
  assert.deepEqual([s.badge, s.color, s.note], ['LIVE', 'var(--green)', null]);
});

test('an API from before 3.9.1 (no health) still says LIVE', () => {
  assert.equal(pulseStatus({ enabled: true }).badge, 'LIVE');
  assert.equal(pulseStatus(null).badge, 'LIVE');
});

test('each state has its own badge and a note that says what to do', () => {
  const cases = [
    [H({ status: 'connecting', relaysConnected: 0 }), 'CONNECTING', /Connecting to the Pulse relays…/],
    [H({ status: 'no-relays', relaysConnected: 0 }), 'NO RELAYS', /Can’t reach any Pulse relay \(0 of 8\)/],
    [H({ status: 'clock', clockSkewSec: 1200 }), 'CLOCK OFF', /clock is 20 min fast/],
    [H({ status: 'clock', clockSkewSec: -480 }), 'CLOCK OFF', /clock is 8 min slow/],
    [H({ status: 'blocked', reason: 'privacy', relaysConnected: 0 }), 'OFF', /Pulse network is off in Settings → Privacy/],
    [H({ status: 'blocked', reason: 'lockdown', relaysConnected: 0 }), 'OFF', /Complete Privacy is on/],
  ];
  for (const [h, badge, note] of cases) {
    const s = pulseStatus(ns(h));
    assert.equal(s.badge, badge, h.status);
    assert.match(s.note, note, h.status);
  }
  assert.equal(pulseStatus(ns(H({ status: 'no-relays', relaysConnected: 0 }))).color, 'var(--red)');
});

test('connecting through Tor says so', () => {
  const s = pulseStatus(ns(H({ status: 'connecting', relaysConnected: 0, tor: { state: 'ready', error: null } })));
  assert.match(s.note, /through Tor/);
});

test('Tor that got nowhere: LIVE (direct), with a note saying Tor is not getting through', () => {
  const s = pulseStatus(ns(H({ tor: { state: 'fallback', error: 'no relay connected through Tor' } })));
  assert.equal(s.badge, 'LIVE');
  assert.match(s.note, /Tor isn’t getting through, so Pulse is connected directly \(5 of 8 relays\)/);
});

test('the Tor line: "Routing all relays through Tor" only with a relay connected through it', () => {
  const tor = { state: 'ready', error: null };
  // the user's screen: Tor "ready", all 8 relays down
  assert.equal(torLine(ns(H({ status: 'no-relays', relaysConnected: 0, tor })), 'tor', true).tone, 'wait');
  assert.equal(torLine(ns(H({ status: 'connecting', relaysConnected: 0, tor })), 'tor', true).text,
    'Connecting to the relays through Tor…');
  assert.deepEqual(torLine(ns(H({ tor })), 'tor', true),
    { tone: 'ok', text: 'Routing all relays through Tor. Privacy active.' });
  const fb = torLine(ns(H({ tor: { state: 'fallback', error: 'no relay connected through Tor' } })), 'direct', true);
  assert.equal(fb.tone, 'warn');
  assert.match(fb.text, /no relay connected through it/);
  // an API before 3.9.1: as before
  assert.equal(torLine({ enabled: true }, 'tor', true).text, 'Routing all relays through Tor. Privacy active.');
  assert.equal(torLine({ enabled: true }, 'direct', true).tone, 'warn');
  assert.equal(torLine(ns(H({})), null, false), null, 'Tor off: no line');
});

// Settings and the README say what a broadcast holds (3.9.53: Settings still said that the best share and the tuning
// only go out "if you add them", and nothing of the week's work). A new field in it has to be named here, and in both
test('what the app says it sends over Pulse is what it sends', () => {
  const root = new URL('../../', import.meta.url), read = (f) => fs.readFileSync(new URL(f, root), 'utf8');
  const api = read('danhaus93-solostrike/api/src/network-stats.js'), from = api.indexOf('const content = fitCensusContent({'), body = api.slice(from, api.indexOf('if (content === null)', from)).replace(/\/\/.*$/gm, '');
  const app = /tt\('(What it sends: [^']+)'\)/.exec(read('danhaus93-solostrike/ui/src/App.jsx'))[1], readme = /Broadcasts contain ONLY: .+/.exec(read('README.md'))[0];
  // the field, and the words for it in Settings and in the README
  const SAID = {
    ourHashrateFields: ['hashrate', 'hashrate'], workers: ['number of miners', 'worker count'], version: ['version', 'app version'], blocks: ['blocks found', 'the blocks found'], os: ['OS', 'the system it runs on'],
    theme: ['theme', "dashboard's theme"], loc: ['Your place', 'A rough location'], rf: ['flag', 'a flag'], lastStrike: ['blocks found', "the last one's height"], firstSeen: ['the day you joined', 'when it joined'],
    bd: ['best shares', 'the best share so far'], benchmarks: ['how each miner model is tuned', 'average tuning values per miner model'], wl: ['the week’s work', 'work and hours of this week'], alias: ['name', 'a name'],
  };
  const sent = new Set([...body.matchAll(/^\s{6}(\w+): /gm)].map((m) => m[1])); for (const m of body.matchAll(/\.\.\.(ourHashrateFields)|[?:{(] ?\{ (\w+)(?::| \})/g)) sent.add(m[1] || m[2]);
  assert.deepEqual([...sent].sort(), Object.keys(SAID).sort());
  for (const [k, [a, b]] of Object.entries(SAID)) { assert.ok(app.includes(a), `Settings: ${k}`); assert.ok(readme.includes(b), `README: ${k}`); }
  const only = app.slice(app.indexOf('Your place')); assert.match(only, /^Your place, flag and name only if you add them\./);
  for (const w of ['clock', 'voltage', 'speed', 'watts', 'fan', 'rejects']) assert.ok(app.includes(w), w);
});
