// The Hunt card's pickaxe strikes, dressed for the holidays (3.9.23).
//
// In a holiday look, what the pickaxe strikes is that holiday's own thing,
// not the plain block: a wrapped present at Christmas, an egg at Easter, a
// jack-o'-lantern at Halloween, a lantern at Lunar New Year, and so on.
// The painted ones (holiday-sprites.js) draw once their pictures have loaded;
// until then, and in the looks not listed here, it's the block in the look's
// colours, as since 3.9.9.
import { paintEgg, paintPumpkin, paintLantern, paintHeart, paintCoin, paintSlice, paintDiya,
         paintMarigold, paintBall, paintDiscoBall, paintMooncake, paintPresent, paintBit } from './holiday-sprites.js';

// 3.9.25: the painted presents from under the Christmas tree (holiday-sheets.js),
// sorted by the colour of their paper, so a red block becomes a red present
// and a green block a green one
const PRESENTS = {
  red: [2, 5],      // red with white dots and a gold bow; red and white stripes, green bow
  green: [1, 6],    // green stripes, red bow; green with gold dots and bow
  any: [0, 1, 2, 3, 4, 5, 6],
};

// Which painted present stands in for a block of this tint (seed 0..1)
export function presentFor(tint, seed) {
  let set = PRESENTS.any;
  const m = tint && /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(tint.mid || '');
  if (m) {
    const [r, g] = [parseInt(m[1], 16), parseInt(m[2], 16)];
    set = g > r ? PRESENTS.green : PRESENTS.red;
  }
  return set[Math.floor((((seed % 1) + 1) % 1) * set.length)];
}

// The Hunt's own small things, painted (3.9.37): one row in holiday/huntbits.webp,
// in this order. Christmas strikes its presents and nothing else, as Gavin wanted.
export const HUNT_BITS = ['hardhat', 'hammer', 'wrench', 'plainpumpkin', 'roast', 'pie', 'corn', 'pineapple', 'coconut', 'tiki',
                          'jar', 'camplamp', 'marshmallow', 'rocket', 'champagne', 'rose', 'goldegg'];

// What each look's pickaxe strikes; where there is more than one, each strike has one of them
export const HUNT_PIECE = {
  christmas: ['present'],
  newyear: ['disco', 'champagne'],
  valentines: ['heart', 'rose'],
  stpatricks: ['coin'],
  easter: ['egg'],
  memorial: ['star'],
  july4: ['star', 'rocket'],
  laborday: ['hardhat', 'hammer', 'wrench'],
  halloween: ['pumpkin'],
  thanksgiving: ['plainpumpkin', 'roast', 'pie', 'corn'],
  lunarnewyear: ['lantern'],
  pizzaday: ['pizza'],
  diwali: ['diya'],
  muertos: ['marigold'],
  beach: ['ball'],
  tropical: ['pineapple', 'coconut', 'tiki'],
  fireflies: ['jar', 'camplamp', 'marshmallow'],
  midautumn: ['mooncake'],
};
// the big one, where the holiday has a golden one of its own
const HUNT_BIG = { easter: 'goldegg' };

// One strike in twenty is the big gold one. In a holiday look it is that holiday's
// own thing too, twice the size: at Christmas a big present (3.9.35; it was the gold
// block). Elsewhere it is the gold block, as always. roomy: smaller on a small card;
// seed (0..1): which one
export function huntStrike(gold, decor, roomy = 1, seed = Math.random()) {
  const of = HUNT_PIECE[decor], piece = !of ? null : (gold && HUNT_BIG[decor]) || of[Math.min(of.length - 1, Math.floor(seed * of.length))];
  if (!gold) return { piece, size: 22, blockSize: 13 };
  return piece ? { piece, size: 44 * roomy, blockSize: 26 * roomy } : { piece, size: 28, blockSize: 18 };
}

// whether the piece cracks like a block when struck: the star, drawn here, and
// the present, painted (3.9.25) or, until its picture loads, drawn
export const HUNT_DRAWN = { present: true, star: true };

function star(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
}

// Draws `kind` centred on the origin, about `s` across; false when its
// picture hasn't loaded (draw the block instead). tint: the block's colours
// ({ light, mid, dark }), for the drawn ones.
export function paintHuntPiece(ctx, kind, s, seed, tint) {
  const pick = (n) => Math.floor((((seed % 1) + 1) % 1) * n);
  switch (kind) {
    case 'present': {
      // 3.9.25: a painted present in the block's colour; until the pictures
      // load, the drawn one: the block in the look's colour, a gold ribbon
      // both ways and a bow
      if (paintPresent(ctx, presentFor(tint, seed), s * 1.45)) return true;
      const h = s / 2, r = Math.max(1.5, s * 0.14);
      const g = ctx.createLinearGradient(-h, -h, h, h);
      g.addColorStop(0, tint ? tint.light : '#FF6B6B');
      g.addColorStop(0.5, tint ? tint.mid : '#E0283F');
      g.addColorStop(1, tint ? tint.dark : '#8E1022');
      ctx.fillStyle = g;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-h, -h, s, s, r); else ctx.rect(-h, -h, s, s);
      ctx.fill();
      ctx.fillStyle = '#FFD54A';
      ctx.fillRect(-s * 0.09, -h, s * 0.18, s);
      ctx.fillRect(-h, -s * 0.09, s, s * 0.18);
      ctx.strokeStyle = '#FFD54A';
      ctx.lineWidth = Math.max(1, s * 0.11);
      for (const d of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(d * s * 0.17, -h - s * 0.05, s * 0.17, s * 0.1, d * 0.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      return true;
    }
    case 'star': {
      const g = ctx.createLinearGradient(0, -s / 2, 0, s / 2);
      g.addColorStop(0, tint ? tint.light : '#FFFFFF');
      g.addColorStop(1, tint ? tint.dark : '#C81E33');
      ctx.fillStyle = g;
      star(ctx, s * 0.62);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      return true;
    }
    case 'egg': return paintEgg(ctx, s * 1.3, seed);
    case 'pumpkin': {
      ctx.save();
      ctx.translate(0, s * 0.62);
      const ok = paintPumpkin(ctx, pick(3), s * 1.45);
      ctx.restore();
      return ok;
    }
    case 'lantern': {
      ctx.save();
      ctx.translate(0, -s * 0.8);
      const ok = paintLantern(ctx, pick(3), s * 1.7);
      ctx.restore();
      return ok;
    }
    case 'heart': return paintHeart(ctx, s * 1.3, seed);
    case 'coin': return paintCoin(ctx, s * 1.25, 1);
    case 'pizza': return paintSlice(ctx, s * 1.35, seed);
    case 'diya': {
      ctx.save();
      ctx.translate(0, s * 0.45);
      const ok = paintDiya(ctx, pick(3), s * 1.5);
      ctx.restore();
      return ok;
    }
    case 'marigold': return paintMarigold(ctx, s * 1.35, seed);
    case 'mooncake': return paintMooncake(ctx, s * 1.3, seed);
    case 'ball': return paintBall(ctx, s * 1.3);
    case 'disco': {
      ctx.save();
      ctx.translate(0, -s * 0.75);
      const ok = paintDiscoBall(ctx, s * 1.5);
      ctx.restore();
      return ok;
    }
    default: {
      const i = HUNT_BITS.indexOf(kind);
      return i >= 0 && paintBit(ctx, i, s * 1.75);
    }
  }
}
