// What the pool writes itself is in the language its dashboard is set to (3.9.46): messages to
// Discord, Slack, ntfy and other webhooks, the tiles on Umbrel's home screen, and the sentence a
// gadget speaks (/api/device). Before, they were English for everybody, and in LoneStrike Cash they
// said LoneStrike and BTC.
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_pool_language.js
//
// (tests/ui/test_said.mjs holds the words the pool shares with the dashboard to the dashboard's.)
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');

const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { say, langOf, LANGS } = require(path.join(SRC, 'say.js'));
const { TEXTS, SHARED } = require(path.join(SRC, 'say-words.js'));
const hooks = require(path.join(SRC, 'webhooks.js'));
const device = require(path.join(SRC, 'device-api.js'));
const { IDS: TROPHIES } = require(path.join(SRC, 'trophies.js'));
const ALL = ['en', ...LANGS];
const free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

const ADDR = 'bc1qexampleexampleexampleexampleexample00';
const w = (n, over = {}) => ({ name: n, worker: `${ADDR}.${n}`, sinceMs: 12 * 60e3, best: 5.5e9, previous: 1.2e9, ...over });
const many = (n, over) => Array.from({ length: n }, (_, i) => w(`rig${i + 1}`, over));
const issue = (over) => ({ issue: { kind: 'rejected', height: 912345, reason: 'high-hash', stale: false, finder: `${ADDR}.rig1`, ...over } });
// every message there is
const MESSAGES = {
  found: ['block_found', { block: { height: 912345, finder: `${ADDR}.rig1`, reward: 3.16821, rewardSource: 'coinbase' } }],
  'found, no height': ['block_found', { block: {} }],
  rejected: ['block_rejected', issue()],
  'rejected, no height, no reason': ['block_rejected', issue({ height: null, reason: null })],
  'lost the race': ['block_rejected', issue({ stale: true, reason: 'inconclusive' })],
  'lost the race, no height': ['block_rejected', issue({ stale: true, height: null, reason: null })],
  'not submitted': ['block_rejected', issue({ kind: 'unsubmitted', noAnswerSecs: 300, savedFile: 'block-912345.hex' })],
  'not submitted, no height': ['block_rejected', issue({ kind: 'unsubmitted', height: null })],
  'out of range': ['block_rejected', issue({ kind: 'not-submitted', height: null })],
  'offline, minutes': ['worker_offline', { workers: [w('rig1')] }],
  'offline, hours': ['worker_offline', { workers: [w('rig1', { sinceMs: 125 * 60e3 })] }],
  'offline, days': ['worker_offline', { workers: [w('rig1', { sinceMs: 3 * 86400e3 })] }],
  'offline, some': ['worker_offline', { workers: many(3) }],
  'offline, many': ['worker_offline', { workers: many(14) }],
  'a new one': ['worker_online', { workers: [w('rig1', { isNew: true })] }],
  'new ones and one back': ['worker_online', { workers: [...many(3, { isNew: true }), w('old1')] }],
  'some back': ['worker_online', { workers: many(3) }],
  'restarted, back': ['miner_restart', { workers: [w('rig1', { tookMs: 48e3, hashrate: 1.2e12, tries: 1 })] }],
  'restarted, back in minutes': ['miner_restart', { workers: [w('rig1', { tookMs: 200e3, hashrate: 0, tries: 2 })] }],
  'restarted, still silent': ['miner_restart', { workers: [w('rig1', { stuck: true, tries: 3 })] }],
  'too hot': ['miner_hot', { workers: [w('rig1', { tempC: 85, limitC: 80, fanPct: 100, hashrate: 1.2e12 })] }],
  'too hot, several': ['miner_hot', { workers: many(3, { tempC: 85, limitC: 80 }) }],
  'switched itself off': ['miner_hot', { workers: [w('rig1', { tempC: 95, overheated: true })] }],
  'switched itself off, no temperature': ['miner_hot', { workers: [w('rig1', { overheated: true })] }],
  'cooled down': ['miner_hot', { workers: [w('rig1', { tempC: 60, cooled: true })] }],
  'half its hashrate': ['miner_half', { workers: [w('rig1', { hashrate: 5e11, usual: 1.2e12 })] }],
  'fan stopped': ['miner_fan', { workers: [w('rig1', { tempC: 70 })] }],
  'fan stopped, no temperature': ['miner_fan', { workers: [w('rig1', { tempC: null })] }],
  'a new trophy': ['trophy', { trophies: [{ id: 'gold', at: 1, who: `${ADDR}.rig1` }], workers: [w('rig1')] }],
  'a new trophy, nobody to thank': ['trophy', { trophies: [{ id: 'medal', at: 1 }], workers: [] }],
  'all the trophies at once': ['trophy', { trophies: TROPHIES.filter((id) => id !== 'block').map((id) => ({ id, at: 1 })), workers: [] }],
  'best share': ['best_share', { workers: [w('rig1')] }],
  'best shares, many': ['best_share', { workers: many(12) }],
  test: ['test', {}],
};
const content = (lang, [event, payload]) => JSON.parse(hooks.buildRequest('https://discord.com/api/webhooks/1/x', event, payload, { lang }).body).content;

