// Inbox di JazzDonor: risposte dei donatori e messaggi da Gmail, Outlook (più account), WhatsApp, Telegram, note interne della squadra.
// Preso da JazzAsso (worker/rotte/connettori.js e posta.js), con i donatori al posto della rubrica. Niente AI: JazzDonor non ne ha.
// In più: ogni messaggio che entra si lega all'ultima email di JazzDonor a quella persona (appello, newsletter, campagna), così l'inbox si divide per motivo;
// e le inbox delle app Jazz si collegano tra loro (protocollo /api/v1/posta, uguale in ogni app): da qui si legge e si risponde anche ai messaggi di JazzAsso o JazzGrant.
import { Errore } from '../logica/errore.js';
import { costruisciEmail, leggiGmail, leggiOutlook, rispondereDaSoli, b64url } from '../logica/posta.js';
import { cifra, decifra } from './segreti.js';
import * as auth from './auth.js';
// Ogni chiamata esterna ha un tempo massimo: un servizio lento non tiene appesa la richiesta (chi passa un suo signal tiene il suo).
const fetch = (u, o = {}) => globalThis.fetch(u, { signal: AbortSignal.timeout(15000), ...o });

export const CANALI = ['gmail', 'outlook', 'telegram', 'whatsapp', 'jazz', 'app'];
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';
const GRAPH_MS = 'https://graph.microsoft.com/v1.0/me';
// shortcut: versione della Graph API di Meta fissata qui; quando Meta la ritira (circa 2 anni) va alzata.
const GRAPH = 'https://graph.facebook.com/v23.0';
const MAX_ALLEGATI = 20 * 1024 * 1024;
const b64 = byte => { let s = ''; for (let i = 0; i < byte.length; i += 0x8000) s += String.fromCharCode(...byte.subarray(i, i + 0x8000)); return btoa(s); };
export const nomeSql = "CASE WHEN d.tipo = 'azienda' THEN d.ragione_sociale ELSE trim(coalesce(d.nome, '') || ' ' || coalesce(d.cognome, '')) END";

// --- Connettori: segreti cifrati, legati alla loro riga ---
const contesto = (orgId, tipo) => `org:${orgId}:${tipo}`;
export async function leggiConnettore(env, db, orgId, tipo) {
  const r = await db.prepare('SELECT dati, pubblico FROM connettori WHERE org_id = ? AND tipo = ?').bind(orgId, tipo).first();
  return r && { ...(await decifra(env, r.dati, contesto(orgId, tipo))), pubblico: JSON.parse(r.pubblico) };
}
async function salvaConnettore(env, db, orgId, tipo, dati, pubblico) {
  await db.prepare(`INSERT INTO connettori (org_id, tipo, dati, pubblico) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT (org_id, tipo) DO UPDATE SET dati = ?3, pubblico = ?4, creato = datetime('now')`)
    .bind(orgId, tipo, await cifra(env, dati, contesto(orgId, tipo)), JSON.stringify(pubblico)).run();
}

// --- Messaggi ---
// La persona si riconosce per email o per le ultime 9 cifre del telefono; l'email di JazzDonor a cui risponde è l'ultima mandata a lei negli ultimi 90 giorni.
export async function salvaMessaggio(db, orgId, m) {
  let d = null;
  if (m.email) d = await db.prepare('SELECT id FROM donatori WHERE org_id = ? AND lower(email) = lower(?)').bind(orgId, m.email).first();
  if (!d && m.telefono) {
    // shortcut: scorre i telefoni dell'ente; con molte migliaia di donatori serve una colonna con le cifre normalizzate.
    const coda = String(m.telefono).replace(/\D/g, '').slice(-9);
    d = coda.length === 9 && (await db.prepare('SELECT id, telefono, telefono_casa FROM donatori WHERE org_id = ? AND (telefono IS NOT NULL OR telefono_casa IS NOT NULL)').bind(orgId).all())
      .results.find(x => [x.telefono, x.telefono_casa].some(t => t && t.replace(/\D/g, '').endsWith(coda)));
  }
  const e = (m.verso || 'entra') === 'entra' && (d || m.email) ? await db.prepare(`SELECT id FROM email WHERE org_id = ?1 AND (donatore_id = ?2 OR lower(destinatario) = lower(?3))
    AND stato != 'errore' AND quando > datetime('now', '-90 days') ORDER BY id DESC LIMIT 1`).bind(orgId, d?.id ?? null, m.email ?? null).first() : null;
  const r = await db.prepare(`INSERT INTO messaggi (org_id, canale, conto, filo, esterno_id, verso, da, da_nome, a, oggetto, testo, data, stato, donatore_id, email_id, allegati, utente_id, autore)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, coalesce(?, datetime('now')), ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id`)
    .bind(orgId, m.canale, m.conto || '', m.filo, m.esterno_id ?? null, m.verso || 'entra', m.da ?? null, m.da_nome ?? null, m.a ?? null, m.oggetto ?? null, m.testo || '',
      m.data ?? null, m.stato || 'ricevuto', d?.id ?? m.donatore_id ?? null, e?.id ?? null, JSON.stringify(m.allegati || []), m.utente_id ?? null, m.autore ?? null).first();
  return r?.id ?? null;
}

export async function documentiDa(env, db, orgId, ids = []) {
  const out = [];
  for (const did of ids.slice(0, 10)) {
    const d = await db.prepare('SELECT nome, mime, chiave FROM documenti WHERE id = ? AND org_id = ?').bind(Number(did), orgId).first();
    if (!d) throw new Errore('Allegato non trovato.', 404);
    const o = await env.FILE.get(d.chiave);
    if (!o) throw new Errore(`Il file «${d.nome}» non c'è più.`, 404);
    out.push({ nome: d.nome, mime: d.mime, byte: new Uint8Array(await o.arrayBuffer()) });
  }
  if (out.reduce((s, f) => s + f.byte.length, 0) > MAX_ALLEGATI) throw new Errore('Gli allegati superano i 20 MB insieme.');
  return out;
}

