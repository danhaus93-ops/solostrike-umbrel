// The Holidays theme's calendar (3.9.7).
//
// Holidays is one choice in Settings → Themes. It shows each holiday's look
// for the whole month the holiday is in, from the 1st, by this browser's own
// clock. June and August have no holiday; they get a surprise: one of three
// summer looks of their own (3.9.8; 3.9.7 borrowed the app's other themes),
// the same pick on every device, and never the same twice in a row. The looks
// themselves are in holiday-themes.js.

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

// June and August's surprises: Beach Day, Tropical and Summer Nights
export const SURPRISE_POOL = ['beach', 'tropical', 'fireflies'];

// This month's look: { themeId, surprise }. The surprises take turns, counting
// every June and August since year 0, so one never follows itself and all
// three come round.
export function holidayFor(date = new Date()) {
  const m = date.getMonth();
  const id = HOLIDAY_MONTHS[m];
  if (id) return { themeId: id, surprise: false };
  const n = date.getFullYear() * 2 + (m >= 7 ? 1 : 0);
  return { themeId: SURPRISE_POOL[n % SURPRISE_POOL.length], surprise: true };
}
