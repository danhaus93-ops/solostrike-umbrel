'use strict';
// The reports people send from Settings, Help (3.9.64): what goes into one, how many, and which have been sent. The facts
// are the ones shown on the page (problem-report.js); how a report travels is in report-mail.js.
//
// Once an update fixes what somebody reported, its number goes into FIXED with the version that did, and the page of
// whoever sent it says so. Nothing has to be fetched for that: it comes with the update itself.
const { newId } = require('./report-mail');

const FIXED = {
  // 'ABC234': { btc: '3.9.65', bch: '1.5.47' },
  R5Z5M8: { btc: '3.9.65', bch: '1.5.47' },      // an S19 XP was a BitAxe Hex
  FSJUY5: { btc: '3.9.75', bch: '1.5.58' },      // "Where do i find the Pools certificate?": the Stratum card says that there is none
};
const HOUR = 36e5, IN_AN_HOUR = 6, IN_A_DAY = 20, REMEMBERED = 20;
// 3.9.66, Gavin: "Does the fixed notifications eventually disappear?" Yes: this long after the update that fixed it came here, and
// one that never was fixed this long after it was sent
const FIXED_FOR = 30 * 24 * HOUR, OPEN_FOR = 90 * 24 * HOUR;
const PICTURES = 2, PICTURE = 230 * 1024;

const line = (v, most) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, most) : '');
// a picture as the page made it: a JPEG, no larger than it may be. Anything else is none
function picture(v) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(typeof v === 'string' && v.length < PICTURE * 1.4 ? v : ''), b = m && Buffer.from(m[1], 'base64');
  return b && b.length > 100 && b.length <= PICTURE && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? { type: 'image/jpeg', data: m[1] } : null;
}

// saved: the list as it was kept. save(list): keep it. deliver(report): resolves to { ok, took, why }. app: { coin, name, version }
function createReports({ saved = null, save = () => {}, deliver, app, now = Date.now, fixed = FIXED }) {
  const sent = (Array.isArray(saved) ? saved : []).filter((r) => r && typeof r.id === 'string' && Number.isFinite(r.at)).slice(-REMEMBERED), lately = sent.map((r) => r.at);
  let busy = false;
  const fixOf = (r) => (fixed[r.id] && fixed[r.id][app.coin]) || null;
  function tidy() {
    const t = now(), before = sent.length; let changed = false;
    for (const r of sent) if (fixOf(r) && !Number.isFinite(r.fixedAt)) { r.fixedAt = t; changed = true; }
    for (let i = sent.length - 1; i >= 0; i--) if (fixOf(sent[i]) ? t - sent[i].fixedAt > FIXED_FOR : t - sent[i].at > OPEN_FOR) sent.splice(i, 1);
    if (changed || sent.length !== before) Promise.resolve(save(sent.slice())).catch(() => { /* next time */ });
  }
  const list = () => { tidy(); return sent.slice().reverse().map((r) => ({ id: r.id, at: r.at, title: r.title, fixed: fixOf(r) })); };

  // Resolves to { ok, id } or { ok: false, error }: 'empty', 'too-many', 'busy', 'not-sent'
  async function send({ said, who, parts = [], pictures = [], crash = false } = {}) {
    const text = line(said, 2000), t = now(); if (text.length < 5) return { ok: false, error: 'empty' };
    const within = (ms) => lately.filter((x) => t - x < ms && x <= t).length;
    if (within(HOUR) >= IN_AN_HOUR || within(24 * HOUR) >= IN_A_DAY) return { ok: false, error: 'too-many' };
    if (busy) return { ok: false, error: 'busy' };
    busy = true;
    try {
      const r = { v: 1, id: newId(), at: t, coin: app.coin, app: `${app.name} ${app.version}`, said: text, who: line(who, 80), crash: !!crash, parts, pictures: (Array.isArray(pictures) ? pictures : []).slice(0, PICTURES).map(picture).filter(Boolean) };
      const got = await deliver(r);
      if (!got.ok) { console.warn(`[report] could not be sent: ${(got.why || []).slice(0, 4).join('; ') || 'nobody took it'}`); return { ok: false, error: 'not-sent' }; }
      lately.push(t); sent.push({ id: r.id, at: t, title: text.split('\n')[0].slice(0, 90) }); while (sent.length > REMEMBERED) sent.shift();
      console.log(`[report] ${r.id} sent, ${got.took} of ${got.asked} relays have it`);
      await save(sent.slice());
      return { ok: true, id: r.id };
    } finally { busy = false; }
  }
  return { list, send };
}

module.exports = { createReports, picture, FIXED, PICTURES, PICTURE };
