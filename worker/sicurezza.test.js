// Accesso, inviti, limiti, calendario e risposta automatica: prove delle API sul database in memoria, con dati finti.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaProva } from './prova-db.js';
import { dopoArrivo, salvaMessaggio } from './inbox.js';
import { cifra } from './segreti.js';

const PW = 'una-password-lunga', PRIMO = { nome: 'Anna Finta', email: 'anna@esempio.it', password: PW };
async function conAdmin() {
  const p = creaProva(), admin = {};
  assert.equal((await p.api('POST', '/auth/primo', { ...PRIMO, codice: p.env.SEGRETO }, { chi: admin })).stato, 200);
  return { ...p, admin };
}

test('accesso: online il primo account chiede il codice, in locale no; due richieste insieme non fanno due amministratori', async () => {
  const p = creaProva();
  assert.deepEqual((await p.api('GET', '/auth/io')).j, { utente: null, primo: true, codice: true });
  assert.equal((await p.api('POST', '/auth/primo', PRIMO)).stato, 403);
  assert.equal((await p.api('POST', '/auth/primo', { ...PRIMO, codice: 'sbagliato' })).stato, 403);
  const due = await Promise.all(['a', 'b'].map(x => p.api('POST', '/auth/primo', { ...PRIMO, email: x + '@esempio.it', codice: p.env.SEGRETO })));
  assert.deepEqual(due.map(x => x.stato).sort(), [200, 409]);
  assert.equal(p.sqlite.prepare('SELECT count(*) AS n FROM utenti').get().n, 1);
  assert.equal((await creaProva(undefined, { SEGRETO: undefined }).api('POST', '/auth/primo', PRIMO)).stato, 503, 'senza SEGRETO nessuno entra');
  assert.equal((await creaProva('http://127.0.0.1:8787').api('POST', '/auth/primo', PRIMO)).stato, 200);
});

test('accesso: gli errori di altri non chiudono fuori una persona', async () => {
  const { api } = await conAdmin();
  for (let i = 0; i < 10; i++) assert.equal((await api('POST', '/auth/entra', { email: PRIMO.email, password: 'sbagliata' }, { ip: '198.51.100.7' })).stato, 401);
  assert.equal((await api('POST', '/auth/entra', { email: PRIMO.email, password: PW }, { ip: '198.51.100.7' })).stato, 429);
  assert.equal((await api('POST', '/auth/entra', { email: PRIMO.email, password: PW })).stato, 200);
});

test('password: serve quella attuale, le altre sessioni si chiudono e questa resta', async () => {
  const { api, admin } = await conAdmin(), altro = {};
  await api('POST', '/auth/entra', { email: PRIMO.email, password: PW }, { chi: altro });
  assert.equal((await api('PUT', '/io/password', { attuale: 'sbagliata', nuova: 'nuova-password-lunga' }, { chi: admin })).stato, 403);
  assert.equal((await api('PUT', '/io/password', { attuale: PW, nuova: 'corta' }, { chi: admin })).stato, 400);
  assert.equal((await api('PUT', '/io/password', { attuale: PW, nuova: 'nuova-password-lunga' }, { chi: admin })).stato, 200);
  assert.equal((await api('GET', '/org', undefined, { chi: admin })).stato, 200);
  assert.equal((await api('GET', '/org', undefined, { chi: altro })).stato, 401);
  assert.equal((await api('POST', '/auth/entra', { email: PRIMO.email, password: PW })).stato, 401);
});

test('inviti: si vedono e si revocano, solo dall\'amministratore', async () => {
  const { api, admin } = await conAdmin(), membro = {};
  const invita = async email => new URL((await api('POST', '/inviti', { email, ruolo: 'membro', org: [] }, { chi: admin })).j.link).searchParams.get('t');
  const usato = await invita('bruno@esempio.it'), revocato = await invita('carla@esempio.it');
  assert.equal((await api('POST', '/auth/invito', { token: usato, nome: 'Bruno', password: PW }, { chi: membro })).stato, 200);
  const lista = (await api('GET', '/inviti', undefined, { chi: admin })).j;
  assert.deepEqual(lista.map(x => x.email), ['carla@esempio.it']);
  assert.ok(!('hash' in lista[0]));
  assert.equal((await api('DELETE', `/inviti/${lista[0].id}`, undefined, { chi: membro })).stato, 403);
  assert.equal((await api('DELETE', `/inviti/${lista[0].id}`, undefined, { chi: admin })).stato, 200);
  assert.equal((await api('POST', '/auth/invito', { token: revocato, nome: 'Carla', password: PW })).stato, 410);
});

