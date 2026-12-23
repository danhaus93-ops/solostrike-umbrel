// The Steampunk theme's things on the cards (3.9.37), from Gavin's painted sheets: the mine
// cart and the locomotive, the tube, the watch, the lamp, the electricity meter, the podium
// and the cabinet; green copper in LoneStrike Cash. What they say is the app's own.
import React from 'react';
import { IS_CASH } from '../../coin.js';
import { ORE } from '../../ore-art.js';
import { calm } from './calm.js';

export const ART = IS_CASH ? {
  cart: '/steam/cart-cash.webp?v=3f3a1f68', wheel: '/steam/wheel-cash.webp?v=d6770e2b', loco: '/steam/loco-cash.webp?v=5d6a3b14',
  tubeTop: '/steam/tube-top-cash.webp?v=2f7dcc13', tubeGlass: '/steam/tube-glass-cash.webp?v=231bb6fc', tubeFoot: '/steam/tube-foot-cash.webp?v=53b805cb',
  watch: '/steam/watch-cash.webp?v=8af573f4', lamp: '/steam/lamp-cash.webp?v=b16d39cc', meter: '/steam/meter-cash.webp?v=50f544e7', plate: '/steam/nameplate-cash.webp?v=dba356fc', sign: '/steam/nameplate-s-cash.webp?v=d54ebbd3',
  podium: '/steam/podium.webp?v=eb1e3805', cabinet: '/steam/case-cash.webp?v=b51708e0',
} : {
  cart: '/steam/cart.webp?v=c427247b', wheel: '/steam/wheel.webp?v=2bf06506', loco: '/steam/loco.webp?v=d7970062',
  tubeTop: '/steam/tube-top.webp?v=9ccaa3fd', tubeGlass: '/steam/tube-glass.webp?v=b11c2073', tubeFoot: '/steam/tube-foot.webp?v=d7a7157b',
  watch: '/steam/watch.webp?v=2a8b8938', lamp: '/steam/lamp.webp?v=f4948d72', meter: '/steam/meter.webp?v=9715f4e8', plate: '/steam/nameplate.webp?v=049aac38', sign: '/steam/nameplate-s.webp?v=e46cc9da',
  podium: '/steam/podium.webp?v=eb1e3805', cabinet: '/steam/case.webp?v=f16926ec',
};
const INK = IS_CASH ? '#04211a' : '#2b1a08';                                 // what is struck into brass, or green copper
const Img = ({ src, s, ...rest }) => <img src={src} alt="" draggable={false} style={{ position: 'absolute', display: 'block', ...s }} {...rest}/>;

// A brass plate with a screw at each end, `h` px high and as wide as it is asked to be;
// short: the one the carts carry, of one piece
export const Plate = ({ h, short = false, style, children, ...rest }) => (
  <div style={{ boxSizing: 'border-box', height: h, ...(short ? { background: `url(${ART.sign}) center / 100% 100% no-repeat` } : { borderStyle: 'solid', borderColor: 'transparent', borderWidth: `0 ${h / 2}px`, borderImage: `url(${ART.plate}) 0 34 0 34 fill / 0 ${h / 2}px 0 ${h / 2}px stretch` }),
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: INK, textShadow: '0 1px 0 rgba(255,255,255,.35)', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.7))', whiteSpace: 'nowrap', ...style }} {...rest}>{children}</div>
);

// A cart `w` px wide with its ore; number and name on its plate. Its wheels turn while it rolls (.lc-roll)
export const CART_H = 0.98;
export function Cart({ b, num, name, w, first, empty = false }) {
  const top = w * 0.245, h = w * 0.7338, s = { left: 0, top, width: w, height: h }, r = w * 0.2831, ph = w * 0.27;
  return (
    <div data-cart={b ? b.height : ''} style={{ position: 'relative', width: w, height: top + h }}>
      <Img src={ART.cart} s={s}/>
      {first && <i aria-hidden="true" style={{ position: 'absolute', left: '10%', width: '80%', top: '-8%', height: '72%', background: 'radial-gradient(closest-side, rgba(var(--amber-rgb),.55), transparent)', animation: 'lcGlow 2.8s ease-in-out infinite' }}/>}
      {!empty && <Img src={ORE[(b ? b.height : 0) % ORE.length]} s={{ left: w * 0.23, top: 0, width: w * 0.54, height: w * 0.54 }}/>}
      <Img src={ART.cart} s={{ ...s, clipPath: 'inset(15.3% 0 0 0)' }}/>
      {[0.2896, 0.711].map((x) => <Img key={x} src={ART.wheel} className="lc-wheel" s={{ left: w * x - r / 2, top: top + h * 0.8035 - r / 2, width: r, height: r }}/>)}
      {num && <Plate short h={ph} style={{ position: 'absolute', left: w * 0.11, width: w * 0.78, top: top + h * 0.255 }}>
        <b style={{ fontFamily: name ? 'var(--fm)' : 'var(--fd)', fontSize: w * (name ? 0.112 : 0.15), lineHeight: 1.08, letterSpacing: name ? '-.02em' : '.04em' }}>{num}</b>
        {name && <span style={{ fontFamily: 'var(--fd)', fontWeight: 600, fontSize: w * 0.086, lineHeight: 1.08 }}>{name}</span>}
      </Plate>}
    </div>
  );
}

