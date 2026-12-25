// 3.9.46: the pool writes a few things itself: messages to Discord, Slack or ntfy, and the tiles on
// Umbrel's home screen (api/src/say.js). A pool has no language, so a dashboard tells it the one it
// speaks. With several screens on one pool, the language picked last counts.
//
// Should this browser tell the pool its language now?
//   lang: what this dashboard speaks; picked: chosen here in Settings, not taken from the browser;
//   told: what this browser told the pool last; poolHas: what the pool goes by (null: nobody ever
//   told it, so English; undefined: an API before 3.9.46)
export function tellLang({ lang, picked, told, poolHas }) {
  if (poolHas === undefined) return false;
  return (!!picked && lang !== told) || (poolHas === null && lang !== 'en');
}
