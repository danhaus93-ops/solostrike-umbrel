// The Vault: the hashrate on the drums of a counter in brushed steel, beside the
// combination dial it turns; and Closest Strike on a dial of its own
import React, { useEffect, useId, useRef } from 'react';
import { calm } from '../steam/calm.js';
// how wide a wheel and the point's strip are, and how large their figures, for so many wheels
const WHEEL = { 3: [62, 18, 56], 4: [45.5, 16, 47], 5: [36.6, 14, 39] };

// One wheel of the counter. It turns to its new figure the short way round, 9 to 0 too
export function Wheel({ v, x, w, size, ink, face = 'Oswald', weight = '500', low = 0.356 }) {
  const last = useRef(null), was = last.current == null ? v : last.current, now = was + ((((v - was) % 10) + 15) % 10) - 5, row = size * 1.13, still = calm();
  useEffect(() => { last.current = now; });
  const rows = []; for (let i = Math.min(was, now) - 1; i <= Math.max(was, now) + 1; i++) rows.push(i);
  return <g data-wheel="" style={{ transform: `translateY(${(-now * row).toFixed(2)}px)`, transition: still ? 'none' : 'transform .85s cubic-bezier(.35,1.25,.5,1)' }}>{rows.map((i) => <text key={i} x={x + w / 2} y={33 + size * low + i * row} textAnchor="middle" fontFamily={face} fontWeight={weight} fontSize={size} fill={ink}>{((i % 10) + 10) % 10}</text>)}</g>;
}

