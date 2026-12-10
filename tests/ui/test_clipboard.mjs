// Tests for the 3.8.6 copy buttons (ui/src/clipboard.js).
//
//   cd danhaus93-solostrike/api && npm ci && node --test ../../tests/ui/test_clipboard.mjs
//
// Most people open the dashboard over plain http, where there is no
// navigator.clipboard, so copies go through a hidden textarea. Before 3.8.6
// several buttons said COPIED even when the browser refused, and iOS Safari
// refused because the textarea's text was never selected with
// setSelectionRange. A small stand-in for the page records what the helper
// does to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const { lsCopyText, lsCopyOrShow } = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'clipboard.js')).href);

const KEY = '9bTjZbyHeFmTep38CRV4fbRjB336vfS2TAxxxxxxxxxxxxxxxxx';

function page({ secure = false, clipboard = null, copyResult = true, copyThrows = false } = {}) {
  const log = [];
  const made = [];
  const body = {
    appendChild(el) { el.parentNode = this; log.push('append'); },
    removeChild(el) { el.parentNode = null; log.push('remove'); },
  };
  const document = {
    body,
    documentElement: { scrollTop: 0 },
    createElement(tag) {
      const el = { tag, value: '', attrs: {}, parentNode: null, style: {},
        setAttribute(k, v) { this.attrs[k] = v; },
        select() { log.push('select'); },
        setSelectionRange(a, b) { log.push(`range ${a}-${b}`); } };
      made.push(el);
      return el;
    },
    execCommand(cmd) { log.push(`exec ${cmd}`); if (copyThrows) throw new Error('blocked'); return copyResult; },
  };
  const window = {
    isSecureContext: secure,
    pageYOffset: 120,
    getSelection: () => ({ removeAllRanges() { log.push('clear'); } }),
    prompt: (label, value) => { log.push({ prompt: label, value }); return null; },
  };
  for (const [k, v] of Object.entries({ document, window, navigator: clipboard ? { clipboard } : {} })) {
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  }
  return { log, made };
}

test('over plain http it copies the whole text through a selected, readonly textarea and removes it', () => {
  const { log, made } = page();
  assert.equal(lsCopyText(KEY), true);
  assert.deepEqual(log, ['append', 'select', `range 0-${KEY.length}`, 'exec copy', 'remove', 'clear']);
  const ta = made[0];
  assert.equal(ta.tag, 'textarea');
  assert.equal(ta.value, KEY);
  assert.equal(ta.attrs.readonly, '');
  assert.match(ta.style.cssText, /left:-9999px/);
  assert.match(ta.style.cssText, /top:120px/);
  assert.match(ta.style.cssText, /font-size:12pt/);
  assert.equal(ta.parentNode, null);
});

test('a copy the browser refuses reports false, so the button does not say COPIED', () => {
  const { log } = page({ copyResult: false });
  assert.equal(lsCopyText(KEY), false);
  assert.ok(log.includes('remove'));
});

test('a copy that throws reports false and still removes the textarea', () => {
  const { log } = page({ copyThrows: true });
  assert.equal(lsCopyText(KEY), false);
  assert.ok(log.includes('remove'));
});

test('when the copy fails, the full text opens in a box to copy by hand', () => {
  const { log } = page({ copyResult: false });
  assert.equal(lsCopyOrShow(KEY), false);
  assert.deepEqual(log.at(-1), { prompt: 'Copy this', value: KEY });
});

test('when the copy works, no box opens', () => {
  const { log } = page();
  assert.equal(lsCopyOrShow(KEY), true);
  assert.ok(!log.some((e) => typeof e === 'object'));
});

test('on https it uses the Clipboard API and makes no textarea', () => {
  const writes = [];
  const { made } = page({ secure: true, clipboard: { writeText: async (v) => { writes.push(v); } } });
  assert.equal(lsCopyText(KEY), true);
  assert.deepEqual(writes, [KEY]);
  assert.equal(made.length, 0);
});
