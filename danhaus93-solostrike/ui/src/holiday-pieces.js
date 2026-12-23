// One painted centerpiece for each holiday look (3.9.37), from Gavin's sheets:
// it stands in the room at the bottom of the Firepower card and, on the wide
// screen, under The Crew (App.jsx, HolidayPiece). Christmas has its tree there,
// with the presents under it (CardTree).
//
// w, h: the picture's size; v changes with the picture. glow: the lights in it,
// [x, y, r, 'r,g,b', seconds a flicker takes]: x and y as fractions of the
// picture's width and height, r of its height.
export const HOLIDAY_PIECES = {
};

export const hasPiece = (decor) => decor === 'christmas' || !!HOLIDAY_PIECES[decor];
