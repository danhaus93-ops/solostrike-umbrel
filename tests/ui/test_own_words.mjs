// No text of the dashboard bypasses the translator, and every text it is asked for has its 18
// translations (3.9.46).
//
//   cd danhaus93-solostrike/ui && npm ci && node --test ../../tests/ui/test_own_words.mjs
//
// A text written straight into the page, or handed to the translator without an entry in the
// tables, shows in English to everybody and nobody is told. There were some 300 of them. This reads
// the source the way the build does, follows labels into the translator (cell('Shares'),
// { label: 'Best' } and tt(m.label), <Row label="…">), and lists what is left.
//
// What stays English is Gavin's list (i18n.js), units, names, and what is typed or copied.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const UI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike', 'ui');
const SRC = path.join(UI, 'src');
const require = createRequire(path.join(UI, 'package.json'));
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const load = (f) => import(pathToFileURL(path.join(SRC, f)).href);
const { makeTT, SUPPORTED } = await load('i18n.js');
const others = SUPPORTED.filter((l) => l !== 'en'), T = others.map((l) => makeTT(l));

const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p);
    else if (/\.jsx?$/.test(f.name) && !/^(?:i18n|news|rosterFlags)/.test(f.name)) files.push([path.relative(SRC, p), fs.readFileSync(p, 'utf8')]);
  }
})(SRC);
const trees = files.map(([rel, src]) => [rel, parse(src, { sourceType: 'module', plugins: ['jsx'] })]);

// the English texts an expression can be: 'a', cond ? 'a' : 'b', x || 'a'
const texts = (n) => (!n ? [] : n.type === 'StringLiteral' ? [n.value]
  : n.type === 'TemplateLiteral' && n.quasis.length === 1 ? [n.quasis[0].value.cooked]
    : n.type === 'ConditionalExpression' ? [...texts(n.consequent), ...texts(n.alternate)]
      : n.type === 'LogicalExpression' ? [...texts(n.left), ...texts(n.right)]
        : n.type === 'ObjectExpression' ? n.properties.flatMap((p) => texts(p.value)) : []);

