// The color of a miner's temperature (3.9.54), the same on every screen: green; five degrees below its warning a pale
// blue; from there on amber, and red from the limit it is told off at. th: { amber, red }, the miner's own limits or
// everybody's (Settings, Alerts). The amber is one of its own: each look calls its main color --amber, and in
// LoneStrike Cash that is green, in Arctic and Paper a blue: there a warm miner looked like a cool one
export const heat = (t, th) => (!(t > 0) ? 'var(--text-2)' : t >= th.red ? 'var(--red)' : t >= th.amber ? 'var(--warm)' : t >= th.amber - 5 ? 'var(--mild)' : 'var(--green)');
