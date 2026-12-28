// Year in Review (3.9.23): with Holidays on, from December 26th to January
// 15th, the first card is the year in mining, from the API's yearReview (the
// daily snapshots, kept a year now, and the blocks found; for 2026 the engine's own
// totals): the hashes made, the days mined and the longest run of them, the average
// and peak hashrate, the best share and how close it came to a block, the blocks
// found and the crew. Share makes a picture of it (1080×1350) to send or save: the phone's
// share sheet where the browser offers one, otherwise a download.
import { when } from '../words.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { yearStats } from '../year-review.js';

const dayText = (s, lang) => when(s + 'T12:00:00Z', { month: 'short', day: 'numeric', timeZone: 'UTC' }, lang);
function rangeText(r, lang) {
  return r.from ? `${dayText(r.from, lang)} – ${dayText(r.to, lang)}` : '';
}

// 3.9.33: the year lies on Gavin's paintings of the mine under the fireworks
// (public/year): the tall one on a phone and in the picture to share, the wide one,
// with its empty sky on the right, on a wide screen. Their own address when they
// change: the browser keeps them.
// 3.9.55: with the Christmas look on it has a Christmas of its own, and red and green (Gavin: "shouldn't this year in
// review have a christmas theme if selected?"): snow over the desert, a tree and lights at the mine (tools/year_christmas.py)
const ART = { tall: '/year/tall.webp?v=044014d6', wide: '/year/wide.webp?v=404b3521' };
const XMAS = { tall: '/year/tall-christmas.webp?v=e81a1c90', wide: '/year/wide-christmas.webp?v=0293c91b' };
const GOLD = '#FFC94D', LIGHT = '#FFF3DC', SAND = '#DCCBAE';
const isXmas = () => document.documentElement.getAttribute('data-theme') === 'christmas';
// what the year is written in, and its frame, on the picture to share
const INK = { year: ['#FFF0B8', GOLD, '#D98A1C'], line: GOLD, title: LIGHT, first: GOLD }, INK_XMAS = { year: ['#FFFFFF', '#FF6A66', '#D4141E'], line: '#FF5A5A', title: '#8DF7AE', first: '#FFD75E' };

// The picture to share: the tall painting, the year among the fireworks and the
// numbers on the night sky over the mine. Without the painting (it hasn't come),
// the same on a night sky alone.
function drawPicture(r, netDiff, tt, lang, art) {
  const W = 1080, H = 1350, K = isXmas() ? INK_XMAS : INK;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const v = (n, d) => css.getPropertyValue(n).trim() || d;
  const fd = v('--fd', 'sans-serif'), fm = v('--fm', 'monospace');
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0b0d12'); sky.addColorStop(0.62, '#1b2630'); sky.addColorStop(1, '#241a12');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  if (art) {                                             // the full width of it, from the ground up
    g.imageSmoothingQuality = 'high';
    const h = art.naturalHeight * (W / art.naturalWidth);
    g.drawImage(art, 0, H - h, W, h);
  }
  const shade = (y0, y1, stops) => { const s = g.createLinearGradient(0, y0, 0, y1); for (const [at, a] of stops) s.addColorStop(at, `rgba(6,8,12,${a})`); g.fillStyle = s; g.fillRect(0, y0, W, y1 - y0); };
  shade(0, 930, [[0, 0.34], [0.2, 0.5], [0.4, 0.62], [0.8, 0.5], [1, 0]]);
  shade(1190, H, [[0, 0], [0.5, 0.7], [1, 0.88]]);
  g.strokeStyle = K.line; g.globalAlpha = 0.55; g.lineWidth = 3; g.strokeRect(28, 28, W - 56, H - 56); g.globalAlpha = 1;
  g.shadowColor = 'rgba(4,5,8,.95)'; g.shadowBlur = 14; g.shadowOffsetY = 2;
  const fit = (s, max) => { while (g.measureText(s).width > max && s.length > 4) s = s.slice(0, -2) + '…'; return s; };
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const yr = g.createLinearGradient(0, 70, 0, 215); K.year.forEach((q, i) => yr.addColorStop(i / 2, q));
  g.fillStyle = yr; g.font = `800 176px ${fd}`;
  g.fillText(String(r.year), W / 2, 210);
  g.fillStyle = K.title; g.font = `700 46px ${fd}`;
  g.fillText(fit(tt('Your {year} in mining').replace('{year}', String(r.year)).toUpperCase(), W - 160), W / 2, 282);
  g.fillStyle = SAND; g.font = `500 30px ${fm}`;
  g.fillText(rangeText(r, lang), W / 2, 328);
  // the rows: a wide stat alone, the others in pairs
  const rows = [];
  for (const s of yearStats(r, netDiff, tt, (d) => dayText(d, lang))) {
    const last = rows[rows.length - 1];
    if (!s.wide && last && last.length === 1 && !last[0].wide) last.push(s);
    else rows.push([s]);
  }
  const top = 356, rowH = Math.min(108, 540 / rows.length);
  rows.forEach((row, i) => {
    const y = top + i * rowH;
    row.forEach((s, j) => {
      const x = row.length === 1 ? W / 2 : j ? 790 : 290, max = row.length === 1 ? W - 220 : 420;
      g.fillStyle = i === 0 ? K.first : LIGHT; g.font = `800 ${i === 0 ? 66 : 58}px ${fd}`;
      g.fillText(fit(s.v, max), x, y + 58);
      g.fillStyle = SAND; g.font = `500 25px ${fm}`;
      g.fillText(fit(s.l, max), x, y + 92);
    });
  });
  g.fillStyle = LIGHT; g.font = `600 30px ${fd}`;
  g.fillText(fit('LoneStrike · ' + tt('solo mining on my own node'), W - 160), W / 2, H - 64);
  return c;
}