// The locomotive, `w` px wide, under steam
export const LOCO_H = 0.665;
export const Loco = ({ w }) => (
  <div data-loco="" style={{ position: 'relative', width: w, height: w * LOCO_H }}>
    {!calm() && [0, 1, 2, 3, 4].map((i) => <i key={i} aria-hidden="true" className="lc-puff" style={{ left: w * 0.735, top: w * -0.06, width: w * 0.2, height: w * 0.2, animationDelay: `${-i * 0.6 - (i % 2) * 0.13}s` }}/>)}
    <Img src={ART.loco} s={{ left: 0, top: 0, width: w, height: w * LOCO_H }}/>
  </div>
);

// The pocket watch: a hand for the seconds, and how long it has been written under its middle
export function Watch({ s, text, unit, size }) {
  return (
    <div style={{ position: 'relative', flex: 'none', height: size, aspectRatio: '240 / 313', background: `url(${ART.watch}) center / 100% 100% no-repeat` }}>
      <svg viewBox="0 0 240 313" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}>
        <g style={{ transformOrigin: '120px 193px', transform: `rotate(${s * 6}deg)`, transition: calm() ? undefined : 'transform .25s cubic-bezier(.4,2.2,.6,1)' }}><path d="M120 211V120" stroke="#a02c18" strokeWidth="4.6" strokeLinecap="round"/><path d="M120 128V113" stroke="#a02c18" strokeWidth="2.4" strokeLinecap="round"/></g>
        <circle cx="120" cy="193" r="7.5" fill="#6d4a1f" stroke="#e8c98d" strokeWidth="2"/>
        <text x="120" y="171" textAnchor="middle" fontFamily="var(--fd)" fontWeight="600" fontSize="23" fill="#6b4d2b">{unit}</text>
        <text x="120" y="247" textAnchor="middle" fontFamily="var(--fd)" fontWeight="700" fontSize={text.length > 4 ? 44 : 50} fill="#2b1c0e" stroke="#eadcb8" strokeWidth="9" strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{text}</text>
      </svg>
    </div>
  );
}

// An indicator lamp with a light of `color` in it
export const Bulb = ({ color, size = 22, on = true }) => (
  <i className="lc-bulb" aria-hidden="true" style={{ position: 'relative', display: 'block', flex: 'none', width: size, height: size, borderRadius: '50%', background: `url(${ART.lamp}) center / 100% 100% no-repeat`, boxShadow: on ? `0 0 ${size * 0.4}px color-mix(in srgb, ${color} 70%, transparent)` : undefined }}>
    {on && <i style={{ position: 'absolute', inset: '17%', borderRadius: '50%', background: `radial-gradient(circle at 40% 34%, rgba(255,255,255,.9), color-mix(in srgb, ${color} 85%, transparent) 34%, color-mix(in srgb, ${color} 55%, transparent) 72%, transparent)` }}/>}
  </i>
);

// The electricity meter: the red mark on its disk goes by as often as the crew's watts turn it
export function Meter({ watts, size }) {
  const turn = watts > 0 ? Math.max(0.9, Math.min(24, 9000 / watts)) : 0;
  return (
    <div aria-hidden="true" style={{ position: 'relative', flex: 'none', width: size, aspectRatio: '257 / 276', background: `url(${ART.meter}) center / 100% 100% no-repeat` }}>
      <i style={{ position: 'absolute', left: '27.2%', width: '45.6%', top: '46.9%', height: '4.6%', overflow: 'hidden', background: 'linear-gradient(180deg,#f3f0ea,#8f8b84 60%,#55514b)' }}>
        {turn > 0 && !calm() && <i className="lc-disk" style={{ animationDuration: `${turn}s` }}/>}
      </i>
    </div>
  );
}

// The podium: where a miner stands on each step (x, top) and where the middle of its metal plate
// is (px, plate), all 0..1 of the picture; the two at the sides are half behind the first
export const STEPS = [{ x: 0.5, top: 0.062, px: 0.5, plate: 0.538 }, { x: 0.178, top: 0.287, px: 0.197, plate: 0.642 }, { x: 0.822, top: 0.393, px: 0.802, plate: 0.697 }];
export const PODIUM_H = 0.545;

// The cabinet as a frame round what stands in it, k: how large its wood is drawn
export const Cabinet = ({ k = 0.42, lit = false, plate, children, ...rest }) => (
  <div style={{ position: 'relative', boxSizing: 'border-box', height: '100%', borderStyle: 'solid', borderColor: 'transparent', borderWidth: `${84 * k}px ${73 * k}px ${167 * k}px ${79 * k}px`, borderImage: `url(${ART.cabinet}) 84 73 167 79 fill / ${84 * k}px ${73 * k}px ${167 * k}px ${79 * k}px stretch` }} {...rest}>
    <div className="lc-in-case" style={{ background: lit ? 'radial-gradient(75% 80% at 50% 55%, rgba(var(--amber-rgb),.5), transparent 75%)' : undefined }}>{children}</div>
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: -167 * k * 0.8, height: 167 * k * 0.62, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>{plate}</div>
  </div>
);
