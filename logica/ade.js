// Comunicazione delle erogazioni liberali all'Agenzia delle Entrate: file a tracciato fisso "EON00".
// Fonte: specifiche tecniche AdE, tracciato in uso dall'anno di riferimento 2023 (provv. 83793 del 2024-03-04),
// https://www.agenziaentrate.gov.it/portale/it/stbozza-comunicazione-erogazioni-liberali
// Record da 1800 caratteri: 1797 di dati, "A" in posizione 1798, CR LF. Tipi: 0 testa, 1 erogazioni, 2 rimborsi, 9 coda.
// Prima dell'invio il file va controllato con il software dell'AdE (Desktop Telematico): JazzDonor non lo sostituisce.
import { Errore } from './errore.js';
import { cfPersonaValido, cfNumericoValido, normaCf } from './cf.js';
import { tipo } from './ente.js';
import { tracciabile } from './ricevute.js';
import { euroInteri } from './importi.js';

export const LUNGHEZZA = 1800;
export const AVVISO_IMPORTO = 1500000; // 15.000,00 €: il controllo dell'AdE dà un avviso

// Solo caratteri da 0x20 a 0x60: maiuscole, accenti tolti, il resto diventa spazio.
export const ascii = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^\x20-\x60]/g, ' ');
const an = (s, n) => ascii(s).slice(0, n).padEnd(n, ' ');
const nu = (x, n) => { const s = String(x); if (!/^\d+$/.test(s) || s.length > n) throw new Errore(`Valore numerico non valido nel file AdE: ${s}`); return s.padStart(n, '0'); };
const record = corpo => { if (corpo.length !== 1797) throw new Error(`record lungo ${corpo.length}`); return corpo + 'A\r\n'; };

function testaOCoda(t, e) {
  return record(t + 'EON00' + e.tipologia_invio + (e.protocollo ? nu(e.protocollo, 17) : '0'.repeat(17))
    + an(e.cf, 11) + an(e.denominazione, 60) + an(e.comune, 40) + an(e.provincia, 2) + ' '
    + (e.requisiti ?? ' ') + e.tipologia_ente + nu(e.anno, 4)
    + an(e.cf_intermediario || '', 16) + (e.cf_intermediario ? String(e.impegno || '2') : ' ')
    + an(e.email, 100) + ' '.repeat(1536));
}

// Le donazioni che entrano nel file: persone fisiche, pagamento tracciabile, anno giusto, non annullate, donatore non opposto.
// Ogni esclusione ha il suo motivo, da mostrare alla persona.
export function selezione(anno, donatori, donazioni) {
  const perId = new Map(donatori.map(d => [d.id, d]));
  const totali = new Map(), esclusi = [];
  for (const x of donazioni) {
    if (x.anno !== anno || x.annullata) continue;
    const d = perId.get(x.donatore_id), chi = d ? (d.tipo === 'azienda' ? d.ragione_sociale : `${d.nome} ${d.cognome}`.trim()) : '?';
    const no = motivo => esclusi.push({ donazione_id: x.id, donatore_id: x.donatore_id, chi, importo_cent: x.importo_cent, motivo });
    if (!d) { no('donatore non trovato'); continue; }
    if (d.tipo === 'azienda') { no("azienda: la comunicazione riguarda solo le persone fisiche"); continue; }
    if (!tracciabile(x.metodo)) { no('pagamento non tracciabile'); continue; }
    if (d.opposto_ade) { no("il donatore si è opposto all'invio"); continue; }
    const cf = normaCf(d.codice_fiscale);
    if (!cfPersonaValido(cf)) { no(cf ? 'codice fiscale non valido' : 'manca il codice fiscale'); continue; }
    const t = totali.get(cf) || { cf, chi, importo_cent: 0, donazioni: 0 };
    t.importo_cent += x.importo_cent; t.donazioni++; totali.set(cf, t);
  }
  const righe = [...totali.values()].sort((a, b) => a.cf.localeCompare(b.cf)).map(t => ({ ...t, euro: euroInteri(t.importo_cent) }));
  return { righe: righe.filter(r => r.euro > 0), esclusi: [...esclusi, ...righe.filter(r => r.euro === 0).map(r => ({ chi: r.chi, importo_cent: r.importo_cent, motivo: "sotto 0,50 €: arrotondato a zero" }))] };
}

