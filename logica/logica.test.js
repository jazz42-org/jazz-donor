// Test della logica di JazzDonor: importi, ricevute, file AdE, 5 per mille, scadenze, punteggi, email, fonti, rubrica. Dati tutti finti.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { centesimi, euroInteri, formatoEuro, somma } from './importi.js';
import { cfPersonaValido, cfNumericoValido } from './cf.js';
import { prossimaRicevuta, testoRicevuta, tracciabile, validaDonazione } from './ricevute.js';
import { fileAde, selezione, ascii, LUNGHEZZA } from './ade.js';
import { rendiconto, scadenze5x1000, validaSpesa } from './cinquemille.js';
import { calcolaScadenze } from './scadenze.js';
import { piuMesi } from './date.js';
import { punteggi, daContattare } from './rfm.js';
import { puoRicevere, componi, html, piede, ricco, semplice, modelloPer, passoDovuto } from './email.js';
import { firmatarioPer, normaIban } from './firme.js';
import { validaPromemoria, compleanno, motiviIn, promesseAperte, eventiMese } from './agenda.js';
import { ics } from './ics.js';
import { FONTI, controllaUso, bilanciamentoCompleto } from './fonti.js';
import { leggiRubrica, confronta } from './rubrica.js';
import { donatoriDaCsv } from './importa.js';
import { pulisciExtra, chiaveDi, eta } from './campi.js';
import { foglioInTesto } from './foglio.js';
import { simili, unione } from './doppioni.js';
import { deflateRawSync } from 'node:zlib';

// Codici fiscali finti ma formalmente validi, costruiti qui.
const DISP = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23];
const val = c => /\d/.test(c) ? +c : c.charCodeAt(0) - 65;
const cf = base => base + String.fromCharCode(65 + [...base].reduce((s, c, i) => s + (i % 2 ? val(c) : DISP[val(c)]), 0) % 26);
const cfEnte = base => { let s = 0; [...base].forEach((c, i) => { let x = +c; if (i % 2) { x *= 2; if (x > 9) x -= 9; } s += x; }); return base + (10 - s % 10) % 10; };
const CF_A = cf('FNTNNA80A41H501'), CF_B = cf('FNTBRN75C12F205'), CF_ENTE = cfEnte('9700000001');

test('codice fiscale', () => {
  assert.ok(cfPersonaValido(CF_A)); assert.ok(cfPersonaValido(CF_B.toLowerCase()));
  assert.ok(!cfPersonaValido(CF_A.slice(0, 15) + (CF_A[15] === 'A' ? 'B' : 'A')), 'carattere di controllo sbagliato');
  assert.ok(cfNumericoValido(CF_ENTE)); assert.ok(!cfNumericoValido('97000000010'.slice(0, 10) + ((+CF_ENTE[10] + 1) % 10)));
});

test('importi in centesimi, mai virgola mobile', () => {
  assert.equal(centesimi('12,50'), 1250); assert.equal(centesimi('1.250,00 €'), 125000); assert.equal(centesimi('0.1'), 10); assert.equal(centesimi('2.000'), 200000); assert.equal(centesimi('25.000,00'), 2500000); assert.equal(centesimi('1.234.567'), 123456700); assert.equal(centesimi('12.50'), 1250);
  assert.ok(Number.isNaN(centesimi('')) && Number.isNaN(centesimi('dieci')));
  assert.equal(somma([{ importo_cent: 10 }, { importo_cent: 20 }]), 30); // 0,10 + 0,20 = 0,30 esatti
  assert.equal(euroInteri(1049), 10); assert.equal(euroInteri(1050), 11); assert.equal(euroInteri(49), 0);
  assert.equal(formatoEuro(123456), '1.234,56 €');
});

const ODV = { nome: 'Amici Finti ODV', tipo: 'odv', codice_fiscale: CF_ENTE, comune: 'Città Finta', provincia: 'rm', email_ade: 'segreteria@esempio.it', runts_numero: '12345' };
const anna = { id: 1, tipo: 'persona', nome: 'Anna', cognome: 'Finta', codice_fiscale: CF_A, email: 'anna@esempio.it', consenso_email: 1 };
const bruno = { id: 2, tipo: 'persona', nome: 'Bruno', cognome: 'Finto', codice_fiscale: CF_B, email: 'bruno@esempio.it', opposto_ade: 1 };
const ditta = { id: 3, tipo: 'azienda', ragione_sociale: 'Ditta Finta Srl', codice_fiscale: cfEnte('0100000001') };
const carla = { id: 4, tipo: 'persona', nome: 'Carla', cognome: 'Finta', codice_fiscale: null };

