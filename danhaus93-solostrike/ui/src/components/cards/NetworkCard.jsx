// Bitcoin Network (3.9.37): its numbers, what the next block pays, the last blocks as they
// come (in mine carts in the Steampunk theme, as a chain of cubes in every other), how long it
// has been since the newest, and how much is waiting for the next one.
import React, { useEffect, useRef, useState } from 'react';
import Amount from '../Amount.jsx';
import { fmtBtc, fmtDiff, fmtFiat, fmtHr, fmtNum, ltr, priceIn, timeAgo } from './num.js';
import { IS_CASH, TICKER } from '../../coin.js';
import { calm, isSteam } from '../steam/calm.js';
import { CART_H, Loco, Watch } from '../steam/Pieces.jsx';
import { Prize } from '../steam/Icon.jsx';
import { Card, Part, useBox, useTick } from './kit.jsx';
import { Cart, Cube, NextCart, NextCube, Rail } from './art.jsx';
import { waiting } from './stats.js';
import { part } from '../looks/parts.jsx';
import FitLine from '../FitLine.jsx';

const size = (n) => ltr(n >= 1e6 ? `${(n / 1e6).toFixed(2)} MB` : n >= 1e3 ? `${(n / 1e3).toFixed(0)} KB` : `${n || 0} B`);