// ── what the translator is asked for ──────────────────────────────────────────
// properties whose texts can be one small word
const CODED = new Set(['label', 'shortLabel', 'desc', 'sub', 'hint']);
const ASK = new Set(['tt', '_tt', '_t', 'ttl', 'word', 'said', 'say', 'its', 'ttRef.current']);
function asked() {
  const keys = new Map(), props = new Set(), byArg = new Map(), byProp = new Map();   // function -> argument numbers, component -> props
  const put = (t, where) => { if (/[A-Za-z]{2}/.test(t)) (keys.get(t) || keys.set(t, new Set()).get(t)).add(where); };
  const nameOf = (c) => (c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' && c.property.name === 'current' ? `${c.object.name}.current` : null);
  const fnName = (f) => (f.node.id && f.node.id.name) || (f.parentPath.isVariableDeclarator() && f.parent.id.name) || (f.parentPath.isCallExpression() && f.parentPath.parentPath.isVariableDeclarator() && f.parentPath.parent.id.name) || null;
  const follow = (arg, p, rel) => {                    // where does what is handed over come from?
    if (!arg) return;
    for (const t of texts(arg)) put(t, rel);
    if (arg.type === 'MemberExpression' && !arg.computed) { props.add(arg.property.name); return; }
    if (arg.type === 'MemberExpression' && arg.computed && arg.object.type === 'ObjectExpression') { for (const t of texts(arg.object)) put(t, rel); return; }
    if (arg.type === 'LogicalExpression') { follow(arg.left, p, rel); follow(arg.right, p, rel); return; }
    if (arg.type === 'ConditionalExpression') { follow(arg.consequent, p, rel); follow(arg.alternate, p, rel); return; }
    if (arg.type !== 'Identifier') return;
    const b = p.scope.getBinding(arg.name);
    if (!b) return;
    if (b.path.isVariableDeclarator() && b.path.node.id.type === 'Identifier') { for (const t of texts(b.path.node.init)) put(t, rel); if (b.path.node.init && b.path.node.init.type === 'MemberExpression' && !b.path.node.init.computed) props.add(b.path.node.init.property.name); return; }
    if (b.kind !== 'param') return;
    const f = b.path.isFunction() ? b.path : b.path.getFunctionParent(), at = f.node.params.findIndex((q) => { let hit = false; JSON.stringify(q, (k, v) => { if (v && v.type === 'Identifier' && v.name === arg.name) hit = true; return k === 'loc' ? undefined : v; }); return hit; });
    const param = f.node.params[at];
    // [['All time', 'best'], …].map(([label, k]) => tt(label)), or a const holding that list
    if (f.parentPath.isCallExpression() && f.parent.callee.type === 'MemberExpression' && /^(?:map|forEach|flatMap)$/.test(f.parent.callee.property.name) && at === 0) {
      let list = f.parent.callee.object;
      while (list.type === 'CallExpression' && list.callee.type === 'MemberExpression') list = list.callee.object;      // .filter(Boolean)
      if (list.type === 'Identifier') { const q = p.scope.getBinding(list.name); list = q && q.path.isVariableDeclarator() ? q.path.node.init : null; }
      if (list && list.type === 'ArrayExpression') for (let e of list.elements) {
        if (e && e.type === 'LogicalExpression') e = e.right;
        if (!e) continue;
        if (param.type === 'Identifier') for (const t of texts(e)) put(t, rel);
        if (param.type === 'ArrayPattern' && e.type === 'ArrayExpression') { const i = param.elements.findIndex((x) => x && (x.name === arg.name || (x.left && x.left.name === arg.name))); for (const t of texts(e.elements[i])) put(t, rel); }
      }
      if (param.type === 'ObjectPattern') { const q = param.properties.find((x) => x.value && (x.value.name === arg.name || (x.value.left && x.value.left.name === arg.name))); if (q) props.add(q.key.name); }
      return;
    }
    const name = fnName(f);
    if (!name) return;
    if (param.type === 'ObjectPattern') { const q = param.properties.find((x) => x.value && (x.value.name === arg.name || (x.value.left && x.value.left.name === arg.name))); if (q) (byProp.get(name) || byProp.set(name, new Set()).get(name)).add(q.key.name); } else {
      (byArg.get(name) || byArg.set(name, new Set()).get(name)).add(at);
    }
  };
  // round after round, until no new function or property turns up
  for (let size = -1; size !== keys.size + props.size + byArg.size + byProp.size;) {
    size = keys.size + props.size + byArg.size + byProp.size;
    for (const [rel, ast] of trees) traverse(ast, {
      CallExpression(p) {
        const name = nameOf(p.node.callee);
        if (ASK.has(name)) follow(p.node.arguments[0], p, rel);
        else if (byArg.has(name)) for (const i of byArg.get(name)) follow(p.node.arguments[i], p, rel);
      },
      JSXOpeningElement(p) {
        const set = byProp.get(p.node.name.name);
        if (set) for (const a of p.node.attributes) if (a.type === 'JSXAttribute' && set.has(a.name.name) && a.value) follow(a.value.type === 'JSXExpressionContainer' ? a.value.expression : a.value, p, rel);
      },
      // a property the translator is asked for anywhere: its texts everywhere, but no codes ('no-relays'), colors or files
      ObjectProperty(p) { const k = p.node.key.name || p.node.key.value; if (props.has(k) && k !== 'id' && !p.parentPath.isObjectPattern()) for (const t of texts(p.node.value)) if (!/^[a-z][a-z0-9_.-]*$|[#;]|var\(|rgba?\(|^\/|\d(?:px|em)\b/.test(t) || CODED.has(k)) put(t, `${rel} ${k}:`); },
    });
  }
  return keys;
}

// The same in every language: Gavin's list and units, names, what is typed, and words of the code
// that a label's name brings along (the regions' codes, a wing's parts)
const SAME = new RegExp(`^(?:${[
  'API', 'ZMQ', 'TLS(?: :4333)?', 'SV2', 'ckpool', 'CKPOOL', 'nostr', 'WebGL', 'Webhooks?', '\\{n\\} strikes?', 'J/TH', 'ASIC(?: °C)?', 'VR °C', 'BTC(?: ⛓)?', 'BCH', 'Bitcoin(?: Cash| Core| Cash Node)?', '⬇ CSV',
  'LoneStrike(?: Cash)?', 'BareBones', '(?:📡 )?P(?:ulse|ULSE)', 'The Hunt', 'Hunt', 'Hashrate', 'STRIKES', 'Strikes?', 'STRIKERS?', '[Ss]trikers?', 'Umbrel', 'StartOS', 'Discord', 'Slack', 'NiceHash',
  'bc1q\\.\\.\\.', 'https://…', '[A-Z]{2,3}', 'EM', 'hand|arm|cover|lining|body|wing|tail',
  '(?:Bitaxe|Nerd|Zyber|Gekko|Hammer|Jingle|Lucky Miner|Avalon|FutureBit|Braiins|BitDSK|Heatbit|Antminer|Whatsminer).*',
].join('|')})$`);

// drawing code: names of pictures and fonts, and defaults that the card puts its own words over
const DRAWING = /^components\/(?:looks\/(?:mesh|parts|globes)|vault\/scene)\./;
// the facts of a report are written for us, in English in every language (Settings, Help; 3.9.64)
const FOR_US = /^report\.js(?: |$)/;
// a status, and a line of the debug overlay
const CODE = new Set(['loading', 'StorageManager API unavailable']);

test('every text the translator is asked for has its 18 translations', () => {
  const keys = asked(), left = [];
  assert.ok(keys.size > 1200, `${keys.size} texts`);
  for (const [t, where] of keys) {
    if (SAME.test(t) || CODE.has(t) || [...where].every((w) => DRAWING.test(w) || FOR_US.test(w))) continue;
    // the same word can be right in some languages (Live, Normal, Pool); in most of them it is not
    const same = others.filter((l, i) => T[i](t) === t);
    if (same.length > 10) left.push(`${[...where][0]}: ${JSON.stringify(t)} (${same.length === 18 ? 'none' : same.join(' ')})`);
  }
  assert.deepEqual(left, []);
});

// ── what is written straight into the page ────────────────────────────────────
// units, names and protocols, examples of what to type, and Gavin's list
const PLAIN = /(?:https?|wss?|stratum(?:2)?\+(?:tcp|ssl)):\/\/\S*|\b(?:[KMGTPEZ]?H\/s|[KMGT]B|[kMG]?Hz|m?V|k?Wh?|rpm|sat\/v?B|MWU|dBm|min|sec|ms|px|USD|EUR|GBP|CAD|CHF|AUD|JPY|BTC|BCH|sats?|SV[12]|TLS|SSL|TCP|ASICs?|API|JSON|PDF|URL|HTTP|SOLO|OK|LoneStrike(?: Cash| Labs)?|Bitcoin(?: Cash| Core)?|Umbrel|StartOS|Pulse|Hunt|Strikers?|STRIKERS?|Strikes?|STRIKES?|[Hh]ashrate|ckpool|asicseer|nostr|stunnel|ZMQ|RPC|J\/TH|NiceHash|Braiins|Hobby|worker_?name|anything|bitaxe|umbrel\.local|my-rig\.local|api-key|solo|preview|TX)\b|\b[0-9a-f]{8,}\b|\bbc1\S*|\bbitcoincash:\S*/g;
const NAMES = /\b(?:LONESTRIKE(?: CASH)?|BITCOIN CASH|Stratum V[12]|asicseer-pool|s19xp|nano3s_1|PID|bypass)\b|cat ~\/umbrel\/app-data\/|7ms|^@keyframes .*/g;
const NOT_THE_PAGE = /^(?:DebugOverlay|ErrorBoundary)$/;          // the debug overlay names what it measures the way the code does

test('no text of the page bypasses the translator', () => {
  const left = [];
  for (const [rel, ast] of trees) {
    const owner = (p) => { let n = null; for (let q = p; q; q = q.parentPath) if (q.isFunctionDeclaration() && q.node.id) n = q.node.id.name; else if (q.isVariableDeclarator() && /^[A-Z]/.test(q.node.id.name || '')) n = q.node.id.name; else if (q.isClassDeclaration()) n = q.node.id.name; return n; };
    const add = (p, t) => { const s = t.replace(/\s+/g, ' ').trim(); if (/[A-Za-z]{2,}/.test(s.replace(NAMES, ' ').replace(PLAIN, ' ')) && !NOT_THE_PAGE.test(owner(p) || '')) left.push(`${rel}:${p.node.loc.start.line} ${owner(p)}: ${s.slice(0, 90)}`); };
    const strings = (p) => {
      const n = p.node;
      if (!n) return;
      if (p.isStringLiteral()) add(p, n.value);
      else if (p.isTemplateLiteral()) add(p, n.quasis.map((q) => q.value.cooked).join('7'));
      else if (p.isConditionalExpression()) { strings(p.get('consequent')); strings(p.get('alternate')); } else if (p.isLogicalExpression()) { strings(p.get('left')); strings(p.get('right')); } else if (p.isBinaryExpression() && n.operator === '+') { strings(p.get('left')); strings(p.get('right')); }
    };
    const SHOWN = /^(?:title|placeholder|aria-label|alt)$/;
    traverse(ast, {
      JSXText(p) { add(p, p.node.value); },
      JSXExpressionContainer(p) { if (p.parentPath.isJSXElement() || p.parentPath.isJSXFragment() || (p.parentPath.isJSXAttribute() && SHOWN.test(p.parent.name.name))) strings(p.get('expression')); },
      JSXAttribute(p) { if (p.node.value && p.node.value.type === 'StringLiteral' && SHOWN.test(p.node.name.name)) add(p, p.node.value.value); },
      // window.alert('…'), window.confirm('…')
      CallExpression(p) { const c = p.node.callee; if (c.type === 'MemberExpression' && c.object.name === 'window' && /^(?:alert|confirm|prompt)$/.test(c.property.name)) strings(p.get('arguments.0')); },
    });
  }
  assert.deepEqual(left, []);
});

// A sentence that reaches the page another way: setErr('…'), a list of labels, what a function returns.
// Nobody can say from the code whether it is shown, so every one of them needs its translations
// unless it is on the list here.
const NOT_WORDS = [
  /[{};#]|=>|rgba?\(|\dpx|\bpx\b|var\(--|\bserif\b|precision |void main|prefers-reduced-motion|^\d00 \d+px/, /^ls-|^ss-|^[a-z-]+ [a-z-]+$/,      // code: styles, shaders, class names
  /^(?:Abril Fatface|Old Standard TT|Josefin Sans|Chakra Petch)$|^'.*',(?:serif$|ui-monospace)/,                                                                                        // fonts
  /^(?:Bitcoin(?: Cash)?(?: Node| Core)?|LoneStrike Cash|The Hunt|Home Assistant|mempool\.space, Coinbase)$/, /^(?:Bitaxe|Hammer|Jingle|Lucky Miner|Avalon|FutureBit|Braiins|Antminer)/,                                     // names
  /HASH(?:ES)? PER SECOND$/,                                                                      // the unit on Greenback's note, for readers of English; the others get TH/s
  /^(?:SHARES THIS DEEP|GOLD STRIKE!|VAULT OPEN|NEW COMBINATION)$/,                                  // defaults the rental cards put their own words over
  /^(?:The Times|Chancellor on brink|second bailout|Electronic Cash System|Satoshi Nakamoto)/,       // the genesis block's headline and the white paper's title, as they were printed
  /^Or this address isn’t the miner itself/,                                                        // the end of two texts of minerRead.js, which are in the tables whole
  /^(?:unknown error|save failed|Failed to enable|React error|no relay connected through Tor|map data disabled|local atlas missing)$|^ErrorBoundary test|debug snapshot|unserializable/,   // for the log, or caught
];
test('every other sentence in the code has its translations, too', () => {
  const left = [], built = [];
  for (const [rel, ast] of trees) {
    if (rel === 'moneyZones.js' || FOR_US.test(rel)) continue;             // a table of time zones and countries
    const skip = (p) => {                              // in a log line, a comparison, a look-up of an element, or a description nobody shows
      for (let q = p.parentPath; q; q = q.parentPath) {
        if (q.isImportDeclaration() || q.isJSXAttribute() || (q.isObjectProperty() && q.node.key.name === 'description')) return true;
        if (q.isCallExpression()) { const c = q.node.callee, n = c.type === 'MemberExpression' ? c.property.name : c.name; if (/^(?:log|warn|error|info|debug|test|match|replace|replaceAll|split|includes|startsWith|endsWith|indexOf|querySelector|querySelectorAll|getItem|setItem|createElement|RegExp|setProperty|measureText)$/.test(n || '')) return true; }
        if (q.isFunction()) { const n = (q.node.id && q.node.id.name) || (q.parentPath.isVariableDeclarator() && q.parent.id.name); if (NOT_THE_PAGE.test(n || '')) return true; }
      }
      return false;
    };
    traverse(ast, {
      StringLiteral(p) {
        const t = p.node.value;
        if (!/[A-Za-z]{2,}[’',:.!?]* [A-Za-z]{2,}|^[✓⚠✕] ?[A-Za-z]{2,}/.test(t) || NOT_WORDS.some((r) => r.test(t)) || skip(p)) return;
        if (others.filter((l, i) => T[i](t) === t).length > 10) left.push(`${rel}:${p.node.loc.start.line} ${JSON.stringify(t).slice(0, 120)}`);
      },
      // a sentence with a value put into it can't be looked up: it has to be a template with {names}
      TemplateLiteral(p) {
        const t = p.node.quasis.map((q) => q.value.cooked).join('7');
        if (p.node.expressions.length && /[A-Za-z]{3,}[’',:.!?]* [a-z]{2,} [a-z]{2,}/.test(t) && !NOT_WORDS.some((r) => r.test(t)) && !skip(p)) built.push(`${rel}:${p.node.loc.start.line} ${t.slice(0, 120)}`);
      },
    });
  }
  assert.deepEqual(left, []);
  assert.deepEqual(built.filter((x) => !/^minerRead\.js/.test(x)), []);      // (that one puts the address ranges in, and is a text of its own in the tables)
});

test('every News story is there in every language', async () => {
  const { NEWS } = await load('news.js'), { STORY_WORDS, storyWords } = await load('i18n-news.js');
  const words = NEWS.flatMap((n) => [n.title, ...(n.lines || []), ...(n.picture ? [n.picture.alt] : []), ...(n.link && n.link.label ? [n.link.label] : [])]);
  assert.ok(words.length > 20, `${words.length} texts`);
  for (const t of words) {
    assert.ok(STORY_WORDS[t], `no translation: ${t}`);
    assert.equal(STORY_WORDS[t].length, others.length, t);
    for (const [i, v] of STORY_WORDS[t].entries()) assert.ok(typeof v === 'string' && v.trim() && !v.includes('[['), `${others[i]}: ${t}`);
    for (const l of others) assert.equal(storyWords(l)(t), STORY_WORDS[t][others.indexOf(l)]);
    assert.equal(storyWords('en')(t), t);
  }
  // and none for a story that is gone
  assert.deepEqual(Object.keys(STORY_WORDS).filter((t) => !words.includes(t)), []);
});

test('the checks themselves: they find what they should', () => {
  const T1 = texts(parse("(a ? 'one' : b || 'two')", { sourceType: 'module' }).program.body[0].expression);
  assert.deepEqual(T1, ['one', 'two']);
  const keys = asked();
  // a cell's label, a strip's name, a tab, a choice of the Pulse animation, a sentence of the API
  for (const t of ['Shares', 'Strike Velocity', 'Best Diff', 'Solo Strike Map', 'OG Striker', 'Tap for full diagnostics']) assert.ok(keys.has(t), t);
});
