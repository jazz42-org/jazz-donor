-- Agenda: chi contattare e quando, scritto a mano o nato da un contatto ("richiamare"), con i motivi e la cifra indicativa.
CREATE TABLE promemoria (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE,
  donatore_id INTEGER NOT NULL REFERENCES donatori(id) ON DELETE CASCADE, quando TEXT NOT NULL, ora TEXT,
  motivi TEXT NOT NULL DEFAULT '[]', circa_cent INTEGER, nota TEXT, canale TEXT, campagna_id INTEGER REFERENCES campagne(id) ON DELETE SET NULL,
  fatto TEXT, creato TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX promemoria_quando ON promemoria (org_id, fatto, quando);
