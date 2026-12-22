-- Inbox: le risposte dei donatori e ogni messaggio da Gmail, Outlook, WhatsApp, Telegram, note interne. Come JazzAsso (0005 e 0006).
-- Connettori dell'ente: "dati" è cifrato (worker/segreti.js), "pubblico" si può mostrare.
CREATE TABLE connettori (org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, tipo TEXT NOT NULL,
  dati TEXT NOT NULL, pubblico TEXT NOT NULL DEFAULT '{}', creato TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (org_id, tipo));
CREATE TABLE stati_oauth (hash TEXT PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE,
  utente_id INTEGER NOT NULL REFERENCES utenti(id) ON DELETE CASCADE, scade TEXT NOT NULL);

-- email_id: l'email di JazzDonor a cui il donatore risponde (appello, sollecito, campagna...), così l'inbox si divide per motivo.
CREATE TABLE messaggi (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE,
  canale TEXT NOT NULL CHECK (canale IN ('gmail', 'outlook', 'telegram', 'whatsapp', 'jazz', 'app')), conto TEXT NOT NULL DEFAULT '',
  filo TEXT NOT NULL, esterno_id TEXT, verso TEXT NOT NULL CHECK (verso IN ('entra', 'esce')),
  da TEXT, da_nome TEXT, a TEXT, oggetto TEXT, testo TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT (datetime('now')), letto INTEGER NOT NULL DEFAULT 0,
  stato TEXT NOT NULL DEFAULT 'ricevuto' CHECK (stato IN ('ricevuto', 'inviato', 'errore', 'archiviato')),
  donatore_id INTEGER REFERENCES donatori(id) ON DELETE SET NULL, utente_id INTEGER REFERENCES utenti(id) ON DELETE SET NULL,
  email_id INTEGER REFERENCES email(id) ON DELETE SET NULL, allegati TEXT NOT NULL DEFAULT '[]', autore TEXT);
CREATE UNIQUE INDEX messaggi_esterni ON messaggi(org_id, canale, esterno_id) WHERE esterno_id IS NOT NULL;
CREATE INDEX messaggi_fili ON messaggi(org_id, filo, data);
CREATE INDEX messaggi_donatore ON messaggi(donatore_id);

CREATE TABLE risposte_tipo (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE,
  nome TEXT NOT NULL, testo TEXT NOT NULL, automatica INTEGER NOT NULL DEFAULT 0, canali TEXT NOT NULL DEFAULT '[]');

-- Inbox collegate tra app Jazz: le nostre chiavi (solo l'impronta) per chi legge noi, le loro (cifrate) per leggere loro.
CREATE TABLE chiavi_app (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, nome TEXT NOT NULL,
  hash TEXT UNIQUE NOT NULL, creata TEXT NOT NULL DEFAULT (datetime('now')), ultimo_uso TEXT);
CREATE TABLE collegamenti (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE,
  nome TEXT NOT NULL, url TEXT NOT NULL, chiave TEXT NOT NULL, creato TEXT NOT NULL DEFAULT (datetime('now')));

-- Un'email può appartenere a una campagna: l'inbox mostra le risposte per campagna.
ALTER TABLE email ADD COLUMN campagna_id INTEGER REFERENCES campagne(id) ON DELETE SET NULL;
