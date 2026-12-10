// The status light on each stratum port button.
//
// The API's poller (api/src/stratum-health.js) reports every port as
// 'healthy', 'degraded' or 'down'. Before 3.8.6 the Stratum card looked for
// 'open', so every working port showed a red ✕ while the footer, which reads
// 'healthy', showed the same ports green. 'open' and ok:true stay accepted
// for older APIs.
export function portLight(s) {
  if (!s) return { state: 'unknown', color: 'var(--text-2)', dot: '◯' };
  if (s.status === 'healthy' || s.status === 'open' || s.ok === true) {
    return { state: 'up', color: 'var(--green)', dot: '●' };
  }
  if (s.status === 'degraded') return { state: 'degraded', color: 'var(--amber)', dot: '◐' };
  return { state: 'down', color: 'var(--red)', dot: '✕' };
}
