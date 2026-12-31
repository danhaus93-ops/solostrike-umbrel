// A field for one number (3.9.69). While somebody types, it shows exactly what was typed: it can be emptied, and "0." stays "0.".
// Gavin, on his miner's own page: "Why is the number pad flashing and wont stay open????????" Each live update made a new field
// there, and what he deleted came back.
//   value, onValue(n)   the number, and where a new one goes
//   fit(n)              the nearest number that may be set. The field shows it once it is left
//   none                a number that means "nothing set": the field is empty then, and an empty field gives it. Without it, a
//                       field left empty gets back the number it had
//   atOnce              what it changes takes effect right away (no Apply): numbers on the way to the one meant ("6" of "65")
//                       are kept back until they fit, or until the field is left
import React, { useRef, useState } from 'react';

// "0,12" too: in many countries the number pad has only a comma
export const typedNumber = (t) => { const n = parseFloat(String(t).replace(',', '.')); return Number.isFinite(n) ? n : null; };

export default function NumberField({ value, onValue, fit = (n) => n, none, atOnce = false, decimal = false, ...rest }) {
  const [draft, setDraft] = useState(null), had = useRef(value), fresh = useRef(false);      // fresh: tapped, and nothing typed yet
  const text = (v) => (v == null || v === none ? '' : String(v));
  const type = (raw) => {
    const t = raw.replace(decimal ? /[^\d.,]/g : /\D/g, '').slice(0, 9), n = typedNumber(t);
    fresh.current = false; setDraft(t);
    if (n === null) { if (none !== undefined) onValue(none); else if (!atOnce) onValue(had.current); }
    else if (!atOnce || fit(n) === n) onValue(fit(n));
  };
  const leave = () => { const n = draft === null ? null : typedNumber(draft); setDraft(null); if (n !== null && fit(n) !== value) onValue(fit(n)); };
  return (
    <input {...rest} type="text" inputMode={decimal ? 'decimal' : 'numeric'} autoComplete="off" value={draft === null ? text(value) : draft}
      onFocus={(e) => {
        had.current = value; fresh.current = true; setDraft(text(value));
        // all of it is marked, so typing replaces it: a tap on the empty part puts the cursor in front of the number, where deleting does nothing
        const f = e.target; setTimeout(() => { try { if (fresh.current && document.activeElement === f) f.setSelectionRange(0, f.value.length); } catch {} }, 0);
      }}
      onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={leave}/>
  );
}
