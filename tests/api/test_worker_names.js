'use strict';
// Any name will do (3.9.57). Gavin: "Make sure any name will be accepted?"
//   - a worker's own name is what stands after the address, whatever it is made of: blanks, any alphabet, dots, a slash.
//     The server and the pages have the same rule for it (api/src/worker-name.js, ui/src/workerName.js)
//   - the engine's log tells who came from where; a name with blanks in it was not found there
//   - the engine's part is tests/engine/test_engine.py, and the pages' is tests/ui/test_names_browser.py
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const APP = path.resolve(__dirname, '../../danhaus93-solostrike'), SRC = path.join(APP, 'api', 'src');
const { ownName } = require(path.join(SRC, 'worker-name.js'));
const A = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', Q = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt', OLD = '1BoatSLRHtKNngkdXEeobR76b53LETtpyT';

test("a worker's own name: what stands after the address, on the server and on the pages", async () => {
  const ui = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'workerName.js')).href);
  for (const [full, own] of [
    [`${A}.rig1`, 'rig1'], [`${A}_rig1`, 'rig1'], [`${OLD}.rig1`, 'rig1'], [`${Q}.rig1`, 'rig1'], [`${Q}_rig1`, 'rig1'], [`${Q.slice(12)}_rig1`, 'rig1'],
    [`${A}.rig.1`, 'rig.1'], [`${A}.my_rig`, 'my_rig'], [`${A}_my.rig`, 'my.rig'], [`${A}.Living Room`, 'Living Room'], [`${A}.1/2, left`, '1/2, left'],
    [`${A}.Büro`, 'Büro'], [`${A}.矿工🔥`, '矿工🔥'], [`${A}.NerdOCTAXE-γ`, 'NerdOCTAXE-γ'], [`${A}.constructor`, 'constructor'], [`${A}..`, '.'], [`${A}._`, '_'],
    // nothing after the address: the address; nothing before the name: all of it
    [A, A], [`${A}.`, A], [`${A}_`, A], [`${A}. `, A], ['rig', 'rig'], ['living_room', 'living_room'], ['living_room.2', '2'], ['', ''], [null, ''], [undefined, ''],
  ]) { assert.equal(ownName(full), own, `server: ${full}`); assert.equal(ui.ownName(full), own, `pages: ${full}`); }
});

test('alerts, the little screen and the rentals say it so, too', () => {
  const { shortWorker } = require(path.join(SRC, 'webhooks.js')), { shortName } = require(path.join(SRC, 'device-api.js'));
  for (const say of [shortWorker, shortName]) { assert.equal(say(`${A}.Living Room 1/2`), 'Living Room 1/2'); assert.equal(say(`${A}_garage`), 'garage'); assert.equal(say(`${A}.矿工`), '矿工'); }
  assert.equal(shortName(A), 'bc1qar…5mdq'); assert.equal(shortName(`${A}.`), 'bc1qar…5mdq');
});

test('and the model is told by it, however it is joined to the address', () => {
  const { detectMiner } = require(path.join(SRC, 'miner-detect.js'));
  for (const name of [`${A}.s19xp`, `${A}_s19xp`, `${A}.garage.s19xp`]) assert.equal(detectMiner(name).type, 'Antminer S19 XP', name);
  assert.equal(detectMiner(`${A}.NerdOCTAXE-γ`).type, 'NerdOctaxe'); assert.equal(detectMiner(A).type, null); assert.equal(detectMiner(`${A}.矿工`).type, null);
});

test('the engine’s log says where each came from, whatever its name, also in two pieces', () => {
  const names = ['plain', 'Living Room', 'two  spaces', 'left, 2nd shelf 1/2', 'Büro', '矿工🔥', 'NerdOCTAXE-γ', "it's \"mine\"", '100% <b>', 'as user x', 'worker 7 as user 9', 'x'.repeat(200)];
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-names-')), logs = path.join(d, 'logs'), cfg = path.join(d, 'cfg'); fs.mkdirSync(logs); fs.mkdirSync(cfg);
  const line = (n, i) => `[2026-12-28 08:48:12.${100 + i}] Authorised client ${i} 192.168.1.${10 + i} worker ${A}.${n} as user ${A}\n`, half = names.length / 2;
  const gone = (n, i) => `[2026-12-28 08:48:13.${100 + i}] Dropped client ${i} 192.168.1.${10 + i} user ${A} worker ${A}.${n} ${i % 2 ? 'lazily' : ''}\n`;
  fs.writeFileSync(path.join(logs, 'ckpool.log'), names.slice(0, half).map(line).join('') + gone(names[1], 1));
  const later = Buffer.from(names.slice(half).map((n, i) => line(n, half + i)).join('')), cut = later.indexOf(Buffer.from('γ')) + 1;      // in the middle of a letter
  const script = `
    const ua = require(${JSON.stringify(path.join(SRC, 'ua-tailer.js'))}), fs = require('fs'), log = ${JSON.stringify(path.join(logs, 'ckpool.log'))}, later = Buffer.from(${JSON.stringify(later.toString('base64'))}, 'base64');
    ua.startUaTailer({ configDir: ${JSON.stringify(cfg)}, logDir: ${JSON.stringify(logs)} });
    setTimeout(() => fs.appendFileSync(log, later.subarray(0, ${cut})), 1500);
    setTimeout(() => fs.appendFileSync(log, later.subarray(${cut})), 4000);
    setTimeout(() => { console.log('RESULT ' + JSON.stringify(ua.getAllMeta().map((m) => [m.name, m.ip]))); process.exit(0); }, 7000);`;
  const r = spawnSync(process.execPath, ['-e', script], { env: { ...process.env, CONFIG_DIR: cfg }, encoding: 'utf8', timeout: 30000 }), said = (r.stdout || '').split('\n').find((l) => l.startsWith('RESULT '));
  assert.ok(said, `no result: ${r.stdout}\n${r.stderr}`); fs.rmSync(d, { recursive: true, force: true });
  assert.deepEqual(JSON.parse(said.slice(7)), names.map((n, i) => [`${A}.${n}`, `192.168.1.${10 + i}`]));
});
