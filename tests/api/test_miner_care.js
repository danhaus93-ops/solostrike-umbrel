// The part that looks after the miners (api/src/miner-care.js, 3.9.51): one that hangs is started
// again, and only when that is the thing to do; one that is too hot, slow or without its fan is told
// of. With a clock of its own, so a night passes in a moment.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { createMinerCare, cleanCare, mines, canRestart, isLan, limitsOf } = require(path.join(SRC, 'miner-care'));
const webhooks = require(path.join(SRC, 'webhooks'));

const MIN = 60e3, HOUR = 60 * MIN, ADDR = 'bc1qexampleexampleexampleexampleexample00';
const flush = () => new Promise((r) => setImmediate(r));

// A pool with its miners. Each sends a share every `each` ms until it hangs; `run(ms)` lets time pass.
function world({ names = ['bitaxe', 'nerd'], care = { restart: true, afterMin: 10 }, runtimeSec = 86400, limits, history, settle = true, from = 1e12, plug = null } = {}) {
  const w = { t: from, sent: [], restarts: [], woken: [], workers: {}, records: {}, cures: true, bootMs: 48e3, reach: true, pool: { stale: false, synced: true, runtimeSec }, care: cleanCare(care), cfg: limits || {}, plug: plug && { on: ['bitaxe'], read: true, cures: true, bootMs: 4 * MIN, seconds: 30, error: null, cuts: [], going: null, ...plug } };
  names.forEach((n, i) => {
    const name = `${ADDR}.${n}`;
    w.workers[name] = { name, ip: `192.168.1.${50 + i}`, lastSeen: w.t, diff: 1000, hashrate1h: 1.2e12, hashrate5m: 1.2e12, hangs: false, wakesAt: 0 };
    w.records[name] = { adapter: 'esp-miner', lastCheckedAt: 0, alignment: { status: 'esp-no-pools' }, live: { tempC: 60, fanRpm: 4000, fanPct: 50, hashrateReported: 1.2e12, frequencyMhz: 600, uptimeSec: 9e5, advanced: { stratumUser: name } } };
  });
  w.is = (n) => w.workers[`${ADDR}.${n}`]; w.says = (n) => w.records[`${ADDR}.${n}`].live; w.rec = (n) => w.records[`${ADDR}.${n}`];
  const now = () => w.t;
  // its smart plug (plugs/index.js), by this clock: the power is off for that long, and the promise is kept when it is back
  const on = (name) => !!w.plug && w.plug.on.includes(name.split('.')[1]);
  const power = { has: on, wasRead: () => w.plug.read, mates: (name) => (on(name) ? w.plug.on.map((n) => `${ADDR}.${n}`).filter((n) => n !== name) : []),
    cut: (name) => { if (w.plug.error) return Promise.resolve({ ok: false, error: w.plug.error }); w.plug.cuts.push({ name: name.split('.')[1], at: w.t }); return new Promise((done) => { w.plug.going = { until: w.t + w.plug.seconds * 1000, done }; }); } };
  w.miner = createMinerCare({ now, up: () => w.t - (w.set || 0), history, power,      // (up: a clock nobody can set)
    fire: (event, p) => w.sent.push({ event, ...p.workers[0], all: p.workers.length, at: w.t }),
    wake: async (name) => { w.woken.push({ name: name.split('.')[1], at: w.t }); w.records[name].live.standby = false; w.workers[name].wakesAt = w.t + 90e3; return { ok: true }; },
    restart: async (name, rec, tries) => { w.restarts.push({ name: name.split('.')[1], at: w.t, tries }); if (w.cures) w.workers[name].wakesAt = w.t + w.bootMs; return { ok: true }; },
    read: async (name) => (w.reach ? { ...w.records[name], lastCheckedAt: w.t } : { error: 'timeout', live: null, adapter: 'esp-miner' }) });
  w.alerts = webhooks.createWorkerAlerts({ now, quiet: w.miner.quiet, fire: (event, p) => w.sent.push({ event, name: p.workers[0].name, all: p.workers.length, at: w.t }) });
  w.run = async (ms, step = 10e3) => {
    for (const end = w.t + ms; w.t < end;) {
      w.t += step;
      if (w.plug && w.plug.going) {
        const on = w.plug.on.map((n) => w.is(n)), g = w.plug.going; for (const m of on) { m.dark = m.dark || !m.hangs; m.hangs = true; }
        if (w.t >= g.until) { w.plug.going = null; for (const m of on) { if (m.dark || w.plug.cures) m.wakesAt = w.t + w.plug.bootMs; m.dark = false; } g.done({ ok: true, seconds: w.plug.seconds, at: w.t }); await flush(); }
      }
      for (const m of Object.values(w.workers)) { if (m.wakesAt && w.t >= m.wakesAt) { m.hangs = false; m.lastSeen = m.wakesAt; m.wakesAt = 0; } if (!m.hangs) m.lastSeen = w.t; }
      if (w.t % MIN < step) for (const r of Object.values(w.records)) if (!r.error) r.lastCheckedAt = w.t;
      w.miner.check({ workers: w.workers, records: w.records, pool: w.pool, care: w.care, address: ADDR, limits: limitsOf(w.cfg) }); w.alerts(w.workers); await flush(); await flush();
    }
    return w;
  };
  w.told = (e) => w.sent.filter((x) => !e || x.event === e);
  return settle ? w.run(20 * MIN) : Promise.resolve(w);
}

test('a miner that hangs is started again after ten minutes, and that is one message, not three', async () => {
  const w = await world(); w.is('bitaxe').hangs = true; const from = w.t;
  await w.run(9 * MIN); assert.equal(w.restarts.length, 0, 'not before its time');
  await w.run(6 * MIN); assert.deepEqual(w.restarts.map((r) => r.name), ['bitaxe']);
  assert.ok(w.restarts[0].at - from >= 10 * MIN - 10e3 && w.restarts[0].at - from <= 10 * MIN + 20e3, 'ten minutes');
  assert.equal(w.sent.length, 1); const [m] = w.sent; assert.equal(m.event, 'miner_restart'); assert.ok(!m.stuck); assert.ok(m.tookMs >= 48e3 && m.tookMs <= 50e3, m.tookMs); assert.equal(m.hashrate, 1.2e12); assert.equal(Math.round(m.sinceMs / MIN), 10);
  await w.run(2 * HOUR); assert.equal(w.sent.length, 1, 'and nothing after it'); assert.equal(w.restarts.length, 1);
  const seen = w.miner.view(); assert.deepEqual(seen.doing, {}); assert.equal(seen.past.length, 1); assert.equal(seen.past[0].ok, true); assert.equal(seen.past[0].tookMs, m.tookMs);
});

