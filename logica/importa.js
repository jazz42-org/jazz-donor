// Importazione dei donatori da CSV (anche salvato da Excel con il punto e virgola). Doppioni segnalati per codice fiscale o email.
import { leggiCsv } from './csv.js';
import { normaCf, cfValido } from './cf.js';

const CAMPI = {
  nome: ['nome', 'first name', 'firstname'], cognome: ['cognome', 'last name', 'lastname', 'surname'],
  ragione_sociale: ['ragione sociale', 'azienda', 'società', 'societa', 'company'],
  codice_fiscale: ['codice fiscale', 'cf', 'codice_fiscale', 'partita iva', 'p.iva'],
  email: ['email', 'e-mail', 'mail', 'posta elettronica'], telefono: ['telefono', 'cellulare', 'tel', 'phone', 'mobile'],
  indirizzo: ['indirizzo', 'residenza', 'address'], consenso_email: ['consenso email', 'consenso', 'newsletter'],
};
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
      email: v('email').toLowerCase() || null, telefono: v('telefono') || null, indirizzo: v('indirizzo') || null, consenso_email: si(v('consenso_email')) ? 1 : 0 };
    d.tipo = d.ragione_sociale && !d.nome && !d.cognome ? 'azienda' : 'persona';
    if (d.tipo === 'persona' && !d.nome && !d.cognome) return errori.push(`Riga ${n}: manca il nome.`);
    if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return errori.push(`Riga ${n}: email non valida.`);
    if (d.codice_fiscale && !cfValido(d.codice_fiscale)) return errori.push(`Riga ${n}: codice fiscale non valido.`);
    const gia = (d.codice_fiscale && visti.get('cf:' + d.codice_fiscale)) || (d.email && visti.get('@' + d.email));
    if (gia) return doppioni.push(`Riga ${n}: ${gia.ragione_sociale || `${gia.nome} ${gia.cognome}`.trim()} c'è già (stesso ${d.codice_fiscale && visti.get('cf:' + d.codice_fiscale) ? 'codice fiscale' : 'indirizzo email'}).`);
    if (d.codice_fiscale) visti.set('cf:' + d.codice_fiscale, d); if (d.email) visti.set('@' + d.email, d);
    donatori.push(d);
  });
  return { donatori, errori, doppioni };
}
