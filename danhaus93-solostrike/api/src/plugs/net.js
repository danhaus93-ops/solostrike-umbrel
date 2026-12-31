'use strict';
// What every brand of smart plug needs (3.9.64): one web request with a time limit, the home network's addresses, and
// failures that have a name, so the dashboard can say what is wrong and not only that something is.
const http = require('http'), https = require('https'), net = require('net');
const { isLan } = require('../miner-care');

// kind: 'login' (it wants one, or not this one), 'silent' (no answer), 'odd' (an answer nobody expected),
// 'address' (not one of the home network), 'private' (Private mode: nothing goes out)
class PlugError extends Error { constructor(kind, message) { super(message || kind); this.kind = kind; } }
const oops = (kind, message) => new PlugError(kind, message);

const plain = (ip) => String(ip || '').trim().replace(/^::ffff:/i, '').replace(/^\[|\]$/g, '');
const isV4 = (ip) => net.isIPv4(plain(ip));
// An address a plug may have: in the home network, or reached through a VPN; never this computer itself
const homeAddress = (v) => { const ip = plain(v); return net.isIP(ip) && isLan(ip) ? ip : null; };

// A device at home that speaks https made its certificate itself: there is nobody who could vouch for it. Anywhere else it counts
const selfMade = (u) => u.protocol === 'https:' && isLan(plain(u.hostname));

// One request. Redirects are not followed: a plug has no reason to send us anywhere
function request(url, { method = 'GET', headers = {}, body = null, ms = 4000, max = 6e6 } = {}) {
  return new Promise((done, no) => {
    let u; try { u = new URL(url); } catch { return no(oops('address', 'not a web address')); }
    if (!/^https?:$/.test(u.protocol)) return no(oops('address', 'not a web address'));
    let over = false;
    const end = (e, v) => { if (over) return; over = true; clearTimeout(timer); if (e) no(e.kind ? e : oops('silent', e.code || e.message)); else done(v); };
    const data = body == null ? null : Buffer.isBuffer(body) ? body : Buffer.from(String(body));
    const req = (u.protocol === 'https:' ? https : http).request(u, { method, agent: false, headers: { ...headers, ...(data ? { 'Content-Length': data.length } : null) }, ...(selfMade(u) ? { rejectUnauthorized: false } : null) }, (res) => {
      const parts = []; let n = 0;
      res.on('data', (c) => { n += c.length; if (n > max) { req.destroy(); end(oops('odd', 'too long an answer')); } else parts.push(c); });
      res.on('end', () => end(null, { status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
      res.on('error', (e) => end(e)); res.on('aborted', () => end(oops('silent', 'cut off')));
    });
    const timer = setTimeout(() => { req.destroy(); end(oops('silent', 'timeout')); }, ms);
    req.on('error', (e) => end(e));
    if (data) req.write(data); req.end();
  });
}
const json = (r) => { try { const j = JSON.parse(r.body.toString('utf8')); if (j && typeof j === 'object') return j; } catch { /* below */ } throw oops('odd', `HTTP ${r.status}, not JSON`); };

// Does anything listen there?
const open = (host, port, ms = 600) => new Promise((done) => {
  const s = net.connect({ host, port }), end = (v) => { s.destroy(); done(v); };
  s.setTimeout(ms, () => end(false)); s.on('connect', () => end(true)); s.on('error', () => end(false));
});

// The home networks the miners are in ('192.168.1'), the one with most of them first. Not Docker's own, nor a VPN's
function netsOf(ips, most = 3) {
  const n = new Map();
  for (const x of ips || []) {
    const ip = plain(x); if (!isV4(ip) || !/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip) || /^10\.21\./.test(ip)) continue;
    const at = ip.split('.').slice(0, 3).join('.'); n.set(at, (n.get(at) || 0) + 1);
  }
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, most).map(([at]) => at);
}
const hostsOf = (nets) => (nets || []).flatMap((n) => Array.from({ length: 254 }, (_, i) => `${n}.${i + 1}`));

// The same question to many addresses, some at a time; those with nothing to say are left out
async function sweep(hosts, ask, at = 64) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(at, hosts.length) }, async () => { while (i < hosts.length) { const h = hosts[i++]; try { const v = await ask(h); if (v) out.push(v); } catch { /* not one */ } } }));
  return out;
}

module.exports = { PlugError, oops, request, json, open, netsOf, hostsOf, sweep, homeAddress, plain, isLan, selfMade };
