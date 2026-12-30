// 3.9.62: a phone or a tablet gets the manual's phone edition, a computer the other one (ui/src/manual.js).
//
//   node --test tests/ui/test_manual.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { manualUrl, isHandheld } from '../../danhaus93-solostrike/ui/src/manual.js';

const AT = 'https://danhaus93-ops.github.io/solostrike-umbrel/';
const device = (userAgent, { platform = '', touch = 0, finger = false } = {}) => ({ navigator: { userAgent, platform, maxTouchPoints: touch }, matchMedia: (q) => ({ matches: q === '(pointer:coarse)' && finger }) });
const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

test('phones and tablets', () => {
  for (const [name, d] of Object.entries({
    iPhone: device('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15', { platform: 'iPhone', touch: 5, finger: true }),
    'iPad, which calls itself a Mac': device(SAFARI, { platform: 'MacIntel', touch: 5, finger: true }),
    'iPad in a keyboard case': device(SAFARI, { platform: 'MacIntel', touch: 5, finger: false }),
    'Android phone': device('Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36', { touch: 5, finger: true }),
    'Android tablet': device('Mozilla/5.0 (Linux; Android 15; TB350FU) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36', { touch: 10, finger: true }),
    'Android tablet that asks for the desktop page': device('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36', { platform: 'Linux x86_64', touch: 5, finger: true }),
  })) assert.equal(isHandheld(d), true, name);
});

test('computers', () => {
  for (const [name, d] of Object.entries({
    Windows: device(CHROME, { platform: 'Win32' }),
    'a laptop with a touch screen': device(CHROME, { platform: 'Win32', touch: 10 }),
    Mac: device(SAFARI, { platform: 'MacIntel' }),
    Linux: device('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', { platform: 'Linux x86_64' }),
    'no window at all': null,
  })) assert.equal(isHandheld(d), false, name);
});

test('each app has its own, in two editions', () => {
  assert.deepEqual([[false, true], [false, false], [true, true], [true, false]].map(([cash, hand]) => manualUrl(cash, hand)),
    [`${AT}LoneStrike-Manual-Phone.pdf`, `${AT}LoneStrike-Manual.pdf`, `${AT}LoneStrike-Cash-Manual-Phone.pdf`, `${AT}LoneStrike-Cash-Manual.pdf`]);
});
