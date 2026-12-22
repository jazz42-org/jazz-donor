// Donor intelligence sui soli dati dell'ente: recenza, frequenza, valore (RFM).
// Soglie fisse e spiegate a parole, così chi le legge capisce il punteggio. Chi si è opposto al marketing non entra.
import { giorniTra, anno as annoDi, piuMesi } from './date.js';

const fascia = (x, soglie) => soglie.findIndex(s => x >= s) === -1 ? 1 : 5 - soglie.findIndex(s => x >= s);
// Recenza: giorni dall'ultimo dono (meno è meglio).
const R = g => g <= 90 ? 5 : g <= 180 ? 4 : g <= 365 ? 3 : g <= 730 ? 2 : 1;

export function punteggi(donatori, donazioni, oggi) {
  const valide = donazioni.filter(d => !d.annullata), per = new Map();
  for (const d of valide) { if (!per.has(d.donatore_id)) per.set(d.donatore_id, []); per.get(d.donatore_id).push(d); }
  const inizio24 = piuMesi(oggi, -24), a = annoDi(oggi);
  return donatori.filter(d => !d.opposto_marketing && per.has(d.id)).map(d => {
    const doni = per.get(d.id).sort((x, y) => y.data.localeCompare(x.data));
    const ultimi = doni.filter(x => x.data >= inizio24);
    const giorni = giorniTra(doni[0].data, oggi), freq = ultimi.length, valore = ultimi.reduce((t, x) => t + x.importo_cent, 0);
    const r = R(giorni), f = fascia(freq, [6, 4, 3, 2]), m = fascia(valore, [100000, 50000, 20000, 5000]);
    const anni = new Set(doni.map(x => annoDi(x.data)));
    const segmento = anni.has(a - 1) && !anni.has(a) ? 'a_rischio'
      : doni.length === 1 && giorni <= 90 ? 'nuovo'
      : r === 1 ? 'dormiente'
      : r >= 4 && f >= 3 ? 'fedele' : 'attivo';
    const media3 = Math.round(doni.slice(0, 3).reduce((t, x) => t + x.importo_cent, 0) / Math.min(3, doni.length));
    const suggerito = Math.max(500, Math.ceil(media3 / 500) * 500); // media degli ultimi 3 doni, arrotondata ai 5 € sopra
    return { donatore_id: d.id, r, f, m, rfm: `${r}${f}${m}`, segmento, ultimo: doni[0].data, doni: doni.length, valore_24_mesi: valore, suggerito_cent: suggerito,
      perche: `Ultimo dono ${giorni} giorni fa (R${r}), ${freq} doni negli ultimi 24 mesi (F${f}), ${(valore / 100).toLocaleString('it-IT')} € negli ultimi 24 mesi (M${m}).` };
  });
}

export const SEGMENTI = { a_rischio: 'A rischio: ha donato l\'anno scorso, quest\'anno non ancora', nuovo: 'Nuovo', fedele: 'Fedele', attivo: 'Attivo', dormiente: 'Dormiente: nessun dono da oltre 2 anni' };

// "Chi contattare oggi": prima chi è a rischio, poi i nuovi da ringraziare di persona, poi i fedeli; esclude chi è stato contattato da meno di 30 giorni.
export function daContattare(punti, contatti, oggi, quanti = 20) {
  const ultimo = new Map();
  for (const c of contatti) if (!ultimo.has(c.donatore_id) || c.data > ultimo.get(c.donatore_id)) ultimo.set(c.donatore_id, c.data);
  const ordine = { a_rischio: 0, nuovo: 1, fedele: 2, attivo: 3, dormiente: 4 };
  return punti.filter(p => !ultimo.has(p.donatore_id) || giorniTra(ultimo.get(p.donatore_id), oggi) >= 30)
    .sort((x, y) => ordine[x.segmento] - ordine[y.segmento] || y.m - x.m || y.valore_24_mesi - x.valore_24_mesi)
    .slice(0, quanti);
}