test('three tries, then it says that somebody has to look, once; back by itself is told as ever', async () => {
  const w = await world(); w.cures = false; w.is('bitaxe').hangs = true; await w.run(5 * HOUR);
  assert.equal(w.restarts.length, 3); assert.ok(w.restarts[1].at - w.restarts[0].at >= 10 * MIN && w.restarts[2].at - w.restarts[1].at >= 10 * MIN);
  assert.deepEqual(w.told().map((x) => [x.event, !!x.stuck, x.tries]), [['miner_restart', true, 3]]);
  assert.equal(w.miner.view().doing[`${ADDR}.bitaxe`].phase, 'stuck');
  w.is('bitaxe').hangs = false; await w.run(5 * MIN); assert.deepEqual(w.told().map((x) => x.event), ['miner_restart', 'worker_online']); assert.deepEqual(w.miner.view().doing, {});
});

test('it helps at the second try, and says so', async () => {
  const w = await world(); w.cures = false; w.is('bitaxe').hangs = true; await w.run(15 * MIN); w.cures = true; await w.run(20 * MIN);
  assert.equal(w.restarts.length, 2); assert.deepEqual(w.told().map((x) => [x.event, !!x.stuck, x.tries]), [['miner_restart', false, 2]]); assert.deepEqual(w.miner.view().past.map((h) => h.ok), [false, true]);
});

test('switched off, nothing is restarted: the alert of before', async () => {
  const w = await world({ care: { restart: false } }); w.is('bitaxe').hangs = true; await w.run(HOUR);
  assert.equal(w.restarts.length, 0); assert.deepEqual(w.told().map((x) => x.event), ['worker_offline']);
});

const LEFT = {
  'it mines for another pool': (w) => { w.says('bitaxe').advanced.stratumUser = 'someoneelse.rig'; },
  'it was given a new name': (w) => { w.says('bitaxe').advanced.stratumUser = `${ADDR}.kitchen`; },
  'it went over to its second pool': (w) => { w.says('bitaxe').onFallback = true; },
  'another worker at its address still sends shares': (w) => { w.is('nerd').ip = w.is('bitaxe').ip; },
  'it stands by': (w) => { w.says('bitaxe').standby = true; },
  'it can not be reached': (w) => { w.reach = false; },
  'it does not say for whom it is hashing': (w) => { delete w.says('bitaxe').advanced.stratumUser; w.rec('bitaxe').alignment = { status: 'unverifiable' }; },
  'its pool list has ours second': (w) => { delete w.says('bitaxe').advanced.stratumUser; w.rec('bitaxe').adapter = 'cgminer'; w.says('bitaxe').model = 'Avalon Q'; w.rec('bitaxe').alignment = { status: 'backup' }; },
};
for (const [why, set] of Object.entries(LEFT)) test(`left alone, and told as offline: ${why}`, async () => {
  const w = await world(); set(w); w.is('bitaxe').hangs = true; await w.run(HOUR);
  assert.equal(w.restarts.length, 0); assert.deepEqual(w.told().map((x) => [x.event, x.name]), [['worker_offline', 'bitaxe']]);
});

test('one that switched itself off because it was too hot is not started again: that is told in place of offline', async () => {
  const w = await world(); w.says('bitaxe').overheatMode = true; w.is('bitaxe').hangs = true; await w.run(HOUR);
  assert.equal(w.restarts.length, 0); assert.deepEqual(w.told().map((x) => [x.event, !!x.overheated]), [['miner_hot', true]]);
});

test('not an address outside the home, not a kind it can not restart', async () => {
  for (const set of [(w) => { w.is('bitaxe').ip = '88.12.4.9'; }, (w) => { w.rec('bitaxe').adapter = 'cgminer'; w.says('bitaxe').model = 'Antminer S19 XP'; }, (w) => { w.rec('bitaxe').adapter = null; }]) {
    const w = await world(); set(w); w.is('bitaxe').hangs = true; await w.run(HOUR); assert.equal(w.restarts.length, 0); assert.deepEqual(w.told().map((x) => x.event), ['worker_offline']);
  }
  const w = await world(); w.rec('bitaxe').adapter = 'cgminer'; Object.assign(w.says('bitaxe'), { model: 'Avalon Nano 3S', hashrateReported: 0, standby: false }); w.rec('bitaxe').alignment = { status: 'unverifiable' }; delete w.says('bitaxe').advanced.stratumUser;
  w.is('bitaxe').hangs = true; await w.run(15 * MIN); assert.equal(w.restarts.length, 1, 'an Avalon that does nothing at all is');
  for (const [ip, home] of [['192.168.50.41', 1], ['10.0.0.4', 1], ['172.20.1.1', 1], ['::ffff:192.168.1.5', 1], ['172.32.0.1', 0], ['8.8.8.8', 0], ['100.72.1.1', 1], ['100.128.1.1', 0], ['', 0], [null, 0],
    // 3.9.66: a name on the internet that begins like an address at home is not one (GitHub's code scan, its finding 32)
    ['10.example.com', 0], ['192.168.1.5.example.com', 0], ['192.168.1.5:80', 0], ['192.168.1', 0], ['fe80::1', 1], ['fd12:3456::1', 1], ['2001:db8::1', 0]]) assert.equal(isLan(ip), !!home, String(ip));
});

test('all of them at once is the pool or the network, never the miners', async () => {
  const w = await world({ names: ['a', 'b', 'c'] }); for (const n of ['a', 'b', 'c']) w.is(n).hangs = true; await w.run(HOUR); assert.equal(w.restarts.length, 0);
  const one = await world({ names: ['a'] }); one.is('a').hangs = true; await one.run(15 * MIN); assert.equal(one.restarts.length, 1, 'a miner that is the only one is still looked after');
});

