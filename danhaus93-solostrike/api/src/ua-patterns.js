// User-agent pattern library for stratum mining.subscribe detection.
// Order matters: more specific patterns must come first.
// UA = whatever string the miner sent in mining.subscribe.

const UA_PATTERNS = [
  // ── OSS / Hobby (most distinctive UAs, put these first) ──────────────────
  // GekkoScience GekkoAxe runs stock AxeOS but brands itself "gekko" — match it
  // before the generic bitaxe/axe patterns so it isn't swallowed as a Bitaxe.
  { match: /gekko[\s_.-]*axe|gekkoscience|\bgekko\b/i,                                     type: 'GekkoAxe',           icon: '❖', vendor: 'GekkoScience' },
  { match: /bitaxe.*gamma|gamma[\s_.-]*60[12]|bitaxe[\s_.-]*60[12]/i,                      type: 'BitAxe Gamma',       icon: '◆', vendor: 'OSS' },
  { match: /bitaxe.*supra/i,                      type: 'BitAxe Supra',       icon: '◆', vendor: 'OSS' },
  { match: /bitaxe.*ultra/i,                      type: 'BitAxe Ultra',       icon: '◆', vendor: 'OSS' },
  { match: /bitaxe.*max/i,                        type: 'BitAxe Max',         icon: '◆', vendor: 'OSS' },
  { match: /bitaxe/i,                             type: 'BitAxe',             icon: '◆', vendor: 'OSS' },
  // 3.9.52: the miners Gavin sent pictures of (Dec 26). The Hammers' software is their maker's own, so what they call
  // themselves is taken from their names
  { match: /hammer.*bc[\s_.-]*08|\bbc08\b/i,      type: 'Hammer BC08',        icon: '◈', vendor: 'Hammer' },
  { match: /hammer.*bc[\s_.-]*04|\bbc04\b/i,      type: 'Hammer BC04',        icon: '◈', vendor: 'Hammer' },
  { match: /hammer.*thor|thor[\s_.-]*(?:x1|p2)\b|bc[\s_.-]*01[\s_.-]*pro/i, type: 'Hammer Thor', icon: '◈', vendor: 'Hammer' },
  { match: /hammer|\bbc01\b/i,                    type: 'Hammer BC01',        icon: '◈', vendor: 'Hammer' },
  { match: /lucky[\s_.-]*miner|\blv0[678]\b/i,    type: 'Lucky Miner',        icon: '◈', vendor: 'Lucky Miner' },
  { match: /jingle/i,                             type: 'Jingle Miner',    icon: '◈', vendor: 'Jingle Miner' },
  // 3.9.75: TinyChipHub's boards with eight chips say "Zyber8S/v2.11.8-Zyber". By the chips alone they were a NerdQAxe+ or ++
  { match: /zyber[\s_.-]*8[\s_.-]*s/i,             type: 'Zyber 8S',           icon: '◈', vendor: 'TinyChipHub' },
  { match: /zyber[\s_.-]*8[\s_.-]*g/i,             type: 'Zyber 8G',           icon: '◈', vendor: 'TinyChipHub' },
  { match: /zyber/i,                              type: 'Zyber',              icon: '◈', vendor: 'TinyChipHub' },
  // and for a desk or a living room: an Apollo III says "apollo-miner-3/3.0.1" ("futurebit" was taken for an Ebit of
  // Ebang's), a Heatbit Bitair with ChippyOS "chippyos/1.0.2"
  { match: /apollo[\s_.-]*(?:miner[\s_.-]*)?(?:3|iii)\b/i, type: 'FutureBit Apollo III', icon: '▪', vendor: 'FutureBit' },
  { match: /apollo|futurebit/i,                   type: 'FutureBit Apollo',   icon: '▪', vendor: 'FutureBit' },
  { match: /chippy[\s_.-]*(?:os|air)|bitair/i,    type: 'Heatbit Bitair',     icon: '▪', vendor: 'Heatbit' },
  { match: /heatbit/i,                            type: 'Heatbit',            icon: '▪', vendor: 'Heatbit' },
  { match: /nerd[\s_.-]*oct|octaxe/i,             type: 'NerdOctaxe',         icon: '◈', vendor: 'Shufps' },
  { match: /nerd[\s_.-]*qx/i,                     type: 'NerdQX',             icon: '◈', vendor: 'OSS' },
  // 3.9.58: the rest of the family (shufps/ESP-Miner-NerdQAxePlus, main/boards)
  { match: /nerd[\s_.-]*haxe/i,                   type: 'NerdHaxe',           icon: '◈', vendor: 'Shufps' },
  { match: /nerd[\s_.-]*eko/i,                    type: 'NerdEKO',            icon: '◈', vendor: 'Shufps' },
  { match: /^q137[03]\b/i,                        type: 'Q1370',              icon: '◈', vendor: 'Shufps' },
  { match: /nerdqaxe\+\+|nerdqaxeplusplus/i,      type: 'NerdQaxe++',         icon: '◈', vendor: 'Shufps' },
  { match: /nerdqaxe/i,                           type: 'NerdQaxe',           icon: '◈', vendor: 'Shufps' },
  { match: /nerdaxe/i,                            type: 'NerdAxe',            icon: '◈', vendor: 'OSS' },
  // v3.9.4: NerdNOS (a NerdMiner with a BM1397) subscribes as "NerdNOS/V2.0.2".
  { match: /nerd[\s_.-]*nos/i,                    type: 'NerdNOS',            icon: '◈', vendor: 'OSS' },
  { match: /nerdminer/i,                          type: 'NerdMiner',          icon: '◈', vendor: 'OSS' },
  { match: /esp32.*miner|cpuminer.*esp32/i,       type: 'ESP32 Miner',        icon: '◈', vendor: 'OSS' },

  // ── Firmware / OS (check before generic cgminer) ─────────────────────────
  { match: /braiins[- _]?os|\bbos[+]?\b/i,        type: 'Braiins OS',         icon: '⚡', vendor: 'Braiins' },
  { match: /vnish/i,                              type: 'Vnish Firmware',     icon: '⚡', vendor: 'Vnish' },
  { match: /luxos/i,                              type: 'LuxOS Firmware',     icon: '⚡', vendor: 'Luxor' },
  { match: /hiveos/i,                             type: 'HiveOS',             icon: '⚡', vendor: 'Hive' },

  // ── Bitmain Antminer ASICs ───────────────────────────────────────────────
  { match: /s21[\s_.-]*xp/i,                      type: 'Antminer S21 XP',    icon: '⛏', vendor: 'Bitmain' },
  { match: /s21[\s_.-]*pro/i,                     type: 'Antminer S21 Pro',   icon: '⛏', vendor: 'Bitmain' },
  { match: /\bs21\b/i,                            type: 'Antminer S21',       icon: '⛏', vendor: 'Bitmain' },
  { match: /s19[\s_.-]*xp|nakamoto/i,             type: 'Antminer S19 XP',    icon: '⛏', vendor: 'Bitmain' },
  { match: /s19[\s_.-]*k[\s_.-]*pro/i,            type: 'Antminer S19k Pro',  icon: '⛏', vendor: 'Bitmain' },
  { match: /s19[\s_.-]*j[\s_.-]*pro/i,            type: 'Antminer S19j Pro',  icon: '⛏', vendor: 'Bitmain' },
  { match: /s19[\s_.-]*pro/i,                     type: 'Antminer S19 Pro',   icon: '⛏', vendor: 'Bitmain' },
  { match: /\bs19\b/i,                            type: 'Antminer S19',       icon: '⛏', vendor: 'Bitmain' },
  { match: /\bs17|\bs15|\bs9\b/i,                 type: 'Antminer S-legacy',  icon: '⛏', vendor: 'Bitmain' },
  { match: /\bt21|\bt19|\bt17\b/i,                type: 'Antminer T-series',  icon: '⛏', vendor: 'Bitmain' },
  { match: /\bl9|\bl7\b/i,                        type: 'Antminer L-series',  icon: '⛏', vendor: 'Bitmain' },
  { match: /antminer/i,                           type: 'Antminer',           icon: '⛏', vendor: 'Bitmain' },

  // ── MicroBT Whatsminer ──────────────────────────────────────────────────
  { match: /whatsminer/i,                         type: 'Whatsminer',         icon: '⛏', vendor: 'MicroBT' },
  { match: /\bm6[0-9]\b|m60s|m63|m66/i,           type: 'Whatsminer M60+',    icon: '⛏', vendor: 'MicroBT' },
  { match: /\bm5[0-9]\b|m50s|m53|m56/i,           type: 'Whatsminer M50+',    icon: '⛏', vendor: 'MicroBT' },
  { match: /\bm3[0-9]\b|m30s|m31|m33/i,           type: 'Whatsminer M30+',    icon: '⛏', vendor: 'MicroBT' },
  { match: /btminer/i,                            type: 'Whatsminer (btminer)', icon: '⛏', vendor: 'MicroBT' },

  // ── Canaan Avalon ────────────────────────────────────────────────────────
  { match: /avalon[\s_.-]*nano[\s_.-]*3s/i,       type: 'Avalon Nano 3S',     icon: '▸', vendor: 'Canaan' },
  { match: /avalon[\s_.-]*nano/i,                 type: 'Avalon Nano',        icon: '▸', vendor: 'Canaan' },
  { match: /avalon[\s_.-]*q/i,                    type: 'Avalon Q',           icon: '▸', vendor: 'Canaan' },
  { match: /avalon[\s_.-]*1[0-9]+/i,              type: 'Avalon ASIC',        icon: '▸', vendor: 'Canaan' },
  { match: /avalon/i,                             type: 'Avalon',             icon: '▸', vendor: 'Canaan' },
  { match: /cgminer[- _]?avalon/i,                type: 'Avalon (cgminer)',   icon: '▸', vendor: 'Canaan' },

  // ── Innosilicon / Ebang / others ─────────────────────────────────────────
  { match: /innosilicon|\bt3\+?\b/i,              type: 'Innosilicon',        icon: '⛏', vendor: 'Innosilicon' },
  { match: /ebang|ebit/i,                         type: 'Ebang',              icon: '⛏', vendor: 'Ebang' },
  { match: /iceriver/i,                           type: 'IceRiver',           icon: '⛏', vendor: 'IceRiver' },
  { match: /goldshell/i,                          type: 'Goldshell',          icon: '⛏', vendor: 'Goldshell' },

  // ── Rentals / hashpower marketplaces ─────────────────────────────────────
  { match: /nicehash/i,                           type: 'NiceHash',           icon: '⚡', vendor: 'Rented' },
  { match: /miningrigrentals|\bmrr\b/i,           type: 'MiningRigRentals',   icon: '⚡', vendor: 'Rented' },
  { match: /hashpower|rental/i,                   type: 'Rental',             icon: '⚡', vendor: 'Rented' },

  // ── Generic miner software (lowest priority fallbacks) ──────────────────
  { match: /cgminer\/(\d+\.\d+\.\d+)/i,           type: 'cgminer',            icon: '▪', vendor: 'OSS' },
  { match: /cgminer/i,                            type: 'cgminer',            icon: '▪', vendor: 'OSS' },
  { match: /bfgminer/i,                           type: 'bfgminer',           icon: '▪', vendor: 'OSS' },
  { match: /cpuminer/i,                           type: 'cpuminer',           icon: '▪', vendor: 'OSS' },
  { match: /ccminer/i,                            type: 'ccminer',            icon: '▪', vendor: 'OSS' },
  { match: /lolminer/i,                           type: 'lolMiner',           icon: '▪', vendor: 'OSS' },
  { match: /minerstat/i,                          type: 'Minerstat',          icon: '▪', vendor: 'Minerstat' },
  { match: /awesome[- ]?miner/i,                  type: 'Awesome Miner',      icon: '▪', vendor: 'Awesome' },
];

function detectFromUserAgent(ua) {
  if (!ua || typeof ua !== 'string') {
    return { type: null, icon: null, vendor: null };
  }
  const clean = ua.trim();
  if (!clean) return { type: null, icon: null, vendor: null };
  for (const p of UA_PATTERNS) {
    if (p.match.test(clean)) {
      return { type: p.type, icon: p.icon, vendor: p.vendor };
    }
  }
  return { type: null, icon: null, vendor: null };
}

module.exports = { UA_PATTERNS, detectFromUserAgent };
