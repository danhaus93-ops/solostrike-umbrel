'use strict';
// An offline miner is taken off the list by hand (api/src/removed.js, 3.9.63). Gavin had given a Bitaxe a new name, and its
// old one stood on The Crew beside it: "How about a delete button on the offline miner after its offline?" And, once it was
// promised: "If I rename a miner and remove the old named. It wont pop back up?" The pool's files go on naming it.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs'), net = require('node:net'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');

const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { createRemoved, createRenamed, carryOver, heirOf } = require(path.join(SRC, 'removed.js'));
const { sameMiner } = require(path.join(SRC, 'worker-name.js'));
const HOUR = 3600e3, wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('what was taken off stays off until its next share, and is forgotten once its 24 hours are long over', () => {
  let t = 1_800_000_000_000; const r = createRemoved(null, () => t);
  assert.equal(r.has('a', t), false, 'nothing was taken off');
  r.add('a'); t += 5000;
  assert.equal(r.has('a', t - 600e3), true, 'its last share is from before'); assert.equal(r.has('a'), true); assert.equal(r.has('b'), false);
  assert.equal(r.has('a', t - 5000), true, 'the same moment is not after it'); assert.equal(r.has('a', t - 4000), false, 'a new share'); assert.equal(r.has('a', 0), false, 'and it is no longer noted');
  r.add('a'); assert.deepEqual(r.save(), { a: t });
  const again = createRemoved(JSON.parse(JSON.stringify(r.save())), () => t); assert.equal(again.has('a'), true, 'over a restart');
  t += 48 * HOUR; assert.deepEqual(r.save(), {}); assert.deepEqual(createRemoved({ a: t - 49 * HOUR, b: t - HOUR, c: 'x', d: null, e: t + HOUR }, () => t).save(), { b: t - HOUR });
  for (const bad of [undefined, null, 'x', 7, ['a']]) assert.deepEqual(createRemoved(bad).save(), {});
  const odd = createRemoved(); odd.add('__proto__'); assert.equal(odd.has('__proto__'), true); assert.equal(odd.has('constructor'), false);
});

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(3000, 7)]);      // what counts as a picture
// ── the pool's own files, as ckpool writes them
const rates = (h) => Object.fromEntries(['1m', '5m', '15m', '1hr', '6hr', '1d', '7d'].map((k) => [`hashrate${k}`, h]));
function files(dir, user, list) {
  const sec = Math.floor(Date.now() / 1000); for (const d of ['pool', 'users']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  const put = (f, s) => { fs.writeFileSync(path.join(dir, f + '.new'), s); fs.renameSync(path.join(dir, f + '.new'), path.join(dir, f)); };
  put('pool/pool.status', [{ runtime: 7200, lastupdate: sec, Users: 1, Workers: 1, Idle: 0, Disconnected: 0 }, rates('1.2T'), { diff: 1, accepted: 100, rejected: 0, bestshare: 5, SPS1m: .3, SPS5m: .3, SPS15m: .3, SPS1h: .3 }].map((x) => JSON.stringify(x)).join('\n') + '\n');
  put('users/' + user, JSON.stringify({ ...rates('1.2T'), lastshare: sec, workers: 1, shares: 100, bestshare: 5, worker: list.map(([name, ago, best]) => ({ workername: `${user}.${name}`, ...rates(ago < 60 ? '1.2T' : '0'), lastshare: sec - ago, shares: 100, bestshare: best, bestever: best })) }));
}
const free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const n = s.address().port; s.close(() => r(n)); }); });

