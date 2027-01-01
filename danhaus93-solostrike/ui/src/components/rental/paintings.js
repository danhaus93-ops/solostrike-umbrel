// A rental card's paintings, loaded once: { name: picture }. One that doesn't come is null (its card draws that part in
// plain shapes) and is asked for again: by the next card, and by this one after a while (3.9.71). Until then a picture that
// got lost on its way stayed away for as long as the page was open, and with the pickaxe's went the strikes.
// Gavin: "The pick axes have stopped striking the block on the rental card!"
const LONG = 8000, AGAIN = [2, 5, 15, 30, 60];      // ms until one that says nothing counts as lost; seconds until the lost ones are asked for again
export function paintings(files) {
  const have = {}; let asked = null, times = 0;
  return () => {
    if (!asked) {
      const n = times++, left = Object.entries(files).filter(([k]) => !have[k]);
      asked = Promise.all(left.map(([k, src]) => new Promise((done) => {
        const i = new Image(), late = setTimeout(done, LONG), end = () => { clearTimeout(late); done(); }; i.onload = () => { have[k] = i; end(); }; i.onerror = end;
        i.src = n ? `${src}${src.includes('?') ? '&' : '?'}again=${n}` : src;      // afresh, not what the browser has kept of it
      }))).then(() => { if (left.some(([k]) => !have[k])) asked = null; return Object.fromEntries(Object.keys(files).map((k) => [k, have[k] || null])); });
    }
    return asked;
  };
}

// useRentalScene's setup for a scene that has a setArt
export const withPaintings = (load) => (scene, draw) => {
  let gone = false, timer = 0, tries = 0, had = -1;
  const look = () => load().then((art) => {
    if (gone) return; const all = Object.values(art), n = all.filter(Boolean).length;
    if (n > had) { had = n; scene.setArt(art); draw(); }
    if (n < all.length) timer = setTimeout(look, AGAIN[Math.min(tries++, AGAIN.length - 1)] * 1000);
  });
  look(); return () => { gone = true; clearTimeout(timer); };
};
