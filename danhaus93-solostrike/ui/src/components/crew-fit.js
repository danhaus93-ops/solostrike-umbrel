// The Crew on a computer (3.9.46): with a few miners the tiles grow until they fill the
// panel. They kept the size that fits sixty, and six stood in a corner of an empty wall.
//
// n tiles in a box of W by H: in how many columns they get the largest, and how much
// larger than they are (tileH: a tile's own height). null: they fill it already.
const TILE = 168, GAP_X = 12, GAP_Y = 6, MOST = 2.4;

export function crewFit(n, W, H, tileH) {
  if (!(n > 0 && W > 0 && H > 0 && tileH > 0)) return null;
  let best = null;
  for (let cols = 1; cols <= Math.min(n, Math.max(1, Math.floor((W + GAP_X) / (TILE + GAP_X)))); cols++) {
    const rows = Math.ceil(n / cols), w = (W - GAP_X * (cols - 1)) / cols, h = (H - GAP_Y * (rows - 1)) / rows;
    const k = Math.min(w / TILE, (h * 0.985) / tileH, MOST);
    if (!best || k > best.k + 0.02) best = { cols, k };
  }
  return best && best.k >= 1.12 ? { cols: best.cols, k: Math.floor(best.k * 100) / 100 } : null;
}

// Puts it on the grid of tiles, and takes it off where the panel is as high as its tiles
// (a window too low for the page), or where the rest of it is somebody else's: the
// Christmas tree's
export function fitCrew(box, n) {
  const off = () => { box.removeAttribute('data-fit'); box.style.gridTemplateColumns = ''; box.style.removeProperty('--k'); };
  off();
  const tile = box.querySelector('.miner');
  if (!tile || box.closest('.has-tree') || !(window.CSS && CSS.supports('zoom', '2'))) return null;   // (Firefox before 126 can't)
  const H = box.clientHeight, f = crewFit(n, box.clientWidth, H, tile.offsetHeight);
  if (!f) return null;
  box.setAttribute('data-fit', '');
  box.style.gridTemplateColumns = `repeat(${f.cols}, minmax(0, 1fr))`;
  box.style.setProperty('--k', String(f.k));
  if (Math.abs(box.clientHeight - H) > 2) { off(); return null; }
  return f;
}
