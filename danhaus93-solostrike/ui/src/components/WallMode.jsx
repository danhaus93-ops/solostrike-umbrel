// Wall mode (3.9.51): an old tablet, or a TV, as the pool's own screen. One big picture after the other, by
// itself, in the look the dashboard wears; dark at night. What there is to show is wall.js's. Gavin, having
// seen nine ideas: "probably all of them."
//
// While it is on, App draws nothing else: the cards rest, which is what keeps an old tablet cool. Closing it
// loads the page again.
import { troubleSays } from '../trouble.js';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { figure } from './looks/figure.js';
import { fmtDiff, fmtFiat, fmtHr, fmtNum, ltr, priceIn } from './cards/num.js';
import { smallPct, usualHr } from './cards/stats.js';
import { useBox, useTick } from './cards/kit.jsx';
import MinerArt from './MinerArt.jsx';
import ThemeCoin from './ThemeCoin.jsx';
import FitLine from './FitLine.jsx';
import { Crown } from './cards/RaceCard.jsx';
import { Cup, Shade } from './cards/TrophyCard.jsx';
import { FlagNode } from '../RosterFlagPicker.jsx';
import { normalizeCode } from '../rosterFlags.js';
import { fmtLuck, poolName, race } from '../race.js';
import { shelf } from '../trophies.js';
import { COINS } from '../themeCoins.js';
import { APP_NAME, COIN, IS_CASH, TICKER } from '../coin.js';
import { clockTime, fullDate, when } from '../words.js';
import { Hushed } from './Sounds.jsx';
import { fmtAgoShort } from '../utils.js';
import { dayLine, isNight, lastBlock, linePath, loadWall, newerPage, saveWall, scenes, step, strikeAt } from '../wall.js';
import { calm } from './steam/calm.js';
import { drawnOnce } from '../wall-map.js';
import { crowds } from '../pool-places.js';
import { heat } from '../heat.js';
import { OffWord } from './MinerCare.jsx';
import '../styles/wall.css';
import useEscape from '../hooks/useEscape.js';

const PER = 6, PARTY = 10 * 60e3;
const Facts = ({ items }) => <div className="wl-facts">{items.filter(Boolean).map(([big, small, k]) => <span key={k || small}><b className="wl-cut">{big}</b><small>{small}</small></span>)}</div>;
// the picture's number, as large as it can be: some looks' letters are wide, some screens narrow
function Big({ n, unit }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const e = ref.current, fit = () => { e.style.removeProperty('--fit'); const k = e.parentElement.clientWidth / Math.max(1, e.offsetWidth); if (k < 1) e.style.setProperty('--fit', (k * 0.985).toFixed(3)); };
    fit(); window.addEventListener('resize', fit); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (ref.current) fit(); }); return () => window.removeEventListener('resize', fit);
  }, [String(n).length, unit]);
  return <div className="wl-big" ref={ref}><b>{n}</b>{unit && <i>{unit}</i>}</div>;
}

