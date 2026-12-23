// JazzDonor, il Worker: API sotto /api, il resto sono i file dell'interfaccia (asset statici).
// Accesso, utenti, inviti e smistamento come JazzAsso (che li ha presi da JazzGrant).
import { Errore } from '../logica/errore.js';
import { centesimi, formatoEuro } from '../logica/importi.js';
import { normaCf, cfValido, cfNumericoValido } from '../logica/cf.js';
import { TIPI, FORME, CINQUE_MILLE, tipo as tipoEnte, puoComunicareAde } from '../logica/ente.js';
import { TIPI_CAMPO, chiaveDi, pulisciExtra, eta } from '../logica/campi.js';
import { METODI, validaDonazione, prossimaRicevuta, testoRicevuta, nomeDonatore, tracciabile } from '../logica/ricevute.js';
import { fileAde, selezione } from '../logica/ade.js';
import { VOCI, validaSpesa, rendiconto, scadenze5x1000 } from '../logica/cinquemille.js';
import { calcolaScadenze } from '../logica/scadenze.js';
import { punteggi, daContattare, SEGMENTI } from '../logica/rfm.js';
import { puoRicevere, componi, html, piede, semplice, modelloPer, passoDovuto, TIPI_EMAIL, SEGNAPOSTO } from '../logica/email.js';
import { FONTI, DOMANDE, controllaUso, bilanciamentoCompleto } from '../logica/fonti.js';
import { leggiRubrica, confronta } from '../logica/rubrica.js';
import { donatoriDaCsv } from '../logica/importa.js';
import { simili, unione } from '../logica/doppioni.js';
import { motiviProspect, daRisultato } from '../logica/prospect.js';
import { firmatarioPer, inCorso, normaIban, ibanLeggibile } from '../logica/firme.js';
import { ics } from '../logica/ics.js';
import { validaPromemoria, motiviIn, promesseAperte, eventiMese, MOTIVI, CANALI } from '../logica/agenda.js';
import { valida, oggiRoma, piuGiorni, anno as annoDi } from '../logica/date.js';
import { invia } from './posta.js';
import * as auth from './auth.js';
import { cifra, decifra } from './segreti.js';
// Ogni chiamata esterna ha un tempo massimo: un servizio lento non tiene appesa la richiesta (chi passa un suo signal tiene il suo).
const fetch = (u, o = {}) => globalThis.fetch(u, { signal: AbortSignal.timeout(15000), ...o });
import { rotteInbox, sincronizzaTutto, invia as inviaInbox, documentiDa } from './inbox.js';