test('nothing while the pool or the node is not well, or has only just started', async () => {
  for (const pool of [{ stale: true, synced: true, runtimeSec: 1e5 }, { stale: false, synced: false, runtimeSec: 1e5 }, { stale: false, synced: true, runtimeSec: 300 }]) {
    const w = await world(); w.pool = pool; w.is('bitaxe').hangs = true; await w.run(HOUR); assert.equal(w.restarts.length, 0, JSON.stringify(pool));
  }
  const w = await world({ settle: false }); w.is('bitaxe').hangs = true; await w.run(14 * MIN); assert.equal(w.restarts.length, 0, 'this app has just started'); await w.run(5 * MIN); assert.equal(w.restarts.length, 1);
});

// 3.9.71: after a power cut a Raspberry Pi's clock is behind until it has asked the internet for the time. When it is set, the
// last share of every miner is suddenly an hour old, and the first one to be heard again left the others looking as if they hung
test('the clock is set forward: nobody hung, and after a quarter of an hour it looks again', async () => {
  const w = await world({ plug: {} }); w.is('nerd').hangs = true;      // (the slower one: its next share is two minutes away)
  w.t += HOUR; w.set = HOUR;
  await w.run(2 * MIN); w.is('nerd').hangs = false; await w.run(2 * MIN); assert.deepEqual([w.restarts, w.plug.cuts], [[], []]);
  w.is('nerd').hangs = true; await w.run(12 * MIN + 30e3); assert.equal(w.restarts.length, 1, 'one that hangs after that is started again as ever');
});

test('hands off for a while when its owner is at it', async () => {
  const w = await world(); w.is('bitaxe').hangs = true; await w.run(8 * MIN); w.miner.hands(`${ADDR}.bitaxe`); await w.run(10 * MIN); assert.equal(w.restarts.length, 0); await w.run(8 * MIN); assert.equal(w.restarts.length, 1);
});

test('its owner touches it while it is being asked: then it is not started again', async () => {
  const w = await world(); const name = `${ADDR}.bitaxe`, ask = []; w.is('bitaxe').hangs = true;
  const slow = createMinerCare({ now: () => w.t, restart: async (n) => { w.restarts.push({ name: n.split('.')[1], at: w.t }); return { ok: true }; }, read: () => new Promise((done) => ask.push(() => done({ ...w.records[name], lastCheckedAt: w.t }))) });
  const look = (care = w.care) => slow.check({ workers: w.workers, records: w.records, pool: w.pool, care, address: ADDR, limits: limitsOf({}) });
  const pass = async (ms) => { for (const end = w.t + ms; w.t < end;) { w.t += 10e3; w.is('nerd').lastSeen = w.t; look(); await flush(); } };
  await pass(16 * MIN); assert.equal(ask.length, 1, 'it asks the miner first'); slow.hands(name); ask.pop()(); await flush(); await flush();
  assert.equal(w.restarts.length, 0, 'he was at it himself'); assert.deepEqual(slow.view().doing, {});
  await pass(16 * MIN); assert.equal(ask.length, 1); look({ restart: false, afterMin: 10 }); ask.pop()(); await flush(); await flush(); assert.equal(w.restarts.length, 0, 'switched off meanwhile');
  await pass(MIN); assert.equal(ask.length, 1); ask.pop()(); await flush(); await flush(); assert.equal(w.restarts.length, 1, 'nobody touched it this time');
});

// ── its smart plug (3.9.64) ──────────────────────────────────────────────────
const PLUG = { restart: true, afterMin: 10, power: true };
const antminer = (w, name) => Object.assign(w.rec(name), { adapter: 'cgminer', alignment: { status: 'aligned', activePoolUser: `${ADDR}.${name}` }, live: { model: 'Antminer S19 XP', tempC: 60, hashrateReported: 0 } });

test('three restarts do not help, then its power is cut, and it is back: one message', async () => {
  const w = await world({ care: PLUG, plug: {} }); w.cures = false; w.is('bitaxe').hangs = true; await w.run(3 * HOUR);
  assert.equal(w.restarts.length, 3); assert.equal(w.plug.cuts.length, 1); assert.ok(w.plug.cuts[0].at - w.restarts[2].at >= 10 * MIN, 'the third had its ten minutes');
  assert.deepEqual(w.told().map((x) => [x.event, !!x.stuck, x.tries, x.cuts, x.seconds]), [['miner_restart', false, 3, 1, 30]]); const [m] = w.told(); assert.ok(m.tookMs >= 4 * MIN && m.tookMs <= 4 * MIN + 20e3, m.tookMs);
  assert.deepEqual(w.miner.view().past.map((h) => [h.ok, h.how]), [[false, undefined], [false, undefined], [false, undefined], [true, 'power']]); assert.deepEqual(w.miner.view().doing, {});
});

test('an Antminer can not be restarted from here: its power is cut at once', async () => {
  const w = await world({ care: PLUG, plug: {} }); antminer(w, 'bitaxe'); w.is('bitaxe').hangs = true; await w.run(10 * MIN + 10e3);
  assert.equal(w.miner.view().doing[`${ADDR}.bitaxe`].phase, 'power', 'and the dashboard says so while it is off'); await w.run(HOUR);
  assert.deepEqual([w.restarts.length, w.plug.cuts.length], [0, 1]); assert.deepEqual(w.told().map((x) => [x.event, !!x.stuck, x.tries, x.cuts]), [['miner_restart', false, 0, 1]]);
});

