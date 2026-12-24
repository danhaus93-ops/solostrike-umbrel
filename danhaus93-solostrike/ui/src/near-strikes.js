// Near Strikes: how rare a share is, by how much of a block's difficulty it reached, and
// the stone it gets for it (3.9.34, painted by Gavin): a pebble, turquoise, a gold nugget,
// a fire opal, a ruby. 3.9.37: the stones are the Steampunk theme's (components/cards/Tier.jsx).
const STONES = { NORMAL: '/gems/normal.webp?v=8979a064', GOOD: '/gems/good.webp?v=65d27456', RARE: '/gems/rare.webp?v=7737c739', EPIC: '/gems/epic.webp?v=31f19e86', LEGENDARY: '/gems/legendary.webp?v=eb61d90c' };

export function classifyShareTier(pctOfBlock) {
  if (pctOfBlock >= 10)   return { label:'LEGENDARY', stone:STONES.LEGENDARY, color:'var(--tier5, #ff5252)', glow:true,  bgTint:'rgba(255,82,82,0.06)',  borderTint:'rgba(255,82,82,0.40)' };
  if (pctOfBlock >= 1)    return { label:'EPIC',      stone:STONES.EPIC, color:'var(--tier4, #ff8a3d)', glow:true,  bgTint:'rgba(255,138,61,0.06)', borderTint:'rgba(255,138,61,0.35)' };
  if (pctOfBlock >= 0.1)  return { label:'RARE',      stone:STONES.RARE, color:'var(--amber)', glow:false, bgTint:'rgba(var(--amber-rgb),0.05)', borderTint:'rgba(var(--amber-rgb),0.25)' };
  if (pctOfBlock >= 0.01) return { label:'GOOD',      stone:STONES.GOOD, color:'var(--cyan)',  glow:false, bgTint:'rgba(0,255,209,0.04)',  borderTint:'rgba(0,255,209,0.18)' };
  return                       { label:'NORMAL',    stone:STONES.NORMAL, color:'var(--text-2)', glow:false, bgTint:'transparent',         borderTint:'var(--border)' };
}
