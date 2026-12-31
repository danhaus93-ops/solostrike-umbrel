'use strict';
// Any name will do (3.9.57). Gavin: "Make sure any name will be accepted?"
//   - a worker's own name is what stands after the address, whatever it is made of: blanks, any alphabet, dots, a slash.
//     The server and the pages have the same rule for it (api/src/worker-name.js, ui/src/workerName.js)
//   - the engine's log tells who came from where; a name with blanks in it was not found there
//   - the engine's part is tests/engine/test_engine.py, and the pages' is tests/ui/test_names_browser.py
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const APP = path.resolve(__dirname, '../../danhaus93-solostrike'), SRC = path.join(APP, 'api', 'src');
const { ownName } = require(path.join(SRC, 'worker-name.js'));
const A = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', Q = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt', OLD = '1BoatSLRHtKNngkdXEeobR76b53LETtpyT';

test("a worker's own name: what stands after the address, on the server and on the pages", async () => {
  const ui = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'workerName.js')).href);
  for (const [full, own] of [
    [`${A}.rig1`, 'rig1'], [`${A}_rig1`, 'rig1'], [`${OLD}.rig1`, 'rig1'], [`${Q}.rig1`, 'rig1'], [`${Q}_rig1`, 'rig1'], [`${Q.slice(12)}_rig1`, 'rig1'],
    [`${A}.rig.1`, 'rig.1'], [`${A}.my_rig`, 'my_rig'], [`${A}_my.rig`, 'my.rig'], [`${A}.Living Room`, 'Living Room'], [`${A}.1/2, left`, '1/2, left'],
    [`${A}.Büro`, 'Büro'], [`${A}.矿工🔥`, '矿工🔥'], [`${A}.NerdOCTAXE-γ`, 'NerdOCTAXE-γ'], [`${A}.constructor`, 'constructor'], [`${A}..`, '.'], [`${A}._`, '_'],
    // nothing after the address: the address; nothing before the name: all of it
    [A, A], [`${A}.`, A], [`${A}_`, A], [`${A}. `, A], ['rig', 'rig'], ['living_room', 'living_room'], ['living_room.2', '2'], ['', ''], [null, ''], [undefined, ''],
  ]) { assert.equal(ownName(full), own, `server: ${full}`); assert.equal(ui.ownName(full), own, `pages: ${full}`); }
});

test('alerts, the little screen and the rentals say it so, too', () => {
  const { shortWorker } = require(path.join(SRC, 'webhooks.js')), { shortName } = require(path.join(SRC, 'device-api.js'));
  for (const say of [shortWorker, shortName]) { assert.equal(say(`${A}.Living Room 1/2`), 'Living Room 1/2'); assert.equal(say(`${A}_garage`), 'garage'); assert.equal(say(`${A}.矿工`), '矿工'); }
  assert.equal(shortName(A), 'bc1qar…5mdq'); assert.equal(shortName(`${A}.`), 'bc1qar…5mdq');
});

test('and the model is told by it, however it is joined to the address', () => {
  const { detectMiner } = require(path.join(SRC, 'miner-detect.js'));
  for (const name of [`${A}.s19xp`, `${A}_s19xp`, `${A}.garage.s19xp`]) assert.equal(detectMiner(name).type, 'Antminer S19 XP', name);
  assert.equal(detectMiner(`${A}.NerdOCTAXE-γ`).type, 'NerdOctaxe'); assert.equal(detectMiner(A).type, null); assert.equal(detectMiner(`${A}.矿工`).type, null);
});

test('the engine’s log says where each came from, whatever its name, also in two pieces', () => {
  const names = ['plain', 'Living Room', 'two  spaces', 'left, 2nd shelf 1/2', 'Büro', '矿工🔥', 'NerdOCTAXE-γ', "it's \"mine\"", '100% <b>', 'as user x', 'worker 7 as user 9', 'x'.repeat(200)];
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-names-')), logs = path.join(d, 'logs'), cfg = path.join(d, 'cfg'); fs.mkdirSync(logs); fs.mkdirSync(cfg);
  const line = (n, i) => `[2026-12-28 08:48:12.${100 + i}] Authorised client ${i} 192.168.1.${10 + i} worker ${A}.${n} as user ${A}\n`, half = names.length / 2;
  const gone = (n, i) => `[2026-12-28 08:48:13.${100 + i}] Dropped client ${i} 192.168.1.${10 + i} user ${A} worker ${A}.${n} ${i % 2 ? 'lazily' : ''}\n`;
  fs.writeFileSync(path.join(logs, 'ckpool.log'), names.slice(0, half).map(line).join('') + gone(names[1], 1));
  const later = Buffer.from(names.slice(half).map((n, i) => line(n, half + i)).join('')), cut = later.indexOf(Buffer.from('γ')) + 1;      // in the middle of a letter
  const script = `
    const ua = require(${JSON.stringify(path.join(SRC, 'ua-tailer.js'))}), fs = require('fs'), log = ${JSON.stringify(path.join(logs, 'ckpool.log'))}, later = Buffer.from(${JSON.stringify(later.toString('base64'))}, 'base64');
    ua.startUaTailer({ configDir: ${JSON.stringify(cfg)}, logDir: ${JSON.stringify(logs)} });
    setTimeout(() => fs.appendFileSync(log, later.subarray(0, ${cut})), 1500);
    setTimeout(() => fs.appendFileSync(log, later.subarray(${cut})), 4000);
    setTimeout(() => { console.log('RESULT ' + JSON.stringify(ua.getAllMeta().map((m) => [m.name, m.ip]))); process.exit(0); }, 7000);`;
  const r = spawnSync(process.execPath, ['-e', script], { env: { ...process.env, CONFIG_DIR: cfg }, encoding: 'utf8', timeout: 30000 }), said = (r.stdout || '').split('\n').find((l) => l.startsWith('RESULT '));
  assert.ok(said, `no result: ${r.stdout}\n${r.stderr}`); fs.rmSync(d, { recursive: true, force: true });
  assert.deepEqual(JSON.parse(said.slice(7)), names.map((n, i) => [`${A}.${n}`, `192.168.1.${10 + i}`]));
});

