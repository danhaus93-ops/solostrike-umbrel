// Names the dashboard's code uses that nothing defines: what Safari reports as
// "Can't find variable" and Chrome as "is not defined" when the line runs.
// 3.9.10's Stratum card called tt() (the translator) only in lines LoneStrike
// Cash draws, so LoneStrike never ran them, and in Cash the card showed its
// error box instead. A build doesn't catch these; this reads every source
// file the way the build does and lists any.
//
//   cd danhaus93-solostrike/ui && npm ci && node --test ../../tests/ui/test_undefined_names.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const UI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui');
// the parser Vite's React plugin brings with it (ui/node_modules)
const require = createRequire(path.join(UI, 'package.json'));
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;

// What the browser itself provides
const BROWSER = [
  'window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'location', 'history', 'fetch', 'WebSocket',
  'Image', 'HTMLCanvasElement', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'matchMedia',
  'performance', 'alert', 'confirm', 'prompt', 'innerWidth', 'innerHeight', 'devicePixelRatio', 'screen', 'Blob',
  'FileReader', 'Notification', 'ResizeObserver', 'IntersectionObserver', 'MutationObserver', 'AbortController',
  'Audio', 'AudioContext', 'webkitAudioContext', 'OffscreenCanvas', 'Worker', 'Event', 'CustomEvent', 'KeyboardEvent',
  'DOMParser', 'XMLSerializer', 'Path2D', 'DOMMatrix', 'ImageData', 'createImageBitmap', 'caches', 'self', 'crypto',
  'TextEncoder', 'TextDecoder', 'URL', 'URLSearchParams', 'Headers', 'Request', 'Response', 'FormData', 'scrollTo',
  'NodeFilter', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'visualViewport', 'origin', 'isSecureContext',
  'queueMicrotask', 'structuredClone', 'WebGLRenderingContext', 'WebGL2RenderingContext', 'PointerEvent',
  'TouchEvent', 'MouseEvent', 'DOMRect', 'getSelection', 'open', 'close', 'focus', 'print', 'scroll', 'scrollBy',
  'BroadcastChannel', 'MessageChannel', 'indexedDB', 'XMLHttpRequest', 'EventSource', 'screenX', 'screenY',
  'outerWidth', 'outerHeight', 'pageXOffset', 'pageYOffset', 'scrollX', 'scrollY', 'CSS', 'FontFace',
  'HTMLImageElement', 'HTMLVideoElement', 'arguments', 'undefined', 'process',
];
const KNOWN = new Set([...Object.getOwnPropertyNames(globalThis), ...BROWSER]);

function undefinedNames(src, file = 'source') {
  const ast = parse(src, { sourceType: 'module', plugins: ['jsx'] });
  const found = [];
  traverse(ast, {
    ReferencedIdentifier(p) {
      const n = p.node.name;
      if (p.isJSXIdentifier() && /^[a-z]/.test(n)) return;          // <div>, <span>: tags, not names
      if (p.scope.hasBinding(n, true) || KNOWN.has(n)) return;
      found.push(`${file}:${p.node.loc.start.line} ${n}`);
    },
  });
  return found;
}

function sources(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) return sources(f);
    return /\.(jsx?|mjs)$/.test(e.name) ? [f] : [];
  });
}

test('the check finds a name a component uses but never gets', () => {
  const src = "function Card({ port }) { return IS_CASH ? <span>{tt('Stratum V1, any miner')}</span> : <span>{port}</span>; }";
  assert.deepEqual(undefinedNames(src).map((s) => s.split(' ')[1]).sort(), ['IS_CASH', 'tt']);
  assert.deepEqual(undefinedNames("function Card({ tt = (x) => x }) { return <b>{tt('x')}</b>; }"), []);
});

test('every name the dashboard uses is defined', () => {
  const files = sources(path.join(UI, 'src'));
  assert.ok(files.length > 20, `read ${files.length} files`);
  const found = files.flatMap((f) => undefinedNames(fs.readFileSync(f, 'utf8'), path.relative(UI, f)));
  assert.deepEqual(found, [], 'names nothing defines:\n' + found.join('\n'));
});
