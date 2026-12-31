'use strict';
// "Report a problem" sends by itself (3.9.64; api/src/report-mail.js, reports.js). Gavin: "Should we not have it all in the
// app?" It has to arrive, only we may be able to read it, and nothing may say whose pool it is.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const crypto = require('crypto'), fs = require('fs'), net = require('net'), os = require('os'), path = require('path');
const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { wrap, signed, give, post, lock, newId, TO, TAG, KIND } = require(path.join(SRC, 'report-mail')), { createReports, picture, PICTURE, FIXED } = require(path.join(SRC, 'reports'));
const box = require('./report_box');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), A = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
const jpeg = (n) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(n)]), url = (b, type = 'image/jpeg') => `data:${type};base64,${b.toString('base64')}`;

test('locked: only the right key opens it, and only whole', () => {
  const text = Buffer.from('hello'), gz = require('zlib').gzipSync(text), b = lock(gz, box.TO); assert.equal(box.unlock(b).toString(), 'hello'); assert.ok(!b.includes(gz));
  assert.throws(() => box.unlock(lock(gz, TO)));                                    // for us, and not for whoever runs this test
  for (const i of [0, 33, 50, b.length - 1]) { const c = Buffer.from(b); c[i] ^= 1; assert.throws(() => box.unlock(c), `byte ${i}`); }
  assert.ok(!lock(gz, box.TO).equals(b)); assert.match(newId(), /^[A-HJ-NP-Z2-9]{6}$/); assert.equal(Buffer.from(TO, 'base64').length, 32);
});

test('in pieces a relay takes, and nothing readable around them', () => {
  const r = { id: 'ABC234', said: `where is ${A}`, pictures: [{ data: crypto.randomBytes(150e3).toString('base64') }] }, m = wrap(r, box.TO), ev = signed(m, 1_800_000_000);
  assert.ok(ev.length >= 4 && ev.length <= 6, `${ev.length}`); assert.ok(ev.every((e) => JSON.stringify(e).length < 60000 && e.kind === KIND && e.created_at === 1_800_000_000 && e.pubkey === ev[0].pubkey));
  assert.deepEqual(ev[1].tags, [['d', 'ABC234-2'], ['t', TAG], ['part', '2', String(ev.length)], ['expiration', String(1_800_000_000 + 30 * 86400)]]); assert.ok(!JSON.stringify(ev).includes(A));
  assert.deepEqual(box.reportsIn(ev.slice().reverse()), [r]); assert.equal(box.reportsIn(ev.slice(1)).length, 0); assert.notEqual(signed(wrap(r, box.TO), 1)[0].pubkey, ev[0].pubkey);
});

test('one relay: takes it, turns it away, says nothing, hangs up, is not there', async () => {
  const m = wrap({ id: newId(), said: 'x', pictures: [{ data: crypto.randomBytes(80e3).toString('base64') }] }, box.TO), o = { wait: 400 };
  const ok = await box.relay('ok'); assert.deepEqual(await give(m, ok.url, o), { url: ok.url, ok: true, why: null }); assert.equal(box.reportsIn(ok.got)[0].said, 'x'); assert.equal(ok.got.length, m.pieces.length);
  for (const [how, why] of [['no', /blocked/], ['silent', /no answer/], ['drops', /closed|reset|hang up/i], ['hang', /no connection|handshake/i]]) { const r = await box.relay(how), g = await give(m, r.url, o); assert.equal(g.ok, false, how); assert.match(g.why, why, how); await r.close(); }
  await ok.close(); const gone = await give(m, ok.url, o); assert.equal(gone.ok, false); assert.equal((await give(m, 'not an address', o)).ok, false);
});
test('a wrong clock on this computer does not stop it', async () => {
  const m = wrap({ id: newId(), said: 'my clock is wrong' }, box.TO), r = await box.relay('ok'), now = () => Date.now() - 3 * 36e5;
  assert.equal((await give(m, r.url, { now })).ok, true); assert.ok(Math.abs(r.got[0].created_at - Date.now() / 1000) < 60);
  const none = await box.relay('ok', { date: false }); assert.equal((await give(m, none.url, { now })).ok, false); await r.close(); await none.close();
});

