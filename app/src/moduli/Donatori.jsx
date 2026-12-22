// Donatori: elenco, scheda con privacy, donazioni, contatti e dati da fonti esterne; importazione da Excel.
import { useState } from 'react';
import { api } from '../api.js';
import { usePercorso, impostaParametro, Link } from '../router.jsx';
import { Logo as Canale } from '../Loghi.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, Finestra, useModulo, Errore, Invia, dataBreve, euro, oggiISO, useIo } from '../ui.jsx';
import { NuovaDonazione, METODI } from './Donazioni.jsx';
import { foglioInTesto } from '../../../logica/foglio.js';
import { Promemoria } from './Oggi.jsx';

export const nome = d => (d.tipo === 'azienda' ? d.ragione_sociale : `${d.cognome || ''} ${d.nome || ''}`.trim()) || d.email || 'Senza nome';
const FONTE = { donazione: 'Ha donato', evento: 'Evento', modulo: 'Modulo', rubrica: 'Rubrica di JazzAsso', importazione: 'Importazione', ricerca: 'Ricerca su fonti aperte', altro: 'Altro' };
export const LINGUE = { it: 'Italiano', en: 'Inglese', fr: 'Francese', de: 'Tedesco', es: 'Spagnolo', pt: 'Portoghese' };

// Un campo personalizzato nel modulo del donatore: il valore sta in v.extra[chiave].
function CampoExtra({ c, m }) {
  const val = m.v.extra?.[c.chiave], cambia = x => m.cambia('extra', { ...m.v.extra, [c.chiave]: x });
  if (c.tipo === 'spunta') return <label className="scelta"><input type="checkbox" checked={!!val} onChange={e => cambia(e.target.checked)} /><span>{c.nome}</span></label>;
  const input = c.tipo === 'scelta'
    ? <select value={val ?? ''} onChange={e => cambia(e.target.value)}><option value="">—</option>{JSON.parse(c.opzioni).map(o => <option key={o}>{o}</option>)}</select>
    : <input type={c.tipo === 'data' ? 'date' : 'text'} inputMode={c.tipo === 'numero' ? 'decimal' : undefined} value={val ?? ''} onChange={e => cambia(e.target.value)} maxLength={1000} />;
  return <Campo etichetta={c.nome}>{input}</Campo>;
}

