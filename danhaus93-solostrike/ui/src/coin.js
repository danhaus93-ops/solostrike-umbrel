// Which app this dashboard is: LoneStrike (Bitcoin) or LoneStrike Cash
// (Bitcoin Cash). It is fixed per install and known before anything draws:
// the dashboard container serves /coin.js from its LS_COIN setting
// (nginx.conf.template), and index.html loads it ahead of the app. Without it
// (a dev server, an older container) the dashboard is LoneStrike.

const raw = (typeof window !== 'undefined' && window.__LS_COIN) || '';

export const COIN = String(raw).trim().toLowerCase() === 'bch' ? 'bch' : 'btc';
export const IS_CASH = COIN === 'bch';

export const TICKER = IS_CASH ? 'BCH' : 'BTC';

// LoneStrike Cash is released on its own, with its own version number: the
// Cash compose file passes it in (LS_APP_VERSION), and /coin.js hands it over.
// Null in LoneStrike, or when it is missing or not a version.
const rawVersion = (typeof window !== 'undefined' && window.__LS_APP_VERSION) || '';
export const CASH_APP_VERSION = IS_CASH && /^\d+(\.\d+){1,3}$/.test(String(rawVersion).trim()) ? String(rawVersion).trim() : null;
export const APP_NAME = IS_CASH ? 'LoneStrike Cash' : 'LoneStrike';
export const NODE_NAME = IS_CASH ? 'Bitcoin Cash Node' : 'Bitcoin Core';
export const FEE_UNIT = IS_CASH ? 'sat/B' : 'sat/vB';

// A block or transaction on a public explorer. LoneStrike keeps mempool.space;
// Cash uses Blockchair, which Cash 1.4.x linked to.
export function explorerBlockUrl(hashOrHeight) {
  const id = encodeURIComponent(String(hashOrHeight == null ? '' : hashOrHeight));
  return IS_CASH ? `https://blockchair.com/bitcoin-cash/block/${id}` : `https://mempool.space/block/${id}`;
}
export function explorerTxUrl(txid) {
  const id = encodeURIComponent(String(txid == null ? '' : txid));
  return IS_CASH ? `https://blockchair.com/bitcoin-cash/transaction/${id}` : `https://mempool.space/tx/${id}`;
}
export function explorerAddressUrl(address) {
  const id = encodeURIComponent(String(address == null ? '' : address));
  return IS_CASH ? `https://blockchair.com/bitcoin-cash/address/${id}` : `https://mempool.space/address/${id}`;
}

// Cash wording for a string written for Bitcoin, in any of the dashboard's
// languages: LoneStrike → LoneStrike Cash, Bitcoin Core → Bitcoin Cash Node,
// Bitcoin → Bitcoin Cash, BTC → BCH, sat/vB → sat/B. Applied to every
// translated string in Cash (i18n.js makeTT), so the shared text reads right
// in both apps. A no-op in LoneStrike.
const CASH_WORDS = [
  [/\bLoneStrike\b(?! Cash)/g, 'LoneStrike Cash'],
  [/Bitcoin Core/g, 'Bitcoin Cash Node'],
  [/\bBitcoin(?![ -]?Cash)/g, 'Bitcoin Cash'],
  [/\bbitcoin(?![ -]?cash)/g, 'bitcoin cash'],
  [/\bBTC\b/g, 'BCH'],
  [/sat\/vB/g, 'sat/B'],
  [/比特币(?!现金)/g, '比特币现金'],
  [/ビットコイン(?!キャッシュ)/g, 'ビットコインキャッシュ'],
  [/비트코인(?! ?캐시)/g, '비트코인 캐시'],
  [/बिटकॉइन(?! ?कैश)/g, 'बिटकॉइन कैश'],
  [/بيتكوين(?! ?كاش)/g, 'بيتكوين كاش'],
  [/บิตคอยน์(?!แคช)/g, 'บิตคอยน์แคช'],
  [/Биткоин(?! ?[Кк]эш)/g, 'Биткоин Кэш'],
  [/биткоин(?! ?кэш)/g, 'биткоин кэш'],
  [/Біткоїн(?! ?[Кк]еш)/g, 'Біткоїн Кеш'],
  [/біткоїн(?! ?кеш)/g, 'біткоїн кеш'],
];
export function cashWords(s) {
  if (!IS_CASH || typeof s !== 'string' || !s) return s;
  let out = s;
  for (const [re, to] of CASH_WORDS) out = out.replace(re, to);
  return out;
}