test('ricevute: numerazione, contanti, testo per tipo di ente', () => {
  assert.equal(prossimaRicevuta([{ anno: 2026, ricevuta: 3, annullata: 1 }, { anno: 2025, ricevuta: 9 }], 2026), 4, 'le annullate non liberano il numero');
  assert.equal(prossimaRicevuta([], 2026), 1);
  assert.throws(() => validaDonazione({ importo_cent: 0, data: '2026-01-01', metodo: 'bonifico' }));
  assert.throws(() => validaDonazione({ importo_cent: 100, data: '2026-02-30', metodo: 'bonifico' }));
  assert.ok(!tracciabile('contanti') && tracciabile('bonifico'));
  const t = testoRicevuta(ODV, anna, { importo_cent: 5000, data: '2026-03-01', metodo: 'bonifico' }).join(' ');
  assert.match(t, /50,00 €/); assert.match(t, /35%/); assert.match(t, new RegExp(CF_A));
  assert.match(testoRicevuta({ ...ODV, tipo: 'ets' }, anna, { importo_cent: 5000, data: '2026-03-01', metodo: 'carta' }).join(' '), /30%/);
  assert.match(testoRicevuta(ODV, ditta, { importo_cent: 5000, data: '2026-03-01', metodo: 'bonifico' }).join(' '), /comma 2/);
  assert.match(testoRicevuta(ODV, anna, { importo_cent: 5000, data: '2026-03-01', metodo: 'contanti' }).join(' '), /non dà diritto/);
  assert.doesNotMatch(testoRicevuta({ ...ODV, tipo: 'altro' }, anna, { importo_cent: 5000, data: '2026-03-01', metodo: 'bonifico' }).join(' '), /art\. 83, commi/);
});

const DON = [
  { id: 1, donatore_id: 1, anno: 2026, importo_cent: 2525, metodo: 'bonifico', data: '2026-02-01' },
  { id: 2, donatore_id: 1, anno: 2026, importo_cent: 2525, metodo: 'carta', data: '2026-05-01' }, // Anna: 50,50 € → 51
  { id: 3, donatore_id: 1, anno: 2026, importo_cent: 9999, metodo: 'contanti', data: '2026-06-01' },
  { id: 4, donatore_id: 1, anno: 2026, importo_cent: 7000, metodo: 'bonifico', data: '2026-06-02', annullata: 1 },
  { id: 5, donatore_id: 2, anno: 2026, importo_cent: 10000, metodo: 'bonifico', data: '2026-03-01' },
  { id: 6, donatore_id: 3, anno: 2026, importo_cent: 50000, metodo: 'bonifico', data: '2026-03-01' },
  { id: 7, donatore_id: 4, anno: 2026, importo_cent: 1000, metodo: 'bonifico', data: '2026-03-01' },
  { id: 8, donatore_id: 1, anno: 2025, importo_cent: 1000, metodo: 'bonifico', data: '2025-12-31' },
];

test('file AdE: selezione con i motivi delle esclusioni', () => {
  const s = selezione(2026, [anna, bruno, ditta, carla], DON);
  assert.deepEqual(s.righe.map(r => [r.cf, r.euro, r.donazioni]), [[CF_A, 51, 2]]);
  const motivi = s.esclusi.map(e => e.motivo).sort();
  assert.deepEqual(motivi, ["azienda: la comunicazione riguarda solo le persone fisiche", "il donatore si è opposto all'invio", 'manca il codice fiscale', 'pagamento non tracciabile']);
});

test('file AdE: tracciato EON00 a lunghezza fissa', () => {
  const f = fileAde(ODV, 2026, [anna, bruno, ditta, carla], DON, [{ donatore_id: 1, anno_rimborso: 2026, anno_erogazione: 2024, importo_cent: 1000 }]);
  const righe = f.testo.split('\r\n'); assert.equal(righe.pop(), '');
  assert.equal(f.testo.length, LUNGHEZZA * 4);
  for (const r of righe) { assert.equal(r.length, 1798); assert.equal(r[1797], 'A'); assert.match(r, /^[\x20-\x60]+$/); }
  const [t, e, rb, c] = righe;
  assert.equal(t.slice(0, 7), '0EON000'); assert.equal(t.slice(7, 24), '0'.repeat(17)); assert.equal(t.slice(24, 35), CF_ENTE);
  assert.equal(t.slice(35, 95).trimEnd(), 'AMICI FINTI ODV'); assert.equal(t.slice(95, 135).trimEnd(), 'CITTA FINTA'); assert.equal(t.slice(135, 137), 'RM');
  assert.equal(t[138], ' '); assert.equal(t[139], '4'); assert.equal(t.slice(140, 144), '2026'); assert.equal(t.slice(144, 161).trim(), '');
  assert.equal(t.slice(161, 261).trimEnd(), 'SEGRETERIA@ESEMPIO.IT');
  assert.equal(e.slice(0, 17), '1' + CF_A); assert.equal(e.slice(17, 26), '000000051');
  assert.equal(rb.slice(0, 30), '2' + CF_A + '2024' + '000000010');
  assert.equal(c[0], '9'); assert.equal(c.slice(1), t.slice(1));
  assert.equal(f.nome, `EON00_${CF_ENTE}_2026.txt`);
});

