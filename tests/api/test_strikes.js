'use strict';
// A strike is a block that was found with LoneStrike (3.9.63). Gavin, with "A STRIKER #983,934" in his Strikers window and
// "bch.ee Parasite Pool" beside that height in his explorer: "looks like my BCH app didnt find block 983934!" Of the four
// strikes he saw, three had been found on other pools; they had paid a striker's address, so LoneStrike Cash had them in its
// list as "external", and told Pulse of them as if they were its own. What each block says of itself is from the chain.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const http = require('node:http'), path = require('node:path'), { execFile } = require('node:child_process');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api'), SRC = path.join(API, 'src');
const { createStrikeCheck } = require(path.join(SRC, 'strike-check.js'));
const { keptAndLost } = require(path.join(SRC, 'cash', 'blocks.js'));
const { finalizeEvent, generateSecretKey } = require(require.resolve('nostr-tools/pure', { paths: [API] }));
const WebSocket = require(require.resolve('ws', { paths: [API] }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), HOUR = 3600;

// four real ones, and a Bitcoin block found with LoneStrike as it would look
const CHAIN = {
  983934: ['\x03\xfe\x03\x0f/bch.ee/', 1798609427], 982646: ['=kSv2/LoneStrike Cash//C', 1797818023], 982236: ['\x03\xdc\xfd\x0eMined on SoloBCH.com', 1797578479],
  964193: ['\x03a\xb6\x0eckpool!/mined by WillItMod on 5tratumOS/', 1786802858], 952311: ['\x037\x88\x0eckpool/LoneStrike on Umbrel//', 1797000000], 940000: ['/SoloStrike on Umbrel//', 1790000000],
};
function node(chain, { down = false } = {}) {
  const n = { asked: [], down, chain };
  n.rpc = async (method, [x]) => {
    n.asked.push(method); if (n.down) throw new Error('fetch failed'); const b = n.chain[Number(String(x).replace('tx', ''))];
    if (!b || (b === 'pruned' && method !== 'getblockhash')) throw new Error(`RPC ${method} 500`);
    return method === 'getblockhash' ? String(x) : method === 'getblock' ? { tx: [`tx${x}`], time: b[1] } : { vin: [{ coinbase: Buffer.from(b[0], 'latin1').toString('hex') }] };
  };
  return n;
}

test('each block says who found it, and is asked for once', async () => {
  const n = node(CHAIN), kept = []; let told = 0; const c = createStrikeCheck({ rpc: n.rpc, gap: 1, save: (o) => kept.push(o) }); c.tell(() => told++);
  for (const h of Object.keys(CHAIN)) assert.equal(c.of(h), undefined, 'it is being asked');
  await wait(150);
  assert.deepEqual(Object.keys(CHAIN).map((h) => c.of(h) > 0), [983934, 982646, 982236, 964193, 952311, 940000].sort((a, b) => a - b).map((h) => [982646, 952311, 940000].includes(h)));
  assert.equal(c.of(982646), 1797818023, 'and when'); assert.equal(c.of(983934), 0); assert.equal(n.asked.length, 18); assert.equal(told, 6);
  // it is kept: a pruned node doesn't have these for long
  const again = createStrikeCheck({ rpc: async () => { throw new Error('not asked'); }, saved: JSON.parse(JSON.stringify(kept.at(-1))) });
  assert.deepEqual([again.of(982646), again.of(983934), again.of(964193)], [1797818023, 0, 0]); for (const no of [0, -1, null, 'x', NaN]) assert.equal(again.of(no), null);
});

test('one the node has no more, one that is not there yet, and a node that is not up', async () => {
  let t = 1_800_000_000_000; const n = node({ 1: 'pruned' }), c = createStrikeCheck({ rpc: n.rpc, gap: 1, now: () => t }); let told = 0; c.tell(() => told++);
  c.of(1); c.of(2); await wait(40); assert.deepEqual([c.of(1), c.of(2), told], [null, null, 2], "it can't tell"); const before = n.asked.length;
  c.of(1); c.of(2); await wait(40); assert.equal(n.asked.length, before, 'and is not asked again and again');
  n.chain = { 2: ['/LoneStrike Cash/', 1_799_999_000] }; t += 3 * 60e3; c.of(3); await wait(40); assert.equal(c.of(2), 1_799_999_000, 'it is there now');
  const d = node(CHAIN, { down: true }), e = createStrikeCheck({ rpc: d.rpc, gap: 1, now: () => t }); e.of(982646); await wait(40); assert.equal(e.of(982646), undefined, 'nothing is known, and nothing is said');
  d.down = false; t += 3 * 60e3; e.of(983934); await wait(40); assert.equal(e.of(982646), 1797818023);
});

test('a young block can lose its place to another one, an old one does not', async () => {
  let t = 1_797_818_023_000 + 5 * 60e3; const n = node({ 982646: CHAIN[982646] }), kept = [], c = createStrikeCheck({ rpc: n.rpc, gap: 1, now: () => t, save: (o) => kept.push(o) });
  c.of(982646); await wait(40); assert.ok(c.of(982646) > 0); assert.equal(kept.length, 0, 'not for good yet');
  n.chain = { 982646: ['/ViaBTC/', 1797818100] }; t += 11 * 60e3; c.of(1); await wait(40); assert.equal(c.of(982646), 0, "somebody else's by now");
  t += 4 * HOUR * 1000; c.of(2); await wait(40); assert.deepEqual(kept.at(-1), { 982646: 0 }); const asked = n.asked.length; t += 9 * HOUR * 1000; c.of(982646); await wait(40); assert.ok(n.asked.length - asked <= 2, 'and it is settled');
});

test('LoneStrike Cash: a block that another pool found and that paid you is apart; one of your other LoneStrike is yours', () => {
  const b = (height, more) => ({ height, hash: String(height).padStart(64, '0'), time: 1_797_000_000 + height, netdiff: 5e11, ...more });
  const list = [b(983934, { external: true, worker: 'external' }), b(982646, { external: true, worker: 'external' }), b(982500, { worker: 'nano3s' }), b(982400, { external: true, state: 'orphaned' }), b(982300, { state: 'orphaned', worker: 'nano3s' })];
  const of = (h) => (CHAIN[h] ? (/LoneStrike/.test(CHAIN[h][0]) ? CHAIN[h][1] : 0) : undefined), r = keptAndLost(list, [], 1_800_000_000_000, of);
  assert.deepEqual(r.kept.map((x) => [x.height, x.external]), [[982646, false], [982500, false]]); assert.deepEqual(r.elsewhere.map((x) => x.height), [983934]); assert.deepEqual(r.lost.map((x) => x.height), [982300], 'the other one was never yours to lose');
  assert.deepEqual(keptAndLost(list, []).kept.map((x) => [x.height, x.external]), [[983934, true], [982646, true], [982500, false]], 'until the node has said so, as it was');
  assert.deepEqual(keptAndLost(list, [], 1_800_000_000_000, () => null).elsewhere.map((x) => x.height), [983934, 982646], "a node that can't tell: this pool didn't find them");
});

// ── on Pulse: an app of today between pools that still tell of everything
async function relay() {
  const events = [], subs = new Map(), server = http.createServer((q, s) => s.end('{}')), wss = new WebSocket.Server({ server });
  wss.on('connection', (ws) => {
    subs.set(ws, new Set());
    ws.on('message', (m) => {
      const msg = JSON.parse(m.toString());
      if (msg[0] === 'REQ') { subs.get(ws).add(msg[1]); for (const ev of events) ws.send(JSON.stringify(['EVENT', msg[1], ev])); ws.send(JSON.stringify(['EOSE', msg[1]])); }
      if (msg[0] === 'EVENT') { events.push(msg[1]); ws.send(JSON.stringify(['OK', msg[1].id, true, ''])); for (const [c, ids] of subs) for (const id of ids) if (c.readyState === 1) c.send(JSON.stringify(['EVENT', id, msg[1]])); }
    });
    ws.on('close', () => subs.delete(ws));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `ws://127.0.0.1:${server.address().port}`, events, close: () => new Promise((r) => { for (const c of wss.clients) c.terminate(); wss.close(); server.close(r); }) };
}
const pool = (scenario) => new Promise((resolve, reject) => execFile(process.execPath, [path.join(__dirname, 'pulse_platform_rig.js'), JSON.stringify(scenario)], { env: { ...process.env, LS_PLATFORM: '' }, timeout: 40000 }, (err, out) => {
  const line = String(out).trim().split('\n').filter((l) => l.startsWith('{')).pop(); if (!line) return reject(err || new Error('no output')); const r = JSON.parse(line); return r.error ? reject(new Error(r.error)) : resolve(r);
}));
const peer = (height, ts, hashrate) => finalizeEvent({ kind: 30078, created_at: Math.floor(Date.now() / 1000) - 5, tags: [['t', 'solostrike-stats'], ['d', `t-${Math.random().toString(16).slice(2)}`]],
  content: JSON.stringify({ hashrate, workers: 2, version: '1.5.18', blocks: height ? 1 : 0, ...(height ? { lastStrike: { height, ts } } : {}) }) }, generateSecretKey());

test('Pulse: this app tells of its own only, and shows and counts those of others that were found with LoneStrike', async () => {
  const r = await relay(), late = 1798609000;
  try {
    r.events.push(peer(983934, late, 6e12), peer(982236, late, 5e12), peer(964193, late, 4e12), peer(970001, late, 3e12), peer(990000, late, 2.5e12), peer(null, 0, 2e12));
    const blocks = [{ height: 983500, timestamp: 1798500000000, external: true }, { height: 982646, timestamp: 1797818023000 }, { height: 954947, timestamp: 1781000000000 }];
    const chain = { ...CHAIN, 970001: ['Sv2/LoneStrike Cash//', 1789900000] };
    const got = await pool({ relay: r.url, expect: 7, blocks, chain, settle: 700, strikesSeen: [964193, 982236, 960000], strikesEver: 9 });
    const mine = r.events.slice(6).map((e) => JSON.parse(e.content)); assert.equal(mine.length, 1, 'it told once'); assert.deepEqual(mine[0].lastStrike, { height: 982646, ts: 1797818023 }); assert.equal(mine[0].blocks, 2);
    const at = Object.fromEntries(got.peers.map((p) => [p.isOwn ? 'own' : p.hashrate / 1e12, p.lastStrike]));
    assert.deepEqual(at, { own: { height: 982646, ts: 1797818023 }, 6: null, 5: null, 4: null, 3: { height: 970001, ts: 1789900000 }, 2.5: null, 2: null }, 'with the time the block has');
    assert.equal(got.strikes.ever, 3, 'its own two and that one: 960,000 and 990,000 are on no chain'); assert.deepEqual(got.strikes.seen.slice().sort(), [954947, 960000, 970001, 982646, 990000]);
    assert.deepEqual(got.strikes.kept, { 964193: 0, 970001: 1789900000, 982236: 0, 983934: 0 });
  } finally { await r.close(); }
});

test('the server hands the check to both: Pulse, and the list of one\'s own blocks', () => {
  const src = require('node:fs').readFileSync(path.join(SRC, 'server.js'), 'utf8');
  assert.match(src, /strikes: strikeCheck \}\)/); assert.match(src, /keptAndLost\(list, state\.blockIssues, Date\.now\(\), strikeCheck\.of\)/); assert.match(src, /createStrikeCheck\(\{ rpc, saved: persist\.strikeCheck, save: \(o\) => savePersist\(\{ strikeCheck: o \}\) \}\)/);
});
