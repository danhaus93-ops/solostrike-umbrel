// LoneStrike Cash's own looks: 'note' (Greenback, an engraved banknote), 'vault' (The Vault),
// 'roll' (High Roller, a casino) and 'jade' (Jade Temple); '' in every other theme
const IDS = { 'cash-note': 'note', 'cash-vault': 'vault', 'cash-roll': 'roll', 'cash-jade': 'jade' };
export const look = () => IDS[(typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme')) || ''] || '';
export const isNote = () => look() === 'note';
export const isVault = () => look() === 'vault';
export const isRoll = () => look() === 'roll';
export const isJade = () => look() === 'jade';