test('file AdE: annullamento, sostitutivo, errori dell\'ente', () => {
  const a = fileAde(ODV, 2026, [anna], DON, [], { tipologia_invio: 2, protocollo: '12345678901234567' });
  assert.equal(a.testo.length, LUNGHEZZA * 2, 'l\'annullamento non ha record di dettaglio');
  assert.equal(a.testo.slice(6, 24), '212345678901234567');
  assert.throws(() => fileAde(ODV, 2026, [], [], [], { tipologia_invio: 1 }), /protocollo/);
  assert.throws(() => fileAde({ ...ODV, codice_fiscale: '12345678901' }, 2026, [], []), /11 cifre/);
  assert.throws(() => fileAde({ ...ODV, tipo: 'altro' }, 2026, [], []), /non fa la comunicazione/);
  assert.throws(() => fileAde({ ...ODV, tipo: 'cultura' }, 2026, [], []), /requisiti/);
  const c = fileAde({ ...ODV, tipo: 'cultura', requisiti_dl35: 1 }, 2026, [], []);
  assert.equal(c.testo.slice(138, 140), '16');
  assert.equal(ascii('Città è «ok» ~'), 'CITTA E  OK   ');
  const grande = fileAde(ODV, 2026, [anna], [{ id: 9, donatore_id: 1, anno: 2026, importo_cent: 2000000, metodo: 'bonifico', data: '2026-01-01' }]);
  assert.equal(grande.avvisi.length, 1);
});

test('5 per mille: totali per voce, soglia, scadenze', () => {
  const inc = { anno_finanziario: 2024, importo_cent: 2500000, data_incasso: '2026-01-31', accantonamento: 1 };
  assert.throws(() => validaSpesa({ voce: '6', data: '2026-02-01', importo_cent: 100 }));
  const r = rendiconto(inc, [{ voce: '1', importo_cent: 1000000, data: '2026-02-01' }, { voce: '4.3', importo_cent: 500000, data: '2026-03-01' }, { voce: '4.4', importo_cent: 300000, data: '2026-03-01' }, { voce: '5', importo_cent: 700000, data: '2026-03-01' }]);
  assert.equal(r.voce4, 800000); assert.equal(r.totale, 2500000); assert.equal(r.da_imputare, 0); assert.ok(r.sopra_soglia && r.modello_b); assert.deepEqual(r.problemi, []);
  assert.ok(rendiconto(inc, [{ voce: '1', importo_cent: 2600000, data: '2026-02-01' }]).problemi.length);
  const s = Object.fromEntries(scadenze5x1000(inc).map(x => [x.chiave.split(':')[2], x.data]));
  assert.deepEqual(s, { rendiconto: '2027-01-31', invio: '2027-03-02', pubblica: '2027-04-01', accantonamento: '2029-01-31' });
  assert.equal(scadenze5x1000({ ...inc, importo_cent: 1999999, accantonamento: 0 }).length, 1, 'sotto 20.000 € solo il rendiconto');
  assert.equal(piuMesi('2026-01-31', 1), '2026-02-28'); assert.equal(piuMesi('2026-03-15', -24), '2024-03-15');
});

test('scadenze: AdE, 5 per mille, ringraziamenti, informative art. 14', () => {
  const s = calcolaScadenze({ ente: { ...ODV, cinque_mille: 'da_chiedere' }, donazioni: [{ id: 5, data: '2026-12-01', chi: 'Anna Finta' }, { id: 6, data: '2026-12-01', ringraziato: '2026-12-02' }],
    arricchimenti: [{ id: 1, raccolto: '2026-12-10 10:00:00', fonte: 'Wikidata', chi: 'Anna Finta' }] }, new Set(['ade:2025']), '2026-12-22');
  const c = s.map(x => x.chiave);
  assert.ok(!c.includes('ade:2025') && c.includes('ade:2026'));
  assert.ok(c.includes('5x1000:accredito:2026') && c.includes('grazie:5') && !c.includes('grazie:6') && c.includes('art14:1'));
  assert.equal(s.find(x => x.chiave === 'art14:1').data, '2027-01-10');
  assert.ok(s.find(x => x.chiave === 'grazie:5').scaduta);
  assert.deepEqual(c, [...c].sort((a, b) => s.find(x => x.chiave === a).data.localeCompare(s.find(x => x.chiave === b).data)));
  assert.ok(!calcolaScadenze({ ente: { tipo: 'altro' } }, new Set(), '2026-12-22').some(x => x.chiave.startsWith('ade:')));
});