// 3.9.67. Gavin's S19 XP: "restart it through its own web page first, and only cut the power if that doesn't help" (its firmware: TNA-OS)
const tna = (w, name, more) => { antminer(w, name); Object.assign(w.says(name), { httpTunable: true, standby: false, autoPowerOn: true, uptimeSec: 9e5, ...more }); };
test('an Antminer with TNA-OS: its program is started again, then all of it, and only then its power is cut', async () => {
  const w = await world({ care: PLUG, plug: {} }); tna(w, 'bitaxe'); w.is('bitaxe').hangs = true; await w.run(2 * HOUR);
  assert.deepEqual([w.restarts.map((r) => r.tries), w.plug.cuts.length], [[0], 0]); assert.deepEqual(w.told().map((x) => [x.event, !!x.stuck, x.tries, x.cuts]), [['miner_restart', false, 1, undefined]]);
  const v = await world({ care: PLUG, plug: {} }); tna(v, 'bitaxe'); v.cures = false; v.is('bitaxe').hangs = true; const from = v.t; await v.run(3 * HOUR);
  assert.deepEqual([v.restarts.map((r) => r.tries), v.plug.cuts.length], [[0, 1], 1]); assert.ok(v.plug.cuts[0].at - from < 31 * MIN, 'half an hour, not longer'); assert.deepEqual(v.told().map((x) => [x.event, !!x.stuck, x.tries, x.cuts]), [['miner_restart', false, 2, 1]]); assert.deepEqual(v.woken, []);
  const n = await world({ care: { restart: true } }); tna(n, 'bitaxe'); n.cures = false; n.is('bitaxe').hangs = true; await n.run(3 * HOUR); assert.deepEqual(n.restarts.map((r) => r.tries), [0, 1, 2], 'without a plug'); assert.equal(n.told()[0].stuck, true);
  assert.deepEqual([{ adapter: 'cgminer', live: { model: 'Antminer S19 XP' } }, { adapter: 'cgminer', live: { model: 'Antminer S19 XP', httpTunable: true } }, { adapter: 'cgminer', live: null }, { adapter: 'cgminer', live: { model: 'Avalon Q' } }, { adapter: 'esp-miner' }, null].map(canRestart), [false, true, false, true, true, false]);
});
test('one that starts without power for its boards gets it, when that was done from here, and nobody else', async () => {
  // it is set not to mine after a start: a cure that would have left it idle
  const w = await world({ care: PLUG, plug: {} }); tna(w, 'bitaxe', { autoPowerOn: false }); w.cures = false; w.is('bitaxe').hangs = true; await w.run(11 * MIN); assert.equal(w.restarts.length, 1); w.says('bitaxe').standby = true; await w.run(2 * MIN);
  assert.deepEqual(w.woken.map((x) => x.name), ['bitaxe']); await w.run(HOUR); assert.deepEqual([w.woken.length, w.restarts.length, w.plug.cuts.length], [1, 1, 0]); assert.deepEqual(w.told().map((x) => [x.event, !!x.stuck, x.tries]), [['miner_restart', false, 1]]);
  // its owner has switched it off, before or without anything done here; and one that would start by itself, but got too hot
  const o = await world({ care: PLUG, plug: {} }); tna(o, 'bitaxe', { autoPowerOn: false, standby: true }); o.is('bitaxe').hangs = true; await o.run(HOUR); assert.deepEqual([o.woken.length, o.restarts.length, o.plug.cuts.length], [0, 0, 0]);
  const h = await world({ care: PLUG, plug: {} }); tna(h, 'bitaxe'); h.cures = false; h.is('bitaxe').hangs = true; await h.run(11 * MIN); h.says('bitaxe').standby = true; await h.run(2 * HOUR); assert.deepEqual([h.woken.length, h.restarts.length, h.plug.cuts.length], [0, 1, 0]);
  // two on one plug: the other one goes off with it. It is switched on again, unless it stood by before
  for (const resting of [false, true]) {
    const t = await world({ care: PLUG, names: ['bitaxe', 'nerd', 'nano'], plug: { on: ['bitaxe', 'nerd'] } }); antminer(t, 'bitaxe'); tna(t, 'nerd', { autoPowerOn: false, standby: resting }); t.is('nerd').hangs = resting; t.is('bitaxe').hangs = true; await t.run(10 * MIN + 10e3); assert.equal(t.plug.cuts.length, 1);
    t.plug.bootMs = 20 * MIN; t.is('nerd').wakesAt = 0; await t.run(MIN); t.is('nerd').hangs = true; t.is('nerd').wakesAt = 0; t.says('nerd').standby = true; await t.run(3 * MIN); assert.deepEqual(t.woken.map((x) => x.name), resting ? [] : ['nerd'], String(resting));
  }
  // by hand, from the page of the plugs: the same
  const p = await world({ care: PLUG, plug: {} }); tna(p, 'bitaxe', { autoPowerOn: false }); p.is('bitaxe').hangs = true; p.miner.hands(`${ADDR}.bitaxe`, true); p.says('bitaxe').standby = true; await p.run(2 * MIN); assert.equal(p.woken.length, 1); const q = await world({ care: PLUG, plug: {} }); tna(q, 'bitaxe', { autoPowerOn: false }); q.is('bitaxe').hangs = true; q.miner.hands(`${ADDR}.bitaxe`); q.says('bitaxe').standby = true; await q.run(HOUR); assert.equal(q.woken.length, 0);
});

test('it does not answer any more: its power is cut. One that never let itself be read is left alone', async () => {
  for (const read of [true, false]) { const w = await world({ care: PLUG, plug: { read } }); w.reach = false; w.is('bitaxe').hangs = true; await w.run(30 * MIN); assert.deepEqual([w.restarts.length, w.plug.cuts.length], [0, read ? 1 : 0], String(read)); if (!read) assert.deepEqual(w.told().map((x) => x.event), ['worker_offline'], 'the alert of before'); }
});

test('twice at most, a quarter of an hour apart, then it says that somebody has to look', async () => {
  const w = await world({ care: PLUG, plug: { cures: false } }); antminer(w, 'bitaxe'); w.is('bitaxe').hangs = true; await w.run(5 * HOUR);
  assert.equal(w.plug.cuts.length, 2); assert.ok(w.plug.cuts[1].at - w.plug.cuts[0].at >= 15 * MIN + 30e3); assert.deepEqual(w.told().map((x) => [x.event, !!x.stuck, x.tries, x.cuts]), [['miner_restart', true, 0, 2]]);
  assert.equal(w.miner.view().doing[`${ADDR}.bitaxe`].phase, 'stuck'); w.is('bitaxe').hangs = false; await w.run(20 * MIN); assert.deepEqual(w.miner.view().doing, {});
  // hanging again and again: four times a day are enough
  w.plug.cures = true; for (let i = 0; i < 5; i++) { w.is('bitaxe').hangs = true; await w.run(40 * MIN); } assert.equal(w.plug.cuts.length, 4);
});

test('a slow miner gets longer after it as well: five times as long as its next share should take', async () => {
  const w = await world({ care: PLUG, plug: { cures: false } }); antminer(w, 'bitaxe'); Object.assign(w.is('bitaxe'), { hashrate1h: 1e9, hashrate5m: 1e9, diff: 60 }); w.is('bitaxe').hangs = true; await w.run(12 * HOUR); const each = 60 * 4294967296 / 1e9 * 1000;
  assert.ok(w.plug.cuts.length === 2 && w.plug.cuts[1].at - w.plug.cuts[0].at >= 5 * each, String((w.plug.cuts[1].at - w.plug.cuts[0].at) / MIN));
});