test('to all of them: done as soon as two have it, sent when one has, and a reason when none', async () => {
  const m = () => wrap({ id: newId(), said: 'x' }, box.TO), a = await box.relay('ok'), b = await box.relay('ok'), late = await box.relay('ok', { slow: 300 }), no = await box.relay('no'), hang = await box.relay('hang');
  let t = Date.now(), g = await post(m(), [hang.url, a.url, no.url, b.url, late.url], { wait: 900 }); assert.ok(g.ok && g.took === 2 && g.asked === 5, JSON.stringify(g)); assert.ok(Date.now() - t < 280, `${Date.now() - t} ms`);
  await wait(400); assert.equal(late.got.length, 1);                                // the slower one gets it all the same
  t = Date.now(); g = await post(m(), [no.url, a.url, hang.url], { wait: 400 }); assert.ok(g.ok && g.took === 1); assert.ok(Date.now() - t >= 390);
  g = await post(m(), [no.url, hang.url], { wait: 300 }); assert.equal(g.ok, false); assert.equal(g.why.length, 2); assert.ok(g.why.every((w) => !w.includes('ws:')));
  t = Date.now(); g = await post(m(), [hang.url, hang.url], { wait: 5000, most: 200 }); assert.ok(!g.ok && Date.now() - t < 600); assert.deepEqual(await post(m(), []), { ok: false, took: 0, asked: 0, why: [] });
  const seen = []; await post(m(), [a.url], { options: (u) => { seen.push(u); return { headers: { 'x-way': 'tor' } }; } }); assert.deepEqual(seen, [a.url]); assert.equal(a.heads.at(-1)['x-way'], 'tor');
  for (const r of [a, b, late, no, hang]) await r.close();
});

test('what goes into one, how many, and what is remembered', async () => {
  let t = 1_800_000_000_000, answer = { ok: true, took: 2, asked: 8 }, kept = null; const out = [], app = { coin: 'btc', name: 'LoneStrike', version: '3.9.64' }, fixed = {};
  const make = (saved) => createReports({ saved, save: (l) => { kept = l; }, deliver: async (r) => { out.push(r); return answer; }, app, now: () => t, fixed }), r = make(null), pic = jpeg(5000);
  for (const said of [undefined, null, 7, '', '   ', 'hm', '\u0000\u0007 x  ']) assert.deepEqual(await r.send({ said }), { ok: false, error: 'empty' });
  const one = await r.send({ said: ' my Nano 3S\nis shown as offline ', who: ' Kai on Discord ', parts: [{ id: 'app', title: 'App', lines: ['x'] }], pictures: [url(pic), 'data:text/html;base64,PGI+', url(jpeg(3000)), url(pic)] });
  assert.equal(one.ok, true); assert.deepEqual({ ...out[0], pictures: out[0].pictures.length }, { v: 1, id: one.id, at: t, coin: 'btc', app: 'LoneStrike 3.9.64', said: 'my Nano 3S\nis shown as offline', who: 'Kai on Discord', crash: false, parts: [{ id: 'app', title: 'App', lines: ['x'] }], pictures: 1 });
  assert.deepEqual(r.list(), [{ id: one.id, at: t, title: 'my Nano 3S', fixed: null }]); assert.equal(kept.length, 1);
  // a try that did not get through does not count, and can be made again
  answer = { ok: false, why: ['relay.damus.io: closed'] }; const warn = console.warn, said = []; console.warn = (...a) => said.push(a.join(' ')); assert.deepEqual(await r.send({ said: 'does not go' }), { ok: false, error: 'not-sent' }); console.warn = warn; assert.match(said[0], /^\[report\] could not be sent: relay\.damus\.io: closed$/); assert.equal(r.list().length, 1);
  answer = { ok: true, took: 1, asked: 8 }; for (let i = 0; i < 5; i++) { t += 1000; assert.equal((await r.send({ said: `number ${i}` })).ok, true); } assert.deepEqual(await r.send({ said: 'one more' }), { ok: false, error: 'too-many' });
  const again = make(kept); assert.equal((await again.send({ said: 'after a restart' })).error, 'too-many'); t += 36e5; assert.equal((await again.send({ said: 'an hour later' })).ok, true);
  for (let i = 0; i < 40; i++) { t += 700e3; await again.send({ said: `slowly ${i}` }); } assert.equal(again.list().length, 20); assert.equal((await again.send({ said: 'today it is enough' })).error, 'too-many');
  // the update that fixes it brings its number
  fixed[again.list()[3].id] = { btc: '3.9.65', bch: '1.5.47' }; assert.equal(again.list()[3].fixed, '3.9.65'); assert.equal(make([{ id: 'x' }, null, 'y', { id: 'ABC', at: t, title: 't' }]).list().length, 1);
  // and nothing stays for good: 30 days after the update that fixed it, 90 days when nobody did
  const f = {}, day = 864e5, start = t, old = make(kept.map((x) => ({ ...x, at: t }))); const [a, b] = old.list(); let saves = 0; const last = createReports({ saved: kept.map((x) => ({ ...x, at: t })), save: (l) => { saves++; kept = l; }, deliver: async () => answer, app, now: () => t, fixed: f });
  assert.equal(last.list().length, 20); assert.equal(saves, 0); t = start + 60 * day; f[a.id] = { btc: '3.9.66', bch: '1.5.48' }; assert.equal(last.list()[0].fixed, '3.9.66'); assert.equal(saves, 1); assert.deepEqual(Object.keys(last.list()[0]), ['id', 'at', 'title', 'fixed']); assert.equal(saves, 1, 'written down once');
  t = start + 89 * day; assert.equal(last.list().length, 20); t = start + 90 * day; assert.equal(last.list().length, 20, 'and the fixed one came 30 days ago'); t += 1; assert.equal(last.list().length, 0); assert.deepEqual(kept, []);
  t = start; const two = createReports({ saved: [{ id: a.id, at: t, title: 'x' }, { id: b.id, at: t, title: 'y' }], save: (l) => { kept = l; }, deliver: async () => answer, app, now: () => t, fixed: f }); two.list(); t += 31 * day; assert.deepEqual(two.list().map((x) => x.id), [b.id]);
  const over = createReports({ saved: JSON.parse(JSON.stringify(kept)), deliver: async () => answer, app, now: () => t, fixed: f }); assert.deepEqual(over.list().map((x) => x.id), [b.id], 'after a restart');
  let go; const slow = createReports({ deliver: () => new Promise((d) => { go = d; }), app }), first = slow.send({ said: 'twice pressed' }); assert.equal((await slow.send({ said: 'twice pressed' })).error, 'busy'); go({ ok: true }); assert.equal((await first).ok, true);
});
test('the numbers of what is fixed are written the way the app looks them up', () => {
  for (const [id, v] of Object.entries(FIXED)) { assert.match(id, /^[A-HJ-NP-Z2-9]{6}$/); assert.deepEqual(Object.keys(v), ['btc', 'bch'], id); for (const x of Object.values(v)) assert.match(x, /^\d+\.\d+\.\d+$/, id); }
});
test('a picture is a JPEG of a sensible size, or none', () => {
  const ok = jpeg(4000); assert.deepEqual(picture(url(ok)), { type: 'image/jpeg', data: ok.toString('base64') });
  for (const bad of [null, 5, '', 'x', url(ok, 'image/png'), url(ok, 'image/svg+xml'), url(Buffer.from('<svg onload=alert(1)>'.repeat(20))), url(jpeg(PICTURE + 10)), url(jpeg(20)), url(ok) + '"', 'data:image/jpeg;base64,' + 'A'.repeat(9e5)]) assert.equal(picture(bad), null, String(bad).slice(0, 40));
});

