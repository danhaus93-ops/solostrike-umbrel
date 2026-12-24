// What each of LoneStrike Cash's own looks puts where every other theme has its own things:
// part() is the set of the look in use, or null
import { look } from './look.js';
import { NoteHero, NoteSeal } from './Note.jsx';
import { VaultDial, VaultHero } from './Vault.jsx';
import { RollCard, RollClock, RollHero, RollNext, RollPrize, RollStrike } from './Roll.jsx';
import { JadeClock, JadeHero, JadeNext, JadePrize, JadeStrike, JadeTile, JadeVine } from './Jade.jsx';
import { NoteCube, NoteGlass, NoteLink, NotePrize, VaultBox, VaultClock, VaultPrize, VaultTruck } from './Blocks.jsx';

// Hero: the hashrate on the Firepower card; Strike: what stands beside Closest Strike's words;
// figure: the letters of its large figures; Block: one of the network's last blocks, `tall`
// times as high as it is wide (`least` px wide for a second row), `gap` px apart, with Link between them; Next: the coming one
// (next: how wide, how high to that); Clock: since the last block; Prize: beside what the next
// one pays; reward: the box on the Hunt card with what a block pays
export const PARTS = {
  note: {
    Hero: NoteHero, Strike: NoteSeal, figure: { fontFamily: 'Abril Fatface', fontWeight: 400 }, Block: NoteCube, tall: 0.9, gap: 15, Link: NoteLink, Clock: NoteGlass, Prize: NotePrize, ink: true,
    reward: { box: { background: '#edf3e5', border: '1.4px solid #123a2b', outline: '.6px solid #123a2b', outlineOffset: -4 }, sum: { background: 'none', WebkitBackgroundClip: 'border-box', backgroundClip: 'border-box', WebkitTextFillColor: '#a5341f', filter: 'none' }, unit: '#a5341f' },
  },
  vault: {
    Hero: VaultHero, Strike: VaultDial, figure: { fontFamily: 'var(--fd)', fontWeight: 700 }, Block: VaultBox, tall: 0.967, gap: 9, Next: VaultTruck, next: [84, 0.52], Clock: VaultClock, Prize: VaultPrize,
    reward: { box: { border: '1px solid #c79a4b' }, unit: '#e0b45e' },
  },
  roll: {
    Hero: RollHero, Strike: RollStrike, figure: { fontFamily: 'Limelight', fontWeight: 400 }, Block: RollCard, tall: 1.24, least: 70, gap: 9, Next: RollNext, next: [46, 1], Clock: RollClock, Prize: RollPrize,
    reward: { box: { background: 'linear-gradient(180deg, rgba(4,18,11,.72), rgba(4,18,11,.5))', border: '1px solid #c79a4b' }, unit: '#e0b45e' },
  },
  jade: {
    Hero: JadeHero, Strike: JadeStrike, figure: { fontFamily: 'Cinzel', fontWeight: 700 }, Block: JadeTile, tall: 1, gap: 12, Link: JadeVine, Next: JadeNext, next: [46, 1], Clock: JadeClock, Prize: JadePrize,
    reward: { box: { background: 'linear-gradient(180deg, rgba(3,14,9,.75), rgba(3,14,9,.5))', border: '1px solid #b98a46' }, unit: '#e0b45e' },
  },
};
export const part = () => PARTS[look()] || null;
