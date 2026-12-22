// Il tipo di ente decide il testo della ricevuta e se si può fare la comunicazione all'AdE.
// Fonti: art. 83 D.Lgs. 117/2017 (CTS); specifiche tecniche AdE "EON00" (tipologia ente, pos. 140).
export const TIPI = {
  odv: { nome: 'ODV iscritta al RUNTS', ade: '4', detrazione: 35, art83: true },
  ets: { nome: 'APS, fondazione o altro ETS iscritto al RUNTS', ade: '8', detrazione: 30, art83: true },
  cultura: { nome: 'Fondazione o associazione riconosciuta per beni culturali', ade: '6', art83: false, requisiti: true },
  ricerca: { nome: 'Fondazione o associazione riconosciuta per la ricerca scientifica', ade: '7', art83: false, requisiti: true },
  altro: { nome: 'Altro ente (ASD, gruppo informale, non iscritto al RUNTS)', ade: null, art83: false },
};
export const CINQUE_MILLE = ['no', 'da_chiedere', 'elenco']; // elenco = già nell'elenco permanente
export const SOGLIA_OBBLIGO_ADE = 22000000; // 220.000,00 € di entrate: sopra, la comunicazione è obbligatoria (AdE)

export const tipo = ente => TIPI[ente?.tipo] || TIPI.altro;
export const puoComunicareAde = ente => !!tipo(ente).ade;
