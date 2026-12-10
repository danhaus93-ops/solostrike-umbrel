// Tests for the 3.8.6 port lights on the Stratum card.
//
//   cd danhaus93-solostrike/api && npm ci && node --test ../../tests/ui/test_port_light.mjs
//
// The API's poller reports a working port as 'healthy'; before 3.8.6 the card
// looked for 'open', so every working port showed a red ✕. These tests run
// the API's own checks against real sockets and hand each result to the
// dashboard's portLight(), so the two can't drift apart again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const health = createRequire(import.meta.url)(path.join(APP, 'api', 'src', 'stratum-health.js'));
const { portLight } = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'portLight.js')).href);

function serve(onSocket) {
  return new Promise((resolve) => {
    const srv = net.createServer(onSocket);
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}
const portOf = (srv) => srv.address().port;
const close = (srv) => new Promise((resolve) => srv.close(resolve));

test('a stratum port that answers mining.subscribe lights green', async () => {
  const srv = await serve((sock) => sock.once('data', () =>
    sock.write('{"id":1,"result":[[["mining.notify","ae6812eb4cd7735a302a8a9dd95cf71f"]],"08000002",4],"error":null}\n')));
  const r = await health.checkPlainPort(portOf(srv), '127.0.0.1');
  await close(srv);
  assert.equal(r.status, 'healthy');
  assert.deepEqual(portLight(r), { state: 'up', color: 'var(--green)', dot: '●' });
});

test('the SV2 port, which only has to accept the connection, lights green', async () => {
  const srv = await serve(() => {});
  const r = await health.checkTcpOnly(portOf(srv), '127.0.0.1');
  await close(srv);
  assert.equal(r.status, 'healthy');
  assert.equal(portLight(r).state, 'up');
});

test('a port that answers with something other than stratum lights amber', async () => {
  const srv = await serve((sock) => sock.once('data', () => sock.write('hello\n')));
  const r = await health.checkPlainPort(portOf(srv), '127.0.0.1');
  await close(srv);
  assert.equal(r.status, 'degraded');
  assert.deepEqual(portLight(r), { state: 'degraded', color: 'var(--amber)', dot: '◐' });
});

test('a closed port shows the red ✕', async () => {
  const srv = await serve(() => {});
  const port = portOf(srv);
  await close(srv);
  for (const r of [await health.checkPlainPort(port, '127.0.0.1'), await health.checkTcpOnly(port, '127.0.0.1')]) {
    assert.equal(r.status, 'down');
    assert.deepEqual(portLight(r), { state: 'down', color: 'var(--red)', dot: '✕' });
  }
});

test('a port with no result yet shows the grey ring, and older APIs still light green', () => {
  assert.deepEqual(portLight(undefined), { state: 'unknown', color: 'var(--text-2)', dot: '◯' });
  assert.equal(portLight({ status: 'open' }).state, 'up');
  assert.equal(portLight({ ok: true }).state, 'up');
});
