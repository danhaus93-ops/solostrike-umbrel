'use strict';
// "Report a problem" (3.9.64). Gavin on Dec 30: "I think the report a bug/issue feature in the app is a great idea after
// all!" That day had shown why: somebody had misread his version number, and it took three messages until a false warning
// was found to come from bitcoincash: standing in front of an address in one place and not in the other. All of that is
// something this app knows.
//
// So it writes down what helps to find a mistake, and shows it to the one who reports it, word for word, before it goes
// anywhere (how it goes: report-mail.js). Whose pool it is has no place in there: addresses, keys, the names of miners and
// plugs, and where things are in the network are taken out of everything, the last warnings of this server included.
const { ownName, addressIn } = require('./worker-name'), { LIST: RELAYS } = require('./relays');

// ── what this server grumbled about lately ───────────────────────────────────
// Its warnings and errors, and what it did to a miner or a plug. The same line again only counts up
function keepRemarks(target = console, { most = 60, now = Date.now } = {}) {
  const kept = [];
  const note = (level, args) => {
    try {
      const line = args.map((x) => (x instanceof Error ? x.message : typeof x === 'string' ? x : JSON.stringify(x))).join(' ').split('\n')[0].replace(/\s+/g, ' ').trim().slice(0, 300);
      if (!line) return;
      const i = kept.findIndex((k) => k.line === line), n = i < 0 ? 1 : kept.splice(i, 1)[0].n + 1;
      kept.push({ at: now(), level, line, n }); if (kept.length > most) kept.shift();
    } catch { /* a line less */ }
  };
  for (const level of ['warn', 'error', 'log']) {
    const real = target[level];
    target[level] = function (...a) { if (level !== 'log' || /^\[(?:care|plugs)\]/.test(String(a[0]))) note(level, a); return real.apply(this, a); };
  }
  return () => kept.slice();
}

// ── nothing that says whose it is ────────────────────────────────────────────
// Hosts everybody uses. All others may be somebody's own
const PUBLIC = /^(?:(?:[a-z0-9-]+\.)*(?:mempool\.space|coinbase\.com|utxo\.live|github\.com|githubusercontent\.com|workers\.dev|discord\.com|slack\.com|telegram\.org|ntfy\.sh|govee\.com|umbrel\.com|damus\.io|nos\.lol|primal\.net|nostr\.mom|nostr\.land|bitcoiner\.social|oxtr\.dev|wellorder\.net|braiins\.com|nicehash\.com|ckpool\.org)|localhost|umbrel\.local|tor_proxy|ckpool|stunnel|openapi\.api\.govee\.com)$/i;
const OWN_NET = /^(?:127\.|0\.0\.0\.0$|10\.21\.)/;      // this computer, and Umbrel's network between its apps
// a miner's name made of these words and numbers alone is no secret, and some of them are what these lines are made of
const WORDS = new Set('bitaxe axe nerd nerdaxe nerdqaxe nerdoctaxe octaxe qaxe avalon nano mini q antminer whatsminer s t m l j a b c d e k xp pro plus hydro hyd gamma supra ultra hex max lucky lv braiins miner miners rig pool node api share shares worker plug test default x solo btc bch heatbit hammer jingle zyber apollo futurebit iii bitair chippy chippyos chippyair os'.split(' '));
const plainName = (n) => n.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean).every((w) => WORDS.has(w));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ''; } }, KNOWN = new Set(RELAYS.map(hostOf));      // 3.9.66: the relays of Pulse, too
const hostWord = (h, open = KNOWN) => { const x = h.replace(/^\[|\]$/g, '').toLowerCase(); return PUBLIC.test(x) || OWN_NET.test(x) || open.has(x) ? x : /^[\d.]+$/.test(x) || x.includes(':') ? '[ip]' : /\.local$/.test(x) ? '[name].local' : '[host]'; };

