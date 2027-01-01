// ============================================================================
// SoloStrike Desktop — 3-page dashboard (v1.12.x) — TEMPLATE-FAITHFUL BUILD
// ----------------------------------------------------------------------------
// This is a 1:1 port of solostrike-desktop-preview.html: the SAME bands, grid
// proportions (b-charts 1fr/1fr, b-feat 218px/320px/1fr, b-data 8col, etc.),
// the SAME compact widgets (firepower area chart + 7 avg bars + LAVA dist,
// strike-velocity histogram, gauges, sps bars, donut, fleet wtable, effort
// bars, reject bars, tsLine charts), at the SAME sizes — but fed by the REAL
// poolState instead of mock data.
//
// The two slots that are genuinely WebGL (Pulse globe + Hunt) mount the REAL
// production components passed in via cardComponents (mountPulse / mountHunt),
// sized into the template's canvas footprints. Clicks open the REAL modals via
// the openModal(name) callback the app provides.
//
// Fixed 1280×860 viewport, scaled-to-fit (transform:scale) exactly like the
// template's fit(). Single track translateX between pages. Desktop only (≥600).
// ============================================================================

import { fmtHr, fmtOddsInverse } from '../utils.js';
import Readout from './steam/Readout.jsx';
import { isSteam } from './steam/calm.js';
import { part } from './looks/parts.jsx';
import { figure } from './looks/figure.js';
import { Icon } from './steam/Icon.jsx';
import NodeEngine from './steam/NodeEngine.jsx';
import { RetargetGauge } from './steam/Gauge.jsx';
import { LS_PORTS, SHOWN_VERSION, Sv2Tag, stratumHost, tempFor } from '../App';
import { zmqBadge } from '../zmqBadge.js';
import { IS_CASH } from '../coin.js';
import { rateNow, rateText, svScale, svKind, SV_COLORS } from '../strike-velocity.js';
import { FP_FILL_STOPS } from '../firepower-fill.js';
import { hope } from './cards/LuckCard.jsx';
import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import { fitCrew } from './crew-fit.js';
import FitLine from './FitLine.jsx';
import FootLine, { EngineName, engineOf } from './FootLine.jsx';
import { makeTT } from '../i18n.js';
import { when, word } from '../words.js';
import { lsCopyOrShow } from '../clipboard.js';
import MinerArt from './MinerArt.jsx';
import LastShare from './LastShare.jsx';
import RemoveMiner from './RemoveMiner.jsx';
import { CareCount, CareOften, OffWord } from './MinerCare.jsx';
import Tier from './cards/Tier.jsx';
import { ltr } from './cards/num.js';
import { barScale, fleetPower, refused, smallPct, steadiness, usualHr, windowsOf } from './cards/stats.js';
import { drawnAt, fadeOut, fireScale } from '../fire-scale.js';
import FireTowers from './FireTowers.jsx';
import { classifyShareTier } from '../near-strikes.js';
import { onBeat } from '../share-beat.js';
import { knownShares, sharesTaken } from '../hunt-shares.js';
import { toneOf } from './looks/tones.js';
import { Hushed } from './Sounds.jsx';
import { stateWord } from '../trouble.js';

/* ---------- formatters ---------- */
function hrShort(h){ if(h==null||h<=0)return '—'; const u=['H','K','M','G','T','P','E']; let i=0,v=h; while(v>=1000&&i<u.length-1){v/=1000;i++;} return `${v.toFixed(v<10?2:0)} ${u[i]}`; }
// a hashrate in few letters and in the unit it needs (3.9.53): "70.5 P", "135.0 T", "980.0 K". It was always in T here, so a
// rental had 70500.0 of them and a NerdMiner 0.0
function hrIn(h){ const v=Math.max(0,Number(h)||0),[d,u]=v>=1e18?[1e18,'E']:v>=1e15?[1e15,'P']:v>=1e12||!v?[1e12,'T']:v>=1e9?[1e9,'G']:v>=1e6?[1e6,'M']:[1e3,'K']; return `${(v/d).toFixed(1)} ${u}`; }
const hrFromTo=(a,b)=>{ const x=hrIn(a),y=hrIn(b); return x.slice(-1)===y.slice(-1)?`${x.slice(0,-2)} / ${y}`:`${x} / ${y}`; };
function fmtUptime(s){ if(s==null)return '—'; if(s<60)return Math.floor(s)+'s'; if(s<3600)return Math.floor(s/60)+'m'; if(s<86400)return Math.floor(s/3600)+'h '+Math.floor((s%3600)/60)+'m'; return Math.floor(s/86400)+'d '+Math.floor((s%86400)/3600)+'h'; }
function fmtDurationMs(ms){ if(!ms||ms<0)return '—'; const s=Math.floor(ms/1000); const d=Math.floor(s/86400),h=Math.floor((s%86400)/3600),m=Math.floor((s%3600)/60); if(d>0)return `${d}d ${h}h`; if(h>0)return `${h}h ${m}m`; return `${m}m`; }
function fmtNum(n){ return n==null?'—':Number(n).toLocaleString(); }
function fmtCount(n){ return !(n>0)?'—':n>=1e6?(n/1e6).toFixed(2)+' M':fmtNum(n); }
const avgKeyFor = lab => ({'1M':'hr1m','5M':'hr5m','15M':'hr15m','1H':'hr1h','6H':'hr6h','24H':'hr1d','7D':'hr7d'}[lab]||'hr1h');
// v1.12.x: stable color per mining pool for the Ledger chips
function poolColor(name){
  const own=toneOf(name); if(own)return own;            // LoneStrike Cash's looks have colours of their own
  const m={foundry:'#f5a623',antpool:'#ff5252',viabtc:'#3da6ff',f2pool:'#00ffd1',sbi:'#b06bff',mara:'#39ff6a',spiderpool:'#ff8a3d',luxor:'#ffe14d',binance:'#f3ba2f',braiins:'#7cc4ff',slush:'#7cc4ff',ocean:'#3da6ff'};
  const n=(name||'').toLowerCase();
  const key=Object.keys(m).find(k=>n.includes(k));
  if(key)return m[key];
  let h=0; for(let i=0;i<n.length;i++)h=(h*31+n.charCodeAt(i))>>>0;
  return `hsl(${h%360},65%,60%)`;
}

/* ---------- area-chart path (firepower / tsLine style) ---------- */
function linePath(vals, W=400, H=70, pad=6, domainMax=null){
  const pts=(vals||[]).filter(Number.isFinite);
  if(pts.length<2) return null;
  // Production anchors the Y-axis at ZERO and scales to peak*1.15 (recharts
  // YAxis domain={[0, max*1.15]}). We mirror that: a fixed zero-based domain so
  // the baseline never shifts between windows (that shift caused the "branching"
  // line) and flat data stays flat instead of being amplified to full height.
  const hi=domainMax!=null?domainMax:Math.max(...pts)*1.15||1;
  const lo=0;
  const rng=(hi-lo)||1;
  const xy=pts.map((v,i)=>[+(i*(W/(pts.length-1))).toFixed(1), +(H-pad-((v-lo)/rng)*(H-pad*2)).toFixed(1)]);
  const ln='M'+xy.map(p=>p.join(' ')).join(' L');
  // fill: trace the line, drop straight down at the LAST x to the baseline,
  // run along the baseline back to the FIRST x, close. Closing at first-x (not
  // 0) avoids a stray diagonal "branch" when the first point isn't at x=0.
  const x0=xy[0][0], xN=xy[xy.length-1][0], base=H-pad/2;
  const fill=`${ln} L${xN} ${base} L${x0} ${base} Z`;
  return { ln, fill, lo:Math.min(...pts), hi:Math.max(...pts), now:pts[pts.length-1] };
}

/* ---------- tsLine SVG (with lo/now/hi caption) ---------- */
function TsLine({ data, color='var(--chart1)', H=80, fmt, unit, fill=true }){
  const p=linePath(data, 400, H, 8);
  const gid='g'+color.replace(/\W/g,'')+H;
  return (
    <>
      <div className="tschart" style={{height:H<70?54:62}}>
        <svg viewBox={`0 0 400 ${H}`} preserveAspectRatio="none">
          {p && <>
            <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity=".35"/><stop offset="100%" stopColor={color} stopOpacity="0"/></linearGradient></defs>
            {fill && <path d={p.fill} fill={`url(#${gid})`}/>}
            <path d={p.ln} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
          </>}
        </svg>
      </div>
      {p && fmt && <div className="tsc-cap"><span className="lo">{_tt('lo')} {fmt(p.lo)}</span><span className="now" style={{color}}>{_tt('now')} {fmt(p.now)}{unit?' '+unit:''}</span><span className="hi">{_tt('hi')} {fmt(p.hi)}</span></div>}
    </>
  );
}

/* ---------- Share Proximity to Target ----------
   The shares that landed last, one bar each: its height is how close it came to
   the network's difficulty. Shares are a tiny fraction of a block, so on a log
   scale: a real block would reach the target line.
   3.9.62: until then the bars were the pool's best share, asked for once a
   minute, so all of them were the same. */
const LANDED = 24;
// oldest first. LoneStrike's server still knows those from before the page was open (hunt-shares.js); each new one comes with its beat
function useLanded(){
  const [list,set]=useState([]);
  useEffect(()=>{
    let left=20,id=0;
    const before=()=>{
      const had=knownShares();
      if(sharesTaken()){ const l=had.filter(s=>s.d>0).slice(-LANDED).map(s=>({id:`s${s.at}-${s.d}`,sd:s.d,ts:s.at,workerName:s.who})); set(now=>[...l.filter(s=>!now.length||s.ts<now[0].ts-400),...now].slice(-LANDED)); }
      else if(--left) id=setTimeout(before,500);
    };
    if(!IS_CASH) before();
    const stop=onBeat(b=>{ if(b.d>0) set(l=>[...l,{id:b.id,sd:b.d,ts:Date.now(),workerName:b.who||((b.rented||[])[0]||[])[0]}].slice(-LANDED)); });
    return ()=>{ stop(); clearTimeout(id); };
  },[]);
  return list;
}
function ShareProximity({ netDifficulty, tt=(x)=>x }){
  const landed=useLanded(), netDiff = netDifficulty>0 ? netDifficulty : null;
  // VISUAL height only (log scale) so bars are comparable to each other. This is
  // NOT "percent to a block" — that would be wildly misleading (a routine share
  // is one-in-billions). True proximity is shown as "1 in X" in the labels.
  const FLOOR = -12;
  const visH = c => {
    const sd = c.sd||0;
    if(!netDiff||sd<=0) return 0;
    const lr = Math.log10(sd/netDiff);
    return Math.max(3, Math.min(100, ((lr - FLOOR) / (0 - FLOOR)) * 100));
  };
  const ratioOf = c => { const sd=c.sd||0; return (netDiff&&sd>0)?(sd/netDiff):0; };
  const colFor = h => h>=92?'var(--red)':h>=75?'var(--warm)':h>=55?'var(--cyan)':'var(--green)';
  // "closest": the best of these, and its TRUE odds vs the target (1 in X)
  const bestRatio = landed.reduce((m,c)=>Math.max(m,ratioOf(c)),0);
  return (
    <div className="sproximity">
      {landed.length===0
        ? <div className="sp-empty">{tt('No shares yet — bars fill in as your rigs submit work toward the target.')}</div>
        : <>
          <div className="sp-target"><span>{tt('TARGET (block)')}</span><span className="sp-tline"/></div>
          <div className="sp-bars">
            {Array.from({length:LANDED-landed.length},(_,i)=><div className="sp-col" key={'e'+i}/>)}
            {landed.map(c=>{const h=visH(c);const ratio=ratioOf(c);
              return <div className="sp-col" data-share={c.sd} key={c.id} title={`${(c.workerName||'—')} · ${ratio>0?tt('{o} of target').replace('{o}', fmtOddsInverse(ratio)):'—'}`}>
                <i className={h>=92?'hot':''} style={{height:`${h}%`,background:colFor(h)}}/>
              </div>;})}
          </div>
          <div className="sp-cap"><span>{tt('oldest')}</span><span className="sp-best" style={{color:colFor(visH(landed.reduce((b,c)=>ratioOf(c)>ratioOf(b)?c:b,landed[0])))}}>{tt('closest')} {bestRatio>0?fmtOddsInverse(bestRatio):'—'}</span><span>{tt('newest')}</span></div>
        </>}
    </div>
  );
}

/* ---------- hooks ---------- */
function useNow(){ const [t,setT]=useState(()=>new Date()); useEffect(()=>{const id=setInterval(()=>setT(new Date()),1000);return()=>clearInterval(id);},[]); return t; }
function useIsNarrow(){ const [n,setN]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(max-width: 599px)').matches);
  useEffect(()=>{ if(typeof window==='undefined')return; const mq=window.matchMedia('(max-width: 599px)'); const on=e=>setN(e.matches);
    mq.addEventListener?mq.addEventListener('change',on):mq.addListener(on); return()=>{mq.removeEventListener?mq.removeEventListener('change',on):mq.removeListener(on);}; },[]); return n; }

