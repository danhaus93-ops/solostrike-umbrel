// A user's own photos of their miners (3.9.52): fetched once each, with the dashboard's key (a plain <img>
// can't send it), and kept while the page is open. Which miner shows which is in miner-catalog.js; the API
// keeps them (api/src/miner-photos.js), and components/MinerPhoto.jsx makes them.
import { photosInUse, tellPictures } from './miner-catalog.js';

const have = new Map();                     // id -> { url, feet } when it is here, null when it can't be had
const asked = new Set();

export const photoNow = (id) => (id ? have.get(id) : null);          // undefined: on its way
// how much of a picture's square is empty below the miner's feet: a flat one comes down by it to stand (MinerArt's stand)
function feetOf(img) {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 64, 64);
    const d = x.getImageData(0, 0, 64, 64).data;
    for (let y = 63; y > 0; y--) for (let a = 0; a < 64; a++) if (d[(y * 64 + a) * 4 + 3] > 150) return Math.min(0.45, (63 - y) / 64);
  } catch (e) { /* then it stays where it is */ }
  return 0;
}
const seen = (id, blob) => new Promise((done, no) => {
  const url = URL.createObjectURL(blob), img = new Image();
  img.onload = () => { have.set(id, { url, feet: id.startsWith('cut-') ? feetOf(img) : 0 }); tellPictures(); done(); };
  img.onerror = () => { URL.revokeObjectURL(url); no(new Error('not a picture')); };
  img.src = url;
});
export function askPhoto(id) {
  if (!id || asked.has(id)) return;
  asked.add(id);
  const none = () => { have.set(id, null); tellPictures(); };       // the model's picture stands in for it
  fetch('/api/miner-photos/' + id).then((r) => { if (r.status === 404) return null; if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then((b) => (b ? seen(id, b) : none()))
    // the pool is starting again, say: it is asked once more in a minute, as long as a miner shows it (3.9.53: until then
    // only once the page was loaded again)
    .catch(() => { none(); setTimeout(() => { asked.delete(id); if (photosInUse().includes(id)) askPhoto(id); }, 60000); });
}
// one just made here: no need to fetch it back
export const keepPhoto = (id, blob) => { asked.add(id); return seen(id, blob).catch(() => {}); };
