// Stratum health poller — checks listening state + basic stratum handshake
// on all configured stratum ports every 30 seconds.
//
// Each port can be in one of three states:
//   - 'healthy'  : TCP connect succeeds + server accepts mining.subscribe
//   - 'degraded' : TCP connect succeeds but handshake times out or fails
//   - 'down'     : TCP connect fails entirely (port closed / container crashed)
//
// For port 4333 (TLS), we do a TLS handshake instead of plain TCP.
//
// Results are cached in-memory and served via GET /api/stratum-health.

const net = require('net');
const tls = require('tls');

const CHECK_INTERVAL_MS = 30000; // 30 seconds
const SV2_QUIET_MS = 5 * 60 * 1000; // Cash's SV2 port, while it answers (3.9.21)
const CONNECT_TIMEOUT_MS = 4000; // 4 seconds per port

// In-memory cache, updated by the background poller.
let cache = {
  lastCheckAt: null,
  ports: {},  // { '3333': { status, latencyMs, error }, ... }
};

function now() { return Date.now(); }

// Check a plain TCP stratum port. Connects, sends mining.subscribe, waits for response.
function checkPlainPort(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const started = now();
    const socket = new net.Socket();
    let settled = false;
    const finish = (status, error = null) => {
      if (settled) return;
      settled = true;
      try { socket.destroy(); } catch (_) {}
      resolve({ status, latencyMs: now() - started, error });
    };
    socket.setTimeout(CONNECT_TIMEOUT_MS);
    socket.once('error', (err) => finish('down', err.code || err.message));
    socket.once('timeout', () => finish('down', 'timeout'));
    socket.connect(port, host, () => {
      // Send a basic stratum subscribe — should get JSON-RPC response
      const msg = JSON.stringify({ id: 1, method: 'mining.subscribe', params: ['SoloStrikeHealthCheck/1.0'] }) + '\n';
      socket.write(msg);
      let buf = '';
      socket.on('data', (chunk) => {
        buf += chunk.toString();
        if (buf.includes('\n')) {
          // Got at least one line back — check if it looks like JSON-RPC
          if (buf.includes('"result"') || buf.includes('"error"') || buf.includes('"id"')) {
            finish('healthy');
          } else {
            finish('degraded', 'unexpected_response');
          }
        }
      });
    });
  });
}

// Check a TLS stratum port. Performs TLS handshake, then stratum subscribe.
function checkTlsPort(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const started = now();
    let settled = false;
    const finish = (status, error = null) => {
      if (settled) return;
      settled = true;
      try { socket.destroy(); } catch (_) {}
      resolve({ status, latencyMs: now() - started, error });
    };
    const socket = tls.connect({
      port,
      host,
      rejectUnauthorized: false, // self-signed cert is expected
      timeout: CONNECT_TIMEOUT_MS,
    }, () => {
      // TLS handshake succeeded — now try stratum
      const msg = JSON.stringify({ id: 1, method: 'mining.subscribe', params: ['SoloStrikeHealthCheck/1.0'] }) + '\n';
      socket.write(msg);
      let buf = '';
      socket.on('data', (chunk) => {
        buf += chunk.toString();
        if (buf.includes('\n')) {
          if (buf.includes('"result"') || buf.includes('"error"') || buf.includes('"id"')) {
            finish('healthy');
          } else {
            finish('degraded', 'unexpected_response');
          }
        }
      });
    });
    socket.once('error', (err) => finish('down', err.code || err.message));
    socket.once('timeout', () => finish('down', 'tls_timeout'));
  });
}

// v3.8.0: SV2 (Noise) ports can't answer a V1 mining.subscribe, so a
// protocol probe always reads degraded. Liveness = TCP accept only.
function checkTcpOnly(port, host) {
  return new Promise((resolve) => {
    const net = require('net');
    const socket = new net.Socket();
    const done = (status, reason) => {
      try { socket.destroy(); } catch (_) {}
      resolve({ status, reason });
    };
    socket.setTimeout(4000);
    socket.once('connect', () => done('healthy', 'tcp_ok'));
    socket.once('timeout', () => done('down', 'tcp_timeout'));
    socket.once('error', () => done('down', 'tcp_error'));
    socket.connect(Number(port), host);
  });
}

