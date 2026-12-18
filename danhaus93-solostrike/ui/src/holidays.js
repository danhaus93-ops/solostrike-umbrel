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
  ],
};

// 3.9.17: Settings → Themes → Holidays · Preview. Any holiday's look, tried in
// this tab only (sessionStorage: it survives the reload a new look needs, and
// ends when the tab or app is closed); the saved theme doesn't change. In the
// calendar's order, then the three summer surprises.
export const HOLIDAY_PREVIEW_ORDER = [
  'newyear', 'lunarnewyear', 'valentines', 'stpatricks', 'easter', 'pizzaday', 'memorial',
  'july4', 'laborday', 'halloween', 'muertos', 'diwali', 'thanksgiving', 'christmas',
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
export function holidayFor(date = new Date(), region = holidayRegion()) {
  const r = HOLIDAY_REGIONS.includes(region) ? region : 'us';
  const y = date.getFullYear(), m = date.getMonth();
  const today = day(y, m, date.getDate());
  for (const [id, span] of HOLIDAY_DATES[r]) {
    const s = span(y);
    if (s && today >= s[0] && today <= s[1]) return { themeId: id, surprise: false, region: r, dated: true };
  }
  const id = HOLIDAY_MONTHS[r][m];
  if (id) return { themeId: id, surprise: false, region: r, dated: false };
  const months = SURPRISE_MONTHS[r];
  const n = y * months.length + Math.max(0, months.indexOf(m));
  return { themeId: SURPRISE_POOL[n % SURPRISE_POOL.length], surprise: true, region: r, dated: false };
}
