'use strict';
// Which engine mines, and its version: what it says of itself at its start, in engine.json beside its logs (3.9.57). Gavin:
// "should we also add back ck pool solo and the current engine version to the footer?" So the footer can't name another one
// than the one that runs. LoneStrike Cash's engine writes no such file: its version is told beside the image it is pinned
// to (LS_ENGINE_VERSION in the compose file, which a test compares with what the image says). Without either only the name is known.
const fs = require('fs');
const path = require('path');

const NAME = /^[a-z][a-z0-9-]{1,23}$/, VERSION = /^\d{1,4}(\.\d{1,4}){1,3}$/, fits = (re, x) => typeof x === 'string' && re.test(x);

function createEngineName(dir, name, told) {
  const file = path.join(dir, 'engine.json'), plain = { name, version: fits(VERSION, told) ? told : null }; let read, is = plain;
  return () => {
    let at = null, size = 0; try { const s = fs.statSync(file); at = s.mtimeMs; size = s.size; } catch (_) { /* it says nothing */ }
    if (at === read) return is;
    read = at; is = plain;
    if (at !== null && size < 2048) try {
      const says = JSON.parse(fs.readFileSync(file, 'utf8')) || {};
      if (fits(VERSION, says.version)) is = { name: fits(NAME, says.name) ? says.name : name, version: says.version };
    } catch (_) { read = undefined; }      // half written: the next look
    return is;
  };
}

module.exports = { createEngineName };
