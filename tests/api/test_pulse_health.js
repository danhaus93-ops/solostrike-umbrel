// Tests for what Pulse says about its own connection (3.9.1).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_pulse_health.js
//
// Until 3.9.1 the Pulse card said LIVE whenever the pool had joined. A user
// whose Umbrel's Tor answered its port but got nowhere saw LIVE, 0 pools, all
// 8 relays red, and "Routing all relays through Tor. Privacy active.": Pulse
// trusted Tor because its port answered, and never went direct.
//
// The connection tests run the real network-stats.js against relays and a Tor
// on this machine (tests/api/pulse_rig.js), one process per scenario.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const NS = require(path.join(API, 'src', 'network-stats.js'));
const RIG = path.join(__dirname, 'pulse_rig.js');

function rig(scenario) {
  const r = spawnSync(process.execPath, [RIG, JSON.stringify(scenario)], { cwd: API, encoding: 'utf8', timeout: 60000 });
  const last = (r.stdout || '').trim().split('\n').pop();
  let out;
  try { out = JSON.parse(last); } catch { throw new Error(`rig printed no result:\n${r.stdout}\n${r.stderr}`); }
  if (out.error) throw new Error(out.error);
  out.log = r.stdout;
  return out;
}
const MIN = 60 * 1000;

// ── the verdict ───────────────────────────────────────────────────────────────
test('health: privacy first, then relays, then the clock', () => {
  const H = (o) => NS.pulseHealth({ relaysConfigured: 8, now: 100000, connectingSince: 0, ...o });
  assert.equal(H({ blockedBy: 'lockdown', relaysConnected: 3 }).status, 'blocked');
  assert.equal(H({ blockedBy: 'privacy' }).reason, 'privacy');
  assert.equal(H({ relaysConnected: 0, connectingSince: 90000 }).status, 'connecting');
  assert.equal(H({ relaysConnected: 0, connectingSince: 0 }).status, 'no-relays');
  assert.equal(H({ relaysConnected: 2, clockSkewSec: 301 }).status, 'clock');
  assert.equal(H({ relaysConnected: 2, clockSkewSec: -301 }).status, 'clock');
  assert.equal(H({ relaysConnected: 2, clockSkewSec: 299 }).status, 'live');
  assert.equal(H({ relaysConnected: 2, clockSkewSec: null }).status, 'live');
  const t = H({ relaysConnected: 2, torState: 'fallback', torError: 'no relay connected through Tor' });
  assert.deepEqual(t.tor, { state: 'fallback', error: 'no relay connected through Tor' });
  assert.equal(H({ relaysConnected: 2 }).tor, null);
  assert.equal(H({ relaysConnected: 1 }).relaysConnected, 1);
  assert.equal(H({ relaysConnected: 1 }).relaysConfigured, 8);
});

test('the clock from a Date header, and the median of several', () => {
  const now = Date.parse('2026-12-13T18:00:00Z');
  assert.equal(NS.clockOffsetSec('Sun, 13 Dec 2026 17:40:00 GMT', now), 1200);   // this clock is 20 min fast
  assert.equal(NS.clockOffsetSec('Sun, 13 Dec 2026 18:08:00 GMT', now), -480);   // 8 min slow
  assert.equal(NS.clockOffsetSec('', now), null);
  assert.equal(NS.clockOffsetSec('not a date', now), null);
  assert.equal(NS.medianOf([5, 1, 3]), 3);
  assert.equal(NS.medianOf([1200, 1201, 2, 1199]), 1200);   // one relay's odd clock doesn't decide
  assert.equal(NS.medianOf([]), null);
});

// ── relays ────────────────────────────────────────────────────────────────────
test('relays reachable: LIVE, how many, and the clock (handshake Date, or the info page when the handshake has none)', () => {
  const r = rig({ relays: [{ kind: 'ok' }, { kind: 'ok', dateOffsetMs: 1500 }, { kind: 'ok', upgradeDate: false }],
                  until: { status: 'live', relaysConnected: 3 }, settleMs: 500 });
  assert.equal(r.reached, true, r.log);
  assert.equal(r.health.relaysConnected, 3);
  assert.ok(Math.abs(r.health.clockSkewSec) <= 2, r.health.clockSkewSec);
  assert.equal(r.health.tor, null);
  assert.deepEqual(r.relayInfo, [0, 0, 1], 'only the relay without a dated handshake is asked for its info page');
  assert.deepEqual(r.statuses, ['connecting', 'live']);
});

test('no relay reachable: CONNECTING, then NO RELAYS', () => {
  const r = rig({ relays: [{ kind: 'refuse' }, { kind: 'refuse' }], until: { status: 'no-relays' } });
  assert.equal(r.reached, true, r.log);
  assert.deepEqual(r.statuses, ['connecting', 'no-relays']);
  assert.equal(r.health.relaysConnected, 0);
  assert.equal(r.health.relaysConfigured, 2);
});

test('a relay that takes the connection but never answers is retried, not waited on forever', () => {
  const r = rig({ relays: [{ kind: 'hang' }, { kind: 'ok' }], until: { status: 'live', relaysConnected: 1 },
                  settleMs: 2500 });
  assert.equal(r.reached, true, r.log);
  assert.ok(r.relayConns[0] >= 2, `the hung relay was tried again: ${r.relayConns[0]}`);
});

test('this Umbrel 20 min fast: CLOCK OFF, by how much', () => {
  const r = rig({ relays: [{ kind: 'ok', dateOffsetMs: -20 * MIN }, { kind: 'ok', dateOffsetMs: -20 * MIN }],
                  until: { status: 'clock' } });
  assert.equal(r.reached, true, r.log);
  assert.ok(Math.abs(r.health.clockSkewSec - 1200) <= 2, r.health.clockSkewSec);
});

