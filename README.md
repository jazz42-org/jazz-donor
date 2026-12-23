# JazzDonor

Raccolta fondi open source per enti del terzo settore italiani: donatori, donazioni, ricevute, comunicazione delle donazioni all'Agenzia delle Entrate, rendiconto del 5 per mille, campagne e un po' di donor intelligence sui dati dell'ente.

Fa parte della famiglia [Jazz42](https://jazz42.org): stesso design (`DESIGN.md`), stesso modo di entrare. Funziona da sola; se l'ente usa anche JazzAsso, ne legge la rubrica.

## Cosa fa

| Parte | Cosa |
|---|---|
| Donatori | persone e aziende, importazione da Excel (CSV), doppioni per codice fiscale o email, privacy per ogni donatore |
| Donazioni e ricevute | importi in centesimi, ricevute numerate per anno e mai riusate, testo secondo il tipo di ente (art. 83 D.Lgs. 117/2017), contanti segnati come non agevolabili |
| Agenzia delle Entrate | file della comunicazione delle erogazioni liberali (tracciato `EON00`, specifiche AdE in uso dal 2023), con l'elenco di chi resta fuori e perché |
| 5 per mille | spese per voce del Mod. A, relazione, scadenze (DD 257 del 2026-10-15) |
| Campagne | obiettivo e raccolto; per le raccolte pubbliche entrate, spese e prospetto da mettere nel bilancio |
| Scadenze | AdE al 16 marzo, 5 per mille, rendiconti, ringraziamenti, informative |
| Chi contattare oggi | punteggio di recenza, frequenza e valore sui soli dati dell'ente, spiegato a parole; chi si oppone non compare |
| Email | ricevute e ringraziamenti a tutti; appelli e newsletter solo a chi ha dato il consenso, con il link per opporsi |
| Fonti esterne | Wikidata, dati.camera.it, OpenCorporates: spente finché l'ente non scrive il test di bilanciamento; ogni dato salvato porta fonte, data e l'informativa da mandare entro un mese |

JazzDonor prepara, la persona decide e invia: il file per l'AdE si controlla con il software dell'Agenzia e si invia con Entratel o Fisconline; il rendiconto del 5 per mille sopra 20.000 € si carica sulla piattaforma del Ministero.

## Avvio in locale

Serve Node 22 o più recente. Nessun account Cloudflare.

```sh
npm install
npm run dev        # interfaccia, database locale e server su http://127.0.0.1:8796
npm test           # test della logica
node prove/api.mjs # prova da capo a fondo delle API, su un database vuoto (npm run dev in un altro terminale)
```

Il primo account creato è l'amministratore. Online chiede il codice di installazione, cioè il `SEGRETO` del server (vedi [Sicurezza](#sicurezza)); in locale no.

## Dove gira

Su Cloudflare: un Worker per le API, gli asset statici per l'interfaccia, D1 per i dati (`wrangler.jsonc`).
Prima di aprirlo serve il segreto del server: `wrangler secret put SEGRETO`, almeno 32 caratteri a caso. Cifra le chiavi dei collegamenti ed è il codice per creare il primo account.
Per mandare davvero le email serve una chiave di Brevo: `wrangler secret put BREVO_API_KEY`. Senza, le email restano «in prova» nell'archivio.

**Quante email per invio.** Cloudflare conta ogni chiamata esterna e ogni lettura del database come «sottorichiesta»: il piano gratuito ne permette 50 per richiesta, quindi circa 10 email per invio da Brevo e 5 da Gmail o Outlook (meno con gli allegati). Con il piano a pagamento [Workers Paid](https://developers.cloudflare.com/workers/platform/pricing/) il limite è 10.000: aggiungi la variabile `SOTTORICHIESTE` (in `wrangler.jsonc`, `"vars": { "SOTTORICHIESTE": "10000" }`, o nelle impostazioni del Worker) e si arriva a 500 email per invio da Brevo e 100 da Gmail o Outlook.

**Quante email al giorno.** Brevo gratuito ne manda 300 al giorno per account, quindi per tutti gli enti di un'installazione: JazzDonor conta quelle di oggi (anche «in prova») e si ferma prima, sia negli invii a mano sia nelle sequenze (i passi rimasti partono il giorno dopo). Con un piano Brevo più grande aggiungi la variabile `EMAIL_AL_GIORNO` (es. `"EMAIL_AL_GIORNO": "20000"`).

**Lavori automatici.** Due cron in `wrangler.jsonc` (il piano gratuito ne permette 5 per account): ogni 5 minuti la posta nuova di Gmail e Outlook, e 2 minuti dopo i passi delle sequenze e la pulizia delle righe vecchie. Ognuno ha il suo budget di sottorichieste: sul piano gratuito circa 3-4 email di sequenza e qualche messaggio nuovo per giro; quello che non ci sta passa al giro dopo. Un passo di sequenza si segna fatto prima di mandare l'email, così non parte mai due volte. Con `SOTTORICHIESTE` il budget sale per tutti e due.

## Inbox: Gmail, Outlook, WhatsApp, Telegram

L'Inbox raccoglie le risposte dei donatori e le lega all'email di JazzDonor a cui rispondono (appello, newsletter, campagna). I segreti dei connettori restano cifrati con il segreto del server:

- `wrangler secret put SEGRETO`: almeno 32 caratteri a caso. Cifra le chiavi dei connettori, della rubrica e di OpenCorporates, ed è il codice di installazione per il primo account. In locale `npm run dev` lo crea da solo in `.dev.vars`, che resta fuori da git.
- Gmail: un progetto Google Cloud gratuito con l'API Gmail e un client OAuth «Applicazione web». L'indirizzo di ritorno è `https://IL-VOSTRO-JAZZDONOR/api/google/ritorno`. Poi: `wrangler secret put GOOGLE_ID` e `GOOGLE_SEGRETO`.
- Outlook: un'app registrata in Microsoft Entra, gratuita, per «account in qualsiasi organizzazione e account Microsoft personali». L'indirizzo di ritorno è `https://IL-VOSTRO-JAZZDONOR/api/microsoft/ritorno`. Poi: `wrangler secret put MS_ID` e `MS_SEGRETO`.
- WhatsApp (Cloud API di Meta) e Telegram (bot di @BotFather): si collegano da Impostazioni, Connessioni, incollando le chiavi.

La posta di Gmail e Outlook entra ogni 5 minuti (cron in `wrangler.jsonc`) e quando si preme «Aggiorna».

### Inbox collegate tra app Jazz

Ogni app Jazz con un'inbox offre lo stesso protocollo, con una chiave `jazz_…` creata nelle impostazioni dell'app che si legge (`Authorization: Bearer jazz_…`):

| Chiamata | Cosa fa |
|---|---|
| `GET /api/v1/posta?q=&limite=` | `{ app, ente, fili: [{ filo, fonte, oggetto, testo, da, da_nome, persona, data, n, da_leggere, motivo, campagna }] }` |
| `GET /api/v1/posta/filo/:filo` | `{ app, messaggi: [{ id, canale, verso, da, da_nome, oggetto, testo, data, autore, allegati }] }` |
| `POST /api/v1/posta/invia` | `{ filo, testo, nota, autore }`: risponde nel filo con il canale e l'account dell'app che lo ha ricevuto; `nota: true` = nota interna |

Così una risposta arrivata a JazzAsso si legge e si risponde da JazzDonor, e al contrario. Allegati e archivio restano nell'app di origine.

## Collegamento con JazzAsso

In Impostazioni: indirizzo di JazzAsso e una chiave creata lì. JazzDonor legge `GET /api/v1/rubrica` (versione 1), non scrive mai. Nome, cognome, email e telefono vengono dalla rubrica; codice fiscale, donazioni, ricevute e consenso alle email di raccolta fondi restano in JazzDonor.

## Struttura

| Cartella | Cosa |
|---|---|
| `logica/` | regole pure, con i test: importi, codice fiscale, ricevute, file AdE, 5 per mille, scadenze, punteggi, email, fonti, rubrica |
| `worker/` | le API e l'accesso |
| `migrations/` | lo schema del database |
| `app/` | l'interfaccia (React e Vite) |
| `prove/` | la prova da capo a fondo delle API, con dati finti |

Nessun dato vero nel repo: nelle prove solo persone ed enti finti.

## Sicurezza

- **Il primo account è l'amministratore** e chiede il codice di installazione, cioè il `SEGRETO`: chi trova l'indirizzo prima di te non può prenderselo. Non salvarlo nel browser e non darlo a nessuno.
- Se metti JazzDonor dietro un proxy, non riscrivere l'indirizzo in `localhost`: in locale il codice non viene chiesto.
- Le password sono salvate con PBKDF2 a 100.000 giri, il massimo che Cloudflare Workers accetta: usa password lunghe (almeno 12 caratteri, li chiede l'app).
- Il modulo del sito non dà il consenso alle email: chiunque può scrivere un indirizzo non suo. Il consenso si conferma a mano nella scheda del donatore.
- Come segnalare un problema: [SECURITY.md](SECURITY.md).

## Licenza

MIT.