test('its power is not cut either when that is not the thing to do', async () => {
  const ways = { 'mines elsewhere': (w) => { w.rec('bitaxe').alignment = { status: 'misaligned' }; }, 'mines under another name': (w) => { w.rec('bitaxe').alignment.activePoolUser = `${ADDR}.other`; }, 'stands by': (w) => { w.says('bitaxe').standby = true; }, 'got too hot': (w) => { w.says('bitaxe').overheatMode = true; }, 'hashes, for whom it does not say': (w) => { w.rec('bitaxe').alignment = { status: 'unknown' }; w.says('bitaxe').hashrateReported = 3e13; },
    'its plug is switched off': (w) => { w.plug.error = 'off'; }, 'the pool is not synced': (w) => { w.pool.synced = false; }, 'all of them at once': (w) => { w.is('nerd').hangs = true; }, 'its owner is at it': (w) => { w.miner.hands(`${ADDR}.bitaxe`); } };
  for (const [why, set] of Object.entries(ways)) { const w = await world({ care: PLUG, plug: {} }); antminer(w, 'bitaxe'); set(w); w.is('bitaxe').hangs = true; await w.run(why === 'its owner is at it' ? 14 * MIN : HOUR); assert.equal(w.plug.cuts.length, 0, why); assert.ok(!w.told('miner_restart').length, why); }
});

test('its plug does not answer: that is told. One that stays off is told of by the plugs themselves', async () => {
  const w = await world({ care: PLUG, plug: { error: 'silent' } }); antminer(w, 'bitaxe'); w.is('bitaxe').hangs = true; await w.run(2 * HOUR); assert.deepEqual(w.told().map((x) => [x.event, x.stuck, x.plug, x.cuts]), [['miner_restart', true, 'silent', 0]]);
  const v = await world({ care: PLUG, plug: { error: 'stays off' } }); antminer(v, 'bitaxe'); v.is('bitaxe').hangs = true; await v.run(2 * HOUR); assert.deepEqual(v.told(), []);
});

test('switched off in Settings, a plug does nothing: three restarts, as before', async () => {
  const w = await world({ care: { restart: true, power: false }, plug: {} }); w.cures = false; w.is('bitaxe').hangs = true; await w.run(3 * HOUR); assert.deepEqual([w.restarts.length, w.plug.cuts.length], [3, 0]); assert.deepEqual(w.told().map((x) => [x.stuck, x.tries]), [[true, 3]]);
  const v = await world({ care: { restart: false, power: true }, plug: {} }); v.is('bitaxe').hangs = true; await v.run(HOUR); assert.deepEqual([v.restarts.length, v.plug.cuts.length], [0, 0], 'and nothing at all without the first switch');
});

test('several on one plug: the others go off with it, and are not taken for hanging', async () => {
  const w = await world({ names: ['bitaxe', 'nerd', 'nano'], care: PLUG, plug: { on: ['bitaxe', 'nerd'] } }); antminer(w, 'bitaxe'); w.is('bitaxe').hangs = true; await w.run(2 * HOUR);
  assert.deepEqual([w.restarts.length, w.plug.cuts.length], [0, 1]); assert.deepEqual(w.told().map((x) => [x.event, x.name.split('.').pop()]), [['miner_restart', 'bitaxe']]);
});

test('a restart this app did not see the end of: back by its shares, and never "restarting" for a week', async () => {
  const w = await world(); w.bootMs = 3 * MIN; w.is('bitaxe').hangs = true; await w.run(11 * MIN); assert.equal(w.restarts.length, 1); assert.equal(w.miner.history()[0].ok, null);
  const kept = JSON.parse(JSON.stringify(w.miner.history()));      // the app is updated just now
  const n = await world({ history: kept, settle: false, from: kept[0].at + MIN }); n.is('bitaxe').hangs = true; n.is('bitaxe').lastSeen = kept[0].at - 11 * MIN; await n.run(MIN);
  assert.deepEqual(n.miner.view().past, [], 'nothing is said of it while nobody knows'); assert.equal(n.miner.history().length, 1, 'but it counts');
  n.is('bitaxe').hangs = false; const before = n.miner.changed; await n.run(MIN); assert.deepEqual(n.miner.view().past.map((h) => [h.ok, h.tookMs]), [[true, null]]); assert.ok(n.miner.changed > before, 'and it is written down');
  const o = await world(); o.bootMs = 3 * MIN; o.is('bitaxe').hangs = true; await o.run(11 * MIN); assert.equal(o.miner.view().past[0].ok, null, 'under way');
  o.care = cleanCare({ restart: false }); await o.run(MIN); assert.deepEqual(o.miner.view().past, []); await o.run(5 * MIN); assert.equal(o.miner.view().past[0].ok, true);
});

test('a slow miner is given the time it needs, and one long gone is left', async () => {
  const w = await world(); Object.assign(w.is('bitaxe'), { hashrate1h: 1e9, diff: 50 }); w.is('bitaxe').hangs = true;      // a share every 215 s: five of them are 18 minutes
  await w.run(17 * MIN); assert.equal(w.restarts.length, 0); await w.run(4 * MIN); assert.equal(w.restarts.length, 1);
  const g = await world({ care: { restart: false } }); g.is('bitaxe').hangs = true; await g.run(7 * HOUR, MIN); g.care = cleanCare({ restart: true }); await g.run(HOUR); assert.equal(g.restarts.length, 0, 'seven hours silent when it was switched on');
});

test('at most six a day for one miner, then it asks for help', async () => {
  const w = await world(); for (let i = 0; i < 9; i++) { w.is('bitaxe').hangs = true; await w.run(40 * MIN); }
  assert.equal(w.restarts.length, 6); assert.equal(w.told('miner_restart').filter((x) => x.stuck).length, 1);
});

test('what was done is kept over a restart of the app', async () => {
  const w = await world(); w.is('bitaxe').hangs = true; await w.run(20 * MIN); const kept = JSON.parse(JSON.stringify(w.miner.history()));
  const n = await world({ history: kept }); assert.equal(n.miner.view().past.length, 1); assert.deepEqual((await world({ history: 'nonsense' })).miner.view().past, []);
});

