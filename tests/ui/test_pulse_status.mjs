// Tests for what the Pulse card and Settings → Pulse say (ui/src/pulseStatus.js, 3.9.1).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_pulse_status.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
    [H({ status: 'no-relays', relaysConnected: 0 }), 'NO RELAYS', /Can't reach any Pulse relay \(0 of 8\)/],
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
  assert.match(s.note, /Tor isn't getting through, so Pulse is connected directly \(5 of 8 relays\)/);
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
