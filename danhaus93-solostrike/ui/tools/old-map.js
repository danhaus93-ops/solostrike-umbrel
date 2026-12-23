// The Steampunk globe's map, drawn: an old printed map of the world, from the coasts in
// public/world-atlas-land-50m.json. The app has it as a picture (public/steam/map.webp and
// map-cash.webp, and Performance Mode's flat map); tools/bake_old_map.py makes them from this.
// Drawing it in the browser held a phone up for half a second each time the globe was opened,
// and a computer without a graphics card for twenty.
export const INKS = {
  btc: { sea: [214, 190, 146], stain: '128,84,40', deep: '96,60,30', land: [176, 114, 62], land2: '150,64,40', land3: '142,122,60', edge: '#3b1f0d', line: '78,46,22', ice: [232, 216, 184] },
  bch: { sea: [176, 196, 170], stain: '74,108,78', deep: '30,74,60', land: [84, 142, 108], land2: '52,104,92', land3: '142,152,86', edge: '#123c2c', line: '24,62,48', ice: [214, 224, 204] },
};
// the coasts in a TopoJSON file
export function coasts(topo) {
  const { scale, translate } = topo.transform, rings = [];
  const arcs = topo.arcs.map((a) => { let x = 0, y = 0; return a.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]); });
  const ring = (ix) => { const r = []; for (const i of ix) { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; r.push(...(r.length ? a.slice(1) : a)); } return r; };
  for (const g of topo.objects.land.geometries) (g.type === 'Polygon' ? [g.arcs] : g.arcs).forEach((p) => p.forEach((x) => rings.push(ring(x))));
  return rings;
}
const noise = (seed) => {
  const h = (x, y) => { let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const v = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b); return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t; };
  return (x, y) => v(x, y) * 0.53 + v(x * 2, y * 2) * 0.27 + v(x * 4, y * 4) * 0.13 + v(x * 8, y * 8) * 0.07;
};
// blots of one colour, where the noise is high; wraps round the globe
function blots(seed, size, rgb, from, much) {
  const cv = document.createElement('canvas'), w = 512, h = 256; cv.width = w; cv.height = h;
  const c = cv.getContext('2d'), im = c.createImageData(w, h), n = noise(seed), [r, g, b] = rgb.split(',').map(Number);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = x / w, a = n(x / size, y / size) * (1 - s) + n((x - w) / size + 512, y / size) * s;     // the two edges meet
    const i = (y * w + x) * 4; im.data[i] = r; im.data[i + 1] = g; im.data[i + 2] = b; im.data[i + 3] = 255 * much * Math.max(0, Math.min(1, (a - from) / (0.86 - from)));
  }
  c.putImageData(im, 0, 0);
  return cv;
}
// rings: the coasts, [lon, lat] in degrees; INK: its colours; rose: the compass rose's picture
export function oldMap(rings, INK, rose, W = 2048, H = W / 2) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), X = (lon) => ((lon + 180) / 360) * W, Y = (lat) => ((90 - lat) / 180) * H, rgb = (a) => `rgb(${a.join()})`;
  // the coasts, cut where they cross the map's edge
  const land = new Path2D();
  let south = false, north = false;
  for (const ring of rings) {
    if (ring.length < 3) continue;
    let sub = [], last = null;
    const done = () => { if (sub.length > 2) { sub.forEach(([a, b], i) => (i ? land.lineTo(X(a), Y(b)) : land.moveTo(X(a), Y(b)))); land.closePath(); } sub = []; };
    for (const p of ring) { if (p[1] <= -85) south = true; if (p[1] >= 85) north = true; if (last != null && Math.abs(p[0] - last) > 180) done(); sub.push(p); last = p[0]; }
    done();
  }
  // the sea: paper, its stains, and the engraver's shading along every coast
  c.fillStyle = rgb(INK.sea); c.fillRect(0, 0, W, H);
  c.drawImage(blots(3, 74, INK.stain, 0.42, 0.5), 0, 0, W, H);
  c.drawImage(blots(9, 19, INK.stain, 0.6, 0.38), 0, 0, W, H);
  c.lineJoin = 'round';
  for (const [w, a] of [[46, 0.07], [30, 0.09], [18, 0.12], [9, 0.18]]) { c.strokeStyle = `rgba(${INK.deep},${a})`; c.lineWidth = w; c.stroke(land); }
  // compass roses with their rhumb lines, in the open sea
  const im = rose, roses = [[-128, -34, 27], [82, -34, 21], [-36, 27, 15]];
  for (const [lon, lat, deg] of roses) {
    const x = X(lon), y = Y(lat), sx = 1 / Math.cos((lat * Math.PI) / 180), R = (deg / 180) * H;
    c.save(); c.translate(x, y); c.scale(sx, 1);
    c.strokeStyle = `rgba(${INK.line},.26)`; c.lineWidth = 1;
    for (let k = 0; k < 32; k++) { const a = (k * Math.PI) / 16; c.beginPath(); c.moveTo(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5); c.lineTo(Math.cos(a) * R * (k % 4 ? 1.5 : 2.5), Math.sin(a) * R * (k % 4 ? 1.5 : 2.5)); c.stroke(); }
    if (im) { c.globalAlpha = 0.9; c.drawImage(im, -R / 2, -R / 2, R, R); c.globalAlpha = 1; }
    c.restore();
  }
  // the net of lines: every 15 degrees; the tropics and the polar circles dashed; the equator a scale
  c.strokeStyle = `rgba(${INK.line},.3)`; c.lineWidth = 1.1; c.beginPath();
  for (let l = -180; l < 180; l += 15) { c.moveTo(X(l), Y(80)); c.lineTo(X(l), Y(-80)); }
  for (let l = -75; l <= 75; l += 15) if (l) { c.moveTo(0, Y(l)); c.lineTo(W, Y(l)); }
  c.stroke();
  c.setLineDash([9, 7]); c.strokeStyle = `rgba(${INK.line},.42)`; c.beginPath(); for (const l of [66.5, 23.4, -23.4, -66.5]) { c.moveTo(0, Y(l)); c.lineTo(W, Y(l)); } c.stroke(); c.setLineDash([]);
  // the land: three inks, darker along its edges
  c.fillStyle = rgb(INK.land); c.fill(land);
  const cap = Math.floor(H * 0.05); if (south) c.fillRect(0, H - cap, W, cap); if (north) c.fillRect(0, 0, W, cap);
  c.save(); c.clip(land);
  c.drawImage(blots(21, 88, INK.land2, 0.44, 0.72), 0, 0, W, H);
  c.drawImage(blots(34, 70, INK.land3, 0.46, 0.8), 0, 0, W, H);
  c.drawImage(blots(5, 11, '30,16,6', 0.52, 0.34), 0, 0, W, H);
  for (const [w, a] of [[26, 0.1], [14, 0.16], [6, 0.24]]) { c.strokeStyle = `rgba(${INK.deep},${a})`; c.lineWidth = w; c.stroke(land); }
  c.strokeStyle = `rgba(${INK.line},.22)`; c.lineWidth = 1; c.beginPath(); for (let l = -180; l < 180; l += 15) { c.moveTo(X(l), Y(80)); c.lineTo(X(l), Y(-80)); } for (let l = -75; l <= 75; l += 15) { c.moveTo(0, Y(l)); c.lineTo(W, Y(l)); } c.stroke();
  c.restore();
  c.strokeStyle = INK.edge; c.lineWidth = 2; c.stroke(land);
  // the ice at both ends
  for (const [y0, y1] of [[0, Y(68)], [H, Y(-68)]]) { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, `rgba(${INK.ice.join()},.92)`); g.addColorStop(1, `rgba(${INK.ice.join()},0)`); c.fillStyle = g; c.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); }
  const e = Y(0); c.fillStyle = `rgba(${INK.line},.75)`; c.fillRect(0, e - 4, W, 1.4); c.fillRect(0, e + 3, W, 1.4); for (let l = -180; l < 180; l += 10) c.fillRect(X(l), e - 3, (5 / 360) * W, 6);
  return cv;
}