// Manda un messaggio sul suo canale e lo salva nell'inbox. m: { canale, conto, a, oggetto, testo, filo, allegati: [id documenti], utente_id, autore, rispondeA }
export async function invia(env, db, org, m) {
  const allegati = await documentiDa(env, db, org.id, m.allegati);
  let esterno = null, filo = m.filo;
  if (m.canale === 'gmail') {
    const raw = costruisciEmail({ da: `${org.mittente_nome || org.nome} <${m.conto}>`, a: m.a, oggetto: m.oggetto || `Messaggio da ${org.nome}`, testo: m.testo, rispondeA: m.rispondeA, allegati, automatica: m.automatica });
    const r = await fetch(`${GMAIL}/messages/send`, { method: 'POST', headers: { authorization: 'Bearer ' + await tokenGoogle(env, db, org.id, m.conto), 'content-type': 'application/json' },
      body: JSON.stringify({ raw: b64url(new TextEncoder().encode(raw)), ...(filo?.startsWith('gmail:') ? { threadId: filo.slice(6) } : {}) }) }).then(x => x.json());
    if (!r.id) throw new Errore(`Gmail non ha mandato il messaggio: ${r.error?.message || 'riprova'}.`, 502);
    esterno = r.id; filo = `gmail:${r.threadId}`;
  } else if (m.canale === 'outlook') {
    const h = { authorization: 'Bearer ' + await tokenOutlook(env, db, org.id, m.conto), 'content-type': 'application/json' };
    const att = allegati.map(f => ({ '@odata.type': '#microsoft.graph.fileAttachment', name: f.nome, contentType: f.mime, contentBytes: b64(f.byte) }));
    // In un filo esistente si risponde all'ultimo messaggio arrivato, così Outlook tiene la conversazione insieme.
    const ultimo = filo?.startsWith('outlook:') && await db.prepare("SELECT esterno_id FROM messaggi WHERE org_id = ? AND filo = ? AND verso = 'entra' AND esterno_id IS NOT NULL ORDER BY data DESC LIMIT 1").bind(org.id, filo).first();
    const r = ultimo ? await fetch(`${GRAPH_MS}/messages/${ultimo.esterno_id}/reply`, { method: 'POST', headers: h, body: JSON.stringify({ comment: m.testo, message: { attachments: att } }) })
      : await fetch(`${GRAPH_MS}/sendMail`, { method: 'POST', headers: h, body: JSON.stringify({ saveToSentItems: true, message: { subject: m.oggetto || `Messaggio da ${org.nome}`, body: { contentType: 'Text', content: m.testo },
        toRecipients: String(m.a).split(',').map(x => ({ emailAddress: { address: x.trim() } })), attachments: att } }) });
    if (!r.ok) throw new Errore(`Outlook non ha mandato il messaggio: ${(await r.json().catch(() => ({}))).error?.message || r.status}.`, 502);
    filo ||= `outlook:nuovo-${crypto.randomUUID()}`; // il conversationId vero arriva con la prossima sincronizzazione
  } else if (m.canale === 'telegram') {
    const t = await leggiConnettore(env, db, org.id, 'telegram'), chat = (filo || '').replace(/^telegram:/, '') || m.a;
    if (!t) throw new Errore('Telegram non è collegato.', 409);
    const r = await fetch(`https://api.telegram.org/bot${t.token}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text: m.testo }) }).then(x => x.json());
    if (!r.ok) throw new Errore(`Telegram: ${r.description || 'messaggio non mandato'}.`, 502);
    for (const f of allegati) {
      const fd = new FormData(); fd.append('chat_id', chat); fd.append('document', new Blob([f.byte], { type: f.mime }), f.nome);
      await fetch(`https://api.telegram.org/bot${t.token}/sendDocument`, { method: 'POST', body: fd });
    }
    esterno = `${chat}:${r.result.message_id}`; filo = `telegram:${chat}`;
  } else if (m.canale === 'whatsapp') {
    const w = await leggiConnettore(env, db, org.id, 'whatsapp'), a = (filo || '').replace(/^whatsapp:/, '') || String(m.a || '').replace(/\D/g, '');
    if (!w) throw new Errore('WhatsApp non è collegato.', 409);
    const manda = corpo => fetch(`${GRAPH}/${w.numero_id}/messages`, { method: 'POST', headers: { authorization: 'Bearer ' + w.token, 'content-type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', to: a, ...corpo }) }).then(x => x.json());
    const r = await manda({ type: 'text', text: { body: m.testo } });
    // WhatsApp accetta messaggi liberi solo entro 24 ore dall'ultimo messaggio della persona: dopo servono i modelli approvati da Meta.
    if (!r.messages) throw new Errore(`WhatsApp: ${r.error?.error_data?.details || r.error?.message || 'messaggio non mandato'}.`, 502);
    for (const f of allegati) {
      const fd = new FormData(); fd.append('messaging_product', 'whatsapp'); fd.append('type', f.mime); fd.append('file', new Blob([f.byte], { type: f.mime }), f.nome);
      const up = await fetch(`${GRAPH}/${w.numero_id}/media`, { method: 'POST', headers: { authorization: 'Bearer ' + w.token }, body: fd }).then(x => x.json());
      if (up.id) await manda({ type: 'document', document: { id: up.id, filename: f.nome } });
    }
    esterno = r.messages[0].id; filo = `whatsapp:${a}`;
  } else if (m.canale !== 'jazz') throw new Errore('Da qui non si scrive su questo canale.');
  // Le note interne (canale jazz) restano nel filo: le vede solo la squadra.
  return salvaMessaggio(db, org.id, { canale: m.canale, conto: m.conto || '', filo: filo || `jazz:${crypto.randomUUID()}`, esterno_id: esterno, verso: 'esce', a: m.a, oggetto: m.oggetto, testo: m.testo,
    stato: 'inviato', utente_id: m.utente_id, autore: m.autore, donatore_id: m.donatore_id, allegati: (m.allegati || []).map(Number) });
}

// Dopo un messaggio che entra: risposta automatica se c'è, se è il primo del filo e al massimo una ogni 7 giorni alla stessa persona:
// il mittente di un'email si può falsificare, e così nessuno riempie la casella di qualcun altro.
const AUTOMATICA = 'Risposta automatica';
export async function dopoArrivo(env, db, org, mid, { automatico = false } = {}) {
  if (!mid) return;
  const m = await db.prepare('SELECT * FROM messaggi WHERE id = ?').bind(mid).first();
  const { n, recente } = await db.prepare(`SELECT count(*) AS n, EXISTS (SELECT 1 FROM messaggi WHERE org_id = ?1 AND verso = 'esce' AND autore = ?3 AND lower(a) = lower(?4) AND data > datetime('now', '-7 days')) AS recente
    FROM messaggi WHERE org_id = ?1 AND filo = ?2`).bind(org.id, m.filo, AUTOMATICA, m.da).first();
  if (recente) return;
  const nostri = (await db.prepare("SELECT pubblico FROM connettori WHERE org_id = ? AND (tipo LIKE 'google:%' OR tipo LIKE 'outlook:%')").bind(org.id).all()).results.map(r => JSON.parse(r.pubblico).email);
  if (!rispondereDaSoli({ primoDelFilo: n === 1, automatico, da: m.da, nostri })) return;
  const auto = (await db.prepare('SELECT testo, canali FROM risposte_tipo WHERE org_id = ? AND automatica = 1').bind(org.id).all()).results.find(r => JSON.parse(r.canali).includes(m.canale));
  if (!auto) return;
  await invia(env, db, org, { canale: m.canale, conto: m.conto, a: m.da, oggetto: m.oggetto && `Re: ${m.oggetto.replace(/^re:\s*/i, '')}`, testo: auto.testo, filo: m.filo, autore: AUTOMATICA, automatica: true })
    .catch(e => console.error('[risposta automatica]', e.message));
}

