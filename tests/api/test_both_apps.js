'use strict';
// The same two miners, one on Stratum V1 and one on V2, in LoneStrike and in LoneStrike Cash: both servers as they are,
// each with the files and answers of its own engine. What LoneStrike knows of its miners, LoneStrike Cash has to know.
// Cash's V2 pool is another program than its V1 pool, and what was built on ckpool's one share log left its miners out
// time and again: the bars (3.9.19), the last share (3.9.21), and all of this until 3.9.54: the sound of a share and its
// strike in The Hunt, the Share windows, the number of workers on Umbrel's tile, the trophies, the Pulse record, the Year in Review. Gavin:
// "How do you keep missing these things when I ask for a complete scan?" Everything the page gets is compared here, so
// a new figure that forgets them fails, too.

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');

const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src'), PASSWORD = 'both-apps-test-0123456789';
const ADDR = { btc: 'bc1qexampleexampleexampleexampleexample0', bch: 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt' };
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), `ls-both-${n}-`)), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

// What each miner sends: shares of one difficulty, one of them lucky, two refused
const DIFF = 6000, HR = 6.5e12, IP = '10.255.255.254';
const MINERS = { rig1: { v2: false, best: 1.6e12 }, white1: { v2: true, best: 2.4e12 }, braiins: { v2: true, best: 2.4e12 } };      // the last is a rental, by its name
const SENT = 20, STALE = 1, LOW = 1;

