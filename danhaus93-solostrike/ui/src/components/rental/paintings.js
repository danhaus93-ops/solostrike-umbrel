// A rental card's paintings, loaded once: { name: picture }. One that doesn't come is
// null (its card draws that part in plain shapes), and is asked for again next time.
export function paintings(files) {
  let all = null;
  return () => {
    if (!all) {
      all = Promise.all(Object.entries(files).map(([k, src]) => new Promise((done) => { const i = new Image(); i.onload = () => done([k, i]); i.onerror = () => done([k, null]); i.src = src; }))).then((got) => {
        if (got.some(([, i]) => !i)) all = null;
        return Object.fromEntries(got);
      });
    }
    return all;
  };
}

// useRentalScene's setup for a scene that has a setArt
export const withPaintings = (load) => (scene, draw) => {
  let gone = false;
  load().then((art) => { if (!gone) { scene.setArt(art); draw(); } });
  return () => { gone = true; };
};
