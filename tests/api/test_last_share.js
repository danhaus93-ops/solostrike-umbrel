'use strict';
// A share is seen when it lands (3.9.54; share-watcher.js). Gavin, with "Last share 47s" before him and a share every
// five seconds: "Should it restart every time a new share lands/accepted?" The pool writes each into its share log at
// once, but begins a new file about every half a minute and a new folder with every block, and those were looked for
// every fifteen seconds.
const { after, test } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const every = global.setInterval; global.setInterval = (...a) => every(...a).unref();      // so that the test ends
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-last-')), logs = path.join(dir, 'log'); fs.mkdirSync(path.join(logs, '00000065'), { recursive: true }); process.env.CONFIG_DIR = dir;
const { startShareWatcher } = require('../../danhaus93-solostrike/api/src/share-watcher.js');
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('a share is seen within a few seconds, also the first in a new file and in a new block’s folder; none counts twice', async () => {
  const state = { workers: {}, network: { height: 100 } }, seen = [], sec = () => Math.floor(Date.now() / 1000);
  const line = (n, at = sec(), ok = true) => JSON.stringify({ workername: 'a.rig', diff: 1000, sdiff: 1000 + n, result: ok, error: ok ? null : 'Stale', createdate: `${at},500000000` }) + '\n', file = (d, k) => path.join(logs, d, `${String(k).padStart(16, '0')}.sharelog`);
  fs.writeFileSync(file('00000065', 1), line(1));
  startShareWatcher({ state, logDir: logs, savePersist() {}, broadcast() {}, onShare: (w, l) => { seen.push([Math.round(l.sdiff - 1000), Date.now()]); } });
  const wait = async (n, least) => { const from = Date.now(); while (!seen.some(([k]) => k === n)) { assert.ok(Date.now() - from < least, `share ${n} was not seen in ${least} ms`); await sleep(60); } };
  await wait(1, 5000);
  fs.writeFileSync(file('00000065', 2), line(2)); await wait(2, 3500);                                   // the next file
  fs.mkdirSync(path.join(logs, '00000066')); fs.writeFileSync(file('00000066', 3), line(3)); state.network.height = 101; await wait(3, 3500);      // the next block
  // a great many at once, while the watcher looks again and again
  const fd = fs.openSync(file('00000066', 4), 'a'); for (let i = 0; i < 40; i++) { fs.writeSync(fd, Array.from({ length: 500 }, (_, k) => line(10 + i * 500 + k)).join('')); await sleep(110); } fs.closeSync(fd);
  await wait(9 + 20000, 6000); await sleep(2500);
  const c = state.shareCounters['a.rig']; assert.equal(c.accepted, 20003); assert.equal(new Set(seen.map(([k]) => k)).size, seen.length);
  assert.ok(Date.now() - c.lastOkAt < 15000 && c.lastOkAt <= Date.now(), 'when the last one landed');
  // a refused one is not a share that landed, and one from yesterday's log neither; a pool whose clock is ahead says now at the latest
  const was = c.lastOkAt; fs.appendFileSync(file('00000066', 5), line(30001, sec(), false) + line(30002, sec() - 86400)); await wait(30002, 3500); assert.equal(c.lastOkAt, was);
  fs.appendFileSync(file('00000066', 5), line(30003, sec() + 300)); await wait(30003, 3500); assert.ok(c.lastOkAt > was && c.lastOkAt <= Date.now());
  // 3.9.74: the seven without a time in them, which an Antminer with TNA-OS sends as it connects, were never work: no refused shares
  const no = (n, ntime, error) => JSON.stringify({ ...JSON.parse(line(n, sec(), false)), ntime, error }) + '\n', had = [c.rejected, c.stale];
  fs.appendFileSync(file('00000066', 5), Array.from({ length: 7 }, (_, i) => no(30010 + i, '00000000', 'Ntime out of range')).join('') + no(30020, '6790a000', 'Ntime out of range') + no(30021, '6790a000', 'Above target')); await wait(30021, 3500);
  assert.deepEqual([c.empty, c.rejected - had[0], c.stale - had[1], c.rejectReasons], [7, 2, 0, { Stale: 1, 'Ntime out of range': 1, 'Above target': 1 }]); assert.equal(state.shares.rejectedCount, c.rejected);
});
