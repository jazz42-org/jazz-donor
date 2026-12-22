// Calendario in formato iCalendar (RFC 5545): Google Calendar, Outlook e Apple lo leggono da un link, senza account collegati.
const sfuggi = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// Righe lunghe piegate a 74 caratteri, continuazione con uno spazio (non si spezzano le coppie surrogate).
const piega = r => { const c = [...r], out = []; for (let i = 0; i < c.length; i += 73) out.push((i ? ' ' : '') + c.slice(i, i + 73).join('')); return out.join('\r\n'); };
const giorno = d => d.replace(/-/g, '');
const dopo = d => new Date(Date.parse(d + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10).replace(/-/g, '');

// eventi: { uid, data: 'YYYY-MM-DD', ora?: 'HH:MM', minuti?: 30, titolo, descrizione?, url? }
export function ics(nome, eventi, adesso = new Date()) {
  const stamp = adesso.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const r = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Jazz42//JazzDonor//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${sfuggi(nome)}`, 'X-WR-TIMEZONE:Europe/Rome'];
  for (const e of eventi) {
    r.push('BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${stamp}`);
    if (e.ora) {
      const [h, m] = e.ora.split(':').map(Number), fine = h * 60 + m + (e.minuti || 30);
      r.push(`DTSTART;TZID=Europe/Rome:${giorno(e.data)}T${e.ora.replace(':', '')}00`, `DTEND;TZID=Europe/Rome:${giorno(e.data)}T${String(Math.min(23, Math.floor(fine / 60))).padStart(2, '0')}${String(fine >= 24 * 60 ? 59 : fine % 60).padStart(2, '0')}00`);
    } else r.push(`DTSTART;VALUE=DATE:${giorno(e.data)}`, `DTEND;VALUE=DATE:${dopo(e.data)}`);
    r.push(`SUMMARY:${sfuggi(e.titolo)}`);
    if (e.descrizione) r.push(`DESCRIPTION:${sfuggi(e.descrizione)}`);
    if (e.url) r.push(`URL:${e.url}`);
    r.push('END:VEVENT');
  }
  r.push('END:VCALENDAR');
  return r.map(piega).join('\r\n') + '\r\n';
}