test('every text has its 18 translations, with the same places to fill in', () => {
  assert.equal(LANGS.length, 18);
  const slots = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const [en, row] of Object.entries({ ...TEXTS, ...SHARED })) {
    assert.equal(row.length, 18, en);
    row.forEach((t, i) => { assert.ok(t && t.trim() === t, `${LANGS[i]}: ${en}`); assert.equal(slots(t), slots(en), `${LANGS[i]}: ${en}`); });
  }
});

test('every message is said in every language, whole, with its names and numbers', () => {
  for (const [what, m] of Object.entries(MESSAGES)) {
    const en = content('en', m);
    for (const lang of ALL) {
      const t = content(lang, m), at = `${what} (${lang}): ${t}`;
      assert.ok(!/[{}]|undefined|\[object|null|NaN/.test(t), at);
      if (lang !== 'en') assert.notEqual(t, en, at);
      if (/rig1\b/.test(en)) assert.match(t, /rig1/, at);
      // no English sentence among the others' words: what may stay is a name, a code or a unit
      // (Dutch has "was", too)
      if (lang !== 'en') assert.ok(!/\b(?:the|found|your|started|went|workers?|shares?|Reward|solved|more|days)\b/.test(t), at);
    }
  }
  assert.equal(content('en', MESSAGES.found), '🎉 BLOCK FOUND! LoneStrike solved block 912,345. Found by rig1. Reward 3.16821 BTC.');
  assert.equal(content('de', MESSAGES.found), '🎉 BLOCK GEFUNDEN! LoneStrike hat Block 912.345 gelöst. Gefunden von rig1. Belohnung: 3.16821 BTC.');
  assert.equal(content('ja', MESSAGES.found), '🎉 ブロック発見！LoneStrike がブロック 912,345 を解きました。発見者：rig1。報酬 3.16821 BTC。');
  assert.equal(content('en', MESSAGES['a new trophy']), '🏅 New trophy: 100 G share. Thanks to rig1.');
  assert.equal(content('de', MESSAGES['a new trophy']), '🏅 Neue Trophäe: Anteil mit 100 G. Dank rig1.');
  assert.match(content('en', MESSAGES['all the trophies at once']), /^🏅 New trophies: First share, 1 G share, .*, Luckiest Striker, First rental\.$/);
  assert.match(content('es', MESSAGES.rejected), /^🚨 Bloque 912\.345 rechazado|^🚨 El bloque 912\.345 /);
  assert.ok(content('es', MESSAGES.rejected).includes('lo rechazó \\(high\\-hash\\). '), "the node's own reason, before the full stop");
  assert.match(content('fr', MESSAGES['offline, hours']), /2 h 5 min/);
});

test('a name from a miner is escaped in every language', () => {
  for (const lang of ALL) {
    const t = content(lang, ['worker_offline', { workers: [w('**@everyone**')] }]);
    assert.ok(t.includes('\\*\\*@\u200beveryone\\*\\*'), `${lang}: ${t}`);
  }
});

test("ntfy's title: plain where it can be, otherwise the way mail writes it", () => {
  for (const lang of ALL) {
    const h = hooks.buildRequest('https://ntfy.sh/topic', 'worker_offline', { workers: [w('rig1')] }, { lang }).headers.Title;
    assert.match(h, /^[\x20-\x7e]+$/, `${lang}: ${h}`);
    const m = /^=\?UTF-8\?B\?([A-Za-z0-9+/=]+)\?=$/.exec(h);
    assert.equal(m ? Buffer.from(m[1], 'base64').toString('utf8') : h, `LoneStrike: ${say(lang, 'Worker offline')}`);
  }
});

test('LoneStrike Cash names itself and its coin, in every language', () => {
  const out = JSON.parse(execFileSync(process.execPath, ['-e', `
    const hooks = require(${JSON.stringify(path.join(SRC, 'webhooks.js'))});
    const M = JSON.parse(process.argv[1]), L = JSON.parse(process.argv[2]);
    console.log(JSON.stringify(L.map((lang) => [lang, Object.entries(M).map(([what, [e, p]]) => [what, JSON.parse(hooks.buildRequest('https://discord.com/api/webhooks/1/x', e, p, { lang }).body)])])));
  `, JSON.stringify(MESSAGES), JSON.stringify(ALL)], { env: { ...process.env, LS_COIN: 'bch' }, encoding: 'utf8', maxBuffer: 1 << 24 }));
  for (const [lang, all] of out) for (const [what, d] of all) {
    const at = `${what} (${lang}): ${d.content}`;
    assert.equal(d.username, 'LoneStrike Cash');
    assert.ok(!/LoneStrike(?! Cash)/.test(d.content), at);
    assert.ok(!/\bBTC\b|Bitcoin(?![ -]?Cash)/.test(d.content), at);
    if (what === 'found') assert.match(d.content, /3\.16821 BCH/, at);
  }
  assert.equal(out[0][1][0][1].content, '🎉 BLOCK FOUND! LoneStrike Cash solved block 912,345. Found by rig1. Reward 3.16821 BCH.');
});

// what a gadget says, in every situation there is
const NOW = 1.8e12;
const rig = (name, status, hashrate = 2.4e12) => ({ name: `${ADDR}.${name}`, status, hashrate });
const crew = (...list) => ({ workers: Object.fromEntries(list.map((x, i) => [i, x])) });
const SAYS = {
  'one of three': { ...crew(rig('a1', 'online'), rig('a2', 'offline'), rig('a3', 'offline')) },
  'one down': { ...crew(rig('a1', 'online'), rig('a2', 'offline')) },
  'many down': { ...crew(rig('a1', 'online'), ...many(5).map((x) => rig(x.name, 'offline'))) },
  'the only one': { ...crew(rig('a1', 'online')), bestshare: 0 },
  'the only one, down': { ...crew(rig('a1', 'offline')), nodeInfo: { connected: false } },
  'all down': { ...crew(rig('a1', 'offline'), rig('a2', 'offline')), sync: { warn: true, progress: 0.875 } },
  'nobody there': { workers: {}, bestshare: 4.2e15 },
  'a block': { ...crew(rig('a1', 'online')), blocks: [{ height: 980005, ts: NOW - 60e3 }] },
  'a block on its way': { ...crew(rig('a1', 'online')), blockSubmit: { status: 'retrying' } },
  'a block lost': { ...crew(rig('a1', 'online')), blockIssues: [{ ...issue().issue, title: 'x' }] },
};
const speak = (lang, s) => device.buildDeviceSummary({ hashrate: { current: 7.42e12 }, bestshare: 1.234e9, nodeInfo: { connected: true }, ...s }, { now: NOW, lang });

test('a gadget speaks every language', () => {
  for (const [what, s] of Object.entries(SAYS)) for (const lang of LANGS) {
    const { say: t } = speak(lang, s), at = `${what} (${lang}): ${t}`;
    assert.ok(t.length > 8 && !/[{}]|undefined|\[object|null|NaN/.test(t), at);
    assert.notEqual(t, speak('en', s).say, at);
    assert.ok(!/\b(?:the|found|your|mining|billion\.|quadrillion|share|Warning|connected|answering|rejected)\b/.test(t), at);
  }
  assert.equal(speak('en', SAYS['one of three']).say, 'Mining at 7.4 terahash, 1 of 3 miners online. a2 and a3 are offline. Best share 1.2 billion.');
  assert.equal(speak('de', SAYS['one of three']).say, 'Es mint mit 7,4 terahash, 1 von 3 Minern online. a2 und a3 sind offline. Bester Anteil: 1,2 Milliarden.');
  assert.equal(speak('es', SAYS['a block lost']).alerts.lostBlock.title, say('es', 'Block {n} was rejected', { n: '912.345' }), 'its screen, too');
  // the same for LoneStrike Cash: its name and its node
  const cash = JSON.parse(execFileSync(process.execPath, ['-e', `
    const d = require(${JSON.stringify(path.join(SRC, 'device-api.js'))}), [S, L] = process.argv.slice(1).map((x) => JSON.parse(x));
    console.log(JSON.stringify(L.flatMap((lang) => Object.values(S).map((s) => { const r = d.buildDeviceSummary({ hashrate: { current: 7.42e12 }, bestshare: 1.234e9, nodeInfo: { connected: true }, ...s }, { now: ${NOW}, lang }); return [lang, r.app, r.say]; }))));
  `, JSON.stringify(SAYS), JSON.stringify(ALL)], { env: { ...process.env, LS_COIN: 'bch' }, encoding: 'utf8', maxBuffer: 1 << 24 }));
  for (const [lang, app, t] of cash) {
    assert.equal(app, 'LoneStrike Cash');
    assert.ok(!/LoneStrike(?! Cash)|Bitcoin(?![ -]?Cash)/.test(t), `${lang}: ${t}`);
  }
});

test('the pool is told its language, keeps it over a restart, and uses it', async () => {
  assert.equal(langOf('de'), 'de');
  assert.equal(langOf('xx'), null);
  const cfg = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-lang-'));
  fs.writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ privacy: { pulse: false, registry: false, fees: false, blocks: false, price: false, mapData: false }, minerPolling: false }));
  const got = [];
  const hook = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { got.push(JSON.parse(b)); r.end('{}'); }); });
  await new Promise((r) => hook.listen(0, '127.0.0.1', r));
  const port = await free();
  const start = () => spawn(process.execPath, [path.join(SRC, 'server.js')], { stdio: 'ignore',
    env: { ...process.env, PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: cfg, CKPOOL_CONFIG_DIR: cfg, BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', NODE_ENV: 'production', APP_PASSWORD: 'app-password-1' } });
  let key = '';
  const get = async (u) => (await fetch(`http://127.0.0.1:${port}${u}`, { headers: { 'x-api-key': key } })).json();
  const post = async (u, b) => { const r = await fetch(`http://127.0.0.1:${port}${u}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key }, body: JSON.stringify(b) }); return r.json(); };
  const up = async () => { for (let i = 0; i < 100; i++) { await new Promise((r) => setTimeout(r, 100)); try { await get('/api/health'); key = (await post('/api/auth/login', { password: 'app-password-1' })).key; return; } catch (_) {} } throw new Error('the API did not start'); };
  const titles = async () => (await get('/api/widget/four-stats')).items.map((i) => i.title);
  let proc = start();
  try {
    await up();
    assert.equal((await get('/api/state')).lang, null, 'nobody told it yet');
    assert.deepEqual(await titles(), ['Pool Hashrate', 'Workers', 'Blocks Found', 'Best Diff']);
    await post('/api/config', { lang: 'de' });
    assert.equal((await get('/api/state')).lang, 'de');
    const german = ['Pool Hashrate', 'Workers', 'Blocks Found', 'Best Diff'].map((t) => say('de', t));
    assert.deepEqual(await titles(), german);
    assert.notEqual(german[1], 'Workers');
    await post('/api/config', { lang: 'klingon' });
    assert.equal((await get('/api/state')).lang, 'de', 'a language the app does not have changes nothing');
    const { id } = await post('/api/webhooks', { op: 'add', name: 'mine', url: `http://127.0.0.1:${hook.address().port}/x`, events: ['block_found'], allowInternal: true });
    assert.equal((await post('/api/webhooks', { op: 'test', id })).ok, true);
    assert.equal(got[0].text, '✅ Test von LoneStrike: Dieser Webhook funktioniert.');
    const gadget = (await post('/api/keys/device', { op: 'create' })).key;
    const speaks = async (more = '') => (await get(`/api/device?key=${gadget}${more}`)).say;
    const none = say('de', 'No miners are connected.');
    assert.ok((await speaks()).includes(none), await speaks());
    assert.ok((await speaks('&lang=en')).includes('No miners are connected.'), 'a gadget whose voice is English asks for it');
    assert.ok((await speaks('&lang=klingon')).includes(none));
    proc.kill('SIGKILL');
    await new Promise((r) => proc.once('exit', r));
    proc = start(); await up();
    assert.deepEqual(await titles(), german, 'after a restart');
    await post('/api/config', { lang: 'en' });
    assert.deepEqual(await titles(), ['Pool Hashrate', 'Workers', 'Blocks Found', 'Best Diff']);
  } finally { proc.kill('SIGKILL'); hook.close(); fs.rmSync(cfg, { recursive: true, force: true }); }
});
