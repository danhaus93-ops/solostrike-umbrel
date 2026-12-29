// Bitcoin address validation.
// Covers: P2PKH (1...), P2SH (3...), Bech32 mainnet (bc1...), testnet (tb1...).
// Not a full checksum validator — that's what ckpool does. This just blocks
// obviously-wrong input before we write it to ckpool.conf and crash it.
const ADDRESS_RE = /^(bc1[a-z0-9]{6,87}|tb1[a-z0-9]{6,87}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/;

function isValidBtcAddress(addr) {
  if (!addr || typeof addr !== 'string') return false;
  const a = addr.trim();
  if (a.length < 26 || a.length > 90) return false;
  return ADDRESS_RE.test(a);
}

// Bitcoin Cash payout addresses (LoneStrike Cash), as Cash 1.4.x checks them:
// cashaddr with a 20-byte hash (exactly 42 characters after the prefix) or a
// legacy 1.../3... address. A longer cashaddr is a bigger hash (P2SH32), which
// the pool cannot pay to: accepting one used to crash-loop the SV2 pool.
function isValidBchAddress(addr) {
  if (!addr || typeof addr !== 'string') return false;
  const a = addr.trim();
  if (a.length > 110) return false;
  if (/^(bitcoincash:|bchtest:|bchreg:)?[qp][0-9a-z]{41}$/i.test(a)) return true;
  return /^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(a);
}

// The address this app's coin can pay to.
function isValidPayoutAddress(addr) {
  return require('./coin').isCash ? isValidBchAddress(addr) : isValidBtcAddress(addr);
}

// 3.9.60: a Bitcoin Cash address can be written with bitcoincash: in front or without, and in capitals. Typed again in another
// spelling it is still the same address, so the one that is saved stays: LoneStrike Cash files its Stratum V2 miners under it as
// it is written, and with another spelling each one was a new miner, without its nickname, and once more in Near Strikes.
function asSaved(typed, saved) {
  const plain = (a) => { const s = String(a || '').trim().replace(/^(bitcoincash|bchtest|bchreg):/i, ''); return /^[qp][0-9a-z]{41}$/i.test(s) ? s.toLowerCase() : s; };
  return saved && plain(typed) === plain(saved) ? saved : typed;
}

// 3.9.61: both pools work in solo mode, where a found block pays the address in the username of the miner that found it,
// whatever stands in Settings. → that address when it is another one than the saved, else null. Seen while writing the
// manual: the app said nothing of it, and whoever changed the address in Settings alone was still paid at the old one.
function paysOther(name, saved) {
  const a = String(name || '').split(/[._]/)[0].trim(), old = (s) => /^[13]/.test(s);
  if (!saved || !isValidPayoutAddress(a) || asSaved(a, saved) === saved) return null;
  // the same Bitcoin Cash address also has an old spelling (1…, 3…): one of each may well be the same
  return require('./coin').isCash && old(a) !== old(saved) ? null : a;
}

// CSV-injection guard: if a field starts with =, +, -, @, or tab,
// Excel/Sheets can interpret it as a formula. Prefix a single quote
// to neutralize the formula while keeping the value human-readable.
// See https://owasp.org/www-community/attacks/CSV_Injection
function csvEscape(value) {
  if (value === null || value === undefined) return '';
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function rowsToCsv(rows) {
  return rows.map(r => r.map(csvEscape).join(',')).join('\n');
}

module.exports = { isValidBtcAddress, isValidBchAddress, isValidPayoutAddress, asSaved, paysOther, csvEscape, rowsToCsv };
