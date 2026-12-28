// Luckiest Striker (3.9.51): the race on Pulse that starts over every Monday. A pool's luck is its best
// share against the work it did, so the smallest miner has the chance the largest has. Both numbers stand there (3.9.56).
// Gavin, with 524 M against the leader's 373 M: "should I not have the crown? My share diff was higher!" And two are no
// race yet, so nobody wears it before the third is in.
import React, { useEffect, useRef, useState } from 'react';
import { Card, useBox, useTick } from './kit.jsx';
import { calm } from '../steam/calm.js';
import { fmtDiff, fmtHr } from './num.js';
import { fmtLuck, handle, left, race } from '../../race.js';
import { trophyArt, trophyPicture } from '../../trophy-art.js';
import { FlagNode } from '../../RosterFlagPicker.jsx';
import { normalizeCode } from '../../rosterFlags.js';
import ThemeCoin from '../ThemeCoin.jsx';
import FitLine from '../FitLine.jsx';
import '../../styles/race.css';

export function Crown({ size = 40, style }) {
  const a = trophyArt('crown-alone'), [url, set] = useState(a.glass ? null : a.url);
  useEffect(() => { let on = true; trophyPicture('crown-alone').then((p) => { if (on && p) set(p.url); }); return () => { on = false; }; }, []);
  return url ? <img className="rc-crown" src={url} alt="" draggable={false} width={size} height={size * a.h / a.w} style={style}/> : null;
}
const Flag = ({ rf, size = 13 }) => { const c = rf ? normalizeCode(rf) : null; return c && c !== 'auto' ? <FlagNode code={c} size={size}/> : null; };

