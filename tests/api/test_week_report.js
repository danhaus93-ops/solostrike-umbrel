// The week in one message (3.9.51): api/src/week-report.js, its words in webhooks.js and its chart in
// week-chart.js.
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_week_report.js
//
// It comes on Sundays at 6 pm where the pool's owner lives, once, and with the numbers of that week.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const R = require(path.join(SRC, 'week-report.js')), H = require(path.join(SRC, 'webhooks.js')), { weekChart, W, H: TALL } = require(path.join(SRC, 'week-chart.js'));
const { LANGS } = require(path.join(SRC, 'say.js'));
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, G = 1e9, CHI = 'America/Chicago', A = 'bc1qexample';
const at = (s) => Date.parse(s);

test('a time zone is one the clock knows', () => {
  for (const z of ['America/Chicago', 'Europe/Berlin', 'Asia/Kolkata', 'UTC', 'America/Argentina/Buenos_Aires']) assert.ok(R.zoneOf(z), z);
  for (const z of ['', 'Mars/Base', 'x'.repeat(80), '../etc', 7, null, undefined, {}, 'America/Chicago\n']) assert.equal(R.zoneOf(z), null, JSON.stringify(z));
});

test('midnight and Monday are those of the zone, through the changes of the clocks', () => {
  assert.equal(R.midnight(at('2026-12-27T18:00:00-06:00'), CHI), at('2026-12-27T00:00:00-06:00')); assert.equal(R.monday(at('2026-12-27T18:00:00-06:00'), CHI), at('2026-12-21T00:00:00-06:00'));
  assert.equal(R.monday(at('2026-12-21T00:00:00-06:00'), CHI), at('2026-12-21T00:00:00-06:00'));
  assert.equal(R.monday(at('2026-03-08T18:00:00-05:00'), CHI), at('2026-03-02T00:00:00-06:00')); assert.equal(R.midnight(at('2026-11-01T18:00:00-06:00'), CHI), at('2026-11-01T00:00:00-05:00'));
  assert.equal(R.midnight(at('2026-12-27T01:00:00+05:45'), 'Asia/Kathmandu'), at('2026-12-27T00:00:00+05:45')); assert.equal(R.midnight(at('2026-04-05T18:00:00+12:00'), 'Pacific/Auckland', 1), at('2026-04-04T00:00:00+13:00'));
});

test('due on Sunday at 6 pm there, once; by Monday noon if the app was off', () => {
  const s = R.createSchedule(), due = (t, z = CHI) => s.due(at(t), z);
  assert.equal(due('2026-12-27T17:59:00-06:00'), null); const d = due('2026-12-27T18:00:30-06:00'); assert.equal(d.day, '2026-12-27'); assert.equal(d.until, at('2026-12-27T18:00:30-06:00'));
  assert.equal(due('2026-12-27T18:01:00-06:00'), null); assert.equal(due('2026-12-28T09:00:00-06:00'), null); assert.equal(due('2026-12-30T18:00:00-06:00'), null); assert.equal(due('2027-01-03T18:00:00-06:00').day, '2027-01-03');
  // six in the evening is another moment elsewhere
  const b = R.createSchedule(); assert.equal(b.due(at('2026-12-27T18:00:00+01:00') - 1000, 'Europe/Berlin'), null); assert.equal(b.due(at('2026-12-27T18:00:00+01:00'), 'Europe/Berlin').day, '2026-12-27');
  // off on Sunday evening: on Monday morning, up to midnight; after noon it is old news
  const off = R.createSchedule({ last: '2026-12-20' }), m = off.due(at('2026-12-28T07:30:00-06:00'), CHI); assert.deepEqual([m.day, m.until], ['2026-12-27', at('2026-12-28T00:00:00-06:00')]);
  assert.equal(R.createSchedule({ last: '2026-12-20' }).due(at('2026-12-28T12:00:00-06:00'), CHI), null);
  // kept over a restart
  assert.equal(R.createSchedule({ last: s.last }).due(at('2027-01-03T20:00:00-06:00'), CHI), null);
});