function Power({ s, best, on, all, since, tt }) {
  const hr = (s.hashrate && s.hashrate.current) || 0, f = figure(hr), now = useTick(60000), v = useMemo(() => dayLine(s.hashrate && s.hashrate.history, 144, now, usualHr(s.hashrate && s.hashrate.week)), [now, s.hashrate && s.hashrate.history && s.hashrate.history.length]), d = linePath(v, 1000, 200);
  return (<>
    {v.length > 0 && <svg className="wl-line" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="wlg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--amber)" stopOpacity=".42"/><stop offset="1" stopColor="var(--amber)" stopOpacity="0"/></linearGradient></defs>
      {v[0] != null && v.every((k) => k != null) && <path d={`${d}L1000 200L0 200Z`} fill="url(#wlg)"/>}
      <path d={d} fill="none" stroke="var(--amber)" strokeWidth="2.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>
    </svg>}
    <h2>{tt('Firepower')}</h2>
    <Big n={f.text} unit={f.unit}/>
    <Facts items={[best > 0 && [fmtDiff(best), tt('best share')], [tt('{n} of {m}').replace('{n}', on).replace('{m}', all), tt('miners on')], since && [since, tt('since the last block')]]}/>
  </>);
}
function Strike({ best, need, by, nameOf, coin, tt }) {
  const x = strikeAt(best, need), [at, go] = useState(calm() ? x : 0); useEffect(() => { const t = setTimeout(() => go(x), 250); return () => clearTimeout(t); }, [x]);
  const who = by && by.name ? nameOf(by.name) : '', day = by && by.at ? when(by.at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '', far = need / Math.max(1, best);
  return (<>
    <h2>{tt('Closest strike')}</h2>
    <Big n={fmtDiff(best).replace(/ \S+$/, '')} unit={(fmtDiff(best).match(/ (\S+)$/) || [])[1]}/>
    <p><b>{best >= need ? tt('enough for a block') : tt('{p} of a block').replace('{p}', smallPct((100 * best) / need))}</b>{(who || day) && <span>{who && <bdi>{who}</bdi>}{who && day && ' · '}{day && <bdi>{day}</bdi>}</span>}</p>
    <div className="wl-rule"><i style={{ width: `${(100 * at).toFixed(2)}%` }}><em><img src={coin} alt="" draggable={false}/></em></i></div>
    <div className="wl-ends"><span>{tt('first share')}</span>{best < need && <b>{tt('{n}× to go').replace('{n}×', ltr(`${far >= 10 ? fmtNum(far) : far.toFixed(1)}×`))}</b>}<span>{tt('one block')}, {ltr(fmtDiff(need))}</span></div>
  </>);
}
function Crew({ list, page, care, nameOf, tempFor, tt }) {
  const part = list.slice(page * PER, (page + 1) * PER);
  return (<>
    <h2>{tt('The Crew')}{list.length > PER && <small>{page + 1} / {Math.min(3, Math.ceil(list.length / PER))}</small>}</h2>
    <div className={`wl-crew n${part.length}`}>
      {part.map((w) => { const off = w.status === 'offline', t = w.live && Number(w.live.tempC); return (
        <div key={w.name} className={off ? 'off' : ''} data-wall-miner={nameOf(w.name)}>
          <span className="art"><MinerArt w={w} size={200}/></span>
          {off ? <FitLine as="b" least={0.5} beside={((care && care.doing && care.doing[w.name]) || {}).phase}><OffWord care={care} name={w.name} tt={tt}/></FitLine> : <b>{fmtHr(w.hashrate)}</b>}
          <small className="wl-cut">{nameOf(w.name)}{t > 0 && !off && <> · <u style={{ color: heat(t, tempFor(w.name)) }}>{Math.round(t)}°</u></>}</small>
        </div>
      ); })}
    </div>
  </>);
}
function Pulse({ ns, R, loadMap, tt }) {
  const peers = ns.peers.filter((p) => p && !p.filtered), [box, W] = useBox(), [map, set] = useState(null), lead = R.list[0], total = peers.reduce((n, p) => n + (p.hashrate || 0), 0);
  useEffect(() => { let on = true; drawnOnce(loadMap).then((url) => { if (on) set(url); }); return () => { on = false; }; }, []);
  // every pool's light (3.9.54), smaller when there are many. They used to be those of the pools that tell their place
  const px = W > 0 ? Math.max(4, Math.max(8, W * 0.0192) * Math.min(1, Math.sqrt(18 / Math.max(1, peers.length)))) : 0, who = peers.map((p) => `${p.pubkey}:${p.loc || ''}`).join();
  // and those that would lie on one another are one, with their number: its letters (wall.css: 2.5 --u), as a part of the map
  const letters = () => { const w = window.innerWidth, h = window.innerHeight; return (2.5 * (h > w ? Math.min(w * 0.0172, h * 0.0104) : Math.min(w * 0.01, h * 0.0162))) / W; };
  const all = useMemo(() => (px ? crowds(peers, { size: peers.length > 24 ? 0.03 : (px * 1.2) / W, flat: 2.5, top: 84, bottom: -60, word: [letters() * 1.55, letters()] }) : []), [who, px]);
  return (<>
    <div className="wl-map" ref={box} data-wall-pools={all.reduce((n, p) => n + p.n, 0)}>{map && <img src={map} alt="" draggable={false}/>}{all.map((p, i) => <React.Fragment key={p.key}><u className={p.own ? 'me' : p.told ? '' : 'some'} data-n={p.n > 1 ? p.n : undefined} style={{ left: `${(p.x * 100).toFixed(2)}%`, top: `${(p.y * 100).toFixed(2)}%`, '--px': `${(px * (p.n > 1 ? 1.22 : 1)).toFixed(1)}px`, animationDelay: `${(i * 0.37) % 3}s` }}/>{p.n > 1 && <s dir="ltr" data-side={p.side} className={p.own ? 'me' : ''} style={{ left: `${(p.x * 100).toFixed(2)}%`, top: `${(p.y * 100).toFixed(2)}%`, '--px': `${px.toFixed(1)}px` }}>×{p.n}</s>}</React.Fragment>)}</div>
    <h2>Pulse</h2>
    <Facts items={[[fmtNum(peers.length), tt(peers.length === 1 ? 'solo pool' : 'solo pools')], [fmtHr(total), tt('together')], lead && [lead.own ? tt('YOU') : lead.name, tt('luckiest this week')]]}/>
  </>);
}
const Flag = ({ rf }) => { const c = rf ? normalizeCode(rf) : null; return c && c !== 'auto' ? <span className="wl-flag"><FlagNode code={c} size={26}/></span> : null; };
// a name in smaller letters where it has less room, down to 0.6; what is longer still ends in dots. A name the network
// gives ends in what tells it from the others (3.9.52: "striker-…" on a phone held upright), and the app's own stood as
// "LONESTRIKE CAS" beside a clock on two lines on Gavin's phone, in Greenback's wide letters (3.9.53)
const Name = (p) => <FitLine as="b" className="wl-cut" least={0.6} {...p}/>;
function Race({ R, tt }) {
  const top = R.list.slice(0, 3), me = R.list.findIndex((r) => r.own), rows = me > 2 ? [...top.map((r, i) => ({ ...r, no: i + 1 })), { ...R.list[me], no: me + 1 }] : top.map((r, i) => ({ ...r, no: i + 1 }));
  return (<>
    <h2>{tt('Luckiest Striker')}</h2>
    <div className="wl-race">{rows.map((r) => (
      <div key={r.key} className={`${r.no === 1 ? 'one' : ''}${r.own ? ' me' : ''}`} data-wall-race={r.no}>
        <i>{r.no}</i><span className="c"><ThemeCoin art={r.coin} size={100}/>{r.no === 1 && R.racing && <Crown size={100}/>}</span><Name>{r.own ? tt('YOU') : r.name}</Name><Flag rf={r.rf}/><u>{fmtLuck(r.luck)}</u>
      </div>
    ))}</div>
    <p><span>{tt('Luck is the best share compared to the work.')}</span></p>
  </>);
}
function Trophies({ state, tt }) {
  const list = shelf(state, tt), got = list.filter((x) => x.got), last = [...got].sort((a, b) => (b.at || 0) - (a.at || 0))[0];
  return (<>
    <Shade/>
    <h2>{tt('Trophy room')}<small>{tt('{n} of {m}').replace('{n}', got.length).replace('{m}', list.length)}</small></h2>
    <div className="wl-room">
      <div className="last"><Cup id={last.id} plate={last.plate} label={last.name}/><b>{last.name}{last.n > 1 ? <> {ltr(`×${last.n}`)}</> : null}</b>{last.at && <small>{when(last.at, { month: 'long', day: 'numeric', year: 'numeric' })}</small>}</div>
      <div className="all">{list.map((x) => <span key={x.id}><Cup id={x.id} plate={x.plate} off={!x.got} label={x.name}/></span>)}</div>
    </div>
  </>);
}
function Network({ s, currency, tt }) {
  const n = s.network, b = (s.netBlocks || [])[0], [price, money] = priceIn(s.prices, currency), pays = s.blockReward && s.blockReward.totalBtc;
  return (<>
    <h2>{tt('Bitcoin Network')}</h2>
    <Big n={ltr(fmtNum(n.height))}/>
    <p>{b && <b>{tt('{n} ago').replace('{n}', fmtAgoShort(b.ts || b.timestamp * 1000))}</b>}{b && b.pool && <span>{b.pool}</span>}</p>
    <Facts items={[price > 0 && [fmtFiat(price, money), ltr(`1 ${TICKER}`)], pays > 0 && [ltr(`${pays.toFixed(3)} ${TICKER}`), tt('Block Reward')], [fmtDiff(n.difficulty), tt('network difficulty')]]}/>
  </>);
}
// The rental's card as it is, with its words large enough to read from across the room: laid out for a smaller place,
// a phone's when the screen stands upright, and shown larger
function Rental({ children }) {
  const [ref, w, h] = useBox(), k = Math.max(1, w > h * 1.15 ? Math.min(w / 760, h / 500) : Math.min(w / 400, h / 620));
  return <div className="wl-rental" ref={ref}>{w > 0 && h > 0 && <div style={{ width: w / k, height: h / k, transform: `scale(${k})` }}>{children}</div>}</div>;
}
function Found({ block, tt }) {
  const drops = useMemo(() => Array.from({ length: calm() ? 0 : 22 }, (_, i) => { const r = Math.random; return { left: `${(i * 4.6 + r() * 3).toFixed(1)}%`, animationDelay: `-${(r() * 5).toFixed(2)}s`, animationDuration: `${(3 + r() * 2.5).toFixed(2)}s`, '--r': `${Math.round((r() - 0.5) * 1000)}deg`, '--s': (0.6 + r() * 0.8).toFixed(2) }; }), []);
  return (<>
    <div className="wl-paint" style={{ backgroundImage: `url(${IS_CASH ? '/share/block-cash.webp?v=f7b0aff3' : '/share/block.webp?v=94d38e93'})` }}/>
    <div className="wl-rain" aria-hidden="true">{drops.map((s, i) => <img key={i} src={IS_CASH ? '/cash-bill.png' : COINS.btc.classic[0]} alt="" style={s}/>)}</div>
    <div className="wl-won"><h1>{tt('Block found!')}</h1><p>{block.height && <b>{ltr(`#${fmtNum(block.height)}`)}</b>}{' '}{block.reward > 0 && <span>{ltr(`${(+block.reward).toFixed(3)} ${TICKER}`)}</span>}</p></div>
  </>);
}

// The film that keeps the screen on, wound back before it is over. It must not be set to loop: an iPhone lets its screen
// go dark while such a film plays (WebKit's HTMLMediaElement::shouldDisableSleep)
const wind = (e) => { const v = e.currentTarget; if (!v.ended && !(v.duration - v.currentTime < 3)) return; v.currentTime = 0; if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } };

