// 3.9.51: the weekly report comes on Sundays at 6 pm where its owner lives, with what the electricity
// cost in the owner's money (api/src/week-report.js). The pool's container knows neither: a dashboard
// tells it. The first one counts, and after that one that has told it before and is somewhere else now.
export const homeHere = (currency) => {
  let zone = null; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch (_) { /* an old browser */ }
  return zone ? { zone, currency } : null;
};
export const homeKey = (h) => (h ? `${h.zone} ${h.currency}` : '');
// here: homeHere(); told: the key of what this browser told the pool last; poolHas: what the pool goes by
// (null: nobody ever told it; undefined: an API before 3.9.51)
export function tellHome({ here, told, poolHas }) {
  if (!here || poolHas === undefined) return false;
  return poolHas === null || (!!told && told !== homeKey(here));
}
