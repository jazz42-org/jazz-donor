// Prova del blocco E (Cerca donatori) sul server locale, con dati finti: node prove/prospect.mjs
// Non fa ricerche vere sulle fonti: aggiunge un risultato inventato, come se arrivasse da Wikidata.
const B = process.env.BASE || 'http://127.0.0.1:8796', S = 'amici-finti-odv';
let cookie = '', ok = 0, ko = 0;
const prova = (nome, vero, info = '') => { vero ? ok++ : ko++; console.log(`${vero ? 'OK ' : 'NO '} ${nome}${vero ? '' : ' ' + JSON.stringify(info).slice(0, 300)}`); };
const api = async (p, metodo = 'GET', dati) => {
  const r = await fetch(B + '/api' + p, { method: metodo, headers: { cookie, ...(dati !== undefined && { 'content-type': 'application/json' }) }, body: dati !== undefined ? JSON.stringify(dati) : undefined });
  return { s: r.status, d: await r.json().catch(() => ({})) };
};
const r0 = await fetch(B + '/api/auth/entra', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@esempio.it', password: 'una-password-lunga' }) });
cookie = r0.headers.get('set-cookie').split(';')[0];
const n = Date.now();

// Un vicino: lascia i contatti dal modulo, poi diventa volontario di una campagna. Un altro si oppone.
const vicino = (await api(`/org/${S}/donatori`, 'POST', { tipo: 'persona', nome: 'Vito', cognome: 'Vicino', email: `vito.${n}@esempio.it`, fonte_dato: 'modulo', consenso_email: true, consenso_data: '2026-12-01', informativa: '2026-12-01' })).d.id;
const camp = (await api(`/org/${S}/campagne`)).d[0];
await api(`/org/${S}/campagne/${camp.id}/donatori`, 'POST', { donatori: [vicino], stato: 'volontario' });
const lontano = (await api(`/org/${S}/donatori`, 'POST', { tipo: 'persona', nome: 'Ola', cognome: 'Contraria', email: `ola.${n}@esempio.it` })).d.id;
await api(`/org/${S}/donatori/${lontano}`, 'PUT', { tipo: 'persona', nome: 'Ola', cognome: 'Contraria', email: `ola.${n}@esempio.it`, opposto_marketing: true });

const p = await api(`/org/${S}/prospect`);
const v = p.d.vicini?.find(x => x.id === vicino);
prova('il vicino compare con i suoi motivi', v && v.motivi.includes('Ha lasciato i contatti dal sito') && v.motivi.some(m => m.includes('volontario')), v);
prova('chi si è opposto non compare', !p.d.vicini.some(x => x.id === lontano));
prova('chi ha donato non compare', !p.d.vicini.some(x => x.doni > 0));
prova('ordinati per punteggio', p.d.vicini.every((x, i, a) => !i || a[i - 1].punti >= x.punti));

// Fonti aperte: servono test di bilanciamento e fonte accesa.
const prima = (await api(`/org/${S}/fonti`)).d;
const giro = { accese: ['wikidata'], bilanciamento: { interesse: 'Trovare aziende del territorio che possono sostenere il pulmino per gli anziani.', necessita: 'Lo storico interno non contiene aziende nuove: servono nomi pubblici di imprese.', bilanciamento: 'Solo dati pubblici di imprese ed enti, nessun dato sensibile, informativa entro un mese alle persone.', responsabile: 'Presidente finto', data: '2026-12-22' } };
const spenta = await api(`/org/${S}/prospect/aggiungi`, 'POST', { fonte: 'opencorporates', titolo: 'X', tipo: 'azienda' });
await api(`/org/${S}/fonti`, 'PUT', giro);
const spenta2 = await api(`/org/${S}/prospect/aggiungi`, 'POST', { fonte: 'opencorporates', titolo: 'X', tipo: 'azienda' });
prova('fonte spenta: rifiutata', spenta2.s === 403, spenta2);
const a = await api(`/org/${S}/prospect/aggiungi`, 'POST', { fonte: 'wikidata', titolo: `Fondazione Finta ${n}`, descrizione: 'fondazione inventata per la prova', url: 'https://www.wikidata.org/wiki/Q0', tipo: 'azienda' });
prova('risultato aggiunto come possibile donatore', a.s === 200 && a.d.id && a.d.informativa === null, a);
const scheda = await api(`/org/${S}/donatori/${a.d.id}`);
prova('scheda «da ricerca», senza consenso, con fonte e data', scheda.d.fonte_dato === 'ricerca' && !scheda.d.consenso_email && scheda.d.arricchimenti?.[0]?.fonte === 'wikidata', scheda.d);
const doppio = await api(`/org/${S}/prospect/aggiungi`, 'POST', { fonte: 'wikidata', titolo: `Fondazione Finta ${n}`, tipo: 'azienda' });
prova('aggiunto due volte: rifiutato come doppione', doppio.s === 409, doppio);
const pers = await api(`/org/${S}/prospect/aggiungi`, 'POST', { fonte: 'wikidata', titolo: `Mario Finto${n}`, tipo: 'persona' });
prova('una persona: ricorda l\'informativa entro un mese', pers.d.informativa === 'entro un mese', pers);

// Rimette le fonti come prima.
await api(`/org/${S}/fonti`, 'PUT', { accese: prima.accese, bilanciamento: prima.bilanciamento || {} });
console.log(`\n${ok} riuscite, ${ko} fallite${spenta.s === 403 ? '' : ' (nota: le fonti erano già accese prima della prova)'}`);
process.exit(ko ? 1 : 0);
