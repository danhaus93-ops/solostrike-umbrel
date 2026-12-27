// A browser that keeps nothing (3.9.53): with every cookie blocked, Chrome answers even a question to its storage with an
// error, and that error was all there was of the page. What is set is then kept for as long as the page is open.
// main.jsx takes this in before anything that asks.
for (const name of ['localStorage', 'sessionStorage']) {
  try { window[name].getItem('ls'); } catch {
    const kept = new Map(), key = String;
    const store = {
      getItem: (k) => (kept.has(key(k)) ? kept.get(key(k)) : null),
      setItem: (k, v) => { kept.set(key(k), String(v)); },
      removeItem: (k) => { kept.delete(key(k)); },
      clear: () => kept.clear(),
      key: (i) => [...kept.keys()][i] ?? null,
      get length() { return kept.size; },
    };
    try { Object.defineProperty(window, name, { configurable: true, get: () => store }); } catch { /* then as before */ }
  }
}