function Anagrafica({ d, chiudi, salvato }) {
  const { org } = useOrg();
  const campi = useDati(`/org/${org.slug}/campi`).dati?.campi || [];
  const [doppi, setDoppi] = useState(null);
  const m = useModulo({ tipo: 'persona', fonte_dato: 'donazione', lingua: 'it', extra: {}, ...d }, async v => {
    // Prima di creare una scheda nuova: c'è già? Se sì, si mostra e si chiede.
    if (!d?.id && !doppi) { const s = await api(`/org/${org.slug}/donatori/doppioni`, { metodo: 'POST', dati: v }); if (s.length) return setDoppi(s); }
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
        <Campo etichetta="Cellulare"><input {...m.campo('telefono', { type: 'tel', maxLength: 40, disabled: daRubrica })} /></Campo>
        {!az && <Campo etichetta="Telefono di casa"><input {...m.campo('telefono_casa', { type: 'tel', maxLength: 40 })} /></Campo>}
        {!az && <Campo etichetta="Data di nascita" aiuto={d?.eta != null ? `${d.eta} anni` : ''}><input {...m.campo('data_nascita', { type: 'date' })} /></Campo>}
        <Campo etichetta="Lingua delle comunicazioni"><select {...m.campo('lingua')}>{Object.entries(LINGUE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
        <Campo etichetta="Da dove viene il dato"><select {...m.campo('fonte_dato')}>{Object.entries(FONTE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
      </div>
      <Campo etichetta={az ? 'Indirizzo della sede' : 'Indirizzo di casa'}><input {...m.campo('indirizzo', { maxLength: 300 })} /></Campo>
      <div className="griglia-campi">
        <Campo etichetta="Città"><input {...m.campo('citta', { maxLength: 100 })} /></Campo>
        <Campo etichetta="Nazione"><input {...m.campo('nazione', { maxLength: 60, placeholder: 'Italia' })} /></Campo>
      </div>
      <Campo etichetta="Perché dona" aiuto="Cosa lo lega all'ente: una persona cara, un progetto, un ricordo. Aiuta a scrivergli nel modo giusto."><textarea {...m.campo('motivazione', { rows: 2, maxLength: 2000 })} /></Campo>
      {campi.some(c => !c.privacy) && <div className="griglia-campi">{campi.filter(c => !c.privacy).map(c => <CampoExtra key={c.id} c={c} m={m} />)}</div>}
      <fieldset className="scelte"><legend className="campo__etichetta">Privacy</legend>
        {campi.filter(c => c.privacy).map(c => <CampoExtra key={c.id} c={c} m={m} />)}
        <Campo etichetta="Informativa data il"><input {...m.campo('informativa', { type: 'date' })} /></Campo>
        <label className="scelta"><input {...m.spunta('consenso_email')} /><span>Consenso a ricevere appelli e newsletter via email</span></label>
        <label className="scelta"><input {...m.spunta('opposto_marketing')} /><span>Si è opposto alle comunicazioni<span className="tabella__meta">Esce da appelli, newsletter, punteggi e liste di contatto. Ricevute sì.</span></span></label>
        <label className="scelta"><input {...m.spunta('opposto_ade')} /><span>Si è opposto all'invio delle donazioni all'AdE<span className="tabella__meta">Le sue donazioni non entrano nel file della dichiarazione precompilata.</span></span></label>
      </fieldset>
      <Campo etichetta="Note"><textarea {...m.campo('note', { rows: 2, maxLength: 2000 })} /></Campo>
      {doppi && <div className="avviso" role="alert"><p><strong>Forse c'è già.</strong> Apri la scheda esistente invece di crearne un doppione.</p>
        <ul className="elenco-semplice">{doppi.map(x => <li key={x.id}><button type="button" className="collegamento" onClick={() => { chiudi?.(); impostaParametro('d', x.id); }}>{x.nome}</button> <span className="tabella__meta">{x.perche.join(', ')}{x.email ? ` · ${x.email}` : ''}</span></li>)}</ul></div>}
      <Errore testo={m.errore} />
      <div className="modulo__azioni"><Invia attesa={m.attesa}>{doppi ? 'È un\'altra persona: crea' : 'Salva'}</Invia><button type="button" className="btn" onClick={chiudi}>Chiudi</button></div>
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
    {ris && (ris.length ? <ul className="elenco-semplice">{ris.map((r, i) => <li key={i}><strong>{r.titolo}</strong> {r.descrizione} {/^https?:\/\//.test(r.url || '') && <a href={r.url} target="_blank" rel="noreferrer">fonte</a>}{' '}
      <button type="button" className="btn btn--piccolo" onClick={() => salva(r)}>È lui o lei: salva</button></li>)}</ul> : <p className="tabella__meta">Nessun risultato.</p>)}
    <p className="tabella__meta">Salva solo ciò che serve. Per ogni dato salvato va mandata l'informativa entro un mese: la trovi nelle Scadenze.</p>
  </>);
}

function AggiungiACampagna({ d, fatto }) {
  const { org } = useOrg();
  const c = useDati(`/org/${org.slug}/campagne`);
  const libere = (c.dati || []).filter(x => !d.campagne.some(y => y.id === x.id));
  const [scelta, setScelta] = useState(''), [errore, setErrore] = useState('');
  if (!libere.length) return null;
  const aggiungi = async e => { e.preventDefault(); setErrore(''); try { await api(`/org/${org.slug}/campagne/${scelta}/donatori`, { metodo: 'POST', dati: { donatori: [d.id] } }); setScelta(''); fatto(); } catch (x) { setErrore(x.message); } };
  return (
    <form className="vassoio" onSubmit={aggiungi}>
      <Campo etichetta="Collega a una campagna"><select value={scelta} onChange={e => setScelta(e.target.value)} required><option value="">Scegli…</option>{libere.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></Campo>
      <button className="btn btn--piccolo">Collega</button><Errore testo={errore} />
    </form>);
}

// Possibili doppioni di questa scheda: si uniscono qui, con donazioni, ricevute, contatti e campagne.
function Doppioni({ d, fatto }) {
  const { org } = useOrg();
  const l = useDati(`/org/${org.slug}/donatori/${d.id}/doppioni`, [d]);
  if (!l.dati?.length) return null;
  const unisci = async x => {
    if (!confirm(`Unire «${x.nome}» in questa scheda? Donazioni, ricevute, contatti e campagne passano qui; i campi vuoti si riempiono; l'altra scheda sparisce. Non si può annullare.`)) return;
    try { await api(`/org/${org.slug}/donatori/${d.id}/unisci`, { metodo: 'POST', dati: { altro_id: x.id } }); fatto(); } catch (e) { alert(e.message); }
  };
  return (
    <section className="sezione avviso"><h2>Possibili doppioni</h2>
      <ul className="elenco-semplice">{l.dati.map(x => <li key={x.id}><button type="button" className="collegamento" onClick={() => impostaParametro('d', x.id)}>{x.nome}</button> <span className="tabella__meta">{x.perche.join(', ')}</span>
        <Scrive><button type="button" className="btn btn--piccolo" onClick={() => unisci(x)}>Unisci qui</button></Scrive></li>)}</ul>
    </section>);
}

// L'agenda di questo donatore: quando ricontattarlo e perché.
function Agenda({ d }) {
  const { org } = useOrg();
  const l = useDati(`/org/${org.slug}/promemoria?donatore=${d.id}`, [d]);
  const [nuovo, setNuovo] = useState(null);
  const aperti = (l.dati || []).filter(p => !p.fatto);
  return (
    <section className="sezione"><div className="sezione__testa"><h2>Agenda</h2>{!d.opposto_marketing && <Scrive><button type="button" className="btn btn--piccolo" onClick={() => setNuovo({})}>Metti in agenda</button></Scrive>}</div>
      {nuovo && <Promemoria p={nuovo} donatoreId={d.id} fatto={() => { setNuovo(null); l.ricarica(); }} annulla={() => setNuovo(null)} />}
      {aperti.length ? <ul className="elenco-semplice">{aperti.map(p => <li key={p.id}><strong>{dataBreve(p.quando)}{p.ora ? ` alle ${p.ora}` : ''}</strong> {p.nota || ''}
        {p.circa_cent ? <span className="tabella__meta">circa {euro(p.circa_cent)}</span> : null}
        <Scrive><button type="button" className="btn btn--piccolo btn--testo" onClick={() => setNuovo(p)}>Modifica</button></Scrive></li>)}</ul>
        : <p className="tabella__meta">{d.opposto_marketing ? 'Si è opposto alle comunicazioni: non si mette in agenda.' : 'Niente in agenda.'}</p>}
    </section>);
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
        <section className="sezione"><h2>Campagne</h2>
          {d.campagne.length ? <p>{d.campagne.map(c => <span key={c.id} className="tag">{c.nome}{c.stato_nome ? ` · ${c.stato_nome}` : ''}{c.ha_donato ? ' · ha donato' : ''}</span>)}</p> : <p className="tabella__meta">Non è collegato a nessuna campagna.</p>}
          <Scrive><AggiungiACampagna d={d} fatto={s.ricarica} /></Scrive>
        </section>
        <Doppioni d={d} fatto={s.ricarica} />
        <Agenda d={d} />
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
        <section className="sezione"><h2>Email e messaggi</h2>
          {d.conversazioni.map(c => <p key={c.filo}><Canale di={c.fonte} /> <Link a={`/inbox?filo=${encodeURIComponent(c.filo)}`}>{c.oggetto || 'Conversazione'}</Link> <span className="tabella__meta">{dataBreve(c.data.slice(0, 10))}, {c.n} messaggi{c.da_leggere ? `, ${c.da_leggere} da leggere` : ''}</span></p>)}
          {d.email_inviate.map(e => <p key={e.id} className="tabella__meta">{dataBreve(e.quando.slice(0, 10))}, mandata da JazzDonor: {e.oggetto} ({e.stato})</p>)}
          {!d.conversazioni.length && !d.email_inviate.length && <p className="tabella__meta">Nessuna email o messaggio.</p>}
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
  const [csv, setCsv] = useState(''), [prova, setProva] = useState(null), [errore, setErrore] = useState(''), [incolla, setIncolla] = useState('');
  const prova_ = async t => { setErrore(''); setCsv(t); try { setProva(await api(`/org/${org.slug}/donatori/importa`, { metodo: 'POST', dati: { csv: t, prova: true } })); } catch (e) { setProva(null); setErrore(e.message); } };
  // Excel e LibreOffice si leggono qui nel browser (logica/foglio.js); CSV e testo così come sono.
  const leggi = async f => {
    const est = f.name.split('.').pop().toLowerCase();
    try { await prova_(['xlsx', 'ods'].includes(est) ? await foglioInTesto(await f.arrayBuffer(), est) : await f.text()); } catch (e) { setErrore(e.message); }
  };
  const importa = async () => { try { await api(`/org/${org.slug}/donatori/importa`, { metodo: 'POST', dati: { csv } }); fatto(); } catch (e) { setErrore(e.message); } };
  return (
    <div className="modulo">
      <p>Un file Excel (.xlsx), LibreOffice (.ods) o CSV: si legge il primo foglio, la prima riga dà i nomi delle colonne.</p>
      <p className="tabella__meta">Colonne riconosciute: nome, cognome, ragione sociale, codice fiscale, email, cellulare, telefono casa, data di nascita, indirizzo, città, nazione, lingua, perché dona, consenso email. I vecchi .xls vanno prima salvati come .xlsx.</p>
      <input type="file" accept=".xlsx,.ods,.csv,.txt,text/csv" onChange={e => e.target.files[0] && leggi(e.target.files[0])} />
      <Campo etichetta="Oppure incolla da Google Sheets o Excel" aiuto="Seleziona le celle con la riga dei titoli, copia e incolla qui.">
        <textarea rows={4} value={incolla} onChange={e => setIncolla(e.target.value)} onBlur={() => incolla.trim() && prova_(incolla)} /></Campo>
      <Errore testo={errore} />
      {prova && <>
        <p><strong>{prova.da_importare}</strong> donatori da importare.</p>
        {prova.doppioni.length > 0 && <><p>Già presenti, saltati:</p><ul className="errori">{prova.doppioni.map(x => <li key={x}>{x}</li>)}</ul></>}
        {prova.errori.length > 0 && <><p>Righe con errori, saltate:</p><ul className="errori">{prova.errori.map(x => <li key={x}>{x}</li>)}</ul></>}
      </>}
      <div className="modulo__azioni"><button type="button" className="btn btn--primario" disabled={!prova?.da_importare} onClick={importa}>Importa</button><button type="button" className="btn" onClick={chiudi}>Annulla</button></div>
    </div>);
}

// Campi personalizzati (stile Notion): l'ente aggiunge le sue proprietà, anche nuove voci di privacy.
function Campi({ chiudi }) {
  const { org } = useOrg();
  const l = useDati(`/org/${org.slug}/campi`);
  const m = useModulo({ tipo: 'testo', opzioni: '' }, async v => {
    await api(`/org/${org.slug}/campi`, { metodo: 'POST', dati: { ...v, opzioni: v.opzioni.split(',') } });
    m.setV({ tipo: 'testo', opzioni: '' }); l.ricarica();
  });
  const togli = async c => { if (!confirm(`Togliere il campo «${c.nome}»? I valori già scritti spariscono al prossimo salvataggio di ogni donatore.`)) return; await api(`/org/${org.slug}/campi/${c.id}`, { metodo: 'DELETE' }); l.ricarica(); };
  const tipi = l.dati?.tipi || {};
  return (
    <div className="modulo">
      <p className="tabella__meta">Aggiungi le informazioni che servono al tuo ente: taglia della maglietta, come ci ha conosciuto, consenso alle foto. Compaiono nella scheda di ogni donatore.</p>
      {(l.dati?.campi || []).length > 0 && <table className="tabella"><thead><tr><th>Campo</th><th>Tipo</th><th><span className="visually-hidden">Azioni</span></th></tr></thead>
        <tbody>{l.dati.campi.map(c => <tr key={c.id}><td>{c.nome}{c.privacy ? <span className="tabella__meta">Voce di privacy</span> : ''}</td>
          <td>{tipi[c.tipo]}{c.tipo === 'scelta' && <span className="tabella__meta">{JSON.parse(c.opzioni).join(', ')}</span>}</td>
          <td className="azioni"><button type="button" className="btn btn--piccolo btn--testo" onClick={() => togli(c)}>Togli</button></td></tr>)}</tbody></table>}
      <form className="modulo foglio" onSubmit={m.manda}>
        <div className="griglia-campi">
          <Campo etichetta="Nome del campo"><input {...m.campo('nome', { required: true, maxLength: 60, placeholder: 'Consenso alle foto' })} /></Campo>
          <Campo etichetta="Tipo"><select {...m.campo('tipo')}>{Object.entries(tipi).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
        </div>
        {m.v.tipo === 'scelta' && <Campo etichetta="Voci tra cui scegliere" aiuto="Separate da virgole."><input {...m.campo('opzioni', { required: true, placeholder: 'Passaparola, Social, Evento' })} /></Campo>}
        <label className="scelta"><input {...m.spunta('privacy')} /><span>È una voce di privacy<span className="tabella__meta">Compare nel riquadro Privacy della scheda, insieme ai consensi.</span></span></label>
        <Errore testo={m.errore} />
        <div className="modulo__azioni"><Invia attesa={m.attesa}>Aggiungi il campo</Invia><button type="button" className="btn" onClick={chiudi}>Chiudi</button></div>
      </form>
    </div>);
}

export default function Donatori() {
  const { org } = useOrg();
  const { parametri } = usePercorso();
  const admin = useIo()?.ruolo === 'admin';
  const l = useDati(`/org/${org.slug}/donatori`);
  const [cerca, setCerca] = useState(''), [nuovo, setNuovo] = useState(false), [importa, setImporta] = useState(false), [campi, setCampi] = useState(false);
  const aperto = parametri.get('d');
  const chiudi = () => { impostaParametro('d', ''); l.ricarica(); };
  const filtro = d => !cerca || `${nome(d)} ${d.email || ''} ${d.codice_fiscale || ''} ${d.citta || ''} ${d.telefono || ''}`.toLowerCase().includes(cerca.toLowerCase());
  return (
    <>
      <Testata titolo="Donatori" sotto="Persone e aziende che hanno donato o potrebbero farlo. Il codice fiscale serve per ricevute e AdE."
        azioni={<Scrive>{admin && <button type="button" className="btn" onClick={() => setCampi(true)}>Campi</button>}<button type="button" className="btn" onClick={() => setImporta(true)}>Importa da Excel</button><button type="button" className="btn btn--primario" onClick={() => setNuovo(true)}>Nuovo donatore</button></Scrive>} />
      <Stati stato={l} vuoto={<p>Nessun donatore. Aggiungine uno o importali da un file Excel.</p>}>
        {lista => (<>
          <input className="cerca" type="search" placeholder="Cerca per nome, email, città, telefono o codice fiscale" value={cerca} onChange={e => setCerca(e.target.value)} aria-label="Cerca" />
          <table className="tabella">
            <thead><tr><th>Donatore</th><th className="num">Donato</th><th>Ultimo dono</th><th>Privacy</th></tr></thead>
            <tbody>{lista.filter(filtro).map(d => (
              <tr key={d.id}><td><button type="button" className="collegamento" onClick={() => impostaParametro('d', d.id)}>{nome(d)}</button>
                <span className="tabella__meta">{[d.citta, d.eta != null && `${d.eta} anni`, d.email, d.persona_rubrica_id && 'in rubrica', !d.codice_fiscale && 'senza codice fiscale'].filter(Boolean).join(' · ')}</span></td>
                <td className="num">{euro(d.totale_cent)}<span className="tabella__meta">{d.doni} doni</span></td><td>{d.ultimo ? dataBreve(d.ultimo) : '—'}</td>
                <td>{d.opposto_marketing ? <span className="tag tag--urgente">Opposto</span> : d.consenso_email ? <span className="tag tag--fatto">Consenso email</span> : <span className="tag">Solo ricevute</span>}</td></tr>))}</tbody>
          </table></>)}
      </Stati>
      <Finestra aperta={nuovo} chiudi={() => setNuovo(false)} titolo="Nuovo donatore"><Anagrafica chiudi={() => setNuovo(false)} salvato={id => { setNuovo(false); l.ricarica(); impostaParametro('d', id); }} /></Finestra>
      <Finestra aperta={campi} chiudi={() => setCampi(false)} titolo="Campi personalizzati">{campi && <Campi chiudi={() => setCampi(false)} />}</Finestra>
      <Finestra aperta={importa} chiudi={() => setImporta(false)} titolo="Importa donatori"><Importa chiudi={() => setImporta(false)} fatto={() => { setImporta(false); l.ricarica(); }} /></Finestra>
      <Finestra aperta={!!aperto} chiudi={chiudi} titolo="Scheda del donatore" larga>{aperto && <Scheda did={aperto} chiudi={chiudi} />}</Finestra>
    </>);
}
