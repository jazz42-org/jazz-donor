// L'ente: forma giuridica e regime fiscale (decide ricevuta e comunicazione AdE), sede, logo, documenti, mittente delle email, 5 per mille.
import { useState } from 'react';
import { api } from '../api.js';
import { vai, Link, usePercorso, impostaParametro } from '../router.jsx';
import { useOrg, useDati, Testata, Campo, useModulo, Errore, Invia, useIo, Logo, caricaFile, dataBreve } from '../ui.jsx';
import { FORME } from '../../../logica/ente.js';

const TIPI = [
  ['odv', 'ODV iscritta al RUNTS', 'Ricevuta con detrazione al 35% (art. 83 CTS). Comunicazione all\'AdE con codice 4.'],
  ['ets', 'APS, fondazione o altro ETS iscritto al RUNTS', 'Ricevuta con detrazione al 30% o deduzione al 10%. Codice AdE 8.'],
  ['cultura', 'Fondazione o associazione riconosciuta per i beni culturali', 'Codice AdE 6: serve il flag sui requisiti del DL 35/2005.'],
  ['ricerca', 'Fondazione o associazione riconosciuta per la ricerca scientifica', 'Codice AdE 7: serve il flag sui requisiti del DL 35/2005.'],
  ['altro', 'Altro ente (ASD, gruppo informale, non iscritto al RUNTS)', 'Ricevuta semplice, senza comunicazione all\'AdE.'],
];

