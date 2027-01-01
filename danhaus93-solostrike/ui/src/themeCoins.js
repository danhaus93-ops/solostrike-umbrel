// The theme coins (3.9.47): one for every theme of both apps, drawn for them. Gavin: "Okay, but lets make it worth it!
// What about different unique chips/coins that correspond to each theme?" Written by the script that exports them:
// for a list (144 px) and for a coin on its own (420 px).
export const COINS = {
  btc: {
    classic: ['/coins/btc-classic.webp?v=e7c53377', '/coins/btc-classic-l.webp?v=96085e27'],
    galaxy: ['/coins/btc-galaxy.webp?v=454b3170', '/coins/btc-galaxy-l.webp?v=04484422'],
    matrix: ['/coins/btc-matrix.webp?v=0989a16f', '/coins/btc-matrix-l.webp?v=eee48b63'],
    synth: ['/coins/btc-synth.webp?v=817f2fb6', '/coins/btc-synth-l.webp?v=5dbb4f76'],
    arctic: ['/coins/btc-arctic.webp?v=98bda44e', '/coins/btc-arctic-l.webp?v=e5870f9d'],
    blood: ['/coins/btc-blood.webp?v=71f9d239', '/coins/btc-blood-l.webp?v=960fd558'],
    paper: ['/coins/btc-paper.webp?v=717bd64c', '/coins/btc-paper-l.webp?v=2910db10'],
    emerald: ['/coins/btc-emerald.webp?v=15596244', '/coins/btc-emerald-l.webp?v=feacae8e'],
    sapphire: ['/coins/btc-sapphire.webp?v=6109676c', '/coins/btc-sapphire-l.webp?v=e3a50c4c'],
    steampunk: ['/coins/btc-steampunk.webp?v=06094e28', '/coins/btc-steampunk-l.webp?v=a0933e7a'],
    holidays: ['/coins/btc-holidays.webp?v=58a2c8e4', '/coins/btc-holidays-l.webp?v=eb61be52'],
  },
  bch: {
    cash: ['/coins/bch-cash.webp?v=04771f14', '/coins/bch-cash-l.webp?v=1b423623'],
    steampunk: ['/coins/bch-steampunk.webp?v=e30f9df9', '/coins/bch-steampunk-l.webp?v=b586d4eb'],
    greenback: ['/coins/bch-greenback.webp?v=7f2ed4bd', '/coins/bch-greenback-l.webp?v=4218c20d'],
    vault: ['/coins/bch-vault.webp?v=5a5b93a5', '/coins/bch-vault-l.webp?v=53484260'],
    roll: ['/coins/bch-roll.webp?v=ec75693f', '/coins/bch-roll-l.webp?v=e9f9f968'],
    jade: ['/coins/bch-jade.webp?v=da0ed485', '/coins/bch-jade-l.webp?v=31915cff'],
    bare: ['/coins/bch-bare.webp?v=286ce7b7', '/coins/bch-bare-l.webp?v=f856c826'],
  },
};
// a coin nobody has struck: a pool whose version doesn't say its theme, or one this version doesn't know
export const BLANK = ['/coins/blank.webp?v=34021a3e', '/coins/blank-l.webp?v=702420ff'];