const NOW = at('2026-12-27T18:00:30-06:00');
function pool(over = {}) {
  const week = []; for (let t = NOW - 7 * DAY; t < NOW; t += MIN) week.push({ ts: t, hr: 100e12 });
  const w = (n) => ({ name: `${A}.${n}` });
  return { hashrate: { week }, network: { difficulty: 148e12 }, workers: { a: w('s19xp'), b: w('axe'), c: w('new'), d: w('braiins'), e: w('big') }, rentals: [{ name: `${A}.big` }],
    shareCounters: { [`${A}.new`]: { firstSeen: NOW - 30 * MIN } },
    outages: [{ w: `${A}.s19xp`, from: at('2026-12-25T00:00:00-06:00'), to: at('2026-12-25T08:00:00-06:00') }, { w: `${A}.s19xp`, from: at('2026-12-20T00:00:00-06:00'), to: at('2026-12-20T09:00:00-06:00') }, { w: `${A}.axe`, from: NOW - HOUR, to: null }],
    blocks: [{ height: 952311, ts: NOW - 2 * DAY }, { height: 1, ts: NOW - 9 * DAY }, { height: 2, ts: NOW - DAY, external: true }, { height: 3, ts: NOW - DAY, state: 'orphaned' }], ...over };
}
const EXTRA = { now: NOW, zone: CHI, luck: { b: 12.4 * G, k: 19.7 * G, at: at('2026-12-24T14:00:00-06:00'), who: `${A}.s19xp` }, place: { no: 5, of: 12 }, powerOf: (w) => (/s19/.test(w.name) ? 3000 : /axe/.test(w.name) ? 18 : 0), price: 0.11, currency: 'USD',
  trophies: { bolt: { at: NOW - 2 * DAY }, gold: { at: NOW - 20 * DAY }, pick: { at: NOW - DAY, early: true } }, care: [{ name: `${A}.axe`, at: NOW - DAY, ok: true }, { name: `${A}.axe`, at: NOW - 2 * DAY, ok: true }, { name: `${A}.axe`, at: NOW - 3 * DAY, ok: false }, { name: `${A}.axe`, at: NOW - 9 * DAY, ok: true }] };

test('its numbers: from Monday to that evening', () => {
  const r = R.makeReport(pool(), EXTRA), near = (a, b, e = 0.002) => assert.ok(Math.abs(a / b - 1) < e, `${a} is not ${b}`);
  assert.deepEqual([r.from, r.to, r.days.map((d) => d.day)], ['2026-12-21', '2026-12-27', [21, 22, 23, 24, 25, 26, 27]]);
  near(r.work, 100e12 * 6.75 * 86400); near(r.days[0].work, 100e12 * 86400); near(r.days[6].work, 100e12 * 18 * 3600); near(r.average, 100e12); near(r.days.reduce((n, d) => n + d.work, 0), r.work);
  assert.deepEqual(r.days.map((d) => d.best), [null, null, null, 12.4 * G, null, null, null]); assert.deepEqual(r.luck, { x: 0.63, no: 5, of: 12 });
  assert.deepEqual(r.uptime.map((u) => [u.name.split('.')[1], u.pct]), [['s19xp', 95.1], ['axe', 99.4]], 'a rental is not among them, nor one that came half an hour ago; an outage of last week does not count');
  near(r.power.kwh, (3000 * (162 - 8) + 18 * 161) / 1000, 0.01); near(r.power.cost, r.power.kwh * 0.11, 0.001);
  assert.deepEqual(r.fixed, [{ name: `${A}.axe`, n: 2 }]); assert.deepEqual(r.trophies, ['bolt']); assert.deepEqual(r.blocks, [{ height: 952311 }]);
  // a miner that says nothing of its watts, no price, no race: those lines are not there
  const bare = R.makeReport(pool({ blocks: [], outages: [] }), { now: NOW, zone: CHI, luck: { b: 0, k: 0 } }); assert.equal(bare.power, null); assert.equal(bare.best, null); assert.equal(bare.luck, null);
  // nothing mined, or nothing known
  for (const s of [{}, { hashrate: { week: [] } }, { hashrate: { week: [{ ts: NOW - DAY, hr: 0 }] } }, { hashrate: { week: [{ ts: NOW - 9 * DAY, hr: 5 }] } }]) assert.equal(R.makeReport(s, { now: NOW, zone: CHI }), null);
  // a hole in the chart is no work: the point before it does not stand for the hours that are missing
  const hole = pool(); hole.hashrate.week = hole.hashrate.week.filter((x) => x.ts < NOW - 3 * DAY || x.ts > NOW - 2 * DAY); near(R.makeReport(hole, EXTRA).work, 100e12 * 5.75 * 86400, 0.003);
});