// parte: una scheda della pagina; senza parte (ente nuovo) tutte. Il PUT manda sempre l'ente intero.
function ModuloEnte({ iniziali, invia, bottone, parte }) {
  const vedi = p => !parte || parte === p;
  const m = useModulo({ tipo: 'odv', cinque_mille: 'no', ...iniziali, requisiti_dl35: iniziali?.requisiti_dl35 ?? '' }, invia);
  const puo = useIo()?.ruolo === 'admin';
  const conAde = m.v.tipo !== 'altro', requisiti = ['cultura', 'ricerca'].includes(m.v.tipo);
  return (
    <form className="foglio modulo" onSubmit={m.manda}>
      <fieldset disabled={!puo} className="modulo">
        {vedi('anagrafica') && <>
        <Campo etichetta="Nome dell'ente (come va in ricevuta)"><input {...m.campo('nome', { required: true, maxLength: 200 })} /></Campo>
        <Campo etichetta="Forma giuridica" aiuto="Si può cambiare quando l'ente cambia (per esempio da associazione a APS). Suggerisce il regime delle ricevute.">
          <select value={m.v.forma || ''} onChange={e => { m.cambia('forma', e.target.value); if (FORME[e.target.value]) m.cambia('tipo', FORME[e.target.value].tipo); }}>
            <option value="">Scegli…</option>{Object.entries(FORME).map(([k, f]) => <option key={k} value={k}>{f.nome}</option>)}</select></Campo>
        <div className="griglia-campi">
          <Campo etichetta="Comune del domicilio fiscale"><input {...m.campo('comune', { maxLength: 40 })} /></Campo>
          <Campo etichetta="Provincia (2 lettere)"><input {...m.campo('provincia', { maxLength: 2, size: 3 })} /></Campo>
        </div>
        <Campo etichetta="Indirizzo della sede"><input {...m.campo('indirizzo', { maxLength: 300 })} /></Campo>
        <Campo etichetta="Sito web"><input {...m.campo('sito', { type: 'url', placeholder: 'https://' })} /></Campo>
        <Campo etichetta="Chi siamo" aiuto="Due righe sulla missione: tornano utili nelle email e nelle pagine delle campagne."><textarea {...m.campo('descrizione', { rows: 3, maxLength: 4000 })} /></Campo>
        </>}
        {vedi('ricevute') && <>
        <fieldset className="scelte"><legend className="campo__etichetta">Regime delle ricevute e dell'AdE</legend>
          {TIPI.map(([k, nome, aiuto]) => <label key={k} className="scelta"><input type="radio" name="tipo" value={k} checked={m.v.tipo === k} onChange={() => m.cambia('tipo', k)} />
            <span><strong>{nome}</strong><span className="tabella__meta">{aiuto}</span></span></label>)}
        </fieldset>
        <div className="griglia-campi">
          <Campo etichetta="Codice fiscale dell'ente" aiuto={conAde ? 'Per l\'AdE servono 11 cifre, non la partita IVA.' : ''}><input {...m.campo('codice_fiscale', { maxLength: 16 })} /></Campo>
          <Campo etichetta="Numero di iscrizione al RUNTS"><input {...m.campo('runts_numero', { maxLength: 40 })} /></Campo>
        </div>
        {conAde && <>
          <Campo etichetta="Email per l'Agenzia delle Entrate" aiuto="Va nel file della comunicazione: la usa l'AdE per eventuali contatti."><input {...m.campo('email_ade', { type: 'email' })} /></Campo>
          <label className="scelta"><input {...m.spunta('entrate_oltre_soglia')} /><span>Entrate oltre 220.000 € l'anno<span className="tabella__meta">Sopra questa soglia la comunicazione delle donazioni all'AdE è obbligatoria.</span></span></label>
          {requisiti && <Campo etichetta="Requisiti dell'art. 14 c.2 DL 35/2005"><select {...m.campo('requisiti_dl35')}><option value="">Scegli…</option><option value="1">Sì, li ha</option><option value="0">No</option></select></Campo>}
        </>}
        <Campo etichetta="5 per mille">
          <select {...m.campo('cinque_mille')}><option value="no">Non lo chiediamo</option><option value="da_chiedere">Da chiedere ogni anno</option><option value="elenco">Già nell'elenco permanente</option></select></Campo>
        </>}
        {vedi('email') && <>
        <div className="griglia-campi">
          <Campo etichetta="Mittente delle email: nome"><input {...m.campo('mittente_nome', { maxLength: 100 })} /></Campo>
          <Campo etichetta="Mittente delle email: indirizzo" aiuto="Deve essere un indirizzo verificato sul fornitore di email."><input {...m.campo('mittente_email', { type: 'email' })} /></Campo>
        </div>
        <Campo etichetta="Firma in fondo alle email" aiuto="Se la lasci vuota si usa il firmatario incaricato delle email (nome e ruolo), nella scheda Firme e deleghe."><textarea {...m.campo('firma', { rows: 3, maxLength: 500 })} /></Campo>
        <fieldset className="scelte"><legend className="campo__etichetta">Piè di pagina delle email: come sostenerci</legend>
          <div className="griglia-campi">
            <Campo etichetta="IBAN"><input {...m.campo('iban', { maxLength: 40, placeholder: 'IT60 X054 2811 1010 0000 0123 456' })} /></Campo>
            <Campo etichetta="Intestato a"><input {...m.campo('intestatario_iban', { maxLength: 200 })} /></Campo>
            <Campo etichetta="Link per donare online"><input {...m.campo('link_dona', { type: 'url', placeholder: 'https://' })} /></Campo>
            <Campo etichetta="Colore dei bottoni"><input type="color" value={m.v.colore_email || '#1d3a6b'} onChange={e => m.cambia('colore_email', e.target.value)} /></Campo>
          </div>
          <label className="scelta"><input type="checkbox" checked={m.v.piede_5x1000 !== 0} onChange={e => m.cambia('piede_5x1000', e.target.checked ? 1 : 0)} />
            <span>Ricorda il 5 per mille con il nostro codice fiscale<span className="tabella__meta">Compare solo se l'ente chiede il 5 per mille e ha il codice fiscale. L'8 per mille va solo allo Stato e alle confessioni religiose: se il vostro ente è legato a una di queste, aggiungilo come invito qui sotto.</span></span></label>
          <span className="campo__etichetta">Inviti con bottone (fino a 5)</span>
          {[...(m.v.inviti || []), ...((m.v.inviti || []).length < 5 ? [{}] : [])].map((x, i) => (
            <div key={i} className="griglia-campi">
              <Campo etichetta={`Testo ${i + 1}`}><input value={x.testo || ''} maxLength={40} placeholder="Diventa volontario" onChange={e => { const l = [...(m.v.inviti || [])]; l[i] = { ...l[i], testo: e.target.value }; m.cambia('inviti', l); }} /></Campo>
              <Campo etichetta={`Link ${i + 1}`}><input value={x.url || ''} type="url" placeholder="https://" onChange={e => { const l = [...(m.v.inviti || [])]; l[i] = { ...l[i], url: e.target.value }; m.cambia('inviti', l); }} /></Campo>
            </div>))}
          <p className="tabella__meta">Per vedere come appare: Email, scegli un donatore, Anteprima.</p>
        </fieldset>
        </>}
        <Errore testo={m.errore} />
        {puo && <div className="modulo__azioni"><Invia attesa={m.attesa}>{bottone}</Invia></div>}
      </fieldset>
    </form>);
}

