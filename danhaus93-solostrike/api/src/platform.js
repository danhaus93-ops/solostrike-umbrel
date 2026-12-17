// Which OS runs this install (3.9.5).
//
// The StartOS package sets LS_PLATFORM=startos; Umbrel sets nothing, so
// anything else reads as Umbrel. The dashboard uses it to name the right place
// for the password and updates (3.9.4), and Pulse tags each broadcast with it
// so the Strikers list can show which pools run on which OS (3.9.5).
'use strict';

const PLATFORMS = ['umbrel', 'startos'];

function lsPlatform(env = process.env) {
  return String((env && env.LS_PLATFORM) || '').trim().toLowerCase() === 'startos' ? 'startos' : 'umbrel';
}

// What a Pulse broadcast says about its pool's OS, if it says anything this
// version knows. Older versions send nothing; any other value is dropped.
function platformFromBroadcast(value) {
  return PLATFORMS.includes(value) ? value : null;
}

module.exports = { PLATFORMS, lsPlatform, platformFromBroadcast };
