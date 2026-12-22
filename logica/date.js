// Date come stringhe YYYY-MM-DD, calcoli in UTC: niente sorprese con l'ora legale.
export const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const valida = d => ISO.test(d || '') && !isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
export const piuGiorni = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const giorniTra = (da, a) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(da + 'T00:00:00Z')) / 864e5);
export const anno = d => +d.slice(0, 4);
export const oggiRoma = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
// Più n mesi, con l'ultimo giorno del mese se il giorno non esiste (31 gennaio + 1 mese = 28 o 29 febbraio).
export const piuMesi = (d, n) => {
  const [a, m, g] = d.split('-').map(Number), t = (m - 1) + n, A = a + Math.floor(t / 12), M = ((t % 12) + 12) % 12;
  const ultimo = new Date(Date.UTC(A, M + 1, 0)).getUTCDate();
  return `${A}-${String(M + 1).padStart(2, '0')}-${String(Math.min(g, ultimo)).padStart(2, '0')}`;
};
