// Why a share was refused, in plain words, and in which color (3.9.56). The Share Stats card had these words alone; the pool's
// and a miner's own window showed the engine's name of it in red, "hardware/config". Gavin: "My S19XP already has 7 above target!"
export const WHY = {
  'Above target': 'Just under the difficulty the pool asked for. Normal right after it changes.',
  Stale: 'It came in after a new block. Lots of these: a slow connection.',
  Duplicate: 'The miner sent the same share twice. Often too much overclock.',
  'Invalid JobID': 'For work that is over, usually after a reconnect.',
  // S19 XP with TNA-OS (3.9.71): about seven a time it connects, with no time in them at all, before it has its first job
  'Ntime out of range': 'Its time doesn’t fit the job. A few right after connecting are normal. Lots of these: the miner’s clock is off.',
  'Invalid version mask': 'The miner changed bits it may not. Its firmware may need an update.',
};
// a matter of time, a rare one, or something to look at
export const toneOf = (reason) => (/stale|invalid.?jobid|old.?job|expired|above.?target|ntime/i.test(reason) ? 'var(--warm)' : /duplicate|bad.?nonce|coinbase/i.test(reason) ? 'var(--text-2)' : 'var(--red)');
