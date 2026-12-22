// L'ente: tipo (decide ricevuta e comunicazione AdE), dati fiscali, mittente delle email, 5 per mille.
import { api } from '../api.js';
import { vai } from '../router.jsx';
import { useOrg, Testata, Campo, useModulo, Errore, Invia, useIo } from '../ui.jsx';

const TIPI = [
  ['odv', 'ODV iscritta al RUNTS', 'Ricevuta con detrazione al 35% (art. 83 CTS). Comunicazione all\'AdE con codice 4.'],
  ['ets', 'APS, fondazione o altro ETS iscritto al RUNTS', 'Ricevuta con detrazione al 30% o deduzione al 10%. Codice AdE 8.'],
  ['cultura', 'Fondazione o associazione riconosciuta per i beni culturali', 'Codice AdE 6: serve il flag sui requisiti del DL 35/2005.'],
  ['ricerca', 'Fondazione o associazione riconosciuta per la ricerca scientifica', 'Codice AdE 7: serve il flag sui requisiti del DL 35/2005.'],
  ['altro', 'Altro ente (ASD, gruppo informale, non iscritto al RUNTS)', 'Ricevuta semplice, senza comunicazione all\'AdE.'],
];

function ModuloEnte({ iniziali, invia, bottone }) {
  const m = useModulo({ tipo: 'odv', cinque_mille: 'no', ...iniziali, requisiti_dl35: iniziali?.requisiti_dl35 ?? '' }, invia);
  const puo = useIo()?.ruolo === 'admin';
  const conAde = m.v.tipo !== 'altro', requisiti = ['cultura', 'ricerca'].includes(m.v.tipo);
  return (
    <form className="foglio modulo" onSubmit={m.manda}>
      <fieldset disabled={!puo} className="modulo">
        <Campo etichetta="Nome dell'ente (come va in ricevuta)"><input {...m.campo('nome', { required: true, maxLength: 200 })} /></Campo>
        <fieldset className="scelte"><legend className="campo__etichetta">Tipo di ente</legend>
          {TIPI.map(([k, nome, aiuto]) => <label key={k} className="scelta"><input type="radio" name="tipo" value={k} checked={m.v.tipo === k} onChange={() => m.cambia('tipo', k)} />
            <span><strong>{nome}</strong><span className="tabella__meta">{aiuto}</span></span></label>)}
        </fieldset>
        <div className="griglia-campi">
          <Campo etichetta="Codice fiscale dell'ente" aiuto={conAde ? 'Per l\'AdE servono 11 cifre, non la partita IVA.' : ''}><input {...m.campo('codice_fiscale', { maxLength: 16 })} /></Campo>
          <Campo etichetta="Numero di iscrizione al RUNTS"><input {...m.campo('runts_numero', { maxLength: 40 })} /></Campo>
          <Campo etichetta="Comune del domicilio fiscale"><input {...m.campo('comune', { maxLength: 40 })} /></Campo>
          <Campo etichetta="Provincia (2 lettere)"><input {...m.campo('provincia', { maxLength: 2, size: 3 })} /></Campo>
        </div>
        {conAde && <>
          <Campo etichetta="Email per l'Agenzia delle Entrate" aiuto="Va nel file della comunicazione: la usa l'AdE per eventuali contatti."><input {...m.campo('email_ade', { type: 'email' })} /></Campo>
          <label className="scelta"><input {...m.spunta('entrate_oltre_soglia')} /><span>Entrate oltre 220.000 € l'anno<span className="tabella__meta">Sopra questa soglia la comunicazione delle donazioni all'AdE è obbligatoria.</span></span></label>
          {requisiti && <Campo etichetta="Requisiti dell'art. 14 c.2 DL 35/2005"><select {...m.campo('requisiti_dl35')}><option value="">Scegli…</option><option value="1">Sì, li ha</option><option value="0">No</option></select></Campo>}
        </>}
        <Campo etichetta="5 per mille">
          <select {...m.campo('cinque_mille')}><option value="no">Non lo chiediamo</option><option value="da_chiedere">Da chiedere ogni anno</option><option value="elenco">Già nell'elenco permanente</option></select></Campo>
        <div className="griglia-campi">
          <Campo etichetta="Mittente delle email: nome"><input {...m.campo('mittente_nome', { maxLength: 100 })} /></Campo>
          <Campo etichetta="Mittente delle email: indirizzo" aiuto="Deve essere un indirizzo verificato sul fornitore di email."><input {...m.campo('mittente_email', { type: 'email' })} /></Campo>
        </div>
        <Campo etichetta="Firma in fondo alle email"><textarea {...m.campo('firma', { rows: 3, maxLength: 500 })} /></Campo>
        <Errore testo={m.errore} />
        {puo && <div className="modulo__azioni"><Invia attesa={m.attesa}>{bottone}</Invia></div>}
      </fieldset>
    </form>);
}

export default function Ente() {
  const { org, elenco } = useOrg();
  return (
    <>
      <Testata titolo={org.nome} sotto={`${org.tipo_nome}. Solo l'amministratore cambia questi dati.`} />
      <ModuloEnte iniziali={org} bottone="Salva" invia={async v => { await api(`/org/${org.slug}`, { metodo: 'PUT', dati: v }); elenco.ricarica(); }} />
    </>);
}

export function NuovoEnte({ primo }) {
  const { scegli, elenco } = useOrg();
  return (
    <>
      <Testata titolo={primo ? 'Il tuo primo ente' : 'Nuovo ente'} sotto="Associazione, fondazione o gruppo: potrai cambiare tutto dopo." />
      <ModuloEnte bottone="Crea l'ente" invia={async v => { const o = await api('/org', { metodo: 'POST', dati: v }); scegli(o.slug); elenco.ricarica(); vai('/donatori'); }} />
    </>);
}
