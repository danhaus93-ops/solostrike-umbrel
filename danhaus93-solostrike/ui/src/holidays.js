// The Holidays theme's calendar (3.9.7).
//
// Holidays is one choice in Settings → Themes. It shows each holiday's look
// for the whole month the holiday is in, from the 1st, by this browser's own
// clock. June and August have no holiday; they get a surprise: one of the
// other themes, the same pick on every device, and a different one each time.
// The looks themselves are in holiday-themes.js.

export const HOLIDAYS_ID = 'holidays';

// month (0 = January) → holiday look
export const HOLIDAY_MONTHS = {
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
};

// Dark themes only: a light theme turning up unannounced at night is no treat.
export const SURPRISE_POOL = ['galaxy', 'matrix', 'synth', 'arctic', 'blood', 'emerald', 'sapphire'];

// This month's look: { themeId, surprise }. The surprise steps through the pool
// three at a time per month, so June and August always differ, and each year's
// picks move on from the year before.
export function holidayFor(date = new Date()) {
  const m = date.getMonth();
  const id = HOLIDAY_MONTHS[m];
  if (id) return { themeId: id, surprise: false };
  const n = date.getFullYear() * 12 + m;
  return { themeId: SURPRISE_POOL[(n * 3) % SURPRISE_POOL.length], surprise: true };
}