test('corpo: chi non è entrato è rifiutato prima di leggerlo, e senza accesso il massimo è più basso', async () => {
  const { api, admin } = await conAdmin();
  let pezzi = 0;
  const infinito = () => new ReadableStream({ pull(c) { if (++pezzi > 500) c.close(); else c.enqueue(new Uint8Array(65536)); } });
  assert.equal((await api('POST', '/org', undefined, { body: infinito(), duplex: 'half' })).stato, 401);
  assert.ok(pezzi <= 1, `letti ${pezzi} pezzi`);
  assert.equal((await api('POST', '/auth/entra', undefined, { body: infinito(), duplex: 'half' })).stato, 413);
  assert.ok(pezzi <= 5, `letti ${pezzi} pezzi`);
  assert.equal((await api('POST', '/org', undefined, { chi: admin, body: infinito(), duplex: 'half' })).stato, 413);
  assert.equal((await api('POST', '/org', { nome: 'x'.repeat(200_000) }, { chi: admin })).stato, 400, 'con accesso si arriva al controllo dei campi');
});

test('calendario: il link segreto lo vede solo l\'amministratore', async () => {
  const { api, admin } = await conAdmin(), lettore = {};
  const o = (await api('POST', '/org', { nome: 'Amici Finti ODV', tipo: 'odv' }, { chi: admin })).j;
  await api('POST', `/org/${o.slug}/connessioni/calendario`, {}, { chi: admin });
  const link = (await api('POST', '/inviti', { email: 'bruno@esempio.it', ruolo: 'lettore', org: [o.id] }, { chi: admin })).j.link;
  await api('POST', '/auth/invito', { token: new URL(link).searchParams.get('t'), nome: 'Bruno', password: PW }, { chi: lettore });
  assert.match((await api('GET', `/org/${o.slug}/connessioni`, undefined, { chi: admin })).j.calendario, /\/api\/ics\/[0-9a-f]{64}\.ics$/);
  const suo = await api('GET', `/org/${o.slug}/connessioni`, undefined, { chi: lettore });
  assert.equal(suo.stato, 200); assert.equal(suo.j.calendario, null);
});

test('risposta automatica: una ogni 7 giorni alla stessa persona, segnata come automatica', async t => {
  const { api, admin, env, sqlite } = await conAdmin(), conto = 'segreteria@esempio.it';
  const o = (await api('POST', '/org', { nome: 'Amici Finti ODV', tipo: 'odv' }, { chi: admin })).j, org = sqlite.prepare('SELECT * FROM organizzazioni').get();
  await api('POST', `/org/${o.slug}/risposte`, { nome: 'Grazie', testo: 'Abbiamo ricevuto.', automatica: true, canali: ['gmail'] }, { chi: admin });
  sqlite.prepare('INSERT INTO connettori (org_id, tipo, dati, pubblico) VALUES (?, ?, ?, ?)').run(o.id, 'google:' + conto, await cifra(env, { refresh: 'finto' }, `org:${o.id}:google:${conto}`), JSON.stringify({ email: conto }));
  const inviate = [];
  t.mock.method(globalThis, 'fetch', async (u, x) => {
    if (String(u).includes('oauth2')) return Response.json({ access_token: 'finto' });
    inviate.push(Buffer.from(JSON.parse(x.body).raw, 'base64url').toString()); return Response.json({ id: 'e' + inviate.length, threadId: 'u' + inviate.length });
  });
  const arriva = async (n, da) => dopoArrivo(env, env.DB, org, await salvaMessaggio(env.DB, o.id, { canale: 'gmail', conto, filo: 'gmail:t' + n, esterno_id: 'm' + n, da, email: da, oggetto: 'Ciao', testo: 'Ciao' }));
  await arriva(1, 'dina@esempio.it'); await arriva(2, 'dina@esempio.it'); await arriva(3, 'Dina@esempio.it');
  assert.equal(inviate.length, 1);
  assert.match(inviate[0], /\r\nAuto-Submitted: auto-replied\r\n/);
  await arriva(4, 'elio@esempio.it');
  assert.equal(inviate.length, 2, 'un\'altra persona la riceve');
  sqlite.exec("UPDATE messaggi SET data = datetime('now', '-8 days')");
  await arriva(5, 'dina@esempio.it');
  assert.equal(inviate.length, 3, 'dopo 7 giorni sì');
});
