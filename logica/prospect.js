// Cerca donatori: chi è già vicino all'ente ma non ha mai donato, con i motivi e un punteggio per l'ordine.
// Solo dati interni (moduli, campagne, messaggi): niente fonti esterne, niente stime di patrimonio.
const STATI = { aderisce: 'aderisce', volontario: 'fa il volontario', contattato: 'già contattato', da_contattare: 'da contattare' };

// p: { fonte_dato, consenso_email, campagne: [{ nome, stato }], messaggi, in_agenda } -> { motivi: [testo], punti }
export function motiviProspect(p) {
  const motivi = [];
  let punti = 0;
  for (const c of p.campagne || []) {
    if (c.stato === 'no') continue;
    motivi.push(`Campagna ${c.nome}: ${STATI[c.stato] || c.stato}`);
    punti += c.stato === 'volontario' || c.stato === 'aderisce' ? 3 : 1;
  }
  if (p.messaggi > 0) { motivi.push(p.messaggi === 1 ? 'Ti ha scritto' : `Ti ha scritto ${p.messaggi} volte`); punti += 2; }
  if (p.fonte_dato === 'modulo') { motivi.push('Ha lasciato i contatti dal sito'); punti += 2; }
  if (p.fonte_dato === 'evento') { motivi.push('Conosciuto a un evento'); punti += 1; }
  if (p.fonte_dato === 'rubrica') { motivi.push('È nella rubrica di JazzAsso'); punti += 1; }
  if (p.fonte_dato === 'ricerca') motivi.push('Trovato con una ricerca su fonti aperte');
  if (p.consenso_email) { motivi.push('Può ricevere appelli'); punti += 1; }
  if (p.in_agenda) motivi.push('Già in agenda');
  return { motivi, punti };
}

// Un risultato di una fonte aperta diventa la scheda di un possibile donatore. Persona: nome e cognome dal titolo («Nome Cognome»).
export function daRisultato({ titolo, tipo }) {
  const t = String(titolo || '').trim().slice(0, 200);
  if (tipo === 'azienda') return { tipo: 'azienda', ragione_sociale: t };
  const [nome, ...resto] = t.split(/\s+/);
  return { tipo: 'persona', nome: nome || '', cognome: resto.join(' ') };
}
