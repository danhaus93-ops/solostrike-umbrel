'use strict';
// Smart plugs through the real server (3.9.64), in both apps: found, logged in to, given to a miner, switched, and on again
// whatever happens to the app in those seconds. The plugs are the pretend ones of plug_rig.js; the server believes them to
// be in the home network of its miners (192.168.77.x), and a small file loaded before it leads it to them.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs'), net = require('net'), os = require('os'), path = require('path');
const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { PORTS, kasaOld, kasaNew, shelly, govee, stopAll } = require('./plug_rig.js');
after(stopAll);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const n = s.address().port; s.close(() => r(n)); }); });

// 192.168.77.n is 127.0.77.n here (test_smart_plugs.js, which may run at the same time, has 127.0.0.n), and the plugs' ports are other ones
const LEAD = `
const net = require('net'), dgram = require('dgram'), P = ${JSON.stringify({ 80: PORTS.new, 9999: PORTS.old, 20002: PORTS.udp })};
const to = (h) => (/^192\\.168\\.77\\.\\d+$/.test(h || '') ? '127.0.77.' + h.split('.')[3] : null), back = (h) => (/^127\\.0\\.77\\.\\d+$/.test(h || '') ? '192.168.77.' + h.split('.')[3] : h);
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...a) { const o = Array.isArray(a[0]) ? a[0][0] : a[0], h = o && typeof o === 'object' && to(o.host); if (h) { o.host = h; o.port = P[o.port] || o.port; } return connect.apply(this, a); };
const send = dgram.Socket.prototype.send, emit = dgram.Socket.prototype.emit;
dgram.Socket.prototype.send = function (...a) { const i = a.findIndex((x) => typeof x === 'string' && to(x)); if (i > 0) { a[i - 1] = P[a[i - 1]] || a[i - 1]; a[i] = to(a[i]); } return send.apply(this, a); };
dgram.Socket.prototype.emit = function (e, ...a) { if (e === 'message' && a[1]) a[1] = { ...a[1], address: back(a[1].address) }; return emit.call(this, e, ...a); };
`;
const rates = (h) => Object.fromEntries(['1m', '5m', '15m', '1hr', '6hr', '1d', '7d'].map((k) => [`hashrate${k}`, h]));
function files(dir, user, names) {
  const sec = Math.floor(Date.now() / 1000); for (const d of ['pool', 'users']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  const put = (f, s) => { fs.writeFileSync(path.join(dir, f + '.new'), s); fs.renameSync(path.join(dir, f + '.new'), path.join(dir, f)); };
  put('pool/pool.status', [{ runtime: 7200, lastupdate: sec, Users: 1, Workers: 1, Idle: 0, Disconnected: 0 }, rates('1.2T'), { diff: 1, accepted: 100, rejected: 0, bestshare: 5, SPS1m: .3, SPS5m: .3, SPS15m: .3, SPS1h: .3 }].map((x) => JSON.stringify(x)).join('\n') + '\n');
  put('users/' + user, JSON.stringify({ ...rates('1.2T'), lastshare: sec, workers: 1, shares: 100, bestshare: 5, worker: names.map((n) => ({ workername: `${user}.${n}`, ...rates(n === 'S19XP' ? '33T' : '1.2T'), lastshare: sec, shares: 100, bestshare: 5, bestever: 5 })) }));
}

for (const [coin, base] of [['btc', 100], ['bch', 140]]) test(`${coin}: from "Find my plugs" to a miner without power for three seconds, and nothing stays off`, { timeout: 180000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-plugs-')), cfg = path.join(dir, 'cfg'), logs = path.join(dir, 'logs'), user = coin === 'bch' ? 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt' : 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', at = (n) => '127.0.77.' + (base + n), home = (n) => '192.168.77.' + (base + n), id = (n) => `${user}.${n}`;
  const SECRET = 'correct horse battery', KEY = 'govee-key-0123456789', plain = await kasaOld(at(1), { mac: `50:C7:BF:00:0${coin === 'btc' ? 1 : 2}:01`, name: 'Shelf left', scale: 1 }), locked = await kasaNew(at(2), { mac: `50:C7:BF:00:0${coin === 'btc' ? 1 : 2}:02`, name: 'Shelf right', user: 'gavin@example.com', pass: SECRET, scale: 1 });
  const cloud = await govee(at(3), { key: KEY, devices: [{ sku: 'H5086', id: 'AA:BB', name: 'S19XP plug' }] }), other = await shelly(at(4), { mac: 'C45BBE00110' + (coin === 'btc' ? 1 : 2), name: 'Desk', watts: 97, scale: 1 });
  fs.mkdirSync(cfg); fs.writeFileSync(path.join(cfg, 'lead.js'), LEAD);
  fs.writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ payoutAddress: user, privacy: { pulse: false, registry: false, fees: false, blocks: false, price: false, mapData: false }, minerPolling: false }));
  const NAMES = ['bitaxe', 'nerd', 'S19XP']; fs.writeFileSync(path.join(cfg, 'worker-meta.json'), JSON.stringify({ byWorker: Object.fromEntries(NAMES.map((n, i) => [id(n), { ip: home(10 + i), userAgent: n === 'S19XP' ? 'cgminer/4.11.1' : 'bitaxe/BM1370/v2.15.4', lastSeen: Date.now() }])) })); files(logs, user, NAMES);
  const port = await free(), env = { ...process.env, PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: logs, CKPOOL_CONFIG_DIR: logs, BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', NODE_ENV: 'production', APP_PASSWORD: 'app-password-1', LISTEN_HOST: '127.0.0.1', LS_PLUG_HTTP_PORT: '', LS_GOVEE_URL: cloud.url, ...(coin === 'bch' ? { LS_COIN: 'bch', CASH_ENGINE_URL: 'http://127.0.0.1:1' } : {}) };
  delete env.LS_PLUG_HTTP_PORT; if (coin === 'btc') delete env.LS_COIN;
  let out = ''; const start = () => { const p = spawn(process.execPath, ['-r', path.join(cfg, 'lead.js'), path.join(SRC, 'server.js')], { env }); for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; }); return p; };
  let key = ''; const url = `http://127.0.0.1:${port}`, get = async (u) => (await fetch(url + u, { headers: { 'x-api-key': key } })).json(), post = async (u, b) => { const r = await fetch(url + u, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key }, body: b && JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
  const plugs = async () => (await get('/api/plugs')).plugs, one = async (name) => (await plugs()).find((p) => p.name === name), until = async (ok, s = 24) => { for (let i = 0; i < s * 2.5; i++) { if (await ok()) return true; await wait(400); } return false; };      // the server turns away who asks ten times a second
  const up = async () => { for (let i = 0; i < 150; i++) { await wait(100); try { await get('/api/health'); key = (await post('/api/auth/login', { password: 'app-password-1' })).key; break; } catch { /* not yet */ } } assert.ok(await until(async () => ((await get('/api/state')).workers || []).filter((w) => w.ip).length === 3), 'the miners are there, with their addresses'); };
  let proc = start();
  try {
    await up(); assert.deepEqual(await get('/api/plugs'), { ok: true, plugs: [] });
    for (const u of ['/api/plugs', '/api/plugs/find']) assert.equal((await fetch(url + u, { method: u.endsWith('find') ? 'POST' : 'GET' })).status, 401, 'not for someone without the key');
    assert.equal((await post('/api/plugs/nonsense', {})).status, 404); assert.equal((await post('/api/plugs/constructor', {})).status, 404); assert.equal((await post('/api/plugs/add', { id: 'kasa:none' })).ok, false);

    // ── the brand is looked for in the miners' network; one login for all that want it
    let f = await post('/api/plugs/find', { brand: 'kasa' }); assert.deepEqual([f.ok, f.wants, f.found.map((p) => [p.name === 'Shelf left' ? p.name : 'locked', p.host, p.login])], [true, 1, f.found.map((p) => (p.host === home(1) ? ['Shelf left', home(1), false] : ['locked', home(2), true]))], JSON.stringify(f)); assert.equal(f.found.length, 2);
    assert.equal((await post('/api/plugs/add', { id: f.found.find((p) => p.login).id })).ok, false, 'not before it lets us in');
    f = await post('/api/plugs/find', { brand: 'kasa', user: 'gavin@example.com', pass: 'wrong' }); assert.equal(f.wants, 1);
    f = await post('/api/plugs/find', { brand: 'kasa', user: 'gavin@example.com', pass: SECRET }); assert.deepEqual([f.wants, f.found.map((p) => p.name)], [0, ['Shelf left', 'Shelf right']]);
    for (const p of f.found) assert.equal((await post('/api/plugs/add', { id: p.id })).ok, true);
    assert.equal((await post('/api/plugs/find', { brand: 'govee', key: 'nonsense' })).error, 'key'); f = await post('/api/plugs/find', { brand: 'govee', key: KEY }); assert.deepEqual(f.found.map((p) => p.name), ['S19XP plug']); await post('/api/plugs/add', { id: f.found[0].id });
    f = await post('/api/plugs/find', { brand: 'shelly' }); assert.deepEqual(f.found.map((p) => [p.name, p.host, p.watts]), [['Desk', home(4), 97]]); await post('/api/plugs/add', { id: f.found[0].id });

    // ── which miner hangs on which, and how long the power is off
    const left = (await one('Shelf left')).id, right = (await one('Shelf right')).id, garage = (await one('S19XP plug')).id, desk = (await one('Desk')).id;
    assert.equal((await post('/api/plugs/set', { id: left, miners: [id('bitaxe')] })).ok, true); await post('/api/plugs/set', { id: right, miners: [id('nerd')] }); await post('/api/plugs/set', { id: garage, miners: [id('S19XP')] });
    assert.deepEqual([(await one('Shelf left')).seconds, (await one('S19XP plug')).seconds], [10, 30], 'an Antminer needs longer'); for (const p of [left, right, garage]) await post('/api/plugs/set', { id: p, seconds: 3 });
    assert.deepEqual((await plugs()).map((p) => [p.name, p.miners.map((m) => m.split('.')[1]), p.seconds, p.unread.length]), [['Shelf left', ['bitaxe'], 3, 1], ['Shelf right', ['nerd'], 3, 1], ['S19XP plug', ['S19XP'], 3, 1], ['Desk', [], 10, 0]]);
    // on each miner's own page
    assert.ok(await until(async () => { const c = (await get('/api/state')).care; return c && c.plugs && Object.keys(c.plugs).length === 3; })); const mine = (await get('/api/state')).care.plugs[id('nerd')]; assert.deepEqual([mine.name, mine.on, mine.seconds, mine.miners], ['Shelf right', true, 3, [id('nerd')]]);

    // ── nothing of a login is told, written in the clear, readable by others, or in a backup
    const file = path.join(cfg, 'plug-logins.json'); assert.equal((fs.statSync(file).mode & 0o777).toString(8), '600'); const kept = fs.readFileSync(file, 'utf8'); assert.ok(!kept.includes(SECRET) && !kept.includes('gavin@example.com') && kept.includes(KEY), 'of the Kasa login only what is made from it');
    const codes = kept.match(/[0-9a-f]{32,}|[A-Za-z0-9+/]{22,}={0,2}/g).filter((x) => x !== KEY), told = JSON.stringify([await get('/api/plugs'), await get('/api/state'), await get('/api/config'), await get('/api/backup/export')]); assert.ok(codes.length); for (const x of [SECRET, 'gavin@example.com', KEY, ...codes]) assert.ok(!told.includes(x) && !out.includes(x), 'told somewhere: ' + x.slice(0, 6));
    assert.ok(JSON.stringify((await get('/api/backup/export')).files.config.plugs).includes('Shelf left'), 'which plug is whose is in a backup');

    // ── tested, and switched by hand
    assert.deepEqual(await post('/api/plugs/test', { id: desk }), { status: 200, ok: true, on: true, watts: 97 }); const t = Date.now(), c = await post('/api/plugs/cycle', { id: right }); assert.deepEqual([c.ok, c.miners], [true, [id('nerd')]]); assert.ok(Date.now() - t < 5000, 'it answers when the power is off'); assert.equal(locked.m.on, false); assert.equal((await one('Shelf right')).doing, 'off');
    assert.equal((await post('/api/plugs/cycle', { id: right })).error, 'busy'); assert.ok(await until(async () => !(await one('Shelf right')).doing)); assert.equal(locked.m.on, true); assert.equal((await one('Shelf right')).on, true);
    assert.equal((await post('/api/plugs/cycle', { id: garage })).ok, true); assert.equal(cloud.all[0].m.on, false); assert.ok(await until(async () => !(await one('S19XP plug')).doing)); assert.equal(cloud.all[0].m.on, true);

    // ── the app is told to stop in those seconds (an update, say), then it is cut off without a word
    await post('/api/plugs/set', { id: left, seconds: 60 }); assert.equal((await post('/api/plugs/cycle', { id: left })).ok, true); assert.equal(plain.m.on, false); proc.kill('SIGTERM'); await new Promise((d) => proc.once('exit', d)); assert.equal(plain.m.on, true, 'it does not go before the plug is on');
    proc = start(); await up(); await until(async () => !(await one('Shelf left')).doing); assert.equal((await plugs()).length, 4, 'all of it is still there'); await post('/api/plugs/set', { id: left, seconds: 4 });
    await post('/api/plugs/set', { id: garage, seconds: 4 }); assert.equal((await post('/api/plugs/cycle', { id: garage })).ok, true); assert.equal(cloud.all[0].m.on, false); proc.kill('SIGKILL'); await new Promise((d) => proc.once('exit', d)); await wait(5000); assert.equal(cloud.all[0].m.on, false, 'nobody there to switch it on: this one has no clock of its own');
    proc = start(); assert.ok(await until(async () => cloud.all[0].m.on), 'the first thing it does'); await up(); assert.ok(await until(async () => !(await one('S19XP plug')).doing)); assert.equal(JSON.parse(fs.readFileSync(path.join(cfg, 'config.json'), 'utf8')).plugs.filter((p) => p.off).length, 0, 'and that is crossed out');
    assert.equal((await post('/api/plugs/test', { id: right })).ok, true, 'the login is still good');

    // ── Private mode: nothing leaves the house
    await post('/api/config', { privateMode: true }); assert.equal((await post('/api/plugs/find', { brand: 'govee' })).error, 'private'); assert.equal((await post('/api/plugs/cycle', { id: garage })).error, 'private'); assert.equal(cloud.all[0].m.on, true); assert.equal((await post('/api/plugs/test', { id: desk })).ok, true);
    // ── taken off again, and its login with the last one
    for (const p of [garage, left, right]) assert.equal((await post('/api/plugs/remove', { id: p })).ok, true); assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), {}); assert.deepEqual((await plugs()).map((p) => p.name), ['Desk']);
    // the switch in Settings
    assert.deepEqual((await post('/api/config', { care: { restart: true, power: true } })).careSettings, { restart: true, afterMin: 10, power: true });
    assert.ok(!/UnhandledPromise|TypeError|ReferenceError/.test(out), out.slice(-1500));
  } catch (e) { e.message += '\n--- the server said:\n' + out.split('\n').filter((l) => /plugs|care|rror/.test(l)).slice(-25).join('\n'); throw e; }
  finally { proc.kill('SIGKILL'); stopAll(); await wait(200); fs.rmSync(dir, { recursive: true, force: true }); }
});
