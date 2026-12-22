// Prova da capo a fondo delle API, su un database locale vuoto: node prove/api.mjs [indirizzo]
// Avvio: npm run dev in un altro terminale (porta 8796). Dati tutti finti. Si ferma al primo errore.
// Fa partire un JazzAsso finto sulla porta 8799 per provare il collegamento alla rubrica.
// Non chiama mai le fonti esterne vere: niente ricerche su persone reali.
import assert from 'node:assert/strict';
import http from 'node:http';

const BASE = process.argv[2] || 'http://127.0.0.1:8796';
let cookie = '';
async function chiama(metodo, percorso, dati, { atteso = 200, senzaCookie = false, grezzo = false } = {}) {
  const r = await fetch(BASE + '/api' + percorso, { method: metodo, headers: { ...(dati !== undefined && { 'content-type': 'application/json' }), ...(!senzaCookie && cookie && { cookie }) }, body: dati === undefined ? undefined : JSON.stringify(dati) });
  const c = r.headers.get('set-cookie'); if (c && !senzaCookie) cookie = c.split(';')[0];
  if (grezzo) { assert.equal(r.status, atteso, `${metodo} ${percorso}: ${r.status}`); return r; }
  const d = await r.json().catch(() => ({}));
  assert.equal(r.status, atteso, `${metodo} ${percorso}: ${r.status} ${JSON.stringify(d)}`);
  return d;
}
const passo = t => console.log('✔', t);

// Codici fiscali finti ma formalmente validi.
const DISP = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23];
const val = c => /\d/.test(c) ? +c : c.charCodeAt(0) - 65;
const cf = b => b + String.fromCharCode(65 + [...b].reduce((s, c, i) => s + (i % 2 ? val(c) : DISP[val(c)]), 0) % 26);
const cfEnte = b => { let s = 0; [...b].forEach((c, i) => { let x = +c; if (i % 2) { x *= 2; if (x > 9) x -= 9; } s += x; }); return b + (10 - s % 10) % 10; };

// JazzAsso finto: la rubrica in versione 1, con una chiave sola.
const CHIAVE = 'jazz_' + 'a'.repeat(64);
let versione = 1;
const finto = http.createServer((q, s) => {
  if (q.url !== '/api/v1/rubrica') { s.writeHead(404); return s.end('{}'); }
  if (q.headers.authorization !== 'Bearer ' + CHIAVE) { s.writeHead(401); return s.end('{"errore":"chiave"}'); }
  s.writeHead(200, { 'content-type': 'application/json' });
  s.end(JSON.stringify({ versione, ente: { slug: 'x', nome: 'Finto', tipo: 'ets' }, persone: [
    { id: 10, nome: 'Anna', cognome: 'Finta', email: 'anna@esempio.it', telefono: '000 0000', ruoli: ['socio'], consensi: { newsletter: true }, aggiornata: '2026-12-01' },
    { id: 11, nome: 'Elena', cognome: 'Finta', email: 'elena@esempio.it', telefono: null, ruoli: ['volontario'], consensi: { raccolta_fondi: true }, aggiornata: '2026-12-01' }] }));
});
await new Promise(ok => finto.listen(8799, '127.0.0.1', ok));

