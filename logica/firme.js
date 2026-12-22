// Chi firma cosa: per ogni uso (ricevute, documenti, email) il primo firmatario incaricato con la delega in corso;
// se nessuno è incaricato, il legale rappresentante.
import { Errore } from './errore.js';

export const USI = { ricevute: 'firma_ricevute', documenti: 'firma_documenti', email: 'firma_email' };
export const inCorso = (f, oggi) => f.tipo === 'legale' || ((!f.delega_dal || f.delega_dal <= oggi) && (!f.delega_al || f.delega_al >= oggi));

export function firmatarioPer(firmatari, uso, oggi) {
  const validi = firmatari.filter(f => inCorso(f, oggi));
  return validi.find(f => f[USI[uso]]) || validi.find(f => f.tipo === 'legale') || null;
}

// IBAN: lunghezza per paese (i più comuni) e controllo mod 97 (ISO 13616).
const LUNGHEZZE = { IT: 27, SM: 27, VA: 22, DE: 22, FR: 27, ES: 24, CH: 21, AT: 20, BE: 16, NL: 18, LU: 20, PT: 25, IE: 22, GB: 22 };
export function normaIban(v) {
  const s = String(v || '').replace(/\s+/g, '').toUpperCase();
  if (!s) return null;
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s) || (LUNGHEZZE[s.slice(0, 2)] && s.length !== LUNGHEZZE[s.slice(0, 2)])) throw new Errore('IBAN non valido: controlla le cifre.');
  const numeri = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, c => c.charCodeAt(0) - 55);
  let resto = 0; for (const c of numeri) resto = (resto * 10 + +c) % 97;
  if (resto !== 1) throw new Errore('IBAN non valido: controlla le cifre.');
  return s;
}
export const ibanLeggibile = s => s ? s.replace(/(.{4})/g, '$1 ').trim() : '';
