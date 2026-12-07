// sv2-pubkey.js (v3.8.0) - the pool's SV2 authority public key, for the
// stratum2+tcp://host:port/<key> address SV2 miners need.
//
// ckpool keeps the authority secret key in a 0600 file in its config folder
// (sv2_authority_key in ckpool.conf), which this API shares as the same uid.
// We derive the public key from it the way ckpool does and encode it the way
// ckpool prints it: base58check of the version bytes [1, 0] and the 32-byte
// x-only key. The first SV2 builds found it by reading all of ckpool.log into
// memory, which costs as much memory as the log is big and stops working once
// the log is trimmed.
//
// The key is never logged or sent anywhere; only the public key leaves here.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function base58(buf) {
  let n = BigInt('0x' + (buf.length ? buf.toString('hex') : '0'));
  let out = '';
  while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
  for (const b of buf) { if (b !== 0) break; out = '1' + out; }
  return out;
}

function sha256(b) { return crypto.createHash('sha256').update(b).digest(); }

// Same rules as ckpool's read_seckey_file(): the first line that starts (after
// spaces or tabs) with 64 hex digits; blank lines and # comments are skipped.
function seckeyFromFile(text) {
  for (const raw of text.split('\n')) {
    const line = raw.replace(/^[ \t]+/, '');
    if (!line || line[0] === '#' || line[0] === '\r') continue;
    const m = /^[0-9a-fA-F]{64}/.exec(line);
    if (m) return Buffer.from(m[0], 'hex');
  }
  return null;
}

function authorityPubkeyB58(seckey) {
  const ecdh = crypto.createECDH('secp256k1');
  ecdh.setPrivateKey(seckey); // throws on an invalid key
  const xonly = ecdh.getPublicKey(null, 'compressed').subarray(1);
  const payload = Buffer.concat([Buffer.from([1, 0]), xonly]);
  return base58(Buffer.concat([payload, sha256(sha256(payload)).subarray(0, 4)]));
}

let cache = { file: null, mtimeMs: 0, size: 0, key: null };

// The authority key named by ckpool.conf in confDir, or null when SV2 is off
// or ckpool hasn't written the key yet (asked again on the next call).
function getSv2Pubkey(confDir) {
  try {
    const conf = JSON.parse(fs.readFileSync(path.join(confDir, 'ckpool.conf'), 'utf8'));
    if (!Array.isArray(conf.sv2url) || !conf.sv2url.length) return null;
    const file = conf.sv2_authority_key;
    if (typeof file !== 'string' || !file) return null;
    const st = fs.statSync(file);
    if (cache.file === file && cache.mtimeMs === st.mtimeMs && cache.size === st.size) return cache.key;
    const sk = seckeyFromFile(fs.readFileSync(file, 'utf8'));
    const key = sk ? authorityPubkeyB58(sk) : null;
    cache = { file, mtimeMs: st.mtimeMs, size: st.size, key };
    return key;
  } catch (_) {
    return null;
  }
}

module.exports = { getSv2Pubkey, authorityPubkeyB58, seckeyFromFile, base58 };
