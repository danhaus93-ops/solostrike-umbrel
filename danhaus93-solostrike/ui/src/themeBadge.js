// 3.9.46: which theme each Pulse pool's dashboard wears: the badge beside the OS (platformBadge.js).
//
// A broadcast carries the theme's id alone (api/src/pulse-theme.js). Its name and its two colors
// are read here, so an id this version doesn't know, a newer theme or nonsense, gets no badge.
// Versions before 3.9.46 say nothing.
import { IS_CASH } from './coin.js';
import { THEMES, PICKER_IDS, HOLIDAYS_ID, activeThemeId } from './themes.js';

// the theme's name in Settings, except where that is the app's own name
const NAMES = { cash: 'Classic', [HOLIDAYS_ID]: 'Holidays' };

export function themeOf(id) {
  if (typeof id !== 'string' || !PICKER_IDS.includes(id)) return null;
  const t = THEMES[activeThemeId(id)];
  return t ? { id, name: NAMES[id] || t.label, colors: [t.css['--amber'], t.css['--cyan']] } : null;
}

// The badge on a Strikers row, or null for none. Your own pool's theme is known here even
// before its broadcast comes back.
export function themeBadge(peer, ownTheme) {
  if (!peer) return null;
  return themeOf(peer.isOwn ? ownTheme || peer.theme : peer.theme);
}

// The pools by theme, as [{ key, name, colors, count }]: most pools first, then themes this version
// doesn't know (key 'other'), and last the pools too old to say (key 'unknown'), both without a
// name of their own. null while no pool says its theme.
export function themeSplit(themes) {
  if (!themes || typeof themes !== 'object') return null;
  const n = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const rows = [];
  let other = 0;
  for (const [id, count] of Object.entries(themes)) {
    if (id === 'unknown' || !n(count)) continue;
    const t = themeOf(id);
    if (t) rows.push({ key: id, name: t.name, colors: t.colors, count: n(count) }); else other += n(count);
  }
  if (!rows.length) return null;
  rows.sort((a, b) => b.count - a.count || PICKER_IDS.indexOf(a.key) - PICKER_IDS.indexOf(b.key));
  if (other) rows.push({ key: 'other', name: null, colors: null, count: other });
  if (n(themes.unknown)) rows.push({ key: 'unknown', name: null, colors: null, count: n(themes.unknown) });
  return rows;
}

// Should this browser tell the pool its theme now? Each says it when its own choice changes. One in
// which nobody ever picked a theme says it only while the pool has none, so that opening the
// dashboard on a new computer doesn't change the badge.
//   theme: the saved choice; picked: whether it was picked here; told: what this browser said last;
//   poolHas: what the pool goes by (undefined from an API before 3.9.46)
export function tellTheme({ theme, picked, told, poolHas }) {
  if (poolHas === undefined || !themeOf(theme)) return false;
  if (poolHas === null) return true;
  return !!picked && theme !== told;
}
