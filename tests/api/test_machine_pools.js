'use strict';
// The pools of an Antminer with TNA-OS, set from the pool's own page (3.9.73, api/src/machine-pools.js). Nobody wrote down how each
// version wants them, so miners of every kind stand in for it here: one that takes them apart, one that takes links, one that says "ok"
// and does nothing, one that takes half of it, and one that doesn't come back.
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_machine_pools.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const P = require(path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src', 'machine-pools.js'));
const { INFO, KEY, USER } = require('./antminer_rig.js');
const BCH = '9bMxuZEoS6iXEP7pnZTTQd9ad4mwTULBhyGnBwpFgzLgJb5SWri', CASH = { host: '192.168.50.228', port: 33335, v2: true, key: BCH, user: 'qqexampleexampleexampleexampleexample000.S19XP', pass: 'x' };

// takes: 'apart' | 'link' | 'nothing' | 'half' | 'short' (names up to 50 letters); late: it shows them only after its restart
function miner({ takes = 'link', version = '0.8.1', late = false, alone = false, mute = false, noRestart = false, pools = INFO.stratum.pools, line = { stratumEnonceSubscribe: 0, fallbackStratumEnonceSubscribe: 0, stratum_keep: 0 } } = {}) {
  const m = { line: { ...line }, next: null, t: 1e12, sent: [], restarts: 0, run: pools.map((p) => ({ ...p })), saved: null, born: 1e12 - 4e7, back: 0 };
  const shown = (p) => { const url = p.protocol === 'v2' ? `sv2://${p.host}:${p.port}${p.key ? '/' + p.key : ''}` : `stratum+tcp://${p.host}:${p.port}`; return { url, host: url, port: p.port, protocol: p.protocol, user: p.user, pass: 'x', quota: p.quota, accepted: 0, status: 'alive' }; };
  const take = (l) => l.map((p) => {
    const link = P.linkOf(p.url), asLink = /:\/\//.test(p.url), o = { protocol: p.protocol, user: p.user, quota: p.quota };
    if (takes === 'half') return shown({ ...o, host: link.host, port: p.port }); if (takes === 'short') o.user = o.user.slice(0, 50);
    if (takes === 'link' && asLink) return shown({ ...o, host: link.host, port: link.port, key: link.key }); if (takes === 'link') return shown({ ...o, host: p.url, port: 3333 });
    return asLink && takes !== 'short' ? shown({ ...o, host: p.url, port: p.port, key: p.sv2Key }) : shown({ ...o, host: link.host, port: p.port, key: p.sv2Key });
  });
  const again = () => { m.restarts++; m.back = mute ? Infinity : m.t + 30e3; m.born = m.back; if (m.saved) { m.run = m.saved; m.saved = null; } if (m.next) { m.line = m.next; m.next = null; } };
  m.ask = async (ip, where, { method = 'GET', body } = {}) => {
    m.t += 1000; if (m.t < m.back) return { ok: false, error: 'ECONNREFUSED' };
    if (method === 'PATCH' && !body.pools) { m.sent.push(body); if (takes !== 'nothing') { const l = { ...m.line, ...body }; if (late) m.next = l; else m.line = l; } return { ok: true, json: { ok: true } }; }
    if (method === 'PATCH') { m.sent.push(body); if (takes !== 'nothing') { const l = take(body.pools); if (late) m.saved = l; else m.run = l; if (alone) again(); } return { ok: true, json: { ok: true } }; }
    return { ok: true, json: { ...m.line, version, uptimeSeconds: Math.floor((m.t - m.born) / 1000), stratum: { poolMode: 0, pools: m.run } } };
  };
  m.restart = async () => { m.t += 1000; if (noRestart) return { ok: false, unknown: true }; again(); return { ok: true, how: 'restart' }; };
  m.set = (v) => P.setPools('192.0.2.8', v, { ask: m.ask, restart: m.restart, wait: 1, now: () => m.t });
  m.has = () => P.poolsOf({ stratum: { pools: m.run } }).map((p) => [p.host, p.port, p.v2, p.key, p.user]);
  return m;
}
const OLD = [['192.168.50.228', 3336, true, KEY, USER], ['192.168.50.228', 3333, false, '', USER]], NEW = ['192.168.50.228', 33335, true, BCH, CASH.user];

test('a link, in every form somebody may paste', () => {
  for (const [t, want] of [
    [`stratum2+tcp://192.168.50.228:33335/${BCH}`, ['192.168.50.228', 33335, true, BCH]], [`sv2://umbrel.local:3336/${KEY}`, ['umbrel.local', 3336, true, KEY]], ['stratum+tcp://solo.ckpool.org:3333', ['solo.ckpool.org', 3333, false, '']],
    ['192.168.50.228:3333', ['192.168.50.228', 3333, null, '']], [' umbrel.local ', ['umbrel.local', 0, null, '']], [`10.0.0.5:3336/${KEY}/`, ['10.0.0.5', 3336, true, KEY]], ['stratum+tcp://[fd00::5]:3333', ['[fd00::5]', 3333, false, '']],
  ]) { const l = P.linkOf(t); assert.deepEqual([l.host, l.port, l.v2, l.key], want, t); }
  for (const t of ['', null, 'a b', 'http://', 'x:y:z']) assert.equal(P.linkOf(t), null, String(t));
});

test('his pools, read; and a password it only shows as dots', () => {
  const [a, b] = P.poolsOf(INFO); assert.deepEqual([a.host, a.port, a.v2, a.key, a.user, a.pass], ['192.168.50.228', 3336, true, KEY, USER, 'x']); assert.deepEqual([b.host, b.port, b.v2, b.key], ['192.168.50.228', 3333, false, '']);
  const masked = P.poolOf({ url: 'pool.example.com', port: 3333, user: 'x', pass: '*****', protocol: 'v1' }); assert.equal(masked.pass, null); assert.ok(!('pass' in P.said(masked, false)), 'so it is not sent back as the password');
  assert.equal(P.poolsOf({ stratum: { pools: [{ url: '', host: '' }, null] } }).length, 0); assert.equal(P.poolsOf({}), null); assert.equal(P.poolsOf(null), null);
  const key = P.poolOf({ url: 'pool.example.com', port: 3336, protocol: 'v2', sv2Key: KEY, user: 'x' }); assert.equal(key.key, KEY, 'a newer one tells it apart');
});

test('what is typed wrong is said at once, and nothing is sent', async () => {
  for (const [v, error] of [
    [{ at: 0, pool: { ...CASH, host: 'not a host' } }, 'host'], [{ at: 0, pool: { ...CASH, host: '' } }, 'host'], [{ at: 0, pool: { ...CASH, port: 0 } }, 'port'], [{ at: 0, pool: { ...CASH, port: 70000 } }, 'port'], [{ at: 0, pool: { ...CASH, key: 'short' } }, 'key'],
    [{ at: 0, pool: { ...CASH, user: '' } }, 'user'], [{ at: 0, pool: { ...CASH, user: 'two words' } }, 'user'], [{ at: 5, pool: CASH }, 'none'], [{ at: 0 }, 'none'], [{ drop: 0 }, 'none'], [{ drop: 9 }, 'none'], [{}, 'none'],
    [{ at: 0, pool: { host: '192.168.50.228', port: 3336, v2: true, key: KEY, user: USER, pass: 'x' } }, 'empty'],
  ]) { const m = miner(), r = await m.set(v); assert.deepEqual([r, m.sent.length, m.restarts], [{ ok: false, error }, 0, 0], JSON.stringify(v).slice(0, 90)); }
});

test('a miner that takes links (as his 0.8.1 shows them), and one that takes them apart', async () => {
  for (const late of [false, true]) {
    let m = miner({ late }); assert.deepEqual(await m.set({ at: 0, pool: CASH }), { ok: true }); assert.deepEqual(m.has(), [NEW, OLD[1]], 'the whole list is sent, the other pool as it was'); assert.deepEqual([m.sent.length, m.restarts], [1, 1]);
    assert.deepEqual(m.sent[0].pools[0], { url: `sv2://192.168.50.228:33335/${BCH}`, port: 33335, user: CASH.user, pass: 'x', quota: 1, protocol: 'v2', sv2Key: BCH }); assert.equal(m.sent[0].poolMode, 0);
    m = miner({ takes: 'apart', version: '0.12.5', late }); assert.deepEqual(await m.set({ at: 0, pool: CASH }), { ok: true }); assert.deepEqual(m.has(), [NEW, OLD[1]]); assert.deepEqual([m.sent.length, m.restarts], [1, 1]);
    assert.deepEqual(m.sent[0].pools.map((p) => [p.url, p.port, p.protocol, p.sv2Key]), [['192.168.50.228', 33335, 'v2', BCH], ['192.168.50.228', 3333, 'v1', undefined]]);
  }
});

test('the guess was wrong: it gets them the other way', async () => {
  for (const late of [false, true]) for (const o of [{ takes: 'apart', version: '0.8.1' }, { takes: 'link', version: '0.12.5' }]) {
    const m = miner({ ...o, late }); assert.deepEqual(await m.set({ at: 0, pool: CASH }), { ok: true }, JSON.stringify(o)); assert.deepEqual(m.has(), [NEW, OLD[1]]); assert.equal(m.sent.length, 2); assert.equal(m.restarts, late ? 2 : 1);
  }
});

test('swapped, added, taken away', async () => {
  const m = miner({ late: true }); assert.deepEqual(await m.set({ swap: true }), { ok: true }); assert.deepEqual(m.has(), [OLD[1], OLD[0]]);
  assert.deepEqual(await m.set({ at: 2, pool: CASH }), { ok: true }); assert.deepEqual(m.has(), [OLD[1], OLD[0], NEW]); assert.deepEqual(await m.set({ drop: 1 }), { ok: true }); assert.deepEqual(m.has(), [OLD[1], NEW]);
  // a link in the address brings its port and its key along
  assert.deepEqual(await m.set({ at: 0, pool: { host: `stratum2+tcp://192.168.50.228:3336/${KEY}`, port: '', user: USER } }), { ok: true }); assert.deepEqual(m.has(), [OLD[0], NEW]);
});

test('extranonce for the main pool and for the one behind it, and TCP keepalive: only that is sent, and it counts after a restart', async () => {
  for (const late of [false, true]) for (const [v, sent] of [[{ extra: true, at: 0 }, { stratumEnonceSubscribe: 1 }], [{ extra: true, at: 1 }, { fallbackStratumEnonceSubscribe: 1 }], [{ keep: true }, { stratum_keep: 1 }]]) {
    const m = miner({ late }); assert.deepEqual(await m.set({ line: v }), { ok: true }, JSON.stringify(v)); assert.deepEqual([m.sent, m.restarts, m.has()], [[sent], 1, OLD]); const k = Object.keys(sent)[0]; assert.equal(m.line[k], 1);
  }
  let m = miner({ takes: 'nothing' }); assert.deepEqual(await m.set({ line: { keep: true } }), { ok: false, error: 'not_taken' }, 'one that only shows it, and has nothing behind it');
  m = miner(); assert.deepEqual(await m.set({ line: { keep: false } }), { ok: false, error: 'empty' }); m = miner({ line: {} }); assert.deepEqual(await m.set({ line: { keep: true } }), { ok: false, error: 'none' }); assert.deepEqual(await m.set({ line: { extra: 'yes' } }), { ok: false, error: 'none' }); assert.equal(m.sent.length, 0);
});

test('it says ok and does nothing: that is said, and it has its old pools', async () => {
  const m = miner({ takes: 'nothing' }); assert.deepEqual(await m.set({ at: 0, pool: CASH }), { ok: false, error: 'not_taken' }); assert.deepEqual(m.has(), OLD); assert.equal(m.sent.length, 2);
});

test('it takes only a part of the new ones: it gets its old ones back; and if that fails, too, it is said', async () => {
  for (const late of [false, true]) {
    let m = miner({ takes: 'short', late }); assert.deepEqual(await m.set({ at: 0, pool: { ...CASH, user: 'bitcoincash:qqexampleexampleexampleexampleexample000.S19XP' } }), { ok: false, error: 'not_taken' }); assert.deepEqual(m.has(), OLD);
    m = miner({ takes: 'half', late }); assert.deepEqual(await m.set({ at: 0, pool: CASH }), { ok: false, error: 'half' });
  }
});

test('it doesn’t come back; it can’t be told to restart; it starts again by itself', async () => {
  let m = miner({ mute: true }); assert.deepEqual(await m.set({ at: 0, pool: CASH }), { ok: false, error: 'silent' }); assert.equal(m.restarts, 1);
  m = miner({ noRestart: true }); assert.deepEqual(await m.set({ at: 0, pool: CASH }), { ok: true, how: 'later' });
  m = miner({ alone: true }); assert.deepEqual(await m.set({ at: 0, pool: CASH }), { ok: true }); assert.equal(m.restarts, 1, 'only its own');
  m = miner(); m.ask = async () => ({ ok: false, error: 'ETIMEDOUT' }); assert.deepEqual(await m.set({ swap: true }), { ok: false, error: 'ETIMEDOUT' });
  m = miner(); m.ask = async () => ({ ok: true, json: { version: '1' } }); assert.deepEqual(await m.set({ swap: true }), { ok: false, error: 'unknown' }, 'one without such a list');
});

test('a newer one that finds out by itself keeps that; a password of its own is sent', async () => {
  const auto = [{ url: 'stratum+tcp://pool.example.com:3333', host: 'stratum+tcp://pool.example.com:3333', port: 3333, protocol: 'auto', user: 'me.1', pass: 'x', quota: 2 }, INFO.stratum.pools[1]], m = miner({ takes: 'apart', version: '0.12.5', pools: auto });
  assert.deepEqual(await m.set({ at: 0, pool: { host: 'pool.example.com', port: 3333, v2: false, user: 'me.2', pass: 'secret' } }), { ok: true }); assert.deepEqual([m.sent[0].pools[0].protocol, m.sent[0].pools[0].pass, m.sent[0].pools[0].quota, m.sent[0].pools[1].protocol], ['auto', 'secret', 2, 'v1']);
});

test('it goes on by itself while nobody looks, one change at a time', async () => {
  let end, t = 0; const jobs = P.createPoolJobs(() => new Promise((r) => { end = r; }), { now: () => t, keep: 1000 }); assert.equal(jobs.of('a'), null);
  const job = jobs.start('a', 'ip', {}); assert.deepEqual(jobs.of('a'), { state: 'going', at: 0 }); assert.equal(jobs.start('a', 'ip', {}), null); await new Promise((r) => setImmediate(r)); t = 5; end({ ok: false, error: 'half' }); await job.done;
  assert.deepEqual(jobs.of('a'), { state: 'bad', at: 5, error: 'half' }); t = 2000; assert.equal(jobs.of('a'), null, 'forgotten after a while');
  const odd = P.createPoolJobs(async () => { throw new Error('no'); }); await odd.start('b').done; assert.equal(odd.of('b').error, 'odd');
});