// 3.9.68, kai-theorangewizard on r/BitAxe: "A rolling 7 day count would separate a miner that keeps hanging from one bad day months ago."
test('how often each miner hung within seven days: hangs are counted, not tries', async () => {
  const w = await world({ care: PLUG, plug: { cures: false, on: ['bitaxe'] } }), DAY = 24 * HOUR, of = (n) => w.miner.view().hangs[`${ADDR}.${n}`];
  assert.deepEqual(w.miner.view().hangs, {}, 'none yet');
  const first = w.t; w.cures = false; w.is('bitaxe').hangs = true; await w.run(3 * HOUR); assert.deepEqual([w.restarts.length, w.plug.cuts.length], [3, 2], 'one hang, five tries');
  assert.equal(of('bitaxe').n, 1); assert.equal(of('bitaxe').last, w.miner.view().past.at(-1).at, 'and when something was last done about it');
  w.is('bitaxe').hangs = false; w.cures = true; await w.run(2 * DAY, MIN); assert.equal(of('bitaxe').n, 1);
  w.is('bitaxe').hangs = true; await w.run(HOUR); w.is('nerd').hangs = true; await w.run(HOUR); assert.deepEqual([of('bitaxe').n, of('nerd').n], [2, 1], 'each on its own');
  await w.run(DAY, MIN); w.is('bitaxe').hangs = true; await w.run(HOUR); assert.equal(of('bitaxe').n, 3);
  assert.deepEqual(w.told('miner_restart').filter((x) => x.name.endsWith('bitaxe')).map((x) => [!!x.stuck, x.week]), [[true, 1], [false, 2], [false, 3]], 'and the message knows it');
  await w.run(first + 7 * DAY + 4 * HOUR - w.t, MIN); assert.equal(of('bitaxe').n, 2, 'the first one is more than seven days ago');
  await w.run(8 * DAY, MIN); assert.deepEqual([w.miner.view().hangs, w.miner.view().past], [{}, []]);
});

test('the same with what an earlier version wrote down, and under a new name', async () => {
  const at = 1e12, name = `${ADDR}.bitaxe`, tries = (since, ...list) => list.map(([min, how]) => ({ name, at: at - since + min * MIN + (how ? 45e3 : 0), silentMs: min * MIN, ok: false, ...(how ? { how } : null) }));
  const w = await world({ history: [...tries(50 * HOUR, [10], [20], [30], [40, 'power'], [56, 'power']), ...tries(20 * HOUR, [10])] }), of = (n) => w.miner.view().hangs[`${ADDR}.${n}`];
  assert.deepEqual(of('bitaxe'), { n: 2, last: at - 20 * HOUR + 10 * MIN }); const before = w.miner.changed;
  w.miner.renamed(name, `${ADDR}.nerd`); assert.deepEqual([of('bitaxe'), of('nerd').n, w.miner.changed > before], [undefined, 2, true]); w.miner.renamed('nobody', 'else'); assert.equal(of('nerd').n, 2);
});

test('too hot: told after two readings, once, with its limit; and once more when it has cooled down', async () => {
  const w = await world(); w.says('nerd').tempC = 84; await w.run(60e3 + 5e3); assert.equal(w.sent.length, 0, 'one reading may be wrong'); await w.run(HOUR);
  assert.deepEqual(w.told().map((x) => [x.event, x.tempC, x.limitC, x.fanPct, x.hashrate]), [['miner_hot', 84, 80, 50, 1.2e12]]);
  w.says('nerd').tempC = 77; await w.run(10 * MIN); assert.equal(w.sent.length, 1, 'not yet cool'); w.says('nerd').tempC = 70; await w.run(5 * MIN); assert.deepEqual(w.told().map((x) => [x.event, !!x.cooled, x.tempC]).at(-1), ['miner_hot', true, 70]); assert.equal(w.sent.length, 2);
  for (let i = 0; i < 6; i++) { w.says('nerd').tempC = i % 2 ? 70 : 84; await w.run(4 * MIN); } assert.ok(w.told('miner_hot').filter((x) => !x.cooled).length <= 2, 'going up and down all the time is not told all the time');
});

test('each miner has its own limit, else everybody\'s, else 80', async () => {
  const L = limitsOf({ tempLimits: { amber: 60, red: 68 }, tempOverrides: { q: { amber: 85, red: 95 } } }); assert.deepEqual([L.of('q'), L.of('x'), limitsOf({}).of('x')], [95, 68, 80]);
  const w = await world({ limits: { tempLimits: { red: 58 }, tempOverrides: { [`${ADDR}.nerd`]: { red: 90 } } } }); await w.run(5 * MIN); assert.deepEqual([...new Set(w.told('miner_hot').map((x) => x.name.split('.')[1]))], ['bitaxe']);
});

test('several at once are one message', async () => {
  const w = await world({ names: ['a', 'b', 'c'] }); for (const n of ['a', 'b', 'c']) w.says(n).tempC = 90; await w.run(5 * MIN); assert.equal(w.sent.length, 1); assert.equal(w.sent[0].all, 3);
});

test('half of what it usually does: told once, after it has learnt what that is, and learnt again at another speed', async () => {
  const w = await world(); await w.run(2 * HOUR); w.says('nerd').hashrateReported = 0.5e12; await w.run(30 * MIN);
  const [m] = w.told(); assert.equal(m.event, 'miner_half'); assert.ok(Math.abs(m.usual - 1.2e12) < 1e10); assert.ok(m.hashrate < 0.61e12); assert.equal(w.sent.length, 1);
  await w.run(5 * HOUR); assert.equal(w.sent.length, 1); w.says('nerd').hashrateReported = 1.2e12; await w.run(HOUR); w.says('nerd').hashrateReported = 0.5e12; await w.run(HOUR); assert.equal(w.sent.length, 2, 'it had recovered in between');
  await w.run(26 * HOUR, 20e3); w.says('nerd').hashrateReported = 0.2e12; await w.run(2 * HOUR); assert.equal(w.sent.length, 3, 'a day of it is what is usual now, and half of that is news again'); assert.ok(Math.abs(w.sent[2].usual - 0.5e12) < 1e10);
  const s = await world(); await s.run(2 * HOUR); Object.assign(s.says('nerd'), { hashrateReported: 0.5e12, frequencyMhz: 300 }); await s.run(5 * HOUR); assert.equal(s.sent.length, 0, 'its owner turned it down');
  const n = await world(); n.says('nerd').hashrateReported = 0.4e12; await n.run(20 * MIN); assert.equal(n.sent.length, 0, 'nothing is known of it yet');
});

