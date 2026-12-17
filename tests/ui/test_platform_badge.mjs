// Tests for the 3.9.5 OS badges in Pulse (ui/src/platformBadge.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_platform_badge.mjs
//
// From 3.9.5 every Pulse broadcast says whether its pool runs on Umbrel or
// StartOS. The Strikers list badges each pool with it, and the Pulse settings
// show how many pools run on each, next to the versions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const { platformName, platformSplit } = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'platformBadge.js')).href);

test('each pool is badged with the OS its broadcast names', () => {
  assert.equal(platformName({ os: 'startos', isOwn: false }, 'umbrel'), 'StartOS');
  assert.equal(platformName({ os: 'umbrel', isOwn: false }, 'startos'), 'Umbrel');
});

test('a pool on a version before 3.9.5 gets no badge', () => {
  assert.equal(platformName({ os: null, isOwn: false }, 'umbrel'), null);
  assert.equal(platformName({ isOwn: false }, 'startos'), null);
});

test('your own pool shows this install\'s OS, even before its broadcast comes back', () => {
  assert.equal(platformName({ isOwn: true }, 'startos'), 'StartOS');
  assert.equal(platformName({ os: null, isOwn: true }, 'umbrel'), 'Umbrel');
  assert.equal(platformName({ os: 'startos', isOwn: true }, 'umbrel'), 'StartOS', 'the broadcast wins');
  assert.equal(platformName({ isOwn: true }, undefined), null, 'not loaded yet: no badge');
});

test('anything else gets no badge', () => {
  assert.equal(platformName(null, 'umbrel'), null);
  assert.equal(platformName({ os: 'windows', isOwn: false }, 'umbrel'), null);
  assert.equal(platformName({ os: '<b>x</b>', isOwn: false }, 'umbrel'), null);
});

test('the split: most pools first, OSes with none left out, older versions last', () => {
  assert.deepEqual(platformSplit({ umbrel: 6, startos: 1, unknown: 2 }), [
    { key: 'umbrel', name: 'Umbrel', count: 6 },
    { key: 'startos', name: 'StartOS', count: 1 },
    { key: 'unknown', name: null, count: 2 },
  ]);
  assert.deepEqual(platformSplit({ umbrel: 0, startos: 3, unknown: 0 }), [
    { key: 'startos', name: 'StartOS', count: 3 },
  ]);
  assert.deepEqual(platformSplit({ umbrel: 2, startos: 5 }), [
    { key: 'startos', name: 'StartOS', count: 5 },
    { key: 'umbrel', name: 'Umbrel', count: 2 },
  ]);
});

test('no split while no pool says its OS (all on older versions, or an API before 3.9.5)', () => {
  assert.equal(platformSplit({ umbrel: 0, startos: 0, unknown: 8 }), null);
  assert.equal(platformSplit(undefined), null);
  assert.equal(platformSplit(null), null);
  assert.equal(platformSplit({}), null);
});
