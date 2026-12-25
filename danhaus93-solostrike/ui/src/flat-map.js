// Performance Mode's map of the world (3.9.46). It keeps the world's shape: 1.41 to 1, which
// is true at 45 degrees, where most pools are. It used to fill the room it was given, up to a
// square, and the continents stood twice as tall as they are.
//
// Longitude runs from -180 at its left edge to 180 at its right, latitude from 90 at its top
// to -90 at its bottom. The box is centered in its view (.ls-flatmap, styles/cards.css).
export const FLAT_MAP = Math.SQRT2;

// the reverse: the place on Earth under a tap, x and y from the view's corner, W by H the
// view, zoom and pan the reader's own (App.jsx, staticZoom); null beside the map
export function flatMapAt(x, y, W, H, zoom = 1, pan = { x: 0, y: 0 }) {
  const w = Math.min(W, H * FLAT_MAP), h = w / FLAT_MAP;
  const lon = ((x - W / 2 - pan.x) / zoom / w) * 360, lat = -((y - H / 2 - pan.y) / zoom / h) * 180;
  return Math.abs(lon) <= 180 && Math.abs(lat) <= 90 ? { lat, lon } : null;
}
