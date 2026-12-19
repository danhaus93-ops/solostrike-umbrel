// Year in Review (3.9.23): with Holidays on, from December 26th to January
// 15th, the first card is the year in mining, from the API's yearReview (the
// daily snapshots, kept a year now, and the blocks found): the hashes made,
// the days mined and the longest run of them, the average and peak hashrate,
// the best share and how close it came to a block, the blocks found and the
// crew. Share makes a picture of it (1080×1350) to send or save: the phone's
// share sheet where the browser offers one, otherwise a download.
import React, { useMemo, useState } from 'react';
import { yearStats } from '../year-review.js';

function rangeText(r, lang) {
  if (!r.from) return '';
  const f = (s) => new Date(s + 'T12:00:00Z').toLocaleDateString(lang || undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `${f(r.from)} – ${f(r.to)}`;
}

// The picture to share, drawn in the theme's colours
function drawPicture(r, netDiff, tt, lang) {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const v = (n, d) => css.getPropertyValue(n).trim() || d;
  const bg1 = v('--bg-void', '#06070a'), bg2 = v('--bg-raised', '#1a1b1e'), gold = v('--amber', '#F5A623'),
        text = v('--text-1', '#ffffff'), dim = v('--text-2', '#c9c9c9'), fd = v('--fd', 'sans-serif'), fm = v('--fm', 'monospace');
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, bg1); grad.addColorStop(1, bg2);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.strokeStyle = gold; g.globalAlpha = 0.5; g.lineWidth = 4; g.strokeRect(36, 36, W - 72, H - 72); g.globalAlpha = 1;
  const fit = (s, max) => { while (g.measureText(s).width > max && s.length > 4) s = s.slice(0, -2) + '…'; return s; };
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = gold; g.font = `800 160px ${fd}`;
  g.fillText(String(r.year), W / 2, 230);
  g.fillStyle = text; g.font = `700 46px ${fd}`;
  g.fillText(fit(tt('Your {year} in mining').replace('{year}', String(r.year)).toUpperCase(), W - 160), W / 2, 305);
  g.fillStyle = dim; g.font = `400 32px ${fm}`;
  g.fillText(rangeText(r, lang), W / 2, 355);
  // the rows: a wide stat alone, the others in pairs
  const rows = [];
  for (const s of yearStats(r, netDiff, tt)) {
    const last = rows[rows.length - 1];
    if (!s.wide && last && last.length === 1 && !last[0].wide) last.push(s);
    else rows.push([s]);
  }
  const top = 430, rowH = Math.min(170, (H - 150 - top) / rows.length);
  g.textAlign = 'left';
  rows.forEach((row, i) => {
    const y = top + i * rowH;
    row.forEach((s, j) => {
      const x = 110 + j * 450, max = row.length === 1 ? W - 220 : 400;
      g.fillStyle = gold; g.font = `800 70px ${fd}`;
      g.fillText(fit(s.v, max), x, y + 66);
      g.fillStyle = dim; g.font = `400 28px ${fm}`;
      g.fillText(fit(s.l, max), x, y + 106);
    });
  });
  g.textAlign = 'center'; g.fillStyle = dim; g.font = `600 30px ${fd}`;
  g.fillText(fit('LoneStrike · ' + tt('solo mining on my own node'), W - 160), W / 2, H - 82);
  return c;
}

export default function YearReviewCard({ review, netDiff, tt = (x) => x, lang = 'en', cardStyle }) {
  const [msg, setMsg] = useState('');
  const list = useMemo(() => (review ? yearStats(review, netDiff, tt) : []), [review, netDiff, tt]);
  if (!review) return null;
  const share = () => {
    try {
      const c = drawPicture(review, netDiff, tt, lang);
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
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ fontFamily: 'var(--fd)', fontSize: '0.62rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--amber)', minWidth: 0 }}>
          ✦ {tt('Your {year} in mining').replace('{year}', String(review.year))}
        </div>
        <div style={{ fontFamily: 'var(--fm)', fontSize: '0.58rem', color: 'var(--text-3)', whiteSpace: 'nowrap' }}>{rangeText(review, lang)}</div>
      </div>
      <div className="yr-body" style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: 0 }}>
      <div className="yr-year" style={{ fontFamily: 'var(--fd)', fontWeight: 800, fontSize: '3.8rem', lineHeight: 1, margin: '0.4rem 0 0.1rem',
                    background: 'linear-gradient(180deg, var(--amber-hot, var(--amber)) 0%, var(--amber) 55%, var(--amber-dim, var(--amber)) 100%)',
                    WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
        {review.year}
      </div>
      <div className="yr-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem 0.8rem', marginTop: '0.8rem' }}>
        {list.map((s) => (
          <div key={s.k} data-yr={s.k} className={s.wide ? 'yr-wide' : undefined} style={{ gridColumn: s.wide ? '1 / -1' : undefined, minWidth: 0 }}>
            <div className="yr-v" style={{ fontFamily: 'var(--fd)', fontWeight: 700, fontSize: s.k === 'hashes' ? '2.2rem' : '1.45rem', color: 'var(--text-1)', lineHeight: 1.05, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.v}</div>
            <div style={{ fontFamily: 'var(--fm)', fontSize: '0.62rem', color: 'var(--text-2)', marginTop: 4 }}>{s.l}</div>
          </div>
        ))}
      </div>
      </div>
      <div style={{ paddingTop: '0.9rem', display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" data-yr-share="" onClick={share}
          style={{ flex: 1, background: 'rgba(var(--amber-rgb),0.12)', border: '1px solid var(--amber)', color: 'var(--amber)', cursor: 'pointer',
                   fontFamily: 'var(--fd)', fontSize: '0.72rem', letterSpacing: '0.16em', textTransform: 'uppercase', padding: '0.7rem', borderRadius: 6 }}>
          {tt('Share')}
        </button>
        {msg && <span style={{ fontFamily: 'var(--fm)', fontSize: '0.6rem', color: 'var(--text-3)' }}>{msg}</span>}
      </div>
    </div>
  );
}