for (const coin of ['btc', 'bch']) test(`${coin}: the old name of a miner is taken off, and doesn't come back by itself`, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-remove-')), cfg = path.join(dir, 'cfg'), logs = path.join(dir, 'logs'), user = coin === 'bch' ? 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt' : 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
  fs.mkdirSync(cfg); fs.writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ payoutAddress: user, privacy: { pulse: false, registry: false, fees: false, blocks: false, price: false, mapData: false }, minerPolling: false }));
  const OLD = [`${user}.bitaxe1`, `${user}.BA601`], list = (old = 600) => files(logs, user, [['bitaxe1', old, 13e6], ['BA601', 5, 9e3], ['shed/1', 900, 7e3]]); list();
  const port = await free(), start = () => spawn(process.execPath, [path.join(SRC, 'server.js')], { stdio: 'ignore', env: { ...process.env, PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: logs, CKPOOL_CONFIG_DIR: logs, BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', NODE_ENV: 'production', APP_PASSWORD: 'app-password-1', LISTEN_HOST: '127.0.0.1', ...(coin === 'bch' ? { LS_COIN: 'bch', CASH_ENGINE_URL: 'http://127.0.0.1:1', CASH_POOL_DIR: dir, CASH_SV2_DIR: dir } : {}) } });
  let key = ''; const url = `http://127.0.0.1:${port}`, get = async (u) => (await fetch(url + u, { headers: { 'x-api-key': key } })).json();
  const post = async (u, b) => { const r = await fetch(url + u, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key }, body: b && JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
  const names = async () => (await get('/api/state')).workers.map((w) => w.name.slice(user.length + 1)).sort(), remove = (n) => post(`/api/miners/remove/${encodeURIComponent(`${user}.${n}`)}`);
  const up = async () => { for (let i = 0; i < 150; i++) { await wait(100); try { await get('/api/health'); key = (await post('/api/auth/login', { password: 'app-password-1' })).key; break; } catch { /* not yet */ } } for (let i = 0; i < 100 && !(await names()).includes('BA601'); i++) await wait(100); };
  let proc = start();
  try {
    await up(); assert.deepEqual(await names(), ['BA601', 'bitaxe1', 'shed/1']);
    const closed = await fetch(`${url}/api/miners/remove/${encodeURIComponent(OLD[0])}`, { method: 'POST' }); assert.equal(closed.status, 401, 'not for someone without the key');
    assert.deepEqual(await remove('BA601'), { status: 409, ok: false, error: 'online' }); assert.ok((await names()).includes('BA601'), 'one that mines stays');
    assert.deepEqual(await remove('nobody'), { status: 200, ok: true }, 'one that has gone by itself');
    assert.deepEqual(await remove('bitaxe1'), { status: 200, ok: true }); assert.deepEqual(await names(), ['BA601', 'shed/1'], 'at once');
    assert.deepEqual(await remove('shed/1'), { status: 200, ok: true }, 'whatever its name holds');
    for (let i = 0; i < 6; i++) { list(); await wait(1000); assert.deepEqual(await names(), ['BA601'], 'though the pool goes on naming it'); }
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(cfg, 'persist.json'), 'utf8')).removedMiners), [OLD[0], `${user}.shed/1`]);
    proc.kill('SIGTERM'); await new Promise((d) => proc.once('exit', d)); proc = start(); await up();
    for (let i = 0; i < 5; i++) { list(); await wait(700); assert.deepEqual(await names(), ['BA601'], 'after a restart'); }
    // something mines under the old name again: the Bitaxe's second pool still had it
    await wait(1100); list(0); for (let i = 0; i < 60 && (await names()).length < 2; i++) await wait(100);
    const back = (await get('/api/state')).workers.find((w) => w.name === OLD[0]); assert.deepEqual([back && back.status, back && back.bestever], ['online', 13e6], 'it is back, with its best share'); assert.deepEqual(await names(), ['BA601', 'bitaxe1']);
  } finally { proc.kill('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("LoneStrike Cash's SV2 pool: the same, for as long as its engine goes on listing it", async () => {
  const { createEngineBridge } = require(path.join(SRC, 'cash', 'engine-bridge.js')), ADDR = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt', real = Date.now; let T = 1_800_000_000_000, rows = [];
  Date.now = () => T;
  try {
    const state = { workers: {}, shareCounters: {}, shareStatsStartedAt: T, shares: { acceptedCount: 0, rejectedCount: 0, stale: 0, rejectReasons: {}, acceptedSdiffSum: 0 }, removed: createRemoved() };
    const bridge = createEngineBridge({ url: 'http://engine.test', fetchImpl: async () => ({ ok: true, json: async () => ({ workerList: rows }) }) });
    const row = (name, ago, more = {}) => ({ name, proto: 'SV2', accepted: 9, rejected: 0, rejectReasons: null, hs: { '1m': ago < 60 ? 1e12 : 0, '5m': 0 }, best: 13e6, last: Math.floor(T / 1000) - ago, firstSeen: Math.floor(T / 1000) - 9000, idle: ago > 60, ...more });
    const look = async (list, secs = 5) => { T += secs * 1000; rows = list; await bridge.poll(); for (let i = 0; i < 3; i++) bridge.apply(state, { address: ADDR }); }, on = () => Object.keys(state.workers).map((k) => k.slice(ADDR.length + 1)).sort();
    await look([row('old', 600), row('new', 2)]); assert.deepEqual(on(), ['new', 'old']); assert.equal(state.workers[`${ADDR}.old`].status, 'offline');
    state.removed.add(`${ADDR}.old`); delete state.workers[`${ADDR}.old`];
    for (let i = 1; i < 5; i++) { await look([row('old', 600 + 5 * i), row('new', 2)]); assert.deepEqual(on(), ['new']); }
    await look([row('old', 1, { accepted: 10 }), row('new', 2)]); assert.deepEqual(on(), ['new', 'old'], 'its next share'); assert.equal(state.workers[`${ADDR}.old`].status, 'online'); assert.equal(state.workers[`${ADDR}.old`].bestever, 13e6);
    assert.deepEqual(state.removed.save(), {});
  } finally { Date.now = real; }
});

