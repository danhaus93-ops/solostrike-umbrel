// Tests for the device API (api/src/device-api.js, 3.9.2).
//
//   cd danhaus93-solostrike/api && UMBREL_SRC=<dir> node --test ../../tests/api/test_device_api.js
//
// GET /api/device?key=<device key> gives gadgets that can't log in to Umbrel
// (a StackChan, an ESP32 screen) one small JSON and a sentence to speak.
// Umbrel's login lets that one path through (docker-compose.yml); the last
// tests check the rule against Umbrel's own matching code, fetched into
// UMBREL_SRC (CI does it, from github.com/getumbrel/umbrel at fixed tags):
//   auth-1.7.4.js                umbrelOS 1.7's app-proxy (utils/auth.js)
//   const-1.4.2.js               umbrelOS 1.2-1.4's app-proxy (utils/const.js);
//                                its proxy.js mounts the list with app.use()
//   app-gateway-2.1.0-beta.4.ts  umbrelOS 2.x's app gateway
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const API = path.join(ROOT, 'danhaus93-solostrike', 'api');
const D = require(path.join(API, 'src', 'device-api.js'));

const NOW = 1_765_650_000_000;
const ADDR = 'bc1qexampleexampleexampleexampleexample0';
const w = (name, o = {}) => ({ name: `${ADDR}.${name}`, status: 'online', hashrate: 1.2e12, hashrate1h: 1.1e12,
                               lastSeen: NOW - 4000, bestshare: 5e8, bestever: 9e8, ...o });
const base = (o = {}) => ({
  version: '3.9.2',
  hashrate: { current: 7.38e12 },
  workers: { a: w('rig1', { hashrate: 2.79e12 }), b: w('bitaxe', { hashrate: 1.3e12 }),
             c: w('rig2', { status: 'offline', hashrate: 0, lastSeen: NOW - 30 * 60000 }) },
  bestshare: 1.23e9,
  blocks: [],
  blockIssues: [],
  blockSubmit: null,
  network: { height: 980009, difficulty: 1.3468e14, hashrate: 1.0e21 },
  nodeInfo: { connected: true, peers: 11 },
  sync: { warn: false, progress: 1 },
  odds: { perDay: 0.0012, expectedDays: 830 },
  shares: { lastShareAt: NOW - 2000 },
  ...o,
});

// ── the JSON ──────────────────────────────────────────────────────────────────
test('pool, miners and node, with names but never the payout address', () => {
  const j = D.buildDeviceSummary(base(), { now: NOW, getLive: (n) => (n.endsWith('.bitaxe') ? { tempC: 61.6 } : null) });
  assert.equal(j.v, 1);
  assert.equal(j.pool.hashrate, 7.38e12);
  assert.equal(j.pool.hashrateText, '7.38 TH/s');
  assert.equal(j.pool.workersOnline, 2);
  assert.equal(j.pool.workersTotal, 3);
  assert.equal(j.pool.bestShare, 1.23e9);
  assert.equal(j.pool.lastShareAgoSec, 2);
  assert.deepEqual(j.workers.map((x) => [x.name, x.online]), [['rig1', true], ['bitaxe', true], ['rig2', false]]);
  assert.equal(j.workers[1].tempC, 62);
  assert.equal(j.workers[0].tempC, null);
  assert.equal(j.workers[2].lastShareAgoSec, 1800);
  assert.equal(j.node.connected, true);
  assert.equal(j.network.height, 980009);
  assert.ok(!JSON.stringify(j).includes(ADDR), 'no payout address anywhere');
  assert.ok(JSON.stringify(j).length < 4000, 'small enough for a microcontroller');
});

test('the sentence: mining, who is offline, best share', () => {
  const j = D.buildDeviceSummary(base(), { now: NOW });
  assert.equal(j.say, 'Mining at 7.4 terahash, 2 of 3 miners online. rig2 is offline. Best share 1.2 billion.');
});

