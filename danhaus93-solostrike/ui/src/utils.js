import { IS_CASH, TICKER } from './coin.js';
import { setWords, word } from './words.js';
export function fmtHr(hps) {
  if(!hps)return'0 H/s';
  const u=['H/s','KH/s','MH/s','GH/s','TH/s','PH/s','EH/s'];
  let v=hps,i=0;while(v>=1000&&i<u.length-1){v/=1000;i++;}
  return`${v<10?v.toFixed(2):v<100?v.toFixed(1):v.toFixed(0)} ${u[i]}`;
}

export function fmtDiff(d){
  if(!d)return'0';
  if(d>=1e15)return`${(d/1e15).toFixed(2)} P`;
  if(d>=1e12)return`${(d/1e12).toFixed(2)} T`;
  if(d>=1e9)return`${(d/1e9).toFixed(2)} G`;
  if(d>=1e6)return`${(d/1e6).toFixed(2)} M`;
  if(d>=1e3)return`${(d/1e3).toFixed(2)} K`;
  return d.toFixed(0);
}

let inFigures=null;      // made once (3.9.55): it was made anew for every number on every card, each second
export function fmtNum(n){return (inFigures=inFigures||new Intl.NumberFormat()).format(Math.round(n||0));}

export function fmtUptime(ts){
  const s=Math.max(0,Math.floor((Date.now()-ts)/1000)),d=Math.floor(s/86400),h=Math.floor((s%86400)/3600),m=Math.floor((s%3600)/60);
  return d>0?`${d}d ${h}h ${m}m`:h>0?`${h}h ${m}m`:`${m}m`;
}
// The words in a time, in the reader's language (3.9.35; words.js since 3.9.46)
export const setTimeWords=setWords;
const put=(text,n)=>word(text,{n});
export const oneIn=(n)=>put('1 in {n}',n);
export function fmtOdds(days){
  if(!days)return'—';
  if(days<1)return put('{n} hrs',(days*24).toFixed(1));
  if(days<30)return put('{n} days',days.toFixed(1));
  if(days<365)return put('{n} mo',(days/30).toFixed(1));
  return put('{n} yrs',manyYears(days/365)||(days/365).toFixed(1));
}
// 3.9.71: a thousand years and more, in short: 14.4K, 278B. One NerdMiner said "278250104020.6 yrs", over two lines. '' for less
export function manyYears(y){
  for(const [of,sign] of [[1e12,'T'],[1e9,'B'],[1e6,'M'],[1e3,'K']])if(y>=of*.9995)return (y/of).toFixed(y/of<99.95?1:0)+sign;
  return '';
}
export function timeAgo(ts){ return ts?put('{n} ago',fmtAgoShort(ts)):'—'; }
// Compact version without "ago" suffix — used in dense worker rows. Never less than nothing: a tablet whose clock was
// a quarter of an hour slow said "-852s" (3.9.53)
export function fmtAgoShort(ts,now=Date.now()){
  if(!ts) return '—';
  const s=Math.max(0,Math.floor((now-ts)/1000));
  if(s<60)return`${s}s`;
  if(s<3600)return`${Math.floor(s/60)}m`;
  if(s<86400)return`${Math.floor(s/3600)}h`;
  return`${Math.floor(s/86400)}d`;
}
export function fmtPct(x, digits=2){
  if(x==null||isNaN(x))return'—';
  // 3.9.71: a small chance isn't none. A Bitaxe's for today was "0%" and two miners' "0.000%": now two digits of it, 0.000019%
  const a=Math.abs(x);
  if(!a)return '0%';
  if(a<1e-6)return '<0.000001%';
  return `${x.toFixed(Math.max(digits,1-Math.floor(Math.log10(a))))}%`;
}
// iter26: "1 in X" inverse formatting for very small probabilities.
// Takes a probability value in [0,1] and returns "1 in 47.5K" style.
// More intuitive than scientific notation for solo mining odds.
export function fmtOddsInverse(p){
  if(p==null||isNaN(p)||p<=0)return'—';
  if(p>=1)return oneIn(1);
  const inv = 1 / p;
  if (inv < 1000)        return oneIn(inv.toFixed(0));
  if (inv < 1e6)         return oneIn(`${(inv/1e3).toFixed(1)}K`);
  if (inv < 1e9)         return oneIn(`${(inv/1e6).toFixed(2)}M`);
  if (inv < 1e12)        return oneIn(`${(inv/1e9).toFixed(2)}B`);
  if (inv < 1e15)        return oneIn(`${(inv/1e12).toFixed(2)}T`);
  return oneIn(`${(inv/1e15).toFixed(2)}Q`);
}
export function fmtDurationMs(ms){
  if(!ms||ms<0)return'—';
  const s=Math.floor(ms/1000);
  const d=Math.floor(s/86400),h=Math.floor((s%86400)/3600),m=Math.floor((s%3600)/60);
  if(d>0)return`${d}d ${h}h`;
  if(h>0)return`${h}h ${m}m`;
  return`${m}m`;
}
export function fmtSats(sats){
  if(sats==null)return'—';
  const btc=sats/1e8;
  if(btc>=1)return`${btc.toFixed(3)} ${TICKER}`;
  return`${Math.round(sats).toLocaleString()} sat`;
}
export function fmtBtc(btc, digits=4){
  if(btc==null||isNaN(btc))return'—';
  return`${btc.toFixed(digits)} ${TICKER}`;
}
export function blockTimeAgo(unixTs){
  if(!unixTs)return'—';
  return timeAgo(unixTs*1000);
}

export { fmtFiat, CURRENCIES } from './money.js';

// Bitcoin address validation — supports legacy (1…, 3…) and bech32 (bc1…, tb1…)
const BTC_ADDR_RE = /^(bc1[a-z0-9]{6,87}|tb1[a-z0-9]{6,87}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/;
export function isValidBtcAddress(a){
  if(!a||typeof a!=='string')return false;
  const t=a.trim();
  if(IS_CASH)return isValidBchAddress(t);   // LoneStrike Cash pays to a Bitcoin Cash address
  return t.length>=26&&t.length<=90&&BTC_ADDR_RE.test(t);
}
// Bitcoin Cash, as Cash's API checks it (api/src/validators.js): cashaddr with
// a 20-byte hash (42 characters after the optional prefix) or legacy 1.../3...
export function isValidBchAddress(a){
  if(!a||typeof a!=='string')return false;
  const t=a.trim();
  if(t.length>110)return false;
  if(/^(bitcoincash:|bchtest:|bchreg:)?[qp][0-9a-z]{41}$/i.test(t))return true;
  return /^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(t);
}
