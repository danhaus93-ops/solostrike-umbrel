// LoneStrike Cash's two looks being tried (Dec 23): 'note', the engraved banknote, and 'vault'
const theme = () => document.documentElement.getAttribute('data-theme') || '';
export const isNote = () => theme() === 'cash-note';
export const isVault = () => theme() === 'cash-vault';
