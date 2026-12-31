// ── webhooks.js (v3.7.10) ───────────────────────────────────────────────────
//
//   Webhook messages and the worker / best-share alerts that send them.
//
//   1. buildRequest(url, event, payload) — the POST for one delivery, shaped
//      for where it goes. Discord needs `content`, Slack needs `text`: before
//      3.7.10 both got LoneStrike's raw JSON and rejected it ("Cannot send an
//      empty message"), so nothing ever showed up. ntfy gets plain text with a
//      title. Every other URL gets JSON: the event fields plus `text`,
//      `message` and `title` (what Mattermost, Rocket.Chat and Gotify read).
//   2. deliver(hook, event, payload) — sends it; returns { ok, status, error }
//      so the Test button can show what the endpoint said.
//      A message is written in the language the dashboard is set to (say.js),
//      and in LoneStrike Cash it names that app and BCH (3.9.46: it said
//      LoneStrike and BTC there, too).
//   3. createWorkerAlerts(...) — fed the workers after every status poll.
//      Fires worker_online (a new worker, or one back after an offline
//      alert), worker_offline and best_share. Before 3.7.10 the settings
//      offered the worker events but nothing ever sent them.
//
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

const { COIN, isCash } = require('./coin');
const { say, inARow, numIn } = require('./say');
const { issueText } = require('./block-watcher');
const { weekChart } = require('./week-chart');
const { ownName } = require('./worker-name');

const APP = COIN.app;
const EVENTS = ['block_found', 'block_rejected', 'worker_offline', 'worker_online', 'best_share', 'miner_restart', 'miner_hot', 'miner_half', 'miner_fan', 'trophy', 'weekly'];

// v3.9.0: a lost block (block_rejected) also goes to every hook set up for
// found blocks, so hooks made before 3.9.0 get it without being edited.
function wants(hook, event) {
  const ev = hook && Array.isArray(hook.events) ? hook.events : [];
  // 3.9.51: that a miner was started again (miner-care.js) is told in place of its going offline
  return ev.includes(event) || (event === 'block_rejected' && ev.includes('block_found')) || (event === 'miner_restart' && ev.includes('worker_offline'));
}
const MAX_LISTED = 10;            // workers named in one message; the rest are counted

// ── text helpers ─────────────────────────────────────────────────────────────

// Worker names come from miners (anyone who can reach the stratum port picks
// one): strip control characters and cap the length before they go anywhere.
function clean(s, max = 64) {
  return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, max);
}

// "bc1q….rig1" → "rig1"; a bare name stays as it is.
function shortWorker(name) {
  return clean(ownName(clean(name, 400)));
}

function fmtDiff(d) {
  const n = Number(d) || 0;
  const units = [[1e15, 'P'], [1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'K']];
  for (const [v, u] of units) if (n >= v) return `${+(n / v).toFixed(2)}${u}`;
  return `${+n.toFixed(2)}`;
}

function fmtHashrate(h) {
  const n = Number(h) || 0;
  const units = [[1e18, 'EH/s'], [1e15, 'PH/s'], [1e12, 'TH/s'], [1e9, 'GH/s'], [1e6, 'MH/s'], [1e3, 'KH/s']];
  for (const [v, u] of units) if (n >= v) return `${+(n / v).toFixed(2)} ${u}`;
  return `${Math.round(n)} H/s`;
}

function fmtAgo(ms, lang) {
  const m = Math.max(0, Math.round((Number(ms) || 0) / 60000));
  if (m < 60) return say(lang, '{n} min', { n: m });
  const h = Math.floor(m / 60);
  return h < 48 ? say(lang, '{h} h {m} min', { h, m: m % 60 }) : say(lang, '{n} days', { n: Math.floor(h / 24) });
}

// how long something took: seconds up to two minutes
const fmtTook = (ms, lang) => (ms < 120e3 ? say(lang, '{n} seconds', { n: Math.max(1, Math.round(ms / 1000)) }) : fmtAgo(ms, lang));

// 3.9.51: what a trophy is for (trophies.js), in the dashboard's own words (ui/src/trophies.js)
const TROPHY = {
  pick: (t) => t('First share'), bronze: (t) => t('{d} share', { d: '1 G' }), silver: (t) => t('{d} share', { d: '10 G' }), gold: (t) => t('{d} share', { d: '100 G' }),
  grand: (t) => t('{d} share', { d: isCash ? '500 G' : '1 T' }), bolt: (t) => t('{h} of work', { h: '1 ZH' }), medal: (t) => t('100 days'), lantern: (t) => t('A full year'),
  shield: (t) => t('Crew of five'), crown: (t) => t('Luckiest Striker'), target: (t) => t('First rental'), block: (t) => t('Your block'),
};

