// The Holidays theme's calendar (3.9.7; regions 3.9.11).
//
// Holidays is one choice in Settings → Themes. It shows each holiday's look
// for the whole month the holiday is in, from the 1st, by this browser's own
// clock, with a few holidays on dates of their own over the month's look.
// Months without a holiday get a surprise: one of three summer looks, the
// same pick on every device, and never the same twice in a row. The looks
// themselves are in holiday-themes.js.
//
// Two calendars, by region (Settings → Themes, under Holidays; automatic by
// default, from the browser's region): the United States', as since 3.9.7,
// and a worldwide one that keeps the holidays shared around the world and puts
// Lunar New Year, Bitcoin Pizza Day, Diwali and Día de Muertos in place of the
// US-only ones. Bitcoin Pizza Day (May 22, 2010: 10,000 BTC for two pizzas)
// has its week in both.
export const HOLIDAYS_ID = 'holidays';
export const HOLIDAY_REGIONS = ['us', 'world'];
export const LS_HOLIDAY_REGION = 'ss_holiday_region_v1';    // 'auto' (default), 'us' or 'world'

// month (0 = January) → holiday look
export const HOLIDAY_MONTHS = {
  us: {
    0: 'newyear',       // New Year's Day, Jan 1
    1: 'valentines',    // Valentine's Day, Feb 14
    2: 'stpatricks',    // St. Patrick's Day, Mar 17
    3: 'easter',        // Easter: a Sunday in March or April; April is its month
    4: 'memorial',      // Memorial Day, the last Monday of May
    6: 'july4',         // Independence Day, Jul 4
    8: 'laborday',      // Labor Day, the first Monday of September
    9: 'halloween',     // Halloween, Oct 31
    10: 'thanksgiving', // Thanksgiving, the fourth Thursday of November
    11: 'christmas',    // Christmas, Dec 25
  },
  world: {
    0: 'newyear',
    1: 'valentines',
    2: 'stpatricks',
    3: 'easter',
    4: 'pizzaday',      // Bitcoin Pizza Day, May 22
    9: 'halloween',
    10: 'muertos',      // Día de Muertos, Nov 1-2; Diwali's month when it falls in November
    11: 'christmas',
  },
};

// Lunar New Year's Day and Diwali (Lakshmi Puja, by the New Delhi calendar),
// which move with the moon: [month (0 = January), day] by year
export const LUNAR_NEW_YEAR = {
  2026: [1, 17], 2027: [1, 6], 2028: [0, 26], 2029: [1, 13], 2030: [1, 3], 2031: [0, 23],
  2032: [1, 11], 2033: [0, 31], 2034: [1, 19], 2035: [1, 8], 2036: [0, 28],
};
// 3.9.23: the Mid-Autumn Festival (15th of the 8th lunar month)
export const MID_AUTUMN = {
  2026: [8, 25], 2027: [8, 15], 2028: [9, 3], 2029: [8, 22], 2030: [8, 12], 2031: [9, 1],
  2032: [8, 19], 2033: [8, 8], 2034: [8, 27], 2035: [8, 16],
};
export const DIWALI = {
  2026: [10, 8], 2027: [9, 29], 2028: [9, 17], 2029: [10, 5], 2030: [9, 26], 2031: [10, 14],
  2032: [10, 2], 2033: [9, 22], 2034: [10, 10], 2035: [9, 30], 2036: [9, 19],
};

// Holidays on dates of their own, over the month's look, first one first:
// [look, first day, last day] for a year, in local dates
const day = (y, m, d) => new Date(y, m, d);
const around = (table, before, after) => (y) => {
  const md = table[y];
  return md ? [day(y, md[0], md[1] - before), day(y, md[0], md[1] + after)] : null;
};
export const HOLIDAY_DATES = {
  us: [
    ['pizzaday', (y) => [day(y, 4, 18), day(y, 4, 24)]],
  ],
  world: [
    // the eve to the Lantern Festival
    ['lunarnewyear', around(LUNAR_NEW_YEAR, 1, 14)],
    // Dhanteras to Bhai Dooj
    ['diwali', around(DIWALI, 2, 2)],
    // Diwali's whole month when it falls in November (the month's look otherwise)
    ['diwali', (y) => (DIWALI[y] && DIWALI[y][0] === 10 ? [day(y, 10, 3), day(y, 10, 30)] : null)],
    // 3.9.23: the Mid-Autumn Festival, two days either side of the full moon
    ['midautumn', around(MID_AUTUMN, 2, 2)],
  ],
};

