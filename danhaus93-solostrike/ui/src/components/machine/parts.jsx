// What the parts of an Antminer's page are made of (components/MachinePage.jsx)
import React from 'react';
import NumberField from '../NumberField.jsx';

export const th = (h) => (h / 1e12).toFixed(1), num = (n) => Math.round(n).toLocaleString('en-US'), keep = (n, a, b) => Math.max(a, Math.min(b, n));
export const Switch = ({ on, set, label }) => <button type="button" role="switch" aria-checked={on} aria-label={label} className={'sw' + (on ? ' on' : '')} onClick={() => set(!on)}><i/></button>;
// something that is on or off, with a word about it
export const Turn = ({ label, note, on, set }) => <div className="steps"><span><b>{label}</b>{note && <small>{note}</small>}</span><Switch on={on} label={label} set={set}/></div>;
// a number with − and +, that can be typed, too
export function Steps({ label, note, value, set, lo, hi, step = 1, unit }) {
  const part = step < 1 ? 1 / step : 1, fit = (v) => keep(Math.round(v * part) / part, lo, hi);
  return <div className="steps"><span><b>{label}</b>{note && <small>{note}</small>}</span><span className={'pm' + (hi >= 1000 ? ' wide' : '')}><button type="button" aria-label={label + ' −'} onClick={() => set(fit(value - step))}>−</button><NumberField aria-label={label} value={value} onValue={set} fit={fit} decimal={step < 1}/><em>{unit}</em><button type="button" aria-label={label + ' +'} onClick={() => set(fit(value + step))}>+</button></span></div>;
}
export const Line = ({ k, v }) => (v === null || v === undefined || v === '' || v === false ? null : <div className="kv"><span>{k}</span><b>{v}</b></div>);
// a line to write in; wrong: what is the matter with it
export function Field({ label, note, wrong, value, set, ...rest }) {
  return <label className={'fld' + (wrong ? ' no' : '')}><b>{label}</b><input type="text" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} value={value} onChange={(e) => set(e.target.value)} {...rest}/>{(wrong || note) && <small>{wrong || note}</small>}</label>;
}
// an address is too long for a phone: its beginning, its end, and the miner's name
export const brief = (u) => { const [a, ...n] = String(u || '').split('.'), s = a.length > 18 ? `${a.slice(0, 8)}…${a.slice(-4)}` : a; return n.length ? `${s}.${n.join('.')}` : s; };