// ── the weekly report (3.9.51; its numbers are week-report.js's) ─────────────
const UNITS = [[1e21, 'ZH'], [1e18, 'EH'], [1e15, 'PH'], [1e12, 'TH'], [1e9, 'GH']];
const unitOf = (v) => UNITS.find(([u]) => v >= u) || UNITS.at(-1);
const three = (v) => { const r = +v.toPrecision(3); return r >= 100 ? String(Math.round(r)) : r >= 10 ? r.toFixed(1) : r.toFixed(2); };
const share = (d) => fmtDiff(d).replace(/([A-Z])$/, ' $1');
const rate = (h) => { const [u, n] = UNITS.find(([v]) => h >= v) || UNITS.at(-1); return `${three(h / u)} ${n}/s`; };
const at = (lang) => (lang === 'en' ? 'en-US' : `${lang}-u-nu-latn`);
const dayOf = (iso) => new Date(`${iso}T12:00:00Z`);

// → [[what, how much], …]; esc: for the names of miners in it
function weekLines(r, lang, esc) {
  const t = (text, vars) => say(lang, text, vars), num = numIn(lang), u = unitOf(r.work), dot = ' · ', name = (n) => esc(shortWorker(n));
  const weekday = (ms) => new Intl.DateTimeFormat(at(lang), { weekday: 'long', timeZone: r.zone }).format(new Date(ms)), pct = numIn(lang, { maximumFractionDigits: 1 }), out = [];
  if (r.blocks.length) out.push([t('Blocks found'), r.blocks.map((b) => (b.height ? `#${num(b.height)}` : '1')).join(', ')]);
  out.push([t('Work done'), t('{h}, {r} on average', { h: `${three(r.work / u[0])} ${u[1]}`, r: rate(r.average) })]);
  if (r.best) out.push([t('Best share'), [share(r.best.d), r.best.at && weekday(r.best.at), r.best.who && name(r.best.who)].filter(Boolean).join(dot)]);
  if (r.best && r.difficulty && r.best.d < r.difficulty) { const x = r.difficulty / r.best.d; out.push([t('Closest to a block'), t('1 in {n}', { n: x < 10 ? x.toFixed(1) : num(+x.toPrecision(3)) })]); }
  if (r.luck) out.push([t('Luck'), [`${r.luck.x >= 10 ? num(Math.round(r.luck.x)) : r.luck.x.toFixed(1)}×`, r.luck.no && t('place {n} of {m} on Pulse', { n: r.luck.no, m: r.luck.of })].filter(Boolean).join(dot)]);
  if (r.uptime.length) {
    const low = r.uptime.filter((w) => w.pct < 99.5).slice(0, 5), rest = r.uptime.slice(low.length), mean = rest.length ? rest.reduce((n, w) => n + w.pct, 0) / rest.length : 0, p = pct(Math.round(mean * 10) / 10);
    out.push([t('Uptime'), [...low.map((w) => `${name(w.name)} ${pct(w.pct)}%`), rest.length && (low.length ? t('the others {p}%', { p }) : t('all of them {p}%', { p }))].filter(Boolean).join(dot)]);
  }
  if (r.power) out.push([t('Electricity'), [t('about {n} kWh', { n: num(Math.round(r.power.kwh) || r.power.kwh) }), r.power.cost && new Intl.NumberFormat(at(lang), { style: 'currency', currency: r.power.currency }).format(r.power.cost)].filter(Boolean).join(dot)]);
  if (r.fixed.length) out.push([t('Fixed by itself'), r.fixed.slice(0, 5).map((x) => `${name(x.name)} ×${x.n}`).join(dot)]);
  if (r.trophies.length) out.push([t('New trophies'), r.trophies.filter((id) => TROPHY[id]).map((id) => TROPHY[id](t)).join(dot)]);
  return out;
}
const weekSpan = (r, lang) => new Intl.DateTimeFormat(at(lang), { month: 'long', day: 'numeric', timeZone: 'UTC' }).formatRange(dayOf(r.from), dayOf(r.to));
const weekPicture = (r) => {
  const u = unitOf(Math.max(...r.days.map((d) => d.work))), top = r.best && r.days.find((d) => d.best);
  return weekChart({ days: r.days.map((d) => ({ day: d.day, value: d.work / u[0], best: d === top ? share(d.best) : null })), unit: u[1], accent: isCash ? [52, 211, 153] : [245, 166, 35] });
};