const json = (dati, stato = 200, headers = {}) => new Response(JSON.stringify(dati), { status: stato, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

// --- Controlli sui dati che arrivano dal browser ---
const testo = (v, nome, { max = 200, obbligatorio = false } = {}) => {
  const s = String(v ?? '').trim();
  if (obbligatorio && !s) throw new Errore(`Manca: ${nome}.`);
  if (s.length > max) throw new Errore(`${nome}: al massimo ${max} caratteri.`);
  return s || null;
};
const data = (v, nome, obbligatoria = false) => {
  if (!v) { if (obbligatoria) throw new Errore(`Manca la data: ${nome}.`); return null; }
  if (!valida(v)) throw new Errore(`Data non valida: ${nome}.`);
  return v;
};
const linkWeb = (v, nome) => { const s = String(v || '').trim(); if (!s) return null; if (!/^https?:\/\/[^\s]+$/.test(s)) throw new Errore(`${nome} deve iniziare con https://.`); return s.slice(0, 500); };
const scelta = (v, elenco, nome) => { if (!elenco.includes(v)) throw new Errore(`${nome} non valido.`); return v; };
const id = v => { const n = Number(v); if (!Number.isInteger(n) || n <= 0) throw new Errore('Identificativo non valido.'); return n; };
const importo = (v, nome = 'Importo', facoltativo = false) => {
  if (facoltativo && (v === '' || v == null)) return null;
  const c = centesimi(v); if (!Number.isInteger(c) || c <= 0) throw new Errore(`${nome}: scrivi un importo maggiore di zero, per esempio 25,00.`); return c;
};
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e || '');
const slugDi = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'ente';

// --- Rotte ---
const rotte = [];
const rotta = (metodo, schema, livello, f, opz = {}) => rotte.push({ metodo, re: new RegExp('^' + schema.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), livello, f, file: !!opz.file, modulo: !!opz.modulo, grezzo: !!opz.grezzo });

rotteInbox(rotta, { testo, scelta, id });

// Accesso
// Il primo account, fuori da questo computer, chiede il SEGRETO dell'installazione: chi trova il sito appena pubblicato non diventa amministratore.
const locale = url => ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
rotta('GET', '/api/auth/io', 'pubblico', async ({ db, utente, url }) => {
  const { n } = await db.prepare('SELECT count(*) AS n FROM utenti').first();
  return { utente, primo: n === 0, ...(n === 0 && !locale(url) && { codice: true }) };
});
const entra = async (ctx, utenteId, resta) => {
  const s = await auth.nuovaSessione(ctx.db, utenteId, resta);
  return json({ ok: true }, 200, { 'set-cookie': auth.cookie(s.token, s.maxAge, ctx.url.protocol === 'https:') });
};
rotta('POST', '/api/auth/primo', 'pubblico', async ctx => {
  if (!locale(ctx.url)) {
    if (!ctx.env.SEGRETO) throw new Errore('Prima imposta il segreto SEGRETO del server (vedi README).', 503);
    if (!await auth.uguali(ctx.corpo.codice, ctx.env.SEGRETO)) throw new Errore('Codice di installazione sbagliato: è il SEGRETO messo con wrangler secret put.', 403);
  }
  return entra(ctx, await auth.primoUtente(ctx.db, ctx.corpo), true);
});
rotta('POST', '/api/auth/entra', 'pubblico', async ctx => entra(ctx, await auth.accedi(ctx.db, ctx.corpo.email, ctx.corpo.password, ctx.req.headers.get('cf-connecting-ip') || 'locale'), !!ctx.corpo.resta));
rotta('POST', '/api/auth/invito', 'pubblico', async ctx => entra(ctx, await auth.accettaInvito(ctx.db, ctx.corpo), false));
// Cambiare password: serve quella attuale; le altre sessioni (altri computer) si chiudono, questa resta.
rotta('PUT', '/api/io/password', 'utente', async ({ db, utente, corpo, req }) => {
  const u = await db.prepare('SELECT hash FROM utenti WHERE id = ?').bind(utente.id).first();
  if (!await auth.verificaPassword(String(corpo.attuale || ''), u.hash)) throw new Errore('La password attuale non è giusta.', 403);
  auth.controllaPassword(corpo.nuova);
  const questa = await auth.sha(auth.leggiCookie(req) || '');
  await db.batch([db.prepare('UPDATE utenti SET hash = ? WHERE id = ?').bind(await auth.hashPassword(corpo.nuova), utente.id),
    db.prepare('DELETE FROM sessioni WHERE utente_id = ? AND hash != ?').bind(utente.id, questa)]);
  return { ok: true };
});
rotta('POST', '/api/auth/esci', 'pubblico', async ctx => {
  const t = auth.leggiCookie(ctx.req);
  if (t) await ctx.db.prepare('DELETE FROM sessioni WHERE hash = ?').bind(await auth.sha(t)).run();
  return json({ ok: true }, 200, { 'set-cookie': auth.cookie('', 0, ctx.url.protocol === 'https:') });
});

// Utenti e inviti: solo l'amministratore
rotta('GET', '/api/utenti', 'admin', async ({ db }) => {
  const { results } = await db.prepare(`SELECT u.id, u.email, u.nome, u.ruolo, u.attivo, u.ultimo_accesso,
    (SELECT json_group_array(org_id) FROM utenti_org WHERE utente_id = u.id) AS org FROM utenti u ORDER BY u.nome`).all();
  return results.map(u => ({ ...u, org: JSON.parse(u.org) }));
});
rotta('POST', '/api/inviti', 'admin', async ({ db, corpo, url }) => ({ link: `${url.origin}/invito?t=${await auth.creaInvito(db, corpo)}` }));
// Inviti non ancora usati: si vedono e si revocano (il link smette di funzionare).
rotta('GET', '/api/inviti', 'admin', async ({ db }) => (await db.prepare('SELECT id, email, ruolo, scade FROM inviti WHERE usato IS NULL AND scade > ? ORDER BY scade DESC').bind(Date.now()).all()).results);
rotta('DELETE', '/api/inviti/:iid', 'admin', async ({ db, p }) => { await db.prepare('DELETE FROM inviti WHERE id = ? AND usato IS NULL').bind(id(p.iid)).run(); return { ok: true }; });
rotta('PUT', '/api/utenti/:uid', 'admin', async ({ db, corpo, p, utente }) => {
  const uid = id(p.uid);
  if (uid === utente.id && (corpo.ruolo !== 'admin' || !corpo.attivo)) throw new Errore('Non puoi togliere a te stesso il ruolo di amministratore.');
  await db.batch([
    db.prepare('UPDATE utenti SET ruolo = ?, attivo = ? WHERE id = ?').bind(scelta(corpo.ruolo, ['admin', 'membro', 'lettore'], 'Ruolo'), corpo.attivo ? 1 : 0, uid),
    db.prepare('DELETE FROM utenti_org WHERE utente_id = ?').bind(uid),
    ...(corpo.org || []).map(o => db.prepare('INSERT INTO utenti_org (utente_id, org_id) VALUES (?, ?)').bind(uid, id(o))),
    ...(corpo.attivo ? [] : [db.prepare('DELETE FROM sessioni WHERE utente_id = ?').bind(uid)])]);
  return { ok: true };
});

// --- Organizzazioni. Le chiavi (rubrica, OpenCorporates) non tornano mai al browser: solo se ci sono. ---
const pubblica = o => {
  if (!o) return o;
  const { rubrica_chiave, chiave_opencorporates, calendario_token, modulo_token, ...resto } = o;
  const bil = o.bilanciamento ? JSON.parse(o.bilanciamento) : null;
  return { ...resto, rubrica_chiave: !!rubrica_chiave, chiave_opencorporates: !!chiave_opencorporates, bilanciamento: bil, bilanciamento_completo: bilanciamentoCompleto(bil),
    fonti_accese: JSON.parse(o.fonti_accese || '[]'), inviti: JSON.parse(o.inviti || '[]'), tipo_nome: tipoEnte(o).nome, forma_nome: FORME[o.forma]?.nome || null, ade: puoComunicareAde(o), art83: tipoEnte(o).art83 };
};
const enteInterno = o => ({ ...o, bilanciamento: o.bilanciamento ? JSON.parse(o.bilanciamento) : null, fonti_accese: JSON.parse(o.fonti_accese || '[]') });
const campiEnte = c => {
  const cf = normaCf(c.codice_fiscale);
  if (cf && !cfNumericoValido(cf) && !cfValido(cf)) throw new Errore("Codice fiscale dell'ente non valido.");
  const prov = String(c.provincia || '').trim().toUpperCase();
  if (prov && !/^[A-Z]{2}$/.test(prov)) throw new Errore('Provincia: due lettere, per esempio RM.');
  const email = (k, n) => { const e = String(c[k] || '').trim().toLowerCase(); if (e && !emailOk(e)) throw new Errore(`${n} non valida.`); return e || null; };
  return {
    nome: testo(c.nome, 'nome', { obbligatorio: true }), tipo: scelta(c.tipo || FORME[c.forma]?.tipo || 'altro', Object.keys(TIPI), 'Tipo di ente'), codice_fiscale: cf || null,
    forma: c.forma ? scelta(c.forma, Object.keys(FORME), 'Forma giuridica') : null, indirizzo: testo(c.indirizzo, 'indirizzo', { max: 300 }),
    sito: (() => { const s = String(c.sito || '').trim(); if (s && !/^https?:\/\//.test(s)) throw new Errore('Il sito deve iniziare con https://.'); return s.slice(0, 200) || null; })(),
    descrizione: testo(c.descrizione, 'descrizione', { max: 4000 }),
    iban: normaIban(c.iban), intestatario_iban: testo(c.intestatario_iban, 'intestatario', { max: 200 }), link_dona: linkWeb(c.link_dona, 'Il link per donare'),
    inviti: JSON.stringify((Array.isArray(c.inviti) ? c.inviti : []).filter(x => x?.testo || x?.url).slice(0, 5).map(x => ({ testo: testo(x.testo, 'testo del bottone', { obbligatorio: true, max: 40 }), url: linkWeb(x.url, 'Il link del bottone') || (() => { throw new Errore('Ogni bottone ha bisogno di un link.'); })() }))),
    colore_email: /^#[0-9a-f]{6}$/i.test(c.colore_email || '') ? c.colore_email : null, piede_5x1000: c.piede_5x1000 === false || c.piede_5x1000 === 0 ? 0 : 1,
    comune: testo(c.comune, 'comune', { max: 40 }), provincia: prov || null, runts_numero: testo(c.runts_numero, 'numero RUNTS', { max: 40 }),
    email_ade: email('email_ade', "Email per l'AdE"), requisiti_dl35: c.requisiti_dl35 === '' || c.requisiti_dl35 == null ? null : (+c.requisiti_dl35 ? 1 : 0),
    entrate_oltre_soglia: c.entrate_oltre_soglia ? 1 : 0, cinque_mille: scelta(c.cinque_mille || 'no', CINQUE_MILLE, '5 per mille'),
    mittente_nome: testo(c.mittente_nome, 'nome del mittente', { max: 100 }), mittente_email: email('mittente_email', 'Email del mittente'), firma: testo(c.firma, 'firma', { max: 500 }),
  };
};
rotta('GET', '/api/org', 'utente', async ({ db, utente }) => {
  const { results } = utente.ruolo === 'admin'
    ? await db.prepare('SELECT * FROM organizzazioni ORDER BY nome').all()
    : await db.prepare('SELECT o.* FROM organizzazioni o JOIN utenti_org uo ON uo.org_id = o.id WHERE uo.utente_id = ? ORDER BY o.nome').bind(utente.id).all();
  return results.map(pubblica);
});
rotta('POST', '/api/org', 'admin', async ({ db, corpo }) => {
  const c = campiEnte(corpo); let slug = slugDi(c.nome), n = 1;
  while (await db.prepare('SELECT 1 FROM organizzazioni WHERE slug = ?').bind(slug).first()) slug = `${slugDi(c.nome)}-${++n}`;
  const k = Object.keys(c);
  const o = await db.prepare(`INSERT INTO organizzazioni (slug, ${k.join(', ')}) VALUES (?, ${k.map(() => '?').join(', ')}) RETURNING *`).bind(slug, ...Object.values(c)).first();
  return pubblica(o);
});
rotta('PUT', '/api/org/:slug', 'admin', async ({ db, corpo, org }) => {
  const c = campiEnte(corpo);
  await db.prepare(`UPDATE organizzazioni SET ${Object.keys(c).map(k => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...Object.values(c), org.id).run();
  return pubblica(await db.prepare('SELECT * FROM organizzazioni WHERE id = ?').bind(org.id).first());
});

// --- Donatori ---
const campiDonatore = c => {
  const t = scelta(c.tipo || 'persona', ['persona', 'azienda'], 'Tipo di donatore');
  const d = { tipo: t, nome: testo(c.nome, 'nome', { max: 100 }) || '', cognome: testo(c.cognome, 'cognome', { max: 100 }) || '', ragione_sociale: testo(c.ragione_sociale, 'ragione sociale') };
  if (t === 'persona' && !d.nome && !d.cognome) throw new Errore('Scrivi almeno nome o cognome.');
  if (t === 'azienda' && !d.ragione_sociale) throw new Errore('Scrivi la ragione sociale.');
  const cf = normaCf(c.codice_fiscale);
  if (cf && !cfValido(cf)) throw new Errore('Codice fiscale non valido: controlla i 16 caratteri (o le 11 cifre per le aziende).');
  const email = String(c.email || '').trim().toLowerCase();
  if (email && !emailOk(email)) throw new Errore('Email non valida.');
  return { ...d, codice_fiscale: cf || null, email: email || null, telefono: testo(c.telefono, 'telefono', { max: 40 }), indirizzo: testo(c.indirizzo, 'indirizzo', { max: 300 }),
    note: testo(c.note, 'note', { max: 2000 }), fonte_dato: scelta(c.fonte_dato || 'donazione', ['donazione', 'evento', 'modulo', 'rubrica', 'importazione', 'ricerca', 'altro'], 'Fonte del dato'),
    informativa: data(c.informativa, 'informativa'), consenso_email: c.consenso_email ? 1 : 0, consenso_data: c.consenso_email ? (data(c.consenso_data, 'consenso') || oggiRoma()) : null,
    opposto_marketing: c.opposto_marketing ? 1 : 0, opposto_ade: c.opposto_ade ? 1 : 0,
    telefono_casa: testo(c.telefono_casa, 'telefono di casa', { max: 40 }), data_nascita: data(c.data_nascita, 'nascita'), citta: testo(c.citta, 'città', { max: 100 }),
    nazione: testo(c.nazione, 'nazione', { max: 60 }), lingua: scelta(c.lingua || 'it', LINGUE, 'Lingua'), motivazione: testo(c.motivazione, 'perché dona', { max: 2000 }) };
};
const LINGUE = ['it', 'en', 'fr', 'de', 'es', 'pt'];
const campiDi = async (db, org) => (await db.prepare('SELECT * FROM campi WHERE org_id = ? ORDER BY ordine, id').bind(org.id).all()).results;
const donatoreDi = async (db, org, did) => {
  const d = await db.prepare('SELECT * FROM donatori WHERE id = ? AND org_id = ?').bind(id(did), org.id).first();
  if (!d) throw new Errore('Donatore non trovato.', 404); return d;
};
rotta('GET', '/api/org/:slug/donatori', 'utente', async ({ db, org }) => (await db.prepare(`SELECT d.*,
  (SELECT COALESCE(SUM(importo_cent), 0) FROM donazioni WHERE donatore_id = d.id AND annullata = 0) AS totale_cent,
  (SELECT count(*) FROM donazioni WHERE donatore_id = d.id AND annullata = 0) AS doni, (SELECT MAX(data) FROM donazioni WHERE donatore_id = d.id AND annullata = 0) AS ultimo
  FROM donatori d WHERE d.org_id = ? ORDER BY d.cognome, d.nome, d.ragione_sociale`).bind(org.id).all()).results.map(({ token_opposizione, ...d }) => ({ ...d, extra: JSON.parse(d.extra || '{}'), eta: eta(d.data_nascita, oggiRoma()) })));
rotta('POST', '/api/org/:slug/donatori', 'scrive', async ({ db, org, corpo }) => {
  const c = { ...campiDonatore(corpo), extra: JSON.stringify(pulisciExtra(await campiDi(db, org), corpo.extra)) }, k = Object.keys(c);
  if (c.codice_fiscale && await db.prepare('SELECT 1 FROM donatori WHERE org_id = ? AND codice_fiscale = ?').bind(org.id, c.codice_fiscale).first()) throw new Errore('Esiste già un donatore con questo codice fiscale.', 409);
  const r = await db.prepare(`INSERT INTO donatori (org_id, token_opposizione, ${k.join(', ')}) VALUES (?, ?, ${k.map(() => '?').join(', ')}) RETURNING id`).bind(org.id, auth.token(), ...Object.values(c)).first();
  await iscriviAuto(db, org.id, r.id, 'nuovo_donatore');
  return r;
});
rotta('GET', '/api/org/:slug/donatori/:did', 'utente', async ({ db, org, p }) => {
  const { token_opposizione, ...d } = await donatoreDi(db, org, p.did);
  const q = s => db.prepare(s).bind(d.id);
  const [don, con, arr, em, msg] = await db.batch([
    q('SELECT x.*, c.nome AS campagna FROM donazioni x LEFT JOIN campagne c ON c.id = x.campagna_id WHERE x.donatore_id = ? ORDER BY x.data DESC, x.id DESC'),
    q('SELECT * FROM contatti WHERE donatore_id = ? ORDER BY data DESC, id DESC'), q('SELECT * FROM arricchimenti WHERE donatore_id = ? ORDER BY raccolto DESC'),
    q('SELECT id, tipo, oggetto, stato, quando FROM email WHERE donatore_id = ? ORDER BY id DESC LIMIT 20'),
    q("SELECT filo, max(data) AS data, count(*) AS n, sum(letto = 0 AND verso = 'entra') AS da_leggere, coalesce(min(CASE WHEN canale != 'jazz' THEN canale END), 'jazz') AS fonte, max(oggetto) AS oggetto FROM messaggi WHERE donatore_id = ? GROUP BY filo ORDER BY data DESC LIMIT 10")]);
  const coll = (await db.prepare('SELECT c.id, c.nome, cd.stato FROM campagna_donatori cd JOIN campagne c ON c.id = cd.campagna_id WHERE cd.donatore_id = ?').bind(d.id).all()).results;
  const campagne = [...new Map([...don.results.filter(x => x.campagna_id && !x.annullata).map(x => [x.campagna_id, { id: x.campagna_id, nome: x.campagna, ha_donato: true }]),
    ...coll.map(x => [x.id, { ...x, stato_nome: STATI_CAMPAGNA[x.stato] }])]).values()].map(x => ({ ...x, ha_donato: don.results.some(y => y.campagna_id === x.id && !y.annullata) }));
  return { ...d, extra: JSON.parse(d.extra || '{}'), eta: eta(d.data_nascita, oggiRoma()), donazioni: don.results, contatti: con.results, arricchimenti: arr.results, email_inviate: em.results, conversazioni: msg.results, campagne };
});
rotta('PUT', '/api/org/:slug/donatori/:did', 'scrive', async ({ db, org, p, corpo }) => {
  const d = await donatoreDi(db, org, p.did), c = { ...campiDonatore(corpo), extra: JSON.stringify(pulisciExtra(await campiDi(db, org), corpo.extra)) };
  if (d.persona_rubrica_id) { delete c.nome; delete c.cognome; delete c.email; delete c.telefono; } // li tiene la rubrica di JazzAsso
  await db.prepare(`UPDATE donatori SET ${Object.keys(c).map(k => `${k} = ?`).join(', ')}, aggiornato = datetime('now') WHERE id = ?`).bind(...Object.values(c), d.id).run();
  return { ok: true };
});
rotta('DELETE', '/api/org/:slug/donatori/:did', 'scrive', async ({ db, org, p }) => {
  const d = await donatoreDi(db, org, p.did);
  if (await db.prepare('SELECT 1 FROM donazioni WHERE donatore_id = ? AND ricevuta IS NOT NULL').bind(d.id).first())
    throw new Errore('Ha ricevute emesse: vanno conservate 10 anni. Puoi segnare l\'opposizione alle comunicazioni.', 409);
  await db.batch([db.prepare('DELETE FROM donazioni WHERE donatore_id = ?').bind(d.id), db.prepare('DELETE FROM rimborsi WHERE donatore_id = ?').bind(d.id), db.prepare('DELETE FROM donatori WHERE id = ?').bind(d.id)]);
  return { ok: true };
});
// Doppioni: si controllano prima di creare una scheda e si uniscono due schede in una.
const tuttiDonatori = async (db, org) => (await db.prepare('SELECT id, tipo, nome, cognome, ragione_sociale, codice_fiscale, email, telefono, telefono_casa FROM donatori WHERE org_id = ?').bind(org.id).all()).results;
const conNomi = (lista, tutti) => lista.map(s => { const d = tutti.find(x => x.id === s.id); return { ...s, nome: nomeDonatore(d), email: d.email }; });
rotta('POST', '/api/org/:slug/donatori/doppioni', 'utente', async ({ db, org, corpo }) => { const tutti = await tuttiDonatori(db, org); return conNomi(simili({ tipo: 'persona', ...corpo }, tutti), tutti); });
rotta('GET', '/api/org/:slug/donatori/:did/doppioni', 'utente', async ({ db, org, p }) => { const d = await donatoreDi(db, org, p.did), tutti = await tuttiDonatori(db, org); return conNomi(simili(d, tutti), tutti); });
rotta('POST', '/api/org/:slug/donatori/:did/unisci', 'scrive', async ({ db, org, p, corpo }) => {
  const tieni = await donatoreDi(db, org, p.did), togli = await donatoreDi(db, org, corpo.altro_id), v = unione(tieni, togli);
  const sposta = tab => db.prepare(`UPDATE ${tab} SET donatore_id = ?1 WHERE donatore_id = ?2`).bind(tieni.id, togli.id);
  await db.batch([...['donazioni', 'rimborsi', 'contatti', 'email', 'arricchimenti', 'promemoria', 'messaggi'].map(sposta),
    db.prepare('INSERT OR IGNORE INTO campagna_donatori (campagna_id, donatore_id, stato, nota, aggiunto) SELECT campagna_id, ?1, stato, nota, aggiunto FROM campagna_donatori WHERE donatore_id = ?2').bind(tieni.id, togli.id),
    db.prepare('DELETE FROM donatori WHERE id = ?').bind(togli.id),
    db.prepare(`UPDATE donatori SET ${Object.keys(v).map(k => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...Object.values(v), tieni.id)]);
  return { ok: true };
});

rotta('POST', '/api/org/:slug/donatori/importa', 'scrive', async ({ db, org, corpo }) => {
  const esistenti = (await db.prepare('SELECT nome, cognome, ragione_sociale, codice_fiscale, email FROM donatori WHERE org_id = ?').bind(org.id).all()).results;
  const r = donatoriDaCsv(testo(corpo.csv, 'file', { max: 2e6, obbligatorio: true }), esistenti);
  if (corpo.prova) return { ...r, importati: 0, da_importare: r.donatori.length };
  const col = ['tipo', 'nome', 'cognome', 'ragione_sociale', 'codice_fiscale', 'email', 'telefono', 'telefono_casa', 'data_nascita', 'indirizzo', 'citta', 'nazione', 'lingua', 'motivazione', 'consenso_email'];
  await db.batch(r.donatori.map(d => db.prepare(`INSERT INTO donatori (org_id, token_opposizione, fonte_dato, consenso_data, ${col.join(', ')}) VALUES (?, ?, 'importazione', ?, ${col.map(() => '?').join(', ')})`)
    .bind(org.id, crypto.randomUUID().replace(/-/g, ''), d.consenso_email ? oggiRoma() : null, ...col.map(k => d[k] ?? null))));
  return { importati: r.donatori.length, errori: r.errori, doppioni: r.doppioni };
});

// --- Donazioni e ricevute ---
rotta('GET', '/api/org/:slug/donazioni', 'utente', async ({ db, org, url }) => {
  const anno = +(url.searchParams.get('anno') || annoDi(oggiRoma()));
  return (await db.prepare(`SELECT x.*, d.tipo AS donatore_tipo, d.nome, d.cognome, d.ragione_sociale, c.nome AS campagna FROM donazioni x JOIN donatori d ON d.id = x.donatore_id
    LEFT JOIN campagne c ON c.id = x.campagna_id WHERE x.org_id = ? AND x.anno = ? ORDER BY x.data DESC, x.id DESC`).bind(org.id, anno).all()).results
    .map(x => ({ ...x, chi: nomeDonatore({ tipo: x.donatore_tipo, nome: x.nome, cognome: x.cognome, ragione_sociale: x.ragione_sociale }), tracciabile: tracciabile(x.metodo) }));
});
rotta('POST', '/api/org/:slug/donazioni', 'scrive', async ({ db, org, corpo }) => {
  const d = await donatoreDi(db, org, corpo.donatore_id);
  const x = { importo_cent: importo(corpo.importo), data: data(corpo.data, 'donazione', true), metodo: corpo.metodo };
  validaDonazione(x);
  const camp = corpo.campagna_id ? id(corpo.campagna_id) : null;
  if (camp && !await db.prepare('SELECT 1 FROM campagne WHERE id = ? AND org_id = ?').bind(camp, org.id).first()) throw new Errore('Campagna non trovata.');
  const anno = annoDi(x.data);
  // Il numero si calcola dentro l'INSERT: due richieste insieme non prendono lo stesso numero (UNIQUE fa da rete).
  const r = await db.prepare(`INSERT INTO donazioni (org_id, donatore_id, campagna_id, importo_cent, data, anno, metodo, note, citta, nazione, luogo, ricevuta)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?10, ?11, ?12, CASE WHEN ?9 THEN (SELECT COALESCE(MAX(ricevuta), 0) + 1 FROM donazioni WHERE org_id = ?1 AND anno = ?6) END) RETURNING id, ricevuta, anno`)
    .bind(org.id, d.id, camp, x.importo_cent, x.data, anno, x.metodo, testo(corpo.note, 'note', { max: 500 }), corpo.ricevuta === false ? 0 : 1,
      testo(corpo.citta, 'città', { max: 100 }), testo(corpo.nazione, 'nazione', { max: 60 }), testo(corpo.luogo, 'luogo', { max: 200 })).first();
  await iscriviAuto(db, org.id, d.id, 'dopo_donazione');
  return { ...r, avviso: tracciabile(x.metodo) ? null : 'Donazione non tracciabile: la ricevuta dirà che non dà diritto a detrazioni o deduzioni.' };
});
const donazioneDi = async (db, org, xid) => {
  const x = await db.prepare('SELECT * FROM donazioni WHERE id = ? AND org_id = ?').bind(id(xid), org.id).first();
  if (!x) throw new Errore('Donazione non trovata.', 404); return x;
};
rotta('GET', '/api/org/:slug/donazioni/:xid', 'utente', async ({ db, org, p }) => {
  const x = await donazioneDi(db, org, p.xid), d = await donatoreDi(db, org, x.donatore_id);
  return { ...x, chi: nomeDonatore(d), donatore: { ...d, token_opposizione: undefined }, ente: pubblica(org), righe: testoRicevuta(org, d, x), firmatario: await firmaPer(db, org, 'ricevute') };
});
rotta('POST', '/api/org/:slug/donazioni/:xid/annulla', 'scrive', async ({ db, org, p }) => {
  const x = await donazioneDi(db, org, p.xid);
  await db.prepare('UPDATE donazioni SET annullata = 1 WHERE id = ?').bind(x.id).run();
  return { ok: true };
});
rotta('POST', '/api/org/:slug/donazioni/:xid/ringraziato', 'scrive', async ({ db, org, p }) => {
  const x = await donazioneDi(db, org, p.xid);
  await db.prepare("UPDATE donazioni SET ringraziato = ? WHERE id = ?").bind(oggiRoma(), x.id).run();
  return { ok: true };
});
rotta('POST', '/api/org/:slug/rimborsi', 'scrive', async ({ db, org, corpo }) => {
  const d = await donatoreDi(db, org, corpo.donatore_id), quando = data(corpo.data, 'rimborso', true);
  const ae = Number(corpo.anno_erogazione);
  if (!Number.isInteger(ae) || ae > annoDi(quando) || annoDi(quando) - ae > 15) throw new Errore('Anno della donazione rimborsata non valido (al massimo 15 anni prima).');
  await db.prepare('INSERT INTO rimborsi (org_id, donatore_id, anno_erogazione, anno_rimborso, importo_cent, data) VALUES (?, ?, ?, ?, ?, ?)').bind(org.id, d.id, ae, annoDi(quando), importo(corpo.importo), quando).run();
  return { ok: true };
});

// --- Campagne e raccolte pubbliche ---
const campiCampagna = c => ({ nome: testo(c.nome, 'nome', { obbligatorio: true }), obiettivo_cent: importo(c.obiettivo, 'Obiettivo', true),
  dal: data(c.dal, 'inizio'), al: data(c.al, 'fine'), pubblica: c.pubblica ? 1 : 0, pagina: c.pagina ? 1 : 0, descrizione: testo(c.descrizione, 'descrizione', { max: 2000 }),
  tipo: scelta(c.tipo || 'altro', Object.keys(TIPI_CAMPAGNA), 'Tipo di campagna'), luogo: testo(c.luogo, 'luogo', { max: 300 }), citta: testo(c.citta, 'città', { max: 100 }),
  partner: testo(c.partner, 'partner', { max: 1000 }), volontari: c.volontari === '' || c.volontari == null ? null : (Number.isInteger(+c.volontari) && +c.volontari >= 0 ? +c.volontari : (() => { throw new Errore('Volontari: un numero intero.'); })()),
  costo_volontari_cent: importo(c.costo_volontari, 'Costo dei volontari', true), oggetto: testo(c.oggetto, 'oggetto', { max: 500 }), premi: testo(c.premi, 'premi', { max: 2000 }), note: testo(c.note, 'note', { max: 10000 }) });
const TIPI_CAMPAGNA = { banchetto: 'Banchetto in piazza', evento: 'Evento o cena', online: 'Raccolta online', lettera: 'Lettera o email', telefono: 'Campagna telefonica', lasciti: 'Lasciti', aziende: 'Aziende', cinque_mille: '5 per mille', altro: 'Altro' };
rotta('GET', '/api/org/:slug/campagne', 'utente', async ({ db, org }) => (await db.prepare(`SELECT c.*,
  (SELECT COALESCE(SUM(importo_cent), 0) FROM donazioni WHERE campagna_id = c.id AND annullata = 0) AS raccolto_cent,
  (SELECT count(DISTINCT donatore_id) FROM donazioni WHERE campagna_id = c.id AND annullata = 0) AS donatori,
  (SELECT COALESCE(SUM(importo_cent), 0) FROM spese_campagna WHERE campagna_id = c.id) AS spese_cent
  FROM campagne c WHERE c.org_id = ? ORDER BY COALESCE(c.dal, '9999') DESC, c.id DESC`).bind(org.id).all()).results);
rotta('POST', '/api/org/:slug/campagne', 'scrive', async ({ db, org, corpo }) => {
  const c = campiCampagna(corpo), k = Object.keys(c);
  return db.prepare(`INSERT INTO campagne (org_id, ${k.join(', ')}) VALUES (?, ${k.map(() => '?').join(', ')}) RETURNING id`).bind(org.id, ...Object.values(c)).first();
});
const campagnaDi = async (db, org, cid) => {
  const c = await db.prepare('SELECT * FROM campagne WHERE id = ? AND org_id = ?').bind(id(cid), org.id).first();
  if (!c) throw new Errore('Campagna non trovata.', 404); return c;
};
rotta('PUT', '/api/org/:slug/campagne/:cid', 'scrive', async ({ db, org, p, corpo }) => {
  const c = await campagnaDi(db, org, p.cid), v = campiCampagna(corpo);
  await db.prepare(`UPDATE campagne SET ${Object.keys(v).map(k => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...Object.values(v), c.id).run();
  return { ok: true };
});
// Il prospetto della raccolta: entrate e spese dell'evento, da mettere nel bilancio (art. 87 c.6 CTS).
const STATI_CAMPAGNA = { da_contattare: 'Da contattare', contattato: 'Contattato', aderisce: 'Aderisce', volontario: 'Volontario', no: 'Non partecipa' };
rotta('POST', '/api/org/:slug/campagne/:cid/donatori', 'scrive', async ({ db, org, p, corpo }) => {
  const c = await campagnaDi(db, org, p.cid), ids = [...new Set((Array.isArray(corpo.donatori) ? corpo.donatori : []).map(id))].slice(0, 500);
  if (!ids.length) throw new Errore('Scegli almeno un donatore.');
  const ok = (await db.prepare('SELECT id FROM donatori WHERE org_id = ? AND id IN (SELECT value FROM json_each(?))').bind(org.id, JSON.stringify(ids)).all()).results.map(x => x.id);
  const stato = scelta(corpo.stato || 'da_contattare', Object.keys(STATI_CAMPAGNA), 'Stato');
  if (ok.length) await db.batch(ok.map(d => db.prepare('INSERT OR IGNORE INTO campagna_donatori (campagna_id, donatore_id, stato) VALUES (?, ?, ?)').bind(c.id, d, stato)));
  return { aggiunti: ok.length };
});
rotta('PUT', '/api/org/:slug/campagne/:cid/donatori/:did', 'scrive', async ({ db, org, p, corpo }) => {
  const c = await campagnaDi(db, org, p.cid);
  await db.prepare('UPDATE campagna_donatori SET stato = ?, nota = ? WHERE campagna_id = ? AND donatore_id = ?')
    .bind(scelta(corpo.stato, Object.keys(STATI_CAMPAGNA), 'Stato'), testo(corpo.nota, 'nota', { max: 500 }), c.id, id(p.did)).run();
  return { ok: true };
});
rotta('DELETE', '/api/org/:slug/campagne/:cid/donatori/:did', 'scrive', async ({ db, org, p }) => {
  const c = await campagnaDi(db, org, p.cid);
  await db.prepare('DELETE FROM campagna_donatori WHERE campagna_id = ? AND donatore_id = ?').bind(c.id, id(p.did)).run();
  return { ok: true };
});
rotta('GET', '/api/org/:slug/campagne/:cid', 'utente', async ({ db, org, p }) => {
  const c = await campagnaDi(db, org, p.cid);
  const [don, sp] = await db.batch([
    db.prepare(`SELECT x.id, x.data, x.importo_cent, x.metodo, d.tipo, d.nome, d.cognome, d.ragione_sociale FROM donazioni x JOIN donatori d ON d.id = x.donatore_id
      WHERE x.campagna_id = ? AND x.annullata = 0 ORDER BY x.data`).bind(c.id),
    db.prepare('SELECT * FROM spese_campagna WHERE campagna_id = ? ORDER BY data, id').bind(c.id)]);
  const entrate = don.results.reduce((t, x) => t + x.importo_cent, 0), spese = sp.results.reduce((t, x) => t + x.importo_cent, 0);
  const coll = (await db.prepare('SELECT cd.stato, cd.nota, d.id, d.tipo, d.nome, d.cognome, d.ragione_sociale, d.email, d.telefono FROM campagna_donatori cd JOIN donatori d ON d.id = cd.donatore_id WHERE cd.campagna_id = ? ORDER BY d.cognome, d.nome, d.ragione_sociale').bind(c.id).all()).results;
  return { ...c, collegati: coll.map(x => ({ ...x, chi: nomeDonatore(x) })), stati: STATI_CAMPAGNA, tipo_nome: TIPI_CAMPAGNA[c.tipo], firmatario: await firmaPer(db, org, 'documenti'), ente: pubblica(org), donazioni: don.results.map(x => ({ ...x, chi: nomeDonatore(x) })), spese: sp.results, entrate_cent: entrate, spese_cent: spese, saldo_cent: entrate - spese };
});
rotta('POST', '/api/org/:slug/campagne/:cid/spese', 'scrive', async ({ db, org, p, corpo }) => {
  const c = await campagnaDi(db, org, p.cid);
  await db.prepare('INSERT INTO spese_campagna (campagna_id, data, descrizione, importo_cent) VALUES (?, ?, ?, ?)')
    .bind(c.id, data(corpo.data, 'spesa', true), testo(corpo.descrizione, 'descrizione', { obbligatorio: true }), importo(corpo.importo)).run();
  return { ok: true };
});
rotta('DELETE', '/api/org/:slug/campagne/:cid/spese/:sid', 'scrive', async ({ db, org, p }) => {
  const c = await campagnaDi(db, org, p.cid);
  await db.prepare('DELETE FROM spese_campagna WHERE id = ? AND campagna_id = ?').bind(id(p.sid), c.id).run();
  return { ok: true };
});

// --- Comunicazione all'AdE ---
const datiAde = async (db, org, anno) => {
  const [d, x, r] = await db.batch([db.prepare('SELECT * FROM donatori WHERE org_id = ?').bind(org.id),
    db.prepare('SELECT * FROM donazioni WHERE org_id = ? AND anno = ?').bind(org.id, anno), db.prepare('SELECT * FROM rimborsi WHERE org_id = ? AND anno_rimborso = ?').bind(org.id, anno)]);
  return [d.results, x.results, r.results];
};
const annoParam = v => { const a = Number(v); if (!Number.isInteger(a) || a < 2023 || a > 2100) throw new Errore('Anno non valido (dal 2023).'); return a; };
rotta('GET', '/api/org/:slug/ade/:anno', 'utente', async ({ db, org, p }) => {
  const anno = annoParam(p.anno), [d, x, r] = await datiAde(db, org, anno);
  const s = selezione(anno, d, x);
  let problema = null;
  try { fileAde(org, anno, d, x, r); } catch (e) { if (!(e instanceof Errore)) throw e; problema = e.message; }
  const invii = (await db.prepare('SELECT * FROM invii_ade WHERE org_id = ? AND anno = ? ORDER BY id DESC').bind(org.id, anno).all()).results;
  return { anno, scadenza: `${anno + 1}-03-16`, ...s, rimborsi: r.length, totale_euro: s.righe.reduce((t, x) => t + x.euro, 0), problema, invii, ade: puoComunicareAde(org) };
});
rotta('GET', '/api/org/:slug/ade/:anno/file', 'utente', async ({ db, org, p, url }) => {
  const anno = annoParam(p.anno), [d, x, r] = await datiAde(db, org, anno);
  const f = fileAde(org, anno, d, x, r, { tipologia_invio: url.searchParams.get('tipologia') || 0, protocollo: url.searchParams.get('protocollo') || null });
  return new Response(f.testo, { headers: { 'content-type': 'text/plain; charset=us-ascii', 'content-disposition': `attachment; filename="${f.nome}"`, 'cache-control': 'no-store' } });
});
rotta('POST', '/api/org/:slug/ade/:anno/invii', 'scrive', async ({ db, org, p, corpo }) => {
  const anno = annoParam(p.anno), [d, x, r] = await datiAde(db, org, anno);
  const tip = Number(corpo.tipologia || 0), protocollo = String(corpo.protocollo || '').trim();
  if (!/^\d{17}$/.test(protocollo)) throw new Errore('Scrivi il protocollo di 17 cifre della ricevuta dell\'AdE.');
  const f = fileAde(org, anno, d, x, r, { tipologia_invio: tip, protocollo: tip ? corpo.protocollo_sostituito : null });
  await db.prepare('INSERT INTO invii_ade (org_id, anno, tipologia, protocollo, righe, totale_euro) VALUES (?, ?, ?, ?, ?, ?)').bind(org.id, anno, tip, protocollo, f.righe.length, f.righe.reduce((t, x) => t + x.euro, 0)).run();
  await db.prepare('INSERT OR IGNORE INTO scadenze_fatte (org_id, chiave) VALUES (?, ?)').bind(org.id, `ade:${anno}`).run();
  return { ok: true };
});

// --- 5 per mille ---
const incassoDi = async (db, org, iid) => {
  const i = await db.prepare('SELECT * FROM cinque_mille WHERE id = ? AND org_id = ?').bind(id(iid), org.id).first();
  if (!i) throw new Errore('Incasso non trovato.', 404); return i;
};
rotta('GET', '/api/org/:slug/cinque-mille', 'utente', async ({ db, org }) => (await db.prepare(`SELECT c.*, (SELECT COALESCE(SUM(importo_cent), 0) FROM cinque_mille_spese WHERE incasso_id = c.id) AS speso_cent
  FROM cinque_mille c WHERE c.org_id = ? ORDER BY anno_finanziario DESC`).bind(org.id).all()).results);
rotta('POST', '/api/org/:slug/cinque-mille', 'scrive', async ({ db, org, corpo }) => {
  const af = Number(corpo.anno_finanziario);
  if (!Number.isInteger(af) || af < 2015 || af > 2100) throw new Errore('Anno finanziario non valido.');
  return db.prepare('INSERT INTO cinque_mille (org_id, anno_finanziario, importo_cent, data_incasso) VALUES (?, ?, ?, ?) RETURNING id').bind(org.id, af, importo(corpo.importo), data(corpo.data_incasso, 'incasso', true)).first();
});
rotta('GET', '/api/org/:slug/cinque-mille/:iid', 'utente', async ({ db, org, p }) => {
  const i = await incassoDi(db, org, p.iid);
  const spese = (await db.prepare('SELECT * FROM cinque_mille_spese WHERE incasso_id = ? ORDER BY voce, data, id').bind(i.id).all()).results;
  return { ...i, ente: pubblica(org), firmatario: await firmaPer(db, org, 'documenti'), spese, voci: VOCI, ...rendiconto(i, spese), scadenze: scadenze5x1000({ ...i, accantonamento: spese.some(s => s.voce === '5') }) };
});
rotta('PUT', '/api/org/:slug/cinque-mille/:iid', 'scrive', async ({ db, org, p, corpo }) => {
  const i = await incassoDi(db, org, p.iid);
  await db.prepare('UPDATE cinque_mille SET relazione = ? WHERE id = ?').bind(testo(corpo.relazione, 'relazione', { max: 20000 }) || '', i.id).run();
  return { ok: true };
});
rotta('POST', '/api/org/:slug/cinque-mille/:iid/spese', 'scrive', async ({ db, org, p, corpo }) => {
  const i = await incassoDi(db, org, p.iid);
  const s = { voce: String(corpo.voce), data: corpo.data, importo_cent: importo(corpo.importo) }; validaSpesa(s);
  await db.prepare('INSERT INTO cinque_mille_spese (incasso_id, voce, data, importo_cent, descrizione) VALUES (?, ?, ?, ?, ?)').bind(i.id, s.voce, s.data, s.importo_cent, testo(corpo.descrizione, 'descrizione', { obbligatorio: true, max: 300 })).run();
  return { ok: true };
});
rotta('DELETE', '/api/org/:slug/cinque-mille/:iid/spese/:sid', 'scrive', async ({ db, org, p }) => {
  const i = await incassoDi(db, org, p.iid);
  await db.prepare('DELETE FROM cinque_mille_spese WHERE id = ? AND incasso_id = ?').bind(id(p.sid), i.id).run();
  return { ok: true };
});

// --- Scadenze ---
rotta('GET', '/api/org/:slug/scadenze', 'utente', ({ db, org }) => scadenzeDi(db, org));
rotta('POST', '/api/org/:slug/scadenze/fatta', 'scrive', async ({ db, org, corpo }) => {
  const k = testo(corpo.chiave, 'chiave', { obbligatorio: true });
  if (k.startsWith('grazie:')) return (await db.prepare('UPDATE donazioni SET ringraziato = ? WHERE id = ? AND org_id = ?').bind(oggiRoma(), id(k.slice(7)), org.id).run(), { ok: true });
  if (k.startsWith('art14:')) return (await db.prepare("UPDATE arricchimenti SET informativa_inviata = ? WHERE id = ? AND org_id = ?").bind(oggiRoma(), id(k.slice(6)), org.id).run(), { ok: true });
  await db.prepare('INSERT OR IGNORE INTO scadenze_fatte (org_id, chiave) VALUES (?, ?)').bind(org.id, k).run();
  return { ok: true };
});

// --- Donor intelligence sui dati interni ---
rotta('GET', '/api/org/:slug/intelligence', 'utente', async ({ db, org }) => {
  const q = s => db.prepare(s).bind(org.id);
  const [d, x, c, pr, cd] = await db.batch([q('SELECT id, tipo, nome, cognome, ragione_sociale, email, telefono, data_nascita, opposto_marketing FROM donatori WHERE org_id = ?'),
    q('SELECT donatore_id, data, importo_cent, annullata FROM donazioni WHERE org_id = ?'), q('SELECT donatore_id, data, esito, impegno_cent FROM contatti WHERE org_id = ?'),
    db.prepare(`${SEL_PROMEMORIA} WHERE p.org_id = ? AND p.fatto IS NULL AND p.quando <= ? ORDER BY p.quando, p.ora`).bind(org.id, piuGiorni(oggiRoma(), 7)),
    q("SELECT cd.donatore_id, c.nome FROM campagna_donatori cd JOIN campagne c ON c.id = cd.campagna_id WHERE c.org_id = ? AND cd.stato = 'da_contattare'")]);
  const oggi = oggiRoma(), per = new Map(d.results.map(v => [v.id, v]));
  const p = punteggi(d.results, x.results, oggi).map(v => ({ ...v, chi: nomeDonatore(per.get(v.donatore_id)), email: per.get(v.donatore_id).email, telefono: per.get(v.donatore_id).telefono }));
  const conta = Object.fromEntries(Object.keys(SEGMENTI).map(s => [s, p.filter(v => v.segmento === s).length]));
  const aperte = promesseAperte(c.results, x.results, oggi), inAgenda = new Set(pr.results.map(v => v.donatore_id));
  const suggeriti = daContattare(p, c.results, oggi).filter(v => !inAgenda.has(v.donatore_id)).map(v => ({ ...v, motivi: motiviIn({ ...v, motivo_segmento: SEGMENTI[v.segmento].includes(':') ? SEGMENTI[v.segmento] : `${SEGMENTI[v.segmento]}: ${v.perche.split(' (')[0].toLowerCase()}` }, { donatore: per.get(v.donatore_id),
    promesse: aperte.filter(y => y.donatore_id === v.donatore_id).map(y => ({ data: y.data, importo: y.impegno_cent ? formatoEuro(y.impegno_cent) : 'un dono' })), campagne: cd.results.filter(y => y.donatore_id === v.donatore_id), oggi }) }));
  return { agenda: conChi(pr.results).map(v => ({ ...v, in_ritardo: v.quando < oggi })), motivi: MOTIVI, canali: CANALI, punteggi: p.sort((a, b) => b.rfm.localeCompare(a.rfm)), oggi: suggeriti, segmenti: SEGMENTI, conta, esclusi: d.results.filter(v => v.opposto_marketing).length };
});
rotta('POST', '/api/org/:slug/contatti', 'scrive', async ({ db, org, corpo }) => {
  const d = await donatoreDi(db, org, corpo.donatore_id);
  await db.prepare('INSERT INTO contatti (org_id, donatore_id, data, canale, esito, impegno_cent, nota) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(org.id, d.id, data(corpo.data, 'contatto') || oggiRoma(),
    scelta(corpo.canale || 'telefono', CANALI, 'Canale'), scelta(corpo.esito || 'parlato', ['parlato', 'non risponde', 'promessa', 'no grazie', 'richiamare'], 'Esito'),
    importo(corpo.impegno, 'Impegno', true), testo(corpo.nota, 'nota', { max: 1000 })).run();
  if (corpo.esito === 'no grazie' && corpo.opposizione) await db.prepare('UPDATE donatori SET opposto_marketing = 1 WHERE id = ?').bind(d.id).run();
  // Il promemoria da cui nasce il contatto è fatto; "richiamare" con una data ne crea uno nuovo.
  if (corpo.promemoria_id) await db.prepare('UPDATE promemoria SET fatto = ? WHERE id = ? AND org_id = ? AND donatore_id = ?').bind(oggiRoma(), id(corpo.promemoria_id), org.id, d.id).run();
  if (corpo.esito === 'richiamare' && corpo.richiamare_il) {
    const v = validaPromemoria({ quando: corpo.richiamare_il, ora: corpo.richiamare_ora, motivi: corpo.motivi?.length ? corpo.motivi : ['altro'], circa: corpo.circa, nota: corpo.nota, canale: corpo.canale }, centesimi), k = Object.keys(v);
    await db.prepare(`INSERT INTO promemoria (org_id, donatore_id, ${k.join(', ')}) VALUES (?, ?, ${k.map(() => '?').join(', ')})`).bind(org.id, d.id, ...Object.values(v)).run();
  }
  return { ok: true };
});

// --- Email: modelli (anche nella lingua del donatore), personalizzate su storia e campagna, allegati, invio da Brevo o dal Gmail/Outlook dell'ente, sequenze ---
const MODELLI = {
  ricevuta: { oggetto: 'Ricevuta della tua donazione a {ente}', testo: 'Gentile {nome},\n\ngrazie per la donazione di {importo} del {data}. Trovi qui sotto la ricevuta.\n\n{ente}' },
  ringraziamento: { oggetto: 'Grazie, {nome}', testo: 'Gentile {nome},\n\ngrazie di cuore per la tua donazione di {importo} del {data}.\n\n{ente}' },
  sollecito: { oggetto: 'Un promemoria da {ente}', testo: 'Gentile {nome},\n\nti scriviamo per ricordarti il sostegno di cui avevamo parlato. Se hai già provveduto, grazie e ignora questa email.\n\n{ente}' },
  appello: { oggetto: 'Un nuovo progetto di {ente}', testo: 'Gentile {nome},\n\n...\n\n{ente}' },
  newsletter: { oggetto: 'Notizie da {ente}', testo: 'Gentile {nome},\n\n...\n\n{ente}' },
};
const modelliDi = async (db, org) => (await db.prepare('SELECT * FROM modelli_email WHERE org_id = ? ORDER BY nome, lingua').bind(org.id).all()).results.map(m => ({ ...m, allegati: JSON.parse(m.allegati) }));
const storiaDi = async (db, did) => ({ ultima: await db.prepare('SELECT importo_cent, data FROM donazioni WHERE donatore_id = ? AND annullata = 0 ORDER BY data DESC, id DESC LIMIT 1').bind(did).first(),
  totale_anno_cent: (await db.prepare('SELECT COALESCE(SUM(importo_cent), 0) AS t FROM donazioni WHERE donatore_id = ? AND annullata = 0 AND anno = ?').bind(did, annoDi(oggiRoma())).first()).t });
const campagnaEmail = async (db, org, cid, origine) => {
  if (!cid) return null;
  const c = await campagnaDi(db, org, cid);
  return { id: c.id, nome: c.nome, url: c.pagina ? `${origine}/c/${org.slug}/${c.id}` : '' };
};
// Da dove parte: Brevo (predefinito) o un account Gmail/Outlook collegato nell'Inbox, così le risposte tornano nello stesso filo.
const viaDi = async (db, org, v) => {
  if (!v || v === 'brevo') { if (!org.mittente_email) throw new Errore("Manca l'email del mittente: impostala nei dati dell'ente."); return 'brevo'; }
  const [canale, ...resto] = String(v).split(':'), conto = resto.join(':');
  const tipo = canale === 'gmail' ? `google:${conto}` : canale === 'outlook' ? `outlook:${conto}` : null;
  if (!tipo || !await db.prepare('SELECT 1 FROM connettori WHERE org_id = ? AND tipo = ?').bind(org.id, tipo).first()) throw new Errore('Account di invio non collegato.');
  return v;
};
const allegatiDi = c => (Array.isArray(c) ? c : []).slice(0, 10).map(id);

// Una email a un donatore: compone, aggiunge il piè di pagina, manda, archivia. Usata dall'invio a mano e dalle sequenze.
async function mandaUna(env, db, org, { tipo, d, x = null, modello, campagna = null, allegati = [], documenti = null, via = 'brevo', origine, utente_id = null, sequenza_id = null, firmatario }) {
  const m = componi(modello, { ente: org, donatore: d, donazione: x, storia: await storiaDi(db, d.id), campagna });
  let corpo = m.testo;
  if (tipo === 'ricevuta' && x) corpo += '\n\nRicevuta n. ' + `${x.ricevuta}/${x.anno}` + '\n' + testoRicevuta(org, d, x).join('\n');
  const marketing = tipo === 'appello' || tipo === 'newsletter';
  const p = piede(org, { firmatario, opposizione: marketing ? `${origine}/opposizione?t=${d.token_opposizione}` : null });
  const testoSemplice = semplice(corpo) + '\n\n' + p.testo;
  let r;
  if (via === 'brevo') {
    r = await invia(env, { da: { nome: org.mittente_nome || org.nome, email: org.mittente_email }, a: d.email, oggetto: m.oggetto, testo: testoSemplice,
      html: html(corpo, p, { logo: org.logo && `${origine}/api/pubblico/${org.slug}/logo` }), allegati: documenti ?? await documentiDa(env, db, org.id, allegati) });
  } else {
    const [canale, ...resto] = via.split(':');
    try { await inviaInbox(env, db, org, { canale, conto: resto.join(':'), a: d.email, oggetto: m.oggetto, testo: testoSemplice, allegati, utente_id, donatore_id: d.id }); r = { stato: 'inviata' }; }
    catch (e) { r = { stato: 'errore', errore: e.message }; }
  }
  await db.prepare('INSERT INTO email (org_id, donatore_id, tipo, destinatario, oggetto, testo, stato, errore, campagna_id, via, lingua, sequenza_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(org.id, d.id, tipo, d.email, m.oggetto, corpo, r.stato, r.errore || null, campagna?.id ?? null, via, modello.lingua || 'it', sequenza_id).run();
  if (x && tipo === 'ringraziamento' && r.stato !== 'errore') await db.prepare('UPDATE donazioni SET ringraziato = ? WHERE id = ?').bind(oggiRoma(), x.id).run();
  return r;
}

rotta('GET', '/api/org/:slug/email', 'utente', async ({ db, org, env }) => ({ modelli: MODELLI, tipi: TIPI_EMAIL, segnaposto: SEGNAPOSTO, fornitore: !!env.BREVO_API_KEY, mittente: org.mittente_email,
  salvati: await modelliDi(db, org),
  conti: (await db.prepare("SELECT tipo, pubblico FROM connettori WHERE org_id = ? AND (tipo LIKE 'google:%' OR tipo LIKE 'outlook:%')").bind(org.id).all()).results
    .map(c => ({ via: (c.tipo.startsWith('google:') ? 'gmail:' : 'outlook:') + JSON.parse(c.pubblico).email, nome: JSON.parse(c.pubblico).email })),
  // Gli invii raggruppati (stesso oggetto, stesso giorno): quanti, come sono andati, quante risposte sono arrivate nell'Inbox.
  invii: (await db.prepare(`SELECT e.oggetto, e.tipo, date(e.quando) AS giorno, max(c.nome) AS campagna, max(s.nome) AS sequenza, max(e.via) AS via, count(*) AS n,
      sum(e.stato = 'inviata') AS inviate, sum(e.stato = 'prova') AS prova, sum(e.stato = 'errore') AS errori,
      (SELECT count(DISTINCT m.filo) FROM messaggi m JOIN email e2 ON e2.id = m.email_id WHERE m.verso = 'entra' AND e2.org_id = e.org_id AND e2.oggetto = e.oggetto AND date(e2.quando) = date(e.quando)) AS risposte
    FROM email e LEFT JOIN campagne c ON c.id = e.campagna_id LEFT JOIN sequenze s ON s.id = e.sequenza_id WHERE e.org_id = ? GROUP BY e.oggetto, date(e.quando), e.tipo ORDER BY max(e.id) DESC LIMIT 60`).bind(org.id).all()).results,
  archivio: (await db.prepare('SELECT id, tipo, destinatario, oggetto, stato, errore, quando, via FROM email WHERE org_id = ? ORDER BY id DESC LIMIT 100').bind(org.id).all()).results }));
rotta('GET', '/api/org/:slug/email/:eid', 'utente', async ({ db, org, p }) => {
  const e = await db.prepare('SELECT e.*, c.nome AS campagna FROM email e LEFT JOIN campagne c ON c.id = e.campagna_id WHERE e.id = ? AND e.org_id = ?').bind(id(p.eid), org.id).first();
  if (!e) throw new Errore('Email non trovata.', 404); return e;
});
// Cloudflare conta come «sottorichiesta» ogni chiamata esterna e ogni lettura del database o dei file: piano gratuito 50 per richiesta, Workers Paid 10.000.
// Un'email da Brevo ne costa circa 4 (gli allegati si leggono una volta sola), da Gmail o Outlook circa 8 più 2 per allegato; 10 servono al resto della richiesta.
// Con il piano a pagamento si imposta la variabile SOTTORICHIESTE (es. 10000) e il limite sale fino a 500 (Brevo) o 100 (Gmail, Outlook).
const massimoEmail = (env, via, nAllegati) => Math.min(via === 'brevo' ? 500 : 100,
  Math.max(1, Math.floor(((Number(env.SOTTORICHIESTE) || 50) - 10 - 2 * nAllegati) / (via === 'brevo' ? 4 : 8 + 2 * nAllegati))));
// Brevo gratuito: 300 email al giorno per tutto l'account, cioè per tutti gli enti di questa installazione (contano anche quelle «in prova»).
// Con un piano Brevo più grande si imposta la variabile EMAIL_AL_GIORNO.
const AL_GIORNO = env => Number(env.EMAIL_AL_GIORNO) || 300;
const rimasteOggi = async (env, db) => Math.max(0, AL_GIORNO(env) - (await db.prepare("SELECT count(*) AS n FROM email WHERE via = 'brevo' AND stato IN ('inviata', 'prova') AND quando >= datetime('now', 'start of day')").first()).n);
const destinatari = async (db, org, corpo) => {
  const tipo = scelta(corpo.tipo, Object.keys(TIPI_EMAIL), 'Tipo di email');
  let righe;
  if (corpo.donazione_id) { // ricevuta o ringraziamento di una donazione
    const x = await donazioneDi(db, org, corpo.donazione_id);
    if (tipo === 'ricevuta' && (!x.ricevuta || x.annullata)) throw new Errore('Questa donazione non ha una ricevuta valida da mandare.');
    righe = [{ d: await donatoreDi(db, org, x.donatore_id), x }];
  } else {
    // Ricevute e ringraziamenti partono solo da una donazione: un testo libero a tante persone è un appello, con le regole del consenso.
    if (tipo === 'ricevuta' || tipo === 'ringraziamento') throw new Errore('Ricevute e ringraziamenti partono da una donazione, in Donazioni e ricevute.');
    const ids = [...new Set((Array.isArray(corpo.donatori) ? corpo.donatori : []).map(id))];
    if (!ids.length || ids.length > 500) throw new Errore('Scegli da 1 a 500 donatori.');
    const { results } = await db.prepare('SELECT * FROM donatori WHERE org_id = ? AND id IN (SELECT value FROM json_each(?))').bind(org.id, JSON.stringify(ids)).all();
    righe = results.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)).map(d => ({ d, x: null })); // nell'ordine scelto
  }
  return { tipo, righe: righe.map(r => ({ ...r, esito: puoRicevere(r.d, tipo) })) };
};
// Il testo scritto vale per l'italiano; se è scelto un modello salvato e il donatore ha un'altra lingua con la sua versione, parte quella.
const modelloDonatore = (modelli, corpo, base, d) => { const v = corpo.modello && modelloPer(modelli, corpo.modello, d.lingua || 'it'); return v && v.lingua !== 'it' && v.lingua === d.lingua ? v : { ...base, lingua: 'it' }; };
const baseDi = (corpo, tipo) => ({ oggetto: testo(corpo.oggetto || MODELLI[tipo].oggetto, 'oggetto', { obbligatorio: true }), testo: testo(corpo.testo || MODELLI[tipo].testo, 'testo', { obbligatorio: true, max: 20000 }) });
rotta('POST', '/api/org/:slug/email/anteprima', 'utente', async ({ db, org, corpo, url, env }) => {
  const oggi = (corpo.via || 'brevo') === 'brevo' ? await rimasteOggi(env, db) : null;
  const { tipo, righe } = await destinatari(db, org, corpo), modelli = await modelliDi(db, org), base = baseDi(corpo, tipo);
  const campagna = await campagnaEmail(db, org, corpo.campagna_id, url.origin), primo = righe.find(r => r.esito.ok) || righe[0];
  const lingue = {};
  for (const r of righe.filter(r => r.esito.ok)) { const l = modelloDonatore(modelli, corpo, base, r.d).lingua; lingue[l] = (lingue[l] || 0) + 1; }
  let esempio = null, anteprima = null;
  if (primo) {
    const mod = modelloDonatore(modelli, corpo, base, primo.d);
    esempio = componi(mod, { ente: org, donatore: primo.d, donazione: primo.x, storia: await storiaDi(db, primo.d.id), campagna });
    anteprima = html(esempio.testo, piede(org, { firmatario: await firmaPer(db, org, 'email'), opposizione: ['appello', 'newsletter'].includes(tipo) ? `${url.origin}/opposizione?t=…` : null }), { logo: org.logo && `${url.origin}/api/pubblico/${org.slug}/logo` });
  }
  return { tipo, riceve: righe.filter(r => r.esito.ok).map(r => ({ id: r.d.id, chi: nomeDonatore(r.d), email: r.d.email })), esclusi: righe.filter(r => !r.esito.ok).map(r => ({ id: r.d.id, chi: nomeDonatore(r.d), motivo: r.esito.motivo })),
    lingue, esempio, html: anteprima, massimo: massimoEmail(env, corpo.via || 'brevo', allegatiDi(corpo.allegati).length), gratuito: !Number(env.SOTTORICHIESTE), oggi, al_giorno: AL_GIORNO(env) };
});
rotta('POST', '/api/org/:slug/email/invia', 'scrive', async ({ db, org, corpo, env, url, utente }) => {
  const via = await viaDi(db, org, corpo.via);
  const { tipo, righe } = await destinatari(db, org, corpo), modelli = await modelliDi(db, org), base = baseDi(corpo, tipo);
  // Da Gmail e Outlook al massimo 100 per volta (limiti giornalieri degli account); sul piano gratuito di Cloudflare molte meno (vedi massimoEmail).
  const allegati = allegatiDi(corpo.allegati), massimo = massimoEmail(env, via, allegati.length), quante = righe.filter(r => r.esito.ok).length;
  if (quante > massimo) throw new Errore(`Al massimo ${massimo} email per invio${Number(env.SOTTORICHIESTE) ? '' : ' con il piano gratuito di Cloudflare'}: ne hai scelte ${quante}. Dividi l'invio in più volte${Number(env.SOTTORICHIESTE) ? '' : ", oppure passa al piano Workers Paid e imposta SOTTORICHIESTE (vedi il README)"}.`);
  if (via === 'brevo') { const oggi = await rimasteOggi(env, db); if (quante > oggi) throw new Errore(`Oggi con Brevo restano ${oggi} email su ${AL_GIORNO(env)} al giorno: ne hai scelte ${quante}. Manda le altre domani.`); }
  const campagna = await campagnaEmail(db, org, corpo.campagna_id, url.origin), firmatario = await firmaPer(db, org, 'email');
  const documenti = via === 'brevo' ? await documentiDa(env, db, org.id, allegati) : null;
  const esiti = { inviata: 0, prova: 0, errore: 0, esclusi: 0 };
  for (const { d, x, esito } of righe) {
    if (!esito.ok) { esiti.esclusi++; continue; }
    try {
      const r = await mandaUna(env, db, org, { tipo, d, x, modello: modelloDonatore(modelli, corpo, base, d), campagna, allegati, documenti, via, origine: url.origin, utente_id: utente.id, firmatario });
      esiti[r.stato]++;
    } catch (e) { esiti.errore++; esiti.interrotto = String(e.message || e).slice(0, 200); break; } // chi l'ha già ricevuta è nell'archivio
  }
  return esiti;
});

// Modelli salvati: stesso nome in più lingue = versioni dello stesso modello.
const campiModello = c => ({ nome: testo(c.nome, 'nome', { obbligatorio: true, max: 100 }), tipo: scelta(c.tipo, Object.keys(TIPI_EMAIL), 'Tipo di email'), lingua: scelta(c.lingua || 'it', LINGUE, 'Lingua'),
  oggetto: testo(c.oggetto, 'oggetto', { obbligatorio: true, max: 200 }), testo: testo(c.testo, 'testo', { obbligatorio: true, max: 20000 }), allegati: JSON.stringify(allegatiDi(c.allegati)) });
rotta('GET', '/api/org/:slug/email-modelli', 'utente', ({ db, org }) => modelliDi(db, org));
rotta('POST', '/api/org/:slug/email-modelli', 'scrive', async ({ db, org, corpo }) => {
  const m = campiModello(corpo), k = Object.keys(m);
  await db.prepare(`INSERT INTO modelli_email (org_id, ${k.join(', ')}) VALUES (?, ${k.map(() => '?').join(', ')}) ON CONFLICT (org_id, nome, lingua) DO UPDATE SET ${k.map(x => `${x} = excluded.${x}`).join(', ')}`).bind(org.id, ...Object.values(m)).run();
  return modelliDi(db, org);
});
rotta('DELETE', '/api/org/:slug/email-modelli/:mid', 'scrive', async ({ db, org, p }) => { await db.prepare('DELETE FROM modelli_email WHERE id = ? AND org_id = ?').bind(id(p.mid), org.id).run(); return modelliDi(db, org); });

// --- Sequenze: email che partono da sole, giorno dopo giorno, dal giorno in cui una persona entra ---
const QUANDO_SEQ = { manuale: 'Iscrivo io le persone', dopo_donazione: 'Dopo ogni donazione', nuovo_donatore: 'Quando entra un donatore nuovo' };
const campiSequenza = async (db, org, c) => {
  const nomi = new Set((await modelliDi(db, org)).map(m => m.nome));
  const passi = (Array.isArray(c.passi) ? c.passi : []).slice(0, 12).map(x => {
    const giorni = Number(x.giorni);
    if (!Number.isInteger(giorni) || giorni < 0 || giorni > 730) throw new Errore('Giorni: un numero da 0 a 730.');
    if (!nomi.has(x.modello)) throw new Errore(`Il modello «${x.modello || ''}» non esiste: salvalo prima tra i modelli.`);
    return { giorni, modello: x.modello };
  }).sort((a, b) => a.giorni - b.giorni);
  if (!passi.length) throw new Errore('Aggiungi almeno un passo.');
  return { nome: testo(c.nome, 'nome', { obbligatorio: true, max: 100 }), quando: scelta(c.quando || 'manuale', Object.keys(QUANDO_SEQ), 'Quando'), passi: JSON.stringify(passi), attiva: c.attiva === false ? 0 : 1 };
};
const sequenzeDi = async (db, org) => (await db.prepare(`SELECT s.*, (SELECT count(*) FROM iscrizioni i WHERE i.sequenza_id = s.id) AS iscritti,
  (SELECT count(*) FROM iscrizioni i WHERE i.sequenza_id = s.id AND i.finita IS NULL) AS in_corso FROM sequenze s WHERE s.org_id = ? ORDER BY s.nome`).bind(org.id).all()).results.map(s => ({ ...s, passi: JSON.parse(s.passi) }));
rotta('GET', '/api/org/:slug/sequenze', 'utente', async ({ db, org }) => ({ quando: QUANDO_SEQ, sequenze: await sequenzeDi(db, org) }));
rotta('POST', '/api/org/:slug/sequenze', 'scrive', async ({ db, org, corpo, url }) => {
  const s = await campiSequenza(db, org, corpo);
  await db.prepare('INSERT INTO sequenze (org_id, nome, quando, passi, attiva, origine) VALUES (?, ?, ?, ?, ?, ?)').bind(org.id, s.nome, s.quando, s.passi, s.attiva, url.origin).run();
  return { ok: true };
});
rotta('PUT', '/api/org/:slug/sequenze/:sid', 'scrive', async ({ db, org, corpo, p, url }) => {
  const s = await campiSequenza(db, org, corpo);
  await db.prepare('UPDATE sequenze SET nome = ?, quando = ?, passi = ?, attiva = ?, origine = ? WHERE id = ? AND org_id = ?').bind(s.nome, s.quando, s.passi, s.attiva, url.origin, id(p.sid), org.id).run();
  return { ok: true };
});
rotta('DELETE', '/api/org/:slug/sequenze/:sid', 'scrive', async ({ db, org, p }) => { await db.prepare('DELETE FROM sequenze WHERE id = ? AND org_id = ?').bind(id(p.sid), org.id).run(); return { ok: true }; });
rotta('POST', '/api/org/:slug/sequenze/:sid/iscrivi', 'scrive', async ({ db, org, corpo, p }) => {
  const s = await db.prepare('SELECT id FROM sequenze WHERE id = ? AND org_id = ?').bind(id(p.sid), org.id).first();
  if (!s) throw new Errore('Sequenza non trovata.', 404);
  const ids = (Array.isArray(corpo.donatori) ? corpo.donatori : []).map(id).slice(0, 500);
  if (ids.length) await db.batch(ids.map(did => db.prepare('INSERT OR IGNORE INTO iscrizioni (sequenza_id, donatore_id, inizio) SELECT ?, id, ? FROM donatori WHERE id = ? AND org_id = ?').bind(s.id, oggiRoma(), did, org.id)));
  return { ok: true };
});
// I passi di oggi, anche a mano (il cron li manda ogni 5 minuti).
rotta('POST', '/api/org/:slug/sequenze/esegui', 'scrive', async ({ env, org }) => ({ mandate: await eseguiSequenze(env, org.id) }));
const iscriviAuto = (db, orgId, did, quando) => db.prepare("INSERT OR IGNORE INTO iscrizioni (sequenza_id, donatore_id, inizio) SELECT id, ?, ? FROM sequenze WHERE org_id = ? AND quando = ? AND attiva = 1")
  .bind(did, oggiRoma(), orgId, quando).run();
async function eseguiSequenze(env, soloOrg = null) {
  const db = env.DB, oggi = oggiRoma();
  // Cloudflare conta ogni lettura e chiamata (piano gratuito: 50 per giro). Un'email costa circa 10 più 2 per allegato: si manda finché c'è margine, il resto al giro dopo.
  let margine = (Number(env.SOTTORICHIESTE) || 50) - 4;
  // Sequenze accorciate dopo l'iscrizione: chi ha già fatto tutti i passi rimasti è finito.
  await db.prepare("UPDATE iscrizioni SET finita = ? WHERE finita IS NULL AND fatti >= (SELECT json_array_length(passi) FROM sequenze s WHERE s.id = iscrizioni.sequenza_id)").bind(oggi).run();
  // Solo i passi già dovuti e solo per gli enti con il mittente: chi aspetta un passo lontano non blocca la coda.
  const { results } = await db.prepare(`SELECT i.*, s.passi, s.origine, s.org_id FROM iscrizioni i JOIN sequenze s ON s.id = i.sequenza_id JOIN organizzazioni o ON o.id = s.org_id
    WHERE i.finita IS NULL AND s.attiva = 1 AND o.mittente_email IS NOT NULL AND (?1 IS NULL OR s.org_id = ?1)
      AND date(i.inizio, '+' || CAST(json_extract(s.passi, '$[' || i.fatti || '].giorni') AS INTEGER) || ' days') <= ?2
    ORDER BY i.inizio LIMIT 50`).bind(soloOrg, oggi).all();
  let mandate = 0, restanti = results.length ? await rimasteOggi(env, db) : 0;
  for (const i of results) {
    const passi = JSON.parse(i.passi), k = passoDovuto(passi, i.inizio, i.fatti, oggi);
    if (k < 0) continue;
    if (margine < 14) break;
    try {
      const org = await db.prepare('SELECT * FROM organizzazioni WHERE id = ?').bind(i.org_id).first(), d = await db.prepare('SELECT * FROM donatori WHERE id = ?').bind(i.donatore_id).first();
      const modello = modelloPer(await modelliDi(db, org), passi[k].modello, d?.lingua || 'it');
      margine -= 3;
      // Appelli e newsletter hanno il link di opposizione: senza l'indirizzo dell'app non si mandano.
      const marketing = modello && (modello.tipo === 'appello' || modello.tipo === 'newsletter');
      // Il passo si segna fatto anche se la persona non può ricevere quell'email (consenso, opposizione) o il modello è sparito: non si riprova all'infinito.
      const manda = d && modello && puoRicevere(d, modello.tipo).ok && !(marketing && !i.origine);
      const costo = manda ? 8 + 2 * (modello.allegati || []).length : 1;
      if (margine < costo) break;
      if (manda && restanti <= 0) break; // tetto giornaliero di Brevo: il passo resta da fare e parte domani
      margine -= costo;
      // Il passo si prenota PRIMA di mandare: se il giro si interrompe o il pulsante e il cron partono insieme, l'email non parte due volte.
      const preso = await db.prepare('UPDATE iscrizioni SET fatti = ?, finita = ? WHERE sequenza_id = ? AND donatore_id = ? AND fatti = ?')
        .bind(k + 1, k + 1 >= passi.length ? oggi : null, i.sequenza_id, i.donatore_id, i.fatti).run();
      if (!preso.meta.changes || !manda) continue;
      restanti--;
      await mandaUna(env, db, org, { tipo: modello.tipo, d, modello, allegati: modello.allegati, origine: i.origine || '', sequenza_id: i.sequenza_id, firmatario: await firmaPer(db, org, 'email') });
      mandate++;
    } catch (e) { console.error('[sequenze]', i.sequenza_id, i.donatore_id, e.message); } // una sola iscrizione rotta non ferma le altre
  }
  return mandate;
}

// --- Pagina web di una campagna: chi la visita vede a cosa servono i soldi, a che punto è la raccolta e come donare ---
rotta('GET', '/api/pubblico/:slug/campagna/:cid', 'pubblico', async ({ db, p }) => {
  const org = await db.prepare('SELECT * FROM organizzazioni WHERE slug = ?').bind(String(p.slug)).first();
  const c = org && await db.prepare('SELECT * FROM campagne WHERE id = ? AND org_id = ? AND pagina = 1').bind(Number(p.cid) || 0, org.id).first();
  if (!c) throw new Errore('Pagina non trovata.', 404);
  const r = await db.prepare('SELECT COALESCE(SUM(importo_cent), 0) AS raccolto, count(DISTINCT donatore_id) AS donatori FROM donazioni WHERE campagna_id = ? AND annullata = 0').bind(c.id).first();
  return json({ ente: { nome: org.nome, sito: org.sito, logo: org.logo ? `/api/pubblico/${org.slug}/logo` : null, colore: org.colore_email, link_dona: org.link_dona, iban: org.iban && ibanLeggibile(org.iban),
      intestatario_iban: org.intestatario_iban, inviti: JSON.parse(org.inviti || '[]'), cinque_mille: org.piede_5x1000 && org.cinque_mille !== 'no' ? org.codice_fiscale : null, modulo: org.modulo_token ? `/api/modulo/${org.modulo_token}` : null },
    campagna: { nome: c.nome, tipo: TIPI_CAMPAGNA[c.tipo], descrizione: c.descrizione, oggetto: c.oggetto, luogo: c.luogo, citta: c.citta, dal: c.dal, al: c.al, partner: c.partner, premi: c.premi,
      obiettivo_cent: c.obiettivo_cent, raccolto_cent: r.raccolto, donatori: r.donatori } }, 200, { 'cache-control': 'public, max-age=300' });
});

// Opposizione dal link nelle email: pubblica, con il token del donatore.
rotta('GET', '/api/opposizione/:t', 'pubblico', async ({ db, p }) => {
  const d = await db.prepare('SELECT d.opposto_marketing, o.nome AS ente FROM donatori d JOIN organizzazioni o ON o.id = d.org_id WHERE d.token_opposizione = ?').bind(String(p.t).slice(0, 64)).first();
  if (!d) throw new Errore('Link non valido.', 404); return d;
});
rotta('POST', '/api/opposizione/:t', 'pubblico', async ({ db, p }) => {
  const r = await db.prepare("UPDATE donatori SET opposto_marketing = 1, consenso_email = 0, aggiornato = datetime('now') WHERE token_opposizione = ?").bind(String(p.t).slice(0, 64)).run();
  if (!r.meta.changes) throw new Errore('Link non valido.', 404); return { ok: true };
});

// --- Rubrica di JazzAsso (facoltativa) ---
// Chiavi di servizi esterni (rubrica di JazzAsso, OpenCorporates): cifrate come i connettori, legate a ente e campo.
const cifraChiave = (env, org, campo, k) => cifra(env, { k }, `org:${org.id}:${campo}`);
const leggiChiave = async (env, org, campo) => org[campo] ? (await decifra(env, org[campo], `org:${org.id}:${campo}`)).k : null;
const indirizzoRubrica = (u, qui) => {
  let x; try { x = new URL(u); } catch { throw new Errore('Indirizzo di JazzAsso non valido.'); }
  const locale = h => ['localhost', '127.0.0.1'].includes(h);
  if (locale(x.hostname) && !locale(qui.hostname)) throw new Errore('Online non si collega un indirizzo localhost.');
  if (x.protocol !== 'https:' && !locale(x.hostname)) throw new Errore("L'indirizzo di JazzAsso deve iniziare con https://.");
  return x.origin;
};
rotta('PUT', '/api/org/:slug/rubrica', 'admin', async ({ env, db, org, corpo, url: qui }) => {
  if (corpo.scollega) { await db.prepare('UPDATE organizzazioni SET rubrica_url = NULL, rubrica_chiave = NULL, rubrica_letta = NULL WHERE id = ?').bind(org.id).run(); return { ok: true }; }
  const chiave = String(corpo.chiave || '').trim(), url = indirizzoRubrica(corpo.url, qui);
  // La chiave vecchia vale solo per lo stesso indirizzo: cambiato l'indirizzo, se ne scrive una nuova (non si manda la vecchia a un altro server).
  const tieni = !chiave && org.rubrica_chiave && org.rubrica_url === url;
  if (!/^jazz_[0-9a-f]{64}$/.test(chiave) && !tieni) throw new Errore(org.rubrica_chiave && !chiave ? 'Indirizzo cambiato: incolla di nuovo la chiave di JazzAsso.' : 'La chiave di JazzAsso inizia con jazz_ ed è lunga 69 caratteri.');
  await db.prepare('UPDATE organizzazioni SET rubrica_url = ?, rubrica_chiave = COALESCE(?, rubrica_chiave) WHERE id = ?').bind(url, chiave ? await cifraChiave(env, org, 'rubrica_chiave', chiave) : null, org.id).run();
  return { ok: true };
});
const scaricaRubrica = async (env, org) => {
  if (!org.rubrica_url || !org.rubrica_chiave) throw new Errore('Collega prima JazzAsso nelle impostazioni.');
  let r;
  try { r = await fetch(org.rubrica_url + '/api/v1/rubrica', { headers: { authorization: 'Bearer ' + await leggiChiave(env, org, 'rubrica_chiave'), accept: 'application/json' } }); }
  catch { throw new Errore('JazzAsso non risponde: controlla l\'indirizzo.', 502); }
  if (r.status === 401) throw new Errore('JazzAsso rifiuta la chiave: creane una nuova in JazzAsso.', 502);
  if (!r.ok) throw new Errore(`JazzAsso ha risposto con l'errore ${r.status}.`, 502);
  return leggiRubrica(await r.json().catch(() => null));
};
rotta('POST', '/api/org/:slug/rubrica/leggi', 'scrive', async ({ env, db, org }) => {
  const persone = await scaricaRubrica(env, org);
  const donatori = (await db.prepare('SELECT * FROM donatori WHERE org_id = ?').bind(org.id).all()).results;
  const c = confronta(donatori, persone);
  await db.batch([
    ...c.aggiorna.map(({ id: did, ...v }) => db.prepare(`UPDATE donatori SET ${Object.keys(v).map(k => `${k} = ?`).join(', ')}, aggiornato = datetime('now') WHERE id = ?`).bind(...Object.values(v), did)),
    ...c.spariti.map(did => db.prepare("UPDATE donatori SET persona_rubrica_id = NULL, note = TRIM(COALESCE(note, '') || ' [Non più nella rubrica di JazzAsso dal ' || date('now') || ']') WHERE id = ?").bind(did)),
    db.prepare("UPDATE organizzazioni SET rubrica_letta = datetime('now') WHERE id = ?").bind(org.id)]);
  const perId = new Map(donatori.map(d => [d.id, d]));
  return { aggiornati: c.aggiorna.length, scollegati: c.spariti.length, proposte: c.proposte.map(x => ({ donatore_id: x.donatore_id, chi: nomeDonatore(perId.get(x.donatore_id)), persona: x.persona })), nuove: c.nuove };
});
rotta('POST', '/api/org/:slug/rubrica/collega', 'scrive', async ({ env, db, org, corpo }) => {
  const persone = await scaricaRubrica(env, org), p = persone.find(x => x.id === Number(corpo.persona_id));
  if (!p) throw new Errore('Persona non trovata nella rubrica di JazzAsso.', 404);
  const gia = await db.prepare('SELECT id FROM donatori WHERE org_id = ? AND persona_rubrica_id = ?').bind(org.id, p.id).first();
  if (gia && gia.id !== Number(corpo.donatore_id)) throw new Errore('Questa persona della rubrica è già collegata a un altro donatore.', 409);
  if (corpo.donatore_id) {
    const d = await donatoreDi(db, org, corpo.donatore_id);
    await db.prepare("UPDATE donatori SET persona_rubrica_id = ?, nome = ?, cognome = ?, email = ?, telefono = ?, aggiornato = datetime('now') WHERE id = ?").bind(p.id, p.nome, p.cognome, p.email, p.telefono, d.id).run();
    return { id: d.id };
  }
  return db.prepare("INSERT INTO donatori (org_id, token_opposizione, tipo, nome, cognome, email, telefono, persona_rubrica_id, fonte_dato, consenso_email) VALUES (?, ?, 'persona', ?, ?, ?, ?, ?, 'rubrica', ?) RETURNING id")
    .bind(org.id, auth.token(), p.nome, p.cognome, p.email, p.telefono, p.id, p.consenso_raccolta ? 1 : 0).first();
});

// --- Fonti esterne: spente di base, si accendono dopo il test di bilanciamento ---
rotta('GET', '/api/org/:slug/fonti', 'utente', async ({ org }) => ({ fonti: Object.entries(FONTI).map(([k, f]) => ({ id: k, nome: f.nome, licenza: f.licenza, per: f.per, sito: f.sito, chiave: f.chiave })),
  domande: DOMANDE, bilanciamento: org.bilanciamento ? JSON.parse(org.bilanciamento) : null, accese: JSON.parse(org.fonti_accese || '[]'), chiave_opencorporates: !!org.chiave_opencorporates }));
rotta('PUT', '/api/org/:slug/fonti', 'admin', async ({ env, db, org, corpo }) => {
  const b = corpo.bilanciamento || {};
  const bil = { ...Object.fromEntries(Object.keys(DOMANDE).map(k => [k, testo(b[k], k, { max: 4000 }) || ''])), responsabile: testo(b.responsabile, 'responsabile', { max: 100 }) || '', data: data(b.data, 'test') || '' };
  const accese = (corpo.accese || []).map(f => scelta(f, Object.keys(FONTI), 'Fonte'));
  if (accese.length && !bilanciamentoCompleto(bil)) throw new Errore('Per accendere una fonte servono tutte e tre le risposte (almeno 40 caratteri ciascuna), chi è responsabile e la data.');
  const chiave = String(corpo.chiave_opencorporates || '').trim();
  await db.prepare('UPDATE organizzazioni SET bilanciamento = ?, fonti_accese = ?, chiave_opencorporates = COALESCE(?, chiave_opencorporates) WHERE id = ?')
    .bind(JSON.stringify(bil), JSON.stringify(accese), chiave ? await cifraChiave(env, org, 'chiave_opencorporates', chiave.slice(0, 200)) : null, org.id).run();
  return { ok: true };
});
// Cerca: mostra i risultati, non salva niente. Si salva solo ciò che la persona sceglie.
async function cercaFonte(env, org, fonte, qq) {
  controllaUso(enteInterno(org), fonte);
  const f = FONTI[fonte];
  if (f.chiave && !org.chiave_opencorporates) throw new Errore(`${f.nome} chiede una chiave: aggiungila nelle impostazioni.`);
  const q = testo(qq, 'ricerca', { obbligatorio: true, max: 120 });
  const r = await fetch(f.richiesta(q, f.chiave ? await leggiChiave(env, org, 'chiave_opencorporates') : null).url, { headers: { accept: 'application/json', 'user-agent': 'JazzDonor (software open source)' } }).catch(() => null);
  if (!r?.ok) throw new Errore(`${f.nome} non risponde (${r ? r.status : 'rete'}).`, 502);
  return { fonte, risultati: f.leggi(await r.json()).slice(0, 5) };
}
rotta('POST', '/api/org/:slug/donatori/:did/cerca', 'scrive', async ({ env, db, org, p, corpo }) => cercaFonte(env, org, String(corpo.fonte || ''), corpo.q || nomeDonatore(await donatoreDi(db, org, p.did))));
rotta('POST', '/api/org/:slug/donatori/:did/arricchimenti', 'scrive', async ({ db, org, p, corpo }) => {
  const d = await donatoreDi(db, org, p.did); controllaUso(enteInterno(org), String(corpo.fonte || ''));
  const u = String(corpo.url || ''); if (u && !/^https?:\/\//.test(u)) throw new Errore('Link della fonte non valido.');
  await db.prepare('INSERT INTO arricchimenti (org_id, donatore_id, fonte, titolo, descrizione, url) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(org.id, d.id, corpo.fonte, testo(corpo.titolo, 'titolo', { obbligatorio: true }), testo(corpo.descrizione, 'descrizione', { max: 500 }), u.slice(0, 500) || null).run();
  return { ok: true, informativa_entro: 'un mese' };
});
// --- Cerca donatori: i vicini che non hanno mai donato (dati interni) e nuovi possibili donatori da fonti aperte (con le stesse regole delle fonti) ---
rotta('GET', '/api/org/:slug/prospect', 'utente', async ({ db, org }) => {
  const { results } = await db.prepare(`SELECT d.id, d.tipo, d.nome, d.cognome, d.ragione_sociale, d.email, d.telefono, d.fonte_dato, d.consenso_email,
      (SELECT json_group_array(json_object('nome', c.nome, 'stato', cd.stato)) FROM campagna_donatori cd JOIN campagne c ON c.id = cd.campagna_id WHERE cd.donatore_id = d.id) AS campagne,
      (SELECT count(*) FROM messaggi m WHERE m.donatore_id = d.id AND m.verso = 'entra') AS messaggi,
      EXISTS (SELECT 1 FROM promemoria p WHERE p.donatore_id = d.id AND p.fatto IS NULL) AS in_agenda
    FROM donatori d WHERE d.org_id = ? AND d.opposto_marketing = 0 AND NOT EXISTS (SELECT 1 FROM donazioni x WHERE x.donatore_id = d.id AND x.annullata = 0)`).bind(org.id).all();
  const e = enteInterno(org);
  return { vicini: results.map(d => ({ ...d, chi: nomeDonatore(d), ...motiviProspect({ ...d, campagne: JSON.parse(d.campagne) }) })).sort((a, b) => b.punti - a.punti).slice(0, 200),
    fonti: Object.entries(FONTI).map(([k, f]) => ({ id: k, nome: f.nome, per: f.per, accesa: e.fonti_accese.includes(k) })), bilanciamento: bilanciamentoCompleto(e.bilanciamento) };
});
rotta('POST', '/api/org/:slug/prospect/cerca', 'scrive', async ({ env, org, corpo }) => cercaFonte(env, org, String(corpo.fonte || ''), corpo.q));
// Si salva solo il risultato scelto: una scheda «da ricerca», senza consenso, con fonte e data. Per una persona l'informativa va mandata entro un mese (art. 14 GDPR).
rotta('POST', '/api/org/:slug/prospect/aggiungi', 'scrive', async ({ db, org, corpo }) => {
  const fonte = String(corpo.fonte || ''); controllaUso(enteInterno(org), fonte);
  const u = String(corpo.url || ''); if (u && !/^https?:\/\//.test(u)) throw new Errore('Link della fonte non valido.');
  const titolo = testo(corpo.titolo, 'nome', { obbligatorio: true }), v = daRisultato({ titolo, tipo: corpo.tipo === 'azienda' ? 'azienda' : 'persona' });
  const doppi = simili(v, (await db.prepare('SELECT * FROM donatori WHERE org_id = ?').bind(org.id).all()).results);
  if (doppi.length) throw new Errore(`C'è già: ${nomeDonatore(doppi[0])}.`, 409);
  const r = await db.prepare(`INSERT INTO donatori (org_id, token_opposizione, tipo, nome, cognome, ragione_sociale, fonte_dato, note) VALUES (?, ?, ?, ?, ?, ?, 'ricerca', ?) RETURNING id`)
    .bind(org.id, auth.token(), v.tipo, v.nome ?? '', v.cognome ?? '', v.ragione_sociale ?? null, `Trovato su ${FONTI[fonte].nome} il ${oggiRoma()}`).first();
  await db.prepare('INSERT INTO arricchimenti (org_id, donatore_id, fonte, titolo, descrizione, url) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(org.id, r.id, fonte, titolo, testo(corpo.descrizione, 'descrizione', { max: 500 }), u.slice(0, 500) || null).run();
  return { id: r.id, informativa: v.tipo === 'persona' ? 'entro un mese' : null };
});
rotta('DELETE', '/api/org/:slug/arricchimenti/:aid', 'scrive', async ({ db, org, p }) => {
  await db.prepare('DELETE FROM arricchimenti WHERE id = ? AND org_id = ?').bind(id(p.aid), org.id).run();
  return { ok: true };
});

// --- Campi personalizzati dei donatori (stile Notion): l'amministratore li aggiunge, chi scrive li compila ---
const campo = (c, vecchio = {}) => {
  const nome = testo(c.nome ?? vecchio.nome, 'nome', { obbligatorio: true, max: 60 }), tipo = scelta(c.tipo ?? vecchio.tipo, Object.keys(TIPI_CAMPO), 'Tipo di campo');
  const opzioni = tipo === 'scelta' ? [...new Set((Array.isArray(c.opzioni) ? c.opzioni : JSON.parse(vecchio.opzioni || '[]')).map(x => String(x).trim().slice(0, 60)).filter(Boolean))] : [];
  if (tipo === 'scelta' && !opzioni.length) throw new Errore('Scrivi almeno una voce tra cui scegliere.');
  return { nome, tipo, opzioni: JSON.stringify(opzioni.slice(0, 50)), privacy: (c.privacy ?? vecchio.privacy) ? 1 : 0 };
};
rotta('GET', '/api/org/:slug/campi', 'org', async ({ db, org }) => ({ campi: await campiDi(db, org), tipi: TIPI_CAMPO }));
rotta('POST', '/api/org/:slug/campi', 'admin', async ({ db, org, corpo }) => {
  const c = campo(corpo), chiave = chiaveDi(c.nome);
  if (!chiave) throw new Errore('Il nome deve contenere lettere o cifre.');
  return db.prepare('INSERT INTO campi (org_id, chiave, nome, tipo, opzioni, privacy, ordine) VALUES (?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(ordine), 0) + 1 FROM campi WHERE org_id = ?1)) RETURNING id')
    .bind(org.id, chiave, c.nome, c.tipo, c.opzioni, c.privacy).first();
});
rotta('PUT', '/api/org/:slug/campi/:cid', 'admin', async ({ db, org, p, corpo }) => {
  const v = await db.prepare('SELECT * FROM campi WHERE id = ? AND org_id = ?').bind(id(p.cid), org.id).first();
  if (!v) throw new Errore('Campo non trovato.', 404);
  const c = campo(corpo, v);
  await db.prepare('UPDATE campi SET nome = ?, tipo = ?, opzioni = ?, privacy = ? WHERE id = ?').bind(c.nome, c.tipo, c.opzioni, c.privacy, v.id).run();
  return { ok: true };
});
// Il valore resta nei donatori finché non si risalvano: chi lo cancella per sbaglio lo ricrea con lo stesso nome.
rotta('DELETE', '/api/org/:slug/campi/:cid', 'admin', async ({ db, org, p }) => {
  await db.prepare('DELETE FROM campi WHERE id = ? AND org_id = ?').bind(id(p.cid), org.id).run();
  return { ok: true };
});

// --- Documenti dell'ente e logo (come JazzAsso): i file in R2, nel database nome e tipo ---
const AMBITI_DOC = { statuto: 'Statuto', atto: 'Atto costitutivo', pif: 'Fascicolo PIF / iscrizione', delega: 'Deleghe di firma', bilancio: 'Bilanci e rendiconti', altro: 'Altri documenti' };
const MIME = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', odt: 'application/vnd.oasis.opendocument.text',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ods: 'application/vnd.oasis.opendocument.spreadsheet', csv: 'text/csv', txt: 'text/plain', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
const MAX_FILE = 20 * 1024 * 1024, MAX_LOGO = 2 * 1024 * 1024;
const docDi = async (db, org, did) => { const d = await db.prepare('SELECT * FROM documenti WHERE id = ? AND org_id = ?').bind(id(did), org.id).first(); if (!d) throw new Errore('Documento non trovato.', 404); return d; };
const scarica = (o, mime, nome, vedi) => new Response(o.body, { headers: { 'content-type': mime, 'x-content-type-options': 'nosniff', 'content-security-policy': "sandbox; default-src 'none'; img-src 'self'",
  'content-disposition': `${vedi ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(nome)}`, 'cache-control': 'private, max-age=300' } });
rotta('GET', '/api/org/:slug/documenti', 'org', async ({ db, org }) => (await db.prepare('SELECT id, ambito, nome, mime, byte, creato FROM documenti WHERE org_id = ? ORDER BY ambito, creato DESC').bind(org.id).all()).results);
rotta('POST', '/api/org/:slug/documenti', 'admin', async ({ env, db, org, url, file }) => {
  const ambito = scelta(url.searchParams.get('ambito'), Object.keys(AMBITI_DOC), 'Tipo di documento'), est = file.nome.split('.').pop().toLowerCase(), mime = MIME[est];
  if (!mime) throw new Errore('Formato non accettato: PDF, Word, Excel, OpenDocument, CSV, testo o immagini.', 415);
  if (file.byte.length > MAX_FILE) throw new Errore('Il file supera i 20 MB.', 413);
  const chiave = `org/${org.id}/doc/${crypto.randomUUID()}.${est}`;
  await env.FILE.put(chiave, file.byte, { httpMetadata: { contentType: mime } });
  return db.prepare('INSERT INTO documenti (org_id, ambito, nome, mime, byte, chiave) VALUES (?, ?, ?, ?, ?, ?) RETURNING id').bind(org.id, ambito, file.nome.slice(0, 200), mime, file.byte.length, chiave).first();
}, { file: true });
rotta('GET', '/api/org/:slug/documenti/:did/file', 'org', async ({ env, db, org, p, url }) => {
  const d = await docDi(db, org, p.did), o = await env.FILE.get(d.chiave);
  if (!o) throw new Errore('File non trovato.', 404);
  return scarica(o, d.mime, d.nome, url.searchParams.has('vedi') && /^(application\/pdf|image\/)/.test(d.mime));
});
rotta('DELETE', '/api/org/:slug/documenti/:did', 'admin', async ({ env, db, org, p }) => {
  const d = await docDi(db, org, p.did);
  await env.FILE.delete(d.chiave); await db.prepare('DELETE FROM documenti WHERE id = ?').bind(d.id).run();
  return { ok: true };
});
// Logo: PNG, JPG o WebP fino a 2 MB, riconosciuto dai byte e non dal nome (niente SVG: potrebbe contenere script).
const tipoLogo = b => b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : new TextDecoder('latin1').decode(b.subarray(8, 12)) === 'WEBP' ? 'image/webp' : null;
rotta('POST', '/api/org/:slug/logo', 'admin', async ({ env, db, org, file }) => {
  if (file.byte.length > MAX_LOGO) throw new Errore('Il logo supera i 2 MB.', 413);
  const mime = tipoLogo(file.byte);
  if (!mime) throw new Errore('Il logo deve essere PNG, JPG o WebP.', 415);
  const chiave = `org/${org.id}/logo-${crypto.randomUUID().slice(0, 8)}`;
  await env.FILE.put(chiave, file.byte, { httpMetadata: { contentType: mime } });
  if (org.logo) await env.FILE.delete(org.logo);
  await db.prepare('UPDATE organizzazioni SET logo = ? WHERE id = ?').bind(chiave, org.id).run();
  return { ok: true };
}, { file: true });
rotta('GET', '/api/org/:slug/logo', 'org', async ({ env, org }) => {
  const o = org.logo && await env.FILE.get(org.logo);
  if (!o) throw new Errore('Nessun logo.', 404);
  return scarica(o, o.httpMetadata?.contentType || 'image/png', 'logo', true);
});
rotta('DELETE', '/api/org/:slug/logo', 'admin', async ({ env, db, org }) => {
  if (org.logo) await env.FILE.delete(org.logo);
  await db.prepare('UPDATE organizzazioni SET logo = NULL WHERE id = ?').bind(org.id).run();
  return { ok: true };
});

// --- Firmatari: legale rappresentante e delegati, con la firma in immagine (solo per le stampe, mai nelle email) ---
const MAX_FIRMA = 1024 * 1024;
const firmatariDi = async (db, org) => (await db.prepare('SELECT * FROM firmatari WHERE org_id = ? ORDER BY tipo = \'delegato\', id').bind(org.id).all()).results;
// Chi firma per un uso, senza la chiave del file: l'immagine si chiede alla sua rotta.
const firmaPer = async (db, org, uso) => { const f = firmatarioPer(await firmatariDi(db, org), uso, oggiRoma()); return f && { id: f.id, nome: f.nome, ruolo: f.ruolo, ha_firma: !!f.firma }; };
const firmatarioDi = async (db, org, fid) => { const f = await db.prepare('SELECT * FROM firmatari WHERE id = ? AND org_id = ?').bind(id(fid), org.id).first(); if (!f) throw new Errore('Firmatario non trovato.', 404); return f; };
const campiFirmatario = c => {
  const v = { nome: testo(c.nome, 'nome', { obbligatorio: true, max: 120 }), ruolo: testo(c.ruolo, 'ruolo', { obbligatorio: true, max: 120 }), tipo: scelta(c.tipo || 'delegato', ['legale', 'delegato'], 'Tipo'),
    delega_dal: data(c.delega_dal, 'inizio della delega'), delega_al: data(c.delega_al, 'fine della delega'),
    firma_ricevute: c.firma_ricevute ? 1 : 0, firma_documenti: c.firma_documenti ? 1 : 0, firma_email: c.firma_email ? 1 : 0 };
  if (v.tipo === 'legale') { v.delega_dal = null; v.delega_al = null; }
  if (v.delega_dal && v.delega_al && v.delega_al < v.delega_dal) throw new Errore('La delega finisce prima di iniziare.');
  return v;
};
rotta('GET', '/api/org/:slug/firmatari', 'utente', async ({ db, org }) => (await firmatariDi(db, org)).map(({ firma, ...f }) => ({ ...f, ha_firma: !!firma, in_corso: inCorso(f, oggiRoma()) })));
rotta('POST', '/api/org/:slug/firmatari', 'admin', async ({ db, org, corpo }) => {
  const v = campiFirmatario(corpo), k = Object.keys(v);
  if (v.tipo === 'legale' && await db.prepare("SELECT 1 FROM firmatari WHERE org_id = ? AND tipo = 'legale'").bind(org.id).first()) throw new Errore('Il legale rappresentante c\'è già: modifica quello.', 409);
  return db.prepare(`INSERT INTO firmatari (org_id, ${k.join(', ')}) VALUES (?, ${k.map(() => '?').join(', ')}) RETURNING id`).bind(org.id, ...Object.values(v)).first();
});
rotta('PUT', '/api/org/:slug/firmatari/:fid', 'admin', async ({ db, org, p, corpo }) => {
  const f = await firmatarioDi(db, org, p.fid), v = campiFirmatario({ ...corpo, tipo: f.tipo });
  await db.prepare(`UPDATE firmatari SET ${Object.keys(v).map(k => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...Object.values(v), f.id).run();
  return { ok: true };
});
rotta('DELETE', '/api/org/:slug/firmatari/:fid', 'admin', async ({ env, db, org, p }) => {
  const f = await firmatarioDi(db, org, p.fid);
  if (f.firma) await env.FILE.delete(f.firma);
  await db.prepare('DELETE FROM firmatari WHERE id = ?').bind(f.id).run();
  return { ok: true };
});
rotta('POST', '/api/org/:slug/firmatari/:fid/firma', 'admin', async ({ env, db, org, p, file }) => {
  const f = await firmatarioDi(db, org, p.fid);
  if (file.byte.length > MAX_FIRMA) throw new Errore('L\'immagine della firma supera 1 MB.', 413);
  const mime = tipoLogo(file.byte);
  if (!mime) throw new Errore('La firma deve essere un\'immagine PNG, JPG o WebP (meglio PNG con lo sfondo trasparente).', 415);
  const chiave = `org/${org.id}/firma-${crypto.randomUUID()}`;
  await env.FILE.put(chiave, file.byte, { httpMetadata: { contentType: mime } });
  if (f.firma) await env.FILE.delete(f.firma);
  await db.prepare('UPDATE firmatari SET firma = ? WHERE id = ?').bind(chiave, f.id).run();
  return { ok: true };
}, { file: true });
rotta('GET', '/api/org/:slug/firmatari/:fid/firma', 'utente', async ({ env, db, org, p }) => {
  const f = await firmatarioDi(db, org, p.fid), o = f.firma && await env.FILE.get(f.firma);
  if (!o) throw new Errore('Nessuna firma.', 404);
  return new Response(o.body, { headers: { 'content-type': o.httpMetadata?.contentType || 'image/png', 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' } });
});
rotta('DELETE', '/api/org/:slug/firmatari/:fid/firma', 'admin', async ({ env, db, org, p }) => {
  const f = await firmatarioDi(db, org, p.fid);
  if (f.firma) await env.FILE.delete(f.firma);
  await db.prepare('UPDATE firmatari SET firma = NULL WHERE id = ?').bind(f.id).run();
  return { ok: true };
});
// Il logo è pubblico: serve alle email, che si aprono fuori da JazzDonor.
rotta('GET', '/api/pubblico/:slug/logo', 'pubblico', async ({ env, db, p }) => {
  const org = await db.prepare('SELECT logo FROM organizzazioni WHERE slug = ?').bind(p.slug).first(), o = org?.logo && await env.FILE.get(org.logo);
  if (!o) throw new Errore('Nessun logo.', 404);
  return new Response(o.body, { headers: { 'content-type': o.httpMetadata?.contentType || 'image/png', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=3600' } });
});

// --- Agenda: promemoria di chi contattare e quando; calendario del mese ---
const promemoriaDi = async (db, org, pid) => { const p = await db.prepare('SELECT * FROM promemoria WHERE id = ? AND org_id = ?').bind(id(pid), org.id).first(); if (!p) throw new Errore('Promemoria non trovato.', 404); return p; };
const conChi = r => r.map(p => ({ ...p, chi: nomeDonatore(p), motivi: JSON.parse(p.motivi) }));
const SEL_PROMEMORIA = 'SELECT p.*, d.tipo, d.nome, d.cognome, d.ragione_sociale, d.telefono, d.email, c.nome AS campagna FROM promemoria p JOIN donatori d ON d.id = p.donatore_id LEFT JOIN campagne c ON c.id = p.campagna_id';
rotta('GET', '/api/org/:slug/promemoria', 'utente', async ({ db, org, url }) => {
  const did = url.searchParams.get('donatore');
  return conChi((await db.prepare(`${SEL_PROMEMORIA} WHERE p.org_id = ?1 AND (?2 IS NULL OR p.donatore_id = ?2) ORDER BY p.fatto IS NOT NULL, p.quando, p.ora`).bind(org.id, did ? id(did) : null).all()).results);
});
const campagnaFacoltativa = async (db, org, v) => v ? (await campagnaDi(db, org, v)).id : null;
rotta('POST', '/api/org/:slug/promemoria', 'scrive', async ({ db, org, corpo }) => {
  const d = await donatoreDi(db, org, corpo.donatore_id), v = { ...validaPromemoria(corpo, centesimi), campagna_id: await campagnaFacoltativa(db, org, corpo.campagna_id) }, k = Object.keys(v);
  return db.prepare(`INSERT INTO promemoria (org_id, donatore_id, ${k.join(', ')}) VALUES (?, ?, ${k.map(() => '?').join(', ')}) RETURNING id`).bind(org.id, d.id, ...Object.values(v)).first();
});
rotta('PUT', '/api/org/:slug/promemoria/:pid', 'scrive', async ({ db, org, p, corpo }) => {
  const x = await promemoriaDi(db, org, p.pid), v = { ...validaPromemoria(corpo, centesimi), campagna_id: await campagnaFacoltativa(db, org, corpo.campagna_id) };
  await db.prepare(`UPDATE promemoria SET ${Object.keys(v).map(k => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...Object.values(v), x.id).run();
  return { ok: true };
});
rotta('DELETE', '/api/org/:slug/promemoria/:pid', 'scrive', async ({ db, org, p }) => {
  const x = await promemoriaDi(db, org, p.pid);
  await db.prepare('DELETE FROM promemoria WHERE id = ?').bind(x.id).run();
  return { ok: true };
});
const scadenzeDi = async (db, org) => {
  const q = s => db.prepare(s).bind(org.id);
  const [don, inc, arr, fatte] = await db.batch([
    q(`SELECT x.id, x.data, x.annullata, x.ringraziato, d.tipo, d.nome, d.cognome, d.ragione_sociale FROM donazioni x JOIN donatori d ON d.id = x.donatore_id
      WHERE x.org_id = ? AND x.annullata = 0 AND x.ringraziato IS NULL`),
    q(`SELECT c.*, EXISTS (SELECT 1 FROM cinque_mille_spese WHERE incasso_id = c.id AND voce = '5') AS accantonamento FROM cinque_mille c WHERE c.org_id = ?`),
    q(`SELECT a.id, a.fonte, a.raccolto, a.informativa_inviata, d.tipo, d.nome, d.cognome, d.ragione_sociale FROM arricchimenti a JOIN donatori d ON d.id = a.donatore_id WHERE a.org_id = ?`),
    q('SELECT chiave FROM scadenze_fatte WHERE org_id = ?')]);
  return calcolaScadenze({ ente: org, donazioni: don.results.map(x => ({ ...x, chi: nomeDonatore(x) })), incassi: inc.results,
    arricchimenti: arr.results.map(a => ({ ...a, fonte: FONTI[a.fonte]?.nome || a.fonte, chi: nomeDonatore(a) })) }, new Set(fatte.results.map(f => f.chiave)), oggiRoma());
};
rotta('GET', '/api/org/:slug/calendario', 'utente', async ({ db, org, url }) => {
  const mese = url.searchParams.get('mese') || oggiRoma().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mese)) throw new Errore('Mese non valido.');
  const q = s => db.prepare(s).bind(org.id, mese);
  const [pr, ca, dn] = await db.batch([q(`${SEL_PROMEMORIA} WHERE p.org_id = ? AND substr(p.quando, 1, 7) = ?`),
    q('SELECT nome, dal, al FROM campagne WHERE org_id = ?1 AND (substr(dal, 1, 7) = ?2 OR substr(al, 1, 7) = ?2)'),
    q("SELECT id, tipo, nome, cognome, ragione_sociale, data_nascita FROM donatori WHERE org_id = ?1 AND data_nascita IS NOT NULL AND opposto_marketing = 0 AND ?2 = ?2")]);
  return { mese, oggi: oggiRoma(), eventi: eventiMese(mese, { promemoria: pr.results.map(p => ({ ...p, chi: nomeDonatore(p) })), scadenze: await scadenzeDi(db, org), campagne: ca.results,
    donatori: dn.results.map(d => ({ ...d, chi: nomeDonatore(d) })) }) };
});

// --- Cerca ovunque (Ctrl K): donatori, campagne, ricevute, documenti, promemoria ---
rotta('GET', '/api/org/:slug/cerca', 'utente', async ({ db, org, url }) => {
  const q = String(url.searchParams.get('q') || '').trim().slice(0, 80);
  if (q.length < 2) return [];
  const like = `%${q.replace(/[%_\\]/g, c => '\\' + c)}%`, b = s => db.prepare(s).bind(org.id, like);
  const ric = q.match(/^(\d+)\s*\/\s*(\d{4})$/);
  const [d, c, doc, pr, x] = await db.batch([
    b(`SELECT id, tipo, nome, cognome, ragione_sociale, email, citta FROM donatori WHERE org_id = ?1 AND (coalesce(nome, '') || ' ' || coalesce(cognome, '') || ' ' || coalesce(cognome, '') || ' ' || coalesce(nome, '') || ' ' || coalesce(ragione_sociale, '') || ' ' || coalesce(email, '') || ' ' || coalesce(telefono, '') || ' ' || coalesce(telefono_casa, '') || ' ' || coalesce(codice_fiscale, '') || ' ' || coalesce(citta, '') || ' ' || coalesce(note, '') || ' ' || coalesce(motivazione, '')) LIKE ?2 ESCAPE '\\' LIMIT 8`),
    b(`SELECT id, nome, citta, dal FROM campagne WHERE org_id = ?1 AND (nome || ' ' || coalesce(luogo, '') || ' ' || coalesce(citta, '') || ' ' || coalesce(partner, '') || ' ' || coalesce(oggetto, '') || ' ' || coalesce(note, '')) LIKE ?2 ESCAPE '\\' LIMIT 5`),
    b(`SELECT id, nome, ambito FROM documenti WHERE org_id = ?1 AND nome LIKE ?2 ESCAPE '\\' LIMIT 5`),
    b(`SELECT p.id, p.quando, p.donatore_id, d.tipo, d.nome, d.cognome, d.ragione_sociale FROM promemoria p JOIN donatori d ON d.id = p.donatore_id WHERE p.org_id = ?1 AND p.fatto IS NULL AND coalesce(p.nota, '') LIKE ?2 ESCAPE '\\' LIMIT 5`),
    ric ? db.prepare('SELECT x.id, x.ricevuta, x.anno, x.data, d.tipo, d.nome, d.cognome, d.ragione_sociale FROM donazioni x JOIN donatori d ON d.id = x.donatore_id WHERE x.org_id = ? AND x.ricevuta = ? AND x.anno = ?').bind(org.id, +ric[1], +ric[2])
      : b(`SELECT x.id, x.ricevuta, x.anno, x.data, d.tipo, d.nome, d.cognome, d.ragione_sociale FROM donazioni x JOIN donatori d ON d.id = x.donatore_id WHERE x.org_id = ?1 AND (coalesce(x.note, '') || ' ' || coalesce(x.luogo, '')) LIKE ?2 ESCAPE '\\' LIMIT 5`)]);
  return [
    ...d.results.map(v => ({ gruppo: 'Donatori', nome: nomeDonatore(v), sotto: [v.citta, v.email].filter(Boolean).join(', '), a: `/donatori?d=${v.id}` })),
    ...c.results.map(v => ({ gruppo: 'Campagne', nome: v.nome, sotto: v.citta, data: v.dal, a: '/campagne' })),
    ...x.results.map(v => ({ gruppo: 'Donazioni', nome: `${v.ricevuta ? `Ricevuta ${v.ricevuta}/${v.anno}` : 'Donazione'} di ${nomeDonatore(v)}`, data: v.data, a: v.ricevuta ? `/stampa/ricevuta/${v.id}` : `/donazioni?anno=${v.data.slice(0, 4)}` })),
    ...pr.results.map(v => ({ gruppo: 'Da contattare', nome: nomeDonatore(v), data: v.quando, a: `/donatori?d=${v.donatore_id}` })),
    ...doc.results.map(v => ({ gruppo: 'Documenti dell\'ente', nome: v.nome, sotto: AMBITI_DOC[v.ambito], a: '/ente' }))];
});

// --- Connessioni senza account: calendario .ics e modulo del sito, ognuno con un link segreto ---
rotta('GET', '/api/org/:slug/connessioni', 'utente', async ({ env, org, url, utente }) => ({
  email: env.BREVO_API_KEY ? 'brevo' : 'prova', mittente: org.mittente_email || null, rubrica: !!org.rubrica_url,
  // Il link apre l'agenda con i nomi dei donatori senza accesso: lo vede solo chi lo può creare e spegnere.
  calendario: utente.ruolo === 'admin' && org.calendario_token ? `${url.origin}/api/ics/${org.calendario_token}.ics` : null,
  modulo: org.modulo_token ? `${url.origin}/api/modulo/${org.modulo_token}` : null }));
for (const [k, col] of [['calendario', 'calendario_token'], ['modulo', 'modulo_token']]) {
  rotta('POST', `/api/org/:slug/connessioni/${k}`, 'admin', async ({ db, org }) => { await db.prepare(`UPDATE organizzazioni SET ${col} = ? WHERE id = ?`).bind(auth.token(), org.id).run(); return { ok: true }; });
  rotta('DELETE', `/api/org/:slug/connessioni/${k}`, 'admin', async ({ db, org }) => { await db.prepare(`UPDATE organizzazioni SET ${col} = NULL WHERE id = ?`).bind(org.id).run(); return { ok: true }; });
}
// Il calendario da abbonare: agenda aperta (da 30 giorni fa a 90 avanti), scadenze, campagne. Nomi sì, importi e note no.
rotta('GET', '/api/ics/:file', 'pubblico', async ({ db, p, url }) => {
  const t = p.file.replace(/\.ics$/, ''), org = /^[a-f0-9]{32,}$/.test(t) && await db.prepare('SELECT * FROM organizzazioni WHERE calendario_token = ?').bind(t).first();
  if (!org) throw new Errore('Calendario non trovato.', 404);
  const oggi = oggiRoma();
  const [pr, ca] = await db.batch([db.prepare(`${SEL_PROMEMORIA} WHERE p.org_id = ? AND p.fatto IS NULL AND p.quando BETWEEN ? AND ?`).bind(org.id, piuGiorni(oggi, -30), piuGiorni(oggi, 90)),
    db.prepare('SELECT id, nome, dal, al FROM campagne WHERE org_id = ? AND (dal IS NOT NULL OR al IS NOT NULL)').bind(org.id)]);
  const ev = [
    ...pr.results.map(x => ({ uid: `promemoria-${x.id}@jazzdonor`, data: x.quando, ora: x.ora, titolo: `Contattare ${nomeDonatore(x)}`, descrizione: JSON.parse(x.motivi).map(k => MOTIVI[k]).join(', '), url: `${url.origin}/donatori?d=${x.donatore_id}` })),
    ...(await scadenzeDi(db, org)).filter(s => s.data >= piuGiorni(oggi, -30)).map(s => ({ uid: `scadenza-${s.chiave.replace(/[^a-z0-9-]/gi, '-')}@jazzdonor`, data: s.data, titolo: s.cosa, url: `${url.origin}/scadenze` })),
    ...ca.results.flatMap(c => [c.dal && { uid: `campagna-${c.id}-inizio@jazzdonor`, data: c.dal, titolo: `Inizia «${c.nome}»` }, c.al && { uid: `campagna-${c.id}-fine@jazzdonor`, data: c.al, titolo: `Finisce «${c.nome}»` }].filter(Boolean))];
  return new Response(ics(`JazzDonor · ${org.nome}`, ev), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'private, max-age=900', 'x-robots-tag': 'noindex' } });
});
// Il modulo del sito: chi lascia i suoi dati diventa un donatore "da modulo", con l'informativa data oggi.
// Il link del modulo è pubblico (sta nel sito): chiunque può scrivere un'email altrui. Per questo il modulo non dà il consenso
// e non fa partire email automatiche: la casella spuntata diventa una nota «consenso da confermare» per l'ente.
// Accetta un modulo HTML normale (è fatto per altri siti: lo protegge il link segreto, non il controllo CSRF).
const SI = v => /^(on|1|true|si|sì|yes)$/i.test(String(v ?? '').trim());
rotta('POST', '/api/modulo/:t', 'pubblico', async ({ db, p, corpo, req }) => {
  const org = /^[a-f0-9]{32,}$/.test(p.t) && await db.prepare('SELECT id, nome, sito FROM organizzazioni WHERE modulo_token = ?').bind(p.t).first();
  if (!org) throw new Errore('Modulo non trovato.', 404);
  const chiave = `modulo:${org.id}:${req.headers.get('cf-connecting-ip') || 'locale'}`, da = Date.now() - 3600e3;
  const { n } = await db.prepare('SELECT count(*) AS n FROM tentativi WHERE chiave = ? AND quando > ?').bind(chiave, da).first();
  if (n >= 20) throw new Errore('Troppi invii: riprova tra un\'ora.', 429);
  await db.prepare('INSERT INTO tentativi (chiave, quando) VALUES (?, ?)').bind(chiave, Date.now()).run();
  // Si torna solo su questa app o sul sito dell'ente: niente rimandi verso siti di altri.
  const host = u => { try { return new URL(u).host; } catch { return null; } };
  const ritorno = /^https?:\/\//.test(corpo.ritorno || '') && [new URL(req.url).host, host(org.sito)].includes(host(corpo.ritorno)) ? String(corpo.ritorno).slice(0, 500) : null;
  const fine = () => ritorno ? Response.redirect(ritorno, 303) : { ok: true, messaggio: `Grazie! ${org.nome} ha ricevuto i tuoi dati.` };
  if (corpo.sito_web) return fine(); // trappola per i robot: il campo è nascosto alle persone
  const em = String(corpo.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw new Errore('Serve un indirizzo email valido.');
  const consenso = SI(corpo.consenso) ? 1 : 0, messaggio = testo(corpo.messaggio, 'messaggio', { max: 2000 }), oggi = oggiRoma();
  const nota = `Dal modulo del sito il ${oggi}${messaggio ? `: ${messaggio}` : ''}${consenso ? '. Ha spuntato «voglio ricevere notizie e appelli»: consenso da confermare (per esempio rispondendo a un\'email) prima di mandare appelli.' : ''}`;
  const c = await db.prepare('SELECT id, note FROM donatori WHERE org_id = ? AND lower(email) = ?').bind(org.id, em).first();
  // Le note scritte dall'ente non si tagliano mai: se sono già lunghe, il nuovo messaggio non si aggiunge.
  if (c) { if ((c.note || '').length + nota.length < 4000) await db.prepare('UPDATE donatori SET note = ? WHERE id = ?').bind([c.note, nota].filter(Boolean).join('\n'), c.id).run(); }
  else {
    await db.prepare(`INSERT INTO donatori (org_id, token_opposizione, tipo, nome, cognome, email, telefono, citta, note, fonte_dato, informativa, consenso_email, consenso_data)
    VALUES (?, ?, 'persona', ?, ?, ?, ?, ?, ?, 'modulo', ?, 0, NULL)`).bind(org.id, auth.token(), testo(corpo.nome, 'nome', { max: 100 }) || '', testo(corpo.cognome, 'cognome', { max: 100 }) || '', em,
      testo(corpo.telefono, 'telefono', { max: 40 }), testo(corpo.citta, 'città', { max: 100 }), nota, oggi).run();
  }
  return fine();
}, { modulo: true });

// Il corpo si legge contando i byte: oltre il massimo ci si ferma, anche senza content-length (invio a pezzi).
const MAX_JSON = 8 * 1024 * 1024, MAX_PUBBLICO = 64 * 1024; // 8 MB bastano per un CSV da 2 milioni di caratteri; senza accesso si mandano solo moduli brevi
async function leggiCorpo(req, max) {
  if (!req.body) return new Uint8Array();
  const pezzi = []; let n = 0;
  const r = req.body.getReader();
  for (let x = await r.read(); !x.done; x = await r.read()) { n += x.value.length; if (n > max) { await r.cancel().catch(() => {}); return null; } pezzi.push(x.value); }
  const tutto = new Uint8Array(n); let i = 0; for (const p of pezzi) { tutto.set(p, i); i += p.length; }
  return tutto;
}
const troppo = () => json({ errore: 'Dati troppo grandi.' }, 413);

// --- Smistamento ---
async function api(req, env) {
  const url = new URL(req.url), db = env.DB;
  const r = rotte.find(x => x.metodo === req.method && x.re.test(url.pathname));
  if (!r) return json({ errore: 'Pagina non trovata.' }, 404);
  const p = url.pathname.match(r.re).groups || {};
  const ctx = { req, env, db, url, p, corpo: {} };
  // Le altre app Jazz entrano con la loro chiave (Bearer jazz_…), non con la sessione.
  if (r.livello === 'app') {
    const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const k = t && await db.prepare('SELECT id, org_id FROM chiavi_app WHERE hash = ?').bind(await auth.sha(t)).first();
    if (!k) return json({ errore: 'Chiave mancante o non valida.' }, 401);
    ctx.org = await db.prepare('SELECT * FROM organizzazioni WHERE id = ?').bind(k.org_id).first();
    await db.prepare("UPDATE chiavi_app SET ultimo_uso = datetime('now') WHERE id = ?").bind(k.id).run();
  } else {
    ctx.utente = await auth.utenteDaRichiesta(db, req);
    if (r.livello !== 'pubblico') {
      if (!ctx.utente) return json({ errore: 'Devi entrare con il tuo account.' }, 401);
      const admin = ctx.utente.ruolo === 'admin';
      if (p.slug) {
        ctx.org = await db.prepare(admin ? 'SELECT * FROM organizzazioni WHERE slug = ?'
          : 'SELECT o.* FROM organizzazioni o JOIN utenti_org uo ON uo.org_id = o.id AND uo.utente_id = ?2 WHERE o.slug = ?1').bind(p.slug, ...(admin ? [] : [ctx.utente.id])).first();
        if (!ctx.org) return json({ errore: 'Organizzazione non trovata.' }, 404);
      }
      if (r.livello === 'admin' && !admin) return json({ errore: "Solo l'amministratore può farlo." }, 403);
      if (r.livello === 'scrive' && ctx.utente.ruolo === 'lettore') return json({ errore: 'Hai accesso in sola lettura.' }, 403);
    }
  }
  // Il corpo si legge solo dopo aver controllato chi scrive: chi non può entrare non occupa memoria. Senza accesso il massimo è più basso.
  const max = r.livello === 'pubblico' && !r.grezzo ? MAX_PUBBLICO : MAX_JSON;
  // Chi scrive manda JSON: un modulo di un altro sito non può farlo senza permesso (difesa CSRF insieme a SameSite=Lax).
  // I file arrivano grezzi con il nome nell'intestazione x-jazz-file: un'intestazione non standard obbliga il browser a chiedere il permesso (CSRF).
  if (r.file) {
    const n = req.headers.get('x-jazz-file');
    if (!n) return json({ errore: 'Richiesta non valida.' }, 415);
    if (Number(req.headers.get('content-length')) > MAX_FILE) return json({ errore: 'Il file supera i 20 MB.' }, 413);
    const byte = await leggiCorpo(req, MAX_FILE);
    if (!byte) return json({ errore: 'Il file supera i 20 MB.' }, 413);
    ctx.file = { nome: decodeURIComponent(n).replace(/[\\/]/g, '_'), byte };
  } else if (r.grezzo) {
    // Webhook di Telegram e WhatsApp: il corpo serve intero per controllare la firma, la rotta lo verifica da sé.
    const byte = await leggiCorpo(req, max);
    if (!byte) return troppo();
    ctx.grezzo = new TextDecoder().decode(byte);
    try { ctx.corpo = JSON.parse(ctx.grezzo || '{}'); } catch { ctx.corpo = {}; }
  } else if (r.modulo && (req.headers.get('content-type') || '').startsWith('application/x-www-form-urlencoded')) {
    const byte = await leggiCorpo(req, max);
    if (!byte) return troppo();
    ctx.corpo = Object.fromEntries(new URLSearchParams(new TextDecoder().decode(byte)));
  } else if (req.method === 'POST' || req.method === 'PUT') {
    if (!(req.headers.get('content-type') || '').startsWith('application/json')) return json({ errore: 'Richiesta non valida.' }, 415);
    const byte = await leggiCorpo(req, max);
    if (!byte) return troppo();
    try { ctx.corpo = JSON.parse(new TextDecoder().decode(byte)); } catch { ctx.corpo = null; }
    if (!ctx.corpo || typeof ctx.corpo !== 'object') return json({ errore: 'Dati non validi.' }, 400);
  }
  const esito = await r.f(ctx);
  return esito instanceof Response ? esito : json(esito);
}

export default {
  // Ogni 5 minuti: la posta nuova di Gmail e Outlook entra nell'inbox e partono i passi delle sequenze (wrangler.jsonc, triggers).
  // Due cron (wrangler.jsonc): ai minuti 0, 5, 10… la posta; ai minuti 2, 7, 12… le sequenze e la pulizia. Così ognuno ha il suo budget di sottorichieste.
  async scheduled(ev, env, ctx) {
    if (ev.cron === '*/5 * * * *') return ctx.waitUntil(sincronizzaTutto(env));
    ctx.waitUntil(eseguiSequenze(env).then(() => env.DB.batch([
      env.DB.prepare('DELETE FROM tentativi WHERE quando < ?').bind(Date.now() - 864e5),
      env.DB.prepare("DELETE FROM stati_oauth WHERE scade < datetime('now')"),
      env.DB.prepare('DELETE FROM sessioni WHERE scade < ?').bind(Date.now())])));
  },
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { return await api(req, env); }
    catch (e) {
      if (e instanceof Errore) return json({ errore: e.message }, e.stato);
      if (e instanceof URIError) return json({ errore: 'Richiesta non valida.' }, 400);
      const m = String(e?.message || e);
      if (/non si cancella/.test(m)) return json({ errore: 'Una donazione con ricevuta non si cancella: si annulla.' }, 409);
      if (/FOREIGN KEY/.test(m)) return json({ errore: 'Non si può cancellare: ci sono donazioni collegate.' }, 409);
      if (/UNIQUE/.test(m)) return json({ errore: 'Esiste già: riprova.' }, 409);
      console.error(e);
      return json({ errore: 'Errore del server.' }, 500);
    }
  },
};
