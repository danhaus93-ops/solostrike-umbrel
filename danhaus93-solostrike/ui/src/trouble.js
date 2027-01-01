// What the top of the screen says about the pool (3.9.71): the word beside the name, and the line for when something keeps
// the miners from mining (components/Trouble.jsx). Until then MINING stood there in green whatever happened.
export const TROUBLE = {
  node: ['Your Bitcoin node isn’t answering', 'Your miners get no new work until it’s back.'],
  starting: ['Your Bitcoin node is starting up', 'Your miners get new work as soon as it’s ready.'],
  pool: ['The pool isn’t running', 'Your miners can’t mine until it’s back. If it stays like this, restart the app.'],
};

// s: the pool's state. The word, and its color
export function stateWord(s) {
  if (!s) return ['...', 'var(--text-2)'];
  if (!s.payoutAddress) return ['Setup', 'var(--warm)'];
  if (s.trouble) return s.trouble.what === 'starting' ? ['Starting', 'var(--warm)'] : ['Offline', 'var(--red)'];
  if (s.status === 'starting') return ['Starting', 'var(--warm)'];
  return (s.workers || []).some((w) => w && w.status !== 'offline') ? ['Mining', 'var(--green)'] : ['Idle', 'var(--warm)'];
}

// what a wall has room for
export const troubleSays = (s) => (s && s.trouble && TROUBLE[s.trouble.what] ? TROUBLE[s.trouble.what][0] : '');
