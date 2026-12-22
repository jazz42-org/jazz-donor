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

Il primo account creato è l'amministratore.

## Dove gira

Su Cloudflare: un Worker per le API, gli asset statici per l'interfaccia, D1 per i dati (`wrangler.jsonc`).
Per mandare davvero le email serve una chiave di Brevo: `wrangler secret put BREVO_API_KEY`. Senza, le email restano «in prova» nell'archivio.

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

## Licenza

MIT.