async function app(coin, names) {
  const cash = coin === 'bch', addr = ADDR[coin], cfg = tmp('cfg'), logs = tmp('logs'), poolDir = tmp('pool'), sv2Dir = tmp('sv2'), now = () => Math.floor(Date.now() / 1000), born = now();
  const mine = names.map((n) => ({ n, ...MINERS[n], sent: 0 })), own = mine.filter((m) => !(cash && m.v2)), sv2 = mine.filter((m) => cash && m.v2);
  const line = (m, sdiff, error = null) => ({ workinfoid: 1, clientid: 1, enonce1: 'aa', nonce2: '00', nonce: '00000000', ntime: '00000000', diff: DIFF, sdiff, hash: '00'.repeat(32), result: !error, error: error || 'Valid', errn: error ? 1 : 0,
    createdate: `${now()},0`, createby: 'code', createcode: m.v2 ? 'stratifier_sv2_submit_share' : 'parse_submit', createinet: `0.0.0.0:${m.v2 ? 3336 : 3333}`, workername: `${addr}.${m.n}`, username: addr, address: IP, agent: 'test' });
  // the engine's own files: ckpool's in LoneStrike, those of asicseer-pool (V1 only) in Cash
  const si = (v) => `${(v / 1e12).toFixed(2)}T`, rates = (h) => Object.fromEntries(['1m', '5m', '15m', '1hr', '6hr', '1d', '7d'].map((k) => [`hashrate${k}`, si(h)]));
  const files = () => {
    const hr = own.length * HR, sum = own.reduce((a, m) => a + m.sent * DIFF, 0), best = Math.max(0, ...own.map((m) => (m.sent ? m.best : 0)));
    fs.writeFileSync(path.join(logs, 'pool', 'pool.status'), [{ runtime: 9000, lastupdate: now(), Users: own.length ? 1 : 0, Workers: own.length, Idle: 0, Disconnected: 0 }, rates(hr), { diff: 0.1, accepted: sum, rejected: 0, bestshare: best, SPS1m: own.length * 0.25, SPS5m: own.length * 0.25, SPS15m: own.length * 0.25, SPS1h: own.length * 0.25 }].map((x) => JSON.stringify(x)).join('\n') + '\n');
    if (own.length) fs.writeFileSync(path.join(logs, 'users', addr), JSON.stringify({ ...rates(hr), lastshare: now(), workers: own.length, shares: sum, bestshare: best, bestever: best, authorised: born, worker: own.map((m) => ({ workername: `${addr}.${m.n}`, ...rates(HR), lastshare: now() - 45, shares: m.sent * DIFF, bestshare: m.sent ? m.best : 0, bestever: m.sent ? m.best : 0 })) }));
  };
  // the V2 pool's own log in Cash: a line for every share, with its hash
  const sv2Log = path.join(sv2Dir, 'pool_sv2.log'), D1 = 0xffffn << 208n, hash = (d) => ((D1 * 1000n) / BigInt(Math.round(d * 1000))).toString(16).padStart(64, '0'); if (sv2.length) fs.writeFileSync(sv2Log, '');
  const says = (sdiffs) => { const t = new Date().toISOString().slice(0, -1); fs.appendFileSync(sv2Log, sdiffs.map((d, i) => `${t}${String(i).padStart(3, '0')}Z  INFO pool_sv2::channel_manager: SubmitSharesExtended: valid share | downstream_id: 1, channel_id: 2, sequence_number: ${i}, share_hash: ${hash(d)}, share_work: ${DIFF}.0\n`).join('')); };
  // Cash's engine service, which has the V2 pool's
  const engine = http.createServer((q, r) => {
    r.setHeader('content-type', 'application/json'); const best = Math.max(0, ...sv2.map((m) => (m.sent ? m.best : 0))), at = Date.now(), week = Math.floor((at - 345600000) / 604800000), work = sv2.reduce((a, m) => a + m.sent * DIFF, 0);
    r.end(JSON.stringify(q.url !== '/api/status' ? { ok: true } : { poolUp: true, nodeUp: true, workers: mine.length, users: 1, roundShares: mine.reduce((a, m) => a + m.sent * DIFF, 0), logShares: true, diff: { min: 1, start: 42, max: 0 }, blockList: [], boot: 1,
      sv2: { enabled: true, workers: sv2.length, xn: 8, hashrate: `${sv2.length * 6.5} TH/s`, accepted: sv2.reduce((a, m) => a + m.sent, 0), rejected: 0, best, bestBy: best ? { name: sv2[0].n, ts: now() } : null, weeks: { cur: best ? { w: week, b: best, k: work, at, who: sv2[0].n } : null, before: null } },
      workerList: sv2.map((m) => ({ name: m.n, proto: 'SV2', conns: 1, accepted: m.sent, rejected: m.sent ? STALE + LOW : 0, rejectReasons: m.sent ? { 'stale-share': STALE, 'difficulty-too-low': LOW } : null, hashrate: '6.5 TH/s', hs: { '1m': HR, '5m': HR, '1h': HR, '1d': HR }, trend: [1, 1, 1, 1, 1], best: m.sent ? m.best : 0, last: m.last || born, firstSeen: born, idle: false, ip: IP,
        // a rental's totals and its last shares, as the engine has them
        ...(m.n === 'braiins' && m.sent ? { rental: { w: m.sent * DIFF, a: m.sent, r: STALE + LOW, n: m.sent, t0: born * 1000, last: m.last * 1000, tries: m.tries.slice(-40) } } : {}) })) }));
  });
  await new Promise((r) => engine.listen(0, '127.0.0.1', r));
  for (const d of ['pool', 'users', '00000001']) fs.mkdirSync(path.join(logs, d));
  fs.writeFileSync(path.join(logs, 'ckpool.log'), ''); fs.writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ payoutAddress: addr, privacy: { pulse: false, registry: false, fees: false, blocks: false, price: false } }));
  fs.mkdirSync(path.join(poolDir, 'config')); fs.writeFileSync(path.join(poolDir, 'config', 'bch_address'), addr); files();
  const port = await free(), env = { ...process.env, PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: logs, CKPOOL_CONFIG_DIR: logs, BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', NODE_ENV: 'production', SETTLE_MS: '2500',
    STRATUM_CHECK_HOST: '127.0.0.1', STRATUM_SV2_CHECK_HOST: '127.0.0.1', ...(cash ? { LS_COIN: 'bch', APP_PASSWORD: PASSWORD, CASH_ENGINE_URL: `http://127.0.0.1:${engine.address().port}`, CASH_POOL_DIR: poolDir, CASH_SV2_DIR: sv2Dir } : {}) };
  if (!cash) delete env.LS_COIN;
  const proc = spawn(process.execPath, [path.join(SRC, 'server.js')], { stdio: 'ignore', env }), base = `http://127.0.0.1:${port}`;
  const stop = () => { proc.kill('SIGKILL'); engine.close(); for (const d of [cfg, logs, poolDir, sv2Dir]) fs.rmSync(d, { recursive: true, force: true }); };
  try {
    let key = '';
    for (let i = 0; i < 150 && !key; i++) {
      await sleep(100);
      try { key = cash ? (await (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: PASSWORD }) })).json()).key || '' : fs.readFileSync(path.join(cfg, 'api-key'), 'utf8').trim(); if (key && !(await fetch(`${base}/api/state`, { headers: { 'x-api-key': key } })).ok) key = ''; } catch (_) { key = ''; }
    }
    assert.ok(key, `${coin}: the API started`);
    const get = async (u, text) => { const r = await fetch(base + u, { headers: { 'x-api-key': key } }); assert.ok(r.ok, `${coin} ${u}: ${r.status}`); return text ? r.text() : r.json(); }, state = () => get('/api/state');
    const until = async (ok, what, tries = 60) => { let s; for (let i = 0; i < tries; i++) { s = await state(); if (ok(s)) return s; await sleep(600); }      /* (it answers 120 times a minute) */ return assert.fail(`${coin}: ${what}: ${JSON.stringify({ shares: { ...s.shares, spsHistory: 0, bestHistory: 0 }, workers: (s.workers || []).map((w) => [w.name, w.shareEvents]), trophies: s.trophies })}`); };
    await until((s) => (s.workers || []).length === names.length && s.workers.every((w) => w.status === 'online') && s.trophies, 'its miners are on');
    // an open page
    const told = [], beats = [], ws = new WebSocket(`ws://127.0.0.1:${port}/api/ws?key=${encodeURIComponent(key)}`); ws.onmessage = (e) => { const m = JSON.parse(e.data), t0 = Date.now(); if (m.type === 'SHARES') for (const [n, t] of m.data.w) told.push([n.split('.').pop(), t, m.data.now, m.data.lag]); if (m.type === 'BEATS') for (const [due, n, d, , rented] of m.data) beats.push({ at: t0 + due, n, d, rented }); };
    await new Promise((r, no) => { ws.onopen = r; ws.onerror = () => no(new Error('no WebSocket')); });
    // the shares: the V1 log's, and in Cash the V2 pool's own count
    const landed = Date.now(); for (const m of mine) { m.sent = SENT; m.last = Math.floor(landed / 1000); }
    const worth = (m) => Array.from({ length: SENT }, (_, i) => (i === 7 ? m.best : DIFF * (1.01 + i / 10))); for (const m of sv2) { says(worth(m)); m.tries = worth(m).map((d, i) => [i + 1, landed, d]); }
    const v = own.flatMap((m) => [...worth(m).map((d) => line(m, d)), ...Array(STALE).fill(line(m, 10, 'Stale')), ...Array(LOW).fill(line(m, 10, 'Above target'))]);
    // (the engine writes its other files a while after its log of shares: up to a minute, for real)
    if (v.length) { fs.writeFileSync(path.join(logs, '00000001', '0000000000000001.sharelog'), v.map((x) => JSON.stringify(x)).join('\n') + '\n'); await until((s) => s.shares.acceptedCount >= SENT * own.length, 'the log of shares is read'); } files();
    const best = Math.max(...mine.map((m) => m.best)), all = SENT * mine.length;
    await until((s) => s.shares.acceptedCount === all && s.shares.accepted > 0 && s.bestshare === best && s.bestshareLifetime === best && s.trophies && s.trophies.now.best === best && s.weekLuck && Math.round(s.weekLuck.best) === best
      && s.snapshots.closestCalls.length === mine.length && s.snapshots.bestTrend.length, `${all} shares and the best of them, everywhere`);
    const s = await state(), tile = (await get('/api/widget/four-stats')).items.map((x) => [x.title, x.text]), csv = (await get('/api/export/workers.csv', true)).trim().split('\n').map((r) => r.split(','));
    const metrics = Object.fromEntries((await get('/metrics', true)).split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split(' ')));
    for (let i = 0; i < 40 && (beats.reduce((a, b) => a + b.n, 0) < all || !names.every((n) => told.some(([m]) => m === n))); i++) await sleep(250);
    // a rental's next shares: by now both know whose they are, and its card is told of each
    const rented = []; if (names.includes('braiins')) {
      await sleep(cash ? 6000 : 500); const more = [7000, 4.4e6, 8000], t = Date.now(), m = mine.find((x) => x.n === 'braiins'), n0 = beats.length, n1 = told.length; m.sent += more.length; m.last = Math.floor(t / 1000); m.tries = (m.tries || []).concat(more.map((d, i) => [SENT + i + 1, t, d]));
      if (cash) says(more); else { fs.appendFileSync(path.join(logs, '00000001', '0000000000000001.sharelog'), more.map((d) => JSON.stringify(line(m, d))).join('\n') + '\n'); files(); }
      for (let i = 0; i < 40 && beats.slice(n0).reduce((a, b) => a + b.n, 0) < more.length; i++) await sleep(250); for (const b of beats.splice(n0)) rented.push(...(b.rented || [])); told.splice(n1); }
    ws.close();
    // the chart of the best share has a point a minute: where Cash has read the V1 log and its V2 pool answers a moment later, the better one comes with the next point
    await until((x) => { const t = x.snapshots.bestTrend; return t[t.length - 1].best === best; }, 'the chart of the best share', 130);
    // 3.9.60: the payout address in its other spelling is the same address. The one that is saved stays, and with it the names of
    // the miners on Stratum V2, which begin with it
    if (cash) for (const [u, typed, ok] of [['/api/setup', addr.replace(/^bitcoincash:/, ''), 200], ['/api/config', addr.toUpperCase(), 200], ['/api/config', addr.slice(0, -1), 400]]) {
      const r = await fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key }, body: JSON.stringify({ payoutAddress: typed }) });
      assert.deepEqual([r.status, (await get('/api/config')).payoutAddress, fs.readFileSync(path.join(poolDir, 'config', 'bch_address'), 'utf8').trim()], [ok, addr, addr], `${u} ${typed}`);
    }
    return { s, tile, csv, metrics, stop, told, landed, beats, rented };
  } catch (e) { stop(); throw e; }
}

