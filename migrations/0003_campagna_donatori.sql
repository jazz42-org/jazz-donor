-- Donatori collegati a una campagna anche prima che donino: chi contattare, chi ha aderito, chi fa il volontario.
CREATE TABLE campagna_donatori (campagna_id INTEGER NOT NULL REFERENCES campagne(id) ON DELETE CASCADE, donatore_id INTEGER NOT NULL REFERENCES donatori(id) ON DELETE CASCADE,
  stato TEXT NOT NULL DEFAULT 'da_contattare' CHECK (stato IN ('da_contattare', 'contattato', 'aderisce', 'volontario', 'no')), nota TEXT,
  aggiunto TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (campagna_id, donatore_id));
CREATE INDEX campagna_donatori_donatore ON campagna_donatori (donatore_id);
