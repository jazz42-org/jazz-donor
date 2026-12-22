// Ricevute delle donazioni: numerate per anno, mai riusate, testo secondo il tipo di ente.
// Contanti: nessuna agevolazione (art. 83 c.1 CTS chiede banca, posta o sistemi dell'art. 23 D.Lgs. 241/1997).
import { valida } from './date.js';
import { Errore } from './errore.js';
import { tipo } from './ente.js';
import { formatoEuro } from './importi.js';

export const METODI = { bonifico: 'bonifico', carta: 'carta di credito o debito', paypal: 'PayPal', satispay: 'Satispay', assegno: 'assegno', contanti: 'contanti', altro: 'altro mezzo' };
export const TRACCIABILI = ['bonifico', 'carta', 'paypal', 'satispay', 'assegno'];
export const tracciabile = metodo => TRACCIABILI.includes(metodo);

export function validaDonazione({ importo_cent, data, metodo }) {
  if (!Number.isInteger(importo_cent) || importo_cent <= 0) throw new Errore("L'importo deve essere maggiore di zero.");
  if (importo_cent > 1e11) throw new Errore('Importo troppo grande.');
  if (!valida(data)) throw new Errore('Data della donazione non valida.');
  if (!(metodo in METODI)) throw new Errore('Metodo di pagamento non valido.');
}

// Il numero conta anche le annullate: un numero dato non torna mai.
export const prossimaRicevuta = (donazioni, anno) => donazioni.filter(d => d.anno === anno && d.ricevuta).reduce((m, d) => Math.max(m, d.ricevuta), 0) + 1;

export const nomeDonatore = d => (d.tipo === 'azienda' ? d.ragione_sociale : `${d.nome || ''} ${d.cognome || ''}`.trim()) || d.email || 'Senza nome';

// Testo della ricevuta. La forma non è fissata da una norma (prassi): ente, donatore, importo, data, mezzo, regola fiscale.
export function testoRicevuta(ente, donatore, don) {
  const t = tipo(ente), chi = nomeDonatore(donatore);
  const righe = [
    `${ente.nome}${ente.codice_fiscale ? `, codice fiscale ${ente.codice_fiscale}` : ''}, dichiara di aver ricevuto da ${chi}${donatore.codice_fiscale ? `, codice fiscale ${donatore.codice_fiscale}` : ''}, la somma di ${formatoEuro(don.importo_cent)} il ${don.data.split('-').reverse().join('/')} tramite ${METODI[don.metodo]}, a titolo di erogazione liberale.`,
  ];
  if (!tracciabile(don.metodo)) righe.push("Erogazione non effettuata con strumenti tracciabili: non dà diritto a detrazioni o deduzioni (art. 83, comma 1, D.Lgs. 117/2017).");
  else if (t.art83) righe.push(donatore.tipo === 'azienda'
    ? "L'erogazione è deducibile dal reddito complessivo netto nel limite del 10% ai sensi dell'art. 83, comma 2, del D.Lgs. 117/2017."
    : `L'erogazione dà diritto, in alternativa, alla detrazione del ${t.detrazione}% fino a 30.000 € annui o alla deduzione nel limite del 10% del reddito complessivo dichiarato, ai sensi dell'art. 83, commi 1 e 2, del D.Lgs. 117/2017.`);
  else righe.push("Per le agevolazioni fiscali eventualmente spettanti si rinvia alla normativa vigente.");
  if (ente.runts_numero && t.art83) righe.push(`Ente iscritto al Registro unico nazionale del Terzo settore, n. ${ente.runts_numero}.`);
  righe.push("L'ente dichiara che la somma non costituisce corrispettivo di beni o servizi.");
  return righe;
}