// Il file intero. invio: { tipologia_invio: 0 ordinario | 1 sostitutivo | 2 annullamento, protocollo, email, cf_intermediario }
export function fileAde(ente, anno, donatori, donazioni, rimborsi = [], invio = {}) {
  const t = tipo(ente);
  if (!t.ade) throw new Errore("Questo tipo di ente non fa la comunicazione all'AdE.");
  const cf = normaCf(ente.codice_fiscale);
  if (!cfNumericoValido(cf)) throw new Errore("Il codice fiscale dell'ente deve avere 11 cifre valide (non la partita IVA).");
  if (!ente.email_ade && !invio.email) throw new Errore("Manca l'email di contatto per l'AdE.");
  if (!ente.comune || !/^[A-Za-z]{2}$/.test(ente.provincia || '')) throw new Errore('Mancano comune e provincia (due lettere) del domicilio fiscale.');
  const tipologia_invio = String(invio.tipologia_invio ?? 0);
  if (!['0', '1', '2'].includes(tipologia_invio)) throw new Errore('Tipologia di invio non valida.');
  if (tipologia_invio !== '0' && !/^\d{17}$/.test(invio.protocollo || '')) throw new Errore('Per sostituire o annullare serve il protocollo di 17 cifre.');
  if (t.requisiti && !['0', '1'].includes(String(ente.requisiti_dl35 ?? ''))) throw new Errore('Indica se l\'ente ha i requisiti dell\'art. 14 c.2 DL 35/2005.');
  const e = { tipologia_invio, protocollo: tipologia_invio === '0' ? null : invio.protocollo, cf, denominazione: ente.nome, comune: ente.comune, provincia: ente.provincia,
    requisiti: t.requisiti ? String(ente.requisiti_dl35) : ' ', tipologia_ente: t.ade, anno, cf_intermediario: invio.cf_intermediario, email: invio.email || ente.email_ade };
  const { righe, esclusi } = tipologia_invio === '2' ? { righe: [], esclusi: [] } : selezione(anno, donatori, donazioni);
  const rimb = tipologia_invio === '2' ? [] : rimborsi.filter(r => r.anno_rimborso === anno).map(r => {
    const d = donatori.find(x => x.id === r.donatore_id), c = normaCf(d?.codice_fiscale);
    if (!cfPersonaValido(c)) throw new Errore(`Rimborso a ${d ? `${d.nome} ${d.cognome}` : '?'}: codice fiscale non valido.`);
    if (anno - r.anno_erogazione > 15 || r.anno_erogazione > anno) throw new Errore('Rimborso: anno della donazione non valido (massimo 15 anni prima).');
    return { cf: c, anno_erogazione: r.anno_erogazione, euro: euroInteri(r.importo_cent) };
  }).filter(r => r.euro > 0);
  const testo = testaOCoda('0', e)
    + righe.map(r => record('1' + an(r.cf, 16) + nu(r.euro, 9) + ' '.repeat(1771))).join('')
    + rimb.map(r => record('2' + an(r.cf, 16) + nu(r.anno_erogazione, 4) + nu(r.euro, 9) + ' '.repeat(1767))).join('')
    + testaOCoda('9', e);
  const avvisi = righe.filter(r => r.importo_cent > AVVISO_IMPORTO).map(r => `${r.chi}: oltre 15.000 €, il controllo dell'AdE darà un avviso.`);
  return { testo, nome: `EON00_${cf}_${anno}.txt`, righe, rimborsi: rimb, esclusi, avvisi };
}