function healthChecks(env = process.env) {
  // LoneStrike Cash: asicseer-pool's one V1 port (3333 in its container,
  // published as STRATUM_PORT) and the SV2 pool's port.
  if (require('./coin').coinId(env) === 'bch') {
    return [
      { port: '3333', host: env.STRATUM_CHECK_HOST || 'sslabs-solostrike-cash_pool_1', tls: false, label: env.STRATUM_PORT || '3335' },
      // 3.9.21: quietMs. The SV2 pool logs every connection that closes before
      // its Noise handshake as a new miner and an ERROR ("Noise handshake failed
      // error=SocketClosed"): a probe every 30 s filled its log, which the
      // engine reads and the SV2 log download hands out. Once the port answers,
      // it's probed every 5 minutes; while it's down or unknown, every 30 s.
      { port: env.STRATUM_SV2_CHECK_PORT || '33333', host: env.STRATUM_SV2_CHECK_HOST || 'sslabs-solostrike-cash_sv2-pool_1',
        tls: false, tcpOnly: true, label: env.STRATUM_PORT_SV2 || '33333', quietMs: SV2_QUIET_MS },
    ];
  }
  // On Umbrel ckpool listens on ckpool:3333, ckpool:3334 and ckpool:4334
  // (NiceHash high-diff), and stunnel on stunnel:4333.
  // v3.9.4: the hosts come from settings where the Docker names don't exist.
  // On StartOS ckpool shares the API's loopback, and StartOS itself serves TLS.
  const ck = env.STRATUM_CHECK_HOST || 'ckpool';
  const tlsHost = env.STRATUM_TLS_CHECK_HOST || 'stunnel';
  const tlsPort = env.STRATUM_TLS_CHECK_PORT || '4333';
  const checks = [
    { port: '3333', host: ck,      tls: false, label: env.STRATUM_PORT          || '3333' },
    { port: '3334', host: ck,      tls: false, label: env.STRATUM_PORT_HOBBY    || '3334' },
    { port: '4334', host: ck,      tls: false, label: env.STRATUM_PORT_NICEHASH || '4334' },
    { port: tlsPort, host: tlsHost, tls: true, label: env.STRATUM_PORT_TLS      || '4333' },
    { port: '3336', host: ck,      tls: false, tcpOnly: true, label: env.STRATUM_PORT_SV2      || '3336' },
  ];
  return checks;
}

// a check with quietMs keeps its last healthy result that long: label -> { at, result }
const lastProbe = new Map();
async function runHealthCheck(at = now(), env = process.env) {
  const checks = healthChecks(env);
  const results = await Promise.all(
    checks.map(async (c) => {
      const last = c.quietMs ? lastProbe.get(c.label) : null;
      if (last && last.result.status === 'healthy' && at - last.at < c.quietMs) return [c.label, last.result];
      const result = c.tcpOnly
        ? await checkTcpOnly(Number(c.port), c.host)
        : c.tls
        ? await checkTlsPort(Number(c.port), c.host)
        : await checkPlainPort(Number(c.port), c.host);
      if (c.quietMs) lastProbe.set(c.label, { at, result });
      return [c.label, result];
    })
  );
  const ports = {};
  for (const [port, result] of results) ports[port] = result;
  cache = { lastCheckAt: now(), ports };
}

function startStratumHealthPoller() {
  // Run immediately, then every CHECK_INTERVAL_MS
  runHealthCheck().catch((err) => console.error('[stratum-health] initial check failed:', err));
  setInterval(() => {
    runHealthCheck().catch((err) => console.error('[stratum-health] check failed:', err));
  }, CHECK_INTERVAL_MS);
}

function getStratumHealth() {
  return {
    lastCheckAt: cache.lastCheckAt,
    ports: cache.ports,
  };
}

// The checks are exported for tests/ui/test_port_light.mjs, which runs them
// against real sockets and feeds the result to the dashboard's port light.
module.exports = { startStratumHealthPoller, getStratumHealth, healthChecks, checkPlainPort, checkTlsPort, checkTcpOnly,
                   runHealthCheck, SV2_QUIET_MS, _forgetProbes: () => lastProbe.clear() };
