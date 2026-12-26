// The world on wall mode's Pulse picture (3.9.51): the app's own map, drawn once as points of light in the
// look's colour. 84 degrees north to 60 south: what is left out has no miners.
let kept = null;
export function drawnOnce(loadMap) {
  if (!kept) kept = Promise.resolve(loadMap()).then((rings) => {
    if (!Array.isArray(rings) || !rings.length) { kept = null; return null; }
    const W = 1440, H = 576, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), rgb = (getComputedStyle(document.documentElement).getPropertyValue('--amber-rgb') || '245,166,35').trim();
    g.beginPath();
    for (const r of rings) { let was = null; r.forEach(([lon, lat], i) => { const x = ((lon + 180) / 360) * W, y = ((84 - lat) / 144) * H; if (!i || (was != null && Math.abs(x - was) > W / 2)) g.moveTo(x, y); else g.lineTo(x, y); was = x; }); }
    g.fillStyle = '#fff'; g.fill();
    const land = g.getImageData(0, 0, W, H).data; g.clearRect(0, 0, W, H); g.fillStyle = `rgba(${rgb},.5)`;
    for (let y = 4, j = 0; y < H; y += 7, j++) for (let x = 4 + (j % 2) * 4; x < W; x += 8) if (land[(y * W + x) * 4 + 3] > 120) { g.beginPath(); g.arc(x, y, 2.3, 0, 7); g.fill(); }
    return new Promise((ok) => c.toBlob((b) => ok(b ? URL.createObjectURL(b) : null)));
  }).catch(() => { kept = null; return null; });
  return kept;
}
