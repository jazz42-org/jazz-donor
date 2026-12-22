// Doppioni tra donatori: stesso codice fiscale, email, telefono o nome. E come si uniscono due schede in una.
import { Errore } from './errore.js';

const norma = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const cifre = s => { const c = String(s || '').replace(/\D/g, '').replace(/^0039|^39(?=3\d{9}$)/, ''); return c.length >= 6 ? c : ''; };
const nomeDi = d => d.tipo === 'azienda' ? norma(d.ragione_sociale) : norma(`${d.nome}${d.cognome}`) && [norma(d.nome), norma(d.cognome)].sort().join('|');

// Per ogni possibile doppione, il motivo. Il nome da solo è un indizio, gli altri sono quasi certi.
export function simili(d, esistenti) {
  const fuori = [];
  for (const e of esistenti) {
    if (e.id === d.id) continue;
    const perche = [];
    if (d.codice_fiscale && e.codice_fiscale && d.codice_fiscale.toUpperCase() === e.codice_fiscale.toUpperCase()) perche.push('stesso codice fiscale');
    if (d.email && e.email && d.email.trim().toLowerCase() === e.email.trim().toLowerCase()) perche.push('stessa email');
    const tel = [cifre(d.telefono), cifre(d.telefono_casa)].filter(Boolean);
    if (tel.length && [cifre(e.telefono), cifre(e.telefono_casa)].some(t => t && tel.includes(t))) perche.push('stesso telefono');
    if (nomeDi(d) && nomeDi(d) === nomeDi(e)) perche.push('stesso nome');
    if (perche.length) fuori.push({ id: e.id, perche });
  }
  return fuori;
}

const CAMPI = ['nome', 'cognome', 'ragione_sociale', 'codice_fiscale', 'email', 'telefono', 'telefono_casa', 'data_nascita', 'indirizzo', 'citta', 'nazione', 'motivazione', 'informativa', 'consenso_data', 'persona_rubrica_id'];

// Quello che la scheda che resta prende dall'altra: i campi vuoti, le note in coda, i campi personalizzati mancanti.
// Opposizioni: basta che una delle due schede si sia opposta. Il consenso resta solo se c'era in tutte e due o in quella più completa.
export function unione(tieni, togli) {
  if (tieni.id === togli.id) throw new Errore('Scegli due schede diverse.');
  if (tieni.tipo !== togli.tipo) throw new Errore('Una persona e un\'azienda non si uniscono.');
  if (tieni.codice_fiscale && togli.codice_fiscale && tieni.codice_fiscale.toUpperCase() !== togli.codice_fiscale.toUpperCase())
    throw new Errore('Hanno due codici fiscali diversi: sono due persone, non si uniscono.', 409);
  if (tieni.persona_rubrica_id && togli.persona_rubrica_id && tieni.persona_rubrica_id !== togli.persona_rubrica_id)
    throw new Errore('Sono due persone diverse nella rubrica di JazzAsso.', 409);
  const v = {};
  for (const k of CAMPI) if ((tieni[k] == null || tieni[k] === '') && togli[k] != null && togli[k] !== '') v[k] = togli[k];
  if (togli.note && togli.note !== tieni.note) v.note = [tieni.note, togli.note].filter(Boolean).join('\n');
  v.extra = JSON.stringify({ ...JSON.parse(togli.extra || '{}'), ...JSON.parse(tieni.extra || '{}') });
  v.opposto_marketing = tieni.opposto_marketing || togli.opposto_marketing ? 1 : 0;
  v.opposto_ade = tieni.opposto_ade || togli.opposto_ade ? 1 : 0;
  v.consenso_email = !v.opposto_marketing && (tieni.consenso_email || (!tieni.email && togli.consenso_email)) ? 1 : 0;
  return v;
}
