// "⬇ CSV" on Share Stats and Claim Jumpers (3.9.43). They were plain links, which carry no key: ever
// since the API asks for one (3.3.0), what they saved was {"error":"unauthorized"}.
import { IS_CASH } from './coin.js';

// the day in a file's name, as the person's own clock has it (3.9.71: it was London's. A backup made on New Year's Eve in
// Missouri was called 2027-01-01)
export const fileDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export async function saveCsv(what) {
  const r = await fetch(`/api/export/${what}.csv`);          // the dashboard's own fetch adds the key
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const url = URL.createObjectURL(await r.blob()), a = document.createElement('a');
  a.href = url;
  a.download = `${IS_CASH ? 'lonestrike-cash' : 'lonestrike'}-${what}-${fileDay()}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