// The last blocks side by side, the newest on the left, on one rail or two by the room
// there is. When a block comes in the others roll along by a place and it comes in from the left.
// n: how many are in view; the one after them is there only to roll out of it
function Row({ blocks, n, w, gap, left, h, roll, lead, W }) {
  const steam = isSteam(), L = part();
  return (
    <div className={`lc-train${roll ? ' lc-roll' : ''}`} style={{ height: h + 17 }}>
      {steam && <Rail w={W} top={h - 3}/>}
      {blocks.map((b, i) => (
        <div key={b.height} className={`lc-car${roll && i === 0 ? ' in' : ''}`} style={{ width: w, transform: `translateX(${left + i * (w + gap)}px)` }}>
          {L?.Link && (i > 0 || !lead) && <L.Link w={gap} top={h * 0.55}/>}
          {!steam && !L && (i > 0 || !lead) && <i aria-hidden="true" style={{ position: 'absolute', left: -gap - 1, width: gap + 2, top: h * 0.46, borderTop: '4px dashed var(--amber)' }}/>}
          <div style={!steam && i >= n ? { opacity: roll ? 1 : 0, transition: 'opacity .3s' } : undefined}>
          {steam ? <Cart b={b} w={w} first={lead && i === 0}/> : L ? <L.Block b={b} w={w} first={lead && i === 0}/> : <Cube b={b} w={w} first={lead && i === 0}/>}
          <div className="lc-note lc-cut" style={{ textAlign: 'center', fontSize: '.55rem', marginTop: 3, color: lead && i === 0 ? 'var(--green)' : 'var(--text-2)' }}>{b.timestamp ? timeAgo(b.timestamp * 1000) : ''}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
function Train({ blocks }) {
  const [ref, W, H] = useBox(), steam = isSteam(), L = part(), k = steam ? CART_H : L ? L.tall : 0.9, n = W > 380 ? 4 : 3, gap = steam ? 4 : L ? L.gap : 15, wide = W > 0 ? Math.min(118, (W - gap * (n - 1)) / n) : 0;
  const least = L?.least || Math.max(80, wide * 0.84), rows = blocks.length > n && H >= 2 * (least * k + 17) + 4 ? 2 : 1, w = Math.max(44, Math.min(wide, ((H - (rows - 1) * 4) / rows - 17) / k)), h = w * k;
  const top = blocks.length ? blocks[0].height : 0, prev = useRef(top), [roll, setRoll] = useState(0);
  useEffect(() => { if (prev.current && top > prev.current) { setRoll((r) => r + 1); } prev.current = top; }, [top]);
  useEffect(() => { if (!roll) return undefined; const t = setTimeout(() => setRoll(0), 1900); return () => clearTimeout(t); }, [roll]);
  const g = L && !L.Link ? Math.max(gap, Math.min(26, (W - n * w) / n)) : gap, left = (W - (Math.min(n, blocks.length) * (w + g) - g)) / 2;   // cards and boxes lie apart, what hangs on a chain does not
  return (
    <div ref={ref} data-train={top} data-rails={rows} style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly' }}>
      {W > 0 && H > 40 && Array.from({ length: rows }, (_, r) => <Row key={r} n={n} blocks={blocks.slice(r * n, r * n + n + 1)} w={w} gap={g} left={left} h={h} roll={roll} lead={!r} W={W}/>)}
    </div>
  );
}

// The next block is on its way: it sets out when the last one has come and has made four
// fifths of the track after the usual ten minutes; in a hurry it leaves when one comes.
function Track({ s, at, tt }) {
  const [ref, W] = useBox(), steam = isSteam(), L = part(), [cart, tall] = steam ? [54, CART_H] : L?.next || [44, 0.9], loco = steam ? 70 : 0, len = cart + (steam ? loco + 1 : 0), h = cart * tall;
  const [phase, setPhase] = useState('run'), was = useRef(at);
  useEffect(() => {
    if (was.current === at) return undefined;
    const fresh = at > was.current; was.current = at; if (!fresh || calm()) return undefined;
    setPhase('out'); const a = setTimeout(() => setPhase('back'), 950), b = setTimeout(() => setPhase('run'), 1050); return () => { clearTimeout(a); clearTimeout(b); };
  }, [at]);
  const x = phase === 'out' ? W + 12 : phase === 'back' ? -len - 12 : Math.max(0, W - len) * (1 - Math.exp(-s / 373));
  return (
    <div ref={ref} aria-hidden="true" data-track={phase} className={`lc-track${phase === 'run' ? '' : ' lc-roll'}`} style={{ height: h + 5 }}>
      {steam ? <Rail w={W} top={h - 3}/> : <i style={{ position: 'absolute', left: 0, right: 0, top: h * 0.56, borderTop: '3px dashed rgba(var(--amber-rgb),.35)' }}/>}
      {W > 0 && <div style={{ position: 'absolute', left: 0, bottom: 5, height: h, display: 'flex', alignItems: 'flex-end', gap: 1, transform: `translateX(${x.toFixed(1)}px)`, transition: phase === 'back' ? 'none' : phase === 'out' ? 'transform .9s cubic-bezier(.6,0,.9,.6)' : 'transform 1.1s cubic-bezier(.2,.7,.3,1)' }}>
        {steam ? <><NextCart w={cart} label={tt('NEXT')}/><Loco w={loco}/></> : L?.Next ? <L.Next w={cart} label={tt('NEXT')} x={x}/> : <NextCube w={cart} label={tt('NEXT')}/>}
      </div>}
    </div>
  );
}

function Since({ at, tt, latest }) {
  const L = part();
  const now = useTick(1000), s = Math.max(0, Math.floor((now - at) / 1000)), R = 27, C = 2 * Math.PI * R, f = Math.min(1, s / 600);
  const t = s >= 5999 ? [Math.floor(s / 3600), Math.floor((s % 3600) / 60)] : [Math.floor(s / 60), s % 60], long = s > 1800, text = `${t[0]}:${String(t[1]).padStart(2, '0')}`, unit = s >= 5999 ? 'h:mm' : 'min';
  const info = [latest.tx ? tt('{n} transactions').replace('{n}', fmtNum(latest.tx)) : '', latest.size ? size(latest.size) : '', latest.weight ? ltr(`${(latest.weight / 1e6).toFixed(2)} MWU`) : ''].filter(Boolean).join(' · ');
  return (
    <div className="lc-row" style={{ gap: 12 }} data-since={s}>
      {L ? <L.Clock f={f} text={text} unit={unit} long={long}/> : isSteam() ? <Watch s={s} text={text} unit={unit} size="clamp(62px,17.4cqh,96px)"/> : (
        <svg viewBox="0 0 64 64" aria-hidden="true" style={{ flex: 'none', width: 'clamp(46px,14.5cqh,80px)', height: 'clamp(46px,14.5cqh,80px)' }}>
          <circle cx="32" cy="32" r={R} stroke="rgba(var(--amber-rgb),.2)" strokeWidth="5" style={{ fill: 'var(--well)' }}/>
          <circle cx="32" cy="32" r={R} fill="none" stroke={long ? 'var(--red)' : 'var(--amber)'} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${C * f} ${C}`} transform="rotate(-90 32 32)"/>
          <text x="32" y="34.5" textAnchor="middle" fontFamily="var(--fd)" fontWeight="700" fontSize="14" fill="var(--text-1)">{text}</text>
          <text x="32" y="43.6" textAnchor="middle" fontFamily="var(--fd)" fontSize="6.2" letterSpacing=".5" fill="var(--text-2)">{unit}</text>
        </svg>
      )}
      <div className="lc-w">
        <div className="t2" style={{ marginBottom: 4 }}><Track s={s} at={at} tt={tt}/></div>
        <div className="lc-cut" style={{ fontSize: '.7rem', fontWeight: 600, lineHeight: 1.3 }}>{L && <b style={{ ...L.figure, fontSize: '1.05rem', marginRight: 6 }}>{text}</b>}{tt('since the last block')}</div>
        <FitLine as="div" className="lc-note lc-cut" least={0.82} or={[info.split(' · ').slice(0, 2).join(' · ')]} style={{ marginTop: 1 }}>{info || tt('One comes every ten minutes or so.')}</FitLine>
      </div>
    </div>
  );
}

// The network's hashrate (3.9.45, api/src/odds.js): over the last week of blocks, with the last day of them
// beside it, or the other way round when it really changed. The small one without its unit if it is the same,
// and none from a node that only gave its own estimate.
function NetHashrate({ net }) {
  const now = fmtHr(net.hashrate), day = net.hashrateOver === 'day', other = net.hashrateOver && (day ? net.hashrateWeek : net.hashrateDay), o = other > 0 ? fmtHr(other) : null;
  return <bdi dir="ltr">{now}{o && <span className="lc-note" style={{ marginLeft: 7, whiteSpace: 'nowrap' }}>{day ? '7d' : '24h'} {o.split(' ')[1] === now.split(' ')[1] ? o.split(' ')[0] : o}</span>}</bdi>;
}

export default function NetworkCard({ network, blockReward, mempool, nodeInfo, prices, currency, privateMode, latestBlock, netBlocks, tt = (x) => x }) {
  const L = part(), [price, money] = priceIn(prices, currency), worth = price && blockReward ? blockReward.totalBtc * price : null, showPrice = price > 0 && (!privateMode || prices._oracle);
  const lb = latestBlock || {}, first = (netBlocks && netBlocks[0]) || {}, blocks = (netBlocks || []).filter((b) => b && b.height > 0);
  const latest = { tx: lb.txCount || lb.txs || lb.tx_count || first.tx_count || null, weight: IS_CASH ? null : lb.weight || lb.blockWeight || null, size: IS_CASH ? lb.size || null : null };
  const n = nodeInfo || {}, m = mempool || {}, net = network || {}, held = waiting(n.mempoolBytes, IS_CASH), full = Math.min(4, Math.max(IS_CASH ? 1 : 3, Math.ceil(held)));
  const cells = [[tt('Block Height'), fmtNum(network && network.height)], [tt('Difficulty'), fmtDiff(network && network.difficulty)], [<>{tt('Net Hashrate')}{net.hashrateOver && <> · {net.hashrateOver === 'day' ? '24h' : '7d'}</>}</>, <NetHashrate net={net}/>, 'lc-c'],
    showPrice ? [tt('{c} price').replace('{c}', TICKER) + (prices._oracle ? ' ⛓' : ''), <Amount size="clamp(.84rem,3cqh,1.05rem)">{fmtFiat(price, money)}</Amount>, 'lc-c'] : [tt('Mempool TXs'), fmtNum(n.mempoolCount || 0)]];
  const fees = [m.feeFast, m.feeMid, m.feeLow].filter((x) => x > 0);
  return (
    <Card id="network" title={tt('Bitcoin Network')}>
      <div className="lc-net" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'clamp(4px,1.35cqh,10px) 16px' }}>
        {cells.map(([l, v, c], i) => <div key={i} className="lc-line" style={{ minWidth: 0, paddingBottom: 'clamp(2px,.8cqh,6px)' }}><span className="lc-lab">{l}</span><div className={`lc-cut ${c || ''}`} style={{ fontSize: 'clamp(.84rem,3cqh,1.05rem)', fontWeight: 600, lineHeight: 1.25 }}>{v}</div></div>)}
      </div>
      {blockReward && (
        <div className="lc-box lc-row" style={{ gap: 12 }}>
          {L ? <L.Prize/> : isSteam() ? <Prize size={44}/> : <span aria-hidden="true" style={{ fontSize: '1.55rem', lineHeight: 1 }}>🏆</span>}
          <div className="lc-w"><span className="lc-lab" style={{ color: 'var(--amber)', whiteSpace: 'normal' }}>{tt('Next Block Prize')}</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 9px' }}><b className="lc-a" style={{ fontSize: 'clamp(1rem,3.6cqh,1.25rem)', whiteSpace: 'nowrap' }}>{fmtBtc(blockReward.totalBtc, 3)}</b>{worth != null && showPrice && <span className="lc-g" style={{ fontSize: '.8rem', fontWeight: 600, whiteSpace: 'nowrap' }}>{fmtFiat(worth, money)}</span>}</div></div>
          {m.totalFeesBtc > 0 && <div style={{ textAlign: 'end' }} className="t1"><span className="lc-lab">{tt('Mempool Fees')}</span><span className="lc-mono" style={{ fontSize: '.68rem', fontWeight: 600 }}>{m.totalFeesBtc.toFixed(m.totalFeesBtc < 0.01 ? 4 : 2)}</span></div>}
        </div>
      )}
      {blocks.length > 0 && <Part title={tt('The last blocks')} grow fill><Train blocks={blocks}/></Part>}
      {first.timestamp > 0 && <Since at={first.timestamp * 1000} tt={tt} latest={latest}/>}
      {n.mempoolBytes > 0 && (
        <Part title={tt('Waiting for a block')} right={tt('{n} transactions').replace('{n}', fmtNum(n.mempoolCount || 0))} className="t3">
          <div style={{ display: 'flex', gap: 3, height: 'clamp(10px,3cqh,18px)', direction: 'ltr' }} aria-hidden="true">
            {Array.from({ length: full }, (_, i) => <i key={i} style={{ flex: 1, border: '1px solid rgba(var(--amber-rgb),.35)', borderRadius: 4, background: `linear-gradient(90deg, ${i ? 'rgba(var(--amber-rgb),.42)' : 'var(--amber)'} ${Math.max(i ? 0 : 1.5, Math.min(1, held - i) * 100)}%, transparent 0)` }}/>)}
          </div>
          <div className="lc-row" style={{ justifyContent: 'space-between', marginTop: 4 }}>
            <FitLine className="lc-note lc-cut" or={[size(n.mempoolBytes)]} beside={fees.join()}>{held >= 0.1 ? tt('{n} blocks’ worth').replace('{n}', held.toFixed(1)) : IS_CASH ? ltr(`${size(n.mempoolBytes)} / 32 MB`) : size(n.mempoolBytes)}</FitLine>
            {fees.length > 0 && <span className="lc-note" style={{ whiteSpace: 'nowrap' }}>{tt('fees now')} <bdi dir="ltr"><b className="lc-g">{fees[0]}</b>{fees[1] != null && <> · <b className="lc-a">{fees[1]}</b></>}{fees[2] != null && ` · ${fees[2]}`} {IS_CASH ? 'sat/B' : 'sat/vB'}</bdi></span>}
          </div>
        </Part>
      )}
      {!IS_CASH && (privateMode || (prices && prices._oracle)) && <div style={{ fontSize: '.5rem', color: 'var(--cyan)', textAlign: 'center', letterSpacing: '.08em' }}>{prices && prices._oracle && price != null ? `⛓ ${tt('ON-CHAIN PRICE — UTXORACLE (PREV UTC DAY)')}` : `🔒 ${tt('PRICE HIDDEN — PRIVATE MODE')}`}</div>}
    </Card>
  );
}
