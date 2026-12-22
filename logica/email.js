// Chi può ricevere quale email. Ricevute e ringraziamenti: servono a gestire la donazione (art. 6.1.b GDPR).
// Appelli e newsletter: solo con il consenso (art. 130 Codice privacy) e mai a chi si è opposto (art. 21 GDPR).
import { formatoEuro } from './importi.js';
import { nomeDonatore } from './ricevute.js';
import { ibanLeggibile } from './firme.js';

export const TIPI_EMAIL = { ricevuta: 'Ricevuta', ringraziamento: 'Ringraziamento', appello: 'Appello', newsletter: 'Newsletter' };
const emailValida = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e || '');

export function puoRicevere(d, tipo) {
  if (!emailValida(d.email)) return { ok: false, motivo: 'manca un indirizzo email valido' };
  if (tipo === 'ricevuta' || tipo === 'ringraziamento') return { ok: true };
  if (d.opposto_marketing) return { ok: false, motivo: 'si è opposto alle comunicazioni' };
  if (!d.consenso_email) return { ok: false, motivo: 'non ha dato il consenso alle email' };
  return { ok: true };
}

// Segnaposto nel testo: {nome}, {importo}, {data}, {ente}. HTML sempre con i caratteri speciali neutralizzati.
const sfuggi = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function componi(modello, { ente, donatore, donazione }) {
  const v = { nome: donatore.tipo === 'azienda' ? nomeDonatore(donatore) : (donatore.nome || nomeDonatore(donatore)), ente: ente.nome,
    importo: donazione ? formatoEuro(donazione.importo_cent) : '', data: donazione ? donazione.data.split('-').reverse().join('/') : '' };
  const riempi = s => String(s || '').replace(/\{(nome|ente|importo|data)\}/g, (_, k) => v[k]);
  return { oggetto: riempi(modello.oggetto).replace(/[\r\n]/g, ' ').slice(0, 200), testo: riempi(modello.testo) };
}
// Piè di pagina: firma (testo, mai l'immagine: un'email si inoltra e la firma si copierebbe), inviti con bottone,
// come sostenere l'ente (link, IBAN, 5 per mille), link di opposizione per appelli e newsletter.
const colore = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#1d3a6b';
const url = u => /^https?:\/\//.test(u || '') ? u : null;
export function piede(org, { firmatario, opposizione } = {}) {
  const firma = org.firma || (firmatario ? `${firmatario.nome}\n${firmatario.ruolo}\n${org.nome}` : org.nome);
  const inviti = JSON.parse(org.inviti || '[]').filter(x => x?.testo && url(x.url));
  if (url(org.link_dona)) inviti.unshift({ testo: 'Dona ora', url: org.link_dona });
  const sostegno = [];
  if (org.iban) sostegno.push(`Con un bonifico: IBAN ${ibanLeggibile(org.iban)}${org.intestatario_iban ? `, intestato a ${org.intestatario_iban}` : ''}.`);
  if (org.piede_5x1000 && org.cinque_mille !== 'no' && org.codice_fiscale) sostegno.push(`Con il 5 per mille: nella dichiarazione dei redditi firma nel riquadro del Terzo settore e scrivi il nostro codice fiscale ${org.codice_fiscale}.`);
  const testo = [firma, ...inviti.map(x => `${x.testo}: ${x.url}`), sostegno.length ? 'Per sostenerci:\n' + sostegno.join('\n') : '',
    opposizione ? `Non vuoi più ricevere queste email? ${opposizione}` : ''].filter(Boolean).join('\n\n');
  const c = colore(org.colore_email);
  const h = `<p style="white-space:pre-line">${sfuggi(firma)}</p>`
    + (inviti.length ? `<p>${inviti.map(x => `<a href="${sfuggi(x.url)}" style="display:inline-block;margin:0 8px 8px 0;padding:10px 18px;border-radius:6px;background:${c};color:#fff;text-decoration:none;font-weight:600">${sfuggi(x.testo)}</a>`).join('')}</p>` : '')
    + (sostegno.length ? `<div style="margin-top:16px;padding:12px 16px;border-left:3px solid ${c};background:#f6f5f1"><strong>Per sostenerci</strong>${sostegno.map(s => `<p style="margin:6px 0">${sfuggi(s)}</p>`).join('')}</div>` : '')
    + (opposizione ? `<p style="color:#6b6a66;font-size:12px;margin-top:24px">Non vuoi più ricevere queste email? <a href="${sfuggi(opposizione)}" style="color:#6b6a66">Clicca qui</a>.</p>` : '');
  return { testo, html: h };
}
export const html = (testo, p, { logo } = {}) => `<div style="font-family:system-ui,sans-serif;line-height:1.5;color:#1f1f1d;max-width:600px">${url(logo) ? `<p><img src="${sfuggi(logo)}" alt="" style="max-height:56px;max-width:200px"></p>` : ''}${sfuggi(testo).split(/\n{2,}/).map(x => `<p>${x.replace(/\n/g, '<br>')}</p>`).join('')}${p?.html || ''}</div>`;