function listNames(workers, lang) {
  const list = workers.slice(0, MAX_LISTED).map(w => w.name).join(', ');
  const more = workers.length - MAX_LISTED;
  return more > 0 ? say(lang, '{list} and {n} more', { list, n: more }) : list;
}

// What a message says, independent of where it goes. The texts use {{name}}
// slots for worker names so each destination can escape them its own way.
function describe(event, payload, lang = 'en') {
  const p = payload || {};
  const t = (text, vars) => say(lang, text, vars);
  const num = numIn(lang);
  const ws = Array.isArray(p.workers) ? p.workers : [];
  const foundBy = t('Found by {who}.', { who: '{{0}}' });
  switch (event) {
    case 'block_found': {
      const b = p.block || {};
      // v3.9.0: who found it, and the reward its coinbase actually pays
      const finder = b.finder ? [{ name: shortWorker(b.finder) }] : [];
      const paid = b.rewardSource === 'coinbase' && Number.isFinite(+b.reward);
      return { title: t('Block found'), tags: ['tada'], priority: 5, names: finder,
               text: inARow(Number(b.height) ? t('🎉 BLOCK FOUND! {app} solved block {n}.', { app: APP, n: num(b.height) })
                                             : t('🎉 BLOCK FOUND! {app} solved a block.', { app: APP }),
                            finder.length && foundBy,
                            paid && t('Reward {n} {coin}.', { n: +(+b.reward).toFixed(8), coin: COIN.ticker })) };
    }
    case 'block_rejected': {
      // v3.9.0: a block found and lost (rejected, never submitted, or a
      // winning share ckpool would not submit). Title and message are the
      // block watcher's; reasons and file names are filled in escaped.
      const i = p.issue || {};
      const finder = i.finder ? [{ name: shortWorker(i.finder) }] : [];
      const said = i.kind ? issueText(i, t, num) : { title: i.title, message: i.message };
      const title = clean(said.title || t('Block rejected'), 120);
      return { title, tags: ['rotating_light'], priority: 5, names: finder,
               vals: { title, message: clean(said.message || '', 600) },
               text: [`🚨 {{v:title}}${{ zh: '。', ja: '。', hi: '।', th: ':' }[lang] || '.'}`, said.message && '{{v:message}}', finder.length && foundBy]
                 .filter(Boolean).join(/^(?:zh|ja)$/.test(lang) ? '' : ' ') };
    }
    case 'worker_offline': {
      const one = ws.length === 1 ? ws[0] : null;
      return { title: t('Worker offline'), tags: ['warning'], priority: 4, names: ws,
               text: one ? t('⚠️ {who} went offline: no shares for {t}.', { who: '{{0}}', t: fmtAgo(one.sinceMs, lang) })
                         : t('⚠️ {n} workers went offline: {list}.', { n: ws.length, list: '{{list}}' }) };
    }
    case 'worker_online': {
      const fresh = ws.filter(w => w.isNew), back = ws.filter(w => !w.isNew);
      return { title: t('Worker online'), tags: ['white_check_mark'], priority: 3, names: ws, fresh, back,
               text: inARow(fresh.length === 1 ? t('🆕 New worker {who} started mining.', { who: '{{new0}}' })
                              : fresh.length && t('🆕 {n} new workers started mining: {list}.', { n: fresh.length, list: '{{newlist}}' }),
                            back.length === 1 ? t('✅ {who} is back online.', { who: '{{back0}}' })
                              : back.length && t('✅ {n} workers are back online: {list}.', { n: back.length, list: '{{backlist}}' })) };
    }
    case 'best_share': {
      const lines = ws.slice(0, MAX_LISTED).map((w, i) =>
        t('🏆 {who} set a new best share: {a} (was {b}).', { who: `{{${i}}}`, a: fmtDiff(w.best), b: fmtDiff(w.previous) }));
      if (ws.length > MAX_LISTED) lines.push(t('…and {n} more.', { n: ws.length - MAX_LISTED }));
      return { title: t('New best share'), tags: ['trophy'], priority: 3, names: ws, text: lines.join('\n') };
    }
    // 3.9.51: what miner-care.js has to say
    case 'miner_restart': {
      const w = ws[0] || {}, since = fmtAgo(w.sinceMs, lang);
      const often = w.week >= 3 && t('It has hung {n} times in 7 days.', { n: w.week });      // 3.9.68
      // 3.9.64: with its smart plug (plugs/)
      if (w.plugOff) return { title: t('A plug stays off'), tags: ['warning'], priority: 5, names: ws, text: t('⚠️ {app} switched the plug of {who} off, and it does not come on again. Please switch it on by hand.', { app: APP, who: ws.length > 1 ? '{{list}}' : '{{0}}' }) };
      if (w.stuck && (w.cuts || w.plug)) return { title: t('A miner needs you'), tags: ['hammer_and_wrench'], priority: 4, names: ws,
        text: inARow(w.plug ? t('🛠️ {who} has sent no shares for {t}, and its plug does not answer. Please have a look at it.', { who: '{{0}}', t: since })
                            : t('🛠️ {who} has sent no shares for {t}. {app} cut its power, and it is still silent. Please have a look at it.', { who: '{{0}}', t: since, app: APP }), often) };
      if (w.cuts) return { title: t('Miner restarted'), tags: ['zap'], priority: 3, names: ws,
        text: inARow(t('⚡ {who} sent no shares for {t}. {app} cut its power for {n} seconds, and it was back after {d}.', { who: '{{0}}', t: since, app: APP, n: w.seconds, d: fmtTook(Number(w.tookMs) || 0, lang) }), w.hashrate > 0 && t('Hashrate: {h}.', { h: fmtHashrate(w.hashrate) }), often) };
      return w.stuck
        ? { title: t('A miner needs you'), tags: ['hammer_and_wrench'], priority: 4, names: ws,
            text: inARow(t('🛠️ {who} has sent no shares for {t}. {app} restarted it {n} times, and it is still silent. Please have a look at it.', { who: '{{0}}', t: since, app: APP, n: w.tries }), often) }
        : { title: t('Miner restarted'), tags: ['wrench'], priority: 3, names: ws,
            text: inARow(t('🔧 {who} sent no shares for {t}. {app} restarted it, and it was back after {d}.', { who: '{{0}}', t: since, app: APP, d: fmtTook(Number(w.tookMs) || 0, lang) }),
                         w.hashrate > 0 && t('Hashrate: {h}.', { h: fmtHashrate(w.hashrate) }), often) };
    }
    case 'miner_hot': {
      const one = ws.length === 1 ? ws[0] : null, c = (n) => Math.round(Number(n));
      if (ws.length && ws.every((w) => w.cooled)) return { title: t('Miner cooled down'), tags: ['snowflake'], priority: 2, names: ws,
        text: ws.slice(0, MAX_LISTED).map((w, i) => t('❄️ {who} has cooled down to {a} °C.', { who: `{{${i}}}`, a: c(w.tempC) })).join('\n') };
      if (one && one.overheated) return { title: t('Miner too hot'), tags: ['fire'], priority: 5, names: ws, text: t('🔥 {who} got too hot and has switched itself off. Please have a look at its fan.', { who: '{{0}}' }) };
      return { title: t('Miner too hot'), tags: ['fire'], priority: 5, names: ws,
               text: ws.slice(0, MAX_LISTED).map((w, i) => inARow(t('🔥 {who} is at {a} °C, your limit is {b} °C.', { who: `{{${i}}}`, a: c(w.tempC), b: c(w.limitC) }),
                                                                   one && w.fanPct != null && t('Fan: {n}%.', { n: c(w.fanPct) }), one && w.hashrate > 0 && t('Hashrate: {h}.', { h: fmtHashrate(w.hashrate) }))).join('\n') };
    }
    case 'miner_half':
      return { title: t('Hashrate dropped'), tags: ['chart_with_downwards_trend'], priority: 4, names: ws,
               text: ws.slice(0, MAX_LISTED).map((w, i) => t('📉 {who} makes only {a}, usually {b}.', { who: `{{${i}}}`, a: fmtHashrate(w.hashrate), b: fmtHashrate(w.usual) })).join('\n') };
    case 'miner_fan':
      return { title: t('Fan stopped'), tags: ['warning'], priority: 5, names: ws,
               text: ws.slice(0, MAX_LISTED).map((w, i) => t('🌀 The fan of {who} has stopped. Please have a look before it gets too hot.', { who: `{{${i}}}` })).join('\n') };
    case 'trophy': {
      const list = (Array.isArray(p.trophies) ? p.trophies : []).filter((x) => x && TROPHY[x.id]).map((x) => TROPHY[x.id](t)).join(', '), many = (p.trophies || []).length > 1;
      return { title: t('New trophy'), tags: ['medal'], priority: 3, names: ws,
               text: inARow(many ? t('🏅 New trophies: {list}.', { list }) : t('🏅 New trophy: {list}.', { list }), ws.length === 1 && t('Thanks to {who}.', { who: '{{0}}' })) };
    }
    case 'weekly': {
      const r = p.report || { blocks: [] }, span = p.report ? weekSpan(r, lang) : '';
      return { title: t('Your week'), tags: ['calendar'], priority: r.blocks.length ? 4 : 3, names: [], report: p.report,
               text: inARow(t('🗓️ Here is your week: {span}.', { span }), r.blocks.length > 0 && t('🎉 You found a block this week!')) };
    }
    case 'test':
      return { title: t('Test'), tags: ['white_check_mark'], priority: 3,
               text: t('✅ Test from {app}: this webhook works.', { app: APP }) };
    default:
      return { title: event, tags: [], priority: 3, text: `${APP}: ${event}` };
  }
}