const TOP = 80, ROW = 45;
export default function RaceCard({ networkStats: ns, mine, ownTheme, onJoinPulse = null, tt = (x) => x }) {
  const now = useTick(30000), R = race(ns, mine, ownTheme), [box, , h] = useBox(), on = !!(ns && ns.enabled), [joining, setJoining] = useState(false);
  // whose luck went up since the last look
  const was = useRef(null), [hit, setHit] = useState({}), luck = R.list.map((r) => `${r.key}:${r.luck}`).join();
  useEffect(() => {
    const cur = Object.fromEntries(R.list.map((r) => [r.key, r.luck])), old = was.current; was.current = cur; if (!old || calm()) return undefined;
    const up = R.list.filter((r) => old[r.key] > 0 && r.luck > old[r.key] * 1.02); if (!up.length) return undefined;
    setHit(Object.fromEntries(up.map((r) => [r.key, r.best]))); const t = setTimeout(() => setHit({}), 2600); return () => clearTimeout(t);
  }, [luck]);
  const title = tt('Luckiest Striker'), ends = R.ends ? <span className="lc-hr" style={{ color: 'var(--text-2)' }}>{tt('ends in {t}').replace('{t}', left(R.ends, now))}</span> : null;
  const what = tt('Luck is your best share compared to the work you did this week. 1× is what to expect, so everyone has the same chance.');
  const due = (r) => tt('expected {d}').replace('{d}', fmtDiff(Number((r.best / r.luck).toPrecision(3))));      // what its work lets expect: best divided by it is the luck
  const lastWeek = R.last && (
    <div className="rc-last" data-race-last={R.last.winner.id}>
      <Crown size={34}/><span>{tt('Last week')}</span><FitLine as="b" least={0.66} beside={`${R.last.winner.rf || ''}${R.last.winner.luck}`}>{R.last.winner.id === 'you' ? tt('YOU') : R.last.winner.alias || handle(R.last.winner.id)}</FitLine><Flag rf={R.last.winner.rf}/><i>{fmtLuck(R.last.winner.luck)}</i>
    </div>
  );
  if (!on) return (
    <Card id="luckrace" title={title} right={ends}>
      <div className="rc-alone lc-grow">
        <Crown size={96}/>
        {R.own ? <><b className="rc-mine" data-race-own={R.own.luck}>{fmtLuck(R.own.luck)}</b><span>{tt('your luck this week')}</span></> : <span>{tt('Your luck shows here after your first shares of the week.')}</span>}
        <p>{tt('Every Monday a new race starts on Pulse. Join it, and see who is the luckiest.')}</p>
        {onJoinPulse && <button type="button" className="ls-btn main" data-race-join="" disabled={joining} onClick={async (e) => { e.stopPropagation(); setJoining(true); try { await onJoinPulse(); } catch (_) { setJoining(false); } }}>{tt('Join Pulse')}</button>}
      </div>
      <div className="lc-note t2">{what}</div>
    </Card>
  );
  // as many as there is room for, and yourself among them
  const fit = Math.max(1, Math.floor((h - (R.racing ? TOP : ROW)) / ROW) + 1), at = R.list.findIndex((r) => r.own); let rows = R.list.slice(0, fit).map((r, i) => ({ ...r, no: i + 1 }));
  if (at >= fit) rows = [...rows.slice(0, fit - 1), { ...R.list[at], no: at + 1 }];
  const most = Math.max(1, R.list.length ? R.list[0].luck : 1), first = R.racing ? TOP : ROW;
  return (
    <Card id="luckrace" title={title} right={ends}>
      <div className="lc-grow rc-box" ref={box} style={{ overflow: 'hidden' }}>
        {h > 40 && rows.length > 0 && <div className="rc-list" style={{ height: first + (rows.length - 1) * ROW }}>
          {[...rows].sort((a, b) => (a.key < b.key ? -1 : 1)).map((r) => { const i = rows.findIndex((x) => x.key === r.key); return (
            <div key={r.key} className={`rc${i || !R.racing ? '' : ' one'}${r.own ? ' me' : ''}${hit[r.key] ? ' go' : ''}`} data-race={r.no} data-key={r.key} style={{ transform: `translateY(${i ? first + (i - 1) * ROW : 0}px)` }}>
              <span className="rc-no">{r.no}</span>
              <span className="rc-coin"><ThemeCoin art={r.coin} size={i || !R.racing ? 34 : 50}/>{!i && R.racing && <Crown size={48}/>}</span>
              <span className="rc-who"><span className="rc-nm"><FitLine as="b" beside={r.rf || ''}>{r.own ? tt('YOU') : r.name}</FitLine><Flag rf={r.rf}/></span><FitLine as="small" least={0.8} or={[`★ ${fmtDiff(r.best)} · ${due(r)}`]} style={{ fontSize: '.56rem' }}>{`${fmtHr(r.hashrate)} · ${tt('best share')} ${fmtDiff(r.best)} · ${due(r)}`}</FitLine></span>
              <span className="rc-x">{fmtLuck(r.luck)}</span>
              {hit[r.key] && <em aria-hidden="true">{fmtDiff(hit[r.key])}</em>}
              <i className="rc-bar" style={{ width: `${Math.min(100, (100 * r.luck) / most).toFixed(1)}%` }}/>
            </div>
          ); })}
        </div>}
        {!rows.length && <div className="rc-alone"><Crown size={84}/>{R.own && <><b className="rc-mine">{fmtLuck(R.own.luck)}</b><span>{tt('your luck this week')}</span></>}<p>{tt('Nobody is in the race yet.')}</p></div>}
      </div>
      {!R.racing && <div className="lc-note rc-few" data-race-few={R.list.length}>{tt('It takes three pools to race. The others join as they update.')}</div>}
      {R.racing && !R.inIt && R.own && <div className="lc-note rc-few" data-race-out="">{tt('Your luck: {x}. Mine at least half of the week to be in the race.').replace('{x}', fmtLuck(R.own.luck))}</div>}
      {lastWeek}
      <div className="lc-note t2">{what}</div>
    </Card>
  );
}
