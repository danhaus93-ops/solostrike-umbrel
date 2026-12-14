// Tests for what a miner's detail says when LoneStrike can't read it
// (ui/src/minerRead.js, 3.9.4).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_miner_read.mjs
//
// Until 3.9.3 every failed read said the miner "didn't speak the cgminer JSON
// protocol" and to turn its API on, whatever the code: a NerdNOS that answered
// 404 sent its owner looking for a setting its firmware doesn't have.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const { minerReadProblem, minerHasNoApi, NO_API_TEXT } =
  await import(pathToFileURL(path.join(APP, 'ui', 'src', 'minerRead.js')).href);

test('each code says what went wrong', () => {
  const cases = [
    [{ status: 'unreachable', error: 'timeout' }, 'Can’t reach miner', 'got no answer'],
    [{ status: 'disabled', error: 'http_401' }, 'Miner refused LoneStrike', 'home-network address'],
    [{ status: 'disabled', error: 'http_403' }, 'Miner refused LoneStrike', 'Tailscale'],
    [{ status: 'disabled', error: 'ECONNREFUSED' }, 'Miner API disabled', 'turn it on in the miner’s settings'],
    [{ status: 'disabled', error: 'http_404' }, 'Can’t read miner', 'not with miner data'],
    [{ status: 'disabled', error: 'invalid_json' }, 'Can’t read miner', 'not with miner data'],
    [{ status: 'disabled', error: 'pools_not_array' }, 'Can’t read miner', 'not with miner data'],
  ];
  for (const [pa, label, phrase] of cases) {
    const p = minerReadProblem(pa);
    assert.equal(p.label, label, pa.error);
    assert.ok(p.text.includes(phrase), `${pa.error}: ${p.text}`);
  }
});

test('no miner is told it speaks cgminer, and only a refused connection says to turn an API on', () => {
  for (const error of ['timeout', 'http_401', 'http_404', 'invalid_json', 'ECONNREFUSED', 'EHOSTUNREACH']) {
    for (const status of ['unreachable', 'disabled']) {
      const t = minerReadProblem({ status, error }).text;
      assert.ok(!/cgminer JSON protocol/.test(t), t);
      assert.equal(/turn it on/.test(t), status === 'disabled' && error === 'ECONNREFUSED', `${status} ${error}`);
    }
  }
});

test('a 404 and a refused connection mention a router in between', () => {
  for (const error of ['http_404', 'invalid_json', 'ECONNREFUSED']) {
    assert.ok(minerReadProblem({ status: 'disabled', error }).text.includes('second router'), error);
  }
});

test('reads that worked, or firmware with no API, are not problems', () => {
  for (const status of ['aligned', 'backup', 'misaligned', 'unverifiable', 'esp-no-pools', 'unknown', 'no-api']) {
    assert.equal(minerReadProblem({ status, error: 'http_404' }), null, status);
  }
  assert.equal(minerReadProblem(null), null);
  assert.equal(minerReadProblem(undefined), null);
  assert.equal(minerHasNoApi({ status: 'no-api', error: 'http_404' }), true);
  assert.equal(minerHasNoApi({ status: 'disabled', error: 'http_404' }), false);
  assert.equal(minerHasNoApi(null), false);
  assert.ok(NO_API_TEXT.includes('what the pool sees'));
});