// ── the real server, for each of the two apps ────────────────────────────────
// Its relays are real ones on the internet: here, all of them are one of ours, and the key is ours as well
const free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
for (const coin of ['btc', 'bch']) {
  test(`${coin}: written, read, sent, and it stands among the ones sent, after a restart, too`, { timeout: 90000 }, async (t) => {
    const cfg = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-report-')), logs = path.join(cfg, 'logs'), r = await box.relay('ok'), port = await free(); fs.mkdirSync(path.join(logs, 'pool'), { recursive: true });
    fs.writeFileSync(path.join(cfg, 'persist.json'), JSON.stringify({ payoutAddress: coin === 'bch' ? 'qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt' : A, setupComplete: true, pulseAlias: 'Gavins' }));
    fs.writeFileSync(path.join(cfg, 'lead.js'), `const M = require('module'), fs = require('fs'), js = M._extensions['.js'], load = M._load;
      M._extensions['.js'] = (m, f) => { if (!f.endsWith('report-mail.js')) return js(m, f); const s = fs.readFileSync(f, 'utf8'), n = s.replace(/const TO = '[^']+'/, "const TO = '${box.TO}'"); if (n === s) throw new Error('no TO'); m._compile(n, f); };
      M._load = function (id, ...a) { const W = load.call(this, id, ...a); if (id !== 'ws') return W; if (!W.mine) { const N = class extends W { constructor(u, ...o) { super(u && String(u).startsWith('wss://') ? '${r.url}' : u, ...o); } }; W.mine = N; } return W.mine; };`);
    const env = { ...process.env, PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: logs, CKPOOL_CONFIG_DIR: logs, BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', NODE_ENV: 'production', APP_PASSWORD: 'secret-of-the-app' }; delete env.LS_COIN; if (coin === 'bch') env.LS_COIN = 'bch';
    let out = '', p; const start = async () => { p = spawn(process.execPath, ['-r', path.join(cfg, 'lead.js'), path.join(SRC, 'server.js')], { env }); for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; }); for (let i = 0; i < 150; i++) { await wait(200); try { if ((await fetch(`http://127.0.0.1:${port}/api/health`)).status < 500) return; } catch { /* not yet */ } } throw new Error(out.slice(-1500)); };
    const stop = () => new Promise((d) => { p.once('exit', d); p.kill('SIGTERM'); setTimeout(() => p.kill('SIGKILL'), 4000).unref(); });
    t.after(async () => { if (p && p.exitCode === null) await stop(); await r.close(); fs.rmSync(cfg, { recursive: true, force: true }); });
    await start();
    const key = fs.readFileSync(path.join(cfg, 'api-key'), 'utf8').trim(), ask = async (where, body, k = key) => { const a = await fetch(`http://127.0.0.1:${port}${where}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(k ? { 'X-API-Key': k } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: a.status, ...(await a.json().catch(() => ({}))) }; };
    for (let i = 0; i < 50 && (await ask('/api/report')).status !== 200; i++) await wait(200);
    assert.equal((await ask('/api/report/send', { said: 'who am I to ask' }, '')).status, 401); assert.deepEqual((await ask('/api/report')).sent, []);
    const read = await ask('/api/report', { browser: 'Safari', width: 390, height: 844, theme: 'paper', lang: 'en', errors: [] }); assert.ok(read.ok && read.no && read.parts.length > 2, JSON.stringify(read).slice(0, 300));
    let sent; const pic = jpeg(60e3); for (let i = 0; i < 40; i++) { sent = await ask('/api/report/send', { said: 'my Nano 3S is shown as offline', who: 'Kai', no: read.no, pictures: [url(pic)] }); if (sent.status !== 503) break; await wait(250); }
    assert.ok(sent.ok && /^[A-Z2-9]{6}$/.test(sent.id), JSON.stringify(sent)); assert.equal(sent.sent[0].title, 'my Nano 3S is shown as offline');
    const mine = () => r.got.filter((e) => e.tags.some((x) => x[1] === TAG)); await wait(300);
    const [got] = box.reportsIn(mine()); assert.equal(got.id, sent.id); assert.equal(got.coin, coin); assert.match(got.app, coin === 'bch' ? /^LoneStrike Cash \d/ : /^LoneStrike \d/); assert.deepEqual(got.parts, read.parts); assert.equal(got.who, 'Kai'); assert.ok(Buffer.from(got.pictures[0].data, 'base64').equals(pic));
    // nothing of the pool: neither its address nor its name on Pulse, nor the key it signs with there
    const pulse = new Set(r.got.filter((e) => !mine().includes(e)).map((e) => e.pubkey)); assert.ok(mine().every((e) => !pulse.has(e.pubkey))); assert.ok(!/bc1q|qpp8|Gavins|secret-of/.test(JSON.stringify({ ...got, pictures: [] })));      // a picture made of random letters has "bc1q" in it every hundredth time
    // without the facts, and from a page that is gone
    const bare = await ask('/api/report/send', { said: 'only words' }); assert.ok(bare.ok); const crash = await ask('/api/report/send', { said: 'The page could not be drawn', crash: true, page: { theme: 'steam', errors: [{ at: Date.now(), text: 'w is undefined' }] } }); assert.ok(crash.ok); await wait(300);
    const all = box.reportsIn(mine().filter((e, i, l) => l.findIndex((x) => x.id === e.id) === i)); assert.deepEqual(all.find((x) => x.id === bare.id).parts, []); const c = all.find((x) => x.id === crash.id); assert.equal(c.crash, true); assert.ok(JSON.stringify(c.parts).includes('w is undefined') && JSON.stringify(c.parts).includes('theme steam'));
    assert.equal((await ask('/api/report/send', { said: '' })).status, 400); assert.equal((await ask('/api/report/send', { said: 'x'.repeat(1e6) })).status, 413);
    await wait(500); await stop(); await start(); for (let i = 0; i < 50; i++) { const l = await ask('/api/report'); if (l.sent && l.sent.length) { assert.deepEqual(l.sent.map((x) => x.id), [crash.id, bare.id, sent.id]); return; } await wait(200); } assert.fail('the list is gone after a restart');
  });
}
