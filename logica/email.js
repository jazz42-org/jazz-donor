// Chi può ricevere quale email. Ricevute e ringraziamenti: servono a gestire la donazione (art. 6.1.b GDPR).
// Appelli e newsletter: solo con il consenso (art. 130 Codice privacy) e mai a chi si è opposto (art. 21 GDPR).
import { formatoEuro } from './importi.js';
import { nomeDonatore } from './ricevute.js';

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
export const html = (testo, piede) => `<div style="font-family:system-ui,sans-serif;line-height:1.5;color:#1f1f1d;max-width:600px">${sfuggi(testo).split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('')}${piede ? `<p style="color:#6b6a66;font-size:13px">${piede}</p>` : ''}</div>`;