const WIDE=800;       // a narrower window has the page of one this wide, smaller as a whole (3.9.54)
/* ============================ CSS (ported 1:1) ============================ */
const CSS = `
.ssdesk{--hair:rgba(var(--amber-rgb),0.14);position:fixed;inset:var(--desk-top,0px) 0 0;z-index:1;overflow:hidden;display:flex;flex-direction:column;background:radial-gradient(1100px 600px at 72% -5%,rgba(var(--amber-rgb),0.08),transparent 60%),radial-gradient(800px 520px at -5% 105%,rgba(0,255,209,0.04),transparent 55%)}
.ssdesk .scaler{width:100%;flex:1;min-height:0;overflow:hidden}.ssdesk .shrink{width:100%;height:100%}.ssdesk .shrink[data-shrink],.ssdesk .shrink[data-shrink] *{max-width:${WIDE}px!important}
.ssdesk .pages{display:flex;width:100%;height:100%;transition:transform .42s cubic-bezier(.6,.02,.2,1)}
.ssdesk .pages.p2{transform:translateX(-100%)}.ssdesk .pages.p3{transform:translateX(-200%)}.ssdesk .pages.p4{transform:translateX(-300%)}.ssdesk .pages.p5{transform:translateX(-400%)}.ssdesk .pages.p6{transform:translateX(-500%)}
/* 3.9.43: a page's rows are never lower than what is in them. Where that is more than the window (a phone on its
   side, a small laptop, an iPad with its bars) the page scrolls; they were cut off, or lay over each other */
.ssdesk .viewport.vitals{grid-template-rows:auto minmax(min-content,1.25fr) minmax(min-content,1fr);row-gap:16px}
.ssdesk .viewport.vitals .b-data{align-self:stretch}
.ssdesk .viewport.vitals .b-data .col{display:flex;flex-direction:column}
.ssdesk .viewport.vitals .b-data .col .ch{margin-bottom:10px}
.ssdesk .viewport.vitals .b-data .col .dl{flex:1 1 0;align-items:center;font-size:.74rem}
.ssdesk .viewport.vitals .band:last-of-type{align-self:stretch}
.ssdesk .viewport.vitals .band:last-of-type .col{display:flex;flex-direction:column}
.ssdesk .viewport.vitals .band:last-of-type .ch{margin-bottom:10px}
.ssdesk .viewport.vitals .band:last-of-type .status{margin-top:auto;font-size:.66rem;gap:10px}
.ssdesk .ss-foot{flex:0 0 auto;display:grid;grid-template-columns:minmax(0,1fr) auto minmax(max-content,1fr);align-items:center;gap:.7rem;padding:5px 18px;border-top:1px solid var(--border);background:rgba(6,7,8,.92);backdrop-filter:blur(10px);font-family:var(--fd);font-size:.54rem;letter-spacing:.06em;text-transform:uppercase;color:var(--text-3);white-space:nowrap;overflow:hidden}
.ssdesk .ss-foot .ff-l{display:flex;align-items:center;gap:.7rem;min-width:0}.ssdesk .ss-foot .ff-brand{color:var(--text-3);min-width:0;overflow:hidden;text-overflow:ellipsis}
.ssdesk .ss-foot .ff-gh{display:inline-flex;align-items:center;color:var(--text-2);text-decoration:none;padding:2px 6px;flex:none}
.ssdesk .ss-foot .ff-gh:hover{color:var(--amber)}
.ssdesk .ss-foot .ff-r{display:flex;align-items:center;justify-content:flex-end;gap:6px;color:var(--text-3)}
.ssdesk .ss-foot .port{color:var(--amber);font-weight:700;cursor:pointer}
.ssdesk .ss-foot .port:hover{text-decoration:underline}
.ssdesk .ss-foot .tls{padding:1px 5px;border-radius:3px;font-size:.5rem;letter-spacing:.14em;color:var(--cyan);border:1px solid rgba(0,255,209,0.45);background:rgba(0,255,209,0.05)}
.ssdesk .ss-foot b{color:var(--text-1);font-weight:700}
.ssdesk .viewport{flex:0 0 100%;width:100%;height:100%;background:transparent;border:none;border-radius:0;overflow:hidden auto;overscroll-behavior-y:contain;position:relative;display:grid;grid-template-rows:auto minmax(256px,1fr);padding:14px 10px;row-gap:12px}
.ssdesk .viewport.field{grid-template-rows:auto minmax(438px,1fr)}
.ssdesk .viewport.p3{grid-template-rows:auto minmax(min-content,1fr) minmax(170px,1fr) max-content}
.ssdesk .viewport.p4{grid-template-rows:auto minmax(min-content,1fr) minmax(min-content,1fr) max-content}
.ssdesk .viewport.p5w{grid-template-rows:auto minmax(330px,1fr)}
.ssdesk .viewport.p5w .band{align-items:stretch;min-height:0;grid-template-columns:minmax(0,1.62fr) minmax(0,1fr)}
@media (max-width:1000px){.ssdesk .viewport.p5w .band{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
.ssdesk .viewport.p5w .lc{height:100%;min-height:0}
.ssdesk .viewport::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.24;background-image:linear-gradient(rgba(var(--amber-rgb),0.05) 1px,transparent 1px),linear-gradient(90deg,rgba(var(--amber-rgb),0.05) 1px,transparent 1px);background-size:44px 44px}
.ssdesk .viewport>*{position:relative;z-index:1}

.ssdesk .apphead{display:flex;align-items:center;gap:.4rem;min-height:42px;border-bottom:1px solid var(--hair);padding-bottom:6px}
.ssdesk .ah-left{display:flex;align-items:center;gap:.5rem;flex:0 0 auto}
.ssdesk .ah-pick{width:30px;height:30px;object-fit:contain;display:block;filter:drop-shadow(0 0 12px rgba(var(--amber-rgb),0.85)) drop-shadow(0 0 4px rgba(var(--amber-rgb),0.6));animation:ss-pulse 3s ease-in-out infinite}
.ssdesk .ah-wordmark{font-family:var(--fd);font-size:.92rem;font-weight:700;letter-spacing:.06em;color:var(--amber);text-transform:uppercase}
.ssdesk .ah-div{width:1px;height:16px;background:rgba(var(--amber-rgb),0.2)}
.ssdesk .ah-status{font-family:var(--fd);font-size:.56rem;letter-spacing:.12em;text-transform:uppercase;color:var(--green);text-shadow:0 0 6px var(--green);animation:ss-pulse 2s ease-in-out infinite;white-space:nowrap}
.ssdesk .ah-zmq{font-family:var(--fd);font-size:.48rem;letter-spacing:.1em;text-transform:uppercase;color:var(--cyan);border:1px solid rgba(0,255,209,.3);border-radius:4px;padding:1px 5px;white-space:nowrap}
.ssdesk .ah-strikes{font-family:var(--fd);font-size:.58rem;letter-spacing:.1em;color:var(--text-2);white-space:nowrap}.ssdesk .ah-strikes b{color:var(--text-1)}
.ssdesk .ah-mq{position:relative;flex:1;min-width:0;max-width:720px;margin:0 auto;height:30px;display:flex;align-items:center}
.ssdesk .ah-mq>.ss-marquee{flex:1;min-width:0}
.ssdesk .ah-right{display:flex;align-items:center;gap:.5rem;flex:0 0 auto}
.ssdesk .ah-clock{display:flex;flex-direction:column;align-items:flex-end;font-family:var(--fd)}
.ssdesk .ah-clock .lv{font-size:.56rem;letter-spacing:.12em;color:var(--cyan);text-shadow:0 0 6px var(--cyan)}
.ssdesk .ah-clock .tm{font-size:.5rem;color:var(--amber);font-family:var(--fm)}
.ssdesk .ah-gear{background:none;border:none;color:var(--text-2);cursor:pointer;font-size:17px;padding:0 2px;margin-right:2px;line-height:1;flex:none}
@keyframes ss-pulse{0%,100%{opacity:1}50%{opacity:.55}}

.ssdesk .band{display:grid;gap:16px;min-height:0}
/* Frost ONLY col-holding data bands (Intel page, page 4/5 bottom rows).
   Panel-holding bands (b-live/b-field/top rows) are NOT frosted — their
   panels carry the frosting, so frosting the band too would double-stack. */
.ssdesk .band.b-data,.ssdesk .band.b-cols{position:relative;background:color-mix(in srgb, var(--bg-surface) var(--card-fill, 60%), transparent);backdrop-filter:blur(var(--card-blur-desk,7px));-webkit-backdrop-filter:blur(var(--card-blur-desk,7px));border:1px solid var(--hair);border-radius:10px;padding:11px 13px}
.ssdesk .b-live{grid-template-columns:1.35fr 1fr;min-height:0;overflow:hidden}
.ssdesk .live-left{display:grid;grid-template-rows:1fr 1fr;gap:16px;min-height:0}
.ssdesk .live-left .rent-slot{min-height:0;overflow:hidden;border-radius:10px}
.ssdesk .live-left .yr-slot{min-height:0;overflow:hidden;border-radius:10px;display:flex;flex-direction:column}
.ssdesk .live-left .yr-slot .yr-card{flex:1;margin-bottom:0}
.ssdesk .b-field{grid-template-columns:1fr 1fr;min-height:0;overflow:hidden}
.ssdesk .b-charts{grid-template-columns:1fr 1fr;min-height:0;overflow:hidden}
.ssdesk .b-feat{grid-template-columns:218px 320px 1fr;min-height:0;overflow:hidden}
.ssdesk .b-data{grid-template-columns:repeat(8,1fr);min-height:0;align-self:end}
.ssdesk .b-data-7{grid-template-columns:repeat(7,1fr)}
@media (max-width:959px){.ssdesk .b-data-7{grid-template-columns:repeat(4,1fr)}.ssdesk .b-data-7 .col:nth-child(5){padding-left:0;border-left:0}}
.ssdesk .panel{min-height:0;display:flex;flex-direction:column;overflow:hidden;position:relative;background:var(--bg-surface);backdrop-filter:blur(var(--card-blur-desk,7px));-webkit-backdrop-filter:blur(var(--card-blur-desk,7px));border:1px solid var(--hair);border-radius:10px;padding:7px 13px 11px}
@supports (background:color-mix(in srgb,red,blue)){.ssdesk .panel{background:color-mix(in srgb, var(--bg-surface) var(--card-fill, 60%), transparent)}}
.ssdesk .zlabel{font-family:var(--fd);font-size:.62rem;font-weight:400;letter-spacing:.2em;text-transform:uppercase;color:var(--text-2);margin:0 0 3px;padding-bottom:.22rem;background-image:linear-gradient(90deg,rgba(var(--amber-rgb),0.55),rgba(var(--amber-rgb),0.45) 30%,rgba(var(--amber-rgb),0.12) 70%,rgba(var(--amber-rgb),0) 100%);background-repeat:no-repeat;background-size:100% 1px;background-position:bottom left;flex:0 0 auto}
.ssdesk .zfit{display:flex;align-items:baseline;gap:.8em}.ssdesk .zfit>.lc-cut{flex:0 1 auto;min-width:0;letter-spacing:.2em}@media (max-height:560px){.ssdesk .zfit>.lc-cut{letter-spacing:.12em}}.ssdesk .zfit>.zsub{flex:1 1 0;color:var(--text-3);font-size:.85em}
.ssdesk .clk{cursor:pointer;border-radius:9px;transition:background .15s,box-shadow .15s;position:relative}
.ssdesk .clk:hover{background:rgba(var(--amber-rgb),0.06);box-shadow:inset 0 0 0 1px rgba(var(--amber-rgb),0.2)}
.ssdesk .clk::after{content:"⤢";position:absolute;top:4px;right:6px;font-size:.56rem;color:var(--amber);opacity:.35}.ssdesk .clk:hover::after{opacity:1}
.ssdesk .goldnum{background:linear-gradient(180deg,var(--amber-hot),var(--amber) 50%,var(--amber-dim));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 0 14px rgba(var(--amber-rgb),0.35))}
.ssdesk .unit{color:var(--text-3);font-weight:400}.ssdesk .amber{color:var(--amber)}.ssdesk .dl .v.warm{color:var(--warm)}.ssdesk .cyan{color:var(--cyan)}.ssdesk .green{color:var(--green)}.ssdesk .red{color:var(--red)}

.ssdesk .fp,.ssdesk .sv{display:flex;flex-direction:column;gap:6px;height:100%}
.ssdesk .fp-top,.ssdesk .sv-top{display:flex;align-items:baseline;justify-content:space-between}
.ssdesk .fp-num,.ssdesk .sv-num{font-family:var(--fd);font-weight:700;font-size:1.5rem;line-height:.95}.ssdesk .sv-num{color:var(--text-1)}
.ssdesk .fp-art{flex:1 1 0;height:auto;min-height:0}.ssdesk .fp-art .fp-chart{min-height:44px}
@media (max-height:560px){.ssdesk .fp-art{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);grid-template-rows:auto minmax(34px,1fr);gap:2px 12px}.ssdesk .fp-art .fp-top{display:contents}.ssdesk .fp-art .fp-top>:first-child{grid-row:1/3;align-self:center;max-width:100%}.ssdesk .fp-art .fp-peak{grid-column:2;grid-row:1;justify-self:end;max-width:100%;margin:0}.ssdesk .fp-art .fp-chart{grid-column:2;grid-row:2}.ssdesk .panel:has(>.fp-art){padding-bottom:4px}}
.ssdesk .fp-peak{font-family:var(--fm);font-size:.52rem;color:var(--unit,var(--amber-dim))}
.ssdesk .fp-chart{position:relative;flex:1;min-height:40px}.ssdesk .fp-chart svg{position:absolute;inset:0;width:100%;height:100%}
.ssdesk .fp-chart svg path{transition:none!important;animation:none!important}
.ssdesk .avgs{display:grid;grid-template-columns:repeat(7,1fr);gap:5px}
.ssdesk .avg .al{font-family:var(--fd);font-size:.48rem;font-weight:700;color:var(--text-2);text-align:center;margin-bottom:2px}.ssdesk .avg.on .al{color:var(--amber)}
.ssdesk .avg .bar{height:5px;border-radius:3px;background:var(--bg-deep);overflow:hidden}.ssdesk .avg .bar i{display:block;height:100%;background:linear-gradient(90deg,rgba(var(--amber-rgb),0.35),var(--amber))}
.ssdesk .avg .av{font-family:var(--fd);font-size:.56rem;font-weight:700;color:var(--amber);text-align:center;margin-top:2px}
.ssdesk .dist{display:flex;height:8px;border-radius:3px;overflow:hidden;margin-top:2px;gap:1px}.ssdesk .dist i{display:block;height:100%}
.ssdesk .dist-lbl{font-family:var(--fd);font-size:.46rem;letter-spacing:.1em;text-transform:uppercase;color:var(--text-3);margin-top:3px}
.ssdesk .sv-rng{display:flex;gap:4px}.ssdesk .sv-rng span{font-family:var(--fd);font-size:.48rem;font-weight:700;padding:2px 6px;border-radius:5px;border:1px solid var(--border-hot);color:var(--text-2)}.ssdesk .sv-rng span.on{color:var(--amber);background:rgba(var(--amber-rgb),.08)}
.ssdesk .sv-hist{flex:1;min-height:40px;display:flex;align-items:flex-end;gap:2px}@media (max-height:560px){.ssdesk .sv-hist{min-height:24px}}.ssdesk .sv-hist i{flex:1;border-radius:1px 1px 0 0;background:var(--green)}.ssdesk .sv-hist i.out{background:var(--amber)}.ssdesk .sv-hist i.down{background:var(--red)}
.ssdesk .netbar{height:4px;background:var(--bg-deep);border-radius:2px;overflow:hidden;direction:ltr}.ssdesk .netbar i{display:block;height:100%;background:var(--cyan);box-shadow:0 0 8px rgba(0,255,209,.5)}
.ssdesk .netmarks{position:relative;height:1.1em;margin-top:2px;direction:ltr;font-family:var(--fd);font-size:.48rem;letter-spacing:.04em;color:var(--text-2)}.ssdesk .netmarks span{position:absolute;top:3px;transform:translateX(-50%);white-space:nowrap}.ssdesk .netmarks span::before{content:'';position:absolute;left:50%;top:-5px;width:1px;height:4px;background:currentColor;opacity:.6}
.ssdesk .sproximity{flex:1;min-height:0;display:flex;flex-direction:column;gap:4px;padding-top:4px}
.ssdesk .sp-target{display:flex;align-items:center;gap:6px;font-family:var(--fd);font-size:.46rem;letter-spacing:.14em;text-transform:uppercase;color:var(--red);flex:0 0 auto}
.ssdesk .sp-target .sp-tline{flex:1;height:0;border-top:1px dashed rgba(255,59,59,.5)}
.ssdesk .sp-bars{flex:1;min-height:48px;display:flex;align-items:flex-end;gap:2px}
.ssdesk .sp-bars .sp-col{flex:1;height:100%;display:flex;align-items:flex-end;min-width:0}
.ssdesk .sp-bars i{display:block;width:100%;border-radius:2px 2px 0 0;animation:spIn .7s cubic-bezier(.22,1,.36,1)}
@keyframes spIn{from{height:0}}
.ssdesk .sp-bars i.hot{animation:spIn .7s cubic-bezier(.22,1,.36,1),spPulse 1.1s ease-in-out infinite}
@keyframes spPulse{0%,100%{box-shadow:0 0 4px var(--red)}50%{box-shadow:0 0 14px var(--red)}}
.ssdesk .sp-cap{display:flex;justify-content:space-between;font-family:var(--fd);font-size:.46rem;letter-spacing:.08em;text-transform:uppercase;color:var(--text-3);flex:0 0 auto}
.ssdesk .sp-cap .sp-best{font-weight:700}
.ssdesk .sp-empty{flex:1;display:flex;align-items:center;justify-content:center;text-align:center;font-size:.6rem;color:var(--text-3);padding:0 10px}
.ssdesk .sv-empty{flex:1;display:flex;align-items:center;justify-content:center;color:var(--text-3);font-family:var(--fd);font-size:.6rem;letter-spacing:.1em}
.ssdesk .sv-leg{display:flex;align-items:center;gap:10px;font-family:var(--fd);font-size:.46rem;color:var(--text-2);flex-wrap:wrap}.ssdesk .sv-leg b{display:inline-block;width:6px;height:6px;border-radius:2px;margin-right:3px}
.ssdesk .sv-median{margin-left:auto;color:var(--text-2);white-space:nowrap}
.ssdesk .sv-samples{font-family:var(--fd);font-size:.5rem;font-weight:600;letter-spacing:.06em;color:var(--text-2);text-transform:uppercase}

.ssdesk .body{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:0;border-radius:11px}
.ssdesk .slot-globe{width:100%;flex:1;min-height:0;position:relative;display:flex;align-items:center;justify-content:center;overflow:hidden}
.ssdesk .slot-hunt{width:100%;flex:1 1 auto;min-height:0;position:relative;overflow:hidden}
/* mounted Pulse/Hunt panels render their own "▸ Title" as first child — hide it
   (our zlabel above already provides a translated, deduped title). */
.ssdesk .slot-globe > * > *:first-child,
.ssdesk .slot-hunt  > * > *:first-child{display:none!important}
/* let the panel body fill the freed space */
.ssdesk .slot-globe > *,.ssdesk .slot-hunt > *{height:100%!important;background:transparent!important;border:none!important;box-shadow:none!important;padding:0!important}
.ssdesk .slot-globe>*,.ssdesk .slot-hunt>*{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;background:transparent!important;border:none!important;box-shadow:none!important;border-radius:0!important;padding:0!important;margin:0!important}
/* desktop pulse slot: the mounted PulsePanel renders its own bottom stats +
   "TAP TO SEE STRIKERS" disclaimer which gets clipped by the fixed slot height.
   We already show a pulse-read strip below, so let the globe own the slot and
   hide the panel's non-canvas children (text/stat strips) here. */
.ssdesk .slot-globe canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important}
/* v1.11.66: page-2 Pulse alignment. The mounted Pulse panel caps its inner
   globe wrapper at 380px, so on a tall desktop card the Pools/Hashrate/Miners
   row + caption sit high with empty space below them. Lift the cap on desktop
   so the globe area (child 2 of the panel) flex-grows to fill, dropping the
   stat row + caption to the bottom of the card — level with the Hunt card's
   fee row. The globe canvas is absolutely positioned to the slot, so growing
   this flowed wrapper only repositions the stats; it does not affect render.
   The caption keeps its natural height (flex consumes leftover space only),
   so it can never be pushed off-screen. */
.ssdesk .slot-globe > * > *:nth-child(2){flex:1 1 auto!important;max-height:none!important;min-height:0!important}
.ssdesk .slot-globe > * > *:nth-child(2) > *{max-height:none!important}
/* v2.0.x: the mounted PulsePanel's own "⟲ rebuild pulse" row. The panel is
   forced to inset:0 inside .slot-globe, which would bury this last child at the
   clipped bottom edge. Pin it into the visible bottom-right corner instead so
   desktop matches mobile. zIndex keeps it above the canvas; pointer-events
   re-enabled on the row only. */
.ssdesk .slot-globe .ss-rebuild-row{position:absolute!important;right:12px!important;bottom:8px!important;margin:0!important;width:auto!important;z-index:6!important;inset:auto!important;height:auto!important}
/* the mounted PulsePanel renders a rotated "100% SOLO" stamp + text overlays
   absolutely-positioned; on desktop they bleed over the Miners box below. Keep
   ONLY the canvas — hide any non-canvas positioned children in the globe slot.
   NOTE: do NOT force canvas display:block here. The globe + mesh canvases toggle
   via their inline display style (globe shows block else none; mesh the inverse).
   Forcing block kept the globe canvas visible in mesh mode, showing its frozen
   last frame under the mesh. Leaving display to the inline toggle makes desktop
   behave exactly like the card/mobile layout, where the switch is clean. */
/* desktop hunt slot: keep ONLY the NonceField canvas — the mounted HuntPanel's
   PER-BLOCK ODDS header + BLOCK REWARD strip duplicate (and clip against) the
   desktop hunt-face readout below. Force the canvas to fill the slot. */
.ssdesk .slot-hunt canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;object-fit:cover}
.ssdesk .slot-hunt canvas[data-hunt-field]{bottom:auto!important;height:calc(100% - var(--hunt-foot,36px))!important}   /* 3.9.55: over its two lines of words */
/* hide the HuntPanel's text rows inside the slot so only the canvas shows.
   The panel content is: [odds-header row][nonce canvas][block-reward strip].
   We keep the wrapper that contains the canvas; hide the odds-header text row.
   v1.11.66: the Expected/Yearly/Daily/Sats stat grid (div:last-child) is no
   longer hidden — the user wants it on desktop too, level with the Pulse card's
   Pools/Hashrate/Miners row. Both panels flex-grow their canvas/globe area, so
   the bottom rows bottom-out together. */
.ssdesk .slot-hunt > * > * > div:first-child > div:first-child{visibility:hidden!important}
.ssdesk .pulse-read{display:flex;width:100%}.ssdesk .pulse-read .pr{flex:1;text-align:center;padding:0 5px;border-left:1px solid var(--hair)}.ssdesk .pulse-read .pr:first-child{border-left:0}
.ssdesk .pulse-read .prl{font-family:var(--fd);font-size:.44rem;letter-spacing:.1em;text-transform:uppercase;color:var(--text-2)}
.ssdesk .pulse-read .prv{font-family:var(--fd);font-size:.78rem;font-weight:700;color:var(--amber)}
.ssdesk .hunt-face{width:100%;flex:0 0 auto;display:flex;flex-direction:column;gap:4px;margin-top:4px}
.ssdesk .hf-reward{display:flex;align-items:baseline;justify-content:space-between}.ssdesk .hf-reward .lbl{font-family:var(--fd);font-size:.48rem;letter-spacing:.12em;text-transform:uppercase;color:var(--text-2)}
.ssdesk .hf-sub{font-family:var(--fm);font-size:.54rem;color:var(--text-2)}.ssdesk .hf-sub b{color:var(--text-1)}.ssdesk .hf-sub .fee{color:var(--cyan)}
.ssdesk .hf-fees{display:flex}.ssdesk .hf-fees .ft{flex:1;text-align:center;border-left:1px solid var(--hair);padding:1px 0}.ssdesk .hf-fees .ft:first-child{border-left:0}
.ssdesk .hf-fees .ftl{font-family:var(--fd);font-size:.44rem;text-transform:uppercase}.ssdesk .hf-fees .ftl.fast{color:var(--green)}.ssdesk .hf-fees .ftl.mid{color:var(--amber)}.ssdesk .hf-fees .ftl.low{color:var(--text-2)}
.ssdesk .hf-fees .ftv{font-family:var(--fd);font-size:.72rem;font-weight:700;color:var(--text-1)}.ssdesk .hf-fees .ftu{font-family:var(--fm);font-size:.44rem;color:var(--text-2)}
.ssdesk .hf-odds{display:flex;border-top:1px solid var(--hair);padding-top:3px}.ssdesk .hf-odds .o{flex:1;text-align:center;border-left:1px solid var(--hair)}.ssdesk .hf-odds .o:first-child{border-left:0}
.ssdesk .hf-odds .ol{font-family:var(--fd);font-size:.44rem;text-transform:uppercase;color:var(--text-2)}.ssdesk .hf-odds .ov{font-family:var(--fd);font-size:.68rem;font-weight:700;color:var(--cyan)}

.ssdesk .crew{display:grid;grid-template-columns:repeat(auto-fill,minmax(156px,1fr));grid-auto-rows:max-content;align-content:start;gap:6px 12px;min-height:0;overflow-y:auto;flex:1;padding-right:2px}
/* 3.9.30: at Christmas the Crew takes only the room its rigs need, and the tree the rest */
.ssdesk .has-tree .crew{flex:0 1 auto}
/* 3.9.46: a few miners fill it, larger (crew-fit.js) */
.ssdesk .crew[data-fit]{align-content:space-evenly}.ssdesk .crew[data-fit] .mi{zoom:var(--k,1)}
.ssdesk .miner{cursor:pointer;border-radius:7px;padding:5px 7px;transition:background .15s,box-shadow .15s;container:miner/inline-size;min-width:0}
/* 3.9.33: the miner's picture beside its name and numbers */
.ssdesk .miner .mi{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:4px 7px}
.ssdesk .miner .art{grid-row:1/3}.ssdesk .miner .uptime{grid-column:1/-1;margin-top:0}
@container miner (max-width:159px){.ssdesk .miner .mi{column-gap:6px}.ssdesk .miner .art{width:28px!important;height:28px!important}}
@container miner (max-width:215px){.ssdesk .tele.gone .since{display:none}.ssdesk .miner .hash [data-sign]{font-size:0}.ssdesk .miner .hash [data-sign]::after{content:attr(data-sign);font-size:.66rem}}
.ssdesk .miner:hover{background:rgba(var(--amber-rgb),0.06);box-shadow:inset 0 0 0 1px rgba(var(--amber-rgb),0.18)}
.ssdesk .miner .top{display:flex;align-items:center;gap:6px}
.ssdesk .miner .dot{width:6px;height:6px;border-radius:50%;background:var(--green);box-shadow:0 0 6px var(--green);flex:none}.ssdesk .miner.off .dot{background:var(--red);box-shadow:0 0 6px var(--red)}
.ssdesk .miner .nm{font-family:var(--fd);font-size:.58rem;font-weight:700;color:var(--text-1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.ssdesk .miner .hash{margin-left:auto;font-family:var(--fd);font-size:.62rem;color:var(--amber);flex-shrink:0}
.ssdesk .tele{display:grid;grid-template-columns:repeat(4,auto);justify-content:space-between;gap:2px;border-top:1px solid rgba(var(--amber-rgb),0.06);padding-top:3px}.ssdesk .tele.gone{display:flex;align-items:center;gap:6px;min-height:calc(1.158rem + 3px);box-sizing:border-box}.ssdesk .tele.gone>div{font-size:.48rem;text-align:start;white-space:nowrap;text-overflow:ellipsis;min-width:0}.ssdesk .miner .ls-remove{padding:1px 6px;font-size:.46rem;border-radius:4px}.ssdesk .miner .ls-remove::after{inset:-5px -4px}
.ssdesk .tele div{font-size:.42rem;color:var(--text-2);text-align:center;line-height:1.2;overflow:hidden}.ssdesk .tele b{display:block;font-family:var(--fd);font-size:.54rem;color:var(--text-1);white-space:nowrap}.ssdesk .tele .ok b{color:var(--green)}.ssdesk .tele .cool b{color:var(--mild)}.ssdesk .tele .warm b{color:var(--warm)}.ssdesk .tele .hot b{color:var(--red)}
.ssdesk .uptime{display:flex;height:5px;gap:1px;margin-top:4px;width:100%;min-width:0}.ssdesk .uptime i{flex:1 1 0;min-width:0;border-radius:.5px;background:var(--bg-deep)}.ssdesk .uptime i.on{background:rgba(var(--up-rgb,57,255,106),0.65)}.ssdesk .uptime i.dn{background:rgba(var(--down-rgb,232,67,67),0.7)}

.ssdesk .col{padding:0 12px;border-left:1px solid var(--hair);min-width:0}.ssdesk .col:first-child{padding-left:0;border-left:0}
.ssdesk .col .ch{font-family:var(--fd);font-size:.5rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--amber);margin-bottom:7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ssdesk .dl{display:flex;justify-content:space-between;align-items:baseline;padding:3px 0;font-size:.62rem;gap:4px}.ssdesk .dl+.dl{border-top:1px solid rgba(var(--amber-rgb),0.06)}
.ssdesk .dl .k{color:var(--text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ssdesk .dl .v{color:var(--text-1);font-weight:500;font-family:var(--fd);white-space:nowrap;flex-shrink:0}
.ssdesk .status{display:flex;flex-direction:row;flex-wrap:wrap;gap:6px 16px}.ssdesk .st{display:flex;align-items:center;gap:6px;font-size:.56rem;color:var(--text-2)}
.ssdesk .st .dot{width:6px;height:6px;border-radius:50%;background:var(--green);box-shadow:0 0 6px var(--green);flex:none}.ssdesk .st.warn .dot{background:var(--warm);box-shadow:0 0 6px var(--warm)}.ssdesk .st.bad .dot{background:var(--red);box-shadow:0 0 6px var(--red)}
.ssdesk .barrow{display:flex;align-items:center;gap:5px;padding:2px 0;font-size:.56rem}.ssdesk .barrow .nm{color:var(--text-1);font-family:var(--fd);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}.ssdesk .barrow .ct{color:var(--amber);font-family:var(--fd);font-weight:700;flex-shrink:0}
.ssdesk .solo{font-size:.42rem;color:var(--amber);border:1px solid var(--amber);padding:0 3px;margin-left:4px}
/* v1.12.x Vitals visuals */
.ssdesk .dbar{display:flex;align-items:center;gap:6px;padding:3px 0;font-size:.56rem}
.ssdesk .dbar .dgem{width:17px;height:17px;margin:-4px -1px;flex:none}
.ssdesk .dbar .dnm{color:var(--text-1);font-family:var(--fd);flex:0 0 42%;min-width:0}.ssdesk .dbar .solo{flex:none;margin:0}
.ssdesk .dbar .dtrack{flex:1;height:6px;background:var(--bg-deep);border-radius:3px;overflow:hidden;min-width:0}
.ssdesk .dbar .dtrack i{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,rgba(0,255,209,.3),var(--cyan))}
.ssdesk .dbar .dtrack i.hot{background:linear-gradient(90deg,rgba(var(--amber-rgb),.4),var(--amber));box-shadow:0 0 6px rgba(var(--amber-rgb),.5)}
.ssdesk .dbar .dval{color:var(--text-2);font-family:var(--fm);font-size:.52rem;flex:none}
.ssdesk .accbar{display:flex;height:8px;border-radius:4px;overflow:hidden;margin-top:9px;background:var(--bg-deep)}
.ssdesk .accbar i.acc{background:linear-gradient(90deg,rgba(57,255,106,.5),var(--green))}
.ssdesk .accbar i.rej{background:var(--red)}
.ssdesk .lchip{display:inline-block;width:7px;height:7px;border-radius:2px;margin-right:5px;vertical-align:middle;flex:none}

.ssdesk .gauges{display:grid;grid-template-columns:repeat(7,1fr);gap:8px;flex:1;align-content:center}
.ssdesk .gauge{display:flex;flex-direction:column;align-items:center;gap:3px}.ssdesk .gauge svg{width:100%;max-width:84px}
.ssdesk .gauge .gw{font-family:var(--fd);font-size:.5rem;letter-spacing:.08em;color:var(--text-2);text-transform:uppercase}
.ssdesk .gauge .gv{white-space:nowrap;font-family:var(--fd);font-size:.74rem;font-weight:700;color:var(--text-1)}.ssdesk .gauge .gp{font-family:var(--fd);font-size:.62rem;font-weight:700;color:var(--amber)}
.ssdesk .spswins{display:flex;flex-direction:column;justify-content:center;gap:10px;flex:1}
.ssdesk .spsrow{display:flex;align-items:center;gap:10px}.ssdesk .spsrow .sl{font-family:var(--fd);font-size:.6rem;font-weight:700;color:var(--text-2);width:34px}
.ssdesk .spsrow .sbar{flex:1;height:8px;background:var(--bg-deep);border-radius:4px;overflow:hidden}.ssdesk .spsrow .sbar i{display:block;height:100%;background:linear-gradient(90deg,rgba(0,255,209,.4),var(--cyan))}
.ssdesk .spsrow .sv{font-family:var(--fd);font-size:.72rem;font-weight:700;color:var(--cyan);min-width:64px;white-space:nowrap;font-variant-numeric:tabular-nums;text-align:end}
.ssdesk .tschart{width:100%;display:block}.ssdesk .tschart svg{display:block;width:100%;height:100%}
.ssdesk .tsc-cap{display:flex;justify-content:space-between;align-items:baseline;font-family:var(--fd);font-size:9px;letter-spacing:.04em;padding:3px 2px 0;margin-top:2px}.ssdesk .tsc-cap .lo,.ssdesk .tsc-cap .hi{color:var(--text-3);opacity:.8}.ssdesk .tsc-cap .now{font-weight:700;font-size:11px}
.ssdesk .donutwrap{container-type:inline-size;flex:1;display:flex;flex-direction:column;justify-content:center}.ssdesk .donutin{display:flex;align-items:center;gap:14px;gap:clamp(8px,5cqw,14px);justify-content:center}
.ssdesk .donut-cg{position:relative;width:96px;height:96px;width:clamp(54px,40cqw,104px);height:clamp(54px,40cqw,104px);flex:none}
.ssdesk .donut-ring{width:100%;height:100%;border-radius:50%}
.ssdesk .donut-hole{position:absolute;inset:22%;border-radius:50%;background:var(--bg-void);display:flex;flex-direction:column;align-items:center;justify-content:center}
.ssdesk .donut-hole .dn-tot{font-family:var(--fd);font-size:1.3rem;font-weight:700;color:var(--text-1);line-height:1}
.ssdesk .donut-hole .dn-lbl{font-family:var(--fd);font-size:.45rem;letter-spacing:.1em;color:var(--text-3);text-transform:uppercase}
.ssdesk .donutlegend{display:flex;flex-direction:column;gap:7px;min-width:0}.ssdesk .dlg{display:flex;align-items:center;gap:7px;font-size:.64rem;color:var(--text-2);min-width:0}.ssdesk .dlg .lc-cut{min-width:0}.ssdesk .dlg .sw{width:9px;height:9px;border-radius:2px;flex:none}.ssdesk .dlg b{flex:none}.ssdesk .dlg b{color:var(--text-1);font-family:var(--fd);margin-left:3px}

.ssdesk .wtable{width:100%;border-collapse:collapse;font-size:.62rem}
.ssdesk .wtable th{font-family:var(--fd);font-size:.5rem;letter-spacing:.1em;text-transform:uppercase;color:var(--text-2);text-align:left;padding:5px 8px;border-bottom:1px solid var(--border-hot);position:sticky;top:0;background:var(--bg-surface);cursor:pointer;user-select:none;white-space:nowrap}
.ssdesk .wtable th:hover{color:var(--amber)}.ssdesk .wtable th .sortcaret{opacity:.6;font-size:.8em;margin-left:3px;color:var(--amber)}
.ssdesk .wtable td{padding:5px 8px;border-bottom:1px solid rgba(var(--amber-rgb),.07);font-family:var(--fm);color:var(--text-1);white-space:nowrap}
.ssdesk .wtable td.nm{font-family:var(--fd);font-weight:700}.ssdesk .wtable td.hr{color:var(--amber);font-family:var(--fd);font-weight:700}
.ssdesk .wtable tr.off td{opacity:.45}.ssdesk .wtable tbody tr{cursor:pointer}.ssdesk .wtable tbody tr:hover td{background:rgba(var(--amber-rgb),.05)}
.ssdesk .wtable .cell-hot{color:var(--red)!important;font-weight:700}.ssdesk .wtable .cell-warm{color:var(--warm)!important}
.ssdesk .wtable tfoot td{border-top:1px solid var(--border-hot);border-bottom:0;font-family:var(--fd);color:var(--text-2);font-size:.58rem;letter-spacing:.06em;padding-top:6px;background:var(--bg-surface)}.ssdesk .wtable tfoot td b{color:var(--amber)}

.ssdesk .effortwrap{flex:1;display:flex;align-items:flex-end;gap:5px;min-height:0;padding-top:8px}
.ssdesk .ebar{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;justify-content:flex-end;height:100%}
.ssdesk .ebar .col2{width:100%;border-radius:2px 2px 0 0;min-height:3px}.ssdesk .ebar .pct{font-family:var(--fd);font-size:.52rem;font-weight:700}.ssdesk .ebar .lab{font-family:var(--fd);font-size:.46rem;color:var(--text-3)}
.ssdesk .effort-note{font-size:.55rem;color:var(--text-3);line-height:1.5;margin-top:6px}
.ssdesk .rejtrend{flex:1;display:flex;flex-direction:column;justify-content:center;gap:9px}
.ssdesk .rejrow{display:flex;align-items:center;gap:8px;font-size:.6rem}.ssdesk .rejrow .rl{font-family:var(--fd);width:62px;color:var(--text-2);text-transform:uppercase;letter-spacing:.06em;font-size:.52rem}
.ssdesk .rejrow .rbar{flex:1;height:7px;background:var(--bg-deep);border-radius:4px;overflow:hidden}.ssdesk .rejrow .rbar i{display:block;height:100%;border-radius:4px}
.ssdesk .rejrow .rv{font-family:var(--fd);width:36px;text-align:right;color:var(--text-1);font-weight:700}

.ssdesk .pagedots{display:flex;align-items:center;gap:0;flex:none}
.ssdesk .pagedots i{width:16px;height:22px;display:flex;align-items:center;justify-content:center;cursor:pointer}.ssdesk .pagedots i::before{content:"";width:7px;height:7px;border-radius:50%;background:rgba(var(--amber-rgb),.34);transition:width .2s}
.ssdesk .pagedots i:hover::before{background:rgba(var(--amber-rgb),.7)}.ssdesk .pagedots i.on{width:28px}.ssdesk .pagedots i.on::before{width:18px;border-radius:4px;background:var(--amber);box-shadow:0 0 8px rgba(var(--amber-rgb),.8)}
.ssdesk .nav{width:38px;height:30px;margin:-6px 0;display:flex;align-items:center;justify-content:center;cursor:pointer;background:none;border:none;color:var(--amber);font-size:17px;line-height:1;opacity:.75;transition:opacity .18s;user-select:none;-webkit-user-select:none}
.ssdesk .nav:hover{opacity:1}.ssdesk .nav:disabled{opacity:.18;cursor:default}

/* clickable trend avg cells */
.ssdesk .avg.clk-avg{cursor:pointer;border-radius:5px;padding:1px;transition:background .12s}
.ssdesk .avg.clk-avg:hover{background:rgba(var(--amber-rgb),.08)}
.ssdesk .avg.clk-avg.on{background:rgba(var(--amber-rgb),.12);box-shadow:inset 0 0 0 1px rgba(var(--amber-rgb),.3)}
/* compact segmented trend control */
.ssdesk .fp-seg{display:flex;gap:2px;flex:none}
.ssdesk .fp-seg span{font-family:var(--fd);font-size:.46rem;font-weight:700;letter-spacing:.04em;padding:2px 4px;border-radius:4px;border:1px solid var(--border-hot);color:var(--text-2);cursor:pointer;transition:all .12s}
.ssdesk .fp-seg span:hover{color:var(--amber)}
.ssdesk .fp-seg span.on{color:var(--amber);background:rgba(var(--amber-rgb),.12);box-shadow:inset 0 0 0 1px rgba(var(--amber-rgb),.3)}
/* health card mount (real HealthStatusCard) */
.ssdesk .health-col{overflow:hidden}
.ssdesk .health-mount{min-height:0;overflow:hidden;flex:1}
.ssdesk .health-mount>*{background:transparent!important;border:none!important;box-shadow:none!important;padding:0!important;height:auto!important}
.ssdesk .sv-rng span{cursor:pointer}

/* expand button on pulse/hunt labels */
.ssdesk .zlabel-row{display:flex;align-items:center;justify-content:space-between}
.ssdesk .tap-open{display:inline-flex;align-items:center;gap:6px;transition:color .15s}
.ssdesk .tap-open:hover{color:var(--amber)}
.ssdesk .tap-hint{font-size:.82em;color:var(--amber);opacity:.7;letter-spacing:.1em}
.ssdesk .tap-hint-right{margin-left:auto;margin-right:8px;transition:opacity .15s}
.ssdesk .tap-hint-right:hover{opacity:1}
.ssdesk .expand-btn{background:rgba(var(--amber-rgb),.08);border:1px solid var(--border-hot);color:var(--amber);cursor:pointer;font-size:.7rem;line-height:1;border-radius:5px;padding:2px 7px;flex:none;transition:background .12s}
.ssdesk .expand-btn:hover{background:rgba(var(--amber-rgb),.2)}

/* fullscreen overlay for globe / hunt */
.ssdesk .fs-overlay{position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.82);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:3vh 3vw}
.ssdesk .fs-inner{width:min(1100px,94vw);height:min(86vh,820px);background:linear-gradient(180deg,var(--bg-raised),var(--bg-surface));border:1px solid var(--border-hot);border-radius:16px;box-shadow:0 30px 80px rgba(0,0,0,.7);display:flex;flex-direction:column;overflow:hidden}
.ssdesk .fs-head{display:flex;align-items:center;justify-content:space-between;padding:12px 18px;border-bottom:1px solid var(--hair);font-family:var(--fd);font-size:.8rem;letter-spacing:.12em;text-transform:uppercase;color:var(--amber);flex:none}
.ssdesk .fs-close{background:none;border:none;color:var(--text-2);cursor:pointer;font-size:1.3rem;line-height:1}
.ssdesk .fs-stage{flex:1;min-height:0;position:relative;display:flex;align-items:center;justify-content:center;padding:14px;overflow:hidden}
.ssdesk .fs-stage>*{position:relative!important;width:100%!important;height:100%!important;background:transparent!important;border:none!important;box-shadow:none!important;padding:0!important;margin:0!important}
/* 3.9.55: on a phone held sideways it takes the whole screen, and the Hunt's numbers, which had the picture lying over them, can be scrolled to */
@media (max-height:560px){.ssdesk .fs-overlay{padding:6px}.ssdesk .fs-inner{width:100%;height:100%;border-radius:12px}.ssdesk .fs-head{padding:7px 14px}.ssdesk .fs-stage{padding:8px 12px}
.ssdesk .fs-stage.fs-hunt{align-items:flex-start;overflow-y:auto;-webkit-overflow-scrolling:touch}.ssdesk .fs-stage.fs-hunt>*{height:auto!important}.ssdesk .fs-stage.fs-hunt [data-hunt-view]{height:clamp(150px,46vh,240px)!important;max-height:240px!important}}
`;