// workers, plugs: their names, in the order of the list ("miner 1"). address: where the pool pays. secrets: what else is
// known to be private
function scrubber({ workers = [], plugs = [], address = '', secrets = [], relays = [] } = {}) {
  const open = new Set([...KNOWN, ...relays.map(hostOf)].filter(Boolean));
  const pays = String(address).replace(/^[a-z]+:/i, ''), paid = pays.length > 9 ? new RegExp(`(?:(?:bitcoincash|bchtest|bchreg):)?${esc(pays)}`, 'gi') : null;
  const hide = secrets.filter((s) => typeof s === 'string' && s.length > 3).sort((a, b) => b.length - a.length).map((s) => new RegExp(esc(s), 'gi'));
  const own = workers.map((w, i) => ({ name: ownName(w), as: `miner ${i + 1}` })).filter((w) => w.name).sort((a, b) => b.name.length - a.name.length);
  // all of them at once, so none is found again in what another was replaced with
  const named = new Map([...plugs.map((p, i) => [String(p || ''), `plug ${i + 1}`]), ...own.map((w) => [w.name, w.as])].filter(([n]) => n.length > 2 && !plainName(n)).map(([n, as]) => [n.toLowerCase(), as]));
  const any = named.size ? new RegExp(`(?<![\\p{L}\\p{N}_-])(?:${[...named.keys()].sort((a, b) => b.length - a.length).map(esc).join('|')})(?![\\p{L}\\p{N}_-])`, 'giu') : null;
  return (text) => {
    let s = String(text == null ? '' : text);
    for (const r of hide) s = s.replace(r, '[private]');
    if (paid) s = s.replace(paid, '[address]');
    // a web address: how it is reached and at which port may matter, where that is does not
    s = s.replace(/\b([a-z][a-z0-9+.-]*):\/\/(?:[^\s/@"'<>]*@)?(\[[^\]\s]+\]|[^\s/:"'<>?#)\],]+)(:\d+)?([^\s"'<>)\],]*)/gi, (m, how, host, port = '', path = '') => `${how}://${hostWord(host, open)}${port}${path.length > 1 ? '/…' : ''}`);
    s = s.replace(/([?&](?:token|key|pass|password|secret|auth|user)=)[^\s&"']+/gi, '$1[private]').replace(/\b(Bearer|Basic)\s+[A-Za-z0-9+/=._-]{6,}/g, '$1 [private]');
    s = s.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]');
    s = s.replace(/(?<![a-z0-9])(?:(?:bc1|tb1|bcrt1)[02-9ac-hj-np-z]{11,87}|(?:(?:bitcoincash|bchtest|bchreg):)?[qpr][02-9ac-hj-np-z]{41,110}|[13mn2][1-9A-HJ-NP-Za-km-z]{25,39})(?![a-z0-9])/gi, '[address]');
    s = s.replace(/\b(?:npub|nsec|note|nprofile|nevent)1[02-9ac-hj-np-z]{20,}\b/gi, '[key]').replace(/\b[0-9a-f]{24,}\b/gi, '[id]').replace(/(?<![\w/.])[A-Za-z0-9+_-]{40,}={0,2}/g, '[key]');
    s = s.replace(/\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/gi, '[mac]').replace(/(?<![\w:])(?:[0-9a-f]{0,4}:){3,7}[0-9a-f]{0,4}(?![\w:])/gi, '[ip]');
    s = s.replace(/(?<![\w.])(?<!\b(?:\w*Chrome|CriOS|Edg\w*|OPR|OPT|Vivaldi|SamsungBrowser|YaBrowser|Version)\/)(\d{1,3}(?:\.\d{1,3}){3})(?![\w.]*\d)/g, (m) => (OWN_NET.test(m) ? m : '[ip]'));
    s = s.replace(/\b(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|EHOSTUNREACH|ETIMEDOUT)\s+([a-z0-9][a-z0-9.-]*\.[a-z][a-z0-9-]+)/gi, (m, e, h) => `${e} ${hostWord(h)}`);
    s = s.replace(/\b(?:[a-z0-9-]+\.)+(?:local|lan|home|internal|onion|ts\.net|duckdns\.org|asuscomm\.com|ddns\.net|no-ip\.\w+|dyndns\.\w+|myfritz\.net|synology\.me|tplinkdns\.com|mynetgear\.com)\b/gi, (m) => hostWord(m));
    for (const w of own) s = s.replace(new RegExp(`\\[address\\][._]${esc(w.name)}(?: \\(SV2\\))?(?![\\p{L}\\p{N}_-])`, 'giu'), w.as);
    if (any) s = s.replace(any, (m) => named.get(m.toLowerCase()) || '[name]');
    return s;
  };
}

