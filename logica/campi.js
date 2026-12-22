// Campi personalizzati (stile Notion): ogni ente aggiunge le sue proprietà ai donatori, anche voci di privacy.
import { Errore } from './errore.js';
import { valida } from './date.js';

export const TIPI_CAMPO = { testo: 'Testo', numero: 'Numero', data: 'Data', scelta: 'Scelta da elenco', spunta: 'Sì o no' };
export const chiaveDi = nome => String(nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);

// Tiene solo i campi definiti e controlla il tipo di ogni valore.
export function pulisciExtra(campi, valori = {}) {
  const fuori = {};
  for (const c of campi) {
    const v = valori[c.chiave];
    if (v === undefined || v === null || v === '') continue;
    if (c.tipo === 'spunta') fuori[c.chiave] = !!v;
    else if (c.tipo === 'numero') { const n = Number(String(v).replace(',', '.')); if (!Number.isFinite(n)) throw new Errore(`${c.nome}: serve un numero.`); fuori[c.chiave] = n; }
    else if (c.tipo === 'data') { if (!valida(v)) throw new Errore(`${c.nome}: data non valida.`); fuori[c.chiave] = v; }
    else if (c.tipo === 'scelta') { const op = JSON.parse(c.opzioni || '[]'); if (!op.includes(v)) throw new Errore(`${c.nome}: scegli una delle voci.`); fuori[c.chiave] = v; }
    else fuori[c.chiave] = String(v).slice(0, 1000);
  }
  return fuori;
}

export const eta = (nascita, oggi) => {
  if (!valida(nascita || '')) return null;
  const [a, m, g] = nascita.split('-').map(Number), [A, M, G] = oggi.split('-').map(Number);
  return A - a - (M < m || (M === m && G < g) ? 1 : 0);
};
