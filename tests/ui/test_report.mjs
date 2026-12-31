// "Report a problem" (3.9.64, ui/src/report.js): what the page says of itself, how large a picture is sent, and the text for
// a chat, for when a report can't be sent. How it is sent: tests/api/test_report_mail.js, and the page in a browser:
// tests/ui/test_settings_browser.py
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_report.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pageFacts, pageOnly, factsText, chatText, sizeOf } from '../../danhaus93-solostrike/ui/src/report.js';

const PARTS = (miners = 3, warnings = 2) => [{ id: 'app', title: 'App', lines: ['LoneStrike 3.9.64 · Umbrel App Store', 'node /Satoshi:30.0.0/'] }, { id: 'page', title: 'This page', lines: ['iPhone', '393×852, 3x'] },
  { id: 'miners', title: 'Miners', lines: Array.from({ length: miners }, (_, i) => `miner ${i + 1}: Bitaxe Gamma, firmware v2.15.4 · says "bitaxe/BM1370/v2.15.4" · SV1 · online · 1.2 TH/s · last share 10 s ago`) }, { id: 'settings', title: 'Settings', lines: ['on: Pulse'] },
  { id: 'remarks', title: 'Last warnings of the server', lines: Array.from({ length: warnings }, (_, i) => `${warnings - i} min ago · warn · line number ${i} <b>*x*</b> \`y\` @someone #12 and more of it so that it is long`) }];

test('a message on Discord holds 2,000 characters', () => {
  const t = chatText('LoneStrike 3.9.64', 'It stops after an hour.', PARTS(24, 20)); assert.ok(t.length <= 1950, String(t.length)); assert.ok(t.startsWith('LoneStrike 3.9.64: It stops after an hour.\n\n— from the app —\nApp\n- LoneStrike 3.9.64')); assert.ok(t.includes('miner 1:')); assert.equal(chatText('A', 'words', []), 'A: words'); assert.ok(chatText('A', 'x'.repeat(2000), PARTS(24, 20)).length <= 1950);
  const small = PARTS(1, 1); assert.ok(chatText('A', 'words', small).includes(factsText(small)), 'whole, where it fits');
});
test('what the page says of itself', () => {
  const now = 1e12, win = (o = {}) => ({ innerWidth: 393, innerHeight: 852, devicePixelRatio: 3, matchMedia: () => ({ matches: false }), navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1' }, location: { hostname: '192.168.1.5', protocol: 'http:', href: 'http://192.168.1.5/' }, _ssDebug: { errors: [{ ts: now - 5, msg: 'boom', src: 'http://192.168.1.5/assets/index-abc.js', lineno: 1, colno: 22 }, { ts: now - 9e7, msg: 'long ago' }], rejections: [{ ts: now - 9, reason: 'no answer\n  at x' }] }, ...o });
  const f = pageFacts(win(), { theme: 'cash', lang: 'en', layout: 'x', version: '1', now }); assert.equal(f.browser, '(iPhone; CPU iPhone OS 26_2) Version/26.2 Mobile/15E148 Safari/604.1'); assert.equal(f.opened, 'opened at an IP address, http'); assert.equal(f.shown, 'in the browser'); assert.deepEqual(f.errors, [{ at: now - 9, text: 'no answer', where: 'promise' }, { at: now - 5, text: 'boom', where: 'index-abc.js 1:22' }]); assert.ok(!JSON.stringify(f).includes('192.168'), 'not where it was opened');
  assert.equal(pageFacts(win({ location: { hostname: 'umbrel.local', protocol: 'http:' }, matchMedia: () => ({ matches: true }) }), { now }).opened, 'opened at a .local name, http'); assert.equal(pageFacts(win({ matchMedia: () => ({ matches: true }) }), { now }).shown, 'from the Home Screen'); assert.equal(pageFacts(win({ location: { hostname: 'my.name.example', protocol: 'https:' } }), { now }).opened, 'opened at a name, https'); assert.ok(pageFacts({}, {}).errors);
  const alone = pageOnly(f, 'LoneStrike 3.9.64'); assert.ok(factsText(alone).includes('did not answer') && !factsText(alone).includes('boom'), 'nothing that could hold a name');
});
test('a picture is drawn as large as it has to be to be read, whatever its shape', () => {
  for (const [w, h] of [[1170, 2532], [2560, 1440], [1170, 9000], [4032, 3024], [9000, 700]]) { const [a, b] = sizeOf(w, h); assert.ok(a * b <= 1.91e6 && a * b > 1.88e6, `${a} x ${b}`); assert.ok(Math.abs(a / b - w / h) / (w / h) < 0.01); }
  assert.deepEqual(sizeOf(800, 600), [800, 600], 'a small one stays as it is'); assert.deepEqual(sizeOf(800, 600, 0.5), [400, 300]); assert.ok(sizeOf(1, 90000000)[0] >= 1);
});
