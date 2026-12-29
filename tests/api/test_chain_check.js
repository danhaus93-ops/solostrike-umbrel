'use strict';
// 3.9.62: a found block that another one beat to its place in the chain is not counted as found any more (chain-check.js).
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_chain_check.js
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const { createChainCheck } = require(path.join(SRC, 'chain-check.js'));

const HOUR = 3600000, h = (n) => String(n).repeat(64).slice(0, 64), quiet = console.warn;
test.before(() => { console.warn = () => {}; });
test.after(() => { console.warn = quiet; });

// a node: the chain it follows (height: hash), and headers of blocks that are not in it
function node({ tip, chain = {}, aside = {}, down = false }) {
  const asked = [], n = { tip, chain, aside, down, asked };
  n.rpc = async (method, params = []) => {
    asked.push(method);
    if (n.down) throw new Error('connect ECONNREFUSED');
    if (method === 'getblockcount') return n.tip;
    if (method === 'getblockhash') { if (params[0] > n.tip) throw new Error('Block height out of range'); return n.chain[params[0]] || h('c'); }
    const at = Object.keys(n.chain).find((k) => n.chain[k] === params[0]);
    if (at && at <= n.tip) return { height: +at, confirmations: n.tip - at + 1 };
    if (n.aside[params[0]]) return { height: n.aside[params[0]], confirmations: -1 };
    throw new Error('Block not found');
  };
  return n;
}
const won = (height, hash, more = {}) => ({ height, hash, ts: Date.now() - HOUR, timestamp: Date.now() - HOUR, finder: 'bc1q.bitaxe', protocol: 'sv1', shareDiff: 2e14, ...more });
function pool(n, blocks) {
  const state = { blocks, blockIssues: [] }, hooks = [], saved = [];
  return { state, hooks, saved, look: createChainCheck({ state, rpc: n.rpc, fireHooks: (e, p) => hooks.push([e, p.issue.title]), savePersist: (o) => saved.push(JSON.parse(JSON.stringify(o))) }) };
}

test('a block that stays in the chain is settled after six more, and never asked for again', async () => {
  const n = node({ tip: 900004, chain: { 900000: h('a') } }), p = pool(n, [won(900000, h('a'))]);
  await p.look();
  assert.deepEqual([p.state.blocks.length, p.state.blocks[0].settled, p.saved.length], [1, undefined, 0], 'too early to say');
  n.tip = 900006; await p.look();
  assert.deepEqual([p.state.blocks.length, p.state.blocks[0].settled, p.saved.length, p.hooks.length], [1, true, 1, 0]);
  n.asked.length = 0; await p.look();
  assert.deepEqual(n.asked, []);
});

test('one that another block beat to its place is lost: off the list, said once, and dismissed for good', async () => {
  const old = won(890000, h('d'), { settled: true }), n = node({ tip: 900006, chain: { 900000: h('b') }, aside: { [h('a')]: 900000 } }), p = pool(n, [won(900000, h('a')), old]);
  await p.look();
  assert.deepEqual(p.state.blocks, [old]);
  const i = p.state.blockIssues[0];
  assert.deepEqual([i.title, i.kind, i.ack, i.finder, i.hash], ['Block 900,000 lost the race', 'orphaned', false, 'bc1q.bitaxe', h('a')]);
  assert.equal(i.message, 'LoneStrike found block 900,000, but the network kept another block at that height, so yours pays nothing.');
  assert.deepEqual(p.hooks, [['block_rejected', 'Block 900,000 lost the race']]);
  assert.deepEqual([p.saved.length, p.saved[0].blocks.length, p.saved[0].blockIssues.length], [1, 1, 1]);
  await p.look();
  assert.deepEqual([p.hooks.length, p.saved.length], [1, 1]);
});

test('from days ago, after an update: listed as lost, and nobody is woken for it', async () => {
  const n = node({ tip: 900400, chain: { 900000: h('b') }, aside: { [h('a')]: 900000 } }), p = pool(n, [won(900000, h('a'), { ts: Date.now() - 72 * HOUR })]);
  await p.look();
  assert.deepEqual([p.state.blocks.length, p.state.blockIssues[0].ack, p.hooks.length], [0, true, 0]);
});

test('a block is never called lost without proof', async () => {
  const mine = () => [won(900000, h('a'))], keeps = async (n, why, blocks = mine()) => { const p = pool(n, blocks); await p.look(); assert.deepEqual([p.state.blocks.length, p.state.blockIssues.length, p.hooks.length], [blocks.length, 0, 0], why); return p; };
  await keeps(node({ tip: 900006, down: true }), 'the node does not answer');
  await keeps(node({ tip: 900006, chain: { 900000: h('b') } }), 'the node never saw it');
  await keeps(node({ tip: 899990, aside: { [h('a')]: 900000 } }), 'the node is catching up, and knows only its header');
  const p = await keeps(node({ tip: 900010, chain: { 900001: h('a'), 900000: h('b') } }), 'its height was noted wrongly');
  assert.equal(p.state.blocks[0].settled, true);
  await keeps(node({ tip: 900006 }), 'its hash is not known', [won(900000, null)]);
});
