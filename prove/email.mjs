// Prova del blocco C (email marketing) sul server locale, con dati finti: node prove/email.mjs
// Modelli in due lingue, campagna con pagina web, esclusioni, sollecito, invio da un account non collegato, sequenza automatica.
const B = process.env.BASE || 'http://127.0.0.1:8796', S = 'amici-finti-odv';
let cookie = '', ok = 0, ko = 0;
const prova = (nome, vero, info = '') => { vero ? ok++ : ko++; console.log(`${vero ? 'OK ' : 'NO '} ${nome}${vero ? '' : ' ' + JSON.stringify(info).slice(0, 300)}`); };
const api = async (p, metodo = 'GET', dati) => {
  const r = await fetch(B + '/api' + p, { method: metodo, headers: { cookie, ...(dati !== undefined && { 'content-type': 'application/json' }) }, body: dati !== undefined ? JSON.stringify(dati) : undefined });
  return { s: r.status, d: await r.json().catch(() => ({})) };
};
const r0 = await fetch(B + '/api/auth/entra', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@esempio.it', password: 'una-password-lunga' }) });
cookie = r0.headers.get('set-cookie').split(';')[0];
const n = Date.now(), dona = { consenso_email: true, consenso_data: '2026-12-01', informativa: '2026-12-01' };

// Campagna con pagina web, e una senza.
const camp = await api(`/org/${S}/campagne`, 'POST', { nome: `Pulmino ${n}`, tipo: 'altro', pagina: true, descrizione: 'Un pulmino per portare gli anziani alle visite.', obiettivo: '5000' });
prova('campagna con pagina creata', camp.s === 200, camp);
const cid = camp.d.id ?? (await api(`/org/${S}/campagne`)).d.find(c => c.nome === `Pulmino ${n}`).id;
const pag = await api(`/pubblico/${S}/campagna/${cid}`);
prova('pagina pubblica: si vede, senza nomi dei donatori', pag.s === 200 && pag.d.campagna.nome === `Pulmino ${n}` && !JSON.stringify(pag.d).includes('cognome'), pag);
const senza = await api(`/org/${S}/campagne`, 'POST', { nome: `Senza pagina ${n}`, tipo: 'altro' });
const cid2 = senza.d.id ?? (await api(`/org/${S}/campagne`)).d.find(c => c.nome === `Senza pagina ${n}`).id;
prova('campagna senza pagina: 404', (await api(`/pubblico/${S}/campagna/${cid2}`)).s === 404);

// Tre donatori finti: italiano, inglese, uno che si è opposto.
const it = (await api(`/org/${S}/donatori`, 'POST', { tipo: 'persona', nome: 'Lia', cognome: 'Finta', email: `lia.${n}@esempio.it`, lingua: 'it', ...dona })).d.id;
const en = (await api(`/org/${S}/donatori`, 'POST', { tipo: 'persona', nome: 'John', cognome: 'Fake', email: `john.${n}@esempio.it`, lingua: 'en', ...dona })).d.id;
const no = (await api(`/org/${S}/donatori`, 'POST', { tipo: 'persona', nome: 'Ugo', cognome: 'Contrario', email: `ugo.${n}@esempio.it`, ...dona })).d.id;
await api(`/org/${S}/donatori/${no}`, 'PUT', { tipo: 'persona', nome: 'Ugo', cognome: 'Contrario', email: `ugo.${n}@esempio.it`, opposto_marketing: true });
prova('tre donatori finti', it && en && no);

// Modello in due lingue.
const nome = `Benvenuto ${n}`;
await api(`/org/${S}/email-modelli`, 'POST', { nome, lingua: 'it', tipo: 'appello', oggetto: 'Ciao {nome}', testo: 'Ciao **{nome}**, aiutaci con {campagna}: {link_campagna}' });
const m2 = await api(`/org/${S}/email-modelli`, 'POST', { nome, lingua: 'en', tipo: 'appello', oggetto: 'Hi {nome}', testo: 'Hi {nome}, help us with {campagna}: {link_campagna}' });
prova('modello in italiano e inglese', m2.d.filter?.(x => x.nome === nome).length === 2, m2);
const doppio = await api(`/org/${S}/email-modelli`, 'POST', { nome, lingua: 'it', tipo: 'appello', oggetto: 'Ciao {nome}!', testo: 'Ciao **{nome}**, aiutaci con {campagna}: {link_campagna}' });
prova('stesso nome e lingua: aggiorna, non duplica', doppio.d.filter(x => x.nome === nome).length === 2);

const corpo = { tipo: 'appello', modello: nome, oggetto: 'Ciao {nome}!', testo: 'Ciao **{nome}**, aiutaci con {campagna}: {link_campagna}', campagna_id: cid, donatori: [it, en, no] };
const ant = await api(`/org/${S}/email/anteprima`, 'POST', corpo);
prova("anteprima: 2 ricevono, l'opposto escluso", ant.d.riceve?.length === 2 && ant.d.esclusi?.length === 1, ant.d);
prova('anteprima: una in italiano, una in inglese', ant.d.lingue?.it === 1 && ant.d.lingue?.en === 1, ant.d.lingue);
prova('anteprima: grassetto e link della campagna nell\'HTML', /<strong>Lia<\/strong>/.test(ant.d.html) && ant.d.html.includes(`/c/${S}/${cid}`), ant.d.html?.slice(0, 300));
const inv = await api(`/org/${S}/email/invia`, 'POST', corpo);
prova('invio: 2 in prova (senza Brevo), 1 escluso', inv.d.prova + inv.d.inviata === 2 && inv.d.esclusi === 1, inv);
const arch = (await api(`/org/${S}/email`)).d;
prova("l'inglese ha ricevuto la versione inglese", arch.archivio.some(e => e.destinatario === `john.${n}@esempio.it` && e.oggetto === 'Hi John'), arch.archivio.slice(0, 3));
prova('negli invii, raggruppati, con la campagna', arch.invii.some(x => x.oggetto === 'Ciao Lia!' && x.campagna === `Pulmino ${n}`), arch.invii.slice(0, 3));
const sol = await api(`/org/${S}/email/anteprima`, 'POST', { tipo: 'sollecito', donatori: [it, no] });
prova("sollecito: chi si è opposto non lo riceve", sol.d.riceve?.length === 1 && sol.d.esclusi?.length === 1, sol.d);
const via = await api(`/org/${S}/email/invia`, 'POST', { ...corpo, via: 'gmail:nessuno@esempio.it' });
prova('invio da un Gmail non collegato: rifiutato', via.s === 400, via);

// Limite per invio sul piano gratuito di Cloudflare (50 sottorichieste): 10 da Brevo, 5 da Gmail o Outlook. Il rifiuto arriva prima di mandare.
prova('anteprima: massimo 10 da Brevo sul piano gratuito', ant.d.massimo === 10 && ant.d.gratuito === true, ant.d.massimo);
prova('anteprima: massimo 5 da Gmail', (await api(`/org/${S}/email/anteprima`, 'POST', { ...corpo, via: 'gmail:x@esempio.it' })).d.massimo === 5);
const conConsenso = (await api(`/org/${S}/donatori`)).d.filter(d => d.email && d.consenso_email && !d.opposto_marketing).map(d => d.id);
const troppi = await api(`/org/${S}/email/invia`, 'POST', { ...corpo, donatori: conConsenso.slice(0, 11) });
prova('11 email in un invio: rifiutato, niente mandato', conConsenso.length < 11 || (troppi.s === 400 && /Cloudflare/.test(troppi.d.errore)), troppi);

// Sequenza automatica per i donatori nuovi.
const male = await api(`/org/${S}/sequenze`, 'POST', { nome: 'Rotta', quando: 'manuale', passi: [{ giorni: 0, modello: 'Non esiste' }] });
prova('sequenza con modello inesistente: rifiutata', male.s === 400, male);
await api(`/org/${S}/sequenze`, 'POST', { nome: `Accoglienza ${n}`, quando: 'nuovo_donatore', passi: [{ giorni: 0, modello: nome }, { giorni: 7, modello: nome }] });
const seq = (await api(`/org/${S}/sequenze`)).d.sequenze.find(s => s.nome === `Accoglienza ${n}`);
prova('sequenza creata con 2 passi', seq?.passi.length === 2, seq);
const nuovo = (await api(`/org/${S}/donatori`, 'POST', { tipo: 'persona', nome: 'Nina', cognome: 'Nuova', email: `nina.${n}@esempio.it`, ...dona })).d.id;
const dopo = (await api(`/org/${S}/sequenze`)).d.sequenze.find(s => s.id === seq.id);
prova('il donatore nuovo entra da solo nella sequenza', dopo.iscritti === 1, dopo);
const e1 = await api(`/org/${S}/sequenze/esegui`, 'POST', {});
prova('passo di oggi mandato', e1.d.mandate >= 1, e1);
const e2 = await api(`/org/${S}/sequenze/esegui`, 'POST', {});
prova('ripetuto: niente doppioni (il prossimo passo è tra 7 giorni)', e2.d.mandate === 0, e2);
prova("l'email della sequenza è nell'archivio", (await api(`/org/${S}/email`)).d.archivio.some(e => e.destinatario === `nina.${n}@esempio.it`));

// Pulizia: la sequenza di prova no, sennò iscrive i prossimi donatori. Donatori, modelli e campagne finte restano da guardare in Chrome.
await api(`/org/${S}/sequenze/${seq.id}`, 'DELETE');
console.log(`\n${ok} riuscite, ${ko} fallite`);
process.exit(ko ? 1 : 0);
