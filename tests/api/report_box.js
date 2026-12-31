'use strict';
// For the tests of "Report a problem" (3.9.64): a pretend relay, and the opening of what was sent, the way the job in our
// private repository does it (with a key of its own here: the real one is not in this repository).
const crypto = require('crypto'), http = require('http'), path = require('path'), zlib = require('zlib');
const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const WebSocket = require(path.join(API, 'node_modules', 'ws')), { verifyEvent } = require(path.join(API, 'node_modules', 'nostr-tools', 'lib', 'cjs', 'pure.js'));

const pair = crypto.generateKeyPairSync('x25519'), raw = (k, how) => k.export({ format: 'der', type: how }).subarray(-32);
const TO = raw(pair.publicKey, 'spki').toString('base64'), OPEN = raw(pair.privateKey, 'pkcs8').toString('base64');

function unlock(box, open = OPEN, tag = 'lonestrike-report') {
  const priv = crypto.createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b656e04220420', 'hex'), Buffer.from(open, 'base64')]), format: 'der', type: 'pkcs8' }), mine = raw(crypto.createPublicKey(priv), 'spki');
  const once = box.subarray(0, 32), both = crypto.diffieHellman({ privateKey: priv, publicKey: crypto.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b656e032100', 'hex'), once]), format: 'der', type: 'spki' }) });
  const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(crypto.hkdfSync('sha256', both, Buffer.concat([once, mine]), tag, 32)), box.subarray(32, 44)); d.setAuthTag(box.subarray(-16));
  return zlib.gunzipSync(Buffer.concat([d.update(box.subarray(44, -16)), d.final()]), { maxOutputLength: 4e6 });
}
// the events of one relay, in any order → the reports in them
function reportsIn(events, open = OPEN) {
  const by = new Map(), tag = (e, t) => e.tags.find((x) => x[0] === t) || [];
  for (const e of events) { const [, d] = tag(e, 'd'), [, n, of] = tag(e, 'part'), k = `${e.pubkey}:${d.replace(/-\d+$/, '')}`; if (!by.has(k)) by.set(k, { of: Number(of), got: new Map() }); by.get(k).got.set(Number(n), e.content); }
  return [...by.values()].filter((x) => x.got.size === x.of).map((x) => JSON.parse(unlock(Buffer.concat(Array.from({ length: x.of }, (_, i) => Buffer.from(x.got.get(i + 1), 'base64'))), open)));
}

// how: 'ok', 'no' (turns everything away), 'silent' (takes it and says nothing), 'drops' (hangs up at the second one), 'hang' (never even shakes hands)
async function relay(how = 'ok', { clock = 0, slow = 0, date = true } = {}) {
  const got = [], bad = [], heads = [], socks = new Set(), server = http.createServer((q, r) => r.end()).on('connection', (c) => { socks.add(c); c.on('close', () => socks.delete(c)); c.on('error', () => {}); }), wss = how === 'hang' ? null : new WebSocket.Server({ server, maxPayload: 131072 });
  if (!wss) server.on('upgrade', () => {});
  else {
    wss.on('headers', (h) => { if (date) h.push(`Date: ${new Date(Date.now() + clock).toUTCString()}`); });
    wss.on('connection', (ws, req) => {
      heads.push(req.headers); let n = 0;
      ws.on('error', () => {}); ws.on('message', async (m) => {
        const [what, e] = JSON.parse(m.toString()); if (what !== 'EVENT') return; n++;
        const say = (ok, why = '') => ws.send(JSON.stringify(['OK', e.id, ok, why]));
        if (slow) await new Promise((r) => setTimeout(r, slow));
        if (how === 'silent') return; if (how === 'drops' && n > 1) return ws.terminate(); if (how === 'no') return say(false, 'blocked: not on the list');
        if (!verifyEvent(e) || m.length > 65536 || Math.abs(e.created_at * 1000 - (Date.now() + clock)) > 600e3) { bad.push(e); return say(false, 'invalid: no'); }
        got.push(e); say(true);
      });
    });
  }
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { got, bad, heads, url: `ws://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => { server.close(() => r()); for (const c of socks) c.destroy(); }) };
}
module.exports = { TO, OPEN, unlock, reportsIn, relay };