// --- Google e Microsoft: OAuth con le chiavi dell'installazione (GOOGLE_ID e GOOGLE_SEGRETO, MS_ID e MS_SEGRETO) ---
const SCOPE = ['openid', 'email', 'https://www.googleapis.com/auth/gmail.modify'];
const MS = 'https://login.microsoftonline.com/common/oauth2/v2.0';
const SCOPE_MS = 'offline_access openid email User.Read Mail.ReadWrite Mail.Send';
export async function tokenGoogle(env, db, orgId, email) {
  const g = await leggiConnettore(env, db, orgId, `google:${email}`);
  if (!g) throw new Errore('Account Google non collegato.', 404);
  const t = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ refresh_token: g.refresh, client_id: env.GOOGLE_ID, client_secret: env.GOOGLE_SEGRETO, grant_type: 'refresh_token' }) }).then(r => r.json());
  if (!t.access_token) throw new Errore(`Google ha revocato l'accesso di ${email}: ricollegalo in Impostazioni.`, 409);
  return t.access_token;
}
// Microsoft cambia il refresh token a ogni uso: si salva quello nuovo.
export async function tokenOutlook(env, db, orgId, email) {
  const tipo = `outlook:${email}`, o = await leggiConnettore(env, db, orgId, tipo);
  if (!o) throw new Errore('Account Outlook non collegato.', 404);
  const t = await fetch(`${MS}/token`, { method: 'POST', body: new URLSearchParams({ client_id: env.MS_ID, client_secret: env.MS_SEGRETO, refresh_token: o.refresh, grant_type: 'refresh_token', scope: SCOPE_MS }) }).then(r => r.json());
  if (!t.access_token) throw new Errore(`Microsoft ha revocato l'accesso di ${email}: ricollegalo in Impostazioni.`, 409);
  if (t.refresh_token && t.refresh_token !== o.refresh) await salvaConnettore(env, db, orgId, tipo, { refresh: t.refresh_token }, o.pubblico);
  return t.access_token;
}

// Gmail e Outlook: gli ultimi messaggi in arrivo, senza doppioni. Gira ogni 5 minuti (Cron) e quando qualcuno preme «Aggiorna».
// Cloudflare conta ogni lettura e chiamata (piano gratuito: 50 per giro). Un conto costa circa 5, un messaggio nuovo circa 10:
// quelli che non ci stanno entrano al giro dopo (i doppioni si saltano con una sola query).
export const budgetPosta = env => ({ n: (Number(env.SOTTORICHIESTE) || 50) - 3 });
const nuoviDi = async (db, org, canale, ids) => {
  const visti = new Set((await db.prepare('SELECT esterno_id FROM messaggi WHERE org_id = ? AND canale = ? AND esterno_id IN (SELECT value FROM json_each(?))').bind(org.id, canale, JSON.stringify(ids)).all()).results.map(r => r.esterno_id));
  return ids.filter(x => !visti.has(x));
};
async function sincronizzaGmail(env, db, org, conto, budget) {
  budget.n -= 5;
  const h = { authorization: 'Bearer ' + await tokenGoogle(env, db, org.id, conto) };
  const lista = await fetch(`${GMAIL}/messages?maxResults=25&q=${encodeURIComponent('in:inbox newer_than:7d')}`, { headers: h }).then(r => r.json());
  let nuovi = 0;
  for (const gid of await nuoviDi(db, org, 'gmail', (lista.messages || []).map(m => m.id))) {
    if (budget.n < 10) break;
    budget.n -= 10;
    const g = leggiGmail(await fetch(`${GMAIL}/messages/${gid}?format=full`, { headers: h }).then(r => r.json()));
    const mid = await salvaMessaggio(db, org.id, { canale: 'gmail', conto, ...g, email: g.da, allegati: g.allegati.map(a => ({ ...a, conto })) });
    if (mid) { nuovi++; await dopoArrivo(env, db, org, mid, { automatico: g.automatico }); }
  }
  return nuovi;
}
async function sincronizzaOutlook(env, db, org, conto, budget) {
  budget.n -= 5;
  const h = { authorization: 'Bearer ' + await tokenOutlook(env, db, org.id, conto), prefer: 'outlook.body-content-type="text"' };
  const q = '$top=25&$orderby=receivedDateTime desc&$select=id,conversationId,subject,from,toRecipients,receivedDateTime,body,bodyPreview,internetMessageId,internetMessageHeaders,hasAttachments';
  const lista = await fetch(`${GRAPH_MS}/mailFolders/inbox/messages?${q}`, { headers: h }).then(r => r.json());
  let nuovi = 0;
  const nuoviId = new Set(await nuoviDi(db, org, 'outlook', (lista.value || []).map(x => x.id)));
  for (const x of (lista.value || []).filter(x => nuoviId.has(x.id))) {
    if (budget.n < 11) break;
    budget.n -= 11;
    const o = leggiOutlook(x);
    if (x.hasAttachments) o.allegati = ((await fetch(`${GRAPH_MS}/messages/${x.id}/attachments?$select=id,name,contentType,size`, { headers: h }).then(r => r.json())).value || [])
      .map(a => ({ nome: a.name, mime: a.contentType, id: a.id, byte: a.size, conto }));
    const mid = await salvaMessaggio(db, org.id, { canale: 'outlook', conto, ...o, email: o.da });
    if (mid) { nuovi++; await dopoArrivo(env, db, org, mid, { automatico: o.automatico }); }
  }
  return nuovi;
}
const sincronizzaConto = (env, db, org, tipo, budget) => tipo.startsWith('google:') ? sincronizzaGmail(env, db, org, tipo.slice(7), budget) : sincronizzaOutlook(env, db, org, tipo.slice(8), budget);
export async function sincronizzaTutto(env) {
  const { results } = await env.DB.prepare("SELECT c.tipo, o.* FROM connettori c JOIN organizzazioni o ON o.id = c.org_id WHERE c.tipo LIKE 'google:%' OR c.tipo LIKE 'outlook:%'").all();
  const budget = budgetPosta(env);
  // shortcut: i conti si leggono in ordine fisso; con molti enti sul piano gratuito gli ultimi aspettano. Con Workers Paid (SOTTORICHIESTE) entrano tutti.
  for (const r of results) { if (budget.n < 15) break; await sincronizzaConto(env, env.DB, r, r.tipo, budget).catch(e => console.error('[posta]', r.slug, e.message)); }
}

