-- Revisione del 2026-12-22: schede più ricche, campi personalizzati (stile Notion), luoghi, campagne complete, documenti e logo dell'ente.

-- Donatori: recapiti, luogo, lingua, perché dona; valori dei campi personalizzati in JSON.
ALTER TABLE donatori ADD COLUMN telefono_casa TEXT;
ALTER TABLE donatori ADD COLUMN data_nascita TEXT;
ALTER TABLE donatori ADD COLUMN citta TEXT;
ALTER TABLE donatori ADD COLUMN nazione TEXT;
ALTER TABLE donatori ADD COLUMN lingua TEXT NOT NULL DEFAULT 'it';
ALTER TABLE donatori ADD COLUMN motivazione TEXT;
ALTER TABLE donatori ADD COLUMN extra TEXT NOT NULL DEFAULT '{}';

-- Campi personalizzati per ente. tipo: testo | numero | data | scelta | spunta. privacy = 1: compare tra le voci di privacy.
CREATE TABLE campi (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, chiave TEXT NOT NULL, nome TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('testo', 'numero', 'data', 'scelta', 'spunta')), opzioni TEXT NOT NULL DEFAULT '[]', privacy INTEGER NOT NULL DEFAULT 0, ordine INTEGER NOT NULL DEFAULT 0,
  UNIQUE (org_id, chiave));

-- Donazioni: da dove arrivano.
ALTER TABLE donazioni ADD COLUMN citta TEXT;
ALTER TABLE donazioni ADD COLUMN nazione TEXT;
ALTER TABLE donazioni ADD COLUMN luogo TEXT;

-- Campagne: tipo, luogo, partner, volontari e loro costo, oggetto, premi, note libere.
ALTER TABLE campagne ADD COLUMN tipo TEXT NOT NULL DEFAULT 'altro';
ALTER TABLE campagne ADD COLUMN luogo TEXT;
ALTER TABLE campagne ADD COLUMN citta TEXT;
ALTER TABLE campagne ADD COLUMN partner TEXT;
ALTER TABLE campagne ADD COLUMN volontari INTEGER;
ALTER TABLE campagne ADD COLUMN costo_volontari_cent INTEGER;
ALTER TABLE campagne ADD COLUMN oggetto TEXT;
ALTER TABLE campagne ADD COLUMN premi TEXT;
ALTER TABLE campagne ADD COLUMN note TEXT;

-- Ente: forma giuridica (ODV, APS, fondazione…), sede, sito, logo; documenti (statuto, atto costitutivo, PIF…) nel deposito file.
ALTER TABLE organizzazioni ADD COLUMN forma TEXT;
ALTER TABLE organizzazioni ADD COLUMN indirizzo TEXT;
ALTER TABLE organizzazioni ADD COLUMN sito TEXT;
ALTER TABLE organizzazioni ADD COLUMN descrizione TEXT;
ALTER TABLE organizzazioni ADD COLUMN logo TEXT;
CREATE TABLE documenti (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, ambito TEXT NOT NULL, nome TEXT NOT NULL,
  chiave TEXT NOT NULL, mime TEXT NOT NULL, byte INTEGER NOT NULL, creato TEXT NOT NULL DEFAULT (datetime('now')));
