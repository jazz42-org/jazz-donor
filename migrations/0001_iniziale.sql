-- JazzDonor, schema iniziale (D1, cioè SQLite). Importi in centesimi, date YYYY-MM-DD.

-- Accesso: come JazzAsso (e JazzGrant). Il primo utente diventa amministratore.
CREATE TABLE utenti (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, nome TEXT NOT NULL, ruolo TEXT NOT NULL DEFAULT 'membro' CHECK (ruolo IN ('admin', 'membro', 'lettore')),
  hash TEXT NOT NULL, attivo INTEGER NOT NULL DEFAULT 1, creato TEXT NOT NULL DEFAULT (datetime('now')), ultimo_accesso TEXT);
CREATE TABLE sessioni (hash TEXT PRIMARY KEY, utente_id INTEGER NOT NULL REFERENCES utenti(id) ON DELETE CASCADE, scade INTEGER NOT NULL);
CREATE TABLE inviti (id INTEGER PRIMARY KEY, hash TEXT UNIQUE NOT NULL, email TEXT NOT NULL, ruolo TEXT NOT NULL, org TEXT NOT NULL DEFAULT '[]',
  creato TEXT NOT NULL DEFAULT (datetime('now')), scade INTEGER NOT NULL, usato TEXT);
CREATE TABLE tentativi (chiave TEXT NOT NULL, quando INTEGER NOT NULL);
CREATE INDEX tentativi_chiave ON tentativi (chiave);