test('donor intelligence: RFM, segmenti, chi contattare', () => {
  const oggi = '2026-12-22';
  const donatori = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4, opposto_marketing: 1 }, { id: 5 }];
  const d = [
    ...[1, 2, 3, 4, 5, 6].map(m => ({ donatore_id: 1, data: `2026-${String(m * 2).padStart(2, '0')}-01`, importo_cent: 20000 })),
    { donatore_id: 2, data: '2025-06-01', importo_cent: 3000 }, { donatore_id: 2, data: '2025-11-01', importo_cent: 3300 },
    { donatore_id: 3, data: '2026-12-01', importo_cent: 1000 },
    { donatore_id: 4, data: '2026-12-01', importo_cent: 100000 },
    { donatore_id: 5, data: '2022-01-01', importo_cent: 1000 },
  ];
  const p = Object.fromEntries(punteggi(donatori, d, oggi).map(x => [x.donatore_id, x]));
  assert.ok(!p[4], 'chi si è opposto non ha punteggio');
  assert.equal(p[1].rfm, '555'); assert.equal(p[1].segmento, 'fedele');
  assert.equal(p[2].segmento, 'a_rischio'); assert.equal(p[2].suggerito_cent, 3500, 'media 31,50 € arrotondata ai 5 € sopra');
  assert.equal(p[3].segmento, 'nuovo'); assert.equal(p[5].segmento, 'dormiente');
  assert.match(p[1].perche, /6 doni/);
  const lista = daContattare(Object.values(p), [{ donatore_id: 3, data: '2026-12-20' }], oggi);
  assert.deepEqual(lista.map(x => x.donatore_id), [2, 1, 5], 'prima a rischio; escluso chi è stato contattato da poco');
});

test('email: chi può ricevere cosa, testo sicuro', () => {
  assert.ok(puoRicevere(bruno, 'ricevuta').ok);
  assert.ok(!puoRicevere(bruno, 'appello').ok, 'senza consenso niente appelli');
  assert.ok(puoRicevere(anna, 'newsletter').ok);
  assert.ok(!puoRicevere({ ...anna, opposto_marketing: 1 }, 'appello').ok);
  assert.ok(!puoRicevere({ ...anna, email: 'no' }, 'ricevuta').ok);
  const m = componi({ oggetto: 'Grazie {nome}\r\nBcc: x', testo: 'Cara {nome}, grazie per {importo} del {data}. {ente}' }, { ente: ODV, donatore: anna, donazione: { importo_cent: 5000, data: '2026-03-01' } });
  assert.equal(m.oggetto, 'Grazie Anna  Bcc: x'); assert.equal(m.testo, 'Cara Anna, grazie per 50,00 € del 01/03/2026. Amici Finti ODV');
  assert.doesNotMatch(html('<script>x</script>'), /<script>/);
});

