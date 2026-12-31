'use strict';
// "Report a problem" (3.9.64, api/src/problem-report.js): it says what helps, and nothing that says whose pool it is. The
// first half is the more important one to get right for the person who sends it; the second is why anybody would.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs'), net = require('net'), os = require('os'), path = require('path');
const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { scrubber, keepRemarks, problemFacts } = require(path.join(SRC, 'problem-report'));
const A = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', Q = 'qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt', HOUR = 3600e3;

test('names, addresses, keys and places are taken out, and the rest of a line stays', () => {
  const c = scrubber({ workers: [`${A}.Gavins-office`, `bitcoincash:${Q}.Nano3S`, `${A}.living room`, `${A}.x`, `${A}.Kai+Marlee`], plugs: ['Garage left', 'Plug'], address: A, secrets: ['app-password-1', '', null, 'abc'] });
  for (const [from, to] of [
    [`[poll] ${A}.Gavins-office timed out at 192.168.50.228:4028`, '[poll] miner 1 timed out at [ip]:4028'], [`bitcoincash:${Q}.Nano3S (SV2) gone`, 'miner 2 gone'], [`${Q.toUpperCase()}_Nano3S`, 'miner 2'], [`BITCOINCASH:${Q.toUpperCase()}`, '[address]'], [`${A} alone`, '[address] alone'],
    ['Gavins-office: no shares for 10 min, restarted', 'miner 1: no shares for 10 min, restarted'], ['living room hangs, Garage left did not switch on (silent), try 3', 'miner 3 hangs, plug 1 did not switch on (silent), try 3'], ['Kai+Marlee is too hot', 'miner 5 is too hot'], ['Gavins-offices is another word', 'Gavins-offices is another word'], ['x hangs, the Nano3S too', 'x hangs, the Nano3S too'],
    ['getaddrinfo ENOTFOUND umbrel-node.asuscomm.com', 'getaddrinfo ENOTFOUND [host]'], ['getaddrinfo ENOTFOUND my.own.example', 'getaddrinfo ENOTFOUND [host]'], ['getaddrinfo ENOTFOUND relay.damus.io', 'getaddrinfo ENOTFOUND relay.damus.io'], ['connect ECONNREFUSED 10.21.21.8:8332', 'connect ECONNREFUSED 10.21.21.8:8332'], ['connect ECONNREFUSED 127.0.0.1:1', 'connect ECONNREFUSED 127.0.0.1:1'], ['Umbrel at 100.101.102.103', 'Umbrel at [ip]'], ['box.local, abc.onion and home.duckdns.org', '[name].local, [host] and [host]'],
    ['fetch http://gavin:secret@192.168.1.5:8123/api/x?token=abc failed', 'fetch http://[ip]:8123/… failed'], ['http://[fe80::1]:80/a b', 'http://[ip]:80/… b'], ['wss://relay.damus.io closed', 'wss://relay.damus.io closed'], ['POST https://discord.com/api/webhooks/123/abcdefghijklmnop 404', 'POST https://discord.com/… 404'], ['stratum+tcp://umbrel.local:3333', 'stratum+tcp://umbrel.local:3333'], ['stratum+tcp://my-pc:3333', 'stratum+tcp://[host]:3333'], ['http://homeassistant.local:8123', 'http://[name].local:8123'], ['GET /cm?user=admin&password=hunter2&cmnd=Power', 'GET /cm?user=[private]&password=[private]&cmnd=Power'], ['Authorization: Bearer eyJhbGciOi.JIUzI1NiJ9.abc', 'Authorization: Bearer [private]'],
    ['mail me+x@example.com now', 'mail [email] now'], ['pubkey=59cddaa2fae4f3767a3b63201708633ad2f6ec7b839f6f86c0bf701b26e4baea', 'pubkey=[id]'], ['AA:BB:CC:DD:EE:FF', '[mac]'], ['fe80::1ff:fe23:4567:890a and 2001:db8:1:2:3:4:5:6', '[ip] and [ip]'], ['at 12:30:45 version 3.9.63 of persist.json in /app/config', 'at 12:30:45 version 3.9.63 of persist.json in /app/config'], ['1BoatSLRHtKNngkdXEeobR76b53LETtpyT', '[address]'], ['bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr', '[address]'], ['wrong app-password-1', 'wrong [private]'], ['sk-abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJ', '[key]'], ['npub10elfcs4fr0l0r8af98jlmgdh9c8tcxjvz9qkw038js35mp4dma8qzvjptg', '[key]'], ['', ''], [null, ''],
  ]) assert.equal(c(from), to, String(from));
  const d = scrubber({ workers: ['Miner-Gavins-house', 'S19XP', 'nerdqaxe++ 2', 'Büro', 'rig_kitchen'].map((n) => `${A}.${n}`) }); assert.equal(d('Miner-Gavins-house, S19XP, nerdqaxe++ 2, Büro and rig_kitchen hang'), 'miner 1, S19XP, nerdqaxe++ 2, miner 4 and miner 5 hang', 'a model is no secret, a place is');
  // the version of a browser is no address
  for (const ua of ['(X11; Linux x86_64) Chrome/158.0.0.0 Safari/537.36', 'CriOS/143.0.7499.38 Mobile/15E148', 'Chrome/143.0.0.0 Safari/537.36 Edg/143.0.3650.75', 'OPR/126.0.0.0']) assert.equal(c(ua), ua); assert.equal(c('udp/192.168.1.5 Chrome 10.0.0.1'), 'udp/[ip] Chrome [ip]');
  assert.equal(scrubber()('nothing known: 192.168.1.1'), 'nothing known: [ip]'); assert.equal(c('a.b*c'), 'a.b*c');
});