// Come l'Organizzazione di JazzGrant: cambio ente, testata con logo, una scheda per volta (?vista=).
const VISTE = [['anagrafica', 'Anagrafica'], ['ricevute', 'Ricevute e fisco'], ['email', 'Email'], ['firme', 'Firme e deleghe'], ['documenti', 'Documenti']];
const Sito = ({ url }) => /^https?:\/\//.test(url || '') ? <a href={url} target="_blank" rel="noreferrer">{url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a> : null;

export default function Ente() {
  const { org, elenco, scegli } = useOrg();
  const { parametri } = usePercorso();
  const admin = useIo()?.ruolo === 'admin';
  const vista = VISTE.some(([k]) => k === parametri.get('vista')) ? parametri.get('vista') : 'anagrafica';
  const tutte = elenco.dati || [];
  const dove = [FORME[org.forma]?.nome || org.tipo_nome, org.comune].filter(Boolean).join(', ');
  return (
    <>
      {tutte.length > 1 && <nav className="cambia-ente" aria-label="Cambia ente">{tutte.map(x =>
        <Link key={x.slug} a={`/ente?vista=${vista}`} onClick={() => scegli(x.slug)} aria-current={x.slug === org.slug ? 'page' : undefined}>{x.logo && <Logo org={x} className="logo" />}{x.nome}</Link>)}</nav>}
      <Testata titolo={<>{org.logo && <Logo org={org} className="logo logo--titolo" />}{org.nome}</>}
        sotto={<>{dove}{org.sito && dove && ', '}<Sito url={org.sito} />{!admin && '. Solo l\'amministratore cambia questi dati.'}</>}
        azioni={admin && <Link a="/ente/nuovo" className="btn">Aggiungi un altro ente</Link>} />
      <div className="schede" role="tablist" aria-label="Viste dell'ente">
        {VISTE.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={vista === k} className="scheda" onClick={() => impostaParametro('vista', k)}>{n}</button>)}
      </div>
      {vista === 'firme' ? <Firmatari /> : vista === 'documenti' ? <Documenti /> : <>
        {vista === 'anagrafica' && <LogoEnte />}
        <ModuloEnte key={org.slug + vista} parte={vista} iniziali={org} bottone="Salva" invia={async v => { await api(`/org/${org.slug}`, { metodo: 'PUT', dati: v }); elenco.ricarica(); }} /></>}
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

function LogoEnte() {
  const { org, elenco } = useOrg();
  const admin = useIo()?.ruolo === 'admin';
  const [errore, setErrore] = useState('');
  const carica = async f => { setErrore(''); try { await caricaFile(`/org/${org.slug}/logo`, f); elenco.ricarica(); } catch (e) { setErrore(e.message); } };
  const togli = async () => { await api(`/org/${org.slug}/logo`, { metodo: 'DELETE' }); elenco.ricarica(); };
  return (
    <section className="sezione"><h2>Logo</h2>
      {org.logo ? <Logo org={org} className="logo--grande" /> : <p className="tabella__meta">Nessun logo. Compare nel menu, sulle ricevute e nelle email.</p>}
      <Errore testo={errore} />
      {admin && <div className="modulo__azioni">
        <label className="btn">{org.logo ? 'Cambia logo' : 'Carica il logo'}<input type="file" hidden accept=".png,.jpg,.jpeg,.webp" onChange={e => { e.target.files[0] && carica(e.target.files[0]); e.target.value = ''; }} /></label>
        {org.logo && <button type="button" className="btn btn--testo" onClick={togli}>Togli</button>}</div>}
    </section>);
}

const AMBITI = { statuto: 'Statuto', atto: 'Atto costitutivo', pif: 'Fascicolo PIF / iscrizione', delega: 'Deleghe di firma', bilancio: 'Bilanci e rendiconti', altro: 'Altri documenti' };
const peso = b => b > 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
function Documenti() {
  const { org } = useOrg();
  const admin = useIo()?.ruolo === 'admin';
  const d = useDati(`/org/${org.slug}/documenti`);
  const [errore, setErrore] = useState(''), [stato, setStato] = useState('');
  const carica = async (ambito, lista) => {
    setErrore('');
    for (const f of lista) { setStato(`Carico ${f.name}…`); try { await caricaFile(`/org/${org.slug}/documenti?ambito=${ambito}`, f); } catch (e) { setErrore(`${f.name}: ${e.message}`); } }
    setStato(''); d.ricarica();
  };
  const togli = async x => { if (!confirm(`Togliere «${x.nome}»?`)) return; await api(`/org/${org.slug}/documenti/${x.id}`, { metodo: 'DELETE' }); d.ricarica(); };
  return (
    <section className="sezione"><h2>Documenti dell'ente</h2>
      <p className="tabella__meta">Statuto, atto costitutivo, iscrizione al RUNTS, bilanci: a portata di mano quando un donatore o un bando li chiede. PDF, Word, Excel, immagini fino a 20 MB.</p>
      {stato && <p className="tabella__meta" role="status">{stato}</p>}
      <Errore testo={errore} />
      {Object.entries(AMBITI).map(([k, nome]) => {
        const lista = (d.dati || []).filter(x => x.ambito === k);
        return (
          <div key={k} className="allegati">
            <div className="allegati__testa"><span className="campo__etichetta">{nome}</span>
              {admin && <label className="btn btn--piccolo">Carica<input type="file" hidden multiple accept=".pdf,.doc,.docx,.odt,.xls,.xlsx,.ods,.csv,.txt,.png,.jpg,.jpeg,.webp" onChange={e => { carica(k, [...e.target.files]); e.target.value = ''; }} /></label>}</div>
            {lista.length ? <ul className="elenco-semplice">{lista.map(x => <li key={x.id}>
              <a href={`/api/org/${org.slug}/documenti/${x.id}/file?vedi`} target="_blank" rel="noreferrer">{x.nome}</a> <span className="tabella__meta">{peso(x.byte)}, {dataBreve(x.creato.slice(0, 10))}</span>
              {admin && <button type="button" className="btn btn--piccolo btn--testo" onClick={() => togli(x)}>Togli</button>}</li>)}</ul>
              : <p className="tabella__meta">{d.caricamento ? 'Carico…' : 'Nessuno.'}</p>}
          </div>);
      })}
    </section>);
}

// Chi firma: il legale rappresentante e i delegati. La firma in immagine va da sola su ricevute e documenti stampati; nelle email solo nome e ruolo.
const USI = [['firma_ricevute', 'Ricevute'], ['firma_documenti', 'Rendiconti e documenti'], ['firma_email', 'Email']];
function ModuloFirmatario({ f, fatto, annulla }) {
  const { org } = useOrg();
  const m = useModulo({ tipo: 'delegato', ...f }, async v => { await api(`/org/${org.slug}/firmatari${f?.id ? '/' + f.id : ''}`, { metodo: f?.id ? 'PUT' : 'POST', dati: v }); fatto(); });
  return (
    <form className="modulo foglio" onSubmit={m.manda}>
      {!f?.id && <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Chi è</legend>
        {[['legale', 'Legale rappresentante'], ['delegato', 'Delegato']].map(([k, n]) => <label key={k} className="scelta"><input type="radio" checked={m.v.tipo === k} onChange={() => m.cambia('tipo', k)} />{n}</label>)}</fieldset>}
      <div className="griglia-campi">
        <Campo etichetta="Nome e cognome"><input {...m.campo('nome', { required: true, maxLength: 120 })} /></Campo>
        <Campo etichetta="Ruolo" aiuto="Come compare sotto la firma."><input {...m.campo('ruolo', { required: true, maxLength: 120, placeholder: m.v.tipo === 'legale' ? 'Presidente e legale rappresentante' : 'Tesoriere, su delega del presidente' })} /></Campo>
        {m.v.tipo === 'delegato' && <>
          <Campo etichetta="Delega dal"><input {...m.campo('delega_dal', { type: 'date' })} /></Campo>
          <Campo etichetta="Delega fino al" aiuto="Vuoto se non scade. Scaduta, firma di nuovo il legale rappresentante."><input {...m.campo('delega_al', { type: 'date' })} /></Campo></>}
      </div>
      <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Firma in automatico</legend>
        {USI.map(([k, n]) => <label key={k} className="scelta"><input {...m.spunta(k)} />{n}</label>)}</fieldset>
      <Errore testo={m.errore} />
      <div className="modulo__azioni"><Invia attesa={m.attesa}>Salva</Invia><button type="button" className="btn" onClick={annulla}>Annulla</button></div>
    </form>);
}
function Firmatari() {
  const { org } = useOrg();
  const admin = useIo()?.ruolo === 'admin';
  const l = useDati(`/org/${org.slug}/firmatari`);
  const [modifica, setModifica] = useState(null), [errore, setErrore] = useState(''), [v, setV] = useState(0);
  const fine = () => { setModifica(null); l.ricarica(); };
  const carica = async (x, file) => { setErrore(''); try { await caricaFile(`/org/${org.slug}/firmatari/${x.id}/firma`, file); setV(v + 1); l.ricarica(); } catch (e) { setErrore(e.message); } };
  const togli = async x => { if (!confirm(`Togliere ${x.nome}?`)) return; await api(`/org/${org.slug}/firmatari/${x.id}`, { metodo: 'DELETE' }); l.ricarica(); };
  return (
    <section className="sezione"><div className="sezione__testa"><h2>Firme e deleghe</h2>{admin && <button type="button" className="btn btn--piccolo" onClick={() => setModifica({})}>Aggiungi</button>}</div>
      <p className="tabella__meta">La firma si mette da sola su ricevute, rendiconti delle raccolte e Mod. A del 5 per mille. Carica un'immagine PNG della firma su fondo bianco o trasparente. La delega scritta va nella scheda Documenti, in «Deleghe di firma».</p>
      <Errore testo={errore} />
      {modifica && <ModuloFirmatario f={modifica} fatto={fine} annulla={() => setModifica(null)} />}
      {(l.dati || []).length ? <table className="tabella"><tbody>{l.dati.map(x => <tr key={x.id} className={x.in_corso ? '' : 'riga--spenta'}>
        <td><strong>{x.nome}</strong><span className="tabella__meta">{x.ruolo}{x.tipo === 'delegato' ? ` · delega ${x.delega_dal ? 'dal ' + dataBreve(x.delega_dal) : ''}${x.delega_al ? ' al ' + dataBreve(x.delega_al) : ' senza scadenza'}${x.in_corso ? '' : ' (non in corso)'}` : ''}</span>
          <span className="tabella__meta">Firma: {USI.filter(([k]) => x[k]).map(([, n]) => n.toLowerCase()).join(', ') || (x.tipo === 'legale' ? 'tutto ciò che non ha un incaricato' : 'niente')}</span></td>
        <td>{x.ha_firma ? <img className="firma-img" src={`/api/org/${org.slug}/firmatari/${x.id}/firma?v=${v}`} alt={`Firma di ${x.nome}`} /> : <span className="tabella__meta">Firma non caricata</span>}</td>
        <td className="azioni">{admin && <>
          <label className="btn btn--piccolo">{x.ha_firma ? 'Cambia firma' : 'Carica firma'}<input type="file" hidden accept=".png,.jpg,.jpeg,.webp" onChange={e => { e.target.files[0] && carica(x, e.target.files[0]); e.target.value = ''; }} /></label>
          <button type="button" className="btn btn--piccolo" onClick={() => setModifica(x)}>Modifica</button>
          <button type="button" className="btn btn--piccolo btn--testo" onClick={() => togli(x)}>Togli</button></>}</td></tr>)}</tbody></table>
        : <p className="tabella__meta">{l.caricamento ? 'Carico…' : 'Nessuno. Aggiungi il legale rappresentante: firmerà ricevute e documenti.'}</p>}
    </section>);
}
