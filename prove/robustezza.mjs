// Prova di robustezza sul server locale, con dati finti: node prove/robustezza.mjs
// Elenchi lunghi di donatori (D1 accetta 100 parametri per query), richieste storte che devono dare 400 e non 500,
// sequenze che non mandano due volte la stessa email, pagina pubblica in cache. Alla fine cancella quello che ha creato.
const B = process.env.BASE || 'http://127.0.0.1:8796', S = 'amici-finti-odv';
let cookie = '', ok = 0, ko = 0;
const prova = (nome, vero, info = '') => { vero ? ok++ : ko++; console.log(`${vero ? 'OK ' : 'NO '} ${nome}${vero ? '' : ' ' + JSON.stringify(info).slice(0, 300)}`); };
const api = async (p, metodo = 'GET', dati) => {
  const r = await fetch(B + '/api' + p, { method: metodo, headers: { cookie, ...(dati !== undefined && { 'content-type': 'application/json' }) }, body: dati !== undefined ? JSON.stringify(dati) : undefined });
  return { s: r.status, d: await r.json().catch(() => ({})), h: r.headers };
};
const r0 = await fetch(B + '/api/auth/entra', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@esempio.it', password: 'una-password-lunga' }) });
cookie = r0.headers.get('set-cookie').split(';')[0];
const n = Date.now(), creati = [];

// Elenchi lunghi: 150 id in una richiesta (quelli che non esistono si ignorano).
const tanti = Array.from({ length: 150 }, (_, i) => i + 1);
const ant = await api(`/org/${S}/email/anteprima`, 'POST', { tipo: 'appello', oggetto: 'Prova', testo: 'Ciao {nome}', donatori: tanti });
prova('anteprima con 150 donatori: nessun errore del server', ant.s === 200 && typeof ant.d.massimo === 'number', ant);
// Tetto giornaliero di Brevo (300 per installazione): l'anteprima dice quante ne restano oggi; da Gmail non vale.
prova('anteprima: email rimaste oggi con Brevo', ant.d.al_giorno === 300 && Number.isInteger(ant.d.oggi) && ant.d.oggi >= 0 && ant.d.oggi <= 300, [ant.d.oggi, ant.d.al_giorno]);
prova('anteprima da Gmail: nessun tetto Brevo', (await api(`/org/${S}/email/anteprima`, 'POST', { tipo: 'appello', oggetto: 'Prova', testo: 'Ciao', donatori: [1], via: 'gmail:x@esempio.it' })).d.oggi === null);
const camp = await api(`/org/${S}/campagne`, 'POST', { nome: `Robustezza ${n}`, tipo: 'altro' });
const cid = camp.d.id ?? (await api(`/org/${S}/campagne`)).d.find(c => c.nome === `Robustezza ${n}`).id;
const col = await api(`/org/${S}/campagne/${cid}/donatori`, 'POST', { donatori: tanti });
prova('150 donatori collegati a una campagna: nessun errore del server', col.s === 200, col);

// Richieste storte: 400 con un messaggio, mai 500.
prova('donatori come testo invece di elenco: 400', (await api(`/org/${S}/email/anteprima`, 'POST', { tipo: 'appello', donatori: 'tutti' })).s === 400);
prova('ringraziamento a tante persone senza donazione: 400', (await api(`/org/${S}/email/anteprima`, 'POST', { tipo: 'ringraziamento', donatori: [1, 2] })).s === 400);
prova('indirizzo con caratteri rotti (%E0): 400', (await api(`/org/${S}/posta/filo/%E0/archivia`, 'POST', {})).s === 400);

// Sequenze: il pulsante premuto due volte insieme manda il passo una volta sola.
const d = (await api(`/org/${S}/donatori`, 'POST', { tipo: 'persona', nome: 'Rita', cognome: 'Robusta', email: `rita.${n}@esempio.it`, consenso_email: true, consenso_data: '2026-12-01', informativa: '2026-12-01' })).d.id;
creati.push(d);
const nome = `Robusto ${n}`;
await api(`/org/${S}/email-modelli`, 'POST', { nome, lingua: 'it', tipo: 'appello', oggetto: `Robusto ${n}`, testo: 'Ciao {nome}' });
await api(`/org/${S}/sequenze`, 'POST', { nome: `Doppio ${n}`, quando: 'manuale', passi: [{ giorni: 0, modello: nome }] });
const seq = (await api(`/org/${S}/sequenze`)).d.sequenze.find(s => s.nome === `Doppio ${n}`);
await api(`/org/${S}/sequenze/${seq.id}/iscrivi`, 'POST', { donatori: [d] });
await Promise.all([api(`/org/${S}/sequenze/esegui`, 'POST', {}), api(`/org/${S}/sequenze/esegui`, 'POST', {})]);
const arrivate = (await api(`/org/${S}/email`)).d.archivio.filter(e => e.destinatario === `rita.${n}@esempio.it`).length;
prova('sequenza eseguita due volte insieme: una sola email', arrivate === 1, arrivate);
prova('iscrivere con un elenco storto: nessun errore del server', (await api(`/org/${S}/sequenze/${seq.id}/iscrivi`, 'POST', { donatori: 'x' })).s === 200);

// Pagina pubblica della campagna: in cache per 5 minuti (meno letture del database).
await api(`/org/${S}/campagne/${cid}`, 'PUT', { nome: `Robustezza ${n}`, tipo: 'altro', pagina: true });
const pub = await api(`/pubblico/${S}/campagna/${cid}`);
prova('pagina pubblica in cache 5 minuti', pub.s === 200 && /max-age=300/.test(pub.h.get('cache-control') || ''), pub.h.get('cache-control'));

// Pulizia: sequenza, modello, campagna, donatore.
await api(`/org/${S}/sequenze/${seq.id}`, 'DELETE');
const mid = (await api(`/org/${S}/email-modelli`)).d.find(m => m.nome === nome)?.id;
if (mid) await api(`/org/${S}/email-modelli/${mid}`, 'DELETE');
await api(`/org/${S}/campagne/${cid}`, 'DELETE');
for (const x of creati) await api(`/org/${S}/donatori/${x}`, 'DELETE');

console.log(`\n${ok} riuscite, ${ko} fallite`);
process.exit(ko ? 1 : 0);