test('the sentence puts trouble first', () => {
  const lost = { id: 'x', ack: false, title: 'Block 980,010 was rejected', height: 980010 };
  let j = D.buildDeviceSummary(base({ blockIssues: [lost, { ack: true, title: 'old' }] }), { now: NOW });
  assert.match(j.say, /^Warning: Block 980,010 was rejected\. Mining at/);
  assert.equal(j.alerts.lostBlocks, 1);
  assert.deepEqual(j.alerts.lostBlock, { title: 'Block 980,010 was rejected', height: 980010 });
  j = D.buildDeviceSummary(base({ blockSubmit: { status: 'retrying', since: NOW - 5000 } }), { now: NOW });
  assert.match(j.say, /^Warning: LoneStrike found a block and your Bitcoin node isn't answering\./);
  assert.equal(j.alerts.blockSubmitting, true);
  j = D.buildDeviceSummary(base({ nodeInfo: { connected: false } }), { now: NOW });
  assert.match(j.say, /^Your Bitcoin node isn't answering\./);
  j = D.buildDeviceSummary(base({ sync: { warn: true, progress: 0.873 } }), { now: NOW });
  assert.match(j.say, /^Your Bitcoin node is syncing, 87 percent\./);
});

test('a block found today is announced; an old one is only counted', () => {
  const blk = { height: 980005, hash: 'ab'.repeat(32), ts: NOW - 3600e3, finder: `${ADDR}.rig1` };
  let j = D.buildDeviceSummary(base({ blocks: [blk] }), { now: NOW });
  assert.match(j.say, /^LoneStrike found block 980,005!/);
  assert.deepEqual(j.pool.lastBlock, { height: 980005, hash: 'ab'.repeat(32), ts: NOW - 3600e3, finder: 'rig1' });
  j = D.buildDeviceSummary(base({ blocks: [{ ...blk, ts: NOW - 3 * 86400e3 }] }), { now: NOW });
  assert.ok(!/found block/.test(j.say));
  assert.equal(j.pool.blocksFound, 1);
});

test('no miners, all offline, several offline', () => {
  assert.match(D.buildDeviceSummary(base({ workers: {} }), { now: NOW }).say, /^No miners are connected\./);
  const off = (n) => w(n, { status: 'offline' });
  assert.match(D.buildDeviceSummary(base({ workers: { a: off('rig1') } }), { now: NOW }).say,
    /^No miners are mining; your miner is offline\./);
  assert.match(D.buildDeviceSummary(base({ workers: { a: off('rig1'), b: off('rig2') } }), { now: NOW }).say,
    /^No miners are mining; all 2 are offline\./);
  const many = { a: w('on1'), b: off('o1'), c: off('o2'), d: off('o3'), e: off('o4') };
  assert.match(D.buildDeviceSummary(base({ workers: many }), { now: NOW }).say, /1 of 5 miners online\. 4 miners are offline\./);
  const three = { a: w('on1'), b: off('o1'), c: off('o2'), d: off('o3') };
  assert.match(D.buildDeviceSummary(base({ workers: three }), { now: NOW }).say, /o1, o2 and o3 are offline\./);
});

test('names and numbers as they are spoken and shown', () => {
  assert.equal(D.shortName(`${ADDR}.rig1`), 'rig1');
  assert.equal(D.shortName(ADDR), 'bc1qex…ple0');
  assert.equal(D.shortName('rig7'), 'rig7');
  assert.equal(D.shortName(`${ADDR}.a\u0007b`), 'ab', 'control characters dropped');
  assert.equal(D.hashSpoken(7.38e12), '7.4 terahash');
  assert.equal(D.hashSpoken(270e9), '270 gigahash');
  assert.equal(D.hashSpoken(1.25e15), '1.3 petahash');
  assert.equal(D.countSpoken(1.23e9), '1.2 billion');
  assert.equal(D.countSpoken(345e6), '345 million');
  assert.equal(D.countSpoken(980), '980');
  assert.equal(D.hashText(1.3e12), '1.30 TH/s');
});

test('an empty state still answers', () => {
  const j = D.buildDeviceSummary({}, { now: NOW });
  assert.equal(j.pool.workersTotal, 0);
  assert.equal(j.say, 'No miners are connected.');
  assert.equal(j.node.connected, null, 'not yet asked: unknown, not down');
  const k = D.buildDeviceSummary({ nodeFailingSince: NOW - 60000 }, { now: NOW });
  assert.equal(k.node.connected, false, "asked and it didn't answer");
  assert.equal(k.say, "Your Bitcoin node isn't answering. No miners are connected.");
});

// ── the device key ────────────────────────────────────────────────────────────
test('the device key: off until made, its own file (0600), replaced, turned off', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dk-'));
  const file = path.join(dir, 'api-device-key');
  try {
    let k = D.createDeviceKeys(file);
    assert.equal(k.get(), null);
    assert.equal(k.matches(''), false);
    const first = k.create();
    assert.match(first, /^[0-9a-f]{64}$/);
    assert.equal(k.create(), first, 'create keeps a key that exists');
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    assert.equal(D.createDeviceKeys(file).get(), first, 'kept across a restart');
    assert.equal(k.matches(first), true);
    assert.equal(k.matches(first.toUpperCase()), false);
    assert.equal(k.matches(first.slice(1)), false);
    assert.equal(k.matches(undefined), false);
    const second = k.regenerate();
    assert.notEqual(second, first);
    assert.equal(k.matches(first), false, 'the old key stops working');
    k.off();
    assert.equal(k.get(), null);
    assert.equal(fs.existsSync(file), false);
    assert.equal(k.matches(second), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ── Umbrel's login: what the whitelist lets through ────────────────────────────
const compose = fs.readFileSync(path.join(ROOT, 'danhaus93-solostrike', 'docker-compose.yml'), 'utf8');
const RULES = (compose.match(/^\s*PROXY_AUTH_WHITELIST:\s*"?([^"\n]*)"?\s*$/m) || [])[1] || '';
const SRC = process.env.UMBREL_SRC;
const noSrc = !SRC && !process.env.CI && 'UMBREL_SRC not set (CI fetches Umbrel\'s code)';

// 3.9.14: the app's icons and manifest, which Safari and browsers ask for
// without cookies (a Home Screen icon, the web app manifest)
const ICONS = ['/manifest.webmanifest', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png', '/favicon-32.png'];
const THROUGH = ['/api/device?key=0123abcd', '/api/device', '/metrics',
                 ...ICONS, ...ICONS.map((p) => `${p}?v=2`)];
const LOGIN = ['/api/state', '/api/state?key=0123abcd', '/api/keys/device', '/api/keys/device?key=x', '/api/device-key',
               '/api/devices', '/api/webhooks', '/api/auth/key', '/', '/index.html', '/metricsx',
               '/icon-192.pngx', '/apple-touch-icon.png.bak', '/manifest.json', '/sw.js', '/coin.js', '/settings',
               '/assets/index.js', '/bch/icon-192.png', '/pickaxe-icon.png'];

test('the compose file lets /metrics, /api/device and the icons and manifest through, nothing else', () => {
  assert.deepEqual(RULES.split(/[, ]+/).filter(Boolean), ['/metrics', '/api/device', ...ICONS]);
});

// A function (or const) out of Umbrel's source, by name, types removed.
function extract(src, name) {
  const fn = new RegExp(`^(export )?(async )?function ${name}\\(`, 'm').exec(src);
  if (fn) {
    const end = src.indexOf('\n}\n', fn.index);
    return src.slice(fn.index, end + 2).replace(/^export /, '');
  }
  const c = new RegExp(`^const ${name} = .*$`, 'm').exec(src);
  if (c) return c[0];
  throw new Error(`${name} not found in Umbrel's source`);
}
const stripTypes = (code) => code
  .replace(/\((\s*[\w]+)\s*:\s*[\w[\]|' ]+/g, '($1')               // first parameter
  .replace(/,\s*([\w]+)\s*:\s*[\w[\]|' ]+(?=[,)=])/g, ', $1')      // the others
  .replace(/\)\s*:\s*[\w[\]| ]+\s*\{/g, ') {');                     // return types

test('umbrelOS 1.7 (app-proxy, exact paths): only those paths, the query string ignored', { skip: noSrc }, () => {
  const src = fs.readFileSync(path.join(SRC, 'auth-1.7.4.js'), 'utf8');
  const ctx = {};
  vm.runInNewContext(['normalisePath', 'normaliseRule', 'pathMatches'].map((n) => extract(src, n)).join('\n')
    + '\nthis.pathMatches = pathMatches;', ctx);
  const rules = RULES.split(/[, ]+/).filter(Boolean);
  // it is given Express's req.path, which has no query string
  const through = (url) => ctx.pathMatches(new URL(url, 'http://u').pathname, rules);
  for (const u of THROUGH) assert.equal(through(u), true, u);
  for (const u of LOGIN) assert.equal(through(u), false, u);
});

test('umbrelOS 1.2-1.4 (app-proxy, Express mounts): the paths and their subpaths only', { skip: noSrc }, async () => {
  const csrc = fs.readFileSync(path.join(SRC, 'const-1.4.2.js'), 'utf8');
  const ctx = {};
  vm.runInNewContext(`${extract(csrc, 'cleanHttpPaths')}\nthis.cleanHttpPaths = cleanHttpPaths;`, ctx);
  const express = require(path.join(API, 'node_modules', 'express'));
  const app = express();
  // as its proxy.js: app.use(CONSTANTS.PROXY_AUTH_WHITELIST, whitelist())
  app.use(ctx.cleanHttpPaths(RULES), (req, res, next) => { req.ignoreAuth = true; next(); });
  app.use((req, res) => res.end(req.ignoreAuth ? 'through' : 'login'));
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const get = (u) => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: srv.address().port, path: u }, (res) => {
      let b = '';
      res.on('data', (d) => { b += d; });
      res.on('end', () => resolve(b));
    }).on('error', reject);
  });
  try {
    for (const u of THROUGH) assert.equal(await get(u), 'through', u);
    for (const u of LOGIN) assert.equal(await get(u), 'login', u);
    // A mount covers its subpaths; the API has none under /api/device, and
    // anything else still needs LoneStrike's API key (only /api/device is exempt)
    assert.equal(await get('/api/device/x'), 'through');
    // the same for an icon's: nginx answers one with the page's public shell,
    // and every /api/ call from it still needs LoneStrike's API key
    assert.equal(await get('/icon-192.png/x'), 'through');
  } finally {
    srv.close();
  }
});

test('umbrelOS 2.x (app gateway): only those paths, the query string ignored', { skip: noSrc }, () => {
  const src = fs.readFileSync(path.join(SRC, 'app-gateway-2.1.0-beta.4.ts'), 'utf8');
  const names = ['paths', 'normalisePath', 'pathMatches', 'mergeSlashes', 'UNCERTAIN_READING', 'MOST_ESCAPE_LAYERS',
                 'ESCAPES', 'ESCAPES_EXCEPT_SLASH', 'decoded', 'skipsLogin'];
  const ctx = {};
  vm.runInNewContext(stripTypes(names.map((n) => extract(src, n)).join('\n'))
    + '\nthis.paths = paths; this.skipsLogin = skipsLogin;', ctx);
  const rules = ctx.paths(RULES);
  // as its isAuthorized: the URL up to the query string
  const through = (url) => ctx.skipsLogin(url.slice(0, url.includes('?') ? url.indexOf('?') : url.length), rules, []);
  for (const u of THROUGH) assert.equal(through(u), true, u);
  for (const u of LOGIN) assert.equal(through(u), false, u);
  assert.equal(through('/api/device/../state'), false, 'a dot segment needs the login');
  assert.equal(through('/icon-192.png/../api/state'), false, 'a dot segment needs the login');
});