try {
  // Accesso
  assert.equal((await chiama('GET', '/auth/io')).primo, true, 'il database deve essere vuoto: cancella .wrangler/state e rilancia npm run dev');
  await chiama('POST', '/auth/primo', { nome: 'Anna Finta', email: 'admin@esempio.it', password: 'corta' }, { atteso: 400 });
  await chiama('POST', '/auth/primo', { nome: 'Anna Finta', email: 'admin@esempio.it', password: 'una-password-lunga' });
  await chiama('GET', '/org', undefined, { senzaCookie: true, atteso: 401 });
  const r415 = await fetch(BASE + '/api/org', { method: 'POST', headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' }, body: 'nome=x' });
  assert.equal(r415.status, 415);
  passo('accesso: primo amministratore, password corta rifiutata, CSRF');

  // Ente
  await chiama('POST', '/org', { nome: 'X', tipo: 'odv', codice_fiscale: '123' }, { atteso: 400 });
  const CF_ENTE = cfEnte('9700000001');
  const ente = await chiama('POST', '/org', { nome: 'Amici Finti ODV', tipo: 'odv', codice_fiscale: CF_ENTE, comune: 'Città Finta', provincia: 'rm', runts_numero: '999',
    email_ade: 'segreteria@esempio.it', cinque_mille: 'da_chiedere', mittente_nome: 'Amici Finti', mittente_email: 'info@esempio.it' });
  assert.equal(ente.slug, 'amici-finti-odv'); assert.equal(ente.provincia, 'RM'); assert.ok(ente.ade && ente.art83);
  const O = `/org/${ente.slug}`;
  passo('ente ODV creato, codice fiscale controllato');

  // Donatori
  const CF_A = cf('FNTNNA80A41H501'), CF_B = cf('FNTBRN75C12F205');
  await chiama('POST', `${O}/donatori`, { nome: 'X', codice_fiscale: 'ABCDEF12G34H567I' }, { atteso: 400 });
  const anna = await chiama('POST', `${O}/donatori`, { nome: 'Anna', cognome: 'F.', codice_fiscale: CF_A.toLowerCase(), email: 'anna@esempio.it', consenso_email: true, informativa: '2026-01-10' });
  await chiama('POST', `${O}/donatori`, { nome: 'Anna', cognome: 'Doppia', codice_fiscale: CF_A }, { atteso: 409 });
  const bruno = await chiama('POST', `${O}/donatori`, { nome: 'Bruno', cognome: 'Finto', codice_fiscale: CF_B, email: 'bruno@esempio.it', opposto_ade: true });
  const ditta = await chiama('POST', `${O}/donatori`, { tipo: 'azienda', ragione_sociale: 'Ditta Finta Srl', codice_fiscale: cfEnte('0100000001'), email: 'ditta@esempio.it' });
  const prova = await chiama('POST', `${O}/donatori/importa`, { prova: true, csv: `Nome;Cognome;Codice fiscale;Email\nCarla;Finta;;carla@esempio.it\nAnna;Ripetuta;${CF_A};\nDario;Finto;SBAGLIATO;\n` });
  assert.equal(prova.da_importare, 1); assert.equal(prova.doppioni.length, 1); assert.equal(prova.errori.length, 1);
  const imp = await chiama('POST', `${O}/donatori/importa`, { csv: `Nome;Cognome;Email\nCarla;Finta;carla@esempio.it\n` });
  assert.equal(imp.importati, 1);
  const elenco = await chiama('GET', `${O}/donatori`);
  assert.equal(elenco.length, 4); assert.ok(!('token_opposizione' in elenco[0]), 'il token non esce');
  const carla = elenco.find(d => d.nome === 'Carla');
  passo('donatori: persona, azienda, doppione per codice fiscale, importazione con prova');

  // Donazioni e ricevute
  const d1 = await chiama('POST', `${O}/donazioni`, { donatore_id: anna.id, importo: '25,25', data: '2026-02-01', metodo: 'bonifico' });
  const d2 = await chiama('POST', `${O}/donazioni`, { donatore_id: anna.id, importo: '25,25', data: '2026-05-01', metodo: 'carta' });
  const d3 = await chiama('POST', `${O}/donazioni`, { donatore_id: anna.id, importo: '99,99', data: '2026-06-01', metodo: 'contanti' });
  assert.deepEqual([d1.ricevuta, d2.ricevuta, d3.ricevuta], [1, 2, 3]); assert.match(d3.avviso, /non tracciabile/);
  await chiama('POST', `${O}/donazioni`, { donatore_id: anna.id, importo: '0', data: '2026-06-01', metodo: 'bonifico' }, { atteso: 400 });
  await chiama('POST', `${O}/donazioni/${d3.id}/annulla`, {});
  const d4 = await chiama('POST', `${O}/donazioni`, { donatore_id: bruno.id, importo: '100', data: '2026-03-01', metodo: 'bonifico' });
  assert.equal(d4.ricevuta, 4, 'il numero annullato non torna');
  await chiama('POST', `${O}/donazioni`, { donatore_id: ditta.id, importo: '500', data: '2026-03-01', metodo: 'bonifico' });
  await chiama('POST', `${O}/donazioni`, { donatore_id: carla.id, importo: '10', data: '2026-03-01', metodo: 'bonifico' });
  const d25 = await chiama('POST', `${O}/donazioni`, { donatore_id: anna.id, importo: '30', data: '2025-11-01', metodo: 'bonifico' });
  assert.equal(d25.ricevuta, 1, 'la numerazione riparte ogni anno');
  const ric = await chiama('GET', `${O}/donazioni/${d1.id}`);
  assert.match(ric.righe.join(' '), /35%/); assert.match(ric.righe.join(' '), /25,25 €/); assert.ok(!ric.donatore.token_opposizione);
  passo('donazioni: ricevute numerate per anno, annullate non riusate, contanti segnalati, testo ODV al 35%');

  // Campagna e raccolta pubblica
  const camp = await chiama('POST', `${O}/campagne`, { nome: 'Cena di Natale', obiettivo: '2.000', dal: '2026-12-01', al: '2026-12-20', pubblica: true });
  await chiama('POST', `${O}/donazioni`, { donatore_id: carla.id, campagna_id: camp.id, importo: '40', data: '2026-12-10', metodo: 'satispay' });
  await chiama('POST', `${O}/campagne/${camp.id}/spese`, { data: '2026-12-09', descrizione: 'Affitto sala (finto)', importo: '15' });
  const pr = await chiama('GET', `${O}/campagne/${camp.id}`);
  assert.deepEqual([pr.entrate_cent, pr.spese_cent, pr.saldo_cent], [4000, 1500, 2500]);
  const cs = await chiama('GET', `${O}/campagne`);
  assert.equal(cs[0].raccolto_cent, 4000); assert.equal(cs[0].obiettivo_cent, 200000);
  passo('campagne: raccolto, spese e saldo della raccolta pubblica');

  // Comunicazione all'AdE
  const ade = await chiama('GET', `${O}/ade/2026`);
  assert.equal(ade.problema, null);
  assert.deepEqual(ade.righe.map(r => [r.cf, r.euro]), [[CF_A, 51]].concat([]), 'Anna: 50,50 € → 51; Carla esclusa (manca il codice fiscale)');
  assert.ok(ade.esclusi.some(e => e.motivo.includes('opposto')) && ade.esclusi.some(e => e.motivo.includes('azienda')) && ade.esclusi.some(e => e.motivo.includes('manca il codice fiscale')));
  const f = await chiama('GET', `${O}/ade/2026/file`, undefined, { grezzo: true });
  const testo = await f.text();
  assert.match(f.headers.get('content-disposition'), new RegExp(`EON00_${CF_ENTE}_2026`));
  assert.equal(testo.length, 1800 * 3); assert.ok(testo.split('\r\n').slice(0, 3).every(r => r.length === 1798 && r.endsWith('A')));
  await chiama('POST', `${O}/ade/2026/invii`, { protocollo: '123' }, { atteso: 400 });
  await chiama('POST', `${O}/ade/2026/invii`, { protocollo: '26031612345678901' });
  assert.equal((await chiama('GET', `${O}/ade/2026`)).invii.length, 1);
  passo('AdE: anteprima con esclusioni motivate, file EON00 da 1800 caratteri per riga, protocollo registrato');

  // 5 per mille
  const inc = await chiama('POST', `${O}/cinque-mille`, { anno_finanziario: 2024, importo: '25.000,00', data_incasso: '2026-01-31' });
  await chiama('POST', `${O}/cinque-mille/${inc.id}/spese`, { voce: '9', data: '2026-02-01', importo: '1', descrizione: 'x' }, { atteso: 400 });
  await chiama('POST', `${O}/cinque-mille/${inc.id}/spese`, { voce: '1', data: '2026-02-01', importo: '10.000', descrizione: 'Compensi educatori (finti)' });
  await chiama('POST', `${O}/cinque-mille/${inc.id}/spese`, { voce: '4.4', data: '2026-03-01', importo: '5.000', descrizione: 'Borse per famiglie (finte)' });
  await chiama('POST', `${O}/cinque-mille/${inc.id}/spese`, { voce: '5', data: '2026-03-01', importo: '10.000', descrizione: 'Accantonamento per il pulmino' });
  await chiama('PUT', `${O}/cinque-mille/${inc.id}`, { relazione: 'Relazione finta.' });
  const rc = await chiama('GET', `${O}/cinque-mille/${inc.id}`);
  assert.equal(rc.totale, 2500000); assert.equal(rc.da_imputare, 0); assert.equal(rc.voce4, 500000); assert.ok(rc.sopra_soglia && rc.modello_b);
  assert.deepEqual(rc.scadenze.map(s => s.data), ['2027-01-31', '2027-03-02', '2027-04-01', '2029-01-31']);
  passo('5 per mille: spese per voce, totale uguale all\'incasso, scadenze sopra 20.000 € e Mod. B');

  // Scadenze
  const sc = await chiama('GET', `${O}/scadenze`);
  const k = sc.map(s => s.chiave);
  assert.ok(!k.includes('ade:2026'), 'segnata fatta con l\'invio'); assert.ok(k.includes('ade:2025') && k.includes('5x1000:2024:rendiconto') && k.includes(`grazie:${d1.id}`));
  await chiama('POST', `${O}/scadenze/fatta`, { chiave: `grazie:${d1.id}` });
  assert.ok(!(await chiama('GET', `${O}/scadenze`)).some(s => s.chiave === `grazie:${d1.id}`));
  passo('scadenze: AdE, 5 per mille, ringraziamenti; fatte che spariscono');

  // Donor intelligence
  const intel = await chiama('GET', `${O}/intelligence`);
  assert.ok(intel.punteggi.length >= 4 && intel.punteggi.every(p => /^[1-5]{3}$/.test(p.rfm) && p.perche));
  await chiama('POST', `${O}/contatti`, { donatore_id: bruno.id, esito: 'no grazie', opposizione: true });
  const intel2 = await chiama('GET', `${O}/intelligence`);
  assert.ok(!intel2.punteggi.some(p => p.donatore_id === bruno.id), 'chi si oppone esce dai punteggi'); assert.equal(intel2.esclusi, 1);
  passo('donor intelligence: punteggi spiegati, opposizione rispettata');

  // Email (senza fornitore: restano in prova)
  const ant = await chiama('POST', `${O}/email/anteprima`, { tipo: 'appello', donatori: [anna.id, bruno.id, carla.id] });
  assert.deepEqual(ant.riceve.map(x => x.id), [anna.id]); assert.equal(ant.esclusi.length, 2);
  const inv = await chiama('POST', `${O}/email/invia`, { tipo: 'appello', donatori: [anna.id, bruno.id, carla.id], oggetto: 'Ciao {nome}', testo: 'Testo finto per {nome}.' });
  assert.deepEqual(inv, { inviata: 0, prova: 1, errore: 0, esclusi: 2 });
  const ric2 = await chiama('POST', `${O}/email/invia`, { tipo: 'ricevuta', donazione_id: d4.id });
  assert.equal(ric2.prova, 1, 'la ricevuta va anche a chi non ha dato il consenso al marketing');
  const arch = await chiama('GET', `${O}/email`);
  assert.equal(arch.archivio.length, 2); assert.equal(arch.fornitore, false);
  passo('email: consenso e opposizione rispettati, ricevute a tutti, archivio in prova');

  // Opposizione dal link
  const dett = await chiama('GET', `${O}/donatori/${anna.id}`);
  assert.equal(dett.email_inviate.length, 1);
  passo('scheda del donatore con donazioni ed email');

  // Rubrica di JazzAsso
  await chiama('POST', `${O}/rubrica/leggi`, {}, { atteso: 400 });
  await chiama('PUT', `${O}/rubrica`, { url: 'http://esempio.it', chiave: CHIAVE }, { atteso: 400 });
  await chiama('PUT', `${O}/rubrica`, { url: 'http://127.0.0.1:8799', chiave: 'jazz_' + 'b'.repeat(64) });
  await chiama('POST', `${O}/rubrica/leggi`, {}, { atteso: 502 }); // chiave rifiutata
  await chiama('PUT', `${O}/rubrica`, { url: 'http://127.0.0.1:8799', chiave: CHIAVE });
  const ru = await chiama('POST', `${O}/rubrica/leggi`, {});
  assert.deepEqual(ru.proposte.map(x => [x.donatore_id, x.persona.id]), [[anna.id, 10]]); assert.deepEqual(ru.nuove.map(p => p.id), [11]);
  await chiama('POST', `${O}/rubrica/collega`, { donatore_id: anna.id, persona_id: 10 });
  const elena = await chiama('POST', `${O}/rubrica/collega`, { persona_id: 11 });
  const ru2 = await chiama('POST', `${O}/rubrica/leggi`, {});
  assert.equal(ru2.proposte.length, 0); assert.equal(ru2.nuove.length, 0);
  const a2 = await chiama('GET', `${O}/donatori/${anna.id}`);
  assert.equal(a2.cognome, 'Finta', 'la rubrica vince sull\'anagrafica'); assert.equal(a2.codice_fiscale, CF_A, 'il codice fiscale resta in JazzDonor');
  assert.equal((await chiama('GET', `${O}/donatori/${elena.id}`)).consenso_email, 1, 'consenso raccolta fondi dalla rubrica');
  versione = 2;
  await chiama('POST', `${O}/rubrica/leggi`, {}, { atteso: 502 });
  versione = 1;
  passo('rubrica: chiave, collegamento, nuova persona, la rubrica vince su nome ed email, versione sconosciuta rifiutata');

  // Fonti esterne: spente finché non c'è il test di bilanciamento (nessuna chiamata vera)
  await chiama('POST', `${O}/donatori/${ditta.id}/cerca`, { fonte: 'wikidata' }, { atteso: 403 });
  await chiama('PUT', `${O}/fonti`, { accese: ['wikidata'], bilanciamento: { interesse: 'breve' } }, { atteso: 400 });
  const lungo = 'Risposta finta abbastanza lunga per superare il minimo richiesto.';
  await chiama('PUT', `${O}/fonti`, { accese: ['wikidata'], bilanciamento: { interesse: lungo, necessita: lungo, bilanciamento: lungo, responsabile: 'Presidente', data: '2026-12-22' } });
  await chiama('POST', `${O}/donatori/${ditta.id}/arricchimenti`, { fonte: 'camera', titolo: 'x' }, { atteso: 403 });
  await chiama('POST', `${O}/donatori/${ditta.id}/arricchimenti`, { fonte: 'wikidata', titolo: 'Ditta Finta Srl', descrizione: 'voce finta', url: 'https://www.wikidata.org/wiki/Q0' });
  assert.ok((await chiama('GET', `${O}/scadenze`)).some(s => s.chiave.startsWith('art14:')), 'informativa art. 14 entro un mese');
  passo('fonti esterne: bloccate senza test di bilanciamento e per fonte spenta; dato salvato con informativa da mandare');

  // Cancellazione e opposizione
  await chiama('DELETE', `${O}/donatori/${anna.id}`, undefined, { atteso: 409 });
  await chiama('GET', '/opposizione/nonvalido', undefined, { atteso: 404 });
  passo('donatore con ricevute non cancellabile; link di opposizione falso rifiutato');

  console.log('\nTutte le prove passate.');
} finally { finto.close(); }
