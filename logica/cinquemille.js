// Rendiconto del 5 per mille (ETS, contributi pagati dal Ministero del Lavoro).
// Fonte: DD n. 257 del 2026-10-15 e modelli A e B, https://lavoro.gov.it/documenti-e-norme/normativa/DD-257-del-15102026
// Rendiconto e relazione entro 12 mesi dall'incasso; da 20.000 € in su invio sulla piattaforma entro 30 giorni dal termine,
// pubblicazione sul sito entro 60 giorni dal termine e link al Ministero entro 7 giorni; accantonamento (Mod. B) entro 36 mesi.
import { piuMesi, piuGiorni, valida } from './date.js';
import { Errore } from './errore.js';

export const SOGLIA = 2000000; // 20.000,00 €
export const VOCI = {
  '1': 'Risorse umane',
  '2': 'Spese di funzionamento',
  '3': 'Spese per acquisto di beni e servizi',
  '4.1': 'Attività di interesse generale: beni o servizi acquistati e donati',
  '4.2': 'Attività di interesse generale: erogazioni ad articolazioni territoriali o soggetti affiliati',
  '4.3': 'Attività di interesse generale: erogazioni ad enti terzi',
  '4.4': 'Attività di interesse generale: erogazioni a persone fisiche',
  '4.5': 'Attività di interesse generale: altro',
  '5': 'Accantonamento',
};

export function validaSpesa({ voce, data, importo_cent }) {
  if (!(voce in VOCI)) throw new Errore('Voce di spesa non valida.');
  if (!valida(data)) throw new Errore('Data di pagamento non valida.');
  if (!Number.isInteger(importo_cent) || importo_cent <= 0) throw new Errore("L'importo deve essere maggiore di zero.");
}

// Totali per voce (con il totale della voce 4), quanto resta da imputare, errori bloccanti.
export function rendiconto(incasso, spese) {
  const per = Object.fromEntries(Object.keys(VOCI).map(v => [v, 0]));
  for (const s of spese) per[s.voce] += s.importo_cent;
  const voce4 = ['4.1', '4.2', '4.3', '4.4', '4.5'].reduce((t, v) => t + per[v], 0);
  const totale = Object.values(per).reduce((a, b) => a + b, 0);
  const problemi = [];
  if (totale > incasso.importo_cent) problemi.push('Le spese superano il contributo incassato.');
  for (const s of spese) if (s.data < incasso.data_incasso && s.voce !== '5') problemi.push(`Spesa del ${s.data} precedente all'incasso: va giustificata nella relazione.`);
  return { per_voce: per, voce4, totale, da_imputare: incasso.importo_cent - totale, sopra_soglia: incasso.importo_cent >= SOGLIA, problemi, modello_b: per['5'] > 0 };
}

export function scadenze5x1000(incasso) {
  const t = piuMesi(incasso.data_incasso, 12), sopra = incasso.importo_cent >= SOGLIA, af = incasso.anno_finanziario;
  const s = [{ chiave: `5x1000:${af}:rendiconto`, data: t, cosa: `5 per mille ${af}: rendiconto (Mod. A) e relazione illustrativa` }];
  if (sopra) s.push(
    { chiave: `5x1000:${af}:invio`, data: piuGiorni(t, 30), cosa: `5 per mille ${af}: invio sulla piattaforma del Ministero (sopra 20.000 €)` },
    { chiave: `5x1000:${af}:pubblica`, data: piuGiorni(t, 60), cosa: `5 per mille ${af}: pubblicazione sul sito dell'ente, poi il link al Ministero entro 7 giorni` });
  if (incasso.accantonamento) s.push({ chiave: `5x1000:${af}:accantonamento`, data: piuMesi(incasso.data_incasso, 36), cosa: `5 per mille ${af}: uso dell'accantonamento e Mod. B` });
  return s.map(x => ({ ...x, fonte: 'https://lavoro.gov.it/documenti-e-norme/normativa/DD-257-del-15102026' }));
}
