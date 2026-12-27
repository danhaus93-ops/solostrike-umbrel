'use strict';
// How much the difficulty changes next, and when (3.9.54): the way mempool.space works it out, whose number other
// pools show, too. Gavin (Dec 27), who had +12.67% here and +0.69% there: "Comparing with Gobrrr they are different!"
//
// It is told from how fast the blocks come. Right after a change there are only a few of the new period, and blocks
// come by chance: with 74 of them the forecast is off by 12% to either side. So during a period's first quarter the
// blocks before it count, too, the last 503 altogether, those from before the change at the pace they would have had
// at today's difficulty.
const PERIOD = 2016, EVERY = 600, WINDOW = 503;

// Times in seconds. height: of the newest block, tip: its time; start: the time of the period's first block; before:
// the time of the block WINDOW below the newest; last: the change this period began with, in percent
function forecast({ height, start, before = null, last = null, tip = null, now = Date.now() / 1000 }) {
  const done = height % PERIOD, left = PERIOD - done, spent = Math.max(0, now - start);
  let each, change;
  if (done < WINDOW && before > 0 && before < start && Number.isFinite(last)) {
    const span = spent + (start - before) * (1 + last / 100);
    each = span / WINDOW; change = EVERY / (span / (WINDOW + 1)) - 1;
  } else {
    // (with a node that doesn't tell what came before: within what the network allows, from the first block on)
    const all = done === PERIOD - 1 && tip > start ? tip - start : spent;
    each = done > 0 ? Math.min(4 * EVERY, Math.max(EVERY / 4, spent / done)) : EVERY; change = done > 0 && all > 0 ? EVERY / (all / (done + 1)) - 1 : 0;
  }
  return { progressPercent: (done / PERIOD) * 100, difficultyChange: Math.max(-75, Math.min(300, change * 100)), remainingBlocks: left, remainingTime: left * each * 1000 };
}

module.exports = { forecast, PERIOD, WINDOW };
