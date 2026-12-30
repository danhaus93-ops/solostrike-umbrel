// The way to the manual: at the top of Settings, and on the last page of the setup assistant. See ../manual.js.
import React from 'react';
import { IS_CASH } from '../coin.js';
import { manualUrl, isHandheld } from '../manual.js';

export default function ManualLink({ tt = (x) => x, wide = false }) {
  return (
    <a className="ls-manual" data-manual href={manualUrl(IS_CASH, isHandheld())} target="_blank" rel="noopener noreferrer"
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '.5em', flex: wide ? '1 1 auto' : 'none', boxSizing: 'border-box', padding: wide ? '0.75rem' : '6px 11px', color: 'var(--amber)', background: 'rgba(var(--amber-rgb),0.08)', border: '1px solid rgba(var(--amber-rgb),0.4)', borderRadius: wide ? 0 : 7, textDecoration: 'none', fontFamily: 'var(--fd)', fontSize: wide ? '0.72rem' : '0.62rem', fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
      <svg viewBox="0 0 24 24" width="1.25em" height="1.25em" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d="M12 6.2C10 4.7 7 4.2 3.4 4.4v14c3.6-.2 6.6.3 8.6 1.8 2-1.5 5-2 8.6-1.8v-14C17 4.2 14 4.7 12 6.2Zm0 0v14"/></svg>
      <span>{tt('Manual')}</span><small lang="en" style={{ fontSize: '.8em', opacity: .75 }}>PDF</small>
    </a>
  );
}
