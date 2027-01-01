// A pool's link, as it is copied from LoneStrike or from a pool's page (3.9.74; the same as in api/src/machine-pools.js, and a test
// holds the two together): stratum2+tcp://host:port/key, sv2://…, stratum+tcp://host:port, host:port, host
// → { host, port (0: not said), v2 (null: not said), key } or null
export const KEY = /^[1-9A-HJ-NP-Za-km-z]{40,64}$/, HOST = /^(?:\[[0-9a-f:.]+\]|[a-z0-9](?:[a-z0-9._-]{0,251}[a-z0-9])?)$/i;
export function linkOf(text) {
  const m = /^(?:([a-z][a-z0-9+.-]*):\/\/)?(\[[0-9a-f:.]+\]|[^\s/:?#@]+)(?::(\d{1,5}))?(?:\/([^\s/?#]*))?\/?$/i.exec(String(text || '').trim()); if (!m) return null;
  const way = (m[1] || '').toLowerCase(), key = KEY.test(m[4] || '') ? m[4] : '';
  return { host: m[2], port: Number(m[3]) || 0, v2: /^(?:sv2|stratum2)/.test(way) || key ? true : way ? false : null, key };
}
// what is still missing in a form: 'host' | 'port' | 'key' | 'user' | ''
export function missing({ host, port, v2, key, user }) {
  const l = linkOf(host), n = Number(port); if (!l || !HOST.test(l.host)) return 'host';
  if (!Number.isInteger(n) || n < 1 || n > 65535) return 'port'; if (v2 && !KEY.test(String(key).trim())) return 'key';
  const u = String(user).trim(); return !u || /\s/.test(u) || u.length > 200 ? 'user' : '';
}
