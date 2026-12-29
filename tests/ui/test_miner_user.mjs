// Tests for 3.9.15: the username a miner needs on LoneStrike Cash.
//
//   cd danhaus93-solostrike/api && node --test ../../tests/ui/test_miner_user.mjs
//
// Cash's pool (asicseer-pool, solo) turns away a miner whose username doesn't
// start with a BCH address, so it never shows up in The Crew. "Point at
// LoneStrike" in a miner's Pool tab puts the payout address in front of the
// worker name, keeping the name the miner already has.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'danhaus93-solostrike');
const { cashMinerUser, workerPart } = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'minerUser.js')).href);

const PAY = 'qqfms97qs68c4aeqsynaakzgv678r9866vcxtjmzsm';

test('a plain worker name gets the payout address in front', () => {
  assert.equal(cashMinerUser(PAY, 'bitaxe', 'bitaxe'), `${PAY}.bitaxe`);
});

test('a username already on this address is kept as it is', () => {
  assert.equal(cashMinerUser(PAY, `${PAY}.nerd1`, `${PAY}.nerd1`), `${PAY}.nerd1`);
});

test("another address's username (a BTC one, an old BCH one) keeps only its worker name", () => {
  assert.equal(cashMinerUser(PAY, 'bc1qexampleexampleexampleexampleexample0.gamma', ''), `${PAY}.gamma`);
  assert.equal(cashMinerUser(PAY, 'bitcoincash:qrfxyzexampleexampleexampleexampleexample0.q3s', ''), `${PAY}.q3s`);
  assert.equal(cashMinerUser(PAY, '1BoatSLRHtKNngkdXEeobR76b53LETtpyT.avalon', ''), `${PAY}.avalon`);
});

test('an address alone, with no worker name, falls back to the name in The Crew, then "worker"', () => {
  assert.equal(cashMinerUser(PAY, PAY, `${PAY}.loft`), `${PAY}.loft`);
  assert.equal(cashMinerUser(PAY, `bitcoincash:${PAY}`, ''), `${PAY}.worker`);
  assert.equal(cashMinerUser(PAY, 'bc1qexampleexampleexampleexampleexample0', ''), `${PAY}.worker`);
  assert.equal(cashMinerUser(PAY, '', ''), `${PAY}.worker`);
});

test('worker names keep their dots, dashes and underscores', () => {
  assert.equal(cashMinerUser(PAY, `${PAY}.rack1.top_shelf`, ''), `${PAY}.rack1.top_shelf`);
  assert.equal(cashMinerUser(PAY, 'nerd-q_2', ''), `${PAY}.nerd-q_2`);
});

test("a long worker name that isn't an address stays a worker name", () => {
  assert.equal(workerPart('nerdqaxeplusplusinthegarage01'), 'nerdqaxeplusplusinthegarage01');
  assert.equal(workerPart('NERDQAXE-plus-plus-garage-01'), 'NERDQAXE-plus-plus-garage-01');
});

// ── the address a miner can find (3.9.62) ─────────────────────────────────────
const { homeAddress, hardToFind } = await import(pathToFileURL(path.join(APP, 'ui', 'src', 'miner-host.js')).href);

test('an address of the home network is what a miner needs', () => {
  for (const ip of ['192.168.1.50', '10.0.0.7', '172.16.4.2', '172.31.255.1']) assert.equal(homeAddress(ip), ip);
  // names, the internet, this computer itself, Tailscale
  for (const no of ['umbrel.local', 'umbrel', '8.8.8.8', '127.0.0.1', '100.101.102.103', '172.32.0.1', '192.169.1.1', '10.0.0', '', null, undefined]) assert.equal(homeAddress(no), '');
});

test('and a name that many miners can’t look up is one to warn of', () => {
  for (const h of ['umbrel.local', 'Umbrel.LOCAL', 'umbrel', 'umbrel.local.', '']) assert.equal(hardToFind(h), true, h);
  for (const h of ['192.168.1.50', 'mine.example.com', 'fd00::1']) assert.equal(hardToFind(h), false, h);
});