// 3.9.17: Settings → Themes → Holidays · Preview. Any holiday's look, tried in
// this tab only (sessionStorage: it survives the reload a new look needs, and
// ends when the tab or app is closed); the saved theme doesn't change. In the
// calendar's order, then the three summer surprises.
export const HOLIDAY_PREVIEW_ORDER = [
  'newyear', 'lunarnewyear', 'valentines', 'stpatricks', 'easter', 'pizzaday', 'memorial',
  'july4', 'laborday', 'midautumn', 'halloween', 'muertos', 'diwali', 'thanksgiving', 'christmas',
  'beach', 'tropical', 'fireflies',
];
export const SS_HOLIDAY_PREVIEW = 'ss_holiday_preview_v1';
export const SS_HOLIDAY_FF = 'ss_holiday_ff_v1';           // the preview's fast-forward
export const HOLIDAY_FF_SPEED = 8;
const session = () => (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
export function loadHolidayPreview() {
  try {
    const v = session()?.getItem(SS_HOLIDAY_PREVIEW);
    return HOLIDAY_PREVIEW_ORDER.includes(v) ? v : null;
  } catch (e) {
    return null;
  }
}
export function saveHolidayPreview(id) {
  try {
    if (HOLIDAY_PREVIEW_ORDER.includes(id)) session()?.setItem(SS_HOLIDAY_PREVIEW, id);
    else { session()?.removeItem(SS_HOLIDAY_PREVIEW); session()?.removeItem(SS_HOLIDAY_FF); }
  } catch (e) {}
}
// the look before or after this one in the preview's order, round the ends
export function stepHolidayPreview(id, by) {
  const n = HOLIDAY_PREVIEW_ORDER.length;
  const i = HOLIDAY_PREVIEW_ORDER.indexOf(id);
  return HOLIDAY_PREVIEW_ORDER[(((i < 0 ? 0 : i + by) % n) + n) % n];
}
export function loadHolidayFastForward() {
  try { return session()?.getItem(SS_HOLIDAY_FF) === '1'; } catch (e) { return false; }
}
export function saveHolidayFastForward(on) {
  try { if (on) session()?.setItem(SS_HOLIDAY_FF, '1'); else session()?.removeItem(SS_HOLIDAY_FF); } catch (e) {}
}

// Months with a surprise, by region, in order: they take turns through the pool
const SURPRISE_MONTHS = { us: [5, 7], world: [5, 6, 7, 8] };
// June and August's surprises (and July's and September's worldwide)
export const SURPRISE_POOL = ['beach', 'tropical', 'fireflies'];

// The region the browser says it's in: the United States' calendar for a US
// locale or a US time zone, the worldwide one for everyone else
const US_ZONES = /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Juneau|Sitka|Yakutat|Nome|Adak|Metlakatla|Menominee|Indiana\/|Kentucky\/|North_Dakota\/)|Pacific\/Honolulu)/;
export function detectRegion(nav = (typeof navigator !== 'undefined' ? navigator : null), zone) {
  try {
    const langs = (nav && (nav.languages && nav.languages.length ? nav.languages : [nav.language])) || [];
    for (const l of langs) {
      const m = /^[a-z]{2,3}-([A-Za-z]{2})\b/.exec(String(l || ''));
      if (m) return m[1].toUpperCase() === 'US' ? 'us' : 'world';
    }
    const tz = zone !== undefined ? zone : (Intl.DateTimeFormat().resolvedOptions().timeZone || '');
    return US_ZONES.test(tz) ? 'us' : 'world';
  } catch (e) {
    return 'us';
  }
}
export function loadHolidayRegion() {
  try {
    const v = localStorage.getItem(LS_HOLIDAY_REGION);
    return HOLIDAY_REGIONS.includes(v) ? v : 'auto';
  } catch (e) {
    return 'auto';
  }
}
export function saveHolidayRegion(v) {
  try { localStorage.setItem(LS_HOLIDAY_REGION, HOLIDAY_REGIONS.includes(v) ? v : 'auto'); } catch (e) {}
}
// The region in use: the saved one, or the browser's
export function holidayRegion() {
  const v = loadHolidayRegion();
  return v === 'auto' ? detectRegion() : v;
}