// The painting fills the card; the numbers lie on its sky, darkened a little more
// under them. A card that is wider than tall, on a desktop, has the wide one, with
// the mine left of the numbers; a tablet held upright has the phone's.
const CSS = `
.yr-card{--y1:${GOLD};--y2:${GOLD};--y3:${GOLD};container:yr/size;position:relative;background:#0c0f14!important}
.yr-art{position:absolute;inset:0;border-radius:inherit;background:#0c0f14 url(${ART.tall}) 74% 100%/cover no-repeat}
.yr-art::after{content:'';position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgba(6,8,12,.56) 0,rgba(6,8,12,.3) 11%,rgba(6,8,12,.52) 32%,rgba(6,8,12,.5) 56%,rgba(6,8,12,.12) 72%,rgba(6,8,12,.04) 84%,rgba(6,8,12,.62) 100%)}
.yr-in{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;text-shadow:0 1px 3px rgba(4,5,8,.95),0 0 12px rgba(4,5,8,.7)}
.yr-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.yr-title{font-family:var(--fd);font-size:.62rem;letter-spacing:.2em;text-transform:uppercase;color:var(--y2);min-width:0}
.yr-range{font-family:var(--fm);font-size:.58rem;color:${SAND};white-space:nowrap}
.yr-body{flex:1;display:flex;flex-direction:column;justify-content:flex-start;min-height:0}
.yr-year{font-family:var(--fd);font-weight:800;font-size:clamp(3rem,13cqh,6rem);line-height:1;margin:clamp(.1rem,1.6cqh,.9rem) 0 0;text-align:center;letter-spacing:.02em;text-shadow:none;background:linear-gradient(180deg,#FFF3C4 0%,${GOLD} 52%,#D98A1C 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 2px 6px rgba(4,5,8,.9))}
.yr-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(.35rem,1.9cqh,1rem) .8rem;margin-top:clamp(.2rem,1.6cqh,.9rem)}
.yr-cell{min-width:0;text-align:center}
.yr-wide{grid-column:1/-1}
.yr-v{font-family:var(--fd);font-weight:700;font-size:clamp(1.05rem,3.5cqh,1.6rem);color:${LIGHT};line-height:1.05;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.yr-cell[data-yr=hashes] .yr-v{font-size:clamp(1.4rem,5cqh,2.3rem);color:var(--y3)}
.yr-l{font-family:var(--fm);font-size:clamp(.54rem,1.5cqh,.64rem);color:${SAND};margin-top:clamp(1px,.5cqh,4px)}
.yr-foot{padding-top:.7rem;display:flex;align-items:center;gap:10px}
.yr-share{flex:1;background:rgba(14,10,5,.72);border:1px solid var(--y1);color:var(--y1);cursor:pointer;font-family:var(--fd);font-size:.72rem;letter-spacing:.16em;text-transform:uppercase;padding:.7rem;border-radius:6px}
/* Christmas: its own painting, red, green and gold */
:root[data-theme="christmas"] .yr-card{--y1:#FF8080;--y2:#8DF7AE;--y3:#FFD75E}
:root[data-theme="christmas"] .yr-art{background-image:url(${XMAS.tall})}
:root[data-theme="christmas"] .yr-year{background-image:linear-gradient(180deg,#FFFFFF 4%,#FF6A66 52%,#D4141E 100%)}
:root[data-theme="christmas"] .yr-share{background:rgba(44,5,8,.74);color:#FFE3E0}
/* a wide card: the mine on the left, the numbers on the empty sky beside it */
@container yr (min-aspect-ratio:5/4){
.yr-art{background-image:url(${ART.wide});background-position:0 70%}
:root[data-theme="christmas"] .yr-art{background-image:url(${XMAS.wide})}
.yr-art::after{background:linear-gradient(90deg,rgba(6,8,12,0) 22%,rgba(6,8,12,.46) 40%,rgba(6,8,12,.62) 100%),linear-gradient(180deg,rgba(6,8,12,.34),rgba(6,8,12,0) 30%)}
.yr-in{padding-left:41%}
.yr-body{justify-content:center}
.yr-year{font-size:clamp(2.4rem,21cqh,6.4rem);margin:0}
.yr-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(.5rem,5.4cqh,2.2rem) .5rem;margin-top:clamp(.3rem,4.4cqh,1.8rem)}
.yr-wide{grid-column:auto}
.yr-v,.yr-cell[data-yr=hashes] .yr-v{font-size:clamp(.92rem,min(7.4cqh,2.75cqw),2.3rem)}
.yr-l{font-size:clamp(.47rem,min(2.9cqh,1.16cqw),.85rem);line-height:1.3}
.yr-foot{padding-top:.4rem}.yr-share{padding:.5rem}
}
/* a phone on its side: a strip, Share up beside the title */
@container yr (max-height:169px){
.yr-in{padding-left:36%}
.yr-year,.yr-head .yr-range{display:none}
.yr-head{padding-right:5.4rem}.yr-title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.12em}
.yr-foot{position:absolute;top:-.35rem;right:0;padding:0;flex-direction:row-reverse}.yr-share{flex:none;padding:.24rem .6rem;font-size:.52rem;letter-spacing:.1em}
.yr-grid{gap:clamp(2px,4cqh,.6rem) .4rem;margin-top:.3rem}
.yr-v,.yr-cell[data-yr=hashes] .yr-v{font-size:clamp(.6rem,min(11cqh,2.9cqw),1.1rem)}
.yr-l{font-size:clamp(.42rem,min(6.4cqh,1.7cqw),.56rem);line-height:1.15;margin-top:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
}
`;