test('fonti esterne: spente finché non c\'è il test di bilanciamento', () => {
  const lungo = 'x'.repeat(40), b = { interesse: lungo, necessita: lungo, bilanciamento: lungo, responsabile: 'Presidente', data: '2026-12-22' };
  assert.ok(bilanciamentoCompleto(b)); assert.ok(!bilanciamentoCompleto({ ...b, necessita: 'perché sì' }));
  assert.throws(() => controllaUso({ fonti_accese: ['wikidata'] }, 'wikidata'), /bilanciamento/);
  assert.throws(() => controllaUso({ bilanciamento: b, fonti_accese: [] }, 'wikidata'), /spenta/);
  assert.doesNotThrow(() => controllaUso({ bilanciamento: b, fonti_accese: ['wikidata'] }, 'wikidata'));
  assert.throws(() => controllaUso({ bilanciamento: b, fonti_accese: ['x'] }, 'x'), /sconosciuta/);
  assert.deepEqual(FONTI.wikidata.leggi({ search: [{ id: 'Q1', label: 'Esempio', description: 'voce finta', concepturi: 'http://www.wikidata.org/entity/Q1' }] }),
    [{ titolo: 'Esempio', descrizione: 'voce finta', url: 'http://www.wikidata.org/entity/Q1' }]);
  assert.equal(FONTI.camera.leggi({ results: { bindings: [{ d: { value: 'u' }, nome: { value: 'ANNA' }, cognome: { value: 'FINTA' } }] } })[0].titolo, 'ANNA FINTA');
  assert.equal(FONTI.opencorporates.leggi({ results: { companies: [{ company: { name: 'DITTA FINTA SRL', opencorporates_url: 'u', current_status: 'Attiva' } }] } })[0].descrizione, 'Attiva');
  assert.match(FONTI.camera.richiesta('Anna "x').url, /sparql/); assert.doesNotMatch(decodeURIComponent(FONTI.camera.richiesta('a"b').url), /a"b/);
});

test('rubrica di JazzAsso: lettura, versione, confronto', () => {
  assert.throws(() => leggiRubrica({ versione: 2, persone: [] }), /versione 2/);
  assert.throws(() => leggiRubrica({ versione: 1 }), /non valida/);
  const persone = leggiRubrica({ versione: 1, persone: [
    { id: 10, nome: 'Anna', cognome: 'Finta', email: 'ANNA@esempio.it', telefono: '000', consensi: { newsletter: true } },
    { id: 11, nome: 'Bruno', cognome: 'Finto', email: 'bruno@esempio.it', consensi: { raccolta_fondi: false } },
    { id: 12, nome: 'Dario', cognome: 'Finto', email: null } ] });
  assert.equal(persone[0].email, 'anna@esempio.it'); assert.equal(persone[0].consenso_raccolta, null, 'la newsletter non vale come consenso alla raccolta fondi');
  const don = [{ id: 1, nome: 'Anna', cognome: 'F.', email: 'anna@esempio.it', persona_rubrica_id: 10, consenso_email: 1 },
    { id: 2, nome: 'Bruno', cognome: 'Finto', email: 'Bruno@esempio.it' }, { id: 3, nome: 'Ex', cognome: 'Socio', persona_rubrica_id: 99 }];
  const c = confronta(don, persone);
  assert.deepEqual(c.aggiorna, [{ id: 1, nome: 'Anna', cognome: 'Finta', email: 'anna@esempio.it', telefono: '000' }], 'la rubrica vince sull\'anagrafica, il consenso resta');
  assert.deepEqual(c.proposte.map(x => [x.donatore_id, x.persona.id]), [[2, 11]]);
  assert.deepEqual(c.spariti, [3]); assert.deepEqual(c.nuove.map(p => p.id), [12]);
});

test('importazione dei donatori da CSV', () => {
  const r = donatoriDaCsv(`Nome;Cognome;Codice fiscale;Email;Consenso email\nAnna;Finta;${CF_A};anna@esempio.it;sì\nAnna;Doppia;;ANNA@esempio.it;\n;;;;\nX;Y;ABC;;\n;;;a@b.it;`
    + `\n`, [{ nome: 'Bruno', cognome: 'Finto', codice_fiscale: CF_B }]);
  assert.equal(r.donatori.length, 1); assert.equal(r.donatori[0].consenso_email, 1);
  assert.equal(r.doppioni.length, 1); assert.equal(r.errori.length, 2);
  const a = donatoriDaCsv('Ragione sociale,Partita IVA\nDitta Finta Srl,' + cfEnte('0100000001'));
  assert.equal(a.donatori[0].tipo, 'azienda');
});

test('campi personalizzati: tipi controllati, campi sconosciuti tolti; età', () => {
  const campi = [{ chiave: 'taglia', nome: 'Taglia', tipo: 'scelta', opzioni: '["S","M"]' }, { chiave: 'volontario', nome: 'Volontario', tipo: 'spunta' }, { chiave: 'figli', nome: 'Figli', tipo: 'numero' }];
  assert.deepEqual(pulisciExtra(campi, { taglia: 'M', volontario: 1, figli: '2', estraneo: 'x' }), { taglia: 'M', volontario: true, figli: 2 });
  assert.throws(() => pulisciExtra(campi, { taglia: 'XL' }), /scegli/);
  assert.throws(() => pulisciExtra(campi, { figli: 'tre' }), /numero/);
  assert.equal(chiaveDi('Perché è venuto?'), 'perche_e_venuto');
  assert.equal(eta('1990-12-23', '2026-12-22'), 35);
  assert.equal(eta('1990-12-22', '2026-12-22'), 36);
  assert.equal(eta('', '2026-12-22'), null);
});

test('importazione: date italiane e numeri di Excel, incollato da un foglio (tabulazioni)', () => {
  const r = donatoriDaCsv('Nome\tCognome\tData di nascita\tCittà\tNazione\nAnna\tFinta\t03/02/1990\tTorino\tItalia\nBea\tFinta\t32874\t\t\nCarlo\tFinto\t31/02/1990\t\t');
  assert.equal(r.donatori.length, 2);
  assert.equal(r.donatori[0].data_nascita, '1990-02-03');
  assert.equal(r.donatori[0].citta, 'Torino');
  assert.equal(r.donatori[1].data_nascita, '1990-01-01');
  assert.match(r.errori[0], /Riga 4: data di nascita/);
});

// Un .xlsx minimo costruito qui: ZIP con sharedStrings e sheet1, una cella vuota in mezzo (B2).
function zip(file) {
  const parti = [], centrale = []; let p = 0;
  for (const [nome, testo] of Object.entries(file)) {
    const n = Buffer.from(nome), dati = deflateRawSync(Buffer.from(testo)), l = Buffer.alloc(30);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(dati.length, 18); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(dati.length, 20); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(p, 42);
    parti.push(l, n, dati); centrale.push(c, n); p += 30 + n.length + dati.length;
  }
  const dir = Buffer.concat(centrale), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(file).length, 10); e.writeUInt32LE(dir.length, 12); e.writeUInt32LE(p, 16);
  return Buffer.concat([...parti, dir, e]);
}
test('foglio Excel: colonne allineate anche con celle vuote', async () => {
  const x = zip({
    'xl/sharedStrings.xml': '<sst><si><t>Nome</t></si><si><t>Email</t></si><si><t>Città</t></si><si><t>Anna &amp; Co</t></si><si><r><t>Tori</t></r><r><t>no</t></r></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2" t="s"><v>3</v></c><c r="C2" t="s"><v>4</v></c></row></sheetData></worksheet>',
  });
  assert.equal(await foglioInTesto(x, 'xlsx'), 'Nome\tEmail\tCittà\nAnna & Co\t\tTorino');
  await assert.rejects(foglioInTesto(Buffer.from('non zip'), 'xlsx'), /non è un foglio/);
});

