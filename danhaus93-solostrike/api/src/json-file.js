'use strict';
// 3.9.24: a JSON file is written whole or not at all.
//
// fs-extra's writeJson empties the file and then writes it. If the disk is
// full (common on a box that also runs a node) or the API is stopped in
// between, the file is left empty or cut short. For persist.json that meant
// the next start read nothing, and the next save wrote back only its own few
// keys: the found blocks, share counts, history and Pulse identity were gone.
//
// This writes a temporary file next to the real one, flushes it to disk, then
// renames it over the real one. Anyone reading the file sees either the old
// version or the new one, never half of it. If the write fails, the old file
// is still there, unchanged. The new file keeps the old one's permissions
// (ckpool.conf is 640 because it holds the node's RPC password) and, where
// the process is allowed to, its owner.

const fs = require('fs');
const path = require('path');

async function writeJsonAtomic(file, data, { spaces = 2 } = {}) {
  const text = JSON.stringify(data, null, spaces) + '\n';
  const dir = path.dirname(file);
  await fs.promises.mkdir(dir, { recursive: true });
  let prev = null;
  try { prev = await fs.promises.stat(file); } catch (_) {}
  const mode = prev ? (prev.mode & 0o777) : 0o644;
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.tmp`);
  let fh = null;
  try {
    fh = await fs.promises.open(tmp, 'wx', mode);
    await fh.writeFile(text, 'utf8');
    await fh.sync();
    if (prev && typeof process.getuid === 'function' && (prev.uid !== process.getuid() || prev.gid !== process.getgid())) {
      try { await fh.chown(prev.uid, prev.gid); } catch (_) {}
    }
    await fh.chmod(mode);                    // open() applies the umask
    await fh.close();
    fh = null;
    await fs.promises.rename(tmp, file);
  } catch (e) {
    if (fh) { try { await fh.close(); } catch (_) {} }
    try { await fs.promises.unlink(tmp); } catch (_) {}
    throw e;
  }
}

module.exports = { writeJsonAtomic };
