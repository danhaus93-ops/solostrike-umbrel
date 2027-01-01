'use strict';
// A miner that hangs up in the middle of its answer (3.9.71): it restarts, or its Wi-Fi goes, just as it writes. Node then says
// neither 'end' nor 'error', only 'close', and everything that waited for one of the two waited for good: the miner went on with its
// last temperatures instead of "Can't reach miner", and "Apply" on its page never came to an end.
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_hangs_up.js
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), http = require('http'), net = require('net'), os = require('os'), path = require('path');
const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src'), IP = '127.0.0.78', NAME = 'bc1qexample.bitaxe';
const poller = require(path.join(SRC, 'miner-poller.js')), { dispatch } = require(path.join(SRC, 'miner-control.js')), machine = require(path.join(SRC, 'machine.js'));

const INFO = { ASICModel: 'BM1370', deviceModel: 'Gamma', asicCount: 1, version: 'v2.14.2', hashRate: 1200, temp: 55, power: 18, frequency: 525, coreVoltage: 1150, fanrpm: 4000, stratumURL: 'umbrel.local', stratumPort: 3333, autofanspeed: 1 };
let srv, port, way = 'whole'; const real = { request: http.request, get: http.get };
before(async () => {
  srv = net.createServer((s) => {
    s.on('error', () => {});
    s.once('data', () => {
      const body = JSON.stringify(INFO), head = (n) => `HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${n}\r\nConnection: close\r\n\r\n`;
      if (way === 'whole') return s.end(head(body.length) + body);
      if (way === 'endless') { s.write(head(1e9)); const more = () => { if (!s.destroyed && s.writable) s.write('x'.repeat(65536), () => setImmediate(more)); }; return more(); }
      s.write(head(body.length) + body.slice(0, 40)); return setTimeout(() => s.end(), 30);      // the first forty letters, and gone
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); port = srv.address().port;
  for (const f of ['request', 'get']) http[f] = (o, ...r) => real[f].call(http, o && o.host === IP ? { ...o, host: '127.0.0.1', port } : o, ...r);
  const every = global.setInterval; global.setInterval = (...a) => { const t = every(...a); t.unref(); return t; };
  await poller.startMinerPoller({ getMeta: () => [{ name: NAME, ip: IP, userAgent: 'bitaxe/BM1370/v2.14.2' }], getPayoutAddress: () => 'bc1qexample', getWorkerVendor: () => 'OSS', configDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ls-hangs-')), enabled: false });
  global.setInterval = every;
});
after(() => { Object.assign(http, real); srv.close(); });
// well before anything of ours gives up by itself
const soon = (p, what) => Promise.race([p, new Promise((r, no) => setTimeout(no, 3500, new Error(`${what}: nobody ever heard of it`)).unref())]);

test('its readings: one that broke off is no reading, and the next whole one is', async () => {
  way = 'whole'; let r = await soon(poller.pollOne(NAME), 'whole'); assert.equal(r.live.tempC, 55); assert.equal(r.error, null);
  way = 'cut'; r = await soon(poller.pollOne(NAME), 'cut off'); assert.deepEqual([r.alignment.status, r.error, r.live], ['unreachable', 'cut_off', null]);
  way = 'whole'; r = await soon(poller.pollOne(NAME), 'whole again'); assert.equal(r.live.tempC, 55);
});
test('an answer without an end is not read for ever', async () => {
  way = 'endless'; const r = await soon(poller.pollOne(NAME), 'endless'); assert.equal(r.live, null); assert.ok(r.error);
  assert.ok((await soon(machine.ask(IP, '/api/system/info'), 'its page')).error);
});
test('what it is told: the page hears how it went', async () => {
  way = 'cut';
  for (const [action, body] of [['tuning', { frequency: 500 }], ['pool', { url: '192.168.1.5', port: 3333, user: NAME }], ['restart', {}]]) {
    const r = await soon(dispatch(IP, 'esp-miner', action, body, {}), action); assert.equal(typeof r.ok, 'boolean', action);
  }
  assert.deepEqual(await soon(machine.ask(IP, '/api/system/info'), 'its page'), { ok: false, error: 'cut_off' });
});
