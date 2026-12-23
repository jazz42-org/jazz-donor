# Sicurezza

Se trovi un problema di sicurezza non aprire una issue pubblica: usa la segnalazione privata di GitHub (scheda Security) o scrivi a info@jazz42.org con i passi per riprodurlo. Rispondiamo entro una settimana.

Ogni installazione è responsabile dei propri dati, che sono dati di donatori: aggiorna spesso e tieni le chiavi solo nei segreti di Cloudflare (`wrangler secret put`), mai nel codice o in `wrangler.jsonc`.

Per un'installazione online:

- imposta il segreto `SEGRETO` (una stringa casuale lunga): cifra le chiavi di Gmail, Outlook, WhatsApp e Telegram salvate nel database ed è il codice che serve per creare il primo account, l'amministratore;
- le chiavi di Brevo, Google e Microsoft vanno solo nei segreti (`BREVO_API_KEY`, `GOOGLE_ID`, `GOOGLE_SEGRETO`, `MS_ID`, `MS_SEGRETO`);
- `npm run dev` è solo per provare sul tuo computer, con dati finti.
