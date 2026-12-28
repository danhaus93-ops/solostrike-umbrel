'use strict';
// The footer's engine and its version (3.9.57): what the engine that runs says of itself.
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_engine_name.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createEngineName } = require('../../danhaus93-solostrike/api/src/engine-name');

const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ls-engine-'));
let clock = Date.now() / 1000 - 5000;
const says = (d, text) => { const f = path.join(d, 'engine.json'); fs.writeFileSync(f, text); clock += 60; fs.utimesSync(f, clock, clock); };

test('one from before says nothing: its name alone', () => {
  const look = createEngineName(dir(), 'ckpool-solo');
  assert.deepEqual(look(), { name: 'ckpool-solo', version: null });
});

test('what it says, and after an update what the new one says', () => {
  const d = dir(), look = createEngineName(d, 'ckpool-solo'); look();
  says(d, '{"name":"ckpool-solo","version":"1.9.2","commit":"c7f288b121c8c25bb48a3dab3a2b46a42afa802c"}\n');
  assert.deepEqual(look(), { name: 'ckpool-solo', version: '1.9.2' });
  assert.equal(look(), look(), 'the file is read once');
  says(d, '{"name":"ckpool-solo","version":"1.10.0"}');
  assert.deepEqual(look(), { name: 'ckpool-solo', version: '1.10.0' });
  fs.rmSync(path.join(d, 'engine.json'));
  assert.deepEqual(look(), { name: 'ckpool-solo', version: null });
});

test('LoneStrike Cash has another engine, whose version is told beside its image; what an engine says itself counts more', () => {
  const d = dir(), look = createEngineName(d, 'asicseer-pool', '1.5.4');
  assert.deepEqual(look(), { name: 'asicseer-pool', version: '1.5.4' });
  says(d, '{"name":"asicseer-pool","version":"1.6.0"}');
  assert.deepEqual(look(), { name: 'asicseer-pool', version: '1.6.0' });
  for (const x of ['', 'latest', '1.5.4 <b>', undefined]) assert.deepEqual(createEngineName(dir(), 'asicseer-pool', x)(), { name: 'asicseer-pool', version: null }, String(x));
});

test('nothing but a name and a number gets on the page, and half a file is read again', () => {
  const d = dir(), look = createEngineName(d, 'ckpool-solo'), plain = { name: 'ckpool-solo', version: null };
  for (const x of ['', '{', 'null', '[]', '"1.9.2"', '{"version":1.9}', '{"version":"1.9.2 <b>"}', '{"version":"soon"}', '{"version":""}']) { says(d, x); assert.deepEqual(look(), plain, x); }
  says(d, `{"version":"1.9.2","more":"${'x'.repeat(5000)}"}`); assert.deepEqual(look(), plain, 'too long');
  says(d, '{"name":"<img src=x>","version":"1.9.2"}'); assert.deepEqual(look(), { name: 'ckpool-solo', version: '1.9.2' });
  const f = path.join(d, 'engine.json'), at = clock + 60; fs.writeFileSync(f, '{"name":"ckpool'); fs.utimesSync(f, at, at); assert.deepEqual(look(), plain);
  fs.writeFileSync(f, '{"name":"ckpool-solo","version":"1.9.3"}'); fs.utimesSync(f, at, at); assert.deepEqual(look(), { name: 'ckpool-solo', version: '1.9.3' }, 'of the same moment');
});
