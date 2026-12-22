'use strict';
// 3.9.34: the model a user picked for a miner that can't be told by itself (no API,
// a name that says nothing): { worker name: id }, the ids being the dashboard's
// (ui/src/miner-catalog.js). Kept with the config, so every device shows the same.
const MAX = 128;

// patch: { name: id } sets one, { name: null } gives it back to the app
function mergeMinerModels(current, patch) {
  const out = { ...(current && typeof current === 'object' ? current : {}) };
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return out;
  for (const [name, id] of Object.entries(patch)) {
    const key = String(name).slice(0, 160);
    if (!key || key === '__proto__') continue;
    if (id == null) { delete out[key]; continue; }
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(id)) continue;
    if (!(key in out) && Object.keys(out).length >= MAX) continue;
    out[key] = id;
  }
  return out;
}

module.exports = { mergeMinerModels, MAX };
