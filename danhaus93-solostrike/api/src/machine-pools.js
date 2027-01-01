'use strict';
// The pools of an Antminer with TNA-OS, read and set (3.9.74). Gavin on Jan 1, with the page on his phone: "So why did you leave out
// the pool settings from the new S19XP web page??????" It keeps a list (its API.md, 3.2): the first is mined, the next takes over when
// that one fails, and it always wants the whole list. A pool is written down in two ways: newer versions have the host, the port and
// the key each for itself, older ones one link with all of it, and show it so ("sv2://host:port/key", as his 0.8.1 does). Nobody wrote
// down which version wants which. So it is sent one way, its mining starts again ("Restart required after save", says its own page),
// and then it is asked what it has. If that isn't what was meant, the other way; and if it took neither, it gets its old pools back.
const KEY = /^[1-9A-HJ-NP-Za-km-z]{40,64}$/, HOST = /^(?:\[[0-9a-f:.]+\]|[a-z0-9](?:[a-z0-9._-]{0,251}[a-z0-9])?)$/i, MASK = /^[*•●]+$/, MOST = 8;
const num = (v) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

// Whatever is pasted, or the miner says itself: stratum2+tcp://host:port/key, sv2://…, stratum+tcp://host:port, host:port, host
// → { host, port (0: not said), v2 (null: not said), key } or null
function linkOf(text) {
  const m = /^(?:([a-z][a-z0-9+.-]*):\/\/)?(\[[0-9a-f:.]+\]|[^\s/:?#@]+)(?::(\d{1,5}))?(?:\/([^\s/?#]*))?\/?$/i.exec(String(text || '').trim()); if (!m) return null;
  const way = (m[1] || '').toLowerCase(), key = KEY.test(m[4] || '') ? m[4] : '';
  return { host: m[2], port: Number(m[3]) || 0, v2: /^(?:sv2|stratum2)/.test(way) || key ? true : way ? false : null, key };
}
// said: what it calls its protocol itself. A newer one has "auto", too, which stays as it is
function poolOf(p) {
  p = p || {}; const a = linkOf(p.url) || {}, b = linkOf(p.host) || {}, called = String(p.protocol || ''), v2 = called ? /2/.test(called) : !!(a.v2 || b.v2);
  const key = [p.sv2Key, p.sv2_key, p.authorityKey, a.key, b.key].find((k) => KEY.test(String(k || ''))) || '', pass = String(p.pass ?? '');
  return { host: a.host || b.host || '', port: Number(p.port) || a.port || b.port || 0, v2, called, key: v2 ? key : '', user: String(p.user || ''), pass: MASK.test(pass) ? null : pass, quota: Number(p.quota) || 1 };      // null: it has one, and doesn't tell it
}
const poolsOf = (info) => (info && info.stratum && Array.isArray(info.stratum.pools) ? info.stratum.pools.map(poolOf).filter((p) => p.host) : null);

// What somebody typed in → { pool } or { error: 'host' | 'port' | 'key' | 'user' }
function clean(v, was = {}) {
  const l = linkOf(v.host); if (!l || !HOST.test(l.host)) return { error: 'host' };
  const port = l.port || Number(v.port), v2 = l.v2 === null ? !!v.v2 : l.v2, key = String(l.key || v.key || '').trim(), user = String(v.user || '').trim();
  if (!Number.isInteger(port) || port < 1 || port > 65535) return { error: 'port' }; if (v2 && !KEY.test(key)) return { error: 'key' }; if (!user || /\s/.test(user) || user.length > 200) return { error: 'user' };
  const pass = String(v.pass ?? '').trim().slice(0, 128), auto = was.called && !/[12]/.test(was.called) && !v2;
  return { pool: { host: l.host, port, v2, called: auto ? was.called : v2 ? 'v2' : 'v1', key: v2 ? key : '', user, pass: pass || (was.pass === null && was.host === l.host ? null : was.pass || 'x'), quota: was.quota || 1 } };
}
// v: { at, pool } sets one of them, or adds one at the end; { swap: true } turns the first two round; { drop: n } takes one away
function changed(list, v) {
  const all = list.slice(0, MOST);
  if (v.swap) return all.length > 1 ? { list: [all[1], all[0], ...all.slice(2)] } : { error: 'none' };
  if (v.drop !== undefined) { const n = Number(v.drop); return Number.isInteger(n) && n > 0 && n < all.length ? { list: all.filter((_, i) => i !== n) } : { error: 'none' }; }      // never the one it mines for
  const at = Number(v.at); if (!Number.isInteger(at) || at < 0 || at > all.length || at >= MOST || !v.pool || typeof v.pool !== 'object') return { error: 'none' };
  const r = clean(v.pool, all[at]); if (r.error) return r; all[at] = r.pool; return { list: all };
}

// The two ways to write one down: apart, or as one link
const said = (p, asLink) => ({ url: asLink ? (p.v2 ? `sv2://${p.host}:${p.port}/${p.key}` : `stratum+tcp://${p.host}:${p.port}`) : p.host, port: p.port, user: p.user, ...(p.pass === null ? null : { pass: p.pass }), quota: p.quota, protocol: p.called || (p.v2 ? 'v2' : 'v1'), ...(p.v2 && p.key ? { sv2Key: p.key } : null) });
const same = (a, b, keys) => a.host.toLowerCase() === b.host.toLowerCase() && a.port === b.port && a.v2 === b.v2 && a.user === b.user && (!a.v2 || a.key === b.key || (!b.key && !keys));
// keys: it does show the keys of its pools. Then one without is one it didn't take
const fits = (want, now, keys) => want.length === now.length && want.every((p, k) => same(p, now[k], keys));
const older = (version) => { const m = /^v?(\d+)\.(\d+)/.exec(String(version || '')); return !!m && +m[1] === 0 && +m[2] < 11; };

// How it holds the line to its pools, beside them: whether a pool with Stratum V1 may change its extranonce without a new connection (one
// switch for the main pool, one for the one behind it), and whether it looks by itself if a silent line is still there. Gavin: "Your still
// missing things. Extra nonce, tcp keep alive????" v: { extra, at: 0 | 1 } or { keep }. Only what this miner knows. They count from its next
// connection, so its mining starts again for them, too
const LINE = ['stratumEnonceSubscribe', 'fallbackStratumEnonceSubscribe', 'stratum_keep'];
function lineOf(v, info) {
  const k = typeof v.extra === 'boolean' ? LINE[Number(v.at) === 1 ? 1 : 0] : typeof v.keep === 'boolean' ? LINE[2] : ''; return k && info[k] !== undefined ? { [k]: (v.extra ?? v.keep) ? 1 : 0 } : {};
}

// ask: a question or command to the miner; restart: its mining. wait, most: how long until it is asked again, and until it is given up
// → { ok: true } | { ok: false, error: 'not_taken' (it has its old ones) | 'half' (it has something else) | 'silent' | … }
async function setPools(ip, v, { ask, restart, wait = 3000, most = 6 * 60e3, now = Date.now } = {}) {
  const pause = (ms) => new Promise((r) => setTimeout(r, ms)), info = async () => { const r = await ask(ip, '/api/system/info'), l = poolsOf(r.json); return l ? { l, i: r.json, tells: r.json.stratum.pools.length > 0, born: now() - (num(r.json.uptimeSeconds) || 0) * 1000 } : { none: true, error: r.ok || r.unknown ? 'unknown' : r.error || 'silent' }; };
  const before = await info(); if (before.none) return { ok: false, error: before.error };
  // → 'yes', 'no', 'later' (it can't be told to restart) or 'silent'. yes(s): it has what was meant; shows(s): what it shows of it. If that
  // is neither the new nor what it showed before, no restart is needed to know. What it showed before may only mean that it shows the new
  // after its restart. Should it start again by itself, it isn't told to
  const had = before.l, shows = (s) => JSON.stringify([s.l, LINE.map((k) => s.i[k])]); let run = before.born, seen = shows(before), wrong = null;
  const took = async (yes) => {
    let told = false; await pause(Math.min(wait, 1500));
    for (const end = now() + most; now() < end; await pause(wait)) {
      const s = await info(); if (s.none || !s.tells) continue; const has = yes(s), what = shows(s);      // (right after its start it tells no pools at all)
      if (s.born > run + 3000) { run = s.born; seen = what; return has ? 'yes' : 'no'; }
      if (told) continue; if (!has && what !== seen) { seen = what; return 'no'; }
      told = true; const r = await restart(ip); if (!r || !r.ok) return has ? 'later' : 'no';
    }
    return 'silent';
  };
  const send = async (body) => { const r = await ask(ip, '/api/system', { method: 'PATCH', body }); if (!r.ok) wrong = { error: r.unknown ? 'unknown' : r.error || 'http_' + r.status, message: r.message || undefined }; return r.ok; };
  if (v.line) {
    const to = lineOf(v.line, before.i), names = Object.keys(to); if (!names.length) return { ok: false, error: 'none' }; if (names.every((k) => Number(before.i[k]) === to[k])) return { ok: false, error: 'empty' };
    if (!(await send(to))) return { ok: false, ...wrong }; const t = await took((s) => names.every((k) => Number(s.i[k]) === to[k]));
    return t === 'yes' ? { ok: true } : t === 'later' ? { ok: true, how: 'later' } : { ok: false, error: t === 'silent' ? 'silent' : 'not_taken' };
  }
  const to = changed(had, v); if (to.error) return { ok: false, error: to.error };
  const want = to.list, keys = had.some((p) => p.v2 && p.key); if (fits(want, had, true) && want.every((p, k) => p.pass === had[k].pass)) return { ok: false, error: 'empty' };
  const mode = num(before.i.stratum.poolMode), ways = older(before.i.version) ? [true, false] : [false, true], put = (list, asLink) => send({ ...(mode === null ? null : { poolMode: mode }), pools: list.map((p) => said(p, asLink)) }), has = (list) => (s) => fits(list, s.l, keys);
  for (const way of ways) { if (!(await put(want, way))) { if (wrong.error === 'unknown') return { ok: false, ...wrong }; continue; } const t = await took(has(want)); if (t === 'yes') return { ok: true }; if (t === 'later') return { ok: true, how: 'later' }; if (t === 'silent') return { ok: false, error: 'silent' }; }
  const left = await info(); if (!left.none && has(had)(left)) return wrong ? { ok: false, ...wrong } : { ok: false, error: 'not_taken' };
  for (const way of ways) if (await put(had, way)) { const t = await took(has(had)); if (t === 'yes' || t === 'later') return { ok: false, error: 'not_taken' }; if (t === 'silent') break; }
  return { ok: false, error: 'half' };
}

// A restart takes half a minute or longer, and nobody's phone waits that long: it goes on here, and the page asks how it went
function createPoolJobs(run, { keep = 10 * 60e3, now = Date.now } = {}) {
  const jobs = new Map();
  return {
    // → the job; or null while another one is still at it
    start(name, ip, v) {
      const old = jobs.get(name); if (old && old.state === 'going') return null;
      const job = { state: 'going', at: now() }; jobs.set(name, job); if (jobs.size > 20) jobs.delete(jobs.keys().next().value);
      job.done = Promise.resolve().then(() => run(ip, v)).catch((e) => ({ ok: false, error: 'odd', message: e && e.message })).then((r) => { job.state = r.ok ? 'ok' : 'bad'; job.at = now(); job.how = r.how; job.error = r.error; return r; });
      return job;
    },
    of(name) { const j = jobs.get(name); if (!j || (j.state !== 'going' && now() - j.at > keep)) { jobs.delete(name); return null; } return { state: j.state, at: j.at, ...(j.how ? { how: j.how } : {}), ...(j.error ? { error: j.error } : {}) }; },
  };
}

module.exports = { KEY, LINE, linkOf, poolOf, poolsOf, clean, changed, said, fits, older, lineOf, setPools, createPoolJobs };
