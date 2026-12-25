// Performance Mode's map of the world (3.9.46). It keeps the world's shape: 1.41 to 1, which
// is true at 45 degrees, where most pools are (.ls-flatmap, styles/cards.css). It used to fill
// the room it was given, up to a square, and the continents stood twice as tall as they are.
//
// Longitude runs from -180 at its left edge to 180 at its right, latitude from 90 at its top
// to -90 at its bottom. This is the reverse: the place on Earth under a tap at x, y, with box
// the map as it lies on the screen, the reader's zoom and pan in it; null beside the map.
export function flatMapAt(x, y, box) {
  if (!box || !(box.width > 0 && box.height > 0)) return null;
  const lon = ((x - box.left) / box.width) * 360 - 180, lat = 90 - ((y - box.top) / box.height) * 180;
  return Math.abs(lon) <= 180 && Math.abs(lat) <= 90 ? { lat, lon } : null;
}
