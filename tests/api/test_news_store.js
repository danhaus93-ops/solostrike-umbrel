// The API tells the dashboard which store this install came from (3.9.25), for
// its News pop-up: LS_STORE=community, set only in the community stores'
// compose files, puts store: 'community' in /api/ports. The Umbrel App Store's
// compose file sets nothing, and its installs must say nothing.
//
//   cd danhaus93-solostrike/api && node --test ../../tests/api/test_news_store.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const SRC = path.join(__dirname, '..', '..', 'danhaus93-solostrike', 'api', 'src');
const REPO = path.join(__dirname, '..', '..');
const free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

async function ports(env) {
  const cfg = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-store-'));
  fs.writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ privateMode: true, privacy: { pulse: false, registry: false }, minerPolling: false }));
  const port = await free();
  const proc = spawn(process.execPath, [path.join(SRC, 'server.js')], { stdio: 'ignore',
    env: { ...process.env, PORT: String(port), CONFIG_DIR: cfg, CKPOOL_LOG_DIR: cfg, CKPOOL_CONFIG_DIR: cfg,
           BITCOIN_RPC_HOST: '127.0.0.1', BITCOIN_RPC_PORT: '1', NODE_ENV: 'production', ...env } });
  try {
    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 100));
      try { const r = await fetch(`http://127.0.0.1:${port}/api/ports`); if (r.ok) return await r.json(); } catch (_) {}
    }
    throw new Error('the API did not start');
  } finally {
    proc.kill('SIGKILL');
    fs.rmSync(cfg, { recursive: true, force: true });
  }
}

test('a community install says so; an App Store install (no LS_STORE) says nothing', async () => {
  assert.equal((await ports({ LS_STORE: 'community' })).store, 'community');
  assert.equal((await ports({ LS_STORE: 'community', LS_COIN: 'bch' })).store, 'community', 'LoneStrike Cash too');
  assert.equal((await ports({})).store, undefined);
  assert.equal((await ports({ LS_STORE: 'official' })).store, undefined);
});

test('the community compose file sets it; the store\'s app id is the community one', () => {
  const compose = fs.readFileSync(path.join(REPO, 'danhaus93-solostrike', 'docker-compose.yml'), 'utf8');
  assert.match(compose, /^\s+- LS_STORE=community$/m);
  assert.match(fs.readFileSync(path.join(REPO, 'danhaus93-solostrike', 'umbrel-app.yml'), 'utf8'), /^id: danhaus93-solostrike$/m);
});
