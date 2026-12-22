// Campagne e raccolte pubbliche: obiettivo, raccolto, spese; prospetto da mettere nel bilancio (art. 87 c.6 CTS).
import { useState } from 'react';
import { api } from '../api.js';
import { Link } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, Finestra, useModulo, Errore, Invia, dataBreve, euro, euroCampo, oggiISO } from '../ui.jsx';

const TIPI = { banchetto: 'Banchetto in piazza', evento: 'Evento o cena', online: 'Raccolta online', lettera: 'Lettera o email', telefono: 'Campagna telefonica', lasciti: 'Lasciti', aziende: 'Aziende', cinque_mille: '5 per mille', altro: 'Altro' };
const durata = c => c.dal && c.al ? Math.round((new Date(c.al) - new Date(c.dal)) / 864e5) + 1 : null;

function ModuloCampagna({ c, fatto, annulla }) {
  const { org } = useOrg();
  const m = useModulo({ tipo: 'altro', ...c, obiettivo: c?.obiettivo_cent ? euroCampo(c.obiettivo_cent) : '', costo_volontari: c?.costo_volontari_cent ? euroCampo(c.costo_volontari_cent) : '' }, async v => { await api(`/org/${org.slug}/campagne${c?.id ? '/' + c.id : ''}`, { metodo: c?.id ? 'PUT' : 'POST', dati: v }); fatto(); });
  return (
    <form className="modulo" onSubmit={m.manda}>
      <div className="griglia-campi">
        <Campo etichetta="Nome"><input {...m.campo('nome', { required: true, maxLength: 200, placeholder: 'Panettoni solidali 2026' })} /></Campo>
        <Campo etichetta="Tipo"><select {...m.campo('tipo')}>{Object.entries(TIPI).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
      </div>
      <Campo etichetta="Oggetto" aiuto="Per cosa si raccoglie, in una riga."><input {...m.campo('oggetto', { maxLength: 500, placeholder: 'Un nuovo pulmino per il trasporto disabili' })} /></Campo>
      <div className="griglia-campi">
        <Campo etichetta="Obiettivo (€)"><input {...m.campo('obiettivo', { inputMode: 'decimal' })} /></Campo>
        <Campo etichetta="Dal"><input {...m.campo('dal', { type: 'date' })} /></Campo>
        <Campo etichetta="Al"><input {...m.campo('al', { type: 'date' })} /></Campo>
      </div>
      <div className="griglia-campi">
        <Campo etichetta="Luogo" aiuto="Piazze, vie, sedi: anche più di uno."><input {...m.campo('luogo', { maxLength: 300 })} /></Campo>
        <Campo etichetta="Città"><input {...m.campo('citta', { maxLength: 100 })} /></Campo>
        <Campo etichetta="Volontari"><input {...m.campo('volontari', { type: 'number', min: 0, step: 1 })} /></Campo>
        <Campo etichetta="Costo dei volontari (€)" aiuto="Stima di rimborsi, pasti, assicurazione. Le spese vere si segnano anche sotto, una per una."><input {...m.campo('costo_volontari', { inputMode: 'decimal' })} /></Campo>
      </div>
      <Campo etichetta="Partner" aiuto="Comune, aziende, altre associazioni."><input {...m.campo('partner', { maxLength: 1000 })} /></Campo>
      <Campo etichetta="Premi o prodotti offerti" aiuto="Panettoni, piante, magliette: cosa riceve chi dona."><input {...m.campo('premi', { maxLength: 2000 })} /></Campo>
      <label className="scelta"><input {...m.spunta('pagina')} /><span>Pagina web della campagna<span className="tabella__meta">Una pagina pubblica con descrizione, a che punto è la raccolta e come donare; il link va nelle email con {'{link_campagna}'}.</span></span></label>
      <label className="scelta"><input {...m.spunta('pubblica')} /><span>Raccolta pubblica occasionale<span className="tabella__meta">Cene, banchetti, eventi: entrate e spese vanno in un rendiconto a parte nel bilancio (art. 87 c.6 CTS).</span></span></label>
      <Campo etichetta="Descrizione" aiuto="Il testo per chi dona: torna utile nelle email e nella pagina della campagna."><textarea {...m.campo('descrizione', { rows: 3, maxLength: 2000 })} /></Campo>
      <Campo etichetta="Note di lavoro" aiuto="Turni, materiali, contatti, cosa è andato bene o male: solo per voi."><textarea {...m.campo('note', { rows: 5, maxLength: 10000 })} /></Campo>
      <Errore testo={m.errore} /><div className="modulo__azioni"><Invia attesa={m.attesa}>Salva</Invia><button type="button" className="btn" onClick={annulla}>Annulla</button></div>
    </form>);
}

// Persone collegate alla campagna, anche prima che donino: da contattare, aderisce, volontario.
function Collegati({ x, fatto }) {
  const { org } = useOrg();
  const tutti = useDati(`/org/${org.slug}/donatori`);
  const [cerca, setCerca] = useState(''), [scelti, setScelti] = useState([]), [errore, setErrore] = useState('');
  const chi = d => d.tipo === 'azienda' ? d.ragione_sociale : `${d.cognome || ''} ${d.nome || ''}`.trim();
  const fuori = (tutti.dati || []).filter(d => !x.collegati.some(y => y.id === d.id) && cerca.length > 1 && `${chi(d)} ${d.email || ''} ${d.citta || ''}`.toLowerCase().includes(cerca.toLowerCase())).slice(0, 30);
  const aggiungi = async () => { setErrore(''); try { await api(`/org/${org.slug}/campagne/${x.id}/donatori`, { metodo: 'POST', dati: { donatori: scelti } }); setScelti([]); setCerca(''); fatto(); } catch (e) { setErrore(e.message); } };
  const cambia = async (y, stato) => { await api(`/org/${org.slug}/campagne/${x.id}/donatori/${y.id}`, { metodo: 'PUT', dati: { stato, nota: y.nota } }); fatto(); };
  const togli = async y => { await api(`/org/${org.slug}/campagne/${x.id}/donatori/${y.id}`, { metodo: 'DELETE' }); fatto(); };
  return (
    <section className="sezione"><h2>Persone collegate</h2>
      {x.collegati.length ? <table className="tabella"><tbody>{x.collegati.map(y => <tr key={y.id}><td>{y.chi}<span className="tabella__meta">{[y.email, y.telefono].filter(Boolean).join(' · ')}</span></td>
        <td><select value={y.stato} onChange={e => cambia(y, e.target.value)} aria-label={`Stato di ${y.chi}`}>{Object.entries(x.stati).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></td>
        <td className="azioni"><Scrive><button type="button" className="btn btn--piccolo btn--testo" onClick={() => togli(y)}>Togli</button></Scrive></td></tr>)}</tbody></table>
        : <p className="tabella__meta">Nessuno. Collega chi vuoi coinvolgere: compare qui con il suo stato.</p>}
      <Scrive>
        <Campo etichetta="Aggiungi donatori"><input type="search" value={cerca} onChange={e => setCerca(e.target.value)} placeholder="Scrivi un nome, un'email o una città" /></Campo>
        {fuori.length > 0 && <ul className="elenco-semplice">{fuori.map(d => <li key={d.id}><label className="scelta"><input type="checkbox" checked={scelti.includes(d.id)} onChange={e => setScelti(e.target.checked ? [...scelti, d.id] : scelti.filter(i => i !== d.id))} /><span>{chi(d)}<span className="tabella__meta">{[d.citta, d.email].filter(Boolean).join(' · ')}</span></span></label></li>)}</ul>}
        {scelti.length > 0 && <p><button type="button" className="btn btn--primario btn--piccolo" onClick={aggiungi}>Collega {scelti.length === 1 ? '1 donatore' : `${scelti.length} donatori`}</button></p>}
        <Errore testo={errore} />
      </Scrive>
    </section>);
}

function Dettaglio({ c, chiudi }) {
  const { org } = useOrg();
  const d = useDati(`/org/${org.slug}/campagne/${c.id}`);
  const m = useModulo({ data: oggiISO() }, async v => { await api(`/org/${org.slug}/campagne/${c.id}/spese`, { metodo: 'POST', dati: v }); m.setV({ data: oggiISO() }); d.ricarica(); });
  const togli = async s => { await api(`/org/${org.slug}/campagne/${c.id}/spese/${s.id}`, { metodo: 'DELETE' }); d.ricarica(); };
  return (
    <Stati stato={d} vuoto={null}>
      {x => (<div className="modulo">
        {x.pagina ? <p className="nastro">Pagina web: <a href={`/c/${org.slug}/${x.id}`} target="_blank" rel="noreferrer">{location.origin}/c/{org.slug}/{x.id}</a></p> : null}
        <dl className="dati">
          {[['Tipo', x.tipo_nome], ['Oggetto', x.oggetto], ['Periodo', x.dal && `${dataBreve(x.dal)}${x.al ? ` – ${dataBreve(x.al)}` : ''}${durata(x) ? ` (${durata(x)} giorni)` : ''}`],
            ['Dove', [x.luogo, x.citta].filter(Boolean).join(', ')], ['Partner', x.partner], ['Volontari', x.volontari != null && `${x.volontari}${x.costo_volontari_cent ? `, costo ${euro(x.costo_volontari_cent)}` : ''}`],
            ['Premi o prodotti', x.premi]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        {x.note && <p className="note-lavoro">{x.note}</p>}
        <p className="conta">Entrate {euro(x.entrate_cent)} · spese {euro(x.spese_cent)} · saldo {euro(x.saldo_cent)}{x.costo_volontari_cent ? ` · senza il costo dei volontari (${euro(x.costo_volontari_cent)}): saldo ${euro(x.saldo_cent - x.costo_volontari_cent)}` : ''}</p>
        <Collegati x={x} fatto={d.ricarica} />
        <h2>Spese</h2>
        <Scrive><form className="vassoio" onSubmit={m.manda}>
          <Campo etichetta="Data"><input {...m.campo('data', { type: 'date', required: true })} /></Campo>
          <Campo etichetta="Spesa"><input {...m.campo('descrizione', { required: true, maxLength: 200 })} /></Campo>
          <Campo etichetta="Importo (€)"><input {...m.campo('importo', { inputMode: 'decimal', required: true, size: 8 })} /></Campo>
          <Invia attesa={m.attesa}>Aggiungi spesa</Invia><Errore testo={m.errore} />
        </form></Scrive>
        {x.spese.map(s => <p key={s.id}>{dataBreve(s.data)} · {s.descrizione} · {euro(s.importo_cent)} <Scrive><button type="button" className="btn btn--piccolo btn--testo" onClick={() => togli(s)}>Togli</button></Scrive></p>)}
        <div className="modulo__azioni"><Link a={`/stampa/raccolta/${c.id}`} className="btn btn--primario">Prospetto da stampare</Link><button type="button" className="btn" onClick={chiudi}>Chiudi</button></div>
      </div>)}
    </Stati>);
}

export default function Campagne() {
  const { org } = useOrg();
  const l = useDati(`/org/${org.slug}/campagne`);
  const [modifica, setModifica] = useState(null), [aperta, setAperta] = useState(null);
  const fine = () => { setModifica(null); l.ricarica(); };
  return (
    <>
      <Testata titolo="Campagne" sotto="Ogni donazione può appartenere a una campagna. Per le raccolte pubbliche segna anche le spese."
        azioni={<Scrive><button type="button" className="btn btn--primario" onClick={() => setModifica({})}>Nuova campagna</button></Scrive>} />
      <Stati stato={l} vuoto={<p>Nessuna campagna.</p>}>
        {lista => (
          <table className="tabella">
            <thead><tr><th>Campagna</th><th>Periodo</th><th className="num">Raccolto</th><th className="num">Obiettivo</th><th><span className="visually-hidden">Azioni</span></th></tr></thead>
            <tbody>{lista.map(c => (
              <tr key={c.id}><td><button type="button" className="collegamento" onClick={() => setAperta(c)}>{c.nome}</button><span className="tabella__meta">{[TIPI[c.tipo], c.citta, c.pubblica && 'raccolta pubblica'].filter(x => x && x !== 'Altro').join(' · ')}</span></td>
                <td>{c.dal ? dataBreve(c.dal) : ''}{c.al ? ` – ${dataBreve(c.al)}` : ''}</td>
                <td className="num">{euro(c.raccolto_cent)}<span className="tabella__meta">{c.donatori} donatori</span></td>
                <td className="num">{c.obiettivo_cent ? `${euro(c.obiettivo_cent)} (${Math.round(c.raccolto_cent * 100 / c.obiettivo_cent)}%)` : '—'}</td>
                <td className="azioni"><Scrive><button type="button" className="btn btn--piccolo" onClick={() => setModifica(c)}>Modifica</button></Scrive></td></tr>))}</tbody>
          </table>)}
      </Stati>
      <Finestra aperta={!!modifica} chiudi={() => setModifica(null)} titolo={modifica?.id ? 'Modifica campagna' : 'Nuova campagna'}>{modifica && <ModuloCampagna c={modifica} fatto={fine} annulla={() => setModifica(null)} />}</Finestra>
      <Finestra aperta={!!aperta} chiudi={() => { setAperta(null); l.ricarica(); }} titolo={aperta?.nome || ''} larga>{aperta && <Dettaglio c={aperta} chiudi={() => { setAperta(null); l.ricarica(); }} />}</Finestra>
    </>);
}