/* ---------- AppHead (real ticker in marquee slot) ---------- */
function AppHead({ page, state, connected, zmqOk, strikes, ticker, now, onOpenSettings }){
  const [says, color] = stateWord(state);       // 3.9.71: as on a phone. It said RUNNING whatever happened, and LIVE with the pool gone
  const statusTxt = page===1?_tt('The Field'):page===2?_tt('Intel'):page===3?_tt('Pool Internals'):page===4?_tt('Luck & Analytics'):page===5?_tt('Trophy room'):_tt(says);
  const zmqTxt = page===1?_tt('census'):page===2?_tt('node'):page===3?(IS_CASH?'asicseer':'ckpool'):page===4?_tt('stats'):page===5?'Pulse':`ZMQ ${zmqOk?'●':'○'}`;
  return (
    <div className="apphead">
      <div className="ah-left">
        <img className="ah-pick" src={IS_CASH?'/cash-logo.svg':'/pickaxe-icon.png'} alt="" draggable={false}/>
        <span className="ah-wordmark" lang="en">{_tt('LoneStrike')}</span><span className="ah-div"/>
        <span className="ah-status" style={page===0?{color,textShadow:`0 0 6px ${color}`,animation:says==='Mining'?undefined:'none'}:undefined}>{statusTxt}</span>
        <span className="ah-zmq">{zmqTxt}</span>
        <span className="ah-strikes">{page===0?<>{_tt('STRIKES')} <b>{strikes}</b></>:<>{_tt('PAGE')} <b>{page+1} / 6</b></>}</span>
      </div>
      <div className="ah-mq">{ticker}</div>
      <div className="ah-right">
        <div className="ah-clock"><span className="lv" style={connected?undefined:{color:'var(--text-2)',textShadow:'none'}}><Hushed tt={_tt}/>{connected?_tt('LIVE'):_tt('RECONNECTING')}</span><span className="tm">{now.toLocaleTimeString('en-US',{hourCycle:'h23'})}</span></div>
        <button className="ah-gear" title={_tt("Settings")} onClick={onOpenSettings}>⚙</button>
      </div>
    </div>
  );
}

