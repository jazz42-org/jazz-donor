// Collegamento alla rubrica comune di JazzAsso: JazzDonor la legge e basta (GET /api/v1/rubrica, chiave per app).
// Senza JazzAsso, JazzDonor usa i suoi donatori: il collegamento è facoltativo.
import { Errore } from './errore.js';

export const VERSIONI_NOTE = [1];

export function leggiRubrica(r) {
  if (!r || typeof r !== 'object' || !Array.isArray(r.persone)) throw new Errore('Risposta della rubrica non valida.', 502);
  if (!VERSIONI_NOTE.includes(r.versione)) throw new Errore(`La rubrica di JazzAsso ha la versione ${r.versione}, JazzDonor conosce la ${VERSIONI_NOTE.join(', ')}: aggiorna JazzDonor.`, 502);
  return r.persone.filter(p => Number.isInteger(p.id)).map(p => ({
    id: p.id, nome: String(p.nome || ''), cognome: String(p.cognome || ''), email: p.email ? String(p.email).toLowerCase() : null, telefono: p.telefono || null,
    // Il consenso alle email di raccolta fondi vale solo se JazzAsso lo manda (richiesta dell'accordo); la newsletter non basta.
    consenso_raccolta: p.consensi?.raccolta_fondi === true ? true : null, aggiornata: p.aggiornata || null,
  }));
}

// Cosa cambia: chi è collegato si aggiorna (la rubrica vince su nome, email e telefono), chi ha la stessa email si propone da collegare,
// chi è sparito dalla rubrica si scollega senza toccare donazioni e ricevute.
export function confronta(donatori, persone) {
  const perId = new Map(persone.map(p => [p.id, p])), perEmail = new Map(persone.filter(p => p.email).map(p => [p.email, p]));
  const collegati = new Set(donatori.filter(d => d.persona_rubrica_id).map(d => d.persona_rubrica_id));
  const aggiorna = [], proposte = [], spariti = [];
  for (const d of donatori) {
    if (d.persona_rubrica_id) {
      const p = perId.get(d.persona_rubrica_id);
      if (!p) { spariti.push(d.id); continue; }
      const nuovo = { nome: p.nome, cognome: p.cognome, email: p.email, telefono: p.telefono, ...(p.consenso_raccolta != null && { consenso_email: p.consenso_raccolta ? 1 : 0 }) };
      if (Object.entries(nuovo).some(([k, v]) => (d[k] ?? null) !== v)) aggiorna.push({ id: d.id, ...nuovo });
    } else if (d.tipo !== 'azienda' && d.email && perEmail.has(d.email.toLowerCase()) && !collegati.has(perEmail.get(d.email.toLowerCase()).id)) {
      proposte.push({ donatore_id: d.id, persona: perEmail.get(d.email.toLowerCase()) });
    }
  }
  const nuove = persone.filter(p => !collegati.has(p.id) && !proposte.some(x => x.persona.id === p.id));
  return { aggiorna, proposte, spariti, nuove };
}
