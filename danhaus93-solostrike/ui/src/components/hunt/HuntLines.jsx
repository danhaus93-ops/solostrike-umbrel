// What the Hash Ticker and the Nonce Field say in words, over the foot of the picture (3.9.55): the last share beside the
// best one and beside what a block takes, digit under digit, so that it can be seen how many zeros are missing; and what the
// field is. Gavin: "Everything needs to be accurate, real and functional!"
import React, { useEffect, useState } from 'react';
import { onBeat } from '../../share-beat.js';
import { NONCES, hashOf, knownShares, passesOf, startOf, zerosIn } from '../../hunt-shares.js';
import { short } from '../../hunt-said.js';

// The rows are one grid, so that the hashes stand digit under digit whatever the words before them are in the reader's language.
// On the smallest phones the words at the end of a line give way to them
const CSS = `
.hl{position:absolute;left:0;right:0;bottom:0;z-index:1;pointer-events:none;container-type:inline-size;padding:16px 7px 5px;direction:ltr;font-family:var(--fm);font-size:10px;line-height:1.42;background:linear-gradient(180deg,transparent,var(--hl-bg) 13px)}
.hl.field{padding:5px 1px 0;height:var(--hunt-foot,36px);box-sizing:border-box;background:none}.hl-w{display:flex;justify-content:space-between;gap:10px;font-size:9px;color:var(--text-2);white-space:nowrap}.hl-w > :first-child{overflow:hidden;text-overflow:ellipsis}.hl-w > :last-child{flex:none}
.hl-g{display:grid;grid-template-columns:auto minmax(0,1fr) auto;column-gap:7px;align-items:baseline;white-space:nowrap}
.hl-l{grid-column:1;font-family:var(--fd);font-size:8.6px;letter-spacing:.08em;text-transform:uppercase;color:var(--text-2);overflow:hidden;text-overflow:ellipsis;min-width:58px;max-width:92px;box-sizing:border-box}
.hl-h{grid-column:2;min-width:0;overflow:hidden;color:var(--text-1);opacity:.92;font-variant-ligatures:none}.hl-h b{font-weight:700;color:var(--amber);opacity:1}
@container (max-width:285px){.hl-n.few,.hl-w > :last-child{display:none}}
.hl-n{grid-column:3;font-size:9px;color:var(--text-2);font-variant-numeric:tabular-nums}
.hl-new{animation:hlnew .9s ease-out}@keyframes hlnew{0%{background:rgba(var(--amber-rgb),.55)}100%{background:transparent}}
@media (prefers-reduced-motion: reduce){.hl-new{animation:none}}
@media (min-width:1700px){.hl{font-size:12px;padding:20px 10px 7px}.hl-l{font-size:10.4px;max-width:130px}.hl-n,.hl-w{font-size:11px}}
`;
const Hash = ({ hash }) => { const n = zerosIn(hash); return <><b>{hash.slice(0, n)}</b>{hash.slice(n)}</>; };
// the last share, new with each beat. Those that stand there when the page opens come with the list, a moment later. How much
// later, nobody knows: until there is one it looks every second and a half, in Performance Mode, too (3.9.71: on a slow line
// that one stood without it for a minute)
function useLast(still) {
  const last = () => { const l = knownShares(); return l.length ? l[l.length - 1] : null; }, [s, set] = useState(last), none = !s;
  useEffect(() => { const look = () => set(last()), stop = still ? null : onBeat(() => setTimeout(look, 0)), id = setInterval(look, still && !none ? 60e3 : 1500), soon = setTimeout(look, 700); return () => { if (stop) stop(); clearInterval(id); clearTimeout(soon); }; }, [still, none]); return s;
}

export function HashLines({ best, need, still = false, bg = 'rgba(20,22,26,.94)', tt }) {
  const s = useLast(still), last = s ? hashOf(s) : '', rows = [[tt('Last share'), last, s && s.beat], [tt('Best share'), best > 0 ? startOf(best) : '', 0], [tt('Block'), need > 0 ? startOf(need) : '', 0]].filter((r) => r[1]);
  return rows.length ? (
    <div className="hl" data-hunt-lines="" style={{ '--hl-bg': bg }}><style>{CSS}</style>
      <div className="hl-g">{rows.map(([word, hash, beat], i) => <React.Fragment key={i}><span className="hl-l">{word}</span><span className="hl-h"><span className={beat && !still ? 'hl-new' : undefined} key={beat || 'x'}><Hash hash={hash}/></span></span><span className="hl-n few">{tt('{n} zeros').replace('{n}', zerosIn(hash))}</span></React.Fragment>)}</div>
    </div>) : null;
}

export function FieldLines({ hashrate, still = false, nameOf = (x) => x, tt }) {
  const s = useLast(still), lit = knownShares().filter((o) => o.nonce != null).length, n = passesOf(hashrate), often = n >= 100 ? short(n) : n >= 1 ? n.toFixed(1) : n > 0 ? n.toFixed(Math.min(9, -Math.floor(Math.log10(n)))) : '0';
  return (
    <div className="hl field" data-hunt-lines=""><style>{CSS}</style>
      {s && s.nonce != null && <div className="hl-g"><span className="hl-l">{tt('Last share')}</span><span className="hl-h" style={{ textOverflow: 'ellipsis' }}><span className={s.beat && !still ? 'hl-new' : undefined} key={s.beat || 'x'}><b>{s.nonce.toString(16).padStart(8, '0')}</b>{` · ${nameOf(s.who)}`}</span></span><span className="hl-n">{short(s.d)}</span></div>}
      <div className="hl-w"><span>{tt('{n} nonces, {m}× a second').replace('{n}', NONCES.toLocaleString('en-US')).replace('{m}', often)}</span><span>{tt('Shares')} {lit}</span></div>
    </div>);
}
