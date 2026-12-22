// Importi sempre in centesimi interi: mai numeri con la virgola nei calcoli.
// "12,50", "1.250,00", "12.50" e "2.000" (duemila) valgono tutti come importi in euro.
export const centesimi = v => {
  const s = String(v ?? '').trim().replace(/\s|€/g, '');
  if (!s) return NaN;
  // Con la virgola il punto separa le migliaia; senza virgola, un punto seguito da gruppi di 3 cifre è delle migliaia (2.000 = duemila).
  const norm = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s;
  const n = Math.round(Number(norm) * 100);
  return Number.isFinite(n) ? n : NaN;
};
export const somma = righe => righe.reduce((t, r) => t + (r.importo_cent || 0), 0);
// Euro interi per l'AdE: da 0,50 in su per eccesso (specifiche tecniche EON00).
export const euroInteri = c => Math.floor((c + 50) / 100);
export const formatoEuro = c => (c < 0 ? '-' : '') + String(Math.floor(Math.abs(c) / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + String(Math.abs(c) % 100).padStart(2, '0') + ' €';
