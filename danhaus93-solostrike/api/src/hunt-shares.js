'use strict';
// The shares that The Hunt's Nonce Field and Hash Ticker are made of (3.9.55). Gavin: "So explain how the nonce field and
// hash ticker show shares or work? They almost appear to be just for visual looks", and then: "Everything needs to be
// accurate, real and functional!" Every light in the one and every strand in the other is a share of this pool: the
// nonce it was found at and the hash it has, as the engine wrote them into its log.
//
// Kept are the shares that had a beat (share-beat.js: each one, or the best of a third of a second when many land), for as
// long as they are good for: an ordinary one for ten minutes, one as good as an hour brings for a day. And no more than
// MOST of them: those with the least time left go first.
const MOST = 600, SHORT = 600e3, LONG = 86400e3, DIGITS = 28, T32 = 2 ** 32, WEAK = 3, GREAT = 3600;

// How good a share is, 0 to 1: by how long the pool takes, on average, to find one like it (ui/src/share-beat.js has it, too)
function strength(d, best, hashrate) {
  if (best) return 1;
  if (!(d > 0) || !(hashrate > 0)) return 0;
  return Math.max(0, Math.min(1, Math.log(((d * T32) / hashrate) / WEAK) / Math.log(GREAT / WEAK)));
}
const lifeOf = (f) => SHORT * Math.pow(LONG / SHORT, Math.max(0, Math.min(1, f)));

// What a share's hash begins with, from its difficulty: 0xffff · 2^208 / d, in as many digits as are asked for
const startOf = (d, digits = DIGITS) => BigInt(Math.floor((65535 / d) * 2 ** (4 * (digits - 12)))).toString(16).padStart(digits, '0');
// The hash and the nonce of a line of the share log, or null for what isn't there. The hash has to be that of the difficulty
// it stands beside: written the other way round it is turned, and what doesn't fit is replaced by the digits that are certain
function detailOf(line) {
  const d = Number(line && line.sdiff), nonce = line && /^[0-9a-f]{8}$/i.test(line.nonce || '') ? parseInt(line.nonce, 16) : null;
  let hash = '';
  if (d > 0) {
    const real = startOf(d), n = Number(`0x${real}`), fits = (h) => Math.abs(Number(`0x${h.slice(0, DIGITS)}`) / n - 1) < 1e-3;
    const said = /^[0-9a-f]{64}$/i.test(line.hash || '') ? line.hash.toLowerCase() : '', turned = said && said.match(/../g).reverse().join('');
    hash = said && fits(said) ? said.slice(0, DIGITS) : said && fits(turned) ? turned.slice(0, DIGITS) : real.slice(0, real.search(/[1-9a-f]|$/) + 5);
  }
  return nonce === null && !hash ? null : [nonce, hash];
}

function createHuntShares({ now = Date.now, hashrate = () => 0 } = {}) {
  let list = [];      // { at, d, nonce, hash, name, f, best }, oldest first
  const left = (s, t) => s.at + lifeOf(s.f) - t;
  const prune = () => {
    const t = now(); list = list.filter((s) => left(s, t) > 0 && s.at < t + 60e3);
    if (list.length > MOST) { const keep = new Set([...list].sort((a, b) => left(b, t) - left(a, t)).slice(0, MOST)); list = list.filter((s) => keep.has(s)); }
  };
  return {
    // beats as they are told (share-beat.js): [[due in ms, how many, difficulty, 1 for a new best, rentals, [nonce, hash, whose]], …]
    told(beats) {
      const t = now(), hr = Number(hashrate()) || 0;
      for (const [wait, , d, best, , x] of beats) if (Array.isArray(x)) list.push({ at: Math.round(t + wait), d, nonce: x[0], hash: x[1], name: x[2] || '', f: Number(strength(d, best, hr).toFixed(3)), best: best ? 1 : 0 });
      prune();
    },
    // for a page: whose they are once, and then by number
    all() {
      prune(); const names = [...new Set(list.map((s) => s.name))], nr = new Map(names.map((n, i) => [n, i]));
      return { now: now(), names, shares: list.map((s) => [s.at, s.d, s.nonce, s.hash, nr.get(s.name), s.f, s.best]) };
    },
    save() { const { names, shares } = this.all(); return { names, shares }; },
    load(saved) {
      if (!saved || !Array.isArray(saved.names) || !Array.isArray(saved.shares)) return;
      const good = saved.shares.filter((s) => Array.isArray(s) && s[0] > 0 && s[1] > 0 && (s[2] === null || Number.isInteger(s[2])) && typeof s[3] === 'string' && typeof saved.names[s[4]] === 'string')
        .map(([at, d, nonce, hash, i, f, best]) => ({ at, d, nonce, hash, name: saved.names[i], f: Math.max(0, Math.min(1, Number(f) || 0)), best: best ? 1 : 0 }));
      list = [...good, ...list].sort((a, b) => a.at - b.at); prune();
    },
  };
}

module.exports = { createHuntShares, detailOf, startOf, strength, lifeOf, MOST };
