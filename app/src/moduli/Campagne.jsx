// Campagne e raccolte pubbliche: obiettivo, raccolto, spese; prospetto da mettere nel bilancio (art. 87 c.6 CTS).
import { useState } from 'react';
import { api } from '../api.js';
import { Link } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, Finestra, useModulo, Errore, Invia, dataBreve, euro, euroCampo, oggiISO } from '../ui.jsx';

function ModuloCampagna({ c, fatto, annulla }) {
  const { org } = useOrg();
  const m = useModulo({ ...c, obiettivo: c?.obiettivo_cent ? euroCampo(c.obiettivo_cent) : '' }, async v => { await api(`/org/${org.slug}/campagne${c?.id ? '/' + c.id : ''}`, { metodo: c?.id ? 'PUT' : 'POST', dati: v }); fatto(); });
  return (
    <form className="modulo" onSubmit={m.manda}>
      <Campo etichetta="Nome"><input {...m.campo('nome', { required: true, maxLength: 200 })} /></Campo>
      <div className="griglia-campi">
        <Campo etichetta="Obiettivo (€)"><input {...m.campo('obiettivo', { inputMode: 'decimal' })} /></Campo>
        <Campo etichetta="Dal"><input {...m.campo('dal', { type: 'date' })} /></Campo>
        <Campo etichetta="Al"><input {...m.campo('al', { type: 'date' })} /></Campo>
      </div>
      <label className="scelta"><input {...m.spunta('pubblica')} /><span>Raccolta pubblica occasionale<span className="tabella__meta">Cene, banchetti, eventi: entrate e spese vanno in un rendiconto a parte nel bilancio (art. 87 c.6 CTS).</span></span></label>
      <Campo etichetta="Descrizione"><textarea {...m.campo('descrizione', { rows: 3, maxLength: 2000 })} /></Campo>
      <Errore testo={m.errore} /><div className="modulo__azioni"><Invia attesa={m.attesa}>Salva</Invia><button type="button" className="btn" onClick={annulla}>Annulla</button></div>
    </form>);
}

function Dettaglio({ c, chiudi }) {
  const { org } = useOrg();
  const d = useDati(`/org/${org.slug}/campagne/${c.id}`);
  const m = useModulo({ data: oggiISO() }, async v => { await api(`/org/${org.slug}/campagne/${c.id}/spese`, { metodo: 'POST', dati: v }); m.setV({ data: oggiISO() }); d.ricarica(); });
  const togli = async s => { await api(`/org/${org.slug}/campagne/${c.id}/spese/${s.id}`, { metodo: 'DELETE' }); d.ricarica(); };
  return (
    <Stati stato={d} vuoto={null}>
      {x => (<div className="modulo">
        <p className="conta">Entrate {euro(x.entrate_cent)} · spese {euro(x.spese_cent)} · saldo {euro(x.saldo_cent)}</p>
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
              <tr key={c.id}><td><button type="button" className="collegamento" onClick={() => setAperta(c)}>{c.nome}</button>{c.pubblica ? <span className="tabella__meta">Raccolta pubblica</span> : ''}</td>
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
