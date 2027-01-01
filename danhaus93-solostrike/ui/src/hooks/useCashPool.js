// LoneStrike Cash's own pool settings: the difficulty range its V1 pool hands out, and its Stratum V2 pool (payout address,
// share rate, extranonce2 size, idle-worker timeout) with the SV2 log for support. Settings → Pool shows them, and the
// BareBones theme, which has them right on the page (3.9.71). The API relays them to Cash's engine (server.js /api/cash/*).
import { useCallback, useEffect, useRef, useState } from 'react';
import { said } from '../words.js';
import { isValidBchAddress } from '../utils.js';
import { fileDay } from '../download.js';

const NO_ENGINE = "Cash's engine is not answering. Try again in a minute.";
const send = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// The same place to be paid at, with "bitcoincash:" before it or not. null and '' are none
const plain = (a) => String(a || '').trim().toLowerCase().replace(/^(?:bitcoincash|bchtest|bchreg):/, '');
export const twoAddresses = (a, b) => !!plain(a) && !!plain(b) && plain(a) !== plain(b);
export const shortAddress = (a) => { const s = String(a || '').replace(/^bitcoincash:/i, ''); return s.length > 18 ? `${s.slice(0, 8)}…${s.slice(-6)}` : s; };

// main: where its V1 pool pays (Settings → Main, and what the Stratum card shows). One address for both since 3.9.74
export function useCashPool(tt, main = '') {
  const [diff, setDiff] = useState({ min: '', start: '', max: '' });
  const [diffMsg, setDiffMsg] = useState(null);      // { ok, text }
  const [diffBusy, setDiffBusy] = useState(false);
  const [sv2, setSv2] = useState(null);              // the engine's GET /api/sv2
  const [sv2Down, setSv2Down] = useState(false);
  const [form, setForm] = useState({ address: '', spm: '', xn: '', ttl: '' });
  const [sv2Msg, setSv2Msg] = useState(null);
  const [sv2Busy, setSv2Busy] = useState(false);
  const [logMsg, setLogMsg] = useState(null);
  const touched = useRef({});                        // fields the user has typed in

  const loadDiff = useCallback(async () => {
    try {
      const r = await fetch('/api/cash/diff');
      const j = await r.json();
      if (r.ok) setDiff({ min: String(j.min ?? ''), start: String(j.start ?? ''), max: String(j.max ?? 0) });
    } catch (e) { /* keep what is shown */ }
  }, []);
  const loadSv2 = useCallback(async () => {
    try {
      const r = await fetch('/api/cash/sv2');
      if (!r.ok) { setSv2Down(true); return; }
      const j = await r.json();
      setSv2(j); setSv2Down(false);
      setForm((f) => ({
        address: touched.current.address ? f.address : (j.address || ''),
        spm: touched.current.spm ? f.spm : String(j.savedSpm || ''),
        xn: touched.current.xn ? f.xn : String(j.savedXn || ''),
        ttl: touched.current.ttl ? f.ttl : String(j.workerTtlMin || ''),
      }));
    } catch (e) { setSv2Down(true); }
  }, []);
  useEffect(() => {
    loadDiff(); loadSv2();
    const id = setInterval(loadSv2, 15000);
    return () => clearInterval(id);
  }, [loadDiff, loadSv2]);

  const saveDiff = async () => {
    setDiffBusy(true); setDiffMsg(null);
    try {
      const r = await send('/api/cash/diff', { min: diff.min, start: diff.start, max: diff.max === '' ? 0 : diff.max });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(said(j.error) || tt('Could not save'));
      setDiff({ min: String(j.min), start: String(j.start), max: String(j.max) });
      setDiffMsg({ ok: true, text: tt('Saved. The pool restarts with it (about 5 seconds); miners reconnect on their own.') });
    } catch (e) { setDiffMsg({ ok: false, text: e.message }); }
    finally { setDiffBusy(false); }
  };

  const saveSv2 = async () => {
    const address = form.address.trim();
    if (address && !isValidBchAddress(address)) { setSv2Msg({ ok: false, text: tt('Invalid BCH address') }); return; }
    setSv2Busy(true); setSv2Msg(null);
    try {
      // (everywhere: this page says it when the two are different, and that saving makes them one)
      const was = sv2 || {}, r = await send('/api/cash/sv2', { address, sharesPerMinute: form.spm, extranonce2Bytes: form.xn, workerTtlMin: form.ttl, everywhere: true });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.ok === false) throw new Error(j.error === 'engine-unreachable' ? tt(NO_ENGINE) : (said(j.error) || tt('Could not save')));
      touched.current = {};
      // its pool takes what is saved by itself (1.5.57): until then another address counted only after the app was restarted
      const again = twoAddresses(was.address, address) || (Number(form.spm) > 0 && Number(form.spm) !== Number(was.savedSpm)) || (Number(form.xn) > 0 && Number(form.xn) !== Number(was.savedXn));
      setSv2Msg({ ok: true, text: !j.enabled ? tt('SV2 is off. Its pool stops within seconds.') : !was.enabled ? tt('SV2 is on. Its port answers in about 10 seconds.')
        : again ? tt('Saved. The SV2 pool starts again with it within 15 seconds; your miners reconnect on their own.') : tt('Saved') });
      loadSv2();
    } catch (e) { setSv2Msg({ ok: false, text: e.message }); }
    finally { setSv2Busy(false); }
  };

  // The log comes through the API, which needs this browser's key, so it is
  // fetched and handed over as a file rather than linked
  const downloadLog = async (raw) => {
    setLogMsg(null);
    try {
      const r = await fetch('/api/cash/sv2/log?tail=4000' + (raw ? '&raw=1' : ''));
      if (!r.ok) throw new Error(r.status === 502 ? tt(NO_ENGINE) : 'HTTP ' + r.status);
      const text = await r.text();
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'lonestrike-cash-sv2' + (raw ? '-raw' : '') + '-' + fileDay() + '.log';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { setLogMsg(e.message); }
  };

  const on = !!sv2?.enabled;
  // what is saved, and the pool has not read yet: it does that when it starts
  const pending = [];
  if (sv2?.activeSpm && sv2?.savedSpm && sv2.activeSpm !== sv2.savedSpm) pending.push(tt('Shares per minute') + `: ${tt('saved')} ${sv2.savedSpm}, ${tt('running')} ${sv2.activeSpm}.`);
  if (sv2?.activeXn && sv2?.savedXn && sv2.activeXn !== sv2.savedXn) pending.push(tt('Extranonce2 bytes') + `: ${tt('saved')} ${sv2.savedXn}, ${tt('running')} ${sv2.activeXn}.`);

  return {
    diff, setDiff, diffMsg, diffBusy, saveDiff,
    sv2, on, down: sv2Down, noEngine: tt(NO_ENGINE), form, setField: (k) => (e) => { touched.current[k] = true; setForm({ ...form, [k]: e.target.value }); },
    sv2Msg, sv2Busy, saveSv2, pending, logMsg, downloadLog, other: sv2 && twoAddresses(main, sv2.address) ? shortAddress(main) : '',
    url: (host, port) => (on ? `stratum2+tcp://${host}:${port}${sv2.authorityPub ? '/' + sv2.authorityPub : ''}` : ''),
  };
}