export function VaultHero({ text, unit, level = 1, note = '', up = true }) {
  const id = useId().replace(/:/g, ''), chars = text.split(''), n = chars.filter((c) => c !== '.').length, [DW, PW, size] = WHEEL[Math.max(3, Math.min(5, n))], cells = [...Array(Math.max(0, 3 - n)).fill(''), ...chars];
  const wide = cells.reduce((w, c) => w + (c === '.' ? PW : DW), 0), k = 204 / wide, lit = .7 + .42 * Math.min(1, Math.max(0, level)); let x = 0, place = cells.filter((c) => c !== '.').length;
  return (
    <svg viewBox="0 0 343 134" width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label={`${text} ${unit}${note ? `, ${note}` : ''}`}>
      <defs>
        <linearGradient id={`${id}d`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#020403"/><stop offset=".2" stopColor="#1c2320"/><stop offset=".46" stopColor="#58635d"/><stop offset=".56" stopColor="#4c5751"/><stop offset=".82" stopColor="#161c19"/><stop offset="1" stopColor="#020403"/></linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#000" stopOpacity=".97"/><stop offset=".12" stopColor="#000" stopOpacity=".62"/><stop offset=".3" stopColor="#000" stopOpacity=".22"/><stop offset=".48" stopColor="#000" stopOpacity="0"/><stop offset=".7" stopColor="#000" stopOpacity=".2"/><stop offset=".88" stopColor="#000" stopOpacity=".62"/><stop offset="1" stopColor="#000" stopOpacity=".97"/></linearGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#dfffee" stopOpacity=".20"/><stop offset=".34" stopColor="#dfffee" stopOpacity=".05"/><stop offset=".36" stopColor="#dfffee" stopOpacity="0"/></linearGradient>
                <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6dc9a"/><stop offset=".45" stopColor="#c79a4b"/><stop offset="1" stopColor="#6d4a18"/></linearGradient>
        <filter id={`${id}q`} x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="7"/></filter>
        <radialGradient id={`${id}y`} gradientUnits="userSpaceOnUse" cx="286" cy="30" r="170" gradientTransform="translate(0 6) scale(1 .8)"><stop offset="0" stopColor="#fff3c4" stopOpacity=".75"/><stop offset=".4" stopColor="#ffe9a8" stopOpacity=".26"/><stop offset="1" stopColor="#ffe9a8" stopOpacity="0"/></radialGradient>
        <radialGradient id={`${id}p`}><stop offset=".35" stopColor="#7dffb4" stopOpacity=".95"/><stop offset="1" stopColor="#3dd98a" stopOpacity="0"/></radialGradient><radialGradient id={`${id}z`}><stop offset="0" stopColor="#7dffb4" stopOpacity=".55"/><stop offset="1" stopColor="#3dd98a" stopOpacity="0"/></radialGradient>
        <radialGradient id={`${id}l`}><stop offset=".55" stopColor="#42e69c" stopOpacity=".5"/><stop offset="1" stopColor="#42e69c" stopOpacity="0"/></radialGradient>
        <clipPath id={`${id}w`}><rect x="10" y="17" width="204" height="66" rx="2.5"/></clipPath>
        <clipPath id={`${id}h`}><path d="M4 7H78L83 2H141L146 7H220Q224 7 224 11V107Q224 111 220 111H4Q0 111 0 107V11Q0 7 4 7Z"/></clipPath>
      </defs>
      <path d="M4 7H78L83 2H141L146 7H220Q224 7 224 11V107Q224 111 220 111H4Q0 111 0 107V11Q0 7 4 7Z" transform="translate(1.5 4)" fill="#000" opacity=".6"/>
      <image href="/vault/steel.webp?v=0a3bd614" x="0" y="0" width="280" height="112" preserveAspectRatio="none" clipPath={`url(#${id}h)`}/>
      <path d="M4 7H78L83 2H141L146 7H220Q224 7 224 11V107Q224 111 220 111H4Q0 111 0 107V11Q0 7 4 7Z" fill="none" stroke="#0a0f0d" strokeWidth="1.2"/><path d="M4.4 8.2H78.6L83.4 3.3H140.6L145.4 8.2H219.6Q222.8 8.2 222.8 11.4" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".8"/>
      <rect x="7" y="14" width="210" height="72" rx="4.5" fill={`url(#${id}b)`} stroke="#2a1c08" strokeWidth=".8"/>
      <rect x="10" y="17" width="204" height="66" rx="2.5" fill="#000"/>
      <g clipPath={`url(#${id}w)`}>
        <g transform={`translate(10 17) scale(${k} 1)`}>
          {cells.map((c, i) => {
            const at = x, w = c === '.' ? PW : DW; x += w; if (c === '.') return <g key="point"><rect x={at} width={w} height="66" fill="#050807"/><circle cx={at + w / 2} cy="47.6" r="12" fill={`url(#${id}p)`}/><circle cx={at + w / 2} cy="47.6" r="5.6" fill="#fffef4" stroke="#8dffc6" strokeWidth="1.2"/></g>;
            place -= 1; const v = c === '' ? -1 : Number(c);          // keyed from the right: the last wheel stays the last
            return <g key={`w${place}`}><rect x={at + .8} width={w - 1.6} height="66" fill={`url(#${id}d)`}/>
              {v >= 0 && <Wheel v={v} x={at} w={w} size={size} ink="#fff8e4"/>}
              <rect x={at + .8} width={w - 1.6} height="66" fill={`url(#${id}s)`}/></g>;
          })}
        </g>
        <rect x="10" y="17" width="204" height="66" fill={`url(#${id}g)`}/>
      </g>
      <image href="/vault/brass.webp?v=e5e64337" x="10" y="91" width="66" height="15" preserveAspectRatio="none"/><rect x="10" y="91" width="66" height="15" fill="none" stroke="#2a1c08" strokeWidth=".8"/><circle cx="14" cy="98.5" r="1.3" fill="#6d4a18"/><circle cx="72" cy="98.5" r="1.3" fill="#6d4a18"/>
      <text x="43" y="102.6" textAnchor="middle" fontFamily="Josefin Sans" fontWeight="700" fontSize="11.5" letterSpacing="1" fill="#2b1c06">{unit}</text>
      {note && <g><rect x="84" y="91" width="62" height="15" rx="1.5" fill="#0a100d" stroke="#0a0f0d"/><text x="115" y="102" textAnchor="middle" fontFamily="JetBrains Mono" fontWeight="700" fontSize="9.6" fill={up ? '#6ff0b2' : '#ff8d86'}>{note}</text></g>}
      {[156, 166, 176, 186, 196, 206].map((q) => <path key={q} d={`M${q} 92V105`} stroke="#0a0f0d" strokeWidth="3.4" strokeLinecap="round"/>)}
      <g style={{ mixBlendMode: 'screen', opacity: .35 + .65 * Math.min(1, Math.max(0, level)) }}>
        <path d="M246 42H324L330 124H122Z" fill={`url(#${id}y)`} filter={`url(#${id}q)`}/><ellipse cx="286" cy="37" rx="62" ry="30" fill={`url(#${id}z)`}/>
      </g>
      {/* the lamp, dimmer or brighter by a veil in its shape: an iPhone knows no brightness filter on a part of a drawing */}
      <mask id={`${id}m`} style={{ maskType: 'alpha' }}><image href="/vault/lamp.webp?v=9ea982f5" x="232" y="1" width="107.6" height="133"/></mask>
      <image href="/vault/lamp.webp?v=9ea982f5" x="232" y="1" width="107.6" height="133" style={{ filter: 'drop-shadow(0 5px 5px rgba(0,0,0,.7))' }}/>
      <rect x="232" y="1" width="107.6" height="133" fill={lit < 1 ? '#000' : '#fff'} opacity={(lit < 1 ? 1 - lit : (lit - 1) * .6).toFixed(3)} mask={`url(#${id}m)`}/>
    </svg>
  );
}

function VDial({ cx, cy, r, turn }) {
  return (
    <g>
      <ellipse cx={cx + 2} cy={cy + 6} rx={r} ry={r} fill="#000" opacity=".5"/>
      <image href="/vault/dial.webp?v=f11d54c8" x={cx - r} y={cy - r} width={2 * r} height={2 * r} style={{ transform: `rotate(${turn}deg)`, transformOrigin: `${cx}px ${cy}px`, transition: 'transform 1.4s cubic-bezier(.3,1.2,.5,1)' }}/>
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