// --- Elenco dei fili e un filo, uguali per la pagina e per le altre app Jazz ---
// Canale e account del filo li dà il primo messaggio che non è una nota interna; il motivo è l'email di JazzDonor a cui si risponde.
async function fili(db, org, { canale, conto, q, archivio = false, motivo, campagna, limite = 200 }) {
  const { results } = await db.prepare(`SELECT m.*, f.n, f.da_leggere, f.archiviato, f.fonte, f.conto_filo, ${nomeSql} AS persona, f.did AS donatore,
      e.tipo AS motivo, e.oggetto AS in_risposta, c.id AS campagna_id, c.nome AS campagna FROM messaggi m
    JOIN (SELECT filo, max(id) AS ultimo, count(*) AS n, sum(letto = 0 AND verso = 'entra') AS da_leggere, max(stato = 'archiviato') AS archiviato,
      coalesce(min(CASE WHEN canale != 'jazz' THEN canale END), 'jazz') AS fonte, coalesce(max(CASE WHEN canale != 'jazz' THEN conto END), '') AS conto_filo,
      max(donatore_id) AS did, max(email_id) AS eid FROM messaggi WHERE org_id = ?1 GROUP BY filo) f ON f.ultimo = m.id
    LEFT JOIN donatori d ON d.id = f.did LEFT JOIN email e ON e.id = f.eid LEFT JOIN campagne c ON c.id = e.campagna_id
    WHERE (?2 IS NULL OR f.fonte = ?2) AND (?3 IS NULL OR f.conto_filo = ?3) AND (?4 = 2 OR f.archiviato = ?4)
      AND (?5 IS NULL OR m.filo IN (SELECT filo FROM messaggi WHERE org_id = ?1 AND lower(coalesce(da_nome, '') || ' ' || coalesce(da, '') || ' ' || coalesce(oggetto, '') || ' ' || testo) LIKE '%' || lower(?5) || '%'))
      AND (?6 IS NULL OR (?6 = 'altro' AND e.id IS NULL) OR e.tipo = ?6) AND (?7 IS NULL OR c.id = ?7)
    ORDER BY m.data DESC LIMIT ?8`).bind(org.id, canale || null, conto || null, archivio === 2 ? 2 : archivio ? 1 : 0, q || null, motivo || null, campagna ? Number(campagna) : null, limite).all();
  return results.map(m => ({ ...m, allegati: JSON.parse(m.allegati) }));
}
async function filo(db, org, f) {
  const { results } = await db.prepare(`SELECT m.*, coalesce(m.autore, u.nome) AS autore FROM messaggi m LEFT JOIN utenti u ON u.id = m.utente_id WHERE m.org_id = ? AND m.filo = ? ORDER BY m.data, m.id`).bind(org.id, f).all();
  if (!results.length) throw new Errore('Conversazione non trovata.', 404);
  await db.prepare('UPDATE messaggi SET letto = 1 WHERE org_id = ? AND filo = ? AND letto = 0').bind(org.id, f).run();
  const did = results.find(m => m.donatore_id)?.donatore_id, eid = results.findLast(m => m.email_id)?.email_id;
  return { messaggi: results.map(m => ({ ...m, allegati: JSON.parse(m.allegati) })),
    donatore: did ? await db.prepare(`SELECT d.id, ${nomeSql} AS nome, d.email, d.telefono FROM donatori d WHERE d.id = ?`).bind(did).first() : null,
    in_risposta: eid ? await db.prepare('SELECT e.id, e.tipo, e.oggetto, e.testo, e.quando, c.nome AS campagna FROM email e LEFT JOIN campagne c ON c.id = e.campagna_id WHERE e.id = ?').bind(eid).first() : null };
}
// Risposta in un filo che esiste già: stesso canale, stesso account, stessa persona. nota = solo per la squadra.
async function rispondiNelFilo(env, db, org, f, { testo, nota, allegati, utente_id, autore }) {
  const { messaggi } = await filo(db, org, f);
  const primo = messaggi.find(m => m.canale !== 'jazz'), ultimo = [...messaggi].reverse().find(m => m.verso === 'entra' && m.canale !== 'jazz');
  const canale = nota || !primo ? 'jazz' : primo.canale;
  if (canale === 'app') throw new Errore("Questi messaggi arrivano da un'altra app: si risponde con una nota interna.");
  const oggetto = !nota && (ultimo || primo).oggetto ? `Re: ${(ultimo || primo).oggetto.replace(/^re:\s*/i, '')}` : null;
  return invia(env, db, org, { canale, conto: primo?.conto, a: ultimo?.da || primo?.a, oggetto, testo, filo: f, allegati, utente_id, autore, donatore_id: messaggi.find(m => m.donatore_id)?.donatore_id });
}

