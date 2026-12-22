// Performance mode, or a phone set to less motion: the Steampunk theme stands still.
export const calm = () => {
  try { if (localStorage.getItem('ss_performance_mode_v1') === 'true') return true; } catch (e) {}
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
};
