'use strict';
// A report on its way (3.9.64). Gavin: "Should we not have it all in the app? Why make it open a github?" LoneStrike runs
// on everybody's own computer, there is no server of ours that could take one. So a report goes the way Pulse goes, over
// the same public relays (through Tor when Pulse does), but locked: only who holds the other half of TO can open it. A key
// made for this one report signs it, so nothing in it says which pool on Pulse it came from. The relays are asked to
// forget it after 30 days. A job in a private repository of ours looks once an hour for what has come in.
const crypto = require('crypto'), zlib = require('zlib'), WebSocket = require('ws');
const { generateSecretKey, finalizeEvent } = require('nostr-tools/pure');

const TO = 'ELvDNSKyTCJD2b0qu6vvFRrBia+QE5OeAQSavbUzfRs=';
const KIND = 30078, TAG = 'lonestrike-report';          // the kind Pulse sends, which these relays are known to take
const PIECE = 36000, KEPT = 30 * 86400;                 // most relays take 64 kB at once; in seconds
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';      // none that looks like another
const X25519 = Buffer.from('302a300506032b656e032100', 'hex');

const newId = () => Array.from({ length: 6 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');

// Locked for the holder of the other half: 32 bytes of a key made for this one time, 12 of a start value, the text, 16 that prove it whole
function lock(bytes, to = TO) {
  const theirs = Buffer.from(to, 'base64'), once = crypto.generateKeyPairSync('x25519'), mine = once.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
  const both = crypto.diffieHellman({ privateKey: once.privateKey, publicKey: crypto.createPublicKey({ key: Buffer.concat([X25519, theirs]), format: 'der', type: 'spki' }) });
  const key = Buffer.from(crypto.hkdfSync('sha256', both, Buffer.concat([mine, theirs]), TAG, 32)), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  return Buffer.concat([mine, iv, c.update(bytes), c.final(), c.getAuthTag()]);
}

function wrap(report, to = TO) {
  const all = lock(zlib.gzipSync(Buffer.from(JSON.stringify(report))), to), pieces = [];
  for (let i = 0; i < all.length; i += PIECE) pieces.push(all.subarray(i, i + PIECE).toString('base64'));
  return { id: report.id, pieces, secret: generateSecretKey() };
}
// at: by the relay's own clock. A relay turns away what comes from a computer whose clock is wrong, and that may be the very thing somebody reports
const signed = ({ id, pieces, secret }, at) => pieces.map((content, i) => finalizeEvent({ kind: KIND, created_at: at, content, tags: [['d', `${id}-${i + 1}`], ['t', TAG], ['part', String(i + 1), String(pieces.length)], ['expiration', String(at + KEPT)]] }, secret));

// all of it to one relay, piece after piece. Resolves to { url, ok, why }
function give(mail, url, { options = {}, wait = 12000, now = Date.now } = {}) {
  return new Promise((resolve) => {
    let ws = null, timer = null, events = null, i = 0, off = 0, over = false;
    const end = (ok, why) => { if (over) return; over = true; clearTimeout(timer); try { ws && ws.terminate(); } catch { /* gone already */ } resolve({ url, ok, why: ok ? null : String(why || 'no').slice(0, 120) }); };
    const soon = (what) => { clearTimeout(timer); timer = setTimeout(() => end(false, what), wait); };
    const next = () => { if (i === events.length) return end(true); soon('no answer'); ws.send(JSON.stringify(['EVENT', events[i]]), (e) => { if (e) end(false, e.message); }); };
    try { ws = new WebSocket(url, { ...options, handshakeTimeout: wait, perMessageDeflate: false, maxPayload: 2 * 1024 * 1024 }); } catch (e) { return end(false, e.message); }
    soon('no connection');
    ws.on('upgrade', (res) => { const t = Date.parse((res.headers || {}).date || ''); if (Number.isFinite(t) && Math.abs(t - now()) > 60000) off = t - now(); });
    ws.on('open', () => { events = signed(mail, Math.floor((now() + off) / 1000)); next(); });
    ws.on('message', (raw) => {
      let m; try { m = JSON.parse(raw.toString()); } catch { return; }
      if (!Array.isArray(m) || m[0] !== 'OK' || !events || i >= events.length || m[1] !== events[i].id) return;
      if (m[2] !== true && !/^duplicate/i.test(String(m[3] || ''))) return end(false, m[3] || 'refused');
      i++; next();
    });
    ws.on('error', (e) => end(false, e.message)); ws.on('close', () => end(false, 'closed'));
  });
}

// To eight at once (relays: best first), and to the next eight only if fewer than `enough` of them took it. It counts as sent
// when `enough` have all of it, or one, once the others are through; the rest goes on behind it. options(url): how that
// relay is reached
async function post(mail, relays, { options = () => ({}), enough = 2, most = 30000, wait, now, at = 8 } = {}) {
  let took = 0, asked = 0; const why = [];
  for (let i = 0; i < relays.length && took < enough; i += at) {
    const wave = relays.slice(i, i + at); let left = wave.length, ready; asked += wave.length;
    const first = new Promise((r) => { ready = r; }), late = setTimeout(() => ready(), most);
    for (const url of wave) give(mail, url, { options: options(url), wait, now }).then((r) => { if (r.ok) took++; else why.push(`${url.replace(/^wss?:\/\//, '')}: ${r.why}`); left--; if (took >= enough || !left) ready(); });
    await first; clearTimeout(late);
  }
  return { ok: took > 0, took, asked, why };
}

module.exports = { TO, KIND, TAG, PIECE, LETTERS, newId, lock, wrap, signed, give, post };