const none = (v) => v === undefined || v === null || v === 0 || v === '' || v === false || (typeof v === 'object' && !Object.keys(v).length);
// → where one of them has something and the other nothing: [[path, in LoneStrike, in LoneStrike Cash]]
function gaps(a, b, at = '', out = []) {
  if (a && b && typeof a === 'object' && typeof b === 'object' && !none(a) && !none(b)) {
    if (Array.isArray(a) && Array.isArray(b)) for (let i = 0; i < Math.min(a.length, b.length, 3); i++) gaps(a[i], b[i], `${at}[${i}]`, out);
    else for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) gaps(a[k], b[k], at ? `${at}.${k}` : k, out);
  } else if (none(a) !== none(b)) out.push([at, a, b]);
  return out;
}
// What is not the miners' (the network, the page's texts, the clock), and what one of the engines really doesn't tell
const APART = [/^(network|mempool|nodeInfo|netBlocks|topFinders|prices|coin|releaseNotes|poolName|cashEngine|zmq|errorCount)\b/, /^pool\.sinceStart\b/ /* the engine's own sums: V1 only in Cash */, /\.(minerType|minerVendor|minerIcon|minerSource|userAgent|connections|protocol|sharesCount|rejectedCount)$/, /^workers\[\d\]\.(diff|rejected)$/,
  /\.shareEvents\.(eng|lastDiff)\b/, /^workers\[\d\]\.(live|poolAlignment)\b/ /* what the miner itself answers: there is none here */, /^blockReward\b/, /(History|history|week)\[/, /\b(steady|averages)\b/, /^networkStats\b/];

describe('LoneStrike and LoneStrike Cash with the same miners', { concurrency: true }, () => { for (const [names, what] of [[['white1'], 'one miner, on Stratum V2'], [['rig1'], 'one miner, on Stratum V1'], [['rig1', 'white1'], 'two miners, one on each'], [['braiins'], 'a rental, on Stratum V2']]) {
  test(`what LoneStrike knows of its miners, LoneStrike Cash knows of its own: ${what}`, async () => {
    const [x, y] = await Promise.allSettled([app('btc', names), app('bch', names)]);
    try {
      for (const r of [x, y]) if (r.status === 'rejected') throw r.reason;
      const btc = x.value, bch = y.value, sort = (s) => ({ ...s, workers: [...s.workers].sort((a, b) => a.name.split('.').pop().localeCompare(b.name.split('.').pop())) }), A = sort(btc.s), B = sort(bch.s);
      assert.deepEqual(gaps(A, B).filter(([p]) => !APART.some((re) => re.test(p))), [], 'nothing is known in one app and missing in the other');
      // and the figures themselves
      const n = names.length, best = Math.max(...names.map((k) => MINERS[k].best));
      for (const [who, s, app_] of [['LoneStrike', A, btc], ['LoneStrike Cash', B, bch]]) {
        assert.deepEqual([s.shares.acceptedCount, s.shares.rejectedCount, s.shares.stale, s.shares.rejectReasons], [SENT * n, LOW * n, STALE * n, { Stale: STALE * n, 'Above target': LOW * n }], `${who}: shares`);
        assert.deepEqual([s.bestshare, s.bestshareLifetime, s.bestDiffPulse.d, s.trophies.now.best], [best, best, best, best], `${who}: the best share`);
        assert.deepEqual([s.totalWorkers, s.pool.workers, s.pool.users, s.pool.idle], [n, n, 1, 0], `${who}: its miners`);
        assert.deepEqual(s.workers.map((w) => w.pays), names.map(() => null), `${who}: whose blocks pay the address in Settings`);
        assert.ok(['bronze', 'silver', 'gold'].every((k) => s.trophies.got[k]), `${who}: the trophies for a best share of ${best}: ${JSON.stringify(s.trophies.got)}`);
        for (const w of s.workers) assert.deepEqual([w.shareEvents.accepted, w.shareEvents.rejected, w.shareEvents.stale, w.shareEvents.rejectReasons, w.shareEvents.lastRejectReason], [SENT, LOW, STALE, { Stale: STALE, 'Above target': LOW }, 'Above target'], `${who}: ${w.name}`);
        if (s.yearReview) assert.equal(s.yearReview.bestShare, best, `${who}: the year's best share`);
        // "Last share": when it landed, not when the pool last wrote its file, and an open page is told at once (3.9.54)
        for (const w of s.workers) assert.ok(Math.abs(w.lastSeen - app_.landed) < 6000, `${who}: the last share of ${w.name} was ${(app_.landed - w.lastSeen) / 1000} s before it landed`);
        for (const k of names) { const t = app_.told.filter(([m]) => m === k); assert.ok(t.length && t.every(([, at, now]) => Math.abs(at - app_.landed) < 6000 && now - app_.landed < 12000), `${who}: an open page hears of a share from ${k}: ${JSON.stringify(app_.told)} ${app_.landed}`); }
        if (names.includes('braiins')) { assert.equal(s.rentals.length, 1, `${who}: the rental has its card`); assert.deepEqual(app_.rented.map(([k, n_, d]) => [k.split('.').pop(), n_, Math.round(d)]).reduce((a, [k, n_, d]) => [k, a[1] + n_, Math.max(a[2], d)], ['', 0, 0]), ['braiins', 3, 4.4e6], `${who}: and is told of each of its shares: ${JSON.stringify(app_.rented)}`); } else assert.equal(app_.rented.length, 0);
        // and every share has its beat, for its sound and its strike: none is missing, none is there twice, and how good the best one was is known
        const b = app_.beats; assert.equal(b.reduce((a, x_) => a + x_.n, 0), SENT * n, `${who}: a beat for every share: ${JSON.stringify(b)}`); assert.ok(Math.abs(Math.max(...b.map((x_) => x_.d)) / best - 1) < 1e-4, `${who}: with its difficulty: ${JSON.stringify(b)}`);
        assert.ok(b.every((x_, i) => x_.at - app_.landed > 500 && x_.at - app_.landed < 8000 && (!i || x_.at - b[i - 1].at > 250)), `${who}: when they are due: ${JSON.stringify(b.map((x_) => x_.at - app_.landed))}`); assert.ok(app_.told.every(([, , , lag]) => lag === 1800));
        assert.ok(Math.abs(Number(app_.tile[0][1]) / (n * 6.5) - 1) < 0.03, `${who}: ${app_.tile[0][1]} TH/s`); assert.deepEqual(app_.tile, [['Pool Hashrate', app_.tile[0][1]], ['Workers', String(n)], ['Blocks Found', '0'], ['Best Diff', `${(best / 1e12).toFixed(2)} T`]], `${who}: Umbrel's tile`);
        assert.deepEqual(['shares_accepted', 'shares_rejected', 'shares_stale', 'workers_online', 'best_share'].map((k) => Number(app_.metrics[`solostrike_${k}`])), [SENT * n, LOW * n, STALE * n, n, best], `${who}: /metrics`);
        assert.equal(app_.csv.length, n + 1, `${who}: the table of miners`);
      }
      assert.deepEqual(btc.csv[0], bch.csv[0]);
      const cells = (r) => r.map((c) => !none(c) && c !== '0');
      for (let i = 1; i <= n; i++) assert.deepEqual(cells(btc.csv[i]), cells(bch.csv[i]), `the same cells of the table are filled: ${btc.csv[i]} / ${bch.csv[i]}`);
    } finally { for (const r of [x, y]) if (r.status === 'fulfilled') r.value.stop(); }
  });
} });
