-- Conteggio delle email mandate oggi con Brevo (tetto giornaliero).
CREATE INDEX IF NOT EXISTS email_via_quando ON email (via, quando);