test('doppioni: codice fiscale, email, telefono, nome invertito', () => {
  const es = [{ id: 1, tipo: 'persona', nome: 'Anna', cognome: 'Finta', email: 'anna@esempio.it', telefono: '+39 333 1234567' }, { id: 2, tipo: 'persona', nome: 'Bruno', cognome: 'Altro' }];
  assert.deepEqual(simili({ tipo: 'persona', nome: 'FINTA', cognome: 'anna' }, es), [{ id: 1, perche: ['stesso nome'] }]);
  assert.deepEqual(simili({ tipo: 'persona', nome: 'X', cognome: 'Y', email: ' Anna@Esempio.it', telefono_casa: '3331234567' }, es), [{ id: 1, perche: ['stessa email', 'stesso telefono'] }]);
  assert.deepEqual(simili({ id: 1, tipo: 'persona', nome: 'Anna', cognome: 'Finta' }, es), []);
  assert.deepEqual(simili({ tipo: 'persona', nome: '', cognome: '' }, [{ id: 3, tipo: 'persona', nome: '', cognome: '' }]), []);
});

test('unione: riempie i vuoti, somma le opposizioni, rifiuta codici fiscali diversi', () => {
  const a = { id: 1, tipo: 'persona', nome: 'Anna', email: 'a@x.it', consenso_email: 1, opposto_marketing: 0, note: 'uno', extra: '{"t":"S"}' };
  const b = { id: 2, tipo: 'persona', nome: 'Anna', citta: 'Asti', opposto_marketing: 1, note: 'due', extra: '{"t":"M","f":true}' };
  const v = unione(a, b);
  assert.equal(v.citta, 'Asti'); assert.equal(v.nome, undefined); assert.equal(v.note, 'uno\ndue');
  assert.deepEqual(JSON.parse(v.extra), { t: 'S', f: true });
  assert.equal(v.opposto_marketing, 1); assert.equal(v.consenso_email, 0);
  assert.throws(() => unione({ ...a, codice_fiscale: 'AAA' }, { ...b, codice_fiscale: 'BBB' }), /due persone/);
  assert.throws(() => unione(a, { ...b, tipo: 'azienda' }), /non si uniscono/);
});

test('firme: il delegato incaricato con delega in corso, altrimenti il legale rappresentante', () => {
  const legale = { id: 1, tipo: 'legale', nome: 'Presidente Finta' };
  const scaduto = { id: 2, tipo: 'delegato', firma_ricevute: 1, delega_al: '2026-06-30' };
  const tesoriere = { id: 3, tipo: 'delegato', firma_ricevute: 1, delega_dal: '2026-07-01' };
  assert.equal(firmatarioPer([legale, scaduto, tesoriere], 'ricevute', '2026-12-22').id, 3);
  assert.equal(firmatarioPer([legale, scaduto], 'ricevute', '2026-12-22').id, 1);
  assert.equal(firmatarioPer([legale, tesoriere], 'documenti', '2026-12-22').id, 1);
  assert.equal(firmatarioPer([], 'email', '2026-12-22'), null);
});

test('IBAN: spazi tolti, cifre di controllo verificate', () => {
  assert.equal(normaIban('it60 x054 2811 1010 0000 0123 456'), 'IT60X0542811101000000123456');
  assert.throws(() => normaIban('IT61X0542811101000000123456'), /IBAN non valido/);
  assert.throws(() => normaIban('IT60X05428111010000001234'), /IBAN non valido/);
  assert.equal(normaIban(''), null);
});