test('a fan that stops is told of; one that was never there, or a miner that rests, is not', async () => {
  const w = await world(); w.says('nerd').fanRpm = 0; await w.run(HOUR); assert.deepEqual(w.told().map((x) => [x.event, x.tempC]), [['miner_fan', 60]]);
  const n = await world({ settle: false }); n.says('nerd').fanRpm = 0; n.says('bitaxe').fanRpm = null; await n.run(HOUR); assert.equal(n.sent.length, 0);
  const r = await world(); Object.assign(r.says('nerd'), { fanRpm: 0, hashrateReported: 0 }); await r.run(HOUR); assert.equal(r.sent.length, 0);
  const c = await world(); Object.assign(c.says('nerd'), { fanRpm: 0, fanPct: 0 }); await c.run(HOUR); assert.equal(c.sent.length, 0, 'told to rest while the miner is cool');
});

test('readings of before the app started, and of a miner that has only just started, say nothing', async () => {
  const w = await world(); w.says('nerd').tempC = 95; w.says('nerd').uptimeSec = 60; await w.run(10 * MIN); assert.equal(w.sent.length, 0);
  const o = await world(); o.says('nerd').tempC = 95; const old = o.rec('nerd'); const run = o.run; Object.defineProperty(old, 'lastCheckedAt', { get: () => 5, set() {} }); await run(10 * MIN); assert.equal(o.sent.length, 0);
});

test('it is said that a miner runs again before its first share is here, and only when it does', async () => {
  const w = await world(); w.cures = false; w.is('bitaxe').hangs = true; await w.run(11 * MIN); assert.equal(w.restarts.length, 1); const doing = () => w.miner.view(w.workers).doing[`${ADDR}.bitaxe`];
  await w.run(2 * MIN); assert.deepEqual(doing(), { phase: 'waiting', tries: 1 }, 'its hours run on: it never started again'); Object.assign(w.says('bitaxe'), { uptimeSec: 70, hashrateReported: 0 }); await w.run(MIN); assert.equal(doing().hashing, undefined, 'awake, but not at work yet');
  w.says('bitaxe').hashrateReported = 1.1e12; await w.run(MIN); assert.deepEqual(doing(), { phase: 'waiting', tries: 1, hashing: true }); w.rec('bitaxe').error = 'timeout'; await w.run(MIN); assert.equal(doing().hashing, undefined); delete w.rec('bitaxe').error;
  Object.assign(w.is('bitaxe'), { hangs: false }); await w.run(20e3); assert.deepEqual(doing(), { phase: 'back', tries: 1 }, 'and then its share came');
});

test('whose shares it makes, as its page says', () => {
  const r = (user, al = {}, more = {}) => ({ live: { advanced: { stratumUser: user }, ...more }, alignment: al });
  assert.equal(mines(r(`${ADDR.toUpperCase()}.rig`), `${ADDR}.rig`, ADDR), 'ours'); assert.equal(mines(r(ADDR), ADDR, ADDR), 'ours'); assert.equal(mines(r(`${ADDR}.b`), `${ADDR}.rig`, ADDR), 'elsewhere');
  assert.equal(mines(r(null, { status: 'aligned', activePoolUser: `${ADDR}.rig` }), `${ADDR}.rig`, ADDR), 'ours'); assert.equal(mines(r(null, { status: 'aligned' }), `${ADDR}.rig`, ADDR), 'ours'); assert.equal(mines(r(null, { status: 'misaligned' }), `${ADDR}.rig`, ADDR), 'elsewhere');
  assert.equal(mines(r(null, { status: 'unverifiable' }), `${ADDR}.rig`, ADDR), 'unknown'); assert.equal(mines(r(`${ADDR}.rig`, {}, { onFallback: true }), `${ADDR}.rig`, ADDR), 'elsewhere');
});

test('what the dashboard may set', () => {
  assert.deepEqual(cleanCare(null), { restart: false, afterMin: 10, power: false }); assert.deepEqual(cleanCare({ restart: true }), { restart: true, afterMin: 10, power: false }); assert.deepEqual(cleanCare({ afterMin: 1 }, { restart: true, power: true }), { restart: true, afterMin: 5, power: true }); assert.equal(cleanCare({ power: true }).power, true); assert.equal(cleanCare({ power: 'yes' }, {}).power, false);
  assert.deepEqual(cleanCare({ restart: 'yes', afterMin: 9999 }, {}), { restart: false, afterMin: 240, power: false }); assert.deepEqual(cleanCare({ afterMin: null }, { restart: true, afterMin: 30 }), { restart: true, afterMin: 30, power: false });
});

