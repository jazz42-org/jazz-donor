// Donatori: elenco, scheda con privacy, donazioni, contatti e dati da fonti esterne; importazione da Excel.
import { useState } from 'react';
import { api } from '../api.js';
import { usePercorso, impostaParametro } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, Finestra, useModulo, Errore, Invia, dataBreve, euro, oggiISO } from '../ui.jsx';
import { NuovaDonazione, METODI } from './Donazioni.jsx';

export const nome = d => d.tipo === 'azienda' ? d.ragione_sociale : `${d.cognome || ''} ${d.nome || ''}`.trim();
const FONTE = { donazione: 'Ha donato', evento: 'Evento', modulo: 'Modulo', rubrica: 'Rubrica di JazzAsso', importazione: 'Importazione', altro: 'Altro' };

function Anagrafica({ d, chiudi, salvato }) {
  const { org } = useOrg();
  const m = useModulo({ tipo: 'persona', fonte_dato: 'donazione', ...d }, async v => {
    const r = await api(`/org/${org.slug}/donatori${d?.id ? '/' + d.id : ''}`, { metodo: d?.id ? 'PUT' : 'POST', dati: v });
    salvato(r?.id || d?.id);
  });
  const daRubrica = !!d?.persona_rubrica_id, az = m.v.tipo === 'azienda';
  return (
    <form className="modulo" onSubmit={m.manda}>
      {!d?.id && <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Chi dona</legend>
        {[['persona', 'Persona'], ['azienda', 'Azienda o ente']].map(([k, n]) => <label key={k} className="scelta"><input type="radio" checked={m.v.tipo === k} onChange={() => m.cambia('tipo', k)} />{n}</label>)}</fieldset>}
      {daRubrica && <p className="tabella__meta">Nome, email e telefono arrivano dalla rubrica di JazzAsso: si cambiano lì.</p>}
      <div className="griglia-campi">
        {az ? <Campo etichetta="Ragione sociale"><input {...m.campo('ragione_sociale', { required: true, maxLength: 200 })} /></Campo> : <>
          <Campo etichetta="Nome"><input {...m.campo('nome', { maxLength: 100, disabled: daRubrica })} /></Campo>
          <Campo etichetta="Cognome"><input {...m.campo('cognome', { maxLength: 100, disabled: daRubrica })} /></Campo></>}
        <Campo etichetta="Codice fiscale" aiuto="Serve per la ricevuta e per l'AdE."><input {...m.campo('codice_fiscale', { maxLength: 16 })} /></Campo>
        <Campo etichetta="Email"><input {...m.campo('email', { type: 'email', disabled: daRubrica })} /></Campo>
        <Campo etichetta="Telefono"><input {...m.campo('telefono', { type: 'tel', maxLength: 40, disabled: daRubrica })} /></Campo>
        <Campo etichetta="Da dove viene il dato"><select {...m.campo('fonte_dato')}>{Object.entries(FONTE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
      </div>
      <Campo etichetta="Indirizzo"><input {...m.campo('indirizzo', { maxLength: 300 })} /></Campo>
      <fieldset className="scelte"><legend className="campo__etichetta">Privacy</legend>
        <Campo etichetta="Informativa data il"><input {...m.campo('informativa', { type: 'date' })} /></Campo>
        <label className="scelta"><input {...m.spunta('consenso_email')} /><span>Consenso a ricevere appelli e newsletter via email</span></label>
        <label className="scelta"><input {...m.spunta('opposto_marketing')} /><span>Si è opposto alle comunicazioni<span className="tabella__meta">Esce da appelli, newsletter, punteggi e liste di contatto. Ricevute sì.</span></span></label>
        <label className="scelta"><input {...m.spunta('opposto_ade')} /><span>Si è opposto all'invio delle donazioni all'AdE<span className="tabella__meta">Le sue donazioni non entrano nel file della dichiarazione precompilata.</span></span></label>
      </fieldset>
      <Campo etichetta="Note"><textarea {...m.campo('note', { rows: 2, maxLength: 2000 })} /></Campo>
      <Errore testo={m.errore} />
      <div className="modulo__azioni"><Invia attesa={m.attesa}>Salva</Invia><button type="button" className="btn" onClick={chiudi}>Chiudi</button></div>
    </form>);
}

function Contatto({ d, fatto }) {
  const { org } = useOrg();
  const m = useModulo({ data: oggiISO(), canale: 'telefono', esito: 'parlato' }, async v => { await api(`/org/${org.slug}/contatti`, { metodo: 'POST', dati: { ...v, donatore_id: d.id } }); m.setV({ data: oggiISO(), canale: 'telefono', esito: 'parlato' }); fatto(); });
  return (
    <form className="vassoio" onSubmit={m.manda}>
      <Campo etichetta="Data"><input {...m.campo('data', { type: 'date' })} /></Campo>
      <Campo etichetta="Canale"><select {...m.campo('canale')}>{['telefono', 'email', 'di persona', 'altro'].map(x => <option key={x}>{x}</option>)}</select></Campo>
      <Campo etichetta="Esito"><select {...m.campo('esito')}>{['parlato', 'non risponde', 'promessa', 'richiamare', 'no grazie'].map(x => <option key={x}>{x}</option>)}</select></Campo>
      {m.v.esito === 'promessa' && <Campo etichetta="Promessa (€)"><input {...m.campo('impegno', { inputMode: 'decimal', size: 8 })} /></Campo>}
      {m.v.esito === 'no grazie' && <label className="scelta"><input {...m.spunta('opposizione')} />Non vuole più essere contattato</label>}
      <Campo etichetta="Nota"><input {...m.campo('nota', { maxLength: 1000 })} /></Campo>
      <Invia attesa={m.attesa}>Segna</Invia><Errore testo={m.errore} />
    </form>);
}

function FontiEsterne({ d, fatto }) {
  const { org } = useOrg();
  const [fonte, setFonte] = useState(org.fonti_accese[0] || ''), [q, setQ] = useState(d.tipo === 'azienda' ? d.ragione_sociale : `${d.nome} ${d.cognome}`.trim());
  const [ris, setRis] = useState(null), [errore, setErrore] = useState(''), [attesa, setAttesa] = useState(false);
  if (!org.fonti_accese.length) return <p className="tabella__meta">Fonti esterne spente. L'amministratore le accende in Impostazioni, dopo il test di bilanciamento.</p>;
  const cerca = async e => { e.preventDefault(); setErrore(''); setAttesa(true); try { setRis((await api(`/org/${org.slug}/donatori/${d.id}/cerca`, { metodo: 'POST', dati: { fonte, q } })).risultati); } catch (x) { setErrore(x.message); } finally { setAttesa(false); } };
  const salva = async r => { await api(`/org/${org.slug}/donatori/${d.id}/arricchimenti`, { metodo: 'POST', dati: { fonte, ...r } }); setRis(null); fatto(); };
  return (<>
    <form className="vassoio" onSubmit={cerca}>
      <Campo etichetta="Fonte"><select value={fonte} onChange={e => setFonte(e.target.value)}>{org.fonti_accese.map(f => <option key={f} value={f}>{f}</option>)}</select></Campo>
      <Campo etichetta="Cerca"><input value={q} onChange={e => setQ(e.target.value)} maxLength={120} /></Campo>
      <Invia attesa={attesa}>Cerca</Invia>
    </form>
    <Errore testo={errore} />
    {ris && (ris.length ? <ul className="elenco-semplice">{ris.map((r, i) => <li key={i}><strong>{r.titolo}</strong> {r.descrizione} <a href={r.url} target="_blank" rel="noreferrer">fonte</a>{' '}
      <button type="button" className="btn btn--piccolo" onClick={() => salva(r)}>È lui o lei: salva</button></li>)}</ul> : <p className="tabella__meta">Nessun risultato.</p>)}
    <p className="tabella__meta">Salva solo ciò che serve. Per ogni dato salvato va mandata l'informativa entro un mese: la trovi nelle Scadenze.</p>
  </>);
}

function Scheda({ did, chiudi }) {
  const { org } = useOrg();
  const s = useDati(`/org/${org.slug}/donatori/${did}`, [did]);
  const [dona, setDona] = useState(false);
  const togli = async () => { if (!confirm('Cancellare questo donatore? Se ha ricevute non si può: vanno conservate 10 anni.')) return; try { await api(`/org/${org.slug}/donatori/${did}`, { metodo: 'DELETE' }); chiudi(); } catch (e) { alert(e.message); } };
  const togliDato = async a => { await api(`/org/${org.slug}/arricchimenti/${a.id}`, { metodo: 'DELETE' }); s.ricarica(); };
  return (
    <Stati stato={s} vuoto={null}>
      {d => (<>
        <Anagrafica d={d} chiudi={chiudi} salvato={s.ricarica} />
        <section className="sezione"><div className="sezione__testa"><h2>Donazioni</h2><Scrive><button type="button" className="btn btn--piccolo" onClick={() => setDona(true)}>Nuova donazione</button></Scrive></div>
          {dona && <NuovaDonazione donatoreId={d.id} fatto={() => { setDona(false); s.ricarica(); }} annulla={() => setDona(false)} />}
          {d.donazioni.length ? <table className="tabella"><thead><tr><th>Data</th><th className="num">Importo</th><th>Metodo</th><th>Ricevuta</th></tr></thead>
            <tbody>{d.donazioni.map(x => <tr key={x.id} className={x.annullata ? 'riga--spenta' : ''}><td>{dataBreve(x.data)}{x.campagna && <span className="tabella__meta">{x.campagna}</span>}</td><td className="num">{euro(x.importo_cent)}</td>
              <td>{METODI[x.metodo]}</td><td>{x.ricevuta ? `${x.ricevuta}/${x.anno}` : '—'}{x.annullata ? <span className="tabella__meta">Annullata</span> : ''}</td></tr>)}</tbody></table> : <p className="tabella__meta">Nessuna donazione.</p>}
        </section>
        <section className="sezione"><h2>Contatti</h2>
          <Scrive><Contatto d={d} fatto={s.ricarica} /></Scrive>
          {d.contatti.map(c => <p key={c.id} className="tabella__meta">{dataBreve(c.data)}, {c.canale}: {c.esito}{c.impegno_cent ? ` (${euro(c.impegno_cent)})` : ''}{c.nota ? `. ${c.nota}` : ''}</p>)}
        </section>
        <section className="sezione"><h2>Dati da fonti esterne</h2>
          {d.arricchimenti.map(a => <p key={a.id}><strong>{a.titolo}</strong> {a.descrizione} <span className="tabella__meta">{a.fonte}, {dataBreve(a.raccolto.slice(0, 10))}{a.informativa_inviata ? `, informativa ${dataBreve(a.informativa_inviata)}` : ', informativa da mandare'}</span>
            <Scrive><button type="button" className="btn btn--piccolo btn--testo" onClick={() => togliDato(a)}>Togli</button></Scrive></p>)}
          <Scrive><FontiEsterne d={d} fatto={s.ricarica} /></Scrive>
        </section>
        <Scrive><p><button type="button" className="btn btn--pericolo btn--piccolo" onClick={togli}>Cancella il donatore</button></p></Scrive>
      </>)}
    </Stati>);
}

function Importa({ chiudi, fatto }) {
  const { org } = useOrg();
  const [csv, setCsv] = useState(''), [prova, setProva] = useState(null), [errore, setErrore] = useState('');
  const leggi = async f => { setErrore(''); const t = await f.text(); setCsv(t); try { setProva(await api(`/org/${org.slug}/donatori/importa`, { metodo: 'POST', dati: { csv: t, prova: true } })); } catch (e) { setErrore(e.message); } };
  const importa = async () => { try { await api(`/org/${org.slug}/donatori/importa`, { metodo: 'POST', dati: { csv } }); fatto(); } catch (e) { setErrore(e.message); } };
  return (
    <div className="modulo">
      <p>Un file CSV (da Excel: «Salva con nome», CSV). Colonne riconosciute: nome, cognome, ragione sociale, codice fiscale, email, telefono, indirizzo, consenso email.</p>
      <input type="file" accept=".csv,text/csv" onChange={e => e.target.files[0] && leggi(e.target.files[0])} />
      <Errore testo={errore} />
      {prova && <>
        <p><strong>{prova.da_importare}</strong> donatori da importare.</p>
        {prova.doppioni.length > 0 && <><p>Già presenti, saltati:</p><ul className="errori">{prova.doppioni.map(x => <li key={x}>{x}</li>)}</ul></>}
        {prova.errori.length > 0 && <><p>Righe con errori, saltate:</p><ul className="errori">{prova.errori.map(x => <li key={x}>{x}</li>)}</ul></>}
      </>}
      <div className="modulo__azioni"><button type="button" className="btn btn--primario" disabled={!prova?.da_importare} onClick={importa}>Importa</button><button type="button" className="btn" onClick={chiudi}>Annulla</button></div>
    </div>);
}

export default function Donatori() {
  const { org } = useOrg();
  const { parametri } = usePercorso();
  const l = useDati(`/org/${org.slug}/donatori`);
  const [cerca, setCerca] = useState(''), [nuovo, setNuovo] = useState(false), [importa, setImporta] = useState(false);
  const aperto = parametri.get('d');
  const chiudi = () => { impostaParametro('d', ''); l.ricarica(); };
  const filtro = d => !cerca || `${nome(d)} ${d.email || ''} ${d.codice_fiscale || ''}`.toLowerCase().includes(cerca.toLowerCase());
  return (
    <>
      <Testata titolo="Donatori" sotto="Persone e aziende che hanno donato o potrebbero farlo. Il codice fiscale serve per ricevute e AdE."
        azioni={<Scrive><button type="button" className="btn" onClick={() => setImporta(true)}>Importa da Excel</button><button type="button" className="btn btn--primario" onClick={() => setNuovo(true)}>Nuovo donatore</button></Scrive>} />
      <Stati stato={l} vuoto={<p>Nessun donatore. Aggiungine uno o importali da un file Excel.</p>}>
        {lista => (<>
          <input className="cerca" type="search" placeholder="Cerca per nome, email o codice fiscale" value={cerca} onChange={e => setCerca(e.target.value)} aria-label="Cerca" />
          <table className="tabella">
            <thead><tr><th>Donatore</th><th className="num">Donato</th><th>Ultimo dono</th><th>Privacy</th></tr></thead>
            <tbody>{lista.filter(filtro).map(d => (
              <tr key={d.id}><td><button type="button" className="collegamento" onClick={() => impostaParametro('d', d.id)}>{nome(d)}</button>
                <span className="tabella__meta">{[d.email, d.persona_rubrica_id && 'in rubrica', !d.codice_fiscale && 'senza codice fiscale'].filter(Boolean).join(' · ')}</span></td>
                <td className="num">{euro(d.totale_cent)}<span className="tabella__meta">{d.doni} doni</span></td><td>{d.ultimo ? dataBreve(d.ultimo) : '—'}</td>
                <td>{d.opposto_marketing ? <span className="tag tag--urgente">Opposto</span> : d.consenso_email ? <span className="tag tag--fatto">Consenso email</span> : <span className="tag">Solo ricevute</span>}</td></tr>))}</tbody>
          </table></>)}
      </Stati>
      <Finestra aperta={nuovo} chiudi={() => setNuovo(false)} titolo="Nuovo donatore"><Anagrafica chiudi={() => setNuovo(false)} salvato={id => { setNuovo(false); l.ricarica(); impostaParametro('d', id); }} /></Finestra>
      <Finestra aperta={importa} chiudi={() => setImporta(false)} titolo="Importa donatori"><Importa chiudi={() => setImporta(false)} fatto={() => { setImporta(false); l.ricarica(); }} /></Finestra>
      <Finestra aperta={!!aperto} chiudi={chiudi} titolo="Scheda del donatore" larga>{aperto && <Scheda did={aperto} chiudi={chiudi} />}</Finestra>
    </>);
}
