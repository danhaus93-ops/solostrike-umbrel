// The Hunt card's pickaxe strikes, dressed for the holidays (3.9.23).
//
// In a holiday look, what the pickaxe strikes is that holiday's own thing,
// not the plain block: a wrapped present at Christmas, an egg at Easter, a
// jack-o'-lantern at Halloween, a lantern at Lunar New Year, and so on.
// The painted ones (holiday-sprites.js) draw once their pictures have loaded;
// until then, and in the looks not listed here, it's the block in the look's
// colours, as since 3.9.9.
import { paintEgg, paintPumpkin, paintLantern, paintHeart, paintCoin, paintSlice, paintDiya,
         paintMarigold, paintBall, paintDiscoBall, paintMooncake } from './holiday-sprites.js';

export const HUNT_PIECE = {
  christmas: 'present',
  newyear: 'disco',
  valentines: 'heart',
  stpatricks: 'coin',
  easter: 'egg',
  memorial: 'star',
  july4: 'star',
  laborday: 'star',
  halloween: 'pumpkin',
  thanksgiving: 'pumpkin',
  lunarnewyear: 'lantern',
  pizzaday: 'pizza',
  diwali: 'diya',
  muertos: 'marigold',
  beach: 'ball',
  midautumn: 'mooncake',
};

// whether the piece is drawn by hand here (and cracks like a block when struck)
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
      // the block in the look's colour, a gold ribbon both ways and a bow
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
    default: return false;
  }
}