// Fill the {{…}} slots with names escaped by `esc`.
function render(d, esc, lang) {
  const ws = d.names || [];
  const fresh = d.fresh || [], back = d.back || [];
  const vals = d.vals || {};
  return d.text
    .replace(/\{\{v:(\w+)\}\}/g, (_, k) => esc(vals[k] == null ? '' : String(vals[k])))
    .replace(/\{\{(\d+)\}\}/g, (_, i) => esc(ws[+i] ? ws[+i].name : ''))
    .replace(/\{\{list\}\}/g, () => esc(listNames(ws, lang)))
    .replace(/\{\{new0\}\}/g, () => esc(fresh[0] ? fresh[0].name : ''))
    .replace(/\{\{newlist\}\}/g, () => esc(listNames(fresh, lang)))
    .replace(/\{\{back0\}\}/g, () => esc(back[0] ? back[0].name : ''))
    .replace(/\{\{backlist\}\}/g, () => esc(listNames(back, lang)));
}

// Discord markdown: a worker called "**@everyone**" must print as written.
const escDiscord = s => String(s).replace(/([\\*_`~|>#\-\[\]()])/g, '\\$1').replace(/@/g, '@\u200b');
// Slack mrkdwn: &, <, > are the control characters (<!channel>, <url|text>).
const escSlack = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = s => String(s);

// ── where a URL goes ─────────────────────────────────────────────────────────

function kindOf(urlStr) {
  let u;
  try { u = new URL(urlStr); } catch { return 'json'; }
  const host = u.hostname.toLowerCase();
  const discordHost = /^(?:(?:ptb|canary)\.)?discord(?:app)?\.com$/.test(host);
  if (discordHost && /\/slack\/?$/.test(u.pathname)) return 'slack';   // Discord's Slack-compatible endpoint
  // Discord's own hosts, or a Discord-shaped path (Discord-compatible servers)
  if (discordHost || /^\/api\/webhooks\/\d+\/[\w-]+\/?$/.test(u.pathname)) return 'discord';
  if (host === 'hooks.slack.com') return 'slack';
  if (host === 'ntfy.sh' || host.startsWith('ntfy.')) return 'ntfy';
  return 'json';
}

// The POST for one delivery: { kind, headers, body }.
function buildRequest(urlStr, event, payload, { version = '', lang = 'en' } = {}) {
  const kind = kindOf(urlStr);
  const d = describe(event, payload, lang);
  const ua = `${APP}/${version || 'dev'} (+https://github.com/danhaus93-ops/solostrike-umbrel)`;
  // 3.9.51: the weekly report: on Discord a table with a chart, elsewhere a line for each
  if (d.report && kind === 'discord') {
    const form = new FormData(), field = ([name, value]) => ({ name: name.slice(0, 250), value: String(value).slice(0, 1000), inline: true });
    form.append('payload_json', JSON.stringify({ username: APP, content: d.text, allowed_mentions: { parse: [] },
      embeds: [{ color: isCash ? 0x34D399 : 0xF5A623, fields: weekLines(d.report, lang, escDiscord).map(field), image: { url: 'attachment://week.png' } }] }));
    form.append('files[0]', new Blob([weekPicture(d.report)], { type: 'image/png' }), 'week.png');
    return { kind, headers: { 'User-Agent': ua }, body: form };
  }
  if (d.report) d.text += '\n' + weekLines(d.report, lang, kind === 'slack' ? escSlack : plain).map(([a, b]) => (kind === 'slack' ? `*${a}*  ${b}` : `${a}: ${b}`)).join('\n');
  if (kind === 'discord') {
    return { kind, headers: { 'Content-Type': 'application/json', 'User-Agent': ua },
             body: JSON.stringify({ username: APP, content: render(d, escDiscord, lang).slice(0, 2000),
                                    allowed_mentions: { parse: [] } }) };
  }
  if (kind === 'slack') {
    return { kind, headers: { 'Content-Type': 'application/json', 'User-Agent': ua },
             body: JSON.stringify({ text: render(d, escSlack, lang).slice(0, 3000) }) };
  }
  if (kind === 'ntfy') {
    // Header values are ASCII: emoji go by ntfy's tags, and a title in other
    // letters the way mail does it (RFC 2047), which ntfy reads.
    const title = `${APP}: ${d.title}`;
    return { kind, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'User-Agent': ua,
                              'Title': /^[\x20-\x7e]*$/.test(title) ? title : `=?UTF-8?B?${Buffer.from(title, 'utf8').toString('base64')}?=`,
                              'Tags': d.tags.join(','), 'Priority': String(d.priority) },
             body: render(d, plain, lang) };
  }
  const text = render(d, plain, lang);
  return { kind, headers: { 'Content-Type': 'application/json', 'User-Agent': ua },
           body: JSON.stringify({ event, ts: Date.now(), pool: (payload && payload.pool) || APP,
                                  title: `${APP}: ${d.title}`, text, message: text, ...(payload || {}) }) };
}

// Send one event to one hook. Never throws.
async function deliver(hook, event, payload, { version = '', lang = 'en', timeoutMs = 6000 } = {}) {
  let req;
  try { req = buildRequest(hook.url, event, payload, { version, lang }); }
  catch (e) { return { ok: false, status: 0, error: e.message }; }
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), timeoutMs);
  try {
    const r = await fetch(hook.url, { method: 'POST', headers: req.headers, body: req.body,
                                      signal: c.signal, redirect: 'error' });
    if (r.ok) return { ok: true, status: r.status, kind: req.kind };
    let detail = '';
    try { detail = (await r.text()).replace(/\s+/g, ' ').trim().slice(0, 200); } catch {}
    return { ok: false, status: r.status, kind: req.kind, error: `HTTP ${r.status}${detail ? `: ${detail}` : ''}` };
  } catch (e) {
    const cause = (e.cause && e.cause.message) || e.message || 'failed';
    // Redirects are refused: a public URL could otherwise bounce the POST to
    // an address on the LAN, around the private-URL check.
    const msg = e.name === 'AbortError' ? `no answer within ${timeoutMs / 1000}s`
      : /redirect/i.test(cause) ? 'the URL redirects; use the address it redirects to' : cause;
    return { ok: false, status: 0, kind: req.kind, error: msg };
  } finally {
    clearTimeout(t);
  }
}