test('this Umbrel 8 min slow, relays dating only their info page: CLOCK OFF', () => {
  const r = rig({ relays: [{ kind: 'ok', dateOffsetMs: 8 * MIN, upgradeDate: false }], until: { status: 'clock' } });
  assert.equal(r.reached, true, r.log);
  assert.ok(Math.abs(r.health.clockSkewSec + 480) <= 2, r.health.clockSkewSec);
});

// ── privacy ───────────────────────────────────────────────────────────────────
test('Privacy → Pulse network off: OFF, and no relay is even contacted', () => {
  const r = rig({ relays: [{ kind: 'ok' }], privacy: { pulse: false }, waitMs: 1500 });
  assert.equal(r.health.status, 'blocked');
  assert.equal(r.health.reason, 'privacy');
  assert.deepEqual(r.relayConns, [0]);
});

test('Complete Privacy: OFF, and no relay is even contacted', () => {
  const r = rig({ relays: [{ kind: 'ok' }], privateMode: true, waitMs: 1500 });
  assert.equal(r.health.status, 'blocked');
  assert.equal(r.health.reason, 'lockdown');
  assert.deepEqual(r.relayConns, [0]);
});

// ── Tor ───────────────────────────────────────────────────────────────────────
test('Tor that works: every relay through Tor, and it stays on Tor', () => {
  const r = rig({ relays: [{ kind: 'ok' }, { kind: 'ok' }], tor: 'ok', until: { status: 'live', relaysConnected: 2 },
                  settleMs: 2500 });                       // past the 1.5 s watchdog
  assert.equal(r.reached, true, r.log);
  assert.equal(r.relaysVia.tor, 2, JSON.stringify(r.relaysVia));
  assert.equal(r.relaysVia.direct, 0);
  assert.equal(r.torHealth.state, 'ready');
  assert.deepEqual(r.health.tor, { state: 'ready', error: null });
  assert.ok(!/no relay connected through it/.test(r.log));
});

test('Tor whose port answers but gets nowhere (the bug): direct after the watchdog, and it says why', () => {
  const r = rig({ relays: [{ kind: 'ok' }, { kind: 'ok' }], tor: 'fail', until: { status: 'live', relaysConnected: 2 },
                  waitMs: 8000 });
  assert.equal(r.reached, true, r.log);
  assert.ok(r.tor.connects >= 2, 'it did try every relay through Tor first');
  assert.equal(r.relaysVia.direct, 2);
  assert.deepEqual(r.health.tor, { state: 'fallback', error: 'no relay connected through Tor' });
  assert.deepEqual(r.statuses, ['connecting', 'live'], 'connecting while Tor gets its chance, never NO RELAYS');
});

test('Tor that takes the connection and never answers: the same', () => {
  const r = rig({ relays: [{ kind: 'ok' }], tor: 'hang', until: { status: 'live', relaysConnected: 1 }, waitMs: 8000 });
  assert.equal(r.reached, true, r.log);
  assert.equal(r.health.tor.state, 'fallback');
});

test('Tor port down at start: direct at once, as before', () => {
  const r = rig({ relays: [{ kind: 'ok' }], tor: 'down', until: { status: 'live', relaysConnected: 1 }, waitMs: 4000 });
  assert.equal(r.reached, true, r.log);
  assert.equal(r.health.tor.state, 'fallback');
  assert.equal(r.relaysVia.direct, 1);
});

test('after falling back, Tor is tried again but only taken once a relay answers through it (no flapping)', () => {
  const r = rig({ relays: [{ kind: 'ok' }, { kind: 'ok' }], tor: 'fail', timings: { torRecovery: 700 },
                  until: { status: 'live', relaysConnected: 2 }, settleMs: 3000, waitMs: 8000 });
  assert.equal(r.reached, true, r.log);
  assert.equal(r.torHealth.state, 'fallback');
  assert.equal(r.relaysVia.direct, 2, 'still direct: the recovery probe reached no relay through Tor');
  assert.ok(!/Tor recovered/.test(r.log), 'no switch back to a Tor that still gets nowhere');
  assert.deepEqual(r.statuses, ['connecting', 'live'], 'and the relays stayed up throughout');
});

// 3.9.21: a relay that keeps failing is retried less and less often (doubling
// from T.reconnect to T.reconnectMax), and logged once as it starts failing and
// once more at the slowest rate, not on every try. Gavin's Umbrel logged four
// relays failing through Tor every 30 s, all day.
test('a relay that keeps failing backs off, and its errors are logged twice, not every time', () => {
  const out = rig({ relays: [{ kind: 'hang' }, { kind: 'ok' }], tor: null, waitMs: 1, settleMs: 4000,
                    timings: { handshake: 100, reconnect: 100, reconnectMax: 800, steady: 60000 } });
  const tries = out.relayConns[0];
  // without the backoff: a try every 200 ms (100 ms handshake + 100 ms wait), about 20;
  // with it the waits run 100, 200, 400, 800, 800 ms ...: about 7
  assert.ok(tries >= 4 && tries <= 10, `tries at the failing relay: ${tries}`);
  const lines = out.log.split('\n').filter((l) => /Relay ws:\/\/127\.0\.0\.1:\d+ error/.test(l));
  assert.ok(lines.length >= 1 && lines.length <= 2, `error lines: ${lines.length}\n${lines.join('\n')}`);
  assert.ok(lines.length < 2 || /still failing; retrying every/.test(lines[1]), lines[1]);
  assert.equal(out.health.relaysConnected, 1, 'the working relay is still connected');
});