const discord = (report, lang = 'en') => { const q = H.buildRequest('https://discord.com/api/webhooks/1/x', 'weekly', { report }, { lang }); return { q, j: JSON.parse(q.body.get('payload_json')), png: q.body.get('files[0]') }; };
test('on Discord: a table and the chart', async () => {
  const { q, j, png } = discord(R.makeReport(pool(), EXTRA)); assert.ok(!q.headers['Content-Type'], 'the boundary is set by whoever sends it');
  assert.equal(j.content.replace(/\u2009/g, ' '), '🗓️ Here is your week: December 21 – 27. 🎉 You found a block this week!'); assert.deepEqual(j.allowed_mentions, { parse: [] }); assert.equal(j.embeds[0].image.url, 'attachment://week.png');
  assert.deepEqual(Object.fromEntries(j.embeds[0].fields.map((f) => [f.name, f.value])), { 'Blocks found': '#952,311', 'Work done': '58.3 EH, 100 TH/s on average', 'Best share': '12.4 G · Thursday · s19xp', 'Closest to a block': '1 in 11,900',
    Luck: '0.6× · place 5 of 12 on Pulse', Uptime: 's19xp 95.1% · axe 99.4%', Electricity: 'about 465 kWh · $51.14', 'Fixed by itself': 'axe ×2', 'New trophies': '1 ZH of work' });
  const b = Buffer.from(await png.arrayBuffer()); assert.equal(png.type, 'image/png'); assert.ok(b.length < 60000, b.length);
});

