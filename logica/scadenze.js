// Scadenze calcolate da regole: ognuna ha la sua fonte. Le fatte si segnano con la loro chiave.
import { piuGiorni, piuMesi, anno as annoDi } from './date.js';
import { puoComunicareAde, SOGLIA_OBBLIGO_ADE } from './ente.js';
import { scadenze5x1000 } from './cinquemille.js';

const ADE = 'https://www.agenziaentrate.gov.it/portale/schede/comunicazioni/comunicazione-erogazioni-liberali-2018/infogen-erogazioni-liberali';
const CINQUE = 'https://www.lavoro.gov.it/temi-e-priorita/terzo-settore-e-responsabilita-sociale-delle-imprese/focus/cinque-mille/pagine/anno-2026';
export const GIORNI_RINGRAZIAMENTO = 7; // regola interna, non di legge

export function calcolaScadenze({ ente, donazioni = [], incassi = [], arricchimenti = [] }, fatte, oggi) {
  const a = annoDi(oggi), s = [];
  // Comunicazione all'AdE delle donazioni dell'anno prima: entro il 16 marzo.
  if (puoComunicareAde(ente)) for (const y of [a - 1, a]) {
    const obbligo = ente.entrate_oltre_soglia ? 'obbligatoria (entrate oltre 220.000 €)' : 'facoltativa sotto 220.000 € di entrate; per le donazioni dal 2026 potrebbe diventare obbligatoria per tutti gli ETS (da verificare)';
    s.push({ chiave: `ade:${y}`, data: `${y + 1}-03-16`, cosa: `Comunicazione all'AdE delle donazioni ${y}: ${obbligo}`, fonte: ADE });
  }
  // 5 per mille: domanda di accreditamento, solo per chi lo chiede ogni anno.
  if (ente.cinque_mille === 'da_chiedere') {
    s.push({ chiave: `5x1000:accredito:${a}`, data: `${a}-04-10`, cosa: `5 per mille ${a}: domanda di accreditamento`, fonte: CINQUE });
    s.push({ chiave: `5x1000:tardiva:${a}`, data: `${a}-09-30`, cosa: `5 per mille ${a}: ultima data per la domanda tardiva, con 250 € di sanzione`, fonte: CINQUE });
  }
  for (const i of incassi) s.push(...scadenze5x1000(i));
  // Ringraziamenti in sospeso: regola interna di JazzDonor.
  for (const d of donazioni) if (!d.annullata && !d.ringraziato)
    s.push({ chiave: `grazie:${d.id}`, data: piuGiorni(d.data, GIORNI_RINGRAZIAMENTO), cosa: `Ringraziare ${d.chi || 'il donatore'} per la donazione del ${d.data}`, fonte: null, interna: true });
  // Dati presi da fonti esterne: informativa all'interessato entro un mese (art. 14.3.a GDPR).
  for (const r of arricchimenti) if (!r.informativa_inviata)
    s.push({ chiave: `art14:${r.id}`, data: piuMesi(r.raccolto.slice(0, 10), 1), cosa: `Informativa a ${r.chi || 'la persona'}: dati presi da ${r.fonte} (art. 14 GDPR)`, fonte: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj' });
  return s.filter(x => !fatte.has(x.chiave))
    .map(x => ({ ...x, scaduta: x.data < oggi }))
    .sort((x, y) => x.data.localeCompare(y.data));
}
export { SOGLIA_OBBLIGO_ADE };
