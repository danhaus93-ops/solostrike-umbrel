// The address a miner dials, out of whatever was typed or pasted (ui/src/miner-host.js). The first tester on StartOS, Jan 1, 2027:
// "when I enter ip (numbers) of my node, it includes https so those qr codes kind of messed up"
//   node --test tests/ui/test_miner_host.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { hardToFind, homeAddress, hostOnly, whileTyped } from '../../danhaus93-solostrike/ui/src/miner-host.js';

test('only the address is left of what was pasted', () => {
  for (const [typed, want] of [
    ['192.168.1.5', '192.168.1.5'], [' 192.168.1.5 ', '192.168.1.5'], ['umbrel.local', 'umbrel.local'], ['umbrel', 'umbrel'], ['', ''], [null, ''], [undefined, ''],
    ['https://192.168.1.5', '192.168.1.5'], ['https://192.168.1.5:62934/', '192.168.1.5'], ['HTTP://Umbrel.local/', 'Umbrel.local'], ['https://adjective-noun.local:49152/#/a?b', 'adjective-noun.local'],
    ['https:/192.168.1.5', '192.168.1.5'], ['https//192.168.1.5', '192.168.1.5'], ['http:192.168.1.5', '192.168.1.5'], ['https://', ''], ['https:', ''],
    ['192.168.1.5:3333', '192.168.1.5'], ['umbrel:3333', 'umbrel'], ['stratum+tcp://192.168.1.5:3333', '192.168.1.5'], ['stratum2+tcp://192.168.1.5:3336/9bKey', '192.168.1.5'], ['root@192.168.1.5', '192.168.1.5'],
    ['fd00::5', '[fd00::5]'], ['[fd00::5]', '[fd00::5]'], ['https://[fd00::5]:62934/x', '[fd00::5]'],
  ]) assert.equal(hostOnly(typed), want, String(typed));
  for (const t of ['https://192.168.1.5:62934/', 'umbrel:3333', 'fd00::5']) assert.equal(hostOnly(hostOnly(t)), hostOnly(t), 'the same when it is done twice');
});

test('while it is typed, nothing is taken away but what came from a browser', () => {
  for (const t of ['1', '192.168.1.5:', '192.168.1.5:33', 'https', 'https:', 'https:/', 'https://', 'umbrel.']) assert.equal(whileTyped(t), t);
  assert.equal(whileTyped('https://1'), '1'); assert.equal(whileTyped('https://192.168.1.5:62934/'), '192.168.1.5');
});

test('an address of the home network, and names that many miners can’t find', () => {
  for (const a of ['192.168.1.5', '10.0.0.9', '172.16.3.4']) assert.equal(homeAddress(a), a); for (const a of ['100.101.2.3', '8.8.8.8', 'umbrel.local', '', null]) assert.equal(homeAddress(a), '');
  for (const a of ['umbrel.local', 'umbrel.local.', 'umbrel', '']) assert.equal(hardToFind(a), true); for (const a of ['192.168.1.5', 'pool.example.com', '[fd00::5]']) assert.equal(hardToFind(a), false);
});