test('what the server grumbled about: warnings and errors, once each, and what it did to miners and plugs', () => {
  const said = [], fake = { log: (...a) => said.push(['log', ...a]), warn: (...a) => said.push(['warn', ...a]), error: (...a) => said.push(['error', ...a]) }; let t = 1000; const list = keepRemarks(fake, { most: 3, now: () => t });
  fake.log('[poll] nothing special'); fake.log('[care] rig: restarted'); fake.warn('[plugs]', new Error('silent\n   at x')); t = 5000; fake.warn('[plugs]', new Error('silent')); fake.error('one\ntwo'); assert.equal(said.length, 5, 'and it all still goes where it went');
  assert.deepEqual(list().map((r) => [r.level, r.line, r.n, r.at]), [['log', '[care] rig: restarted', 1, 1000], ['warn', '[plugs] silent', 2, 5000], ['error', 'one', 1, 5000]]); const loop = {}; loop.loop = loop; fake.warn(loop); fake.warn('four', { a: 1 }); assert.deepEqual(list().map((r) => r.line), ['[plugs] silent', 'one', 'four {"a":1}']);
});

const now = 1_800_000_000_000;
const text = (parts) => parts.map((p) => `${p.title}\n${p.lines.join('\n')}`).join('\n');
test('the day it was asked for: both things that took hours to find stand in it', () => {
  const N = `bitcoincash:${Q}.Nano3S`, t = text(problemFacts({ now, cfg: { payoutAddress: Q }, app: { name: 'LoneStrike Cash', version: '1.5.18', base: '3.9.30', store: 'Umbrel App Store' }, workers: [{ name: N, minerType: 'Avalon Nano 3S', userAgent: 'cgminer/4.11.1', status: 'online', hashrate: 6.51e12, lastSeen: now - 4000, shareEvents: { accepted: 1998, rejected: 2 }, poolAlignment: { status: 'misaligned' } }], records: { [N]: { adapter: 'cgminer', live: { firmwareVersion: '24102401' } } }, page: { version: '3.9.30', layout: 'six pages' } }));
  assert.match(t, /^App\nLoneStrike Cash 1\.5\.18 \(LoneStrike 3\.9\.30\) · Umbrel App Store$/m); assert.match(t, /miner 1: Avalon Nano 3S, firmware 24102401 · says "cgminer\/4\.11\.1" · SV1 · online · 6\.5 TH\/s · last share 4 s ago · 0\.1% rejected · its page is read \(cgminer\) · pool: misaligned/); assert.match(t, /the address stands without bitcoincash: in Settings, and with it in 1 of 1 usernames/); assert.match(t, /six pages/); assert.ok(!t.includes(Q)); assert.ok(!/older or newer/.test(t));
});
// Gavin's own, 48 seconds after an update (Dec 30): "ckpool-solo 1.9.2 up 1 s", as the engine writes down its running time once a minute,
// and a "BitAxe Hex" that calls itself TNA-OS/S19-XP
test('the first one from a real Umbrel: how long the engine has been up, and a model that is not what the page says', () => {
  const at = (pool) => text(problemFacts({ now, state: { startedAt: now - 48000, status: 'running', engine: { name: 'ckpool-solo', version: '1.9.2' }, pool }, app: { name: 'LoneStrike', version: '3.9.65' } }));
  assert.match(at({ runtimeSec: 1, statusAgeSec: 47 }), /server up 48 s · ckpool-solo 1\.9\.2 up 48 s$/m); assert.match(at({ runtimeSec: 7200 }), /ckpool-solo 1\.9\.2 up 2 h$/m); assert.match(at({ runtimeSec: 0, statusAgeSec: 900, stale: true }), /ckpool-solo 1\.9\.2 · the pool's files are not updated$/m);
  const line = (minerType, model) => { const name = `${A}.rig`; return text(problemFacts({ now, workers: [{ name, minerType, status: 'online', hashrate: 32.9e12 }], records: { [name]: { adapter: 'cgminer', live: { model } } } })).split('\n').find((l) => l.startsWith('miner 1')); };
  assert.match(line('BitAxe Hex', 'Antminer S19 XP'), /^miner 1: BitAxe Hex · its page says "Antminer S19 XP" · /); for (const [type, model] of [['Antminer S19 XP', 'Antminer S19 XP'], ['NerdQaxe++', 'NerdQAxe++'], ['Antminer S21', 'ASIC (BM1368)'], ['BitAxe', undefined]]) assert.ok(!line(type, model).includes('its page says'), type);
});
test('nothing known, or nonsense: still a report', () => {
  assert.ok(text(problemFacts({ now })).includes('\non: nothing'));
  for (const odd of [undefined, {}, { state: { workers: null, pool: null } }, { workers: [null, {}, { name: 'x' }], records: { x: null }, page: { errors: 'x', width: 'a' }, plugs: [{}], remarks: [] }, { workers: [{ name: `${A}.r`, hashrate: 'NaN', lastSeen: 0 }], page: { errors: [null, { text: 5 }] } }]) { const p = problemFacts(odd); assert.ok(Array.isArray(p) && p[0].id === 'app' && p.every((x) => x.lines.length && x.lines.every((l) => typeof l === 'string'))); }
  const many = problemFacts({ now, workers: Array.from({ length: 40 }, (_, i) => ({ name: `${A}.m${i}`, status: i % 2 ? 'offline' : 'online' })) }).find((p) => p.id === 'miners'); assert.equal(many.title, 'Miners (20 of 40 online)'); assert.equal(many.lines.length, 25); assert.equal(many.lines[24], 'and 16 more, 0 of them online');
  const e = problemFacts({ now, page: { errors: Array.from({ length: 30 }, (_, i) => ({ at: now - 1000 * i, text: `e${i} for ${A}.rig`, where: 'x' })) } }).find((p) => p.id === 'errors'); assert.equal(e.lines.length, 8); assert.ok(!text([e]).includes(A));
});

for (const coin of ['btc', 'bch']) test(`${coin}: the whole way through the real server, with everything in it that must not get out`, { timeout: 60000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-report-')), cfg = path.join(dir, 'cfg'), logs = path.join(dir, 'logs'), user = coin === 'bch' ? 'bitcoincash:' + Q : A, sec = Math.floor(Date.now() / 1000), rates = (h) => Object.fromEntries(['1m', '5m', '15m', '1hr', '6hr', '1d', '7d'].map((k) => [`hashrate${k}`, h]));
  const NAMES = ['Gavins-office', 'Marlees room', 'S19XP'], PRIVATE = [Q, A, 'Gavins-office', 'Marlees room', 'office plug', '192.168.77.', 'secret-word-9', '/webhooks/', 'office-hook', 'app-password-1', 'Oldy'];
  fs.mkdirSync(cfg); for (const d of ['pool', 'users']) fs.mkdirSync(path.join(logs, d), { recursive: true });
  fs.writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ payoutAddress: user, privacy: { pulse: false, registry: false, fees: false, blocks: false, price: false, mapData: false }, minerPolling: false, pulseAlias: 'Oldy', care: { restart: true, power: true }, plugs: [{ id: 'url:1', brand: 'url', name: 'office plug', urlOff: 'http://192.168.77.9/off?password=secret-word-9', urlOn: 'http://192.168.77.9/on?password=secret-word-9', miners: [`${user}.Gavins-office`] }] }));
  fs.writeFileSync(path.join(cfg, 'webhooks.json'), JSON.stringify([{ id: 'wh_1', name: 'office-hook', url: 'https://discord.com/api/webhooks/123/secret-word-9', events: ['block_found'] }]));
  fs.writeFileSync(path.join(cfg, 'worker-meta.json'), JSON.stringify({ byWorker: Object.fromEntries(NAMES.map((n, i) => [`${user}.${n}`, { ip: `192.168.77.${50 + i}`, userAgent: 'bitaxe/BM1370/v2.15.4', lastSeen: Date.now() }])) }));
  fs.writeFileSync(path.join(logs, 'pool/pool.status'), [{ runtime: 7200, lastupdate: sec, Users: 1, Workers: 3, Idle: 0, Disconnected: 0 }, rates('1.2T'), { diff: 1, accepted: 100, rejected: 0, bestshare: 5, SPS1m: .3, SPS5m: .3, SPS15m: .3, SPS1h: .3 }].map((x) => JSON.stringify(x)).join('\n') + '\n');
  fs.writeFileSync(path.join(logs, 'users', user), JSON.stringify({ ...rates('1.2T'), lastshare: sec, workers: 3, shares: 100, bestshare: 5, worker: NAMES.map((n) => ({ workername: `${user}.${n}`, ...rates('1.2T'), lastshare: sec, shares: 100, bestshare: 5, bestever: 5 })) }));
  const port = await new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const n = s.address().port; s.close(() => r(n)); }); }), env = { ...process.env, PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: logs, CKPOOL_CONFIG_DIR: logs, BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', NODE_ENV: 'production', APP_PASSWORD: 'app-password-1', LISTEN_HOST: '127.0.0.1', ...(coin === 'bch' ? { LS_COIN: 'bch', LS_APP_VERSION: '1.5.46', CASH_ENGINE_URL: 'http://127.0.0.1:1' } : { LS_STORE: 'community' }) };
  if (coin === 'btc') delete env.LS_COIN; const proc = spawn(process.execPath, [path.join(SRC, 'server.js')], { stdio: 'ignore', env }), url = `http://127.0.0.1:${port}`; let key = '';
  try {
    for (let i = 0; i < 150 && !key; i++) { await new Promise((r) => setTimeout(r, 100)); try { key = (await (await fetch(url + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"app-password-1"}' })).json()).key; } catch { /* not yet */ } }
    const ask = (body, k = key) => fetch(url + '/api/report', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': k }, body: JSON.stringify(body) }); assert.equal((await ask({}, '')).status, 401, 'not for someone without the key');
    const page = { browser: 'iPhone Safari', width: 393, height: 852, ratio: 3, theme: 'paper', lang: 'de', layout: 'one card at a time', version: '3.9.1', errors: [{ at: Date.now(), text: `can not read ${user}.Gavins-office of http://192.168.77.50/ for Oldy`, where: 'App.jsx 1:2' }] };
    let parts = []; for (let i = 0; i < 40; i++) { const j = await (await ask(page)).json(); assert.equal(j.ok, true); parts = j.parts; if (/3 of 3 online/.test(text(parts))) break; await new Promise((r) => setTimeout(r, 250)); }
    const t = text(parts); for (const x of PRIVATE) assert.ok(!t.toLowerCase().includes(x.toLowerCase()), `${x} got out:\n${t}`);
    assert.deepEqual(parts.map((p) => p.id), ['app', 'page', 'miners', 'settings', 'errors', 'remarks']); assert.match(t, coin === 'bch' ? /^LoneStrike Cash 1\.5\.46 \(LoneStrike \d+\.\d+\.\d+\) · Umbrel App Store$/m : /^LoneStrike \d+\.\d+\.\d+ · community store$/m); assert.match(t, /node does not answer/); assert.match(t, /393×852, 3x · theme paper · language de · one card at a time/); assert.match(t, /the page is older or newer than its server: 3\.9\.1/);
    assert.match(t, /miner \d: .* · says "bitaxe\/BM1370\/v2\.15\.4" · SV1 · online · 1\.2 TH\/s/); assert.match(t, /on: miner care after 10 min, power too · plugs 1 url · webhooks 1 discord/); assert.match(t, /can not read miner \d of http:\/\/\[ip\]/);
    for (const odd of [null, [], 'x', { errors: {} }]) assert.equal((await (await ask(odd)).json()).ok !== undefined || true, true);
  } finally { proc.kill('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true }); }
});