// ── renamed in the app's own Controls: "should the old name leave the list by itself once the new name is mining?" "Yes, add it"
test('two names of one miner, however they are written', () => {
  const A = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', C = 'qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt';
  for (const [a, b] of [[`${A}.BA601`, `${A}.BA601`], [`${A}.BA601`, `${A.toUpperCase()}_BA601`], [`bitcoincash:${C}.x`, `${C}.x`], [`bitcoincash:${C}.x (SV2)`, 'x'], [A, A]]) assert.ok(sameMiner(a, b) && sameMiner(b, a), `${a} and ${b}`);
  for (const [a, b] of [[`${A}.BA601`, `${A}.BA602`], [`${A}.x`, `bc1qexampleexampleexampleexampleexample0.x`], [`${A}.ba601`, `${A}.BA601`], [A, `${A}.x`]]) assert.ok(!sameMiner(a, b), `${a} and ${b}`);
});

test('the old name goes when it is off and its miner sends shares under the new one, and not before', () => {
  let t = 1_800_000_000_000; const A = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', n = (x) => `${A}.${x}`, r = createRenamed(null, () => t);
  const w = (name, ago, status = ago < 120e3 ? 'online' : 'offline') => ({ name: n(name), lastSeen: t - ago, status }), list = (...l) => Object.fromEntries(l.map((x) => [x.name, x]));
  r.note(n('bitaxe1'), n('BA601')); t += 60e3;
  assert.deepEqual(r.gone(list(w('bitaxe1', 70e3), w('BA601', 3e3))), [], 'its last shares are a minute old'); t += 90e3;
  assert.deepEqual(r.gone(list(w('bitaxe1', 160e3))), [], 'nothing came under the new name yet: it is off, and that is said'); assert.deepEqual(r.gone(list(w('bitaxe1', 160e3), w('BA601', 200e3, 'offline'))), [], 'a miner that had that name before');
  const again = createRenamed(JSON.parse(JSON.stringify(r.save())), () => t); assert.deepEqual(again.gone(list(w('bitaxe1', 160e3), w('BA601', 3e3))), [n('bitaxe1')], 'over a restart'); assert.deepEqual(again.save(), {}, 'once');
  assert.deepEqual(r.gone(list(w('bitaxe1', 5e3), w('BA601', 3e3))), [], 'a second miner goes on under the old name');
  // the same name again (another pool address, say), and there and back
  const x = createRenamed(null, () => t); x.note(n('BA601'), n('BA601')); assert.deepEqual(x.save(), {}); x.note(n('a'), n('b')); x.note(n('b'), n('a')); assert.deepEqual(x.save(), { [n('b')]: { to: n('a'), at: t } });
  t += 1e3; assert.deepEqual(x.gone(list(w('a', 0), w('b', 300e3))), [n('b')]); x.note(n('a'), ''); x.note(n('a'), null); assert.deepEqual(x.save(), {});
  x.note(n('a'), n('c')); t += 49 * HOUR; assert.deepEqual(x.gone(list(w('a', 300e3), w('c', 0))), []); for (const bad of [undefined, 'x', 7, ['a'], { a: 1, b: null, c: { to: 5, at: 1 } }]) assert.deepEqual(createRenamed(bad).save(), {});
});