// This look: { themeId, surprise, region, dated }, dated when it's a holiday on
// dates of its own rather than the month's. The surprises take turns,
// counting every surprise month since year 0, so one never follows itself and
// all three come round.
// 3.9.23: a holiday turned off (Settings → Themes → Holidays) gives its days
// to the month's look, and a month whose look is off shows Classic.
export function holidayFor(date = new Date(), region = holidayRegion(), off = loadHolidayOff()) {
  const r = HOLIDAY_REGIONS.includes(region) ? region : 'us';
  const y = date.getFullYear(), m = date.getMonth();
  const today = day(y, m, date.getDate());
  for (const [id, span] of HOLIDAY_DATES[r]) {
    if (off.includes(id)) continue;
    const s = span(y);
    if (s && today >= s[0] && today <= s[1]) return { themeId: id, surprise: false, region: r, dated: true };
  }
  const classic = { themeId: 'classic', surprise: false, region: r, dated: false, off: true };
  const id = HOLIDAY_MONTHS[r][m];
  if (id) return off.includes(id) ? classic : { themeId: id, surprise: false, region: r, dated: false };
  if (off.includes('surprise')) return classic;
  const months = SURPRISE_MONTHS[r];
  const n = y * months.length + Math.max(0, months.indexOf(m));
  return { themeId: SURPRISE_POOL[n % SURPRISE_POOL.length], surprise: true, region: r, dated: false };
}

