'use strict';
// Does a miner mine here? (3.9.64) Street_Charge5258 on r/BitAxe: "my Avalon Nano 3S is showing a false NOT ON LONESTRIKE
// warning even though it's actively mining on LoneStrike Cash (stratum+tcp://192.168.50.46:3383)". His address had
// bitcoincash: in front in Settings and not in the miner. And the other way round, a miner that had been pointed at another
// pool under the same username still counted as ours, so miner care would have restarted it, or cut its power. Here a
// pretend miner is read by the poller itself, and time runs as fast as the test likes.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const net = require('net'), fs = require('fs'), os = require('os'), path = require('path');
const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { countShares, takenElsewhere } = require(path.join(SRC, 'share-count'));
const { mines } = require(path.join(SRC, 'miner-care'));
const poller = require(path.join(SRC, 'miner-poller'));
const { transformState } = require(path.join(SRC, 'state-transform'));
const MIN = 60e3, URL_ = 'stratum+tcp://192.168.50.46:3383', Q = 'qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt';

test('a miner whose shares go somewhere else, and one that hangs', () => {
  // a minute at a time: what the miner counts, and when its last share came in here
  const run = (counts, last) => { let c = null, t = 1e12; const out = []; counts.forEach((n, i) => { c = countShares(c, n, t, typeof last === 'function' ? last(t, i) : last); out.push(takenElsewhere(c)); t += MIN; }); return out; };
  assert.deepEqual(run([10, 14, 19, 25], (t) => t - 2e3), [false, false, false, false], 'it mines here');
  assert.deepEqual(run([10, 10, 10, 10, 10], 1e12 - 5 * MIN), Array(5).fill(false), 'it hangs: nobody takes anything');
  assert.deepEqual(run([10, 14, 19, 25], 1e12 - 5 * MIN), [false, false, true, true], 'pointed at another pool: known two minutes later');
  assert.deepEqual(run([10, 11, 11, 11, 12, 12], 1e12 - 5 * MIN), [false, false, false, false, true, true], 'where one is rare');
  assert.deepEqual(run([10, 0, 0, 3, 7], 1e12 - 5 * MIN), [false, false, false, false, true], 'it started again in between');
  // a slow miner: one share in ten minutes, and this pool's log is a moment behind each time
  const slow = (t) => 1e12 + Math.floor((t - 1e12 - 9e3) / (10 * MIN)) * 10 * MIN; assert.ok(run(Array.from({ length: 200 }, (_, i) => Math.floor(i / 10)), slow).every((x) => !x), 'never taken for one that mines elsewhere');
  assert.deepEqual(run([10, 14, 19, 25, 30], (t, i) => (i < 4 ? 1e12 - 5 * MIN : t)), [false, false, true, true, false], 'and back');
  assert.deepEqual(run([10, 14, 19, 25], null), [false, false, false, false], 'while nobody knows what came in here'); assert.deepEqual(run([null, undefined, NaN], 5), [false, false, false], 'a miner that does not count');
  assert.equal(takenElsewhere(null), false); assert.deepEqual(countShares({ n: 5, at: 1, odd: 1, from: 0 }, undefined, 9, 0), { n: 5, at: 1, odd: 1, from: 0 });
});

// a pretend cgminer: what `pools` says, and how many shares it counts
const boxes = []; after(() => { for (const s of boxes) s.close(); poller.setEnabled(false); });
async function cgminer(host, pools) {
  const box = { pools, accepted: 5 }, s = net.createServer((c) => { c.on('error', () => {}); c.once('data', (d) => { const q = JSON.parse(d.toString()).command; c.end(JSON.stringify(q === 'pools' ? { STATUS: [{ STATUS: 'S', Msg: 'Pools' }], POOLS: box.pools } : q === 'summary' ? { STATUS: [{ STATUS: 'S', Description: 'cgminer' }], SUMMARY: [{ 'MHS av': 6e6, Elapsed: 9e4, Accepted: box.accepted, Rejected: 0 }] } : { STATUS: [{ STATUS: 'E' }] })); }); });
  await new Promise((r) => s.listen(4028, host, r)); boxes.push(s); return box;
}
async function world(host, name, pools, payout) {
  const box = await cgminer(host, pools), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-here-')), w = { box, last: null, payout };
  await poller.startMinerPoller({ configDir: dir, enabled: false, getMeta: () => [{ name, ip: host }], getPayoutAddress: () => w.payout, getWorkerVendor: () => 'Canaan', getLastShare: () => w.last });
  w.look = async () => { await new Promise((r) => setTimeout(r, 4)); const r = await poller.pollOne(name); w.rec = r; return r.alignment.status; }; w.done = () => fs.rmSync(dir, { recursive: true, force: true }); return w;
}