test('in every language, on every kind of webhook: whole, and a miner\'s name written as it is', () => {
  const st = pool(); st.workers.a.name = `${A}.**@everyone**`; st.outages[0].w = st.workers.a.name; const r = R.makeReport(st, { ...EXTRA, luck: { ...EXTRA.luck, who: st.workers.a.name } });
  for (const lang of ['en', ...LANGS]) {
    const { j } = discord(r, lang), all = [j.content, ...j.embeds[0].fields.flatMap((f) => [f.name, f.value])].join('\n');
    assert.ok(!/[{}]|undefined|\[object|NaN|Invalid/.test(all), `${lang}: ${all}`); assert.ok(all.includes('\\*\\*@\u200beveryone\\*\\*'), `${lang}: ${all}`); assert.equal(j.embeds[0].fields.length, 9, lang);
    if (lang !== 'en') { assert.ok(!/\b(?:Here|Work|done|share|Closest|others|about|trophies|found)\b/.test(all.replace(/@.?everyone/g, '')), `${lang}: ${all}`); }
    const slack = JSON.parse(H.buildRequest('https://hooks.slack.com/services/x', 'weekly', { report: r }, { lang }).body).text; assert.equal(slack.split('\n').length, 10, slack); assert.ok(!/[{}]|undefined/.test(slack));
    const ntfy = H.buildRequest('https://ntfy.sh/x', 'weekly', { report: r }, { lang }); assert.equal(ntfy.body.split('\n').length, 10); assert.match(ntfy.headers.Title, /^[\x20-\x7e]+$/);
  }
  const plain = JSON.parse(H.buildRequest('https://home.example/hook', 'weekly', { report: r }, {}).body); assert.equal(plain.event, 'weekly'); assert.equal(plain.report.days.length, 7); assert.ok(plain.text.includes('Best share: 12.4 G'));
  assert.ok(H.wants({ events: ['weekly'] }, 'weekly') && !H.wants({ events: ['block_found', 'worker_offline'] }, 'weekly'), 'only who asked for it');
});

// the picture back into its pixels
function pixels(png) {
  assert.equal(png.subarray(1, 4).toString(), 'PNG'); let i = 8, idat = [], w, h; while (i < png.length) { const n = png.readUInt32BE(i), type = png.toString('latin1', i + 4, i + 8), body = png.subarray(i + 8, i + 8 + n); if (type === 'IHDR') { w = body.readUInt32BE(0); h = body.readUInt32BE(4); } if (type === 'IDAT') idat.push(body); assert.equal(zlib.crc32 ? zlib.crc32(png.subarray(i + 4, i + 8 + n)) : png.readUInt32BE(i + 8 + n), png.readUInt32BE(i + 8 + n), `${type}: its checksum`); i += 12 + n; }
  const raw = zlib.inflateSync(Buffer.concat(idat)); assert.equal(raw.length, (w * 3 + 1) * h); return { w, h, at: (x, y) => [...raw.subarray(y * (w * 3 + 1) + 1 + x * 3, y * (w * 3 + 1) + 4 + x * 3)] };
}
test('the chart: a bar for each day, as high as its work', () => {
  const p = pixels(weekChart({ days: [10, 5, 0, 10, 2.5, 7.5, 0.01].map((value, i) => ({ day: 21 + i, value, best: i === 3 ? '12.4 G' : null })), unit: 'EH' })); assert.deepEqual([p.w, p.h], [W, TALL]);
  const lit = ([r, , b]) => r - b > 40, high = (n) => { let y = 365; while (y > 0 && lit(p.at(100 + n * 140, y))) y--; return 365 - y; };
  const tops = [0, 1, 2, 4, 5].map(high); assert.ok(Math.abs(tops[0] - 248) <= 2 && Math.abs(tops[1] - 124) <= 2 && tops[2] === 0 && Math.abs(tops[3] - 62) <= 2 && Math.abs(tops[4] - 186) <= 2, tops);
  assert.ok(high(6) >= 2, 'a little work is a little bar, not none'); const white = p.at(520, 122), gold = p.at(100, 122); assert.ok(white[2] > gold[2] + 60, 'the day of the best share shines');
  // nothing at all does not break it
  pixels(weekChart({ days: Array.from({ length: 7 }, (_, i) => ({ day: i, value: 0, best: null })) }));
});

test('the real thing: told where it is, it sends the report on Sunday evening, once', async () => {
  const cfg = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-week-')), free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const zone = 'Asia/Tokyo', sunday = (() => { let t = Date.now(); while (R.local(t, zone).wd !== 0) t += DAY; return R.midnight(t, zone) + 18 * HOUR + 5000; })(), shift = sunday - Date.now();      // the next Sunday, a few seconds past six
  fs.writeFileSync(path.join(cfg, 'shift.js'), `const real = Date.now; Date.now = () => real() + ${shift};`);
  fs.writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ privacy: { pulse: false, registry: false, fees: false, blocks: false, price: false, mapData: false }, minerPolling: false }));
  const week = []; for (let t = sunday - 7 * DAY; t < sunday; t += MIN) week.push({ ts: t, hr: 5e12 }); fs.writeFileSync(path.join(cfg, 'hashrate.json'), JSON.stringify({ history: week.slice(-1440), week }));
  const got = [], hook = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { got.push(JSON.parse(b)); r.end('{}'); }); }); await new Promise((r) => hook.listen(0, '127.0.0.1', r));
  const port = await free(), start = () => spawn(process.execPath, ['-r', path.join(cfg, 'shift.js'), path.join(SRC, 'server.js')], { stdio: 'ignore',
    env: { ...process.env, PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: cfg, CKPOOL_CONFIG_DIR: cfg, BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', NODE_ENV: 'production', APP_PASSWORD: 'app-password-1', SETTLE_MS: '6000' } });
  let key = ''; const url = (u) => `http://127.0.0.1:${port}${u}`, get = async (u) => (await fetch(url(u), { headers: { 'x-api-key': key } })).json(), post = async (u, b) => (await fetch(url(u), { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key }, body: JSON.stringify(b) })).json();
  const up = async () => { for (let i = 0; i < 100; i++) { await new Promise((r) => setTimeout(r, 100)); try { await get('/api/health'); key = (await post('/api/auth/login', { password: 'app-password-1' })).key; return; } catch (_) {} } throw new Error('the API does not answer'); };
  const until = async (f, ms = 25000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
  let proc = start();
  try {
    await up(); assert.equal((await get('/api/state')).home, null, 'nobody told it yet');
    await post('/api/config', { home: { zone: 'Mars/Base', currency: 'USD' } }); assert.equal((await get('/api/state')).home, null);
    await post('/api/config', { home: { zone, currency: 'JPY' } }); assert.deepEqual((await get('/api/state')).home, { zone, currency: 'JPY' });
    const add = (name, events) => post('/api/webhooks', { op: 'add', name, url: `http://127.0.0.1:${hook.address().port}/${name}`, events, allowInternal: true });
    const { id } = await add('week', ['weekly']); await add('other', ['block_found']);
    assert.ok(await until(() => got.length), 'it comes by itself'); assert.equal(got.length, 1, 'to the one that asked for it');
    assert.equal(got[0].event, 'weekly'); assert.equal(got[0].report.zone, zone); assert.equal(got[0].report.days.length, 7); assert.ok(Math.abs(got[0].report.average / 5e12 - 1) < 0.01, got[0].report.average); assert.match(got[0].text, /^🗓️ Here is your week: /);
    // the one for the asking: the week so far
    assert.deepEqual((await post('/api/webhooks', { op: 'week', id })).ok, true); assert.equal(got.length, 2); assert.equal((await post('/api/webhooks', { op: 'week', id: 'nobody' })).ok, false);
    proc.kill('SIGTERM'); await new Promise((r) => proc.once('exit', r)); proc = start(); await up(); await new Promise((r) => setTimeout(r, 9000)); assert.equal(got.length, 2, 'not again after a restart');
  } finally { proc.kill('SIGKILL'); hook.close(); fs.rmSync(cfg, { recursive: true, force: true }); }
});
