// Prova dell'inbox sul server locale (npm run dev), con dati finti: node prove/inbox.mjs
// Un messaggio WhatsApp firmato come lo manda Meta, legato al donatore e all'appello; nota interna; inbox collegate tra due enti.
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { cifra } from '../worker/segreti.js';

const B = process.env.BASE || 'http://127.0.0.1:8796', S = 'amici-finti-odv';
const env = { SEGRETO: readFileSync('.dev.vars', 'utf8').match(/SEGRETO=(\S+)/)[1] };
let cookie = '', ok = 0, ko = 0;
const prova = (nome, vero, info = '') => { vero ? ok++ : ko++; console.log(`${vero ? 'OK ' : 'NO '} ${nome}${vero ? '' : ' ' + JSON.stringify(info).slice(0, 300)}`); };
const api = async (p, metodo = 'GET', dati, h = {}) => {
  const r = await fetch(B + '/api' + p, { method: metodo, headers: { cookie, ...(dati !== undefined && { 'content-type': 'application/json' }), ...h }, body: dati !== undefined ? JSON.stringify(dati) : undefined });
  return { s: r.status, d: await r.json().catch(() => ({})) };
};
// Su Windows le virgolette nella riga di comando si rompono: l'SQL passa da un file temporaneo.
const sql = q => { const p = join(tmpdir(), 'jazzdonor-prova.sql'); writeFileSync(p, q); try { return execFileSync('npx', ['wrangler', 'd1', 'execute', 'jazzdonor', '--local', '--file', p], { encoding: 'utf8', shell: true }); } finally { rmSync(p, { force: true }); } };