// --- Le inbox delle altre app Jazz (collegamenti): indirizzo + chiave, chiave cifrata ---
const contestoColl = (orgId, cid) => `org:${orgId}:collegamento:${cid}`;
// http e localhost solo quando anche questo JazzDonor gira sul PC (prove in locale); online serve https verso un altro server.
const locale = h => ['localhost', '127.0.0.1'].includes(h);
const indirizzoApp = (u, qui) => {
  let x; try { x = new URL(String(u || '').trim()); } catch { throw new Errore("Indirizzo dell'app non valido."); }
  if (locale(x.hostname) && !locale(qui.hostname)) throw new Errore('Online non si collega un indirizzo localhost.');
  if (x.protocol !== 'https:' && !locale(x.hostname)) throw new Errore("L'indirizzo deve iniziare con https://.");
  return x.origin;
};
async function chiama(env, db, org, cid, percorso, opz = {}) {
  const c = await db.prepare('SELECT * FROM collegamenti WHERE id = ? AND org_id = ?').bind(Number(cid), org.id).first();
  if (!c) throw new Errore('App collegata non trovata.', 404);
  const { chiave } = await decifra(env, c.chiave, contestoColl(org.id, c.id));
  let r;
  try {
    r = await fetch(c.url + '/api/v1/posta' + percorso, { method: opz.metodo || 'GET', headers: { authorization: 'Bearer ' + chiave, accept: 'application/json', ...(opz.dati && { 'content-type': 'application/json' }) },
      body: opz.dati && JSON.stringify(opz.dati), signal: AbortSignal.timeout(8000) });
  } catch { throw new Errore(`${c.nome} non risponde.`, 502); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Errore(`${c.nome}: ${d.errore || 'errore ' + r.status}.`, 502);
  return { c, d };
}
// I fili delle app collegate, segnati con l'app: il loro id diventa "rete:<collegamento>:<filo>".
async function filiCollegati(env, db, org, q) {
  const { results } = await db.prepare('SELECT id FROM collegamenti WHERE org_id = ?').bind(org.id).all();
  const out = [], errori = [];
  await Promise.all(results.map(async ({ id: cid }) => {
    try { const { c, d } = await chiama(env, db, org, cid, q ? `?q=${encodeURIComponent(q)}` : ''); out.push(...(d.fili || []).slice(0, 100).map(x => ({ ...x, filo: `rete:${cid}:${x.filo}`, app: d.app || c.nome, fonte_app: x.fonte }))); }
    catch (e) { errori.push(e.message); }
  }));
  return { fili: out, errori };
}
const reteDi = f => { const m = /^rete:(\d+):(.+)$/.exec(f); return m && { cid: m[1], f: m[2] }; };

export function rotteInbox(rotta, { testo, scelta, id }) {
  // Pagina: fili locali più quelli delle app collegate (solo su «Tutto» e «Altre app Jazz»).
  rotta('GET', '/api/org/:slug/posta', 'org', async ({ env, db, org, url }) => {
    const s = url.searchParams, canale = s.get('canale'), q = s.get('q'), archivio = s.get('tutti') ? 2 : s.get('archivio') === '1'; // tutti: anche gli archiviati, la pagina divide in cartelle
    const locali = canale === 'rete' ? [] : await fili(db, org, { canale, conto: s.get('conto'), q, archivio, motivo: s.get('motivo'), campagna: s.get('campagna') });
    const rete = (!canale || canale === 'rete') && archivio !== true && !s.get('motivo') && !s.get('campagna') ? await filiCollegati(env, db, org, q) : { fili: [], errori: [] };
    const conti = (await db.prepare("SELECT canale, conto, count(*) AS n FROM messaggi WHERE org_id = ? AND canale != 'jazz' GROUP BY canale, conto").bind(org.id).all()).results;
    return { fili: [...locali, ...rete.fili].sort((a, b) => String(b.data).localeCompare(String(a.data))), errori: rete.errori, conti };
  });
  rotta('GET', '/api/org/:slug/posta/conta', 'org', async ({ db, org }) => db.prepare(`SELECT count(DISTINCT filo) AS da_leggere, count(DISTINCT CASE WHEN donatore_id IS NOT NULL THEN filo END) AS donatori
    FROM messaggi WHERE org_id = ? AND letto = 0 AND verso = 'entra' AND stato != 'archiviato'`).bind(org.id).first());
  rotta('GET', '/api/org/:slug/posta/filo/:f', 'org', async ({ env, db, org, p }) => {
    const f = decodeURIComponent(p.f), r = reteDi(f);
    if (!r) return filo(db, org, f);
    const { c, d } = await chiama(env, db, org, r.cid, `/filo/${encodeURIComponent(r.f)}`);
    return { ...d, app: d.app || c.nome, donatore: null };
  });
  rotta('POST', '/api/org/:slug/posta/filo/:f/archivia', 'scrive', async ({ db, org, p, corpo }) => {
    await db.prepare(`UPDATE messaggi SET stato = CASE WHEN ?3 THEN 'archiviato' WHEN verso = 'entra' THEN 'ricevuto' ELSE 'inviato' END WHERE org_id = ?1 AND filo = ?2 AND stato IN ('ricevuto', 'inviato', 'archiviato')`)
      .bind(org.id, decodeURIComponent(p.f), corpo.no ? 0 : 1).run();
    return { ok: true };
  });
  // Rispondere in un filo (anche di un'altra app Jazz) o scrivere un messaggio nuovo.
  rotta('POST', '/api/org/:slug/posta/invia', 'scrive', async ({ env, db, org, corpo, utente }) => {
    const t = testo(corpo.testo, 'testo', { obbligatorio: true, max: 50_000 }), allegati = Array.isArray(corpo.allegati) ? corpo.allegati : [];
    const f = testo(corpo.filo, 'conversazione', { max: 300 });
    if (f) {
      const r = reteDi(f);
      if (r) return (await chiama(env, db, org, r.cid, '/invia', { metodo: 'POST', dati: { filo: r.f, testo: t, nota: !!corpo.nota, autore: `${utente.nome}, da JazzDonor` } })).d;
      return { id: await rispondiNelFilo(env, db, org, f, { testo: t, nota: !!corpo.nota, allegati, utente_id: utente.id }) };
    }
    const canale = scelta(corpo.canale, ['gmail', 'outlook', 'telegram', 'whatsapp'], 'Canale');
    const m = { canale, conto: testo(corpo.conto, 'account', { max: 200 }), a: testo(corpo.a, 'destinatario', { max: 500 }), oggetto: testo(corpo.oggetto, 'oggetto', { max: 300 }), testo: t, allegati, utente_id: utente.id };
    if ((canale === 'gmail' || canale === 'outlook') && (!m.conto || !m.a)) throw new Errore("Scegli l'account e scrivi a chi mandarla.");
    if (m.a && (canale === 'gmail' || canale === 'outlook') && !m.a.split(',').every(x => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(x.trim()))) throw new Errore('Indirizzo email non valido.');
    return { id: await invia(env, db, org, m) };
  });
  rotta('POST', '/api/org/:slug/posta/aggiorna', 'org', async ({ env, db, org }) => {
    let nuovi = 0; const errori = [], budget = budgetPosta(env);
    for (const r of (await db.prepare("SELECT tipo FROM connettori WHERE org_id = ? AND (tipo LIKE 'google:%' OR tipo LIKE 'outlook:%')").bind(org.id).all()).results)
      try { if (budget.n >= 15) nuovi += await sincronizzaConto(env, db, org, r.tipo, budget); } catch (e) { errori.push(e.message); }
    return { nuovi, errori };
  });
  // Allegato di un'email arrivata: si prende da Gmail o Outlook solo quando serve.
  rotta('GET', '/api/org/:slug/posta/:mid/allegato/:i', 'org', async ({ env, db, org, p }) => {
    const m = await db.prepare("SELECT canale, esterno_id, allegati FROM messaggi WHERE id = ? AND org_id = ? AND canale IN ('gmail', 'outlook')").bind(id(p.mid), org.id).first();
    const a = m && JSON.parse(m.allegati)[Number(p.i)];
    if (!a?.id) throw new Errore('Allegato non trovato.', 404);
    const d = m.canale === 'gmail'
      ? (await fetch(`${GMAIL}/messages/${m.esterno_id}/attachments/${a.id}`, { headers: { authorization: 'Bearer ' + await tokenGoogle(env, db, org.id, a.conto) } }).then(r => r.json())).data?.replace(/-/g, '+').replace(/_/g, '/')
      : (await fetch(`${GRAPH_MS}/messages/${m.esterno_id}/attachments/${a.id}`, { headers: { authorization: 'Bearer ' + await tokenOutlook(env, db, org.id, a.conto) } }).then(r => r.json())).contentBytes;
    if (!d) throw new Errore('Il servizio di posta non ha dato il file.', 502);
    const s = atob(d), byte = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) byte[i] = s.charCodeAt(i);
    return new Response(byte, { headers: { 'content-type': 'application/octet-stream',
      'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(a.nome)}`, 'x-content-type-options': 'nosniff', 'content-security-policy': 'sandbox' } });
  });

  // --- Risposte tipo, anche automatiche ---
  const risposte = async (db, orgId) => (await db.prepare('SELECT * FROM risposte_tipo WHERE org_id = ? ORDER BY nome').bind(orgId).all()).results.map(r => ({ ...r, canali: JSON.parse(r.canali) }));
  const campiRisposta = c => ({ nome: testo(c.nome, 'nome', { obbligatorio: true, max: 100 }), testo: testo(c.testo, 'testo', { obbligatorio: true, max: 5000 }), automatica: c.automatica ? 1 : 0,
    canali: JSON.stringify((Array.isArray(c.canali) ? c.canali : []).map(x => scelta(x, ['gmail', 'outlook', 'telegram', 'whatsapp'], 'Canale'))) });
  rotta('GET', '/api/org/:slug/risposte', 'org', ({ db, org }) => risposte(db, org.id));
  rotta('POST', '/api/org/:slug/risposte', 'scrive', async ({ db, org, corpo }) => {
    const r = campiRisposta(corpo);
    await db.prepare('INSERT INTO risposte_tipo (org_id, nome, testo, automatica, canali) VALUES (?, ?, ?, ?, ?)').bind(org.id, r.nome, r.testo, r.automatica, r.canali).run();
    return risposte(db, org.id);
  });
  rotta('PUT', '/api/org/:slug/risposte/:rid', 'scrive', async ({ db, org, corpo, p }) => {
    const r = campiRisposta(corpo);
    await db.prepare('UPDATE risposte_tipo SET nome = ?, testo = ?, automatica = ?, canali = ? WHERE id = ? AND org_id = ?').bind(r.nome, r.testo, r.automatica, r.canali, id(p.rid), org.id).run();
    return risposte(db, org.id);
  });
  rotta('DELETE', '/api/org/:slug/risposte/:rid', 'scrive', async ({ db, org, p }) => { await db.prepare('DELETE FROM risposte_tipo WHERE id = ? AND org_id = ?').bind(id(p.rid), org.id).run(); return risposte(db, org.id); });

  // --- Connettori: elenco senza segreti; Telegram e WhatsApp con chiavi incollate; Google e Microsoft con OAuth ---
  rotta('GET', '/api/org/:slug/connettori', 'org', async ({ db, org, env, utente }) => ({ google: !!(env.GOOGLE_ID && env.GOOGLE_SEGRETO), microsoft: !!(env.MS_ID && env.MS_SEGRETO), segreto: !!env.SEGRETO,
    collegati: (await db.prepare('SELECT tipo, pubblico, creato FROM connettori WHERE org_id = ? ORDER BY tipo').bind(org.id).all()).results.map(r => { const { verifica, ...pub } = JSON.parse(r.pubblico); return { tipo: r.tipo, creato: r.creato, ...pub, ...(utente?.ruolo === 'admin' && verifica && { verifica }) }; }) }));
  rotta('DELETE', '/api/org/:slug/connettori/:tipo', 'admin', async ({ env, db, org, p }) => {
    const tipo = decodeURIComponent(p.tipo);
    if (tipo === 'telegram') { const t = await leggiConnettore(env, db, org.id, 'telegram').catch(() => null); if (t) await fetch(`https://api.telegram.org/bot${t.token}/deleteWebhook`).catch(() => {}); }
    await db.prepare('DELETE FROM connettori WHERE org_id = ? AND tipo = ?').bind(org.id, tipo).run();
    return { ok: true };
  });
  rotta('PUT', '/api/org/:slug/connettori/:tipo', 'admin', async ({ env, db, org, p, corpo, url }) => {
    const tipo = scelta(p.tipo, ['telegram', 'whatsapp'], 'Connettore');
    if (tipo === 'telegram') {
      const token = testo(corpo.token, 'token del bot', { obbligatorio: true, max: 100 });
      if (!/^\d+:[\w-]{30,}$/.test(token)) throw new Errore('Il token del bot ha la forma 123456:ABC…, te lo dà @BotFather.');
      const me = await fetch(`https://api.telegram.org/bot${token}/getMe`).then(r => r.json()).catch(() => ({}));
      if (!me.ok) throw new Errore('Telegram rifiuta questo token: controllalo con @BotFather.');
      const segreto = auth.token().slice(0, 48);
      let webhook = false;
      // Telegram manda i messaggi solo a un indirizzo https pubblico: in locale il bot si collega ma non riceve.
      if (url.protocol === 'https:') {
        const w = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ url: `${url.origin}/api/webhook/telegram/${org.id}`, secret_token: segreto, allowed_updates: ['message'] }) }).then(r => r.json()).catch(() => ({}));
        webhook = !!w.ok;
      }
      await salvaConnettore(env, db, org.id, 'telegram', { token, segreto }, { nome: 'Telegram', bot: '@' + me.result.username, webhook });
      return { ok: true, webhook };
    }
    // WhatsApp Cloud API di Meta: token di sistema, id del numero, segreto dell'app per controllare la firma dei messaggi.
    const d = { token: testo(corpo.token, 'token', { obbligatorio: true, max: 500 }), numero_id: testo(corpo.numero_id, 'id del numero', { obbligatorio: true, max: 40 }),
      app_segreto: testo(corpo.app_segreto, "segreto dell'app", { obbligatorio: true, max: 100 }), verifica: auth.token().slice(0, 32) };
    if (!/^\d+$/.test(d.numero_id)) throw new Errore("L'id del numero è fatto solo di cifre: lo trovi in Meta, WhatsApp, Configurazione API.");
    const n = await fetch(`${GRAPH}/${d.numero_id}?fields=display_phone_number`, { headers: { authorization: 'Bearer ' + d.token } }).then(r => r.json()).catch(() => ({}));
    if (!n.display_phone_number) throw new Errore('Meta rifiuta token o id del numero: controllali.');
    await salvaConnettore(env, db, org.id, 'whatsapp', d, { nome: 'WhatsApp', numero: n.display_phone_number, webhook: `${url.origin}/api/webhook/whatsapp/${org.id}`, verifica: d.verifica });
    return { ok: true };
  });

  // Confronto di segreti e firme a tempo costante (hash di entrambi: stessa lunghezza). timingSafeEqual c'è in Workers.
  const sha = async s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s)));
  const uguali = async (a, b) => !!a && !!b && crypto.subtle.timingSafeEqual(await sha(a), await sha(b));
  // Telegram: firma = il segreto scelto da noi, rimandato da Telegram in un'intestazione.
  rotta('POST', '/api/webhook/telegram/:oid', 'pubblico', async ({ env, db, req, p, corpo }) => {
    const orgId = id(p.oid), t = await leggiConnettore(env, db, orgId, 'telegram').catch(() => null);
    if (!t || !await uguali(req.headers.get('x-telegram-bot-api-secret-token'), t.segreto)) throw new Errore('Non autorizzato.', 401);
    const m = corpo.message, org = await db.prepare('SELECT * FROM organizzazioni WHERE id = ?').bind(orgId).first();
    if (m?.chat && (m.text || m.caption)) await dopoArrivo(env, db, org, await salvaMessaggio(db, orgId, { canale: 'telegram', conto: t.pubblico.bot, filo: `telegram:${m.chat.id}`, esterno_id: `${m.chat.id}:${m.message_id}`,
      da: String(m.chat.id), da_nome: [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || m.chat.title, testo: m.text || m.caption, data: new Date(m.date * 1000).toISOString().replace('T', ' ').slice(0, 19) }));
    return { ok: true };
  }, { grezzo: true });
  // WhatsApp: GET per la verifica dell'indirizzo, POST firmato con HMAC SHA-256 del segreto dell'app.
  rotta('GET', '/api/webhook/whatsapp/:oid', 'pubblico', async ({ env, db, url, p }) => {
    const w = await leggiConnettore(env, db, id(p.oid), 'whatsapp').catch(() => null);
    if (!w || url.searchParams.get('hub.mode') !== 'subscribe' || !await uguali(url.searchParams.get('hub.verify_token'), w.verifica)) throw new Errore('Non autorizzato.', 403);
    return new Response(url.searchParams.get('hub.challenge') || '', { headers: { 'content-type': 'text/plain' } });
  });
  const hmac = async (segreto, t) => [...new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', new TextEncoder().encode(segreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
  rotta('POST', '/api/webhook/whatsapp/:oid', 'pubblico', async ({ env, db, req, p, grezzo, corpo }) => {
    const orgId = id(p.oid), w = await leggiConnettore(env, db, orgId, 'whatsapp').catch(() => null);
    const firma = (req.headers.get('x-hub-signature-256') || '').replace(/^sha256=/, '');
    if (!w || !await uguali(firma, await hmac(w.app_segreto, grezzo))) throw new Errore('Firma non valida.', 401);
    const org = await db.prepare('SELECT * FROM organizzazioni WHERE id = ?').bind(orgId).first();
    for (const e of corpo.entry || []) for (const c of e.changes || []) {
      const v = c.value || {}, nomi = Object.fromEntries((v.contacts || []).map(x => [x.wa_id, x.profile?.name]));
      for (const m of v.messages || []) {
        const t = m.text?.body || m.image?.caption || m.document?.caption || (m.type !== 'text' ? `[${m.type}]` : '');
        await dopoArrivo(env, db, org, await salvaMessaggio(db, orgId, { canale: 'whatsapp', conto: w.pubblico.numero, filo: `whatsapp:${m.from}`, esterno_id: m.id, da: m.from, da_nome: nomi[m.from], telefono: m.from, testo: t,
          data: new Date(Number(m.timestamp) * 1000).toISOString().replace('T', ' ').slice(0, 19) }));
      }
    }
    return { ok: true };
  }, { grezzo: true });

  // Google (solo Gmail) e Microsoft (Outlook): l'amministratore va dal fornitore e torna qui con il permesso.
  const nuovoStato = async (db, org, utente) => { const s = auth.token(); await db.prepare("INSERT INTO stati_oauth (hash, org_id, utente_id, scade) VALUES (?, ?, ?, datetime('now', '+10 minutes'))").bind(await auth.sha(s), org.id, utente.id).run(); return s; };
  const statoValido = async (db, url, utente) => db.prepare("DELETE FROM stati_oauth WHERE hash = ? AND utente_id = ? AND scade > datetime('now') RETURNING org_id").bind(await auth.sha(url.searchParams.get('state') || ''), utente.id).first();
  rotta('POST', '/api/org/:slug/google/collega', 'admin', async ({ env, db, org, utente, url }) => {
    if (!env.GOOGLE_ID || !env.GOOGLE_SEGRETO) throw new Errore('Gmail non è configurato su questo server: servono GOOGLE_ID e GOOGLE_SEGRETO (vedi README).', 503);
    const q = new URLSearchParams({ client_id: env.GOOGLE_ID, redirect_uri: `${url.origin}/api/google/ritorno`, response_type: 'code', scope: SCOPE.join(' '), access_type: 'offline', prompt: 'consent', state: await nuovoStato(db, org, utente) });
    return { url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` };
  });
  rotta('GET', '/api/google/ritorno', 'utente', async ({ env, db, url, utente }) => {
    const torna = esito => new Response(null, { status: 302, headers: { location: `/impostazioni?google=${esito}` } });
    const s = await statoValido(db, url, utente);
    if (!s || !url.searchParams.get('code')) return torna('annullato');
    const t = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code: url.searchParams.get('code'), client_id: env.GOOGLE_ID, client_secret: env.GOOGLE_SEGRETO, redirect_uri: `${url.origin}/api/google/ritorno`, grant_type: 'authorization_code' }) }).then(r => r.json());
    if (!t.refresh_token) return torna('errore');
    const io = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: 'Bearer ' + t.access_token } }).then(r => r.json());
    if (!io.email) return torna('errore');
    await salvaConnettore(env, db, s.org_id, `google:${io.email}`, { refresh: t.refresh_token }, { nome: 'Gmail', email: io.email });
    return torna('ok');
  });
  rotta('POST', '/api/org/:slug/microsoft/collega', 'admin', async ({ env, db, org, utente, url }) => {
    if (!env.MS_ID || !env.MS_SEGRETO) throw new Errore('Outlook non è configurato su questo server: servono MS_ID e MS_SEGRETO (vedi README).', 503);
    const q = new URLSearchParams({ client_id: env.MS_ID, response_type: 'code', redirect_uri: `${url.origin}/api/microsoft/ritorno`, response_mode: 'query', scope: SCOPE_MS, state: await nuovoStato(db, org, utente), prompt: 'select_account' });
    return { url: `${MS}/authorize?${q}` };
  });
  rotta('GET', '/api/microsoft/ritorno', 'utente', async ({ env, db, url, utente }) => {
    const torna = esito => new Response(null, { status: 302, headers: { location: `/impostazioni?outlook=${esito}` } });
    const s = await statoValido(db, url, utente);
    if (!s || !url.searchParams.get('code')) return torna('annullato');
    const t = await fetch(`${MS}/token`, { method: 'POST', body: new URLSearchParams({ client_id: env.MS_ID, client_secret: env.MS_SEGRETO, code: url.searchParams.get('code'), redirect_uri: `${url.origin}/api/microsoft/ritorno`, grant_type: 'authorization_code', scope: SCOPE_MS }) }).then(r => r.json());
    if (!t.refresh_token) return torna('errore');
    const io = await fetch('https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName', { headers: { authorization: 'Bearer ' + t.access_token } }).then(r => r.json());
    const email = String(io.mail || io.userPrincipalName || '').toLowerCase();
    await salvaConnettore(env, db, s.org_id, `outlook:${email}`, { refresh: t.refresh_token }, { nome: 'Outlook', email });
    return torna('ok');
  });

  // --- Inbox collegate tra app Jazz ---
  // Le nostre chiavi: le altre app le usano per leggere e rispondere qui. Si vede una volta sola, si salva solo l'impronta.
  rotta('GET', '/api/org/:slug/chiavi', 'admin', async ({ db, org }) => (await db.prepare('SELECT id, nome, creata, ultimo_uso FROM chiavi_app WHERE org_id = ? ORDER BY id').bind(org.id).all()).results);
  rotta('POST', '/api/org/:slug/chiavi', 'admin', async ({ db, org, corpo }) => {
    const t = 'jazz_' + auth.token();
    await db.prepare('INSERT INTO chiavi_app (org_id, nome, hash) VALUES (?, ?, ?)').bind(org.id, testo(corpo.nome, 'nome', { obbligatorio: true, max: 60 }), await auth.sha(t)).run();
    return { chiave: t };
  });
  rotta('DELETE', '/api/org/:slug/chiavi/:kid', 'admin', async ({ db, org, p }) => { await db.prepare('DELETE FROM chiavi_app WHERE id = ? AND org_id = ?').bind(id(p.kid), org.id).run(); return { ok: true }; });
  // Le loro: indirizzo e chiave dell'altra app; si prova subito a leggere.
  rotta('GET', '/api/org/:slug/collegamenti', 'org', async ({ db, org }) => (await db.prepare('SELECT id, nome, url, creato FROM collegamenti WHERE org_id = ? ORDER BY nome').bind(org.id).all()).results);
  rotta('POST', '/api/org/:slug/collegamenti', 'admin', async ({ env, db, org, corpo, url: qui }) => {
    const nome = testo(corpo.nome, 'nome', { obbligatorio: true, max: 60 }), url = indirizzoApp(corpo.url, qui), chiave = testo(corpo.chiave, 'chiave', { obbligatorio: true, max: 200 });
    if (!/^jazz_[0-9a-f]{64}$/.test(chiave)) throw new Errore("La chiave inizia con jazz_ ed è lunga 69 caratteri: la crea l'altra app, nelle sue impostazioni.");
    const r = await db.prepare("INSERT INTO collegamenti (org_id, nome, url, chiave) VALUES (?, ?, ?, '') RETURNING id").bind(org.id, nome, url).first();
    await db.prepare('UPDATE collegamenti SET chiave = ? WHERE id = ?').bind(await cifra(env, { chiave }, contestoColl(org.id, r.id)), r.id).run();
    try { await chiama(env, db, org, r.id, '?limite=1'); }
    catch (e) { await db.prepare('DELETE FROM collegamenti WHERE id = ?').bind(r.id).run(); throw e; }
    return { ok: true };
  });
  rotta('DELETE', '/api/org/:slug/collegamenti/:cid', 'admin', async ({ db, org, p }) => { await db.prepare('DELETE FROM collegamenti WHERE id = ? AND org_id = ?').bind(id(p.cid), org.id).run(); return { ok: true }; });

  // Il protocollo che le altre app chiamano, con la chiave: elenco, filo, risposta. Allegati e archivio restano nell'app di origine.
  rotta('GET', '/api/v1/posta', 'app', async ({ db, org, url }) => ({ app: 'JazzDonor', ente: org.nome,
    fili: (await fili(db, org, { q: url.searchParams.get('q'), limite: Math.min(Number(url.searchParams.get('limite')) || 100, 100) }))
      .map(({ filo, fonte, conto_filo, oggetto, testo: t, da, da_nome, persona, data, n, da_leggere, motivo, campagna }) => ({ filo, fonte, conto_filo, oggetto, testo: t.slice(0, 300), da, da_nome, persona, data, n, da_leggere, motivo, campagna })) }));
  rotta('GET', '/api/v1/posta/filo/:f', 'app', async ({ db, org, p }) => {
    const r = await filo(db, org, decodeURIComponent(p.f));
    return { app: 'JazzDonor', messaggi: r.messaggi.map(({ id: mid, canale, verso, da, da_nome, a, oggetto, testo: t, data, autore, allegati }) => ({ id: mid, canale, verso, da, da_nome, a, oggetto, testo: t, data, autore, allegati: allegati.map(x => typeof x === 'number' ? 'Documento' : x.nome) })),
      in_risposta: r.in_risposta && { tipo: r.in_risposta.tipo, oggetto: r.in_risposta.oggetto, quando: r.in_risposta.quando, campagna: r.in_risposta.campagna } };
  });
  rotta('POST', '/api/v1/posta/invia', 'app', async ({ env, db, org, corpo }) => ({ id: await rispondiNelFilo(env, db, org, testo(corpo.filo, 'conversazione', { obbligatorio: true, max: 300 }),
    { testo: testo(corpo.testo, 'testo', { obbligatorio: true, max: 50_000 }), nota: !!corpo.nota, autore: testo(corpo.autore, 'autore', { max: 100 }) || 'Altra app Jazz' }) }));
}
