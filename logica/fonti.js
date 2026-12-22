// Collegamenti a fonti esterne ufficiali o aperte, per arricchire i dati di un donatore.
// Spenti di base. Si usano solo se l'ente ha compilato il test di bilanciamento (Linee guida EDPB 1/2024)
// e ha acceso la singola fonte. Ogni dato salvato porta fonte e data; alla persona va l'informativa entro un mese (art. 14 GDPR).
// Mai: stime di patrimonio, social, dati su religione, politica o salute dedotti dalle donazioni.
import { Errore } from './errore.js';

export const FONTI = {
  wikidata: {
    nome: 'Wikidata', licenza: 'CC0', per: 'persone note e aziende', chiave: false,
    sito: 'https://www.wikidata.org/',
    richiesta: q => ({ url: `https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=it&uselang=it&type=item&limit=5&search=${encodeURIComponent(q)}` }),
    leggi: j => (j.search || []).map(x => ({ titolo: x.label, descrizione: x.description || '', url: x.concepturi || `https://www.wikidata.org/wiki/${x.id}` })),
  },
  camera: {
    nome: 'Camera dei deputati (dati.camera.it)', licenza: 'CC BY-SA', per: 'deputati e incarichi, solo per il ruolo pubblico', chiave: false,
    sito: 'https://dati.camera.it/',
    richiesta: q => {
      const t = q.replace(/["\\]/g, ' ').trim().toUpperCase();
      const sparql = `PREFIX ocd: <http://dati.camera.it/ocd/> PREFIX foaf: <http://xmlns.com/foaf/0.1/> PREFIX dc: <http://purl.org/dc/elements/1.1/>
SELECT DISTINCT ?d ?nome ?cognome ?info WHERE { ?d a ocd:deputato; foaf:firstName ?nome; foaf:surname ?cognome. OPTIONAL { ?d dc:description ?info }
FILTER(CONTAINS(UCASE(CONCAT(?nome, " ", ?cognome)), "${t}")) } LIMIT 5`;
      return { url: `https://dati.camera.it/sparql?format=json&query=${encodeURIComponent(sparql)}` };
    },
    leggi: j => (j.results?.bindings || []).map(b => ({ titolo: `${b.nome?.value || ''} ${b.cognome?.value || ''}`.trim(), descrizione: b.info?.value || 'Deputato', url: b.d?.value })),
  },
  opencorporates: {
    nome: 'OpenCorporates', licenza: 'ODbL', per: 'aziende italiane (donatori aziende)', chiave: true,
    sito: 'https://opencorporates.com/',
    richiesta: (q, chiave) => ({ url: `https://api.opencorporates.com/v0.4/companies/search?jurisdiction_code=it&per_page=5&q=${encodeURIComponent(q)}&api_token=${encodeURIComponent(chiave || '')}` }),
    leggi: j => (j.results?.companies || []).map(({ company: c }) => ({ titolo: c.name, descrizione: [c.company_type, c.current_status, c.incorporation_date && `dal ${c.incorporation_date}`].filter(Boolean).join(', '), url: c.opencorporates_url })),
  },
};

// Il test di bilanciamento: tre domande delle Linee guida EDPB 1/2024, chi lo firma e quando.
export const DOMANDE = {
  interesse: "Qual è l'interesse legittimo dell'ente? (es. capire chi può sostenere un progetto)",
  necessita: 'Perché servono proprio questi dati? Non basta lo storico interno?',
  bilanciamento: 'Perché i diritti delle persone non prevalgono? Cosa si aspettano, quali garanzie date?',
};
export function bilanciamentoCompleto(b) {
  return !!b && Object.keys(DOMANDE).every(k => String(b[k] || '').trim().length >= 40) && !!String(b.responsabile || '').trim() && /^\d{4}-\d{2}-\d{2}$/.test(b.data || '');
}

export function controllaUso(ente, fonte) {
  if (!FONTI[fonte]) throw new Errore('Fonte sconosciuta.');
  if (!bilanciamentoCompleto(ente.bilanciamento)) throw new Errore('Prima compila il test di bilanciamento nelle impostazioni dell\'ente.', 403);
  if (!(ente.fonti_accese || []).includes(fonte)) throw new Errore(`La fonte ${FONTI[fonte].nome} è spenta: accendila nelle impostazioni.`, 403);
}
