-- Chi firma per l'ente: il legale rappresentante e i delegati, con la firma in immagine (in R2) e per cosa firma.
-- La delega scritta si carica tra i documenti dell'ente (tipo "delega").
CREATE TABLE firmatari (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE,
  nome TEXT NOT NULL, ruolo TEXT NOT NULL, tipo TEXT NOT NULL CHECK (tipo IN ('legale', 'delegato')),
  delega_dal TEXT, delega_al TEXT, firma TEXT, firma_ricevute INTEGER NOT NULL DEFAULT 0, firma_documenti INTEGER NOT NULL DEFAULT 0, firma_email INTEGER NOT NULL DEFAULT 0,
  creato TEXT NOT NULL DEFAULT (datetime('now')));

-- Piè di pagina delle email: come sostenere l'ente (IBAN, link per donare, 5 per mille), inviti con bottone, colore.
ALTER TABLE organizzazioni ADD COLUMN iban TEXT;
ALTER TABLE organizzazioni ADD COLUMN intestatario_iban TEXT;
ALTER TABLE organizzazioni ADD COLUMN link_dona TEXT;
ALTER TABLE organizzazioni ADD COLUMN inviti TEXT NOT NULL DEFAULT '[]';
ALTER TABLE organizzazioni ADD COLUMN colore_email TEXT;
ALTER TABLE organizzazioni ADD COLUMN piede_5x1000 INTEGER NOT NULL DEFAULT 1;