/* ---------- Crew tile grid (real workers) ---------- */
function Crew({ workers, care, aliases, displayName, onWorkerClick }){
  const list=(workers||[]).slice(0,60), n=list.length;
  const box=useRef(null);
  useLayoutEffect(()=>{
    const el=box.current; if(!el) return undefined;
    let seen=''; const size=()=>`${el.clientWidth}x${el.clientHeight}`, fit=()=>{ fitCrew(el,n); seen=size(); };
    fit();
    if(typeof ResizeObserver==='undefined') return undefined;
    const ro=new ResizeObserver(()=>{ if(size()!==seen) fit(); }); ro.observe(el);
    // the letters came late (a first visit): the tiles are higher with them
    const fonts=document.fonts; if(fonts&&fonts.addEventListener) fonts.addEventListener('loadingdone',fit);
    return ()=>{ ro.disconnect(); if(fonts&&fonts.removeEventListener) fonts.removeEventListener('loadingdone',fit); };
  },[n]);
  return (
    <div className="crew" ref={box}>
      {list.map((w,i)=>{
        const live=w.live||{}; const on=(w.hashrate||0)>0 && w.status!=='offline';
        const tC=Number.isFinite(live.tempC)?Math.round(live.tempC):null;
        const lim=tempFor(w.name),tcls=tC==null?'':tC>=lim.red?'hot':tC>=lim.amber?'warm':tC>=lim.amber-5?'cool':'ok';
        const fan=Number.isFinite(live.fanPct)?Math.round(live.fanPct)+'%':(Number.isFinite(live.fanRpm)?fmtNum(live.fanRpm):'—');
        const fw=(live.firmwareVersion||w.minerVendor||'—').toString().split(' ')[0];
        const done=(w.shares||0)+(w.rejected||0), rate=done>0?(w.shares||0)/done:null, acc=rate==null?'—':(rate>=0.9995?'100':(rate*100).toFixed(1))+'%';      // 3.9.62: it read w.acceptRate, which the server never sent
        const SLOTS=96; const samples=(Array.isArray(w.statusHistory)?w.statusHistory:[]).filter(Boolean).slice(-SLOTS); const ph=SLOTS-samples.length;
        const name=(displayName?displayName(w.name,aliases):w.name)||'—';
        return (
          <div key={w.name||i} className={`miner${on?'':' off'}`} onClick={()=>onWorkerClick&&onWorkerClick(w)} title={w.minerType||''}><div className="mi">
            <MinerArt w={on?w:{...w,status:'offline'}} size={34} className="art"/>
            <div className="top"><span className="dot"/><Sv2Tag w={w}/><span className="nm">{name}</span><CareOften care={care} name={w.name} tt={_tt}/><span className="hash">{on?hrShort(w.hashrate):<OffWord care={care} name={w.name} tt={_tt} none="off"/>}</span></div>
            {w.status==='offline'?<div className="tele gone"><div><span className="since">{_tt('last share')} </span><LastShare w={w} ago/></div><RemoveMiner w={w} name={name} care={care} tt={_tt}/></div>:<div className="tele"><div className={tcls}><b>{tC!=null?tC+'°':'—'}</b>{_tt('temp')}</div><div><b>{fan}</b>{_tt('fan')}</div><div><b>{fw}</b>{_tt('fw')}</div><div><b>{acc}</b>{_tt('acc')}</div></div>}
            <div className="uptime" title={_tt('Last 24 hours: green was online, red offline')}>{Array.from({length:SLOTS}).map((_,j)=>{const isPh=j<ph;const s=isPh?null:samples[j-ph];const cls=isPh?'':(s&&s.status==='online'?'on':'dn');return <i key={j} className={cls}/>;})}</div>
          </div></div>
        );
      })}
      {list.length===0 && <div style={{gridColumn:'1/-1',display:'flex',alignItems:'center',justifyContent:'center',color:'var(--text-3)',fontFamily:'var(--fd)',fontSize:'.6rem'}}>{_tt('No miners connected yet.')}</div>}
    </div>
  );
}

