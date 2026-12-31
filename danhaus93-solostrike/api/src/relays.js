'use strict';
// Which relays Pulse and the problem reports use (3.9.66). Until now there were eight, for good, and on Dec 30 only half of
// them still did their work: one wanted money, one turned us away, one was gone, one took everything and passed nothing on.
// Gavin: "is it possible to have a bigger relay database that auto tries multiple until it finds 8 working ones?"
//
// Two pools see each other on Pulse only if they meet at a relay. So everybody goes down THE SAME list IN THE SAME ORDER and
// takes the first eight that work here; nobody picks his own. The first four are those of the old eight that still work:
// there the versions before this one are met. The others were tried three times on Dec 30, directly and through Tor, and no
// two of them belong to the same owner. All go on for as long as Pulse does: one took ten messages from an address, and no more.
//
// A relay works when it takes what we send AND gives it back to those who listen, ourselves among them. One that doesn't goes
// on the bench, longer each time, and the next one of the list steps in. Never because of ourselves: while nobody gets
// through (no internet, a wrong clock), nobody is benched. Nor when nobody is left who could step in.
//
// "Have it automatically renew itself": a job of ours tests the relays of the world once a day and sends the list, signed,
// over these very relays. A newer one is taken over as it comes in. The one written here is the beginning, and what is left
// if all of a renewed one should fail.
const net = require('net');

const LIST = [
  'wss://nos.lol', 'wss://relay.primal.net', 'wss://nostr.mom', 'wss://nostr.bitcoiner.social',
  'wss://relay.snort.social', 'wss://relay.nostr.net', 'wss://relay.nostrcheck.me', 'wss://freelay.sovbit.host',
  'wss://soloco.nl', 'wss://nostr.data.haus', 'wss://nostr.hifish.org', 'wss://nostr.sathoarder.com',
  'wss://relay.nostrhub.fr', 'wss://nostr-01.yakihonne.com', 'wss://nostr.thebiglake.org', 'wss://relay.illuminodes.com',
  'wss://nostr.spicyz.io', 'wss://relay.mostro.network', 'wss://nostr.tac.lol', 'wss://relay.coinos.io',
];
const WANT = 8;                    // in use at the same time
const KEY = '7f3571909de7bc07a745fcdd725c221ada0c610a353e4523c836d1bfde60195b';      // who signs a renewed list
const NAME = 'lonestrike-relays';  // what it is called on the relays (its d and its t)
const KIND = 30078, LEAST = 8, MOST = 40;

const HOUR = 3600e3;
const SOFT = [HOUR, 4 * HOUR, 24 * HOUR], HARD = [24 * HOUR, 72 * HOUR];      // how long on the bench, the first time and after that
const TRIES = 3;                   // so many connections in a row that come to nothing, while others work
const MISSES = { refused: 2, silent: 2, kept: 3 };      // so many messages in a row: turned away, not answered, taken but not passed on
// it says so itself: not for us. Any other no may be over in a while
const NOT_FOR_US = /^(?:blocked|restricted|auth-required|pow)\b|pay|allow|white-?list|web of trust|not accepted|not supported/i;

// An address a renewed list may have: a name in the public internet, never something in the home network
const NAME_OK = /^(?=.{4,90}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,30}$/;
function clean(url) {
  if (typeof url !== 'string' || url.length > 120) return null;
  let u; try { u = new URL(url); } catch { return null; }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== 'wss:' || u.username || u.password || u.search || u.hash || (u.port && u.port !== '443') || net.isIP(h) || !NAME_OK.test(h)) return null;
  if (/\.(?:local|lan|home|internal|intranet|corp|private|localhost|test|example|invalid|onion|arpa)$/.test(h)) return null;
  return `wss://${h}${/^\/[\w./-]*$/.test(u.pathname) && u.pathname !== '/' ? u.pathname.replace(/\/+$/, '') : ''}`;
}