// 3.9.23: each look's own day in a year, for the ticker's countdown (the
// summer surprises have none)
const nthWeekday = (y, m, wd, n) => 1 + ((wd - new Date(y, m, 1).getDay() + 7) % 7) + (n - 1) * 7;
const lastWeekday = (y, m, wd) => { const last = new Date(y, m + 1, 0); return last.getDate() - ((last.getDay() - wd + 7) % 7); };
// Easter Sunday, by the Gregorian computus (the anonymous algorithm)
export function easterSunday(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return day(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}
export const HOLIDAY_DAY = {
  newyear: (y) => day(y, 0, 1),
  lunarnewyear: (y) => (LUNAR_NEW_YEAR[y] ? day(y, LUNAR_NEW_YEAR[y][0], LUNAR_NEW_YEAR[y][1]) : null),
  valentines: (y) => day(y, 1, 14),
  stpatricks: (y) => day(y, 2, 17),
  easter: easterSunday,
  pizzaday: (y) => day(y, 4, 22),
  memorial: (y) => day(y, 4, lastWeekday(y, 4, 1)),
  july4: (y) => day(y, 6, 4),
  laborday: (y) => day(y, 8, nthWeekday(y, 8, 1, 1)),
  midautumn: (y) => (MID_AUTUMN[y] ? day(y, MID_AUTUMN[y][0], MID_AUTUMN[y][1]) : null),
  halloween: (y) => day(y, 9, 31),
  muertos: (y) => day(y, 10, 2),
  diwali: (y) => (DIWALI[y] ? day(y, DIWALI[y][0], DIWALI[y][1]) : null),
  thanksgiving: (y) => day(y, 10, nthWeekday(y, 10, 4, 4)),
  christmas: (y) => day(y, 11, 25),
};
// { id, days }: days until this look's own day, 0 on the day; after
// Christmas, until New Year's Day. Null in a surprise month, or once the day
// has passed.
export function holidayCountdown(date = new Date(), region = holidayRegion()) {
  const look = holidayFor(date, region);
  const y = date.getFullYear();
  const today = day(y, date.getMonth(), date.getDate());
  let id = look.themeId, at = HOLIDAY_DAY[id] ? HOLIDAY_DAY[id](y) : null;
  if (id === 'christmas' && at && today > at) {
    if (loadHolidayOff().includes('newyear')) return null;
    id = 'newyear'; at = day(y + 1, 0, 1);
  }
  if (!at) return null;
  const days = Math.round((at - today) / 86400000);
  return days >= 0 && days <= 45 ? { id, days } : null;
}

// 3.9.23: Bitcoin's own days, over whatever look the month has:
//   genesis     January 3, the day the first block was mined (2009)
//   whitepaper  October 31, the day the white paper was sent out (2008)
// { id, years } on the day, else null
export function bitcoinDay(date = new Date()) {
  const m = date.getMonth(), d = date.getDate(), y = date.getFullYear();
  if (m === 0 && d === 3) return { id: 'genesis', years: y - 2009 };
  if (m === 9 && d === 31) return { id: 'whitepaper', years: y - 2008 };
  return null;
}
// The halving: every 210,000 blocks. Within HALVING_SOON blocks of the next
// one (about two weeks), or HALVING_AFTER blocks past one, the dashboard
// counts down and celebrates. { next, left, since } for a height.
export const HALVING_EVERY = 210000, HALVING_SOON = 2016, HALVING_AFTER = 144;
export function halvingAt(height) {
  const h = Math.floor(Number(height) || 0);
  if (h <= 0) return null;
  const next = (Math.floor(h / HALVING_EVERY) + 1) * HALVING_EVERY;
  const since = h % HALVING_EVERY;
  return { next, left: next - h, since: h >= HALVING_EVERY ? since : Infinity };
}

// 3.9.23: Settings → Themes → Holidays: how much decoration (the full show,
// calm: fewer pieces falling and fewer visitors, lights only: what hangs and
// stands, nothing falling or crossing; off: the colours alone), and which
// holidays to show at all
export const LS_HOLIDAY_DECOR = 'ss_holiday_decor_v1';
export const DECOR_LEVELS = ['full', 'calm', 'lights', 'off'];
export function loadDecorLevel() {
  try {
    const v = localStorage.getItem(LS_HOLIDAY_DECOR);
    return DECOR_LEVELS.includes(v) ? v : 'full';
  } catch (e) {
    return 'full';
  }
}
export function saveDecorLevel(v) {
  try { localStorage.setItem(LS_HOLIDAY_DECOR, DECOR_LEVELS.includes(v) ? v : 'full'); } catch (e) {}
}
export const LS_HOLIDAY_OFF = 'ss_holiday_off_v1';
// every holiday, and the summer surprises as one
export const HOLIDAY_CHOICES = [...HOLIDAY_PREVIEW_ORDER.filter((id) => !SURPRISE_POOL.includes(id)), 'surprise'];
// the holidays a region's calendar has, in the year's order (the summer
// surprises as one, where the region has them): what Settings lists
export function holidayChoices(region = holidayRegion()) {
  const r = HOLIDAY_REGIONS.includes(region) ? region : 'us';
  const used = new Set([...HOLIDAY_DATES[r].map(([id]) => id), ...Object.values(HOLIDAY_MONTHS[r])]);
  const list = HOLIDAY_PREVIEW_ORDER.filter((id) => used.has(id) && !SURPRISE_POOL.includes(id));
  if ((SURPRISE_MONTHS[r] || []).length) list.push('surprise');
  return list;
}
export function loadHolidayOff() {
  try {
    const v = JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(LS_HOLIDAY_OFF)) || '[]');
    return Array.isArray(v) ? v.filter((id) => HOLIDAY_CHOICES.includes(id)) : [];
  } catch (e) {
    return [];
  }
}
export function saveHolidayOff(list) {
  try { localStorage.setItem(LS_HOLIDAY_OFF, JSON.stringify((list || []).filter((id) => HOLIDAY_CHOICES.includes(id)))); } catch (e) {}
}
