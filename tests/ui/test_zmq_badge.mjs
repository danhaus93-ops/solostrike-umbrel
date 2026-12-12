// Tests for what the header's ZMQ badge says (ui/src/zmqBadge.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_zmq_badge.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const { zmqBadge } = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'zmqBadge.js')).href);

const T = 1_765_500_000_000;
const base = { enabled: true, endpoint: 'tcp://10.21.21.8:28334', connectedAt: T, lastBlockHeardAt: null, error: null };

test('each state has its own text and colour', () => {
  const cases = [
    [{ ...base, status: 'live', lastBlockHeardAt: T - 3 * 60000 }, 'ZMQ', 'var(--green)'],
    [{ ...base, status: 'waiting' }, 'ZMQ WAITING', 'var(--amber)'],
    [{ ...base, status: 'missed', missedHeight: 979728 }, 'ZMQ MISSED', 'var(--red)'],
    [{ ...base, enabled: false, status: 'error', error: 'EADDRNOTAVAIL' }, 'ZMQ ERROR', 'var(--red)'],
    [{ enabled: false, endpoint: null, status: 'off' }, 'ZMQ OFF', 'var(--text-3)'],
  ];
  for (const [z, text, color] of cases) {
    const b = zmqBadge(z, T);
    assert.equal(b.text, text);
    assert.equal(b.color, color, text);
  }
});

test('the tooltip says what happened', () => {
  assert.match(zmqBadge({ ...base, status: 'live', lastBlockHeardAt: T - 3 * 60000 }, T).title, /3m ago/);
  assert.match(zmqBadge({ ...base, status: 'missed', missedHeight: 979728 }, T).title, /block 979728/);
  assert.match(zmqBadge({ ...base, status: 'error', error: 'EADDRNOTAVAIL' }, T).title, /EADDRNOTAVAIL/);
  assert.match(zmqBadge({ ...base, status: 'waiting' }, T).title, /after a restart/);
});

test('an API without status still gets a sensible badge', () => {
  assert.equal(zmqBadge({ ...base }, T).text, 'ZMQ WAITING');
  assert.equal(zmqBadge({ ...base, lastBlockHeardAt: T - 60000 }, T).text, 'ZMQ');
  assert.equal(zmqBadge({ enabled: false, endpoint: null }, T).text, 'ZMQ OFF');
  assert.equal(zmqBadge({ enabled: false, endpoint: 'tcp://x:1', error: 'boom' }, T).text, 'ZMQ ERROR');
});