// 3.9.66, from GitHub's code scan (its finding 9). A miner called "constructor" was not shown: every object has something of that name
// already, so it was taken for one that is known, and its numbers were written into JavaScript's own parts. "__proto__" would have put them
// into every object there is; the engines turn a name away that begins with a line, and it had to come with the app's key otherwise
test('names that JavaScript has for itself are names like any other', { timeout: 60000 }, async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
  const cfg = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-names-')), logs = path.join(cfg, 'logs'), sec = Math.floor(Date.now() / 1000), rates = Object.fromEntries(['1m', '5m', '15m', '1hr', '6hr', '1d', '7d'].map((k) => [`hashrate${k}`, '1.2T'])), NAMES = [`${A}.rig`, 'constructor', '__proto__', 'toString'];
  for (const d of ['pool', 'users', '000eea00']) fs.mkdirSync(path.join(logs, d), { recursive: true });
  fs.writeFileSync(path.join(cfg, 'persist.json'), JSON.stringify({ payoutAddress: A, setupComplete: true, shareStatsStartedAt: Date.now() - 1e6 }).replace('{', `{"shareCounters":{"__proto__":{"accepted":3,"sdiffSum":3000,"lastShareAt":${Date.now()}}},`));      // three of them from before the restart
  fs.writeFileSync(path.join(logs, 'pool/pool.status'), [{ runtime: 7200, lastupdate: sec, Users: 1, Workers: 4, Idle: 0, Disconnected: 0 }, rates, { diff: 1, accepted: 100, rejected: 0, bestshare: 5, SPS1m: .3, SPS5m: .3, SPS15m: .3, SPS1h: .3 }].map((x) => JSON.stringify(x)).join('\n') + '\n');
  fs.writeFileSync(path.join(logs, 'users', A), JSON.stringify({ ...rates, lastshare: sec, workers: 4, shares: 100, bestshare: 5, worker: NAMES.map((workername) => ({ workername, ...rates, lastshare: sec, shares: 100, bestshare: 5, bestever: 5 })) }));
  fs.writeFileSync(path.join(cfg, 'spy.js'), `require('http').createServer((q, r) => { const every = []; for (const k in {}) every.push(k); r.end(JSON.stringify({ every, itself: Object.keys(Object), text: Object.keys(Object.prototype.toString) })); }).listen(Number(process.env.SPY), '127.0.0.1');`);
  const port = await free(), spy = await free(), env = { ...process.env, PORT: String(port), SPY: String(spy), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: logs, CKPOOL_CONFIG_DIR: logs, BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', NODE_ENV: 'production', APP_PASSWORD: 'secret-of-the-app' }; delete env.LS_COIN;
  const p = spawn(process.execPath, ['-r', path.join(cfg, 'spy.js'), path.join(SRC, 'server.js')], { env, stdio: 'ignore' }), url = `http://127.0.0.1:${port}`, clean = async (what) => assert.deepEqual(await (await fetch(`http://127.0.0.1:${spy}/`)).json(), { every: [], itself: [], text: [] }, what);
  try {
    let key = ''; for (let i = 0; i < 150 && !key; i++) { await wait(200); try { key = (await (await fetch(url + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"secret-of-the-app"}' })).json()).key; } catch { /* not yet */ } }
    const headers = { 'content-type': 'application/json', 'x-api-key': key }, miners = async () => ((await (await fetch(url + '/api/state', { headers })).json()).workers || []);
    for (let i = 0; i < 60 && (await miners()).length < 4; i++) await wait(250); assert.deepEqual((await miners()).map((w) => w.name).sort(), [...NAMES].sort()); await clean('the list of miners');
    fs.writeFileSync(path.join(logs, '000eea00/00000001.sharelog'), NAMES.map((workername) => JSON.stringify({ workinfoid: 1, clientid: 1, diff: 1000, sdiff: 5000, hash: 'x', result: true, errn: 0, createdate: `${sec},0`, createinet: '0.0.0.0:3333', workername, username: A })).join('\n') + '\n');
    const counted = async () => (await miners()).filter((w) => w.shareEvents && w.shareEvents.accepted === (w.name === '__proto__' ? 4 : 1)).length; for (let i = 0; i < 100 && (await counted()) < 4; i++) await wait(250); assert.equal(await counted(), 4, JSON.stringify((await miners()).map((w) => [w.name, w.shareEvents && w.shareEvents.accepted]))); await clean('their shares');
    for (const worker of ['__proto__', 'constructor', 'hasOwnProperty', 'nobody']) assert.equal((await fetch(url + '/api/reset-best-diff', { method: 'POST', headers, body: JSON.stringify({ worker }) })).status, 200, worker); await clean('a best share that starts over');
  } finally { p.kill('SIGKILL'); fs.rmSync(cfg, { recursive: true, force: true }); }
});