test('piè di pagina delle email: firma, bottoni, IBAN, 5 per mille, opposizione; niente HTML iniettato', () => {
  const org = { nome: 'Amici Finti ODV', codice_fiscale: '01000000010', cinque_mille: 'elenco', piede_5x1000: 1, iban: 'IT60X0542811101000000123456', intestatario_iban: 'Amici Finti ODV',
    link_dona: 'https://esempio.it/dona', inviti: JSON.stringify([{ testo: 'Diventa volontario <b>', url: 'https://esempio.it/v' }, { testo: 'Male', url: 'javascript:alert(1)' }]), colore_email: '#aa0000' };
  const p = piede(org, { firmatario: { nome: 'Presidente Finta', ruolo: 'Legale rappresentante' }, opposizione: 'https://x.it/opposizione?t=abc' });
  assert.match(p.testo, /Presidente Finta\nLegale rappresentante/);
  assert.match(p.testo, /IBAN IT60 X054 2811 1010 0000 0123 456/);
  assert.match(p.testo, /codice fiscale 01000000010/);
  assert.match(p.html, /Dona ora/); assert.match(p.html, /#aa0000/);
  assert.doesNotMatch(p.html, /javascript:|<b>/);
  assert.equal(piede({ ...org, cinque_mille: 'no', iban: null }).testo.includes('5 per mille'), false);
  assert.match(html('Ciao', p, { logo: 'https://x.it/logo' }), /<img src="https:\/\/x.it\/logo"/);
  assert.doesNotMatch(html('Ciao', p, { logo: 'javascript:1' }), /<img/);
});

test('agenda: promemoria validato, compleanni, promesse aperte, eventi del mese', () => {
  const p = validaPromemoria({ quando: '2026-12-23', ora: '15:30', motivi: ['chiedere', 'promessa', 'inventato'], circa: '50', nota: ' chiamare dopo pranzo ' }, centesimi);
  assert.deepEqual(p, { quando: '2026-12-23', ora: '15:30', motivi: '["chiedere","promessa"]', circa_cent: 5000, nota: 'chiamare dopo pranzo', canale: null });
  assert.throws(() => validaPromemoria({ quando: '2026-12-23', motivi: [] }, centesimi), /almeno un motivo/);
  assert.throws(() => validaPromemoria({ quando: '2026-12-23', ora: '25:00', motivi: ['altro'] }, centesimi), /Ora non valida/);
  assert.deepEqual(compleanno('1960-12-25', '2026-12-22'), { data: '2026-12-25', anni: 66, tra: 3 });
  assert.deepEqual(compleanno('1960-01-02', '2026-12-30'), { data: '2027-01-02', anni: 67, tra: 3 });
  assert.equal(compleanno('2000-02-29', '2027-02-25').data, '2027-02-28');
  assert.equal(compleanno('1960-06-01', '2026-12-22'), null);
  const aperte = promesseAperte([{ donatore_id: 1, esito: 'promessa', data: '2026-11-01' }, { donatore_id: 2, esito: 'promessa', data: '2026-11-01' }, { donatore_id: 3, esito: 'promessa', data: '2026-01-01' }],
    [{ donatore_id: 2, data: '2026-11-10', annullata: 0 }], '2026-12-22');
  assert.deepEqual(aperte.map(x => x.donatore_id), [1]);
  const m = motiviIn({ segmento: 'a_rischio', motivo_segmento: 'Ha donato l\'anno scorso' }, { donatore: { data_nascita: '1960-12-22' }, promesse: [{ importo: '50,00 €', data: '2026-11-01' }], campagne: [{ nome: 'Panettoni' }], oggi: '2026-12-22' });
  assert.deepEqual(m.map(x => x.chiave), ['rinnovo', 'compleanno', 'promessa', 'campagna']);
  assert.match(m[1].testo, /Compie 66 anni oggi/);
  const e = eventiMese('2026-12', { promemoria: [{ id: 1, quando: '2026-12-23', ora: '15:30', motivi: '["chiedere"]', chi: 'Anna', donatore_id: 1 }, { id: 2, quando: '2027-01-02', motivi: '[]' }],
    scadenze: [{ data: '2026-12-23', cosa: 'Ringraziare' }], campagne: [{ nome: 'P', dal: '2026-12-01', al: '2027-01-06' }], donatori: [{ id: 9, chi: 'Bea', data_nascita: '1990-12-31' }] });
  assert.deepEqual(e.map(x => `${x.data} ${x.tipo}`), ['2026-12-01 campagna', '2026-12-23 contatto', '2026-12-23 scadenza', '2026-12-31 compleanno']);
});

test('calendario .ics: giorni interi, ore a Roma, caratteri speciali, righe piegate', () => {
  const t = ics('Amici Finti; ODV', [{ uid: 'p1@jazzdonor', data: '2026-12-23', ora: '15:30', titolo: 'Chiamare Anna, chiedere', descrizione: 'riga 1\nriga 2' },
    { uid: 's1@jazzdonor', data: '2026-12-31', titolo: 'x'.repeat(200) }], new Date('2026-12-22T10:00:00Z'));
  assert.match(t, /^BEGIN:VCALENDAR\r\n/); assert.match(t, /END:VCALENDAR\r\n$/);
  assert.match(t, /X-WR-CALNAME:Amici Finti\\; ODV/);
  assert.match(t, /DTSTART;TZID=Europe\/Rome:20261223T153000\r\nDTEND;TZID=Europe\/Rome:20261223T160000/);
  assert.match(t, /SUMMARY:Chiamare Anna\\, chiedere/); assert.match(t, /DESCRIPTION:riga 1\\nriga 2/);
  assert.match(t, /DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101/);
  assert.ok(t.split('\r\n').every(r => r.length <= 75));
  assert.match(t, /DTSTAMP:20261222T100000Z/);
  assert.match(ics('x', [{ uid: 'u', data: '2026-12-23', ora: '23:50', titolo: 'tardi' }]), /DTEND;TZID=Europe\/Rome:20261223T235900/);
});

test('email marketing: segnaposto, testo ricco, lingua, sequenze, sollecito', () => {
  const m = componi({ oggetto: 'Per {campagna}', testo: 'Ciao {nome} {cognome}, ultimo dono {ultimo_dono} del {ultima_data}, nel {totale_anno}. {sconosciuto}' },
    { ente: ODV, donatore: anna, storia: { ultima: { importo_cent: 2500, data: '2026-11-03' }, totale_anno_cent: 7000 }, campagna: { nome: 'Pulmino', url: 'https://x.it/c' } });
  assert.equal(m.oggetto, 'Per Pulmino');
  assert.match(m.testo, /Ciao Anna Finta, ultimo dono 25,00 € del 03\/11\/2026, nel 70,00 €\. \{sconosciuto\}/);
  assert.equal(ricco('**a** <b>'), '<p><strong>a</strong> &lt;b&gt;</p>');
  assert.equal(ricco('[x](javascript:alert(1))'), '<p>[x](javascript:alert(1))</p>'); // solo link http
  assert.equal(semplice('**a** [b](https://c.it)'), 'a b (https://c.it)');
  const modelli = [{ nome: 'Grazie', lingua: 'it', id: 1 }, { nome: 'Grazie', lingua: 'en', id: 2 }];
  assert.equal(modelloPer(modelli, 'Grazie', 'en').id, 2);
  assert.equal(modelloPer(modelli, 'Grazie', 'de').id, 1);
  assert.equal(modelloPer(modelli, 'Altro', 'it'), null);
  assert.equal(passoDovuto([{ giorni: 0 }], '2026-12-22', 0, '2026-12-22'), 0);
  assert.equal(passoDovuto([{ giorni: 0 }], '2026-12-22', 1, '2026-12-30'), -1);
  assert.equal(puoRicevere({ email: 'a@b.it' }, 'sollecito').ok, true);
  assert.equal(puoRicevere({ email: 'a@b.it', opposto_marketing: 1 }, 'sollecito').ok, false);
});

test('cerca donatori: motivi e punteggio dei vicini, scheda da un risultato', async () => {
  const { motiviProspect, daRisultato } = await import('./prospect.js');
  const v = motiviProspect({ fonte_dato: 'modulo', consenso_email: 1, messaggi: 2, campagne: [{ nome: 'Pulmino', stato: 'volontario' }, { nome: 'Cena', stato: 'no' }] });
  assert.deepEqual(v.motivi, ['Campagna Pulmino: fa il volontario', 'Ti ha scritto 2 volte', 'Ha lasciato i contatti dal sito', 'Può ricevere appelli']);
  assert.equal(v.punti, 8);
  assert.equal(motiviProspect({}).punti, 0);
  assert.deepEqual(daRisultato({ titolo: 'Fondazione Finta Onlus', tipo: 'azienda' }), { tipo: 'azienda', ragione_sociale: 'Fondazione Finta Onlus' });
  assert.deepEqual(daRisultato({ titolo: 'Maria Rosa Finta', tipo: 'persona' }), { tipo: 'persona', nome: 'Maria', cognome: 'Rosa Finta' });
});

test('posta: il mittente con accenti o virgole resta intero', async () => {
  const { costruisciEmail } = await import('./posta.js');
  const da = s => costruisciEmail({ da: s, a: 'x@esempio.it', oggetto: 'Prova', testo: 'ciao' }).split('\r\n')[0];
  assert.equal(da('Amici, ODV <a@esempio.it>'), 'From: "Amici, ODV" <a@esempio.it>');
  assert.match(da('Città Aperta <a@esempio.it>'), /^From: =\?UTF-8\?B\?[A-Za-z0-9+\/=]+\?= <a@esempio\.it>$/);
  assert.equal(da('a@esempio.it'), 'From: a@esempio.it');
  assert.equal(da('Nome\r\nBcc: x@y.it <a@esempio.it>'), 'From: "Nome Bcc: x@y.it" <a@esempio.it>');
});
