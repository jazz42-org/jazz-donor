-- Indici per le query che crescono con i dati: archivio email, risposte, campagne, promemoria, messaggi in arrivo, pulizie del cron.
CREATE INDEX IF NOT EXISTS email_org ON email (org_id, id);
CREATE INDEX IF NOT EXISTS email_donatore ON email (donatore_id, id);
CREATE INDEX IF NOT EXISTS messaggi_email ON messaggi (email_id);
CREATE INDEX IF NOT EXISTS donazioni_campagna ON donazioni (campagna_id, annullata);
CREATE INDEX IF NOT EXISTS promemoria_donatore ON promemoria (donatore_id, fatto);
CREATE INDEX IF NOT EXISTS donatori_email ON donatori (org_id, lower(email));
CREATE INDEX IF NOT EXISTS iscrizioni_aperte ON iscrizioni (finita, inizio);
CREATE INDEX IF NOT EXISTS tentativi_quando ON tentativi (quando);
CREATE INDEX IF NOT EXISTS sessioni_scade ON sessioni (scade);
