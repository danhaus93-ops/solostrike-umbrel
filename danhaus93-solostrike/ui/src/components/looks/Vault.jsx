// The Vault: the hashrate on the drums of a counter in brushed steel, beside the
// combination dial it turns; and Closest Strike on a dial of its own
import React, { useId } from 'react';
const P = '/vault/', DRUMS = 4, DW = 45, PW = 13;
const CH = '0123456789';

export function VaultHero({ text, unit, level = 1, note = '', up = true }) {
  const id = useId().replace(/:/g, ''), chars = text.split(''), digits = chars.filter((c) => c !== '.').length, cells = [...Array(Math.max(0, DRUMS - digits)).fill(''), ...chars];
  const wide = cells.reduce((w, c) => w + (c === '.' ? PW : DW), 0), k = 204 / wide; let x = 0;
  return (
    <svg viewBox="0 0 343 134" width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label={`${text} ${unit}${note ? `, ${note}` : ''}`}>
      <defs>
        <linearGradient id={`${id}d`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#020403"/><stop offset=".2" stopColor="#1c2320"/><stop offset=".46" stopColor="#58635d"/><stop offset=".56" stopColor="#4c5751"/><stop offset=".82" stopColor="#161c19"/><stop offset="1" stopColor="#020403"/></linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#000" stopOpacity=".92"/><stop offset=".2" stopColor="#000" stopOpacity=".3"/><stop offset=".36" stopColor="#000" stopOpacity="0"/><stop offset=".66" stopColor="#000" stopOpacity="0"/><stop offset=".82" stopColor="#000" stopOpacity=".34"/><stop offset="1" stopColor="#000" stopOpacity=".94"/></linearGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#dfffee" stopOpacity=".20"/><stop offset=".34" stopColor="#dfffee" stopOpacity=".05"/><stop offset=".36" stopColor="#dfffee" stopOpacity="0"/></linearGradient>
        <linearGradient id={`${id}i`} x1="0" y1="0" x2="0" y2="1"><stop offset=".15" stopColor="#8f8a76"/><stop offset=".5" stopColor="#fffbe9"/><stop offset=".85" stopColor="#8f8a76"/></linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6dc9a"/><stop offset=".45" stopColor="#c79a4b"/><stop offset="1" stopColor="#6d4a18"/></linearGradient>
        <filter id={`${id}q`} x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="7"/></filter>
        <radialGradient id={`${id}y`} gradientUnits="userSpaceOnUse" cx="286" cy="30" r="170" gradientTransform="translate(0 6) scale(1 .8)"><stop offset="0" stopColor="#fff3c4" stopOpacity=".75"/><stop offset=".4" stopColor="#ffe9a8" stopOpacity=".26"/><stop offset="1" stopColor="#ffe9a8" stopOpacity="0"/></radialGradient>
        <radialGradient id={`${id}z`}><stop offset="0" stopColor="#7dffb4" stopOpacity=".55"/><stop offset="1" stopColor="#3dd98a" stopOpacity="0"/></radialGradient>
        <radialGradient id={`${id}l`}><stop offset=".55" stopColor="#42e69c" stopOpacity=".5"/><stop offset="1" stopColor="#42e69c" stopOpacity="0"/></radialGradient>
        <clipPath id={`${id}w`}><rect x="10" y="17" width="204" height="66" rx="2.5"/></clipPath>
        <clipPath id={`${id}h`}><path d="M4 7H78L83 2H141L146 7H220Q224 7 224 11V107Q224 111 220 111H4Q0 111 0 107V11Q0 7 4 7Z"/></clipPath>
      </defs>
      <path d="M4 7H78L83 2H141L146 7H220Q224 7 224 11V107Q224 111 220 111H4Q0 111 0 107V11Q0 7 4 7Z" transform="translate(1.5 4)" fill="#000" opacity=".6"/>
      <image href={`${P}steel.webp`} x="0" y="0" width="280" height="112" preserveAspectRatio="none" clipPath={`url(#${id}h)`}/>
      <path d="M4 7H78L83 2H141L146 7H220Q224 7 224 11V107Q224 111 220 111H4Q0 111 0 107V11Q0 7 4 7Z" fill="none" stroke="#0a0f0d" strokeWidth="1.2"/><path d="M4.4 8.2H78.6L83.4 3.3H140.6L145.4 8.2H219.6Q222.8 8.2 222.8 11.4" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".8"/>
      <rect x="7" y="14" width="210" height="72" rx="4.5" fill={`url(#${id}b)`} stroke="#2a1c08" strokeWidth=".8"/>
      <rect x="10" y="17" width="204" height="66" rx="2.5" fill="#000"/>
      <g clipPath={`url(#${id}w)`}>
        <g transform={`translate(10 17) scale(${k} 1)`}>
          {cells.map((c, i) => {
            const at = x, w = c === '.' ? PW : DW; x += w; if (c === '.') return <g key={i}><rect x={at} width={w} height="66" fill="#050807"/><circle cx={at + w / 2} cy="50" r="3.6" fill="#fffbe9"/><circle cx={at + w / 2} cy="50" r="6.5" fill="#42e69c" opacity=".25"/></g>;
            const v = CH.indexOf(c), f = { textAnchor: 'middle', fontFamily: 'Oswald', fontWeight: 500, fontSize: 45, x: at + w / 2 };
            return <g key={i}><rect x={at + .8} width={w - 1.6} height="66" fill={`url(#${id}d)`}/>
              {v >= 0 && <><text {...f} y="-3.5" fill="#d8d3c0">{CH[(v + 9) % 10]}</text><text {...f} y="49.5" fill={`url(#${id}i)`}>{c}</text><text {...f} y="102.5" fill="#d8d3c0">{CH[(v + 1) % 10]}</text></>}
              <rect x={at + .8} width={w - 1.6} height="66" fill={`url(#${id}s)`}/></g>;
          })}
        </g>
        <rect x="10" y="17" width="204" height="66" fill={`url(#${id}g)`}/>
      </g>
      <image href={`${P}brass.webp`} x="10" y="91" width="66" height="15" preserveAspectRatio="none"/><rect x="10" y="91" width="66" height="15" fill="none" stroke="#2a1c08" strokeWidth=".8"/><circle cx="14" cy="98.5" r="1.3" fill="#6d4a18"/><circle cx="72" cy="98.5" r="1.3" fill="#6d4a18"/>
      <text x="43" y="102.6" textAnchor="middle" fontFamily="Josefin Sans" fontWeight="700" fontSize="11.5" letterSpacing="1" fill="#2b1c06">{unit}</text>
      {note && <g><rect x="84" y="91" width="62" height="15" rx="1.5" fill="#0a100d" stroke="#0a0f0d"/><text x="115" y="102" textAnchor="middle" fontFamily="JetBrains Mono" fontWeight="700" fontSize="9.6" fill={up ? '#6ff0b2' : '#ff8d86'}>{note}</text></g>}
      {[156, 166, 176, 186, 196, 206].map((q) => <path key={q} d={`M${q} 92V105`} stroke="#0a0f0d" strokeWidth="3.4" strokeLinecap="round"/>)}
      <g style={{ mixBlendMode: 'screen', opacity: .35 + .65 * Math.min(1, Math.max(0, level)) }}>
        <path d="M246 42H324L330 124H122Z" fill={`url(#${id}y)`} filter={`url(#${id}q)`}/><ellipse cx="286" cy="37" rx="62" ry="30" fill={`url(#${id}z)`}/>
      </g>
      <image href={`${P}lamp.webp`} x="232" y="1" width="107.6" height="133" style={{ filter: `brightness(${(.7 + .42 * Math.min(1, level)).toFixed(2)}) drop-shadow(0 5px 5px rgba(0,0,0,.7))` }}/>
    </svg>
  );
}

function VDial({ cx, cy, r, turn }) {
  return (
    <g>
      <ellipse cx={cx + 2} cy={cy + 6} rx={r} ry={r} fill="#000" opacity=".5"/>
      <image href={`${P}dial.webp`} x={cx - r} y={cy - r} width={2 * r} height={2 * r} style={{ transform: `rotate(${turn}deg)`, transformOrigin: `${cx}px ${cy}px`, transition: 'transform 1.4s cubic-bezier(.3,1.2,.5,1)' }}/>
      <path d={`M${cx - 6} ${cy - r - 5}H${cx + 6}L${cx} ${cy - r + 9}Z`} fill="#e3b75f" stroke="#2a1c08" strokeWidth=".9" strokeLinejoin="round"/>
    </g>
  );
}

export function VaultDial({ value, frac, label }) {
  const id = useId().replace(/:/g, ''), R = 69, C = 2 * Math.PI * R, a = .76;
  return (
    <svg viewBox="0 0 160 160" width="158" height="158" style={{ display: 'block' }} role="img" aria-label={label}>
      <defs><radialGradient id={`${id}l`}><stop offset=".6" stopColor="#42e69c" stopOpacity=".45"/><stop offset="1" stopColor="#42e69c" stopOpacity="0"/></radialGradient></defs>
      <circle cx="80" cy="80" r="80" fill={`url(#${id}l)`}/>
      <circle cx="80" cy="80" r={R} fill="none" stroke="#050908" strokeWidth="11"/><circle cx="80" cy="80" r={R} fill="none" stroke="#10201a" strokeWidth="8"/>
      <circle cx="80" cy="80" r={R} fill="none" stroke="#5ff0ac" strokeWidth="6" strokeDasharray={`${C * Math.max(.012, frac)} ${C}`} transform="rotate(-90 80 80)" style={{ filter: 'drop-shadow(0 0 5px rgba(80,240,170,.8))' }}/>
      <VDial cx={80} cy={80} r={58} turn={-frac * 360}/>
    </svg>
  );
}
