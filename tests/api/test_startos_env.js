// Tests for the settings a StartOS install passes the API (3.9.4).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_startos_env.js
//
// On Umbrel the stratum health lights dial the Docker names "ckpool" and
// "stunnel". StartOS has neither: ckpool shares the API's loopback and StartOS
// itself serves the TLS port, so the hosts and the TLS port come from settings.
// Umbrel sets none of them and must see exactly what it saw before.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const API = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api');
const { healthChecks } = require(path.join(API, 'src', 'stratum-health.js'));

const UMBREL = {
  STRATUM_PORT: '32222', STRATUM_PORT_HOBBY: '32223', STRATUM_PORT_NICEHASH: '32225',
  STRATUM_PORT_TLS: '32224', STRATUM_PORT_SV2: '32227',
};

test('Umbrel: the Docker names and internal ports, labelled with the published ports', () => {
  assert.deepEqual(healthChecks(UMBREL), [
    { port: '3333', host: 'ckpool',  tls: false, label: '32222' },
    { port: '3334', host: 'ckpool',  tls: false, label: '32223' },
    { port: '4334', host: 'ckpool',  tls: false, label: '32225' },
    { port: '4333', host: 'stunnel', tls: true,  label: '32224' },
    { port: '3336', host: 'ckpool',  tls: false, tcpOnly: true, label: '32227' },
  ]);
});

test('no settings at all: the community defaults', () => {
  assert.deepEqual(healthChecks({}).map((c) => [c.host, c.port, c.label]), [
    ['ckpool', '3333', '3333'], ['ckpool', '3334', '3334'], ['ckpool', '4334', '4334'],
    ['stunnel', '4333', '4333'], ['ckpool', '3336', '3336'],
  ]);
});

test('StartOS: ckpool on loopback, TLS at the address StartOS serves it on', () => {
  const checks = healthChecks({
    STRATUM_CHECK_HOST: '127.0.0.1',
    STRATUM_TLS_CHECK_HOST: '10.0.3.1',
    STRATUM_TLS_CHECK_PORT: '4339',
    STRATUM_PORT: '3333', STRATUM_PORT_HOBBY: '3334', STRATUM_PORT_NICEHASH: '4334',
    STRATUM_PORT_TLS: '4339', STRATUM_PORT_SV2: '3336',
  });
  assert.deepEqual(checks.filter((c) => !c.tls).map((c) => [c.host, c.port]),
    [['127.0.0.1', '3333'], ['127.0.0.1', '3334'], ['127.0.0.1', '4334'], ['127.0.0.1', '3336']]);
  const tls = checks.find((c) => c.tls);
  assert.deepEqual([tls.host, tls.port, tls.label], ['10.0.3.1', '4339', '4339']);
  // the SV2 port stays a plain TCP check wherever it runs
  assert.equal(checks.find((c) => c.port === '3336').tcpOnly, true);
});
