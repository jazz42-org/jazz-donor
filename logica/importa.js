// Importazione dei donatori da CSV (anche salvato da Excel con il punto e virgola). Doppioni segnalati per codice fiscale o email.
import { leggiCsv } from './csv.js';
import { normaCf, cfValido } from './cf.js';
import { valida } from './date.js';

const CAMPI = {
  nome: ['nome', 'first name', 'firstname'], cognome: ['cognome', 'last name', 'lastname', 'surname'],
  ragione_sociale: ['ragione sociale', 'azienda', 'società', 'societa', 'company'],
  codice_fiscale: ['codice fiscale', 'cf', 'codice_fiscale', 'partita iva', 'p.iva'],
  email: ['email', 'e-mail', 'mail', 'posta elettronica'], telefono: ['telefono', 'cellulare', 'tel', 'phone', 'mobile'],
  telefono_casa: ['telefono casa', 'telefono fisso', 'fisso', 'tel casa'], data_nascita: ['data di nascita', 'data nascita', 'nascita', 'birthday'],
  indirizzo: ['indirizzo', 'residenza', 'address'], citta: ['città', 'citta', 'comune', 'city'], nazione: ['nazione', 'paese', 'stato', 'country'],
  lingua: ['lingua', 'language'], motivazione: ['perché dona', 'motivazione', 'note'], consenso_email: ['consenso email', 'consenso', 'newsletter'],
};
// 01/02/1990 o 1990-02-01 → 1990-02-01; undefined se non è una data.
// Excel salva le date come numeri di serie (giorni dal 1899-12-30).
const dataDi = s => { s = s.trim(); if (!s) return null;
  if (/^\d{5}(\.0+)?$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + Math.round(+s) * 864e5).toISOString().slice(0, 10);
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); const d = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : s; return valida(d) ? d : undefined; };
const LINGUE = { it: /^(it|ita|italiano|italian)$/, en: /^(en|eng|inglese|english)$/, fr: /^(fr|francese|fran[cç]ais|french)$/, de: /^(de|tedesco|deutsch|german)$/, es: /^(es|spagnolo|espa[nñ]ol|spanish)$/, pt: /^(pt|portoghese|portugu[eê]s|portuguese)$/ };
const linguaDi = s => Object.keys(LINGUE).find(k => LINGUE[k].test(String(s || '').trim().toLowerCase())) || 'it';
const si = s => /^(s[iì]|yes|y|1|x|true)$/i.test(String(s || '').trim());

export function donatoriDaCsv(testo, esistenti = []) {
  const [testa, ...corpo] = leggiCsv(testo);
  if (!testa) return { donatori: [], errori: ['Il file è vuoto.'], doppioni: [] };
  const indice = {};
  testa.forEach((h, i) => { const k = Object.keys(CAMPI).find(c => CAMPI[c].includes(h.trim().toLowerCase())); if (k && !(k in indice)) indice[k] = i; });
  if (!['nome', 'cognome', 'ragione_sociale'].some(k => k in indice)) return { donatori: [], errori: ['Manca una colonna "nome", "cognome" o "ragione sociale".'], doppioni: [] };
  const visti = new Map(esistenti.flatMap(d => [d.codice_fiscale && ['cf:' + d.codice_fiscale, d], d.email && ['@' + d.email.toLowerCase(), d]].filter(Boolean)));
  const donatori = [], errori = [], doppioni = [];
  corpo.forEach((r, i) => {
    const v = k => (k in indice ? (r[indice[k]] || '').trim() : ''), n = i + 2;
    const d = { nome: v('nome'), cognome: v('cognome'), ragione_sociale: v('ragione_sociale') || null, codice_fiscale: normaCf(v('codice_fiscale')) || null,
      email: v('email').toLowerCase() || null, telefono: v('telefono') || null, indirizzo: v('indirizzo') || null, consenso_email: si(v('consenso_email')) ? 1 : 0,
      telefono_casa: v('telefono_casa') || null, data_nascita: dataDi(v('data_nascita')), citta: v('citta') || null, nazione: v('nazione') || null,
      lingua: linguaDi(v('lingua')), motivazione: v('motivazione') || null };
    d.tipo = d.ragione_sociale && !d.nome && !d.cognome ? 'azienda' : 'persona';
    if (d.tipo === 'persona' && !d.nome && !d.cognome) return errori.push(`Riga ${n}: manca il nome.`);
    if (d.data_nascita === undefined) return errori.push(`Riga ${n}: data di nascita non valida.`);
    if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return errori.push(`Riga ${n}: email non valida.`);
    if (d.codice_fiscale && !cfValido(d.codice_fiscale)) return errori.push(`Riga ${n}: codice fiscale non valido.`);
    const gia = (d.codice_fiscale && visti.get('cf:' + d.codice_fiscale)) || (d.email && visti.get('@' + d.email));
    if (gia) return doppioni.push(`Riga ${n}: ${gia.ragione_sociale || `${gia.nome} ${gia.cognome}`.trim()} c'è già (stesso ${d.codice_fiscale && visti.get('cf:' + d.codice_fiscale) ? 'codice fiscale' : 'indirizzo email'}).`);
    if (d.codice_fiscale) visti.set('cf:' + d.codice_fiscale, d); if (d.email) visti.set('@' + d.email, d);
    donatori.push(d);
  });
  return { donatori, errori, doppioni };
}