export default function YearReviewCard({ review, netDiff, tt = (x) => x, lang = 'en', cardStyle }) {
  const [msg, setMsg] = useState('');
  const list = useMemo(() => (review ? yearStats(review, netDiff, tt, (d) => dayText(d, lang)) : []), [review, netDiff, tt, lang]);
  // the painting for the picture to share, there before Share is tapped: a phone's
  // share sheet opens only straight from the tap
  const painting = useRef(null);
  useEffect(() => { const i = new Image(); i.onload = () => { painting.current = i; }; i.src = (isXmas() ? XMAS : ART).tall; }, []);
  if (!review) return null;
  const share = () => {
    try {
      const c = drawPicture(review, netDiff, tt, lang, painting.current);
      const name = `lonestrike-${review.year}.png`;
      c.toBlob((blob) => {
        if (!blob) { setMsg(tt('Sharing isn’t available here')); return; }
        const file = typeof File !== 'undefined' ? new File([blob], name, { type: 'image/png' }) : null;
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: `LoneStrike ${review.year}` }).catch(() => {});
          return;
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        setMsg(tt('Saved'));
      }, 'image/png');
    } catch (e) {
      setMsg(tt('Sharing isn’t available here'));
    }
  };
  return (
    <div data-year-review="" className="fade-in ss-card-chrome yr-card"
         style={{ ...cardStyle, minWidth: 0, maxWidth: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column', height: '100%' }}>
      <style>{CSS}</style>
      <div className="yr-art" aria-hidden="true"/>
      <div className="yr-in">
        <div className="yr-head">
          <div className="yr-title">✦ {tt('Your {year} in mining').replace('{year}', String(review.year))}</div>
          <div className="yr-range">{rangeText(review, lang)}</div>
        </div>
        <div className="yr-body">
          <div className="yr-year">{review.year}</div>
          <div className="yr-grid">
            {list.map((s) => (
              <div key={s.k} data-yr={s.k} className={'yr-cell' + (s.wide ? ' yr-wide' : '')}>
                <div className="yr-v">{s.v}</div>
                <div className="yr-l">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="yr-foot">
          <button type="button" data-yr-share="" className="yr-share" onClick={share}>{tt('Share')}</button>
          {msg && <span className="yr-range">{msg}</span>}
        </div>
      </div>
    </div>
  );
}
