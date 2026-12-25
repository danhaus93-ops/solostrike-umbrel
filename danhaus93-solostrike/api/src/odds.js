// The chance of a block, and the two hashrates it is judged by (3.9.45).
//
// Until 3.9.44 the odds were your hashrate against the network's, both as they were shown: yours over the
// last minute, the network's over the last 120 blocks. Blocks come by chance, so that reads 9% too high or
// too low all the time, and one miner's last minute another 17%. On December 25th 2026 the network read 750
// EH/s after a slow day, and everybody's odds looked 29% better than they were.
//
// The difficulty has no such noise. It says how many hashes a block takes on average, difficulty x 2^32, so
// how long your miners need follows from it exactly, whatever the rest of the network does.

const HASHES = 2 ** 32;                 // per unit of difficulty
const SLOT = 600, DAY = 86400;          // seconds: a block every ten minutes, on both chains

const NONE = { perBlock: 0, expectedDays: null, perDay: 0, perWeek: 0, perMonth: 0, perYear: 0 };

function oddsFor(hashrate, difficulty) {
  const perSecond = Number(hashrate) / (Number(difficulty) * HASHES);      // blocks, on average
  if (!(perSecond > 0) || !Number.isFinite(perSecond)) return { ...NONE };
  // (expm1: a NerdMiner's chance is so small that 1 - (1 - p) is 0 in floating point)
  const within = (seconds) => -Math.expm1(-perSecond * seconds);
  return {
    perBlock: within(SLOT), expectedDays: 1 / perSecond / DAY,
    perDay: within(DAY), perWeek: within(7 * DAY), perMonth: within(30 * DAY), perYear: within(365 * DAY),
  };
}

// Your hashrate for the odds: the last hour's, which is right within 3% for a single miner, as long as it is
// steady. When it really changes (a rental starts, a miner is unplugged), the last minutes say so first: then
// theirs, the last quarter of an hour's if that agrees with them and the last five minutes' if not.
// h: state.hashrate, with the averages of the dashboard's own history (they outlive a restart of the pool).
function steadyHashrate(h) {
  const now = Number(h && h.current) || 0;
  if (!(now > 0)) return 0;             // nobody is mining
  const a = (h && h.averages) || {};
  const five = Number(a.hr5m) || now, quarter = Number(a.hr15m) || five, hour = Number(a.hr1h) || quarter;
  if (Math.abs(quarter - hour) <= 0.15 * hour && Math.abs(five - hour) <= 0.3 * hour) return hour;
  return Math.abs(five - quarter) <= 0.25 * quarter ? quarter : five;
}

// The network's hashrate, from the node. Nobody can measure it: there are only the blocks, six an hour, and
// they come by chance. Over the last week of them it is right within 3%, over the last day within 8%. So it is
// the week's, unless the last day is so far from it that chance doesn't explain it (three standard deviations,
// 23%): then the day's. That way luck moves it by 4%, and when half the network goes dark it says so within a
// day or so, not after a week. Both go to the screens, with which of them the number is.
// Asked again only when there is a new block. fallback: what getmininginfo said, over 120 blocks, for a node
// that doesn't answer this.
const WEEK_BLOCKS = 1008, DAY_BLOCKS = 144;
const LUCK = 3 * Math.sqrt(1 / DAY_BLOCKS - 1 / WEEK_BLOCKS);
function createNetworkHashrate(rpc) {
  let had = null;
  const over = async (blocks) => {
    try { const v = Number(await rpc('getnetworkhashps', [blocks])); return v > 0 ? v : null; } catch { return null; }
  };
  return async (tip, fallback) => {
    if (had && had.tip === tip) return had.is;
    const [w, d] = await Promise.all([over(WEEK_BLOCKS), over(DAY_BLOCKS)]);
    const week = w || d || Number(fallback) || 0, day = d || week;
    const changed = Math.abs(day - week) > LUCK * week;
    const is = { hashrate: changed ? day : week, hashrateOver: !w ? null : changed ? 'day' : 'week', hashrateWeek: week, hashrateDay: day };
    if (w && d) had = { tip, is };      // otherwise it is asked again with the next look at the node
    return is;
  };
}

module.exports = { oddsFor, steadyHashrate, createNetworkHashrate, WEEK_BLOCKS, DAY_BLOCKS };
