'use strict';
// LoneStrike Cash's Stratum V2 shares as they land (3.9.54). The engine's own dashboard is asked every five seconds and
// says how many there were; for the beat of each one (share-beat.js) that is too late, and it doesn't say how good
// they were. The SV2 pool writes a line for each into its log, on the volume this container reads its settings from:
//
//   2026-12-27T18:16:05.123456Z  INFO pool_sv2::…: SubmitSharesExtended: valid share | downstream_id: 1, channel_id: 2,
//   sequence_number: 3, share_hash: 0000…, share_work: 65536.0
//
// and right before it what came in, with the number it was found with (3.9.74: it says which of a miner's chips that was):
//
//   … Received SubmitSharesExtended: SubmitSharesExtended(channel_id=2, sequence_number=3, job_id=41, nonce=0x1a2b3c4d, ntime=…)
//
// Only what is new in it is read, whole lines. The engine cuts the file short in place now and then: what is left was
// read before, and is told from what is new by its time.
const fs = require('fs');
const path = require('path');

const LINE = /valid share \| downstream_id: (\d+), channel_id: (\d+), sequence_number: (\d+), share_hash: ([0-9a-fA-F]{64})(?:, share_work: ([\d.]+))?/;
const CAME = /Received SubmitShares\w+: SubmitShares\w+\(channel_id=(\d+), sequence_number=(\d+),.*?\bnonce=0x([0-9a-f]{1,8})\b/;
const D1 = 0xffffn << 208n, MOST = 512 * 1024, KEEP = 60e3;
const difficulty = (hash) => { try { return Number((D1 * 1000n) / BigInt('0x' + hash)) / 1000; } catch (_) { return 0; } };

// onShare(at, difficulty, name, { work, nonce }): name is the worker's, once it is known whose connection that is (whose()); work: the
// difficulty it was asked for; nonce: the number it was found with, null where the pool doesn't tell it
function createSv2Shares({ file = path.join(process.env.CASH_SV2_DIR || '/sv2', 'pool_sv2.log'), onShare, now = Date.now, later = setTimeout } = {}) {
  let from = -1, newest = '', seen = 0, late = [], came = null; const names = new Map();      // late: the last minute's, [second, connection]
  function look() {
    let size; try { size = fs.statSync(file).size; } catch (_) { return; }
    if (from < 0) { from = size; return; }                     // what is there already is no news
    if (size < from) from = 0;                                 // cut short
    if (size === from) return;
    let start = from, text = ''; if (size - start > MOST) start = size - MOST;
    let fd; try {
      fd = fs.openSync(file, 'r'); const b = Buffer.alloc(size - start), got = fs.readSync(fd, b, 0, b.length, start), end = got > 0 ? b.lastIndexOf(10, got - 1) : -1;
      if (end < 0) return;                                     // no whole line yet
      text = b.toString('utf8', start === from ? 0 : b.indexOf(10) + 1, end + 1); from = start + end + 1;
    } catch (_) { return; } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch (_) { /* closed */ } }
    const t = now();
    for (const line of text.split('\n')) {
      const c = CAME.exec(line); if (c) { came = c; continue; }
      const m = LINE.exec(line); if (!m) continue;
      const stamp = (/\d{4}-\d\d-\d\dT[\d:.]+Z/.exec(line.slice(0, 60)) || [''])[0], at = Date.parse(stamp); if (!(at > 0) || !(stamp > newest) || t - at > KEEP) continue;
      newest = stamp; seen = t; const id = `${m[1]}:${m[2]}`; late.push([Math.floor(at / 1000), id]);
      const its = came && came[1] === m[2] && came[2] === m[3] ? parseInt(came[3], 16) : null; came = null;
      try { onShare(Math.min(at, t), difficulty(m[4]), names.get(id) || '', { work: Number(m[5]) || 0, nonce: its }); } catch (_) { /* its beat is lost, no more */ }
    }
    const old = (t - KEEP) / 1000; while (late.length && late[0][0] < old) late.shift();
  }
  return {
    look,
    // the engine says this worker's latest share came in that second: if one connection alone had one then, it is its
    whose(name, second) { const c = new Set(late.filter(([s]) => s === second).map(([, id]) => id)); if (name && c.size === 1) names.set([...c][0], name); if (names.size > 500) names.delete(names.keys().next().value); },
    // The engine has counted shares since `from`. Does the log say them? If not (it can't be read, or it was turned off),
    // the count has to do. After a pause the count can be here before the share's line is read, and then the share had
    // two beats, one of them without its difficulty (3.9.56): so the log is read once more, a second later, before that
    counted(from, silent) { const mute = () => { look(); return seen < from - KEEP; }; if (mute()) later(() => { if (mute()) silent(); }, 1000); },
  };
}

module.exports = { createSv2Shares, difficulty };
