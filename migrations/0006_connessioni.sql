-- Connessioni senza account esterni: un calendario .ics da abbonare (Google Calendar, Outlook, Apple)
-- e un modulo del sito che crea il donatore. Ognuno ha il suo link segreto, che si può rigenerare.
ALTER TABLE organizzazioni ADD COLUMN calendario_token TEXT;
ALTER TABLE organizzazioni ADD COLUMN modulo_token TEXT;
CREATE UNIQUE INDEX organizzazioni_calendario_token ON organizzazioni (calendario_token);
CREATE UNIQUE INDEX organizzazioni_modulo_token ON organizzazioni (modulo_token);