/* ---------- Fleet comparison table (real workers) ---------- */
function FleetTable({ workers, aliases, displayName, onWorkerClick }){
  const [sortKey,setSortKey]=useState('hashrate');
  const [sortDir,setSortDir]=useState(-1);
  const rows=useMemo(()=>(Array.isArray(workers)?workers:[]).map(w=>{
    const live=w.live||{};
    return {
      w, name:(displayName?displayName(w.name,aliases):w.name)||'—', type:w.minerType||'',
      hashrate:w.hashrate||0, asic:Number.isFinite(live.tempC)?Math.round(live.tempC):null,
      vr:Number.isFinite(live.vrTempC)?Math.round(live.vrTempC):null,
      fan:Number.isFinite(live.fanRpm)?live.fanRpm:null,
      boards:Array.isArray(live.tempDetails)&&live.tempDetails.length?live.tempDetails.map(td=>Math.round(td.tempC)).join('·'):'—',
      best:w.bestshare||0, diff:w.shareEvents?.lastDiff||w.diff||0, lim:tempFor(w.name), fw:live.firmwareVersion||'—', up:live.uptimeSec,
      online:(w.hashrate||0)>0 && w.status!=='offline',
    };
  }),[workers,aliases,displayName]);
  const sorted=useMemo(()=>[...rows].sort((a,b)=>{ let av=a[sortKey],bv=b[sortKey]; if(av==null)return 1; if(bv==null)return -1; if(typeof av==='string')return sortDir*String(av).localeCompare(String(bv)); return sortDir*((av||0)-(bv||0)); }),[rows,sortKey,sortDir]);
  const live=rows.filter(r=>r.online); const totHr=live.reduce((s,r)=>s+r.hashrate,0);
  const temps=live.map(r=>r.asic).filter(n=>n!=null); const avgT=temps.length?Math.round(temps.reduce((s,t)=>s+t,0)/temps.length):null; const maxT=temps.length?Math.max(...temps):null;
  const tcls=(t,lim)=>t==null?'':t>=lim.red?'cell-hot':t>=lim.amber?'cell-warm':'';      // each miner's own limits, as on its card
  const COLS=[['name',_tt('Worker')],['hashrate',_tt('Hashrate')],['asic',_tt('ASIC °C')],['vr',_tt('VR °C')],['fan',_tt('Fan RPM')],['boards',_tt('Boards (°C)')],['best',_tt('Best Ever')],['diff',_tt('Last Diff')],['fw',_tt('Firmware')],['up',_tt('Uptime')]];
  const sort=k=>{ if(k===sortKey)setSortDir(d=>-d); else {setSortKey(k);setSortDir(k==='name'?1:-1);} };
  return (
    <div style={{overflow:'auto',minHeight:0,flex:1}}>
      <table className="wtable">
        <thead><tr>{COLS.map(([k,l])=><th key={k} onClick={()=>sort(k)}>{l}{k===sortKey?<span className="sortcaret">{sortDir<0?'▼':'▲'}</span>:null}</th>)}</tr></thead>
        <tbody>
          {sorted.map((r,i)=>(
            <tr key={r.w.name||i} className={r.online?'':'off'} onClick={()=>onWorkerClick&&onWorkerClick(r.w)}>
              <td className="nm"><MinerArt w={r.online?r.w:{...r.w,status:'offline'}} size={20} style={{display:'inline-block',verticalAlign:'middle',margin:'-4px 6px -4px 0'}}/><Sv2Tag w={r.w} style={{marginRight:4,verticalAlign:'1px'}}/>{r.name}{r.type?<span style={{color:'var(--text-3)',fontSize:'.85em',marginLeft:4}}>{r.type}</span>:null}</td>
              <td className="hr">{r.hashrate>0?hrIn(r.hashrate):'—'}</td>
              <td className={tcls(r.asic,r.lim)}>{r.asic!=null?r.asic+'°':'—'}</td>
              <td className={tcls(r.vr,{amber:85,red:100})}>{r.vr!=null?r.vr+'°':'—'}</td>
              <td>{r.fan!=null?fmtNum(r.fan):'—'}</td>
              <td>{r.boards}</td>
              <td className="hr" style={{color:'var(--cyan)'}}>{r.best>0?hrShort(r.best):'—'}</td>
              <td>{r.diff>0?hrShort(r.diff):'—'}</td>
              <td>{r.fw}</td>
              <td>{fmtUptime(r.up)}</td>
            </tr>
          ))}
          {sorted.length===0 && <tr><td colSpan={10} style={{textAlign:'center',color:'var(--text-3)',padding:18}}>{_tt('No miners connected yet.')}</td></tr>}
        </tbody>
        {sorted.length>0 && <tfoot><tr>
          <td><b>{_tt('FLEET')}</b></td><td><b>{hrIn(totHr)}</b></td>
          <td colSpan={2}>{avgT!=null?<>{_tt('avg')} <b>{avgT}°</b> {_tt('· max')} <b className={live.some(r=>r.asic===maxT&&r.asic>=r.lim.red)?'cell-hot':''}>{maxT}°</b></>:'—'}</td>
          <td colSpan={2}>{live.length}/{rows.length} {_tt('online')}</td>
          <td colSpan={4}>{_tt('tap any rig for full single-rig telemetry')} →</td>
        </tr></tfoot>}
      </table>
    </div>
  );
}