// ev: as a relay sent it. verify: nostr-tools' verifyEvent. Answers { at, relays } or null
function readList(ev, { key = KEY, verify, now = Date.now(), check = clean } = {}) {
  if (!key || !ev || typeof ev !== 'object' || ev.pubkey !== key || ev.kind !== KIND || typeof ev.content !== 'string' || ev.content.length > 8000 || !Number.isInteger(ev.created_at)) return null;
  if (!Array.isArray(ev.tags) || !ev.tags.some((t) => Array.isArray(t) && t[0] === 'd' && t[1] === NAME) || ev.created_at * 1000 > now + 24 * HOUR) return null;
  const { id, pubkey, created_at, kind, tags, content, sig } = ev;      // nothing else: nostr-tools leaves a mark on one it has checked, and believes it
  try { if (typeof verify !== 'function' || !verify({ id, pubkey, created_at, kind, tags, content, sig })) return null; } catch { return null; }
  let j; try { j = JSON.parse(ev.content); } catch { return null; }
  if (!j || j.v !== 1 || !Array.isArray(j.relays)) return null;
  const relays = [...new Set(j.relays.slice(0, MOST).map(check).filter(Boolean))];
  return relays.length >= LEAST ? { at: ev.created_at, relays } : null;
}

// list: the one to begin with. saved: what save() was given last
function createRelays({ list = LIST, want = WANT, saved = null, save = () => {}, now = Date.now, log = () => {}, key = KEY, verify = null, check = clean } = {}) {
  let renewed = null, way = 'direct'; const notes = { direct: new Map(), tor: new Map() };
  const num = (v) => (Number.isFinite(v) ? v : 0);
  if (saved && typeof saved === 'object') {
    const l = saved.list, urls = l && Array.isArray(l.relays) ? [...new Set(l.relays.map(check).filter(Boolean))].slice(0, MOST) : [];
    if (urls.length >= LEAST && Number.isInteger(l.at) && l.at * 1000 < now() + 24 * HOUR) renewed = { at: l.at, relays: urls };
    for (const w of ['direct', 'tor']) for (const [u, n] of Object.entries((saved.notes || {})[w] || {})) if (n && typeof n === 'object') notes[w].set(u, { ok: num(n.ok), until: Math.min(num(n.until), now() + 72 * HOUR), times: Math.min(num(n.times), 9), why: String(n.why || '').slice(0, 80), misses: 0, tries: 0 });
  }
  // the renewed one, and behind it what is only written here
  const all = () => (renewed ? [...renewed.relays, ...list.filter((u) => !renewed.relays.includes(u))] : list);
  const of = (u) => { let n = notes[way].get(u); if (!n) notes[way].set(u, (n = { ok: 0, until: 0, times: 0, why: '', misses: 0, tries: 0 })); return n; };
  const keep = () => save({ list: renewed, notes: Object.fromEntries(['direct', 'tor'].map((w) => [w, Object.fromEntries([...notes[w]].filter(([u, n]) => all().includes(u) && (n.ok || n.until > now())).map(([u, n]) => [u, { ok: n.ok, until: n.until, times: n.times, why: n.why }]))])) });
  const benched = (u) => of(u).until > now();

  // the first eight that are not on the bench; if there aren't eight, those whose time is up first
  function active() {
    const l = all(), free = l.filter((u) => !benched(u)).slice(0, want);
    return free.length >= Math.min(want, l.length) ? free : [...free, ...l.filter(benched).sort((a, b) => of(a).until - of(b).until)].slice(0, want);
  }
  // Is there anybody who could step in? If not, it stays: one that comes back is better than an empty seat
  const spare = () => { const a = active(); return all().some((u) => !a.includes(u) && !benched(u)); };
  function bench(u, why, hard) {
    if (!spare()) return false;
    const n = of(u), steps = hard ? HARD : SOFT; n.until = now() + steps[Math.min(n.times, steps.length - 1)]; n.times++; n.why = String(why || '').slice(0, 80); n.misses = n.tries = 0; n.ok = 0;
    log(`${u} is left out for ${Math.round((n.until - now()) / HOUR)} h: ${n.why}`); keep(); return true;
  }
  return {
    all, active, benched,
    get want() { return Math.min(want, all().length); },
    get listAt() { return renewed ? renewed.at : null; },
    // it has shown that it works, over the way we take now
    proven: (u) => of(u).ok > 0 && !benched(u),
    // how we get there: what a relay does through Tor says nothing about the direct way
    route(w) { way = w === 'tor' ? 'tor' : 'direct'; },
    // connections that came to nothing. others: how many are connected
    failed(u, why, others) { const n = of(u); n.tries++; return n.tries >= TRIES && others > 0 && !benched(u) ? bench(u, why || 'no connection', false) : false; },
    held(u) { of(u).tries = 0; },
    // it won't let us listen
    closed(u, why, others) { return others > 0 && !benched(u) ? bench(u, why || 'does not let us listen', NOT_FOR_US.test(why || '')) : false; },
    // what became of one message: { url: { ok: true | false | undefined, why, heard } }. Those that did not carry it, if any did
    judged(round) {
      const urls = Object.keys(round), good = urls.filter((u) => round[u].heard && round[u].ok !== false), out = []; let changed = false;
      for (const u of good) { const n = of(u); if (!n.ok || now() - n.ok > HOUR || n.times) changed = true; Object.assign(n, { ok: now(), misses: 0, times: 0, until: 0, why: '' }); }
      if (good.length) for (const u of urls) if (!good.includes(u) && !benched(u)) {
        const r = round[u], n = of(u); n.misses++;
        if (r.ok === false) { const hard = NOT_FOR_US.test(r.why || ''); if ((hard || n.misses >= MISSES.refused) && bench(u, r.why || 'turns us away', hard)) out.push(u); }
        else if (n.misses >= (r.ok ? MISSES.kept : MISSES.silent) && bench(u, r.ok ? 'takes messages, but does not pass them on' : 'does not answer', false)) out.push(u);
      }
      if (changed && !out.length) keep();
      return out;
    },
    // Whom to send the next message to: five, as always, so no relay gets them all. New ones first, for they have to show
    // what they can do, but never without two that are known to work
    choose(open, n, shuffle) {
      const good = shuffle(open.filter((u) => of(u).ok > 0)), fresh = shuffle(open.filter((u) => !(of(u).ok > 0))), first = fresh.slice(0, good.length ? Math.max(0, n - Math.min(2, good.length)) : n);
      return [...first, ...good, ...fresh.slice(first.length)].slice(0, n);
    },
    // a list came in. true: it is newer than the one in use, and now in its place
    renew(ev) {
      const l = readList(ev, { key, verify, check, now: now() }); if (!l || (renewed && l.at <= renewed.at)) return false;
      const same = renewed && renewed.relays.join() === l.relays.join(); renewed = l; keep();
      if (!same) log(`a new list of ${l.relays.length} relays, of ${new Date(l.at * 1000).toISOString().slice(0, 10)}`); return !same;
    },
    // for a report: those that are known to work, then the rest
    inOrder() { const l = all(), a = active(); return [...a.filter((u) => of(u).ok > 0), ...a.filter((u) => !(of(u).ok > 0)), ...l.filter((u) => !a.includes(u) && !benched(u)), ...l.filter((u) => !a.includes(u) && benched(u))]; },
    view: () => ({ list: all().length, renewed: renewed ? renewed.at : null, benched: all().filter(benched).map((u) => ({ url: u, why: of(u).why, until: of(u).until })) }),
    filter: () => (key ? { kinds: [KIND], authors: [key], '#d': [NAME], limit: 1 } : null),
  };
}

module.exports = { LIST, WANT, KEY, NAME, KIND, LEAST, MOST, clean, readList, createRelays };
