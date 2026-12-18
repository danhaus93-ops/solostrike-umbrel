// The painted holiday art: sprite sheets in public/holiday/, made from
// pictures on flat magenta, cut out and lined up. Each sheet is a row of
// cells, r = [x, y, w, h]: two frames of one figure, or separate pieces
// each scaled so its `by` side ('w', 'h' or the longer, 'max') is n px.
// v changes with the picture, so a new one isn't held back by the
// browser's cache. reins: where the reins leave the sleigh's frame;
// hitch: where the traces hook onto a reindeer's harness.
export const SHEETS = {
  sleigh: { v: 'e39344e2', n: 170, by: 'h', r: [[0, 0, 194, 170], [196, 0, 194, 170]], reins: [[192, 85.5], [192, 95.5]] },
  reindeer: { v: '5839541f', n: 130, by: 'h', r: [[0, 0, 139, 130], [141, 0, 139, 130]], hitch: [71.4, 83.7] },
  leprechaun: { v: '2c245d75', n: 150, by: 'h', r: [[0, 0, 84, 150], [86, 0, 84, 150]] },
  turkey: { v: '15202f9f', n: 170, by: 'h', r: [[0, 0, 150, 170], [152, 0, 150, 170]] },
  witch: { v: '7bda0881', n: 150, by: 'h', r: [[0, 0, 163, 150], [165, 0, 163, 150]] },
  bulbs: { v: 'f3cbd519', n: 40, by: 'h', r: [[0, 0, 16, 40], [18, 0, 16, 40], [36, 0, 16, 40], [54, 0, 16, 40], [72, 0, 16, 40], [90, 0, 16, 40]] },
  flakes: { v: '6f354c41', n: 40, by: 'max', r: [[0, 0, 35, 40], [37, 0, 35, 40], [74, 0, 35, 40], [111, 0, 35, 40], [148, 0, 35, 40], [185, 0, 35, 40], [222, 0, 35, 40], [259, 0, 35, 40]] },
  leaves: { v: 'be87a944', n: 52, by: 'max', r: [[0, 0, 45, 52], [47, 0, 37, 52], [86, 0, 37, 52], [125, 0, 36, 52], [163, 0, 44, 52], [209, 0, 37, 52], [248, 0, 37, 52], [287, 0, 48, 52]] },
  eggs: { v: 'a0953b95', n: 60, by: 'w', r: [[0, 0, 60, 46], [62, 0, 60, 46], [124, 0, 60, 46], [186, 0, 60, 46], [248, 0, 60, 46], [310, 0, 60, 46], [372, 0, 60, 46], [434, 0, 60, 46]] },
  flowers: { v: 'c10c08a2', n: 72, by: 'h', r: [[0, 0, 35, 72], [37, 0, 31, 72], [70, 0, 35, 72], [107, 0, 46, 72], [155, 0, 43, 72], [200, 0, 43, 72]] },
  pumpkins: { v: '3b47f4e1', n: 96, by: 'w', r: [[0, 0, 96, 97], [98, 0, 96, 118], [196, 0, 96, 91]] },
  bat: { v: 'c3a249e6', n: 90, by: 'w', r: [[0, 0, 90, 53], [92, 0, 90, 53]] },
  spider: { v: '48638b24', n: 64, by: 'max', r: [[0, 0, 64, 42]] },
};