/* ---------- Gauges (real hashrate windows) ---------- */
const GAUGES=[['1M','hr1m'],['5M','hr5m'],['15M','hr15m'],['1H','hr1h'],['6H','hr6h'],['1D','hr1d'],['7D','hr7d']];
function Gauges({ windows, bar }){
  const W=GAUGES;
  return (
    <div className="gauges">
      {W.map(([lab,key])=>{
        const v=windows?.[key],{pct:p,over,says}=bar(v||0);
        const r=34,c=Math.PI*r,off=c*(1-p/100);
        return (
          <div className="gauge" key={key}>
            <svg viewBox="0 0 80 48"><path d={"M6 44 A34 34 0 0 1 74 44"} fill="none" stroke="var(--bg-deep)" strokeWidth="7" strokeLinecap="round"/><path d="M6 44 A34 34 0 0 1 74 44" fill="none" stroke="var(--amber)" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off} style={{filter:'drop-shadow(0 0 4px rgba(var(--amber-rgb),.4))'}}/>{over&&<path d="M65.4 30L74.6 25M67 33.4L76.6 29.6" stroke="var(--bg-deep)" strokeWidth="2.4"/>}</svg>
            <div className="gw">{lab}</div><div className="gv">{Number.isFinite(v)?hrShort(v):'—'}</div><div className="gp">{ltr(says)}</div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Donut (real connection states) ---------- */
function Donut({ pool, workers }){
  // 3.9.43: the miners that are on, as on a phone. It took the disconnected off the engine's workers, which
  // don't include them: with six miners on and one that had left, it said 5
  const active=(workers||[]).filter(w=>w&&w.status!=='offline').length;
  const idle=pool?.idle||0, disc=pool?.disconnected||0; const real=active+idle+disc;
  const total=real||1;
  const segs=[[_tt('Active'),active,'var(--green)'],[_tt('Idle'),idle,'var(--warm)'],[_tt('Disconnected'),disc,'var(--red)']];
  let acc=0; const stops=real>0?segs.map(([,n,c])=>{const s=(acc/total)*100;acc+=n;const e=(acc/total)*100;return `${c} ${s}% ${e}%`;}).join(', '):`var(--bg-deep) 0% 100%`;
  return (
    <div className="donutwrap"><div className="donutin">
      <div className="donut-cg">
        <div className="donut-ring" style={{background:`conic-gradient(${stops})`}}/>
        <div className="donut-hole"><span className="dn-tot">{real}</span><FitLine className="dn-lbl lc-cut" least={0.8} hide style={{width:'88%',textAlign:'center'}}>{_tt('workers')}</FitLine></div>
      </div>
      <div className="donutlegend">
        <div className="dlg"><span className="sw" style={{background:'var(--green)'}}/><FitLine least={0.6} beside={String(active).length}>{_tt('Active')}</FitLine><b>{active}</b></div>
        <div className="dlg"><span className="sw" style={{background:'var(--warm)'}}/><FitLine least={0.6} beside={String(idle).length}>{_tt('Idle')}</FitLine><b>{idle}</b></div>
        <div className="dlg"><span className="sw" style={{background:'var(--red)'}}/><FitLine least={0.6} beside={String(disc).length}>{_tt('Disconnected')}</FitLine><b>{disc}</b></div>
      </div>
    </div></div>
  );
}

let _tt = (s)=>s; // set each render by DesktopPages so DL labels translate
// a panel's title (3.9.54): on one line, in smaller letters where it has less room, and only then on two; what is said
// beside it only where that fits
const Title=({children,sub,or})=> <div className="zlabel zfit"><FitLine least={0.72} or={or} wrap>{children}</FitLine>{sub&&<FitLine className="lc-cut zsub" least={0.85} hide>{sub}</FitLine>}</div>;
// a name before its bar: whole, in smaller letters if need be. They were cut to six, seven or eight letters: "avalon-", "SpiderPo"
const Nm=({children,...p})=> <FitLine className="dnm lc-cut" least={0.72} {...p}>{children}</FitLine>;
const DL=(k,v,cls)=> <div className="dl"><FitLine className="k" least={0.68} beside={typeof v==='object'?'':String(v).length}>{_tt(k)}</FitLine><span className={`v ${cls||''}`}>{v}</span></div>;

/* ============================ MAIN ============================ */
export default function DesktopPages({
  cardComponents = {}, poolState, workers = [], aliases = {}, displayName,
  stratumHealth, ticker = null, onOpenSettings, openModal, onWorkerClick,
  connected = true, zmq = null, strikes = 0, lang = 'en', poolPin = null, crewTree = null,
  front = 0,                       // 3.9.31: a new value brings the first page up
  hunt = 0,                        // 3.9.41: and here the one with the Hunt
}){
  const tt = useMemo(()=>makeTT(lang),[lang]);
  _tt = tt;
  const narrow=useIsNarrow();
  const now=useNow();
  const [page,setPage]=useState(0);
  const [fsCard,setFsCard]=useState(null); // 'pulse' | 'hunt' | null — fullscreen overlay
  const [svRange,setSvRange]=useState('1H'); // strike-velocity window
  const [fpTrend,setFpTrend]=useState('live'); // firepower trend window
  const NP=6;
  const startX=useRef(null);
  const fitRef=useRef(null);
  const go=useCallback(p=>{setPage(Math.max(0,Math.min(NP-1,p)));},[]);
  useEffect(()=>{ if(front) go(0); },[front,go]);
  useEffect(()=>{ if(hunt) go(1); },[hunt,go]);
  const M=(name)=>()=>openModal&&openModal(name);

  useEffect(()=>{ const on=e=>{if(e.key==='ArrowRight')go(page+1);if(e.key==='ArrowLeft')go(page-1);}; window.addEventListener('keydown',on); return()=>window.removeEventListener('keydown',on); },[page,go]);
  useEffect(()=>{ const el=document.getElementById('ssdesk-css'); if(el)el.remove(); const s=document.createElement('style');s.id='ssdesk-css';s.textContent=CSS;document.head.appendChild(s); },[]);
  // 3.9.54: a narrower window shows the page of an 800 px wide one, smaller as a whole: a small phone on its side has
  // the same page as Gavin's, and there is one to look after instead of one for every phone
  const [shrink,setShrink]=useState(1);
  useEffect(()=>{
    const fit=()=>setShrink(Math.min(1,Math.round((window.innerWidth/WIDE)*1000)/1000));
    fit(); window.addEventListener('resize',fit); return()=>window.removeEventListener('resize',fit);
  },[]);

  if(narrow) return null;

  /* ---- real data ---- */
  const hr=poolState?.hashrate||{}, pool=poolState?.pool||{}, shares=poolState?.shares||{}, ns=poolState?.networkStats||{};
  const net=poolState?.network||{}, snap=poolState?.snapshots||{}, odds=poolState?.odds||{}, reward=poolState?.blockReward||{}, mp=poolState?.mempool||{}, retarget=poolState?.retarget||{}, luck=poolState?.luck||{};
  const blocks=Array.isArray(poolState?.netBlocks)?poolState.netBlocks:(Array.isArray(poolState?.blocks)?poolState.blocks:[]);
  const cur=hr.current||0;
  const windows=windowsOf(hr,pool), winBar=barScale(GAUGES.map(([,k])=>windows[k]||0),{usual:usualHr(hr.week)}), rented=GAUGES.some(([,k])=>winBar(windows[k]||0).over);      // 3.9.38: a rental's day no longer empties the other gauges
  const liveW=(workers||[]).filter(w=>(w.hashrate||0)>0 && w.status!=='offline').length, totW=(workers||[]).length;
  // 3.9.43: by its state, as the phone's badge has it: a ZMQ that missed a block, or can't connect, was "synced" here
  const zmqSays=zmqBadge(zmq||{}).text, zmqOk=zmqSays==='ZMQ'||zmqSays==='ZMQ WAITING';

  // firepower chart — mirror production HashrateChart: the 7D range pulls from
  // a SEPARATE weekly series (hr.week); shorter ranges time-filter hr.history
  // (which only holds recent samples). Using history for 7D = flat/empty chart.
  const hrHistFull=(Array.isArray(hr.history)?hr.history:[]).filter(h=>h&&Number.isFinite(h.hr));
  const hrWeek=(Array.isArray(hr.week)?hr.week:[]).filter(h=>h&&Number.isFinite(h.hr));
  // CARD-MODE MATCH: HashrateChart plots ONE consistent series — the recent
  // history (or the separate weekly series for 7D) — with a zero-based domain.
  // It does NOT re-slice into a different point-count per pill; that reslicing
  // was what caused the point count to jump (5 → 1440) on trend change, which
  // made the line "shoot off" and "cut/distort". The pills now just pick which
  // window AVERAGE is emphasized; the chart shape stays stable.
  const fpSource=fpTrend==='7D'?(hrWeek.length?hrWeek:hrHistFull):hrHistFull;
  // For sub-day windows, show the tail of history scaled to the window so the
  // curve still reflects that period, but always keep a real, consistent series.
  // 3.9.54: LIVE to 15M show the last hour, as on a phone. They had the whole day, and a rental of last night over it
  const fpCutMs={'live':3600e3,'1M':3600e3,'5M':3600e3,'15M':3600e3,'1H':3600e3,'6H':6*3600e3,'24H':24*3600e3,'7D':null}[fpTrend];
  const hrHistW=(fpCutMs==null)?fpSource:(()=>{
    const now=Date.now();
    const w=fpSource.filter(h=>h.ts&&(now-h.ts)<=fpCutMs);
    return w.length>=2?w:fpSource; // never synthesize — fall back to the real series
  })();
  const fpAvg=fpTrend==='live'?cur:(windows[avgKeyFor(fpTrend)]??cur);
  const hrHistRaw=hrHistW.map(h=>h.hr).filter(Number.isFinite);
  // Production smooths each window with a moving average (SMOOTH_WINDOW per range)
  // so the line is clean, not jagged. Mirror that.
  const FP_SMOOTH={'live':1,'1M':1,'5M':1,'15M':2,'1H':3,'6H':5,'24H':10,'7D':30}[fpTrend]||3;
  const hrHist=hrHistRaw.map((v,i)=>{const s=Math.max(0,i-FP_SMOOTH+1);const sl=hrHistRaw.slice(s,i+1);return sl.reduce((a,b)=>a+b,0)/sl.length;});
  // zero-based, and as high as your own miners (3.9.54, fire-scale.js): it went by the pool's averages, and after a
  // rental 7D left the line on the floor for a week
  const usual=usualHr(hr.week), fpScale=fireScale(hrHist,usual), fpHigh=Math.max(cur,fpScale.top), peak=Math.max(cur,fpScale.peak), fpLevel=fpHigh>0?Math.min(1,fpAvg/fpHigh):0;
  const fp=linePath(hrHist.map(v=>drawnAt(v,fpScale)), 400, 70, 6, Math.max(fpHigh,1)*fpScale.room);
  // Hashrate Stability — computed CLIENT-SIDE from hr.history (card mode does the
  // same via stabilityIndex; there is NO stabilityPct/stdDev/dips24h field).
  // 3.9.43: the last 24 hours, as the phone's "Hashrate, 7 days" gives it, without the hours of a rental. It said
  // 7 days over the day's points, and its chart followed the range picked for Firepower on the first page.
  const stabAll=hrHistFull.map(h=>h.hr), stabHome=usual>0?stabAll.filter(v=>v<4*usual):stabAll, stabSrc=stabHome.length>9?stabHome:stabAll;
  const stab=(()=>{
    const even=stabSrc.length>=5?steadiness(hrHistFull,usual):null;
    if(!even||!even.mean) return {pct:null,std:null,min:null,max:null,dips:null};
    return {pct:even.pct,std:even.sd,min:Math.min(...stabSrc),max:Math.max(...stabSrc),dips:stabSrc.filter(v=>v<even.mean*0.5).length}; // samples under half the mean
  })();
  const stabLine=stabSrc.map((v,i)=>{const l=stabSrc.slice(Math.max(0,i-9),i+1);return l.reduce((x,y)=>x+y,0)/l.length;});

  // strike velocity — window spsHistory by the selected range pill (1H/6H/24H).
  const spsNow=rateNow(shares.sps1m,shares.spsHistory),sps=spsNow||0,[spsN,spsUnit]=rateText(spsNow);
  const spsFull=(Array.isArray(shares.spsHistory)?shares.spsHistory:[]).filter(p=>p&&Number.isFinite(p.sps));
  const SV_WIN_MS={'1H':3600e3,'6H':6*3600e3,'24H':24*3600e3};
  const svCut=SV_WIN_MS[svRange]||3600e3;
  const spsWindowed=(()=>{const now=Date.now();const w=spsFull.filter(p=>p.ts&&(now-p.ts)<=svCut);return w.length?w:spsFull;})();
  // v1.11.65: was spsWindowed.slice(-96) — that kept only the last 96 RAW samples,
  // so 6H/24H collapsed to the same recent tail and never reached the older,
  // sparser samples. Match mobile exactly: cap at 140 and only downsample above
  // it. spsHistory is a non-uniform bounded buffer (~71 pts/1h, ~108/6h, ~131/24h),
  // all under 140 — so every windowed sample renders 1:1, identical to mobile.
  const SV_MAX_BARS=140;
  const svBucket=spsWindowed.length>SV_MAX_BARS?Math.ceil(spsWindowed.length/SV_MAX_BARS):1;
  const spsHist=svBucket<=1?spsWindowed:(()=>{const out=[];for(let i=0;i<spsWindowed.length;i+=svBucket){const sl=spsWindowed.slice(i,i+svBucket);out.push({ts:sl[Math.floor(sl.length/2)].ts,sps:sl.reduce((s,p)=>s+(p.sps||0),0)/sl.length});}return out;})();
  // 3.9.29: the phone chart's scale (strike-velocity.js, 3.9.27). This chart
  // still scaled to its tallest bar, so one burst of easy shares (miners
  // reconnecting) laid every other minute flat along the bottom; the burst
  // now reaches the top with a bright cap, and its tooltip gives its rate.
  const svSc=svScale(spsHist.map(p=>p.sps||0));
  // v1.12.x: match production mobile SV readouts — median (for coloring +
  // footer), per-bar anomaly color, and "each bar = N min".
  const svSorted=spsHist.map(p=>p.sps||0).filter(v=>v>0).sort((a,b)=>a-b);
  const svMedian=svSorted.length?svSorted[Math.floor(svSorted.length/2)]:(sps||0);
  // v1.11.65: derive minutes-per-bar from the real windowed timespan (was a
  // hardcoded {1H:1,6H:4,24H:11} that no longer matches the downsampled buckets).
  const svBarMin=(()=>{if(spsWindowed.length<2)return 1;const span=(spsWindowed[spsWindowed.length-1].ts-spsWindowed[0].ts)/60000;return Math.max(1,Math.round(span/Math.max(1,spsHist.length)));})();
  // 3.9.29: the phone chart's colors. Anomaly was the look's accent, the very
  // green of a normal bar in Cash and close to Offline's red in Christmas.
  const svColor=v=>SV_COLORS[svKind(v,svMedian)];
  const svFmt=v=>v>0?(v>=1?v.toFixed(1)+'/s':(v*60).toFixed(1)+'/m'):'—';

  // share stats
  // (3.9.62: the stale ones are refused, too: here they were left out, and page 5 gave another percentage for the same shares)
  const _ta=shares.acceptedCount||0, _tr=(shares.rejectedCount||0)+(shares.stale||0), _gt=_ta+_tr;
  const acc=_gt>0?((_ta/_gt)*100).toFixed(2)+'%':'—';
  const rej=_gt>0?((_tr/_gt)*100).toFixed(2)+'%':'—';
  // match mobile card thresholds: accept green only if >99.9% else amber; reject green<0.5, amber<2, red>=2
  const _accPct=_gt>0?(_ta/_gt)*100:100;
  const _rejPct=_gt>0?(_tr/_gt)*100:0;
  const accCls=_accPct>99.9?'green':'warm';
  const rejCls=_rejPct<0.5?'green':_rejPct<2?'warm':'red';

  // health flags
  const H=stratumHealth||{};
  // 3.9.21: Cash's services are asicseer-pool and its SV2 pool (it showed ckpool, stunnel and 'TLS :undefined');
  // a port the health check found down counts as down
  const portUp=(p)=>!(H.ports&&H.ports[p]&&H.ports[p].status==='down');
  const healthItems=IS_CASH
    ?[[_tt('API'),true],['asicseer-pool',portUp(LS_PORTS.main)],...(LS_PORTS.sv2Pubkey?[[_tt('SV2 pool'),portUp(LS_PORTS.sv2)]]:[]),[_tt('node RPC'),poolState?.nodeInfo?.connected!==false],[_tt('ZMQ synced'),zmqOk]]
    // 3.9.43: by the port checks here too. The API never sent the ckpool and tls flags these went by, so they were green whatever happened
    :[[_tt('API'),true],['ckpool',portUp(LS_PORTS.main)],['stunnel',portUp(LS_PORTS.tls)],['TLS :'+LS_PORTS.tls,portUp(LS_PORTS.tls)],[_tt('node RPC'),poolState?.nodeInfo?.connected!==false],[_tt('ZMQ synced'),zmqOk]];

  // top miners
  const topMiners=[...(workers||[])].filter(w=>(w.bestshare||0)>0).sort((a,b)=>(b.bestshare||0)-(a.bestshare||0)).slice(0,3);

  // closest calls
  const cc=Array.isArray(snap.closestCalls)?snap.closestCalls:[];
  // 3.9.43: how much of a block the closest was. It looked for a percentage the API doesn't send, and stayed empty
  const closest=cc[0]?.diff>0&&net.difficulty>0?smallPct(cc[0].diff/net.difficulty*100):'—';
  // the work done since the last block, and what each block you found took (as on the phone's Hot Streak)
  const round=Math.max(0,(shares.accepted||0)-(poolState?._sharesAtLastBlock||0));
  const efforts=(Array.isArray(snap.blockEffort)?snap.blockEffort:[]).filter(e=>e&&Number.isFinite(e.effortPct)).slice(0,6).reverse();
  const since=poolState?.shareStatsStartedAt>0?when(poolState.shareStatsStartedAt,{month:'short',day:'numeric'},lang):'';
  const power=fleetPower(workers);

  return (
    <div className="ssdesk" ref={fitRef}
      onTouchStart={e=>{startX.current=[e.touches[0].clientX,e.touches[0].clientY];}}
      onTouchEnd={e=>{if(startX.current==null)return;const t=e.changedTouches[0],dx=t.clientX-startX.current[0],dy=t.clientY-startX.current[1];if(Math.abs(dx)>60&&Math.abs(dx)>1.4*Math.abs(dy))go(dx<0?page+1:page-1);startX.current=null;}}>
      <div className="scaler"><div className="shrink" data-shrink={shrink<1?shrink:undefined} style={shrink<1?{width:`${100/shrink}%`,height:`${100/shrink}%`,transform:`scale(${shrink})`,transformOrigin:document.documentElement.dir==='rtl'?'top right':'top left'}:undefined}>
        <div className={`pages${page===1?' p2':page===2?' p3':page===3?' p4':page===4?' p5':page===5?' p6':''}`}>

          {/* ============ PAGE 1 — LIVE ============ */}
          <div className="viewport">
            <AppHead page={0} state={poolState} connected={connected} zmqOk={zmqOk} strikes={strikes} ticker={page===0?ticker:null} now={now} onOpenSettings={onOpenSettings}/>

            {/* BAND — left: Firepower stacked over Strike Velocity · right: Crew */}
            <div className="band b-live">
              <div className="live-left">
                <div className="panel">
                  <div className="zlabel zlabel-row">{tt('Firepower')} — {fpTrend==='live'?_tt('Live'):fpTrend.toUpperCase()}<div className="fp-seg">{['live','1M','5M','15M','1H','6H','24H','7D'].map(r=><span key={r} className={fpTrend===r?'on':''} onClick={()=>setFpTrend(r)}>{r==='live'?_tt('LIVE'):r}</span>)}</div></div>
                  <div className={`fp${isSteam()||part()?' fp-art':''}`}>
                    <div className="fp-top">{isSteam()?<div style={{width:'min(100%, 318px, 62vh)',flex:'none'}}><Readout {...figure(fpAvg)} size={.8} level={fpLevel}/></div>:part()?<div className="fp-look">{React.createElement(part().Hero,{...figure(fpAvg),lang,level:fpLevel})}</div>:<span className="fp-num goldnum">{figure(fpAvg).text}<span className="unit" style={{fontSize:'.5em'}}> {figure(fpAvg).unit}</span></span>}<FitLine className="fp-peak lc-cut" least={0.6} style={{textTransform:'uppercase',minWidth:0}} beside={figure(fpAvg).text.length} or={[`${_tt('Peak')} ${fmtHr(peak)}`]}>{`${_tt('Peak')} ${fmtHr(peak)} · ${_tt('LIVE')} ${liveW}/${totW}`}</FitLine></div>
                    <div className="fp-chart"><FireTowers scale={fpScale} n={hrHist.length}/><svg key={`fp-${fpTrend}`} viewBox="0 0 400 70" preserveAspectRatio="none" style={fadeOut(fpScale)||undefined}>{fp&&<><defs><linearGradient id="hrG" x1="0" y1="0" x2="0" y2="1">{FP_FILL_STOPS.map(s=><stop key={s.offset} offset={s.offset} stopColor={s.color} stopOpacity={s.opacity}/>)}</linearGradient></defs><path d={fp.fill} fill="url(#hrG)" style={{transition:'none'}}/><path d={fp.ln} fill="none" stroke="var(--amber)" strokeWidth="1.5" strokeOpacity="0.9" style={{transition:'none'}}/></>}</svg></div>
                  </div>
                </div>
                {/* While a hashrate rental mines, its card (components/mine, or in
                    LoneStrike Cash components/vault) takes Strike Velocity's slot; when it
                    ends the registry entry goes null and Strike Velocity returns.
                    Firepower and The Crew are never touched. */}
                {cardComponents['rental'] ? (
                  <div className="rent-slot">{cardComponents['rental']}</div>
                ) : cardComponents['yearreview'] ? (
                  // 3.9.23: New Year's week, the Year in Review takes Strike Velocity's slot
                  <div className="yr-slot">{cardComponents['yearreview']}</div>
                ) : (
                <div className="panel">
                  <div className="zlabel zlabel-row">{tt('Strike Velocity')}{spsHist.length>0&&<span className="sv-samples">{spsHist.length} {_tt('samples')}</span>}</div>
                  <div className="sv">
                    <div className="sv-top"><span className="sv-num">{spsN}<span className="unit" style={{fontSize:'.42em'}}> {_tt(spsUnit)}</span></span><div className="sv-rng">{['1H','6H','24H'].map(r=><span key={r} className={svRange===r?'on':''} onClick={()=>setSvRange(r)}>{r}</span>)}</div></div>
                    {spsHist.length===0
                      ? <div className="sv-empty">{cur>0?_tt('Collecting samples…'):_tt('NO MINERS')}</div>
                      : <div className="sv-hist">{spsHist.map((p,i)=>{const v=p.sps||0,cap=v>svSc.top;return <i key={i} className={cap?'cap':undefined} data-kind={svKind(v,svMedian)} title={svFmt(v)+(cap?' · '+_tt('above the scale'):'')} style={{height:`${cap?100:Math.max(3,(v/svSc.yMax)*100)}%`,background:svColor(v),...(cap?{boxShadow:'inset 0 3px 0 rgba(255,255,255,0.9)'}:null)}}/>;})}</div>}
                    <div className="sv-leg"><span>{_tt('Each bar = {n} min').replace('{n}', svBarMin)}</span><span><b data-kind="normal" style={{background:SV_COLORS.normal}}/>{_tt('normal')}</span><span><b data-kind="anomaly" style={{background:SV_COLORS.anomaly}}/>{_tt('anomaly')}</span><span><b data-kind="offline" style={{background:SV_COLORS.offline}}/>{_tt('offline')}</span><span className="sv-median">{_tt('median')} ≈ {svFmt(svMedian)}</span></div>
                  </div>
                </div>
                )}
              </div>
              <div className={crewTree ? 'panel has-tree' : 'panel'}>
                <div className="zlabel">{tt('The Crew · live telemetry')} · {liveW}/{totW} <CareCount care={poolState?.care} tt={tt}/></div>
                <Crew workers={workers} care={poolState?.care} aliases={aliases} displayName={displayName} onWorkerClick={onWorkerClick}/>
                {crewTree}
              </div>
            </div>
          </div>

          {/* ============ PAGE 2 — THE FIELD (Pulse | Hunt) ============ */}
          <div className="viewport field">
            <AppHead page={1} state={poolState} connected={connected} zmqOk={zmqOk} ticker={page===1?ticker:null} now={now} onOpenSettings={onOpenSettings}/>
            <div className="band b-field">
              <div className="panel">
                <div className="zlabel zlabel-row"><span className="tap-open" onClick={M('pulse')} title={_tt('Tap to see Strikers')} style={{cursor:'pointer'}}>{tt('Pulse')}</span><span className="tap-hint tap-hint-right" onClick={M('pulse')} style={{cursor:'pointer'}}>▸ {_tt('STRIKERS')}</span><button className="expand-btn" title={_tt("Expand globe")} onClick={()=>setFsCard('pulse')}>⤢</button></div>
                <div className="body">
                  <div className="slot-globe">{fsCard==='pulse'?null:cardComponents['pulse']||null}</div>
                </div>
              </div>
              <div className="panel">
                <div className="zlabel zlabel-row"><span className="tap-open" onClick={M('hunt')} title={_tt('Tap for the Reckoning')} style={{cursor:'pointer'}}>{tt('The Hunt')}</span><span className="tap-hint tap-hint-right" onClick={M('hunt')} style={{cursor:'pointer'}}>▸ {_tt('THE RECKONING')}</span><button className="expand-btn" title={_tt("Expand Hunt")} onClick={()=>setFsCard('hunt')}>⤢</button></div>
                <div className="body">
                  <div className="slot-hunt">{fsCard==='hunt'?null:cardComponents['hunt']||null}</div>
                </div>
              </div>
            </div>
          </div>

          {/* ============ PAGE 3 — INTEL (was Vitals) ============ */}
          <div className="viewport vitals">
            <AppHead page={2} state={poolState} connected={connected} zmqOk={zmqOk} ticker={page===2?ticker:null} now={now} onOpenSettings={onOpenSettings}/>

            {/* BAND 3 — 7 data cols (Stratum removed — ports live in the footer) */}
            <div className="band b-data b-data-7">
              <div className="col"><FitLine as="div" className="ch" least={0.7}>{tt('Bitcoin Network')}</FitLine>{DL(_tt('Difficulty'),net.difficulty?hrShort(net.difficulty):'—')}{DL(_tt('Hashrate')+(net.hashrateOver?' 7d':''),net.hashrate?hrShort(net.hashrate):'—')}{net.hashrateOver&&DL(_tt('Hashrate')+' 24h',hrShort(net.hashrateDay))}{DL(_tt('Mempool'),poolState?.nodeInfo?.mempoolCount!=null?fmtNum(poolState.nodeInfo.mempoolCount):'—')}{!IS_CASH&&DL(_tt('Retarget'),retarget.difficultyChange!=null?(retarget.difficultyChange>=0?'+':'')+retarget.difficultyChange.toFixed(1)+'%':'—',retarget.difficultyChange>=0?'red':'green')}</div>
              <div className="col"><FitLine as="div" className="ch" least={0.7}>{tt('Bitcoin Node')}</FitLine>{DL(_tt('Status'),poolState?.nodeInfo?.connected?_tt('LIVE'):poolState?.nodeInfo?_tt('Offline'):'—',poolState?.nodeInfo?.connected?'green':poolState?.nodeInfo?'red':'')}{DL(_tt('Height'),net.height!=null?fmtNum(net.height):'—')}{DL(_tt('Peers'),poolState?.nodeInfo?.peers!=null?fmtNum(poolState.nodeInfo.peers):'—')}{DL(_tt('ZMQ'),zmqOk?'● '+_tt('synced'):'○',zmqOk?'green':'')}</div>
              <div className="col"><FitLine as="div" className="ch" least={0.7}>{tt('Strikes')}</FitLine>{DL(_tt('Closest'),closest,'cyan')}{DL(_tt('Near-misses'),cc.length||0)}{DL(_tt('Workers'),`${liveW}/${totW}`)}{DL(_tt('Yours'),strikes,'amber')}</div>
              <div className="col"><FitLine as="div" className="ch" least={0.7}>{tt('Near Strikes')}</FitLine>{cc.length?(()=>{const netDiff=net.difficulty>0?net.difficulty:null;const top=Math.max(...cc.slice(0,4).map(c=>c.diff||0),1);return cc.slice(0,4).map((c,i)=>{const pct=netDiff?(c.diff/netDiff)*100:null;const w=Math.max(5,Math.min(100,((c.diff||0)/top)*100));const nm=((displayName?displayName(c.workerName,aliases):c.workerName)||'—');const st=pct!=null?classifyShareTier(pct):null;return <div className="dbar" key={i}>{st&&<Tier t={st} className="dgem" title={tt(st.label)}/>}<Nm>{nm}</Nm><span className="dtrack"><i className={i===0?'hot':''} style={{width:w+'%'}}/></span><span className="dval">{pct!=null?pct.toFixed(3)+'%':hrShort(c.diff)}</span></div>;});})():<div style={{fontSize:'.58rem',color:'var(--text-3)'}}>{_tt('No near-misses yet.')}</div>}</div>
              <div className="col"><FitLine as="div" className="ch" least={0.7}>{tt('Top Miners')}</FitLine>{topMiners.length?(()=>{const top=Math.max(...topMiners.map(w=>w.bestshare||0),1);return <>{topMiners.map((w,i)=>{const bw=Math.max(6,Math.min(100,((w.bestshare||0)/top)*100));const steam=isSteam()&&i<3,nm=(steam?'':(i+1)+'·')+((displayName?displayName(w.name,aliases):w.name)||'—');return <div className="dbar" key={i}>{steam&&<Icon k={`medal${i+1}`} size={24} style={{margin:'-6px -5px -6px -7px'}}/>}<Nm>{nm}</Nm><span className="dtrack"><i className={i===0?'hot':''} style={{width:bw+'%'}}/></span><span className="dval">{hrShort(w.bestshare)}</span></div>;})}{DL(_tt('Pool best'),poolState?.bestshare?hrShort(poolState.bestshare):'—')}</>;})():<div style={{fontSize:'.58rem',color:'var(--text-3)'}}>{_tt('No shares submitted yet.')}</div>}</div>
              <div className="col"><FitLine as="div" className="ch" least={0.7}>{tt('Claim Jumpers')}</FitLine>{(()=>{const tf=(Array.isArray(poolState?.topFinders)?poolState.topFinders:[]).filter(Boolean);if(!tf.length)return <div style={{fontSize:'.58rem',color:'var(--text-3)'}}>{_tt('Awaiting block data…')}</div>;const top=Math.max(...tf.slice(0,8).map(x=>x.count||0),1);return <>{tf.slice(0,8).map((f,i)=>{const w=Math.max(8,((f.count||0)/top)*100);return <div className="dbar" key={i}><Nm beside={f.isSolo?1:0}>{f.name||'—'}</Nm>{f.isSolo&&<span className="solo">{_tt('SOLO')}</span>}<span className="dtrack"><i className={f.isSolo?'hot':''} style={{width:w+'%'}}/></span><span className="dval">{f.count??0}</span></div>;})}</>;})()}</div>
              <div className="col clk" onClick={M('Share Stats')}><FitLine as="div" className="ch" least={0.7} or={[tt('Shares')]}>{tt('Share Stats')}</FitLine>{DL(_tt('Total'),fmtCount(shares.acceptedCount))}{DL(_tt('Best'),poolState?.bestshare?hrShort(poolState.bestshare):'—','amber')}{DL(_tt('Accept'),acc,accCls)}{DL(_tt('Reject'),rej,rejCls)}{(()=>{const a=shares.acceptedCount||0;const r=(shares.rejectedCount||0)+(shares.stale||0);const tot=a+r;const ap=tot>0?(a/tot)*100:100;return <div className="accbar" title={`${_tt('Accept')}: ${ap.toFixed(2)}%`}><i className="acc" style={{width:ap+'%'}}/><i className="rej" style={{width:(100-ap)+'%'}}/></div>;})()}</div>
            </div>

            {/* BAND 4 — ledger (+ pool tally) + health (+ detail) */}
            <div className="band b-cols" style={{gridTemplateColumns:isSteam()?'1.42fr .92fr 1.2fr':'2.2fr 1.2fr'}}>
              <div className="col" style={{paddingLeft:0,borderLeft:0,display:'flex',flexDirection:'column'}}><FitLine as="div" className="ch" least={0.7}>{tt('The Ledger — Recent Blocks')}</FitLine>
                <div style={{display:'grid',gridTemplateColumns:`repeat(auto-fill,minmax(max(118px,calc((100% - ${isSteam()?42:70}px)/${isSteam()?4:6})),1fr))`,gap:'2px 14px'}}>
                  {blocks.slice(0,12).map((b,i)=>{const who=(b.miner||b.pool||'—').toString();return <div className="dl" key={i} style={{border:0}}><span className="k"><span className="lchip" style={{background:poolColor(who)}}/>{fmtNum(b.height)}</span><FitLine className="v lc-cut" least={0.7} style={{minWidth:0,flexShrink:1}}>{who}</FitLine></div>;})}
                  {blocks.length===0&&<div className="dl" style={{border:0}}><span className="k">—</span><span className="v">{_tt('waiting')}</span></div>}
                </div>
                {/* pool tally — who's claiming the last N blocks, as a stacked share bar */}
                {blocks.length>0&&(()=>{const tally={};blocks.slice(0,20).forEach(b=>{const who=(b.miner||b.pool||'—').toString();tally[who]=(tally[who]||0)+1;});const entries=Object.entries(tally).sort((a,b)=>b[1]-a[1]).slice(0,6);const total=entries.reduce((s,[,n])=>s+n,0)||1;return <div style={{marginTop:'auto',paddingTop:8}}><div style={{fontSize:'.46rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--text-3)',marginBottom:5}}>{_tt('Last {n} blocks · pool share').replace('{n}', Math.min(20,blocks.length))}</div><div style={{display:'flex',height:9,borderRadius:5,overflow:'hidden',background:'var(--bg-deep)'}}>{entries.map(([who,n],i)=><div key={i} title={`${who} · ${n}`} style={{width:`${(n/total)*100}%`,background:poolColor(who)}}/>)}</div><div style={{display:'flex',flexWrap:'wrap',gap:'2px 12px',marginTop:6}}>{entries.map(([who,n],i)=><span key={i} style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:'.5rem',color:'var(--text-2)'}}><span className="lchip" style={{background:poolColor(who),marginRight:0}}/>{who} <b style={{color:'var(--text-1)'}}>{n}</b></span>)}</div></div>;})()}
              </div>
              {isSteam() && <div className="col" style={{display:'flex',flexDirection:'column',minHeight:0}}><NodeEngine connected={!!poolState?.nodeInfo?.connected} sync={poolState?.sync} zmq={poolState?.zmq} tt={tt}/></div>}
              <div className="col clk" onClick={M('System Health')} style={{display:'flex',flexDirection:'column'}}><FitLine as="div" className="ch" least={0.7}>{tt('System Health')}</FitLine>
                <div className="status" style={{marginBottom:10}}>{healthItems.map(([l,ok],i)=><div className={`st${ok?'':' bad'}`} key={i}><span className="dot"/>{l}</div>)}</div>
                {/* fill the box with real service detail rows */}
                <div style={{marginTop:6,display:'flex',flexDirection:'column'}}>
                  {DL(_tt('Pool uptime'),poolState?.pool?.runtimeSec?fmtUptime(poolState.pool.runtimeSec):'—','green')}
                  {DL(_tt('Node height'),net.height!=null?fmtNum(net.height):'—')}
                  {DL(_tt('Node peers'),poolState?.nodeInfo?.peers!=null?`${fmtNum(poolState.nodeInfo.peers)}${poolState?.nodeInfo?.peersOut!=null?` (${poolState.nodeInfo.peersIn||0}↓ ${poolState.nodeInfo.peersOut||0}↑)`:''}`:'—')}
                  {IS_CASH
                    ? (LS_PORTS.sv2Pubkey ? DL(_tt('SV2')+' :'+LS_PORTS.sv2,H.ports&&H.ports[LS_PORTS.sv2]?.status==='healthy'?'● '+_tt('online'):(portUp(LS_PORTS.sv2)?'…':'○ '+_tt('Offline')),H.ports&&H.ports[LS_PORTS.sv2]?.status==='healthy'?'green':portUp(LS_PORTS.sv2)?'':'red') : null)
                    : DL(_tt('TLS :4333').replace('4333',LS_PORTS.tls),H.ports&&H.ports[LS_PORTS.tls]?.status==='healthy'?'● '+_tt('online'):(portUp(LS_PORTS.tls)?'…':'○ '+_tt('Offline')),H.ports&&H.ports[LS_PORTS.tls]?.status==='healthy'?'green':portUp(LS_PORTS.tls)?'':'red')}
                  {DL(_tt('ZMQ'),zmqOk?'● '+_tt('synced'):'○',zmqOk?'green':'red')}
                  {DL(_tt('Workers live'),`${liveW}/${totW}`,liveW>0?'green':'')}
                </div>
                <div style={{marginTop:'auto',paddingTop:8,fontSize:'.5rem',color:'var(--text-3)',letterSpacing:'.06em'}}>{_tt('Tap for full diagnostics')} ▸</div>
              </div>
            </div>
          </div>

          {/* ============ PAGE 4 — POOL INTERNALS ============ */}
          <div className="viewport p3">
            <AppHead page={3} zmqOk={zmqOk} ticker={page===3?ticker:null} now={now} onOpenSettings={onOpenSettings}/>
            <div className="band" style={{gridTemplateColumns:'minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr)',minHeight:0}}>
              <div className="panel"><Title or={[tt('Hashrate Windows')]}>{tt(rented?'Hashrate Windows':'Hashrate Windows — % of Pool Peak')}</Title><Gauges windows={windows} bar={winBar}/></div>
              <div className="panel"><Title>{tt('Shares / Second — Windows')}</Title>
                <div className="spswins">{[['1M','sps1m'],['5M','sps5m'],['15M','sps15m'],['1H','sps1h']].map(([l,k])=>{const v=pool.spsWindows?.[k]||0;const mx=Math.max(...Object.values(pool.spsWindows||{}).filter(Number.isFinite),1);return <div className="spsrow" key={k}><span className="sl">{l}</span><span className="sbar"><i style={{width:`${Math.min(100,(v/mx)*100)}%`}}/></span><span className="sv">{v>=1000?(v/1000).toFixed(2)+'k':v.toFixed(1)} {_tt('shares/s')}</span></div>;})}</div>
              </div>
              <div className="panel"><Title>{tt('Connection States')}</Title><Donut pool={pool} workers={workers}/></div>
            </div>
            <div className="panel" style={{minHeight:0}}>
              <Title sub={_tt('(scan side-by-side · tap a rig for one-rig depth)')}>{tt('Fleet Comparison — All Rigs at a Glance')}</Title>
              <FleetTable workers={workers} aliases={aliases} displayName={displayName} onWorkerClick={onWorkerClick}/>
            </div>
            <div className="band b-data" style={{gridTemplateColumns:'1fr 1fr 1fr 1fr',minHeight:0,alignSelf:'end'}}>
              <div className="col" style={{paddingLeft:0,borderLeft:0}}><FitLine as="div" className="ch" least={0.7}>{tt('General Info')}</FitLine>{DL(_tt('Pool runtime'),pool.runtimeSec?fmtUptime(pool.runtimeSec):'—')}{DL(_tt('Workers'),`${liveW}/${totW}`)}{DL(_tt('Accept'),acc,accCls)}{IS_CASH?DL(_tt('Pool'),[engineOf(poolState).name,engineOf(poolState).version].filter(Boolean).join(' ')):DL(_tt('ckpool'),engineOf(poolState).version||'solo')}</div>
              <div className="col"><FitLine as="div" className="ch" least={0.7} or={[tt('Share Stats'),tt('Shares')]}>{`${tt('Share Stats')}${since?` · ${since}`:''}`}</FitLine>{DL(_tt('Accepted'),fmtCount(shares.acceptedCount),'green')}{DL(_tt('Rejected'),fmtNum(_tr))}{DL(_tt('Accept'),acc,accCls)}{DL(_tt('Reject'),rej,rejCls)}</div>
              <div className="col"><FitLine as="div" className="ch" least={0.7}>{tt('Best Share — Trend')}</FitLine><TsLine data={(()=>{const a=Array.isArray(shares.bestHistory)?shares.bestHistory:(Array.isArray(shares.bestHistoryTail)?shares.bestHistoryTail:[]);return a.map(b=>b.best).filter(Number.isFinite);})()} color="var(--chart1)" fmt={v=>hrShort(v)}/></div>
              <div className="col"><FitLine as="div" className="ch" least={0.7} or={[tt('Workers')]}>{tt('Users + Workers History')}</FitLine><TsLine data={(()=>{const a=Array.isArray(pool.workersHistory)?pool.workersHistory:(Array.isArray(pool.workersHistoryTail)?pool.workersHistoryTail:[]);return a.map(p=>p.workers).filter(Number.isFinite);})()} color="var(--chart2)" fmt={v=>Math.round(v)} unit="wkrs"/></div>
            </div>
          </div>

          {/* ============ PAGE 5 — LUCK & ANALYTICS ============ */}
          <div className="viewport p4">
            <AppHead page={4} zmqOk={zmqOk} ticker={page===4?ticker:null} now={now} onOpenSettings={onOpenSettings}/>
            <div className="band" style={{gridTemplateColumns:'1.3fr 1fr 1fr',minHeight:0}}>
              <div className="panel"><Title sub={tt('(shares-to-find vs expected · <100% = lucky)')}>{tt('Block Effort / Luck — per strike')}</Title>
                <div className="effortwrap">{(()=>{
                  // what each block you found took, the oldest first, and the round that is open (3.9.43: only the last was ever drawn)
                  const now=net.difficulty>0&&round>0?(round/net.difficulty)*100:null;
                  const arr=[...Array(6-efforts.length).fill(null),...efforts,{effortPct:now}];
                  const col=p=>p==null?'var(--bg-raised)':p<100?'var(--green)':p<=200?'var(--warm)':'var(--red)';
                  return arr.map((e,i)=>{const p=e?e.effortPct:null;const h=p==null?14:Math.max(4,Math.min(100,(p/250)*100));
                    return <div className="ebar" key={i} data-effort={p??''}><div className="pct" style={{color:col(p)}}>{p==null?'':p<1?smallPct(p):Math.round(p)+'%'}</div><div className="col2" style={{height:`${h}%`,background:col(p)}}/><div className="lab">{i===6?_tt('NOW'):e?.height?`#${String(e.height).slice(-4)}`:'—'}</div></div>;});
                })()}</div>
                {efforts.length===0&&<div className="effort-note">{_tt('No blocks found yet — history fills in as you strike. The NOW bar shows the current open round\u2019s effort.')}</div>}
              </div>
              <div className="panel"><Title sub={`(${tt('how close each share came to a block')})`}>{tt('Share Proximity to Target')}</Title>
                <ShareProximity netDifficulty={net.difficulty} tt={_tt}/>
              </div>
              <div className="panel"><Title>{tt('Hashrate Stability')}</Title>
                <div style={{display:'flex',flexDirection:'column',justifyContent:'center',gap:10,flex:1}}>
                  <div style={{display:'flex',alignItems:'baseline',gap:10}}><span className="goldnum" style={{fontFamily:'var(--fd)',fontSize:'2rem',fontWeight:700,whiteSpace:'nowrap'}}>{stab.pct!=null?stab.pct.toFixed(1):'—'}<span className="unit" style={{fontSize:'.4em'}}> %</span></span><span style={{fontSize:'.62rem',color:'var(--text-2)'}}>{_tt('The last 24 hours')}</span></div>
                  <TsLine data={stabLine} color="var(--chart1)" H={80} fmt={v=>hrIn(v).replace(' ','')}/>
                  {/* three equal thirds, or the number in the middle takes what the words beside it leave (3.9.59: on a phone on its side it pushed Indonesian's under Steampunk's frame) */}
                  <div className="stab3" style={{display:'grid',gridTemplateColumns:'1fr minmax(33.33%,max-content) 1fr'}}>
                    <div style={{textAlign:'center',borderRight:'1px solid var(--hair)'}}><div style={{fontFamily:'var(--fd)',fontSize:'.5rem',color:'var(--text-2)',textTransform:'uppercase',letterSpacing:'.1em'}}>{_tt('Std Dev')}</div><div style={{fontFamily:'var(--fd)',fontSize:'.8rem',fontWeight:700,color:'var(--amber)'}}>{stab.std!=null?'±'+hrIn(stab.std):'—'}</div></div>
                    <div style={{textAlign:'center',borderRight:'1px solid var(--hair)',padding:'0 3px'}}><div style={{fontFamily:'var(--fd)',fontSize:'.5rem',color:'var(--text-2)',textTransform:'uppercase',letterSpacing:'.1em'}}>{_tt('Min / Max')}</div><FitLine as="div" least={0.6} style={{fontFamily:'var(--fd)',fontSize:'.8rem',fontWeight:700,color:'var(--text-1)'}}>{stab.min!=null?hrFromTo(stab.min,stab.max):'—'}</FitLine></div>
                    <div style={{textAlign:'center'}}><div style={{fontFamily:'var(--fd)',fontSize:'.5rem',color:'var(--text-2)',textTransform:'uppercase',letterSpacing:'.1em'}}>{_tt('Dips 24h')}</div><div style={{fontFamily:'var(--fd)',fontSize:'.8rem',fontWeight:700,color:stab.dips>0?'var(--red)':'var(--text-1)'}}>{stab.dips??'—'}</div></div>
                  </div>
                </div>
              </div>
            </div>
            <div className="band" style={{gridTemplateColumns:'1fr 1fr 1fr',minHeight:0}}>
              <div className="panel"><Title>{tt('Why shares get refused')}</Title>
                {/* 3.9.43: since the counting began, which it called the last 24 hours */}
                <div className="rejtrend">{(()=>{const R=refused(shares),cols=['var(--amber)','var(--cyan)','var(--text-2)'];return R.list.length?<>{R.list.slice(0,3).map((r,i)=><div className="rejrow" key={r.name}><span className="rl">{_tt(r.name)}</span><span className="rbar"><i style={{width:r.pct+'%',background:cols[i]}}/></span><span className="rv">{r.pct<1?'<1':Math.round(r.pct)}%</span></div>)}<div style={{fontSize:'.54rem',color:'var(--text-3)',marginTop:2}}>{_tt('Rejected')}: {fmtNum(_tr)} · {smallPct(R.pct)}{since?` · ${since}`:''}</div></>:<div style={{fontSize:'.6rem',color:'var(--text-3)'}}>{_tt('No rejected shares recorded.')}</div>;})()}</div>
              </div>
              <div className="panel"><Title>{tt('Your Edge — Network Position')}</Title>
                <div style={{display:'flex',flexDirection:'column',justifyContent:'center',gap:11,flex:1}}>
                  <div style={{textAlign:'center'}}><div style={{fontFamily:'var(--fd)',fontSize:'1.5rem',fontWeight:700,color:'var(--amber)',lineHeight:1}}>{odds.perBlock!=null&&odds.perBlock>0?_tt('1 in {n}').replace('{n}',fmtNum(Math.round(1/odds.perBlock))):'—'}</div><div style={{fontSize:'.52rem',letterSpacing:'.15em',textTransform:'uppercase',color:'var(--text-2)',marginTop:3}}>{_tt('per-block odds')}</div></div>
                  {(()=>{const poolHr=(hr.steady??cur)||0;const netHr=net.hashrate||0; /* 3.9.45: what the odds are worked out from (api/src/odds.js) */const share=netHr>0?(poolHr/netHr)*100:null; /* 3.9.62: each quarter of the bar is a thousand times more; it was full from one in a million on */const far=share>0?Math.max(1,Math.min(100,(12+Math.log10(share/100))/.12)):0;return <>
                    <div><div style={{display:'flex',justifyContent:'space-between',fontFamily:'var(--fd)',fontSize:'.52rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--text-2)',marginBottom:3}}><span>{_tt('Your share of network')}</span><span style={{color:'var(--cyan)'}}>{share!=null&&share>0?fmtOddsInverse(share/100):'—'}</span></div><div className="netbar" data-far={far.toFixed(1)}><i style={{width:`${far}%`}}/></div><div className="netmarks">{['1B','1M','1K'].map((n,i)=><span key={n} style={{left:`${25*(i+1)}%`}}>{_tt('1 in {n}').replace('{n}',n)}</span>)}</div></div>
                    <div style={{display:'flex'}}>
                      <div style={{flex:1,textAlign:'center',borderRight:'1px solid var(--hair)'}}><div style={{fontFamily:'var(--fd)',fontSize:'.5rem',color:'var(--text-2)',textTransform:'uppercase',letterSpacing:'.1em'}}>{_tt('Your power')}</div><div style={{fontFamily:'var(--fd)',fontSize:'.82rem',fontWeight:700,color:'var(--amber)'}}>{hrIn(poolHr)}H/s</div></div>
                      <div style={{flex:1,textAlign:'center'}}><div style={{fontFamily:'var(--fd)',fontSize:'.5rem',color:'var(--text-2)',textTransform:'uppercase',letterSpacing:'.1em'}}>{_tt('Expected')}</div><div style={{fontFamily:'var(--fd)',fontSize:'.82rem',fontWeight:700,color:'var(--text-1)'}}>{odds.expectedDays!=null&&odds.expectedDays>0?(odds.expectedDays>=365?_tt('{n} yrs').replace('{n}',(odds.expectedDays/365).toFixed(1)):Math.round(odds.expectedDays)+' d'):'—'}</div></div>
                    </div></>;})()}
                </div>
              </div>
              {/* 3.9.21: Cash has no difficulty retarget (BCH sets it every block): its Closest Strike instead */}
              {IS_CASH ? (
              <div className="panel"><Title>{tt('Closest strike')}</Title>
                <div style={{display:'flex',flexDirection:'column',justifyContent:'center',flex:1}}>{cardComponents['closeststrike']||null}</div>
              </div>
              ) : (
              <div className="panel"><Title>{tt('Difficulty Retarget')}</Title>
                <div style={{display:'flex',flexWrap:'wrap',justifyContent:'center',alignItems:'center',gap:'6px 12px',flex:1,minHeight:0}}>
                {isSteam() && retarget.difficultyChange!=null && <div style={{flex:'none'}}><RetargetGauge change={retarget.difficultyChange} size={148} tt={tt}/></div>}
                <div style={{display:'flex',flexDirection:'column',justifyContent:'center',gap:9,flex:'1 1 150px',minWidth:0}}>
                  {!(isSteam() && retarget.difficultyChange!=null) && <div style={{textAlign:'center'}}><div style={{fontFamily:'var(--fd)',fontSize:'1.7rem',fontWeight:700,color:retarget.difficultyChange>=0?'var(--red)':'var(--green)',lineHeight:1}}>{retarget.difficultyChange!=null?(retarget.difficultyChange>=0?'+':'')+retarget.difficultyChange.toFixed(2)+'%':'—'}</div><div style={{fontSize:'.55rem',letterSpacing:'.15em',textTransform:'uppercase',color:'var(--text-2)',marginTop:3}}>{_tt('estimated change')}</div>{retarget.prevDifficultyChange!=null&&<div style={{fontFamily:'var(--fm)',fontSize:'.62rem',color:'var(--text-2)',marginTop:4}}>{_tt('Last epoch')}: <span style={{color:retarget.prevDifficultyChange>=0?'var(--red)':'var(--green)',fontWeight:600}}>{(retarget.prevDifficultyChange>=0?'+':'')+retarget.prevDifficultyChange.toFixed(2)+'%'}</span></div>}</div>}
                  {retarget.progressPercent!=null&&<div><div style={{display:'flex',justifyContent:'space-between',fontFamily:'var(--fd)',fontSize:'.52rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--text-2)',marginBottom:3}}><span>{_tt('Epoch progress')}</span><span style={{color:'var(--cyan)'}}>{retarget.progressPercent.toFixed(1)}%</span></div><div style={{height:3,background:'var(--bg-deep)',borderRadius:2,overflow:'hidden'}}><div style={{height:'100%',width:`${Math.max(0,Math.min(100,retarget.progressPercent))}%`,background:'var(--cyan)',boxShadow:'0 0 8px rgba(0,255,209,0.5)'}}/></div></div>}
                  {retarget.remainingBlocks!=null&&<div style={{display:'flex',justifyContent:'space-between',fontSize:'.6rem',fontFamily:'var(--fm)'}}><span style={{color:'var(--text-2)'}}>{_tt('Remaining Blocks')} <b style={{color:'var(--text-1)',fontWeight:600}}>{fmtNum(retarget.remainingBlocks)}</b></span></div>}
                  {retarget.remainingTime!=null&&retarget.remainingTime>0&&<div style={{display:'flex',justifyContent:'space-between',fontSize:'.6rem',fontFamily:'var(--fm)'}}><span style={{color:'var(--text-2)'}}>{_tt('ETA')}</span><b style={{color:'var(--amber)',fontWeight:600}}>{fmtDurationMs(retarget.remainingTime)}</b></div>}
                </div>
                </div>
              </div>
              )}
            </div>
            <div className="band b-data" style={{gridTemplateColumns:'1fr 1fr 1fr',minHeight:0,alignSelf:'end'}}>
              <div className="col" style={{paddingLeft:0,borderLeft:0}}><FitLine as="div" className="ch" least={0.7}>{tt('Lifetime Records')}</FitLine>{DL(_tt('Best ever (fleet)'),hrShort(Math.max(poolState?.bestshareLifetime||0,poolState?.bestshare||0)),'amber')}{DL(_tt('Best worker'),topMiners[0]?(displayName?displayName(topMiners[0].name,aliases):topMiners[0].name):'—')}{DL(_tt('Closest to block'),closest,'cyan')}{DL(_tt('Peak hashrate'),Math.max(peak,poolState?.yearReview?.peakHashrate||0)>0?hrIn(Math.max(peak,poolState?.yearReview?.peakHashrate||0)):'—')}</div>
              <div className="col"><FitLine as="div" className="ch" least={0.7}>{tt('Luck Summary')}</FitLine>{DL(_tt('Luck'),luck.luck!=null?Math.round(luck.luck)+'%':'—','amber')}{DL(_tt('Blocks found'),luck.blocksFound??0)}{DL(_tt('Blocks expected'),luck.blocksExpected!=null?hope(luck.blocksExpected):'—')}{DL(_tt('Shares this round'),round>0?hrShort(round):'—')}</div>
              <div className="col"><FitLine as="div" className="ch" least={0.7}>{tt('Fleet Efficiency')}</FitLine>{(()=>{const totHr=(workers||[]).filter(w=>w&&w.status!=='offline').reduce((x,w)=>x+(w.hashrate||0),0),best=power.list.find(r=>r.j>0);return <>{DL(_tt('Total power'),power.watts>0?fmtNum(Math.round(power.watts))+' W':'—')}{DL(_tt('Avg J/TH'),power.jth>0?power.jth.toFixed(1):'—','amber')}{DL(_tt('Best rig J/TH'),best?best.j.toFixed(1):'—','green')}{DL(_tt('Fleet hashrate'),totHr>0?hrIn(totHr):'—')}</>;})()}</div>
            </div>
          </div>

          {/* ============ PAGE 6 — THE TROPHY ROOM (3.9.51) ============ */}
          <div className="viewport p5w">
            <AppHead page={5} zmqOk={zmqOk} ticker={page===5?ticker:null} now={now} onOpenSettings={onOpenSettings}/>
            <div className="band">
              {cardComponents['trophies']||null}
              {cardComponents['luckrace']||null}
            </div>
          </div>

        </div>
      </div></div>

      <FootLine says={[lang, engineOf(poolState).name, engineOf(poolState).version, poolState?.privateMode, JSON.stringify(LS_PORTS)].join()} className="ss-foot ls-foot">
        {/* v3.9.3: the version first, as in the phone footer ("LoneStrike" is in the header) */}
        <span className="ff-l"><span className="ff-brand" data-foot><span className="ls-footer-version">v{SHOWN_VERSION}</span><span className="ls-foot-by"> · <EngineName engine={engineOf(poolState)}/></span>{poolState?.privateMode?` · 🔒 ${_tt('PRIVATE')}`:''}</span>
        <a className="ff-gh" href="https://github.com/danhaus93-ops/solostrike-umbrel" target="_blank" rel="noopener noreferrer" title={_tt('The code on GitHub')}>
          <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>
        </a>
        </span>
        {/* 3.9.54: the arrows and the dots for the pages stand here. They lay over the page: on Gavin's phone on its side
            the right one covered how many miners were disconnected, and on a big screen a worker's name */}
        <span className="pagedots">
          <button type="button" className="nav l" disabled={page===0} aria-label={`${_tt('Page')} ${page}`} onClick={()=>go(page-1)}>❮</button>
          {Array.from({length:NP},(_,i)=><i key={i} className={i===page?'on':''} onClick={()=>go(i)}/>)}
          <button type="button" className="nav r" disabled={page===NP-1} aria-label={`${_tt('Page')} ${page+2}`} onClick={()=>go(page+1)}>❯</button>
        </span>
        <span className="ff-r"><span className="ls-foot-word">{_tt('Ports')}</span>
          {/* 3.9.21: each port with its own tag. The tags went by position (the third was TLS), so Cash, with no hobby
              or TLS port, showed an empty port and a TLS tag before SV2 (and two React keys of undefined). */}
          {[[LS_PORTS.main,null],...(IS_CASH?[]:[[LS_PORTS.hobby,null],[LS_PORTS.tls,'TLS']]),...(LS_PORTS.sv2Pubkey?[[LS_PORTS.sv2,'SV2']]:[])].filter(([p])=>p).map(([p,tag],i)=>{const lbl=p;const st=H.ports&&H.ports[p]&&H.ports[p].status;const c=st==='healthy'?'var(--green)':st==='degraded'?'var(--warm)':st==='down'?'var(--red)':'var(--cyan)';const glow=st==='healthy'||st==='degraded'||st==='down';return <React.Fragment key={p}>{i>0&&(tag==='TLS'?<span className="tls">{_tt('TLS')}</span>:tag==='SV2'?<span className="tls" style={{color:'var(--amber)',borderColor:'rgba(var(--amber-rgb),0.45)'}}>{_tt('SV2')}</span>:<span className="ls-foot-dot" style={{opacity:.5}}> · </span>)}<b className="port" style={{color:c,textShadow:glow?`0 0 6px ${c}`:'none'}} onClick={()=>{lsCopyOrShow(p===LS_PORTS.sv2?`stratum2+tcp://${stratumHost()}:${p}/${LS_PORTS.sv2Pubkey}`:`stratum+${p===LS_PORTS.tls?'ssl':'tcp'}://${stratumHost()}:${p}`);}} title={word(st==='healthy'?'Port {n}: answers':st==='degraded'?'Port {n}: answers slowly':st==='down'?'Port {n}: no answer':'Port {n}: checking…',{n:p})}>{lbl}</b></React.Fragment>;})}
        </span>
      </FootLine>


      {fsCard && (
        <div className="fs-overlay" onClick={e=>{if(e.target===e.currentTarget)setFsCard(null);}}>
          <div className="fs-inner">
            <div className="fs-head"><span>{fsCard==='pulse'?_tt('Pulse'):_tt('The Hunt')}</span><button className="fs-close" onClick={()=>setFsCard(null)}>✕</button></div>
            <div className={`fs-stage fs-${fsCard}`}>{cardComponents[fsCard]||null}</div>
          </div>
        </div>
      )}
    </div>
  );
}
