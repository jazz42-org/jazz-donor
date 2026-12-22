-- Email marketing: modelli salvati (anche in più lingue: stesso nome, lingua diversa), sequenze automatiche, come è partita ogni email.
CREATE TABLE modelli_email (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE,
  nome TEXT NOT NULL, tipo TEXT NOT NULL, lingua TEXT NOT NULL DEFAULT 'it', oggetto TEXT NOT NULL, testo TEXT NOT NULL,
  allegati TEXT NOT NULL DEFAULT '[]', creato TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (org_id, nome, lingua));

-- Sequenza: passi [{ giorni, modello }] dal giorno dell'iscrizione. Si entra a mano, dopo una donazione o da donatore nuovo.
-- origine: l'indirizzo dell'app, per i link nelle email mandate dal cron (che non ha una richiesta da cui leggerlo).
CREATE TABLE sequenze (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE,
  nome TEXT NOT NULL, quando TEXT NOT NULL DEFAULT 'manuale' CHECK (quando IN ('manuale', 'dopo_donazione', 'nuovo_donatore')),
  passi TEXT NOT NULL DEFAULT '[]', attiva INTEGER NOT NULL DEFAULT 1, origine TEXT, creata TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE iscrizioni (sequenza_id INTEGER NOT NULL REFERENCES sequenze(id) ON DELETE CASCADE, donatore_id INTEGER NOT NULL REFERENCES donatori(id) ON DELETE CASCADE,
  inizio TEXT NOT NULL, fatti INTEGER NOT NULL DEFAULT 0, finita TEXT, PRIMARY KEY (sequenza_id, donatore_id));

-- Da dove è partita (brevo, gmail:indirizzo, outlook:indirizzo), in che lingua, con quale modello o sequenza.
ALTER TABLE email ADD COLUMN via TEXT;
ALTER TABLE email ADD COLUMN lingua TEXT;
ALTER TABLE email ADD COLUMN sequenza_id INTEGER REFERENCES sequenze(id) ON DELETE SET NULL;

-- Pagina web della campagna (/c/ente/campagna), accesa a mano. Diversa da "pubblica" (raccolta pubblica occasionale, art. 87 CTS).
ALTER TABLE campagne ADD COLUMN pagina INTEGER NOT NULL DEFAULT 0;