test('that a miner was started again also goes to the webhooks set up for workers going offline', () => {
  assert.ok(webhooks.wants({ events: ['worker_offline'] }, 'miner_restart')); assert.ok(!webhooks.wants({ events: ['block_found'] }, 'miner_restart')); assert.ok(!webhooks.wants({ events: ['worker_offline'] }, 'miner_hot')); for (const e of ['miner_restart', 'miner_hot', 'miner_half', 'miner_fan']) assert.ok(webhooks.EVENTS.includes(e));
  const said = (e, p, lang = 'en') => JSON.parse(webhooks.buildRequest('https://discord.com/api/webhooks/1/x', e, p, { lang }).body).content;
  assert.equal(said('miner_restart', { workers: [{ name: 'bitaxe', sinceMs: 10 * MIN, tookMs: 48e3, hashrate: 1.2e12 }] }), '🔧 bitaxe sent no shares for 10 min. LoneStrike restarted it, and it was back after 48 seconds. Hashrate: 1.2 TH/s.');
  assert.equal(said('miner_restart', { workers: [{ name: 'bitaxe', sinceMs: 10 * MIN, tookMs: 200e3, hashrate: 0 }] }), '🔧 bitaxe sent no shares for 10 min. LoneStrike restarted it, and it was back after 3 min.');
  assert.equal(said('miner_restart', { workers: [{ name: 'S19XP', sinceMs: 12 * MIN, tookMs: 4 * MIN, tries: 0, cuts: 1, seconds: 30, hashrate: 3.3e13 }] }), '⚡ S19XP sent no shares for 12 min. LoneStrike cut its power for 30 seconds, and it was back after 4 min. Hashrate: 33 TH/s.');
  assert.equal(said('miner_restart', { workers: [{ name: 'S19XP', stuck: true, tries: 0, cuts: 2, sinceMs: 45 * MIN }] }), '🛠️ S19XP has sent no shares for 45 min. LoneStrike cut its power, and it is still silent. Please have a look at it.');
  assert.equal(said('miner_restart', { workers: [{ name: 'S19XP', stuck: true, tries: 3, cuts: 0, plug: 'silent', sinceMs: 45 * MIN }] }), '🛠️ S19XP has sent no shares for 45 min, and its plug does not answer. Please have a look at it.');
  // 3.9.68: from the third time in seven days on it says so
  const again = (more, lang) => said('miner_restart', { workers: [{ name: 'octaxe', sinceMs: 10 * MIN, tookMs: 48e3, hashrate: 0, ...more }] }, lang);
  assert.equal(again({ week: 3 }), '🔧 octaxe sent no shares for 10 min. LoneStrike restarted it, and it was back after 48 seconds. It has hung 3 times in 7 days.'); assert.ok(!again({ week: 2 }).includes('7 days'));
  assert.ok(again({ week: 4, cuts: 1, seconds: 10 }).endsWith('It has hung 4 times in 7 days.') && again({ week: 5, stuck: true, tries: 3 }).endsWith('Please have a look at it. It has hung 5 times in 7 days.') && again({ week: 3, stuck: true, cuts: 2 }).endsWith('3 times in 7 days.'));
  assert.ok(again({ week: 3 }, 'de').endsWith('Er hat sich in 7 Tagen 3-mal aufgehängt.'));
  assert.equal(said('miner_restart', { workers: [{ name: 'S19XP', plugOff: true, plug: 'Garage' }] }), '⚠️ LoneStrike switched the plug of S19XP off, and it does not come on again. Please switch it on by hand.');
  assert.equal(said('miner_hot', { workers: [{ name: 'a_b', tempC: 81, limitC: 80, fanPct: 100, hashrate: 4.6e12 }] }), '🔥 a\\_b is at 81 °C, your limit is 80 °C. Fan: 100%. Hashrate: 4.6 TH/s.');
  assert.equal(said('miner_hot', { workers: [{ name: 'a', tempC: 81, limitC: 80 }, { name: 'b', tempC: 90, limitC: 85, fanPct: 3 }] }).split('\n').length, 2);
});

test('the server keeps what is set in Settings over a restart, and a webhook can be told what to send', async () => {
  const cfg = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-care-')), put = (o) => fs.writeFileSync(path.join(cfg, 'config.json'), JSON.stringify(o));
  put({ privacy: { pulse: false, registry: false, fees: false, blocks: false, price: false, mapData: false }, minerPolling: false });
  const port = await new Promise((r) => { const t = net.createServer().listen(0, '127.0.0.1', () => { const n = t.address().port; t.close(() => r(n)); }); });
  const start = () => spawn(process.execPath, [path.join(SRC, 'server.js')], { stdio: 'ignore', env: { ...process.env, PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: cfg, CKPOOL_CONFIG_DIR: cfg, BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', NODE_ENV: 'production', APP_PASSWORD: 'app-password-1' } });
  let key = ''; const get = async (u) => (await fetch(`http://127.0.0.1:${port}${u}`, { headers: { 'x-api-key': key } })).json();
  const post = async (u, b) => { const r = await fetch(`http://127.0.0.1:${port}${u}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
  const up = async () => { for (let i = 0; i < 150; i++) { await new Promise((r) => setTimeout(r, 100)); try { await get('/api/health'); key = (await post('/api/auth/login', { password: 'app-password-1' })).key; return; } catch { /* not yet */ } } throw new Error('the API does not answer'); };
  const set = async () => { const s = await get('/api/state'); return [s.careSettings, s.tempLimits]; };
  let proc = start();
  try {
    await up();
    assert.deepEqual(await set(), [{ restart: false, afterMin: 10, power: false }, null], 'off until it is switched on, and no limits were told yet');
    const r = await post('/api/config', { care: { restart: true } }); assert.deepEqual([r.ok, r.careSettings], [true, { restart: true, afterMin: 10, power: false }]);
    await post('/api/config', { care: { afterMin: 30 } }); await post('/api/config', { tempLimits: { amber: 65, red: 72 } }); await post('/api/config', { currency: 'EUR' });
    const want = [{ restart: true, afterMin: 30, power: false }, { amber: 65, red: 72 }]; assert.deepEqual(await set(), want, 'one does not undo the other');
    await post('/api/config', { care: { restart: 'on', afterMin: 'soon' }, tempLimits: { amber: 'x', red: 60 } }); assert.deepEqual(await set(), want, 'nonsense changes nothing');
    await post('/api/config', { tempLimits: { amber: 200, red: 10 } }); assert.deepEqual((await set())[1], { amber: 115, red: 116 }); await post('/api/config', { tempLimits: want[1] });
    const { id } = await post('/api/webhooks', { op: 'add', name: 'mine', url: 'https://discord.com/api/webhooks/1/x', events: ['block_found'] }), hook = async () => (await get('/api/webhooks')).hooks[0];
    assert.equal((await post('/api/webhooks', { op: 'events', id, events: ['miner_hot', 'nonsense', 'block_found'] })).ok, true);
    assert.deepEqual([(await hook()).events, (await hook()).name, (await hook()).url], [['block_found', 'miner_hot'], 'mine', 'https://discord.com/api/webhooks/1/x']);
    assert.equal((await post('/api/webhooks', { op: 'events', id, events: ['nonsense'] })).status, 400); assert.equal((await post('/api/webhooks', { op: 'events', id: 'wh_none', events: ['miner_hot'] })).status, 404); assert.equal((await hook()).events.length, 2);
    proc.kill('SIGTERM'); await new Promise((d) => proc.once('exit', d)); proc = start(); await up();
    assert.deepEqual(await set(), want, 'after a restart'); assert.deepEqual((await hook()).events, ['block_found', 'miner_hot']);
  } finally { proc.kill('SIGKILL'); fs.rmSync(cfg, { recursive: true, force: true }); }
});