const r0 = await fetch(B + '/api/auth/entra', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@esempio.it', password: 'una-password-lunga' }) });
cookie = r0.headers.get('set-cookie').split(';')[0];
const org = (await api('/org')).d.find(o => o.slug === S);

// Donatore finto con consenso, e un appello «in prova» a lui (senza Brevo non parte davvero).
const tel = '+39 333 98' + String(Date.now()).slice(-5);
const em = `prova.inbox.${Date.now()}@esempio.it`;
const nuovo = await api(`/org/${S}/donatori`, 'POST', { tipo: 'persona', nome: 'Pina', cognome: 'Finta', email: em, telefono: tel, consenso_email: true, consenso_data: '2026-12-01', informativa: '2026-12-01' });
prova('donatore finto creato', nuovo.s === 200, nuovo);
const did = nuovo.d.id;
const ap = await api(`/org/${S}/email/invia`, 'POST', { tipo: 'appello', donatori: [did], oggetto: 'Aiutaci con il pulmino', testo: 'Gentile {nome}, ...' });
prova('appello mandato (in prova)', ap.s === 200 && ap.d.prova + ap.d.inviata === 1, ap);

// WhatsApp collegato a mano (le chiavi finte non passerebbero il controllo di Meta) e messaggio firmato.
const pub = { nome: 'WhatsApp', numero: '+39 06 000000', webhook: '', verifica: 'v' };
const dati = await cifra(env, { token: 'finto', numero_id: '1', app_segreto: 'segreto-finto', verifica: 'v' }, `org:${org.id}:whatsapp`);
sql(`INSERT OR REPLACE INTO connettori (org_id, tipo, dati, pubblico) VALUES (${org.id}, 'whatsapp', '${dati}', '${JSON.stringify(pub)}')`);
const numero = tel.replace(/\D/g, '');
const corpo = JSON.stringify({ entry: [{ changes: [{ value: { contacts: [{ wa_id: numero, profile: { name: 'Pina' } }], messages: [{ from: numero, id: 'wamid.' + Date.now(), timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: 'Ciao! Per il pulmino posso dare 50 euro a gennaio.' } }] } }] }] });
const firma = createHmac('sha256', 'segreto-finto').update(corpo).digest('hex');
const senza = await fetch(`${B}/api/webhook/whatsapp/${org.id}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': 'sha256=00' }, body: corpo });
prova('webhook con firma sbagliata rifiutato', senza.status === 401);
const w = await fetch(`${B}/api/webhook/whatsapp/${org.id}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': 'sha256=' + firma }, body: corpo });
prova('webhook firmato accettato', w.status === 200, await w.text());

const l = await api(`/org/${S}/posta?canale=whatsapp`);
const f = l.d.fili?.find(x => x.da === numero);
prova('il filo è nella scheda WhatsApp', !!f, l);
prova('riconosciuto il donatore dal telefono', f?.donatore === did && f?.persona === 'Pina Finta', f);
prova("legato all'appello", f?.motivo === 'appello' && f?.in_risposta === 'Aiutaci con il pulmino', f);
prova('filtro «Risponde a: appello» lo trova', (await api(`/org/${S}/posta?motivo=appello`)).d.fili.some(x => x.filo === f?.filo));
prova('filtro «Newsletter» non lo trova', !(await api(`/org/${S}/posta?motivo=newsletter`)).d.fili.some(x => x.filo === f?.filo));
const conta = await api(`/org/${S}/posta/conta`);
prova('Chi contattare vede un donatore che ha scritto', conta.d.donatori >= 1, conta);

const fi = await api(`/org/${S}/posta/filo/${encodeURIComponent(f.filo)}`);
prova('filo aperto con donatore e «risponde a»', fi.d.donatore?.id === did && fi.d.in_risposta?.oggetto === 'Aiutaci con il pulmino', fi);
const nota = await api(`/org/${S}/posta/invia`, 'POST', { filo: f.filo, testo: 'Lo richiamo io a gennaio.', nota: true });
prova('nota interna salvata', nota.s === 200, nota);
const wa = await api(`/org/${S}/posta/invia`, 'POST', { filo: f.filo, testo: 'Grazie Pina!' });
prova('risposta WhatsApp: errore chiaro di Meta con chiavi finte', wa.s === 502 && /WhatsApp/.test(wa.d.errore), wa);
const scheda = await api(`/org/${S}/donatori/${did}`);
prova('la conversazione è nella scheda del donatore', scheda.d.conversazioni?.some(c => c.filo === f.filo), scheda.d.conversazioni);

// Inbox collegate: un secondo ente finto legge e risponde all'inbox del primo con la sua chiave.
const nessuna = await fetch(`${B}/api/v1/posta`);
prova('protocollo senza chiave: 401', nessuna.status === 401);
const k = await api(`/org/${S}/chiavi`, 'POST', { nome: 'Altro ente di prova' });
prova('chiave creata', /^jazz_[0-9a-f]{64}$/.test(k.d.chiave), k);
const v1 = await fetch(`${B}/api/v1/posta`, { headers: { authorization: 'Bearer ' + k.d.chiave } }).then(r => r.json());
prova('protocollo con chiave: elenco', v1.app === 'JazzDonor' && v1.fili.some(x => x.filo === f.filo), v1);
let b = (await api('/org')).d.find(o => o.slug === 'altro-finto-ets');
if (!b) b = (await api('/org', 'POST', { nome: 'Altro Finto ETS', tipo: 'altro' })).d;
const cb = await api(`/org/${b.slug}/collegamenti`, 'POST', { nome: 'Amici Finti', url: B, chiave: k.d.chiave });
prova('collegamento creato e provato', cb.s === 200, cb);
const chiaveSbagliata = await api(`/org/${b.slug}/collegamenti`, 'POST', { nome: 'X', url: B, chiave: 'jazz_' + '0'.repeat(64) });
prova('collegamento con chiave sbagliata rifiutato', chiaveSbagliata.s === 502, chiaveSbagliata);
const rete = await api(`/org/${b.slug}/posta?canale=rete`);
const fr = rete.d.fili?.find(x => x.filo.endsWith(f.filo));
prova("l'altro ente vede il filo, con il nome dell'app", !!fr && fr.app === 'JazzDonor', rete);
const fra = await api(`/org/${b.slug}/posta/filo/${encodeURIComponent(fr.filo)}`);
prova("l'altro ente apre il filo", fra.d.messaggi?.length >= 2, fra);
const rn = await api(`/org/${b.slug}/posta/invia`, 'POST', { filo: fr.filo, testo: 'Visto anche da qui.', nota: true });
prova("l'altro ente risponde con una nota", rn.s === 200, rn);
const dopo = await api(`/org/${S}/posta/filo/${encodeURIComponent(f.filo)}`);
prova('la nota arriva nel primo ente con chi l\'ha scritta', dopo.d.messaggi.some(m => m.testo === 'Visto anche da qui.' && /da JazzDonor/.test(m.autore)), dopo.d.messaggi.at(-1));

// Pulizia: via i dati finti di questa prova.
for (const c of (await api(`/org/${b.slug}/collegamenti`)).d) await api(`/org/${b.slug}/collegamenti/${c.id}`, 'DELETE');
for (const c of (await api(`/org/${S}/chiavi`)).d) if (c.nome === 'Altro ente di prova') await api(`/org/${S}/chiavi/${c.id}`, 'DELETE');
sql(`DELETE FROM connettori WHERE org_id = ${org.id} AND tipo = 'whatsapp'`);
// Niente doppioni nei dati finti: via la conversazione, l'appello e Pina di questa prova.
sql(`DELETE FROM messaggi WHERE org_id = ${org.id} AND (donatore_id = ${did} OR filo = '${f.filo}'); DELETE FROM email WHERE org_id = ${org.id} AND donatore_id = ${did}`);
prova('pulizia: donatore finto tolto', (await api(`/org/${S}/donatori/${did}`, 'DELETE')).s === 200);
console.log(`\n${ok} riuscite, ${ko} fallite`);
process.exit(ko ? 1 : 0);