// ── the facts ────────────────────────────────────────────────────────────────
const ago = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 120 ? `${s} s` : s < 7200 ? `${Math.round(s / 60)} min` : s < 172800 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} days`; };
const hr = (h) => { const u = ['H', 'KH', 'MH', 'GH', 'TH', 'PH', 'EH']; let v = Number(h) || 0, i = 0; while (v >= 1000 && i < 6) { v /= 1000; i++; } return `${v >= 100 ? Math.round(v) : Number(v.toFixed(1))} ${u[i]}/s`; };
const some = (l) => l.filter(Boolean).join(' · ');
const yes = (o) => Object.entries(o).filter(([, v]) => v).map(([k, v]) => (v === true ? k : `${k} ${v}`));

const spelled = (a) => (/^[a-z]+:/i.test(String(a || '')) ? 'with' : 'without');
// A Bitcoin Cash address stands with bitcoincash: in front in one place and not in the other: that has been a mistake's reason before
const spelling = (workers, saved) => { const odd = workers.filter((w) => addressIn(w.name) && !w.pays && spelled(w.name) !== spelled(saved)).length; return saved && odd > 0 && `the address stands ${spelled(saved)} bitcoincash: in Settings, and ${spelled(saved) === 'with' ? 'without' : 'with'} it in ${odd} of ${workers.length} usernames`; };
const bare = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9+]/g, '');
function minerLine(w, i, { record, now }) {
  const live = (record && record.live) || {}, al = w.poolAlignment || (record && record.alignment) || {}, ev = w.shareEvents || {}, own = ownName(w.name), addr = addressIn(w.name);
  const all = (Number(ev.accepted) || 0) + (Number(ev.rejected) || 0), pays = !!w.pays;
  return `miner ${i + 1}: ` + some([
    [w.minerType || w.minerVendor || 'unknown miner', live.firmwareVersion && `firmware ${live.firmwareVersion}`].filter(Boolean).join(', '),
    live.model && !/^ASIC\b/.test(live.model) && bare(live.model) !== bare(w.minerType) && `its page says "${String(live.model).slice(0, 40)}"`,
    w.userAgent && `says "${String(w.userAgent).slice(0, 60)}"`,
    ev.protocol === 'sv2' || w.protocol === 'sv2' ? 'SV2' : 'SV1',
    w.status || 'unknown',
    hr(w.hashrate),
    w.lastSeen ? `last share ${ago(now - w.lastSeen)} ago` : 'no share yet',
    all > 0 && ev.rejected > 0 && `${((100 * ev.rejected) / all).toFixed(1)}% rejected`,
    record ? (record.error ? `its page: ${record.error}` : `its page is read (${record.adapter || '?'})`) : 'its page was never read',
    al.status && al.status !== 'esp-no-pools' && `pool: ${al.status}${al.matchedBy ? ` by ${al.matchedBy}` : ''}`,
    record && record.counter && record.counter.odd >= 2 && 'its shares are accepted elsewhere',
    pays ? 'username has another address than Settings' : !addr && 'username without an address',
    /[^\x21-\x7e]/.test(own) && 'name with other letters or spaces',
    live.overheatMode && 'overheated', live.onFallback && 'on its second pool', live.standby && 'standing by',
  ]);
}

// which app this is, and where it came from
const appOf = ({ cash, version, base, platform, store, hookKind }) => ({ name: cash ? 'LoneStrike Cash' : 'LoneStrike', version, base, hookKind, store: platform === 'startos' ? 'StartOS' : store === 'community' ? 'community store' : 'Umbrel App Store' });

// state: the server's own. workers: as the dashboard gets them. cfg: the settings. records: what the miners' pages said. page: what the dashboard says of
// itself (ui/src/report.js). plugs: smartPlugs.list(). health: the checks of System Health. remarks: keepRemarks' list
function problemFacts({ state = {}, workers: all = null, cfg = {}, records = {}, page = {}, plugs = [], health = null, remarks = [], app = {}, secrets = [], relays = null, now = Date.now(), most = 24 } = {}) {
  const workers = (all || Object.values(state.workers || {})).filter((w) => w && w.name).sort((a, b) => (a.status === 'offline') - (b.status === 'offline') || String(a.name).localeCompare(String(b.name)));
  const saved = cfg.payoutAddress || '', clean = scrubber({ workers: workers.map((w) => w.name), plugs: plugs.map((p) => p.name), address: saved, secrets, relays: (relays && relays.all) || [] });
  const pool = state.pool || {}, sync = state.sync, node = state.nodeInfo, zmq = state.zmq || {}, eng = state.engine || {}, priv = cfg.privacy || {}, care = state.careSettings || {};
  const parts = [];
  const add = (id, title, lines) => { const l = lines.filter(Boolean).map((x) => clean(x).slice(0, 400)); if (l.length) parts.push({ id, title, lines: l }); };

  add('app', 'App', [
    some([[app.name || 'LoneStrike', app.version, app.base && app.version !== app.base && `(LoneStrike ${app.base})`].filter(Boolean).join(' '), app.store]),
    some([`server up ${ago(now - (state.startedAt || now))}`, eng.name && `${eng.name}${eng.version ? ' ' + eng.version : ''}${pool.runtimeSec > 0 ? ` up ${ago((pool.runtimeSec + (Number(pool.statusAgeSec) || 0)) * 1000)}` : ''}`, state.status !== 'running' && `status: ${state.status}`, pool.stale && 'the pool\'s files are not updated']),
    some([node ? `node ${node.subversion || '?'}` : 'node does not answer', sync && (sync.warn ? `syncing, ${sync.blocks} of ${sync.headers} blocks` : `synced at block ${sync.blocks}`), node && `${node.peers} peers (${node.peersIn} in)`, zmq.status && `ZMQ ${zmq.status}`]),
    health && Object.keys(health).length > 0 && (Object.entries(health).some(([, c]) => c && c.status !== 'green') ? 'health: ' + Object.entries(health).filter(([, c]) => c && c.status !== 'green').map(([k, c]) => `${k} ${c.status} (${c.value})`).join(', ') : 'health: all green'),
  ]);
  const text = (v, n = 200) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim().slice(0, n));
  add('page', 'This page', [
    text(page.browser, 260),
    some([page.width > 0 && page.height > 0 && `${Math.round(page.width)}×${Math.round(page.height)}${page.ratio > 0 ? `, ${Number(Number(page.ratio).toFixed(2))}x` : ''}`, text(page.shown, 40), page.theme && `theme ${text(page.theme, 40)}`, page.lang && `language ${text(page.lang, 12)}`, text(page.layout, 60), text(page.opened, 60)]),
    page.version && app.base && page.version !== app.base && `the page is older or newer than its server: ${text(page.version, 20)}`,
  ]);
  const shown = workers.slice(0, most), rest = workers.slice(most);
  add('miners', `Miners (${workers.filter((w) => w.status !== 'offline').length} of ${workers.length} online)`, [
    ...shown.map((w, i) => minerLine(w, i, { record: records[w.name], now })),
    rest.length > 0 && `and ${rest.length} more, ${rest.filter((w) => w.status !== 'offline').length} of them online`,
  ]);
  const count = (l) => { const n = {}; for (const x of l) n[x] = (n[x] || 0) + 1; return Object.entries(n).map(([k, v]) => `${v} ${k}`).join(', '); };
  add('settings', 'Settings', [
    'on: ' + (some(yes({ 'private mode': !!cfg.privateMode, Pulse: !!priv.pulse && (state.networkStats && state.networkStats.health ? `(${state.networkStats.health.relaysConnected ?? 0} of ${state.networkStats.health.relaysConfigured ?? 0} relays${cfg.pulseTorEnabled ? ', Tor' : ''})` : true), 'miner care': !!care.restart && `after ${care.afterMin} min${care.power ? ', power too' : ''}`, plugs: plugs.length > 0 && `${count(plugs.map((p) => p.brand))}${plugs.some((p) => p.error) ? ` (${count(plugs.filter((p) => p.error).map((p) => p.error))})` : ''}`, webhooks: (state.webhooks || []).length > 0 && count((state.webhooks || []).map((h) => app.hookKind ? app.hookKind(h.url) : 'webhook')), rental: (state.rentals || []).length > 0 })) || 'nothing'),
    // 3.9.66: those that Pulse has given up on for a while, and why
    relays && (relays.benched || []).length > 0 && `relays left out: ${relays.benched.slice(0, 8).map((b) => `${b.url} (${b.why || '?'})`).join(', ')}${relays.renewed ? `; the list is of ${new Date(relays.renewed * 1000).toISOString().slice(0, 10)}` : ''}`,
    spelling(workers, saved),
  ]);
  const errors = Array.isArray(page.errors) ? page.errors.filter((e) => e && typeof e === 'object').slice(-8) : [];
  add('errors', 'Errors on this page', errors.map((e) => some([Number.isFinite(e.at) && `${ago(now - e.at)} ago`, text(e.text, 240), text(e.where, 120)])));
  add('remarks', 'Last warnings of the server', remarks.slice(-20).map((r) => some([`${ago(now - r.at)} ago`, r.level !== 'log' && r.level, `${r.line}${r.n > 1 ? ` (${r.n} times)` : ''}`])));
  return parts;
}

module.exports = { keepRemarks, scrubber, problemFacts, appOf };
