// Controllo del codice fiscale: 16 caratteri per le persone (anche omocodici), 11 cifre per enti e società.
const DISPARI = { 0: 1, 1: 0, 2: 5, 3: 7, 4: 9, 5: 13, 6: 15, 7: 17, 8: 19, 9: 21, A: 1, B: 0, C: 5, D: 7, E: 9, F: 13, G: 15, H: 17, I: 19, J: 21, K: 2, L: 4, M: 18, N: 20, O: 11, P: 3, Q: 6, R: 8, S: 12, T: 14, U: 16, V: 10, W: 22, X: 25, Y: 24, Z: 23 };
const pari = c => /\d/.test(c) ? +c : c.charCodeAt(0) - 65;
export const normaCf = s => String(s || '').replace(/\s/g, '').toUpperCase();

export function cfPersonaValido(cf) {
  cf = normaCf(cf);
  if (!/^[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/.test(cf)) return false;
  let s = 0;
  for (let i = 0; i < 15; i++) s += i % 2 === 0 ? DISPARI[cf[i]] : pari(cf[i]);
  return String.fromCharCode(65 + (s % 26)) === cf[15];
}

export function cfNumericoValido(cf) {
  cf = normaCf(cf);
  if (!/^\d{11}$/.test(cf)) return false;
  let s = 0;
  for (let i = 0; i < 10; i++) { let x = +cf[i]; if (i % 2) { x *= 2; if (x > 9) x -= 9; } s += x; }
  return (10 - (s % 10)) % 10 === +cf[10];
}
export const cfValido = cf => cfPersonaValido(cf) || cfNumericoValido(cf);
