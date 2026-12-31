// "Report a problem" (3.9.64): what this page says of itself, a picture made small enough to travel, and the text of a
// report for a chat, for when it can't be sent.
// The pool's part, and the taking out of names and addresses, is the server's (api/src/problem-report.js). All of it is in
// English, whatever language the dashboard is in: it is written for those who look for the mistake.
const CHAT = 1950;                                      // a message on Discord holds 2,000 characters
const POINTS = 1.9e6, LETTERS = 270000;                 // of a picture: about 200 kB, and a whole phone screen can still be read

// What the browser and the screen are. debug: window._ssDebug, where the page notes its errors
export function pageFacts(win, { theme, lang, layout, version, now = Date.now() } = {}) {
  const nav = win.navigator || {}, loc = win.location || {}, host = String(loc.hostname || ''), debug = win._ssDebug || {}, mm = (q) => { try { return !!win.matchMedia(q).matches; } catch (e) { return false; } };
  const errors = [
    ...(debug.errors || []).map((e) => ({ at: e.ts, text: e.msg, where: [e.src && String(e.src).split('/').pop(), e.lineno > 0 && `${e.lineno}:${e.colno}`].filter(Boolean).join(' ') })),
    ...(debug.rejections || []).map((e) => ({ at: e.ts, text: String(e.reason || '').split('\n')[0], where: 'promise' })),
  ].filter((e) => e.text && now - e.at < 864e5).sort((a, b) => a.at - b.at).slice(-8);
  return {
    browser: String(nav.userAgent || '').replace(/Mozilla\/5\.0 |AppleWebKit\/[\d.]+ |\(KHTML, like Gecko\) | like Mac OS X/g, ''),
    width: win.innerWidth, height: win.innerHeight, ratio: win.devicePixelRatio,
    shown: nav.standalone || mm('(display-mode: standalone)') ? 'from the Home Screen' : 'in the browser',
    opened: `opened at ${/^\d+(\.\d+){3}$/.test(host) || host.includes(':') ? 'an IP address' : /\.local$/.test(host) ? 'a .local name' : 'a name'}, ${String(loc.protocol || '').replace(':', '')}`,
    theme, lang, layout, version, errors,
  };
}
// When the pool does not answer: only what can hold nothing private
export const pageOnly = (page, app) => [{ id: 'app', title: 'App', lines: [app, "the pool's server did not answer"] }, { id: 'page', title: 'This page', lines: [page.browser, `${page.width}×${page.height} · ${page.shown} · theme ${page.theme} · language ${page.lang}`] }];

export const PAGE_GONE = 'The page could not be drawn';      // what a report says when somebody only taps the button there

export const factsText = (parts) => (parts || []).map((p) => `${p.title}\n${p.lines.map((l) => `- ${l}`).join('\n')}`).join('\n\n');

// The longest report that fits: the oldest warnings go first, then miners from the end of the list, then the rest
function fitted(parts, fits) {
  let p = (parts || []).map((x) => ({ ...x, lines: [...x.lines] }));
  const drop = (id, least, from) => { const x = p.find((y) => y.id === id); if (!x || x.lines.length <= least) return false; if (from === 'first') x.lines.shift(); else x.lines.pop(); if (!x.lines.length) p = p.filter((y) => y !== x); return true; };
  const next = () => drop('remarks', 4, 'first') || drop('miners', 6) || drop('remarks', 0, 'first') || drop('errors', 1, 'first') || drop('miners', 1) || drop('settings', 0) || drop('errors', 0) || drop('miners', 0) || drop('page', 0) || drop('app', 0);
  while (!fits(p) && next()); return p;
}
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
// For a chat: whole, or as much as one message holds
export function chatText(app, said, parts, most = CHAT) {
  const text = cut(String(said).trim(), most - 400), whole = (p) => `${app}: ${text}${p.length ? `\n\n— from the app —\n${factsText(p)}` : ''}`;
  return whole(fitted(parts, (p) => whole(p).length <= most));
}

const load = (file) => new Promise((done, no) => { const url = URL.createObjectURL(file), img = new Image(); img.onload = () => { done(img); setTimeout(() => URL.revokeObjectURL(url), 1000); }; img.onerror = () => { URL.revokeObjectURL(url); no(new Error('unreadable')); }; img.src = url; });
// how large it is drawn: by its area, so a long screenshot stays as readable as a short one
export const sizeOf = (w, h, k = 1) => { const f = Math.min(1, Math.sqrt(POINTS / (w * h))) * k; return [Math.max(1, Math.round(w * f)), Math.max(1, Math.round(h * f))]; };
// A picture from the phone or computer as a JPEG, drawn anew: what a phone writes into a photo, like where it was taken, stays behind
export async function smallPicture(file) {
  const img = await load(file), w = img.naturalWidth, h = img.naturalHeight; if (!w || !h) throw new Error('empty');
  for (const [k, q] of [[1, 0.8], [1, 0.65], [1, 0.5], [0.75, 0.5], [0.55, 0.45], [0.4, 0.4]]) {
    const c = document.createElement('canvas'), x = c.getContext('2d'); [c.width, c.height] = sizeOf(w, h, k); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
    const u = c.toDataURL('image/jpeg', q); if (u.startsWith('data:image/jpeg') && u.length <= LETTERS) return u;
  }
  throw new Error('too large');
}
