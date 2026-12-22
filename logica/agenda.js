// Agenda di chi contattare: promemoria scritti a mano, motivi in più per i suggeriti (compleanno, promessa, campagna),
// ed eventi del mese per il calendario (promemoria, scadenze, campagne, compleanni).
import { Errore } from './errore.js';
import { valida, piuGiorni, giorniTra } from './date.js';

export const MOTIVI = { ringraziare: 'Ringraziare', chiedere: 'Chiedere un dono', rinnovo: 'Rinnovare il dono', promessa: 'Ricordare una promessa', compleanno: 'Auguri',
  campagna: 'Coinvolgere in una campagna', evento: 'Invitare a un evento', aggiornare: 'Raccontare come sono andati i fondi', conoscere: 'Conoscersi', altro: 'Altro' };
export const CANALI = ['telefono', 'email', 'di persona', 'whatsapp', 'altro'];

export function validaPromemoria(c, centesimi) {
  if (!valida(c.quando || '')) throw new Errore('Scegli il giorno.');
  const ora = String(c.ora || '').trim();
  if (ora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(ora)) throw new Errore('Ora non valida: scrivi per esempio 15:30.');
  const motivi = [...new Set((Array.isArray(c.motivi) ? c.motivi : []).filter(m => m in MOTIVI))];
  if (!motivi.length) throw new Errore('Scegli almeno un motivo.');
  if (c.canale && !CANALI.includes(c.canale)) throw new Errore('Canale non valido.');
  const circa = c.circa === '' || c.circa == null ? null : centesimi(c.circa);
  if (circa != null && !(circa > 0)) throw new Errore('La cifra indicativa deve essere maggiore di zero.');
  return { quando: c.quando, ora: ora || null, motivi: JSON.stringify(motivi), circa_cent: circa, nota: String(c.nota || '').trim().slice(0, 2000) || null, canale: c.canale || null };
}

// Prossimo compleanno entro "giorni" (il 29 febbraio, negli anni normali, cade il 28).
export function compleanno(nascita, oggi, giorni = 7) {
  if (!valida(nascita || '')) return null;
  const a = +oggi.slice(0, 4);
  for (const y of [a, a + 1]) {
    let d = `${y}${nascita.slice(4)}`;
    if (!valida(d)) d = `${y}-02-28`;
    const tra = giorniTra(oggi, d);
    if (tra >= 0 && tra <= giorni) return { data: d, anni: y - +nascita.slice(0, 4), tra };
  }
  return null;
}

// Motivi in più per chi è suggerito: segmento, compleanno, promessa aperta, campagne in cui è "da contattare".
export function motiviIn(p, { donatore, promesse = [], campagne = [], oggi }) {
  const m = [{ chiave: p.segmento === 'nuovo' ? 'ringraziare' : p.segmento === 'a_rischio' ? 'rinnovo' : 'chiedere', testo: p.motivo_segmento }];
  const c = compleanno(donatore?.data_nascita, oggi);
  if (c) m.push({ chiave: 'compleanno', testo: c.tra === 0 ? `Compie ${c.anni} anni oggi` : `Compie ${c.anni} anni tra ${c.tra} ${c.tra === 1 ? 'giorno' : 'giorni'}` });
  for (const x of promesse) m.push({ chiave: 'promessa', testo: `Ha promesso ${x.importo} il ${x.data.split('-').reverse().join('/')}` });
  for (const x of campagne) m.push({ chiave: 'campagna', testo: `Da contattare per «${x.nome}»` });
  return m;
}

// Promesse ancora aperte: esito "promessa" degli ultimi 120 giorni senza un dono arrivato dopo.
export const promesseAperte = (contatti, donazioni, oggi) => contatti.filter(c => c.esito === 'promessa' && giorniTra(c.data, oggi) <= 120
  && !donazioni.some(d => d.donatore_id === c.donatore_id && !d.annullata && d.data >= c.data));

// Eventi di un mese: { data, ora, tipo, titolo, sotto, a } ordinati per giorno e ora.
export function eventiMese(mese, { promemoria = [], scadenze = [], campagne = [], donatori = [] }) {
  const dentro = d => d && d.slice(0, 7) === mese, e = [];
  for (const p of promemoria) if (dentro(p.quando)) e.push({ data: p.quando, ora: p.ora, tipo: p.fatto ? 'fatto' : 'contatto', titolo: p.chi, sotto: JSON.parse(p.motivi).map(k => MOTIVI[k]).join(', '), a: `/donatori?d=${p.donatore_id}`, id: p.id });
  for (const s of scadenze) if (dentro(s.data)) e.push({ data: s.data, tipo: 'scadenza', titolo: s.cosa, a: '/scadenze' });
  for (const c of campagne) {
    if (dentro(c.dal)) e.push({ data: c.dal, tipo: 'campagna', titolo: `Inizia «${c.nome}»`, a: '/campagne' });
    if (dentro(c.al)) e.push({ data: c.al, tipo: 'campagna', titolo: `Finisce «${c.nome}»`, a: '/campagne' });
  }
  for (const d of donatori) {
    const c = compleanno(d.data_nascita, `${mese}-01`, 31);
    if (c && dentro(c.data)) e.push({ data: c.data, tipo: 'compleanno', titolo: `${d.chi} compie ${c.anni} anni`, a: `/donatori?d=${d.id}` });
  }
  return e.sort((x, y) => x.data.localeCompare(y.data) || (x.ora || '99').localeCompare(y.ora || '99'));
}
export { piuGiorni };
