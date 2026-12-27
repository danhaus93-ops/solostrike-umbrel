'use strict';
// 3.9.52: a user's own photos of their miners, taken in the dashboard (ui MinerPhoto.jsx). Each is a small square
// picture the browser made, kept in its own file and named after what is in it. Which miner shows which one is in the
// config, minerPhotos: { worker name: id }; a photo no miner shows any more is thrown away. They leave this device
// only inside a backup its owner saves.
const fs = require('fs-extra');
const path = require('path');
const crypto = require('crypto');

const LARGEST = 400 * 1024;                      // bytes; the browser makes them well below
const MOST = 24;                                 // different ones
const NAMES = 128;                               // miners that show one
// cut-…: the miner alone, cut out of its background; photo-…: the whole square, shown in a frame
const ID = /^(?:photo|cut)-[0-9a-f]{16}$/;
const TYPES = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };

// what it is, by how it begins and not by what it is called
function kindOf(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 100) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.readUInt32BE(0) === 0x89504e47 && buf.readUInt32BE(4) === 0x0d0a1a0a) return 'png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

function createMinerPhotos(dir) {
  const files = () => { try { return fs.readdirSync(dir).filter((f) => { const [id, ext] = f.split('.'); return ID.test(id) && TYPES[ext]; }); } catch (_) { return []; } };
  const fileOf = (id) => (ID.test(String(id)) && files().find((f) => f.startsWith(id + '.'))) || null;
  const has = (id) => !!fileOf(id);
  return {
    has,
    // -> its id, or an error the dashboard has words for
    add(buf, cut = false) {
      const ext = kindOf(buf);
      if (!ext) return { error: 'not-a-picture' };
      if (buf.length > LARGEST) return { error: 'too-large' };
      const id = `${cut ? 'cut' : 'photo'}-${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16)}`;
      if (!has(id)) {
        if (files().length >= MOST) return { error: 'too-many' };
        fs.ensureDirSync(dir);
        const f = path.join(dir, `${id}.${ext}`); fs.writeFileSync(f + '.tmp', buf); fs.renameSync(f + '.tmp', f);
      }
      return { id };
    },
    read(id) { const f = fileOf(id); try { return f ? { type: TYPES[f.split('.')[1]], buf: fs.readFileSync(path.join(dir, f)) } : null; } catch (_) { return null; } },
    // throws away what no miner shows
    keep(map) { const used = new Set(Object.values(map || {})); for (const f of files()) if (!used.has(f.split('.')[0])) { try { fs.unlinkSync(path.join(dir, f)); } catch (_) {} } },
    // for the backup: { id: base64 }, and back
    all() { const o = {}; for (const f of files()) { try { o[f.split('.')[0]] = fs.readFileSync(path.join(dir, f)).toString('base64'); } catch (_) {} } return o; },
    load(o) { let n = 0; for (const [id, b64] of Object.entries(o && typeof o === 'object' ? o : {})) { if (!ID.test(id) || typeof b64 !== 'string') continue; if (this.add(Buffer.from(b64, 'base64'), id.startsWith('cut-')).id === id) n++; } return n; },
  };
}

// patch: { name: id } sets one that is there, { name: null } takes it away
function mergeMinerPhotos(current, patch, has) {
  const out = { ...(current && typeof current === 'object' ? current : {}) };
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return out;
  for (const [name, id] of Object.entries(patch)) {
    const key = String(name).slice(0, 160);
    if (!key || key === '__proto__') continue;
    if (id == null) { delete out[key]; continue; }
    if (typeof id !== 'string' || !ID.test(id) || !has(id)) continue;
    if (!(key in out) && Object.keys(out).length >= NAMES) continue;
    out[key] = id;
  }
  return out;
}

module.exports = { createMinerPhotos, mergeMinerPhotos, kindOf, LARGEST, MOST, NAMES };
