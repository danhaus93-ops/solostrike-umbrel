// A part of the page that is made inside another part is a new one at every redraw: React takes the old one away and puts the
// new one in its place. Whoever was typing into it loses the field, and the phone closes its number pad; a tap that began on
// the old one is lost; a slider lets go. Until 3.9.69 a miner's speed and voltage were such fields. Gavin: "Why is the number
// pad flashing and wont stay open????????" So every part stands at the top level of its file, or is called as a function.
//
//   cd danhaus93-solostrike/ui && npm ci && node --test ../../tests/ui/test_steady_parts.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const UI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui');
const require = createRequire(path.join(UI, 'package.json'));
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;

// the button that breaks the page on purpose, to look at the error box
const MEANT = ['TestBomb'];

function unsteady(src, file = 'source') {
  const found = new Map();
  traverse(parse(src, { sourceType: 'module', plugins: ['jsx'] }), {
    JSXOpeningElement(p) {
      const n = p.node.name;
      if (n.type !== 'JSXIdentifier' || !/^[A-Z]/.test(n.name) || MEANT.includes(n.name)) return;
      const b = p.scope.getBinding(n.name);
      if (!b || b.scope.block.type === 'Program') return;
      const made = b.path.isFunctionDeclaration() || (b.path.isVariableDeclarator() && /Function|^Call/.test((b.path.node.init || {}).type || ''));
      if (made) found.set(n.name, `${file}:${b.path.node.loc.start.line} ${n.name}`);
    },
  });
  return [...found.values()];
}

function sources(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) return sources(f);
    return /\.(jsx?|mjs)$/.test(e.name) ? [f] : [];
  });
}

test('the check finds a part made inside another one, and no other', () => {
  const names = (s) => unsteady(s).map((x) => x.split(' ')[1]);
  assert.deepEqual(names('function Page() { function Knob() { return <input/>; } return <Knob/>; }'), ['Knob']);
  assert.deepEqual(names('const Page = () => { const Row = ({ k }) => <b>{k}</b>; return <p><Row k="a"/><Row k="b"/></p>; };'), ['Row']);
  assert.deepEqual(names('function Page() { const Row = memo(() => <b/>); return <Row/>; }'), ['Row']);
  assert.deepEqual(names('function Knob() { return <input/>; } function Page() { return <Knob/>; }'), []);
  assert.deepEqual(names("function Page() { const row = (k) => <b key={k}>{k}</b>; return <p>{row('a')}</p>; }"), [], 'called as a function, it belongs to the part that calls it');
  assert.deepEqual(names('function Page({ a }) { const Card = a ? One : Two; return <Card/>; }'), [], 'one of two that exist');
});

test('no part of the dashboard is a new one at every redraw', () => {
  const files = sources(path.join(UI, 'src'));
  assert.ok(files.length > 20, `read ${files.length} files`);
  const found = files.flatMap((f) => unsteady(fs.readFileSync(f, 'utf8'), path.relative(UI, f)));
  assert.deepEqual(found, [], 'made inside another part:\n' + found.join('\n'));
});