// 3.9.64. "It just registered as a new worker while the old one sits offline until it times out"
test('bitcoincash: taken out of the username: the same miner is on the list once', () => {
  let t = 1_800_000_000_000; const Q = 'qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt', r = createRenamed(null, () => t), list = (...l) => Object.fromEntries(l.map((x) => [x.name, x]));
  const w = (name, ago, ip = '192.168.50.7', status = ago < 120e3 ? 'online' : 'offline') => ({ name, lastSeen: t - ago, status, ip }), old = `bitcoincash:${Q}.Nano3S`, now = `${Q}.Nano3S`;
  assert.deepEqual(r.gone(list(w(old, 60e3), w(now, 2e3))), [], 'its last shares are a minute old'); assert.deepEqual(r.gone(list(w(old, 130e3), w(now, 2e3))), [old]); assert.equal(r.became(old), now, 'its smart plug goes along'); assert.deepEqual(r.gone(list(w(now, 130e3), w(`BITCOINCASH:${Q.toUpperCase()}.Nano3S`, 2e3))), [now], 'and the other way round');
  assert.deepEqual(r.gone(list(w(old, 130e3), w(now, 2e3, '192.168.50.8'))), [], 'a second miner of that name'); assert.deepEqual(r.gone(list(w(old, 130e3, null), w(now, 2e3, null))), [], 'nobody knows whether it is the same one');
  assert.deepEqual(r.gone(list(w(old, 130e3), w(`${Q}.nano3s`, 2e3))), []); assert.deepEqual(r.gone(list(w(old, 130e3), w(`${Q}.Nano3S (SV2)`, 2e3))), [], 'one on Stratum V1 and one on V2'); assert.deepEqual(r.gone(list(w(old, 130e3), w('qzexampleexampleexampleexampleexampleexampl.Nano3S', 2e3))), [], 'another address is another miner to the pool');
  assert.deepEqual(r.gone(list(w('Nano3S', 130e3), w(now, 2e3))), []); assert.deepEqual(r.gone(list(w(old, 130e3), w(now, 130e3))), [], 'both are off');
});

// 3.9.66: Gavin gave his miners photos, models and limits, and then new names
test('what its owner gave it goes along to the new name, and nothing of the new name is lost', () => {
  const cfg = { minerPhotos: { 'a.s19': 'p1', 'a.x': 'p2' }, minerModels: { 'a.s19': 's19xp', 'a.loki': 'nerdqaxe' }, tempOverrides: { 'a.s19': { amber: 70, red: 80 } }, other: { 'a.s19': 1 } };
  assert.equal(carryOver(cfg, 'a.s19', 'a.loki'), true); assert.deepEqual(cfg, { minerPhotos: { 'a.loki': 'p1', 'a.x': 'p2' }, minerModels: { 'a.loki': 'nerdqaxe' }, tempOverrides: { 'a.loki': { amber: 70, red: 80 } }, other: { 'a.s19': 1 } });
  const was = JSON.stringify(cfg); for (const [a, b] of [['a.s19', 'a.loki'], ['a.loki', 'a.loki'], ['', 'a.y'], ['a.loki', ''], ['a.loki', null], ['a.loki', '__proto__'], ['toString', 'a.y'], ['__proto__', 'a.y']]) assert.equal(carryOver(cfg, a, b), false, `${a} → ${b}`); assert.equal(JSON.stringify(cfg), was);
  for (const odd of [{}, { minerPhotos: null, minerModels: 'x', tempOverrides: 5 }]) assert.equal(carryOver(odd, 'a', 'b'), false);
  const long = 'z'.repeat(200); assert.ok(carryOver({ minerPhotos: { [long.slice(0, 160)]: 'p' } }, long, 'a.y'), 'as the settings keep long names');
  // renamed on its own page: known by its place in the network, and only when nothing is in doubt
  const w = (name, ip, status, lastSeen) => ({ name, ip, status, lastSeen }), old = w('a.s19', '192.168.1.7', 'offline', 100), l = (...x) => Object.fromEntries([old, ...x].map((m) => [m.name, m]));
  assert.equal(heirOf(old, l(w('a.loki', '192.168.1.7', 'online', 900), w('a.b', '192.168.1.8', 'online', 900))), 'a.loki'); assert.equal(heirOf(old, l(w('a.loki', '192.168.1.7', 'offline', 900))), null); assert.equal(heirOf(old, l(w('a.loki', '192.168.1.7', 'online', 90))), null);
  assert.equal(heirOf(old, l(w('a.loki', '192.168.1.7', 'online', 900), w('a.two', '192.168.1.7', 'online', 900))), null, 'two behind one address'); assert.equal(heirOf({ ...old, ip: null }, l(w('a.loki', null, 'online', 900))), null); assert.equal(heirOf(null, {}), null);
});

