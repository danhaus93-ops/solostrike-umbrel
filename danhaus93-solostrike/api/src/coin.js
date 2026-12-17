'use strict';
// Which app this install is: LoneStrike (Bitcoin) or LoneStrike Cash (Bitcoin
// Cash). The two apps run this same code. Each app's install files set
// LS_COIN once (bch for Cash); nobody using either app ever sees or changes it.

const COINS = {
  btc: {
    id: 'btc', ticker: 'BTC', name: 'Bitcoin', app: 'LoneStrike',
    // Pulse: each app has its own network. Pools only ever see their own coin's.
    pulseTag: 'solostrike-stats',
  },
  bch: {
    id: 'bch', ticker: 'BCH', name: 'Bitcoin Cash', app: 'LoneStrike Cash',
    pulseTag: 'lonestrike-cash-stats',
  },
};

function coinId(env = process.env) {
  return String((env && env.LS_COIN) || '').trim().toLowerCase() === 'bch' ? 'bch' : 'btc';
}

const COIN = COINS[coinId()];

module.exports = { COINS, COIN, coinId, isCash: COIN.id === 'bch' };