export default function WallMode({ state, workers = [], nameOf, tempFor, currency, ownTheme, rentalCard = null, loadMap, connected = true, party = false, decor = false, tt, onClose }) {
  const [set] = useState(loadWall), now = useTick(5000), [key, go] = useState(null), [bar, setBar] = useState(true), [paused, setPaused] = useState(false), turned = useRef(0), root = useRef(null), awake = useRef(null);
  const s = state || {}, best = Number(s.bestshare) || 0, need = Number(s.network && s.network.difficulty) || 0;
  const crew = useMemo(() => [...workers].filter((w) => w && w.name).sort((a, b) => (a.status === 'offline') - (b.status === 'offline') || (b.hashrate || 0) - (a.hashrate || 0)), [workers]);
  const list = scenes(s, { rental: !!rentalCard, best, need, crew: crew.length, perPage: PER, now }), cur = list.find((x) => x.key === key) || list[0], block = lastBlock(s.blocks);
  const night = set.night && isNight(new Date(now)), fresh = !!(block && list[0].id === 'block' && now - (block.ts || block.timestamp) < PARTY), hold = paused || party;
  const R = race(s.networkStats, s.weekLuck, ownTheme), at = useRef({}); at.current = { list, key: cur && cur.key };

  // the next picture; at night they change slowly. A block of your own comes at once and stays for ten minutes, or
  // until somebody taps on
  const turn = (by = 1) => { turned.current++; go(step(at.current.list, at.current.key, by)); };
  useEffect(() => { if (fresh) go('block'); }, [fresh, block && block.height]);
  useEffect(() => {
    if (hold || !cur || (fresh && cur.id === 'block')) return undefined;
    const t = setTimeout(() => turn(), set.every * 1000 * (cur.long || 1) * (night ? 4 : 1)); return () => clearTimeout(t);
  }, [cur && cur.key, hold, fresh, night, turned.current]);
  // Nobody is there to see that the numbers stand still: after half a minute without the pool it says so. And when the
  // pool is back, it may be a newer version: then the page loads itself again
  const [lost, setLost] = useState(false), was = useRef(true);
  useEffect(() => {
    if (connected) { setLost(false); if (was.current) return undefined; was.current = true; const t = setTimeout(() => { newerPage().then((yes) => { if (yes) window.location.reload(); }); }, 20000); return () => clearTimeout(t); }
    const t = setTimeout(() => { setLost(true); was.current = false; }, 30000); return () => clearTimeout(t);
  }, [connected]);
  useEscape(onClose);
  // the buttons go after a while
  useEffect(() => { if (!bar) return undefined; const t = setTimeout(() => setBar(false), 5000); return () => clearTimeout(t); }, [bar, cur && cur.key]);
  useEffect(() => {
    const keys = (e) => { if (e.key === ' ' && e.target.closest && e.target.closest('button')) return; if (e.key === 'ArrowRight') turn(1); else if (e.key === 'ArrowLeft') turn(-1); else if (e.key === ' ') setPaused((p) => !p); else return; setBar(true); };
    window.addEventListener('keydown', keys); saveWall({ on: true }); if (root.current) root.current.focus({ preventScroll: true });
    // The screen stays on where the browser lets a page ask for it: over https with a wake lock, otherwise as long as a (black, silent) film plays
    let lock = null; const film = (tapped) => {                             // with its (silent) sound on, which a page may only do once it was tapped
      const v = awake.current; if (!v || (!v.paused && !(tapped && v.muted))) return; v.muted = false;
      const p = v.play(); if (p && p.catch) p.catch(() => { v.muted = true; const q = v.play(); if (q && q.catch) q.catch(() => {}); });
    };
    const ask = (e) => { if (navigator.wakeLock && document.visibilityState === 'visible' && (!lock || lock.released)) navigator.wakeLock.request('screen').then((l) => { lock = l; }).catch(() => {}); film(!!e && e.type === 'click'); };
    // an iPhone would stop the music for this silent film, and show it in its Dynamic Island as if something played: it is
    // to be the background it is
    const sound = navigator.audioSession, was = sound && sound.type, kind = (k) => { try { if (sound) sound.type = k; } catch (_) { /* then as before */ } };
    kind('ambient'); ask(); document.addEventListener('visibilitychange', ask); window.addEventListener('click', ask);
    return () => { kind(was || 'auto'); window.removeEventListener('keydown', keys); document.removeEventListener('visibilitychange', ask); window.removeEventListener('click', ask); if (lock) lock.release().catch(() => {}); };
  }, []);
  const tap = (e) => { if (e.target.closest('button')) return; const box = root.current.getBoundingClientRect(), x = (e.clientX - box.left) / box.width; setBar(true); if (bar || x < 0.15 || x > 0.85) turn((document.documentElement.dir === 'rtl' ? -1 : 1) * (x < 0.3 ? -1 : 1)); };

  const newest = (s.netBlocks || [])[0], since = newest ? fmtAgoShort(newest.ts || newest.timestamp * 1000) : null, online = crew.filter((w) => w.status !== 'offline').length;
  const body = !cur ? null : cur.id === 'power' ? <Power s={s} best={best} on={online} all={crew.length} since={since} tt={tt}/>
    : cur.id === 'strike' ? <Strike best={best} need={need} by={s.bestshareBy} nameOf={nameOf} coin={(COINS[COIN][ownTheme] || COINS[COIN][IS_CASH ? 'cash' : 'classic'])[1]} tt={tt}/>
      : cur.id === 'crew' ? <Crew list={crew} page={cur.page} care={s.care} nameOf={nameOf} tempFor={tempFor} tt={tt}/>
        : cur.id === 'pulse' ? <Pulse ns={s.networkStats} R={R} loadMap={loadMap} tt={tt}/>
          : cur.id === 'race' ? <Race R={R} tt={tt}/>
            : cur.id === 'trophies' ? <Trophies state={s.trophies} tt={tt}/>
              : cur.id === 'network' ? <Network s={s} currency={currency} tt={tt}/>
                : cur.id === 'rental' ? <Rental>{rentalCard}</Rental>
                  : <Found block={block} tt={tt}/>;
  // moved a little with every picture, so that nothing burns into the screen
  const today = new Date(now), clock = clockTime(today), day = [fullDate(today), fullDate(today, true)], drift = `translate(${(turned.current * 7) % 11 - 5}px, ${(turned.current * 5) % 9 - 4}px)`;
  const says = lost ? tt('RECONNECTING') : tt(troubleSays(state));      // 3.9.71: or what keeps the miners from mining
  return (
    <div ref={root} className={`wall${night ? ' night' : ''}${bar ? ' bar' : ''}${decor ? ' decor' : ''}`} data-wall={cur ? cur.id : ''} tabIndex={-1} onClick={tap}>
      <video ref={awake} className="wl-awake" src="/wall/awake.mp4?v=b0b77607" playsInline preload="auto" aria-hidden="true" onTimeUpdate={wind} onEnded={wind}/>
      <div className="wl-in" style={{ transform: drift }}>
        {cur && cur.id !== 'block' && <div className={`wl-top${says ? ' lost' : ''}`}><span><img src="/icon-192.png?v=2" alt=""/><Name lang="en" beside={`${clock}${day[1]}${says}`}>{APP_NAME}</Name></span>{says && <Name as="em" wrap least={0.85} beside={`${clock}${day[1]}`} data-wall-lost="">{says}</Name>}<div className="wl-when"><small className="long">{day[0]}</small><small className="short">{day[1]}</small><time><Hushed tt={tt}/>{clock}</time></div></div>}
        <main key={cur ? cur.key : ''} className={`wl-scene ${cur ? cur.id : ''}`}>{body}</main>
        <div className="wl-dots" aria-hidden="true">{list.map((x) => <i key={x.key} className={cur && x.key === cur.key ? 'on' : ''}/>)}</div>
      </div>
      {night && <div className="wl-dark" aria-hidden="true"/>}
      <nav onClick={() => setBar(true)}>
        <button type="button" onClick={() => turn(-1)} aria-label={tt('Previous picture')}>‹</button>
        <button type="button" onClick={() => setPaused((p) => !p)} aria-pressed={paused} aria-label={tt(paused ? 'Go on' : 'Stay on this picture')}>{paused ? '▶\uFE0E' : '❚❚'}</button>
        <button type="button" onClick={() => turn(1)} aria-label={tt('Next picture')}>›</button>
        <button type="button" className="x" data-wall-close="" onClick={onClose}>{tt('Close')}</button>
      </nav>
    </div>
  );
}