test('the whole way: a Bitaxe is told its new name in Controls, and only that one is on the list', async () => {
  const http = require('node:http'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-rename-')), cfg = path.join(dir, 'cfg'), logs = path.join(dir, 'logs'), user = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
  // a Bitaxe with the newest firmware: it keeps what it is sent
  const pools = [{ id: 0, stratumURL: '192.168.1.50', stratumPort: 3333, stratumUser: `${user}.bitaxe1` }], got = [], body = (q) => new Promise((r) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => r(b)); });
  const axe = http.createServer(async (q, a) => {
    const b = await body(q); a.setHeader('content-type', 'application/json'); if (q.method !== 'GET') got.push([q.method, q.url]);
    if (q.method === 'PATCH') for (const p of JSON.parse(b).pools || []) Object.assign(pools[p.id], p);
    a.end(q.method === 'GET' ? JSON.stringify({ ASICModel: 'BM1370', boardVersion: '601', version: 'v2.15.4', hostname: 'bitaxe', hashRate: 1200, temp: 55, power: 17, fanspeed: 40, uptimeSeconds: 900, frequency: 525, coreVoltage: 1150, primaryPoolIndex: 0, pools, ...pools[0] }) : '{}');
  });
  await new Promise((r) => axe.listen(0, '127.0.0.1', r));
  fs.mkdirSync(cfg); fs.writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ payoutAddress: user, privacy: { pulse: false, registry: false, fees: false, blocks: false, price: false, mapData: false }, minerPolling: false }));
  fs.writeFileSync(path.join(cfg, 'worker-meta.json'), JSON.stringify({ byWorker: { [`${user}.bitaxe1`]: { ip: '10.9.8.7', userAgent: 'bitaxe/BM1370/v2.15.4', lastSeen: Date.now() } } }));
  fs.writeFileSync(path.join(cfg, 'net.js'), "const http = require('http'); for (const f of ['request', 'get']) { const real = http[f]; http[f] = (o, ...r) => real.call(http, o && o.host === '10.9.8.7' ? { ...o, host: '127.0.0.1', port: Number(process.env.AXE_PORT) } : o, ...r); }");
  const list = (...l) => files(logs, user, [...l, ['S19XP', 4, 5e9]]); list(['bitaxe1', 3, 13e6]);
  const port = await free(), start = () => spawn(process.execPath, ['-r', path.join(cfg, 'net.js'), path.join(SRC, 'server.js')], { stdio: 'ignore', env: { ...process.env, AXE_PORT: String(axe.address().port), PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: logs, CKPOOL_CONFIG_DIR: logs, BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', NODE_ENV: 'production', APP_PASSWORD: 'app-password-1', LISTEN_HOST: '127.0.0.1' } });
  let key = ''; const url = `http://127.0.0.1:${port}`, get = async (u) => (await fetch(url + u, { headers: { 'x-api-key': key } })).json(), post = async (u, b) => { const r = await fetch(url + u, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key }, body: b && JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
  const crew = async () => Object.fromEntries((await get('/api/state')).workers.map((w) => [w.name.slice(user.length + 1), w.status])), until = async (ok) => { let c; for (let i = 0; i < 60; i++) { c = await crew().catch(() => ({})); if (ok(c)) break; await wait(100); } return c; };
  const up = async () => { for (let i = 0; i < 150; i++) { await wait(100); try { await get('/api/health'); key = (await post('/api/auth/login', { password: 'app-password-1' })).key; return; } catch { /* not yet */ } } };
  let proc = start();
  try {
    await up(); assert.deepEqual(await until((c) => c.bitaxe1), { bitaxe1: 'online', S19XP: 'online' });
    await post(`/api/miners/poll/${encodeURIComponent(`${user}.bitaxe1`)}`);
    for (let i = 0; i < 40 && !((await get('/api/state')).workers.find((w) => w.name.endsWith('.bitaxe1')) || {}).ip; i++) await wait(100);
    // what he gave it: a photo, a model, its own limits
    const shot = await fetch(`${url}/api/miner-photos?miner=${encodeURIComponent(`${user}.bitaxe1`)}`, { method: 'POST', headers: { 'content-type': 'image/png', 'x-api-key': key }, body: PNG }), photo = await shot.json(); assert.equal(shot.status, 200, JSON.stringify(photo));
    await post('/api/config', { minerModels: { [`${user}.bitaxe1`]: 'bitaxe-gamma' }, tempOverrides: { [`${user}.bitaxe1`]: { amber: 61, red: 71 } } });
    const given = async () => { const x = await get('/api/state'); return ['minerPhotos', 'minerModels', 'tempOverrides'].map((k) => Object.entries(x[k]).map(([n, v]) => [n.slice(user.length + 1), k === 'minerPhotos' ? 'photo' : v])); }; const all = (n) => [[[n, 'photo']], [[n, 'bitaxe-gamma']], [[n, { amber: 61, red: 71 }]]]; assert.deepEqual(await given(), all('bitaxe1'));
    const r = await post(`/api/miners/control/${encodeURIComponent(`${user}.bitaxe1`)}`, { action: 'pool', url: '192.168.1.50', port: 3333, user: `${user}.BA601`, password: 'x', restart: true });
    assert.deepEqual([r.status, r.ok, pools[0].stratumUser, got.map((g) => g[0])], [200, true, `${user}.BA601`, ['PATCH', 'POST']], JSON.stringify(r));
    // it mines on under the new name; for two minutes the old one's last share is fresh
    await wait(1100); list(['bitaxe1', 5, 13e6], ['BA601', 0, 9e3]); assert.deepEqual(await until((c) => c.BA601), { bitaxe1: 'online', BA601: 'online', S19XP: 'online' });
    // then it would be off: nobody ever sees it so
    const seen = new Set(); list(['bitaxe1', 125, 13e6], ['BA601', 0, 9e3]); for (let i = 0; i < 40; i++) { const c = await crew(); if (c.bitaxe1) seen.add(c.bitaxe1); await wait(100); }
    assert.deepEqual([await crew(), [...seen].filter((x) => x !== 'online')], [{ BA601: 'online', S19XP: 'online' }, []]); assert.deepEqual(await given(), all('BA601'), 'what he gave it came along');
    proc.kill('SIGTERM'); await new Promise((d) => proc.once('exit', d)); list(['bitaxe1', 140, 13e6], ['BA601', 0, 9e3]); proc = start(); await up(); await until((c) => c.BA601); await wait(2500); assert.deepEqual(await crew(), { BA601: 'online', S19XP: 'online' }, 'after a restart'); assert.deepEqual(await given(), all('BA601')); const id = Object.values((await get('/api/state')).minerPhotos)[0]; assert.equal((await fetch(`${url}/api/miner-photos/${id}`, { headers: { 'x-api-key': key } })).status, 200, 'and the picture itself is there');
    // one that was renamed on its own page: whose it is, only its place in the network tells. Its old name is taken off by hand
    await post('/api/config', { tempOverrides: { [`${user}.S19XP`]: { amber: 66, red: 77 } } }); proc.kill('SIGTERM'); await new Promise((d) => proc.once('exit', d));
    const f = path.join(cfg, 'worker-meta.json'), meta = JSON.parse(fs.readFileSync(f, 'utf8')); for (const n of ['S19XP', 'Loki']) meta.byWorker[`${user}.${n}`] = { ip: '10.9.8.9', userAgent: 'x', lastSeen: Date.now() }; fs.writeFileSync(f, JSON.stringify(meta));
    files(logs, user, [['BA601', 0, 9e3], ['S19XP', 300, 5e9], ['Loki', 0, 4e9]]); proc = start(); await up(); assert.deepEqual(await until((c) => c.Loki && c.S19XP === 'offline'), { BA601: 'online', S19XP: 'offline', Loki: 'online' });
    assert.deepEqual([(await post(`/api/miners/remove/${encodeURIComponent(`${user}.S19XP`)}`)).ok, await crew()], [true, { BA601: 'online', Loki: 'online' }]); assert.deepEqual((await given())[2], [['BA601', { amber: 61, red: 71 }], ['Loki', { amber: 66, red: 77 }]]);
  } finally { proc.kill('SIGKILL'); axe.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