test('his Nano 3S: with bitcoincash: in front or without, and whatever it calls itself, while its shares come in it is here', async () => {
  const name = `${Q}.Nano3S`, w = await world('127.0.0.81', name, [{ POOL: 0, URL: URL_, User: name, 'Stratum Active': true, Status: 'Alive' }], 'bitcoincash:' + Q);
  assert.equal(await w.look(), 'aligned', 'his case'); w.payout = Q; w.box.pools[0].User = `BITCOINCASH:${Q.toUpperCase()}.Nano3S`; assert.equal(await w.look(), 'aligned', 'the other way round, in capitals');
  w.box.pools[0].User = 'Nano3S'; assert.equal(await w.look(), 'aligned', 'the name alone, as this pool has it');
  // paid at another address than the one in Settings (3.9.61 says so on its page): it mines here all the same
  w.box.pools[0].User = 'qzexampleexampleexampleexampleexampleexampl.Nano3S'; assert.equal(await w.look(), 'misaligned'); w.last = Date.now() - 20e3; assert.equal(await w.look(), 'aligned'); assert.equal(w.rec.alignment.matchedBy, 'shares'); assert.equal(w.rec.alignment.activePool, URL_);
  // no username at all, as some of them answer
  delete w.box.pools[0].User; assert.equal(await w.look(), 'aligned'); w.last = Date.now() - 20 * MIN; assert.equal(await w.look(), 'unverifiable'); w.box.pools = []; assert.equal(await w.look(), 'unknown');
  w.done();
});

test('pointed at another pool under the same username: that is said, and miner care leaves it alone', async () => {
  const A = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', name = `${A}.S19XP`, mine = { POOL: 0, URL: 'stratum+tcp://umbrel.local:3333', User: name, 'Stratum Active': true, Status: 'Alive' }, other = { POOL: 1, URL: 'stratum+tcp://solo.example.org:3333', User: name, Status: 'Alive' };
  const w = await world('127.0.0.82', name, [mine, other], A); w.last = Date.now(); assert.equal(await w.look(), 'aligned'); assert.equal(mines(w.rec, name, A), 'ours');
  // it hangs: silent for twenty minutes, and its counter stands still
  w.last = Date.now() - 20 * MIN; for (let i = 0; i < 4; i++) assert.equal(await w.look(), 'aligned'); assert.equal(mines(w.rec, name, A), 'ours');
  // its first pool was switched over: silent here, and shares are accepted
  mine['Stratum Active'] = false; other['Stratum Active'] = true; w.box.accepted += 3; await w.look(); w.box.accepted += 3; assert.equal(await w.look(), 'backup'); assert.equal(mines(w.rec, name, A), 'elsewhere');
  w.box.pools = [other]; w.box.accepted += 3; assert.equal(await w.look(), 'misaligned'); assert.equal(mines(w.rec, name, A), 'elsewhere');
  w.last = Date.now(); w.box.pools = [mine]; mine['Stratum Active'] = true; assert.equal(await w.look(), 'aligned', 'and back'); assert.equal(mines(w.rec, name, A), 'ours');
  // a failed reading in between forgets nothing
  w.last = Date.now() - 20 * MIN; w.box.accepted += 1; await w.look(); const box = boxes.pop(); await new Promise((r) => box.close(r)); assert.equal(await w.look(), 'disabled'); assert.ok(w.rec.counter && w.rec.counter.odd === 1);
  w.done();
});

test('a Bitaxe says no more than its pool and its number: the number counts', () => {
  const A = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', name = `${A}.bitaxe`, rec = (counter, more = {}) => ({ adapter: 'esp-miner', alignment: { status: 'esp-no-pools' }, counter, live: { advanced: { stratumURL: 'umbrel.local:3333', stratumUser: name }, ...more } });
  assert.equal(mines(rec({ n: 9, at: 1, odd: 0 }), name, A), 'ours'); assert.equal(mines(rec({ n: 9, at: 1, odd: 1 }), name, A), 'ours'); assert.equal(mines(rec({ n: 9, at: 1, odd: 2 }), name, A), 'elsewhere'); assert.equal(mines(rec(null), name, A), 'ours'); assert.equal(mines(rec(null, { onFallback: true }), name, A), 'elsewhere');
  assert.equal(mines({ alignment: { status: 'esp-no-pools' }, live: { advanced: { stratumUser: `bitcoincash:${Q}.bitaxe` } } }, `${Q}.bitaxe`, Q), 'ours', 'with bitcoincash: in front or without');
});

test('the page does not wait for the next reading once a share has come in', () => {
  const t = Date.now(), name = `${Q}.x`, one = (status, shareAt) => { const s = transformState({ workers: { [name]: { name, lastSeen: t, hashrate: 1e12 } }, shareCounters: { [name]: { accepted: 1, lastShareAt: shareAt } } }, { compact: true, getAlignment: () => ({ status, lastCheckedAt: t - 30e3 }) }); return s.workers[0]; };
  assert.ok(one('misaligned', t)); // see state-transform.js: the alignment itself comes from the poller's records
  const src = fs.readFileSync(path.join(SRC, 'state-transform.js'), 'utf8'), fn = new Function(src.slice(src.indexOf('function enhanceAlignmentWithShares('), src.indexOf("const { yearSummary")) + '\nreturn enhanceAlignmentWithShares;')();
  const at = (status, shareAt, more = {}) => fn({ status, lastCheckedAt: t - 30e3, ...more }, { [name]: { lastShareAt: shareAt } }, name).status;
  assert.equal(at('misaligned', t - 5e3), 'aligned'); assert.equal(at('misaligned', t - 40e3), 'misaligned'); assert.equal(at('backup', t), 'backup'); assert.equal(at('unverifiable', t - 60e3, { error: 'no_user_data' }), 'aligned'); assert.equal(at('unverifiable', t - 9 * MIN, { error: 'no_user_data' }), 'unverifiable'); assert.equal(fn(null), null);
});
