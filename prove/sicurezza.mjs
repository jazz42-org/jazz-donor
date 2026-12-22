// Prove delle correzioni di sicurezza sul server locale, con dati finti: node prove/sicurezza.mjs
// Il modulo del sito non dà il consenso e non rimanda verso siti di altri; i webhook senza firma giusta sono rifiutati.
import { execFileSync } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// SQL da file: su Windows (shell) le virgolette della riga di comando si perdono.
const sql = q => { const p = join(tmpdir(), 'jazzdonor-sicurezza.sql'); writeFileSync(p, q); try { return execFileSync('npx', ['wrangler', 'd1', 'execute', 'jazzdonor', '--local', '--json', '--file', p], { encoding: 'utf8', shell: process.platform === 'win32' }); } finally { rmSync(p, { force: true }); } };
const B = process.env.BASE || 'http://127.0.0.1:8796', S = 'amici-finti-odv';
let cookie = '', ok = 0, ko = 0;
const prova = (nome, vero, info = '') => { vero ? ok++ : ko++; console.log(`${vero ? 'OK ' : 'NO '} ${nome}${vero ? '' : ' ' + JSON.stringify(info).slice(0, 300)}`); };
const api = async (p, metodo = 'GET', dati) => {
  const r = await fetch(B + '/api' + p, { method: metodo, headers: { cookie, ...(dati !== undefined && { 'content-type': 'application/json' }) }, body: dati !== undefined ? JSON.stringify(dati) : undefined });
  return { s: r.status, d: await r.json().catch(() => ({})) };
};
const r0 = await fetch(B + '/api/auth/entra', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@esempio.it', password: 'una-password-lunga' }) });
cookie = r0.headers.get('set-cookie').split(';')[0];

let link = (await api(`/org/${S}/connessioni`)).d.modulo;
if (!link) { await api(`/org/${S}/connessioni/modulo`, 'POST', {}); link = (await api(`/org/${S}/connessioni`)).d.modulo; }
const modulo = campi => fetch(link, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(campi) });
const em = `sicurezza.${Date.now()}@esempio.it`;

const r1 = await modulo({ nome: 'Tea', cognome: 'Finta', email: em, consenso: 'si' });
prova('modulo accettato', r1.status === 200, r1.status);
const d = (await api(`/org/${S}/donatori?q=${encodeURIComponent(em)}`)).d;
const tea = (Array.isArray(d) ? d : d.donatori || []).find(x => x.email === em);
const scheda = tea && (await api(`/org/${S}/donatori/${tea.id}`)).d;
const don = scheda?.donatore || scheda;
prova('il modulo non dà il consenso alle email', don && !don.consenso_email, don);
prova('nella nota: consenso da confermare', /consenso da confermare/.test(don?.note || ''), don?.note);

const fuori = await modulo({ email: em, ritorno: 'https://sito-di-altri.example/grazie' });
prova('nessun rimando verso un sito di altri', fuori.status === 200 && !fuori.headers.get('location'), fuori.status);
const dentro = await modulo({ email: em, ritorno: `${B}/c/${S}/1?grazie` });
prova('rimando verso questa app permesso', dentro.status === 303 && dentro.headers.get('location')?.startsWith(B), dentro.status);

const tg = await fetch(`${B}/api/webhook/telegram/1`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': 'sbagliato' }, body: '{}' });
prova('webhook Telegram con segreto sbagliato rifiutato', tg.status === 401, tg.status);
const wa = await fetch(`${B}/api/webhook/whatsapp/1`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': 'sha256=00' }, body: '{}' });
prova('webhook WhatsApp con firma sbagliata rifiutato', wa.status === 401, wa.status);

// La chiave della rubrica di JazzAsso si salva cifrata (v1.…), non in chiaro. Indirizzo e chiave finti.
const chiave = 'jazz_' + 'ab'.repeat(32);
const ru = await api(`/org/${S}/rubrica`, 'PUT', { url: 'http://127.0.0.1:8790', chiave });
prova('rubrica collegata (in locale anche http)', ru.s === 200, ru);
const riga = sql("SELECT rubrica_chiave AS c FROM organizzazioni WHERE slug = 'amici-finti-odv'");
const salvata = JSON.parse(riga)[0].results[0].c || '';
prova('chiave della rubrica cifrata nel database', salvata.startsWith('v1.') && !salvata.includes(chiave), salvata.slice(0, 12));
const cambio = await api(`/org/${S}/rubrica`, 'PUT', { url: 'http://localhost:8791' });
prova('cambiato indirizzo: la chiave vecchia non vale', cambio.s === 400, cambio);
await api(`/org/${S}/rubrica`, 'PUT', { scollega: true });

if (tea) prova('pulizia: donatore finto tolto', (await api(`/org/${S}/donatori/${tea.id}`, 'DELETE')).s === 200);
console.log(`\n${ok} riuscite, ${ko} fallite`);
process.exit(ko ? 1 : 0);