// ── worker and best-share alerts ─────────────────────────────────────────────

const sec = (v, d) => (Number.isFinite(+v) && +v >= 0 ? +v * 1000 : d);

// fire(event, payload) is called at most once per event per check, with every
// worker it concerns, so a power cut that drops ten miners is one message.
// quiet(name): 'hold' while miner-care.js looks after that worker, 'told' once it has said so itself.
function createWorkerAlerts({ fire, now = Date.now, env = process.env, quiet = () => null } = {}) {
  // After the API starts, learn the workers quietly: an update restarts the
  // engine and the API together, and the miners reconnecting is not news.
  const GRACE_MS        = sec(env.WEBHOOK_GRACE_SEC, 180e3);
  // A worker counts as offline after this long without a share, or 5x its
  // expected time between shares if that is longer (a lottery miner at
  // difficulty 1 can go hours between shares), capped at the max.
  const OFFLINE_MIN_MS  = sec(env.WEBHOOK_OFFLINE_MIN_SEC, 600e3);
  const OFFLINE_MAX_MS  = Math.max(OFFLINE_MIN_MS, sec(env.WEBHOOK_OFFLINE_MAX_SEC, 86400e3));
  // A new worker's best share climbs fast at first: no best-share alerts in
  // its first hour, then at most one per worker per 10 minutes.
  const NEW_QUIET_MS    = sec(env.WEBHOOK_NEW_WORKER_QUIET_SEC, 3600e3);
  const BEST_COOLDOWN_MS = sec(env.WEBHOOK_BEST_COOLDOWN_SEC, 600e3);

  const started = now();
  const seen = new Map();   // name → { offline, lastSeen, best, firstSeen, established, lastBestAlert }

  const offlineAfter = w => {
    const hr = Number(w.hashrate1h) || Number(w.hashrate5m) || 0;
    const diff = Math.max(1, Number(w.diff) || 1);
    const expected = hr > 0 ? (diff * 4294967296 / hr) * 1000 : 0;
    return Math.min(OFFLINE_MAX_MS, Math.max(OFFLINE_MIN_MS, 5 * expected));
  };
  // name: what people call the worker ("rig1"); worker: ckpool's full name.
  const summary = (w, t) => ({ name: shortWorker(w.name), worker: clean(w.name, 200),
                               hashrate: Number(w.hashrate5m || w.hashrate) || 0,
                               lastSeen: Number(w.lastSeen) || 0, sinceMs: Math.max(0, t - (Number(w.lastSeen) || 0)) });

  return function check(workers) {
    const t = now();
    const warm = t - started >= GRACE_MS;
    const online = [], offline = [], best = [];
    const list = Object.values(workers || {}).filter(w => w && w.name);
    for (const w of list) {
      const lastSeen = Number(w.lastSeen) || 0;
      const age = t - lastSeen;
      const bestever = Number(w.bestever) || 0;
      let s = seen.get(w.name);
      if (!s) {
        const isOff = !lastSeen || age >= offlineAfter(w);
        s = { offline: isOff, lastSeen, best: bestever, firstSeen: t, established: !warm, lastBestAlert: 0 };
        seen.set(w.name, s);
        if (warm && !isOff) online.push({ ...summary(w, t), isNew: true });
        continue;
      }
      const q = quiet(w.name);
      if (!s.offline && age >= offlineAfter(w)) {
        s.offline = true;
        s.held = q === 'hold';                  // it is being started again: that is the news, if it helps
        if (warm && !q) offline.push(summary(w, t));
      } else if (s.offline && lastSeen > s.lastSeen && age < offlineAfter(w)) {
        s.offline = false;                      // a share since it went quiet
        if (warm && !s.held && q !== 'hold') online.push({ ...summary(w, t), isNew: false });
        s.held = false;
      } else if (s.offline && s.held && q !== 'hold') {
        s.held = false;                         // it could not be helped
        if (warm && q !== 'told') offline.push(summary(w, t));
      }
      s.lastSeen = Math.max(s.lastSeen, lastSeen);
      if (bestever > s.best) {
        const settled = s.established || t - s.firstSeen >= NEW_QUIET_MS;
        if (!warm || !settled || s.best <= 0) {
          s.best = bestever;                    // still learning: move the baseline quietly
        } else if (t - s.lastBestAlert >= BEST_COOLDOWN_MS) {
          best.push({ ...summary(w, t), best: bestever, previous: s.best });
          s.best = bestever;
          s.lastBestAlert = t;
        }                                       // in the cooldown: the next alert reports the whole climb
      }
    }
    for (const name of [...seen.keys()]) if (!workers || !workers[name]) seen.delete(name);
    const send = (event, ws) => {
      if (!ws.length) return;
      const payload = { workers: ws };
      if (ws.length === 1) payload.worker = ws[0].worker;
      Promise.resolve().then(() => fire(event, payload)).catch(() => {});
    };
    send('worker_offline', offline);
    send('worker_online', online);
    send('best_share', best);
    return { online, offline, best };
  };
}

module.exports = { EVENTS, wants, kindOf, describe, buildRequest, deliver, createWorkerAlerts, shortWorker, fmtDiff };