-- L'ente. tipo: odv | ets | cultura | ricerca | altro (logica/ente.js). Dati per ricevute, AdE e email.
CREATE TABLE organizzazioni (id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, nome TEXT NOT NULL, tipo TEXT NOT NULL DEFAULT 'altro',
  codice_fiscale TEXT, comune TEXT, provincia TEXT, runts_numero TEXT, email_ade TEXT, requisiti_dl35 INTEGER, entrate_oltre_soglia INTEGER NOT NULL DEFAULT 0,
  cinque_mille TEXT NOT NULL DEFAULT 'no', mittente_nome TEXT, mittente_email TEXT, firma TEXT,
  rubrica_url TEXT, rubrica_chiave TEXT, rubrica_letta TEXT,
  bilanciamento TEXT, fonti_accese TEXT NOT NULL DEFAULT '[]', chiave_opencorporates TEXT,
  creata TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE utenti_org (utente_id INTEGER NOT NULL REFERENCES utenti(id) ON DELETE CASCADE, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, PRIMARY KEY (utente_id, org_id));

-- Donatori: persone o aziende. Privacy per ogni donatore: fonte del dato, informativa, consenso email, opposizioni.
-- persona_rubrica_id: la persona nella rubrica di JazzAsso, se l'ente la usa.
CREATE TABLE donatori (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'persona' CHECK (tipo IN ('persona', 'azienda')), nome TEXT NOT NULL DEFAULT '', cognome TEXT NOT NULL DEFAULT '', ragione_sociale TEXT,
  codice_fiscale TEXT, email TEXT, telefono TEXT, indirizzo TEXT, note TEXT,
  fonte_dato TEXT NOT NULL DEFAULT 'donazione', informativa TEXT, consenso_email INTEGER NOT NULL DEFAULT 0, consenso_data TEXT,
  opposto_marketing INTEGER NOT NULL DEFAULT 0, opposto_ade INTEGER NOT NULL DEFAULT 0,
  persona_rubrica_id INTEGER, token_opposizione TEXT UNIQUE,
  creato TEXT NOT NULL DEFAULT (datetime('now')), aggiornato TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX donatori_org ON donatori (org_id, cognome, nome);
CREATE UNIQUE INDEX donatori_rubrica ON donatori (org_id, persona_rubrica_id) WHERE persona_rubrica_id IS NOT NULL;

-- Campagne e raccolte. pubblica = raccolta pubblica occasionale (art. 7 e 87 c.6 CTS): entrate e spese per evento.
CREATE TABLE campagne (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, nome TEXT NOT NULL,
  obiettivo_cent INTEGER, dal TEXT, al TEXT, pubblica INTEGER NOT NULL DEFAULT 0, descrizione TEXT);
CREATE TABLE spese_campagna (id INTEGER PRIMARY KEY, campagna_id INTEGER NOT NULL REFERENCES campagne(id) ON DELETE CASCADE, data TEXT NOT NULL, descrizione TEXT NOT NULL, importo_cent INTEGER NOT NULL);

-- Donazioni: ricevuta numerata per anno, mai riusata; si annullano, non si cancellano.
CREATE TABLE donazioni (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE,
  donatore_id INTEGER NOT NULL REFERENCES donatori(id), campagna_id INTEGER REFERENCES campagne(id) ON DELETE SET NULL,
  importo_cent INTEGER NOT NULL, data TEXT NOT NULL, anno INTEGER NOT NULL, metodo TEXT NOT NULL, ricevuta INTEGER, annullata INTEGER NOT NULL DEFAULT 0,
  ringraziato TEXT, note TEXT, creata TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (org_id, anno, ricevuta));
CREATE INDEX donazioni_donatore ON donazioni (donatore_id, data);
CREATE TRIGGER donazione_non_si_cancella BEFORE DELETE ON donazioni WHEN OLD.ricevuta IS NOT NULL
  BEGIN SELECT RAISE(ABORT, 'Una donazione con ricevuta non si cancella: si annulla.'); END;

-- Rimborsi di donazioni (record 2 del file AdE).
CREATE TABLE rimborsi (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, donatore_id INTEGER NOT NULL REFERENCES donatori(id),
  anno_erogazione INTEGER NOT NULL, anno_rimborso INTEGER NOT NULL, importo_cent INTEGER NOT NULL, data TEXT NOT NULL);

-- Invii all'AdE: protocollo per sostituire o annullare.
CREATE TABLE invii_ade (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, anno INTEGER NOT NULL, tipologia INTEGER NOT NULL,
  protocollo TEXT, righe INTEGER NOT NULL, totale_euro INTEGER NOT NULL, creato TEXT NOT NULL DEFAULT (datetime('now')));

-- 5 per mille: incassi e spese per voce (DD 257/2026).
CREATE TABLE cinque_mille (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, anno_finanziario INTEGER NOT NULL,
  importo_cent INTEGER NOT NULL, data_incasso TEXT NOT NULL, relazione TEXT NOT NULL DEFAULT '', UNIQUE (org_id, anno_finanziario));
CREATE TABLE cinque_mille_spese (id INTEGER PRIMARY KEY, incasso_id INTEGER NOT NULL REFERENCES cinque_mille(id) ON DELETE CASCADE, voce TEXT NOT NULL,
  data TEXT NOT NULL, importo_cent INTEGER NOT NULL, descrizione TEXT NOT NULL);

-- Contatti fatti ("chi contattare oggi") e email preparate o inviate.
CREATE TABLE contatti (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, donatore_id INTEGER NOT NULL REFERENCES donatori(id) ON DELETE CASCADE,
  data TEXT NOT NULL, canale TEXT NOT NULL, esito TEXT NOT NULL, impegno_cent INTEGER, nota TEXT);
CREATE TABLE email (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, donatore_id INTEGER REFERENCES donatori(id) ON DELETE SET NULL,
  tipo TEXT NOT NULL, destinatario TEXT NOT NULL, oggetto TEXT NOT NULL, testo TEXT NOT NULL, stato TEXT NOT NULL CHECK (stato IN ('prova', 'inviata', 'errore')),
  errore TEXT, quando TEXT NOT NULL DEFAULT (datetime('now')));

-- Dati presi da fonti esterne: fonte, data, informativa art. 14 GDPR.
CREATE TABLE arricchimenti (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, donatore_id INTEGER NOT NULL REFERENCES donatori(id) ON DELETE CASCADE,
  fonte TEXT NOT NULL, titolo TEXT NOT NULL, descrizione TEXT, url TEXT, raccolto TEXT NOT NULL DEFAULT (datetime('now')), informativa_inviata TEXT);

CREATE TABLE scadenze_fatte (org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, chiave TEXT NOT NULL, quando TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (org_id, chiave));
