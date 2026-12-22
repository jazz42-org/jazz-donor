// 5 per mille: incassi, spese per voce del Mod. A, relazione, scadenze (DD 257 del 2026-10-15).
import { useState } from 'react';
import { api } from '../api.js';
import { Link } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, Finestra, useModulo, Errore, Invia, Etichetta, dataBreve, euro, oggiISO } from '../ui.jsx';

function Incasso({ iid, chiudi }) {
  const { org } = useOrg();
  const d = useDati(`/org/${org.slug}/cinque-mille/${iid}`);
  const m = useModulo({ voce: '1', data: oggiISO() }, async v => { await api(`/org/${org.slug}/cinque-mille/${iid}/spese`, { metodo: 'POST', dati: v }); m.setV({ voce: v.voce, data: v.data }); d.ricarica(); });
  const [rel, setRel] = useState(null);
  const salvaRel = async () => { await api(`/org/${org.slug}/cinque-mille/${iid}`, { metodo: 'PUT', dati: { relazione: rel } }); setRel(null); d.ricarica(); };
  const togli = async s => { await api(`/org/${org.slug}/cinque-mille/${iid}/spese/${s.id}`, { metodo: 'DELETE' }); d.ricarica(); };
  return (
    <Stati stato={d} vuoto={null}>
      {x => (<div className="modulo">
        <p className="conta">Incassati {euro(x.importo_cent)} il {dataBreve(x.data_incasso)} · imputati {euro(x.totale)} · da imputare {euro(x.da_imputare)}</p>
        {x.problemi.map(p => <p key={p} className="nastro" role="alert">{p}</p>)}
        <table className="tabella"><thead><tr><th>Voce</th><th className="num">Importo</th></tr></thead>
          <tbody>{Object.entries(x.voci).map(([k, n]) => <tr key={k}><td>{k}. {n}</td><td className="num">{euro(x.per_voce[k])}</td></tr>)}</tbody></table>
        <Scrive><form className="vassoio" onSubmit={m.manda}>
          <Campo etichetta="Voce"><select {...m.campo('voce')}>{Object.entries(x.voci).map(([k, n]) => <option key={k} value={k}>{k}. {n}</option>)}</select></Campo>
          <Campo etichetta="Pagata il"><input {...m.campo('data', { type: 'date', required: true })} /></Campo>
          <Campo etichetta="Importo (€)"><input {...m.campo('importo', { inputMode: 'decimal', required: true, size: 8 })} /></Campo>
          <Campo etichetta="Descrizione del giustificativo"><input {...m.campo('descrizione', { required: true, maxLength: 300 })} /></Campo>
          <Invia attesa={m.attesa}>Aggiungi</Invia><Errore testo={m.errore} />
        </form></Scrive>
        {x.spese.map(s => <p key={s.id} className="tabella__meta">{s.voce} · {dataBreve(s.data)} · {euro(s.importo_cent)} · {s.descrizione} <Scrive><button type="button" className="btn btn--piccolo btn--testo" onClick={() => togli(s)}>Togli</button></Scrive></p>)}
        <h3>Relazione illustrativa</h3>
        {rel == null ? <><p className="stampa__testo">{x.relazione || 'Non ancora scritta.'}</p><Scrive><button type="button" className="btn btn--piccolo" onClick={() => setRel(x.relazione || '')}>Scrivi</button></Scrive></>
          : <><textarea rows={8} value={rel} onChange={e => setRel(e.target.value)} maxLength={20000} /><div className="modulo__azioni"><button type="button" className="btn btn--primario" onClick={salvaRel}>Salva</button><button type="button" className="btn" onClick={() => setRel(null)}>Annulla</button></div></>}
        <h3>Scadenze</h3>
        {x.scadenze.map(s => <p key={s.chiave}><Etichetta data={s.data} /> {s.cosa}</p>)}
        {x.sopra_soglia && <p className="tabella__meta">Da 20.000 € in su il rendiconto si invia a mano sulla piattaforma del Ministero (SPID o CIE) e si pubblica sul sito dell'ente.</p>}
        <div className="modulo__azioni"><Link a={`/stampa/cinque-mille/${iid}`} className="btn btn--primario">Mod. A da stampare</Link><button type="button" className="btn" onClick={chiudi}>Chiudi</button></div>
      </div>)}
    </Stati>);
}

export default function CinqueMille() {
  const { org } = useOrg();
  const l = useDati(`/org/${org.slug}/cinque-mille`);
  const [nuovo, setNuovo] = useState(false), [aperto, setAperto] = useState(null);
  const m = useModulo({ anno_finanziario: +oggiISO().slice(0, 4) - 2, data_incasso: oggiISO() }, async v => { await api(`/org/${org.slug}/cinque-mille`, { metodo: 'POST', dati: v }); setNuovo(false); l.ricarica(); });
  return (
    <>
      <Testata titolo="5 per mille" sotto="Per ogni contributo incassato: spese per voce del Mod. A, relazione e scadenze. Vale per gli ETS pagati dal Ministero del Lavoro; le ASD hanno un modello diverso."
        azioni={<Scrive><button type="button" className="btn btn--primario" onClick={() => setNuovo(true)}>Nuovo incasso</button></Scrive>} />
      <Stati stato={l} vuoto={<p>Nessun contributo registrato.</p>}>
        {lista => (
          <table className="tabella"><thead><tr><th>Anno finanziario</th><th>Incassato il</th><th className="num">Importo</th><th className="num">Imputato</th></tr></thead>
            <tbody>{lista.map(i => <tr key={i.id}><td><button type="button" className="collegamento" onClick={() => setAperto(i.id)}>{i.anno_finanziario}</button></td><td>{dataBreve(i.data_incasso)}</td>
              <td className="num">{euro(i.importo_cent)}</td><td className="num">{euro(i.speso_cent)}</td></tr>)}</tbody></table>)}
      </Stati>
      <p className="tabella__meta">Fonte: <a href="https://lavoro.gov.it/documenti-e-norme/normativa/DD-257-del-15102026" target="_blank" rel="noreferrer">DD 257 del 2026-10-15</a> e <a href="https://www.lavoro.gov.it/temi-e-priorita-terzo-settore-e-responsabilita-sociale-delle-imprese-focus/cinque-mille/modello-rendiconto-5x1000-v2-Mod-a.pdf" target="_blank" rel="noreferrer">Mod. A</a>.</p>
      <Finestra aperta={nuovo} chiudi={() => setNuovo(false)} titolo="Nuovo incasso del 5 per mille">
        <form className="modulo" onSubmit={m.manda}>
          <Campo etichetta="Anno finanziario"><input {...m.campo('anno_finanziario', { type: 'number', required: true })} /></Campo>
          <Campo etichetta="Importo incassato (€)"><input {...m.campo('importo', { inputMode: 'decimal', required: true })} /></Campo>
          <Campo etichetta="Data dell'incasso" aiuto="Da qui partono i 12 mesi per il rendiconto."><input {...m.campo('data_incasso', { type: 'date', required: true })} /></Campo>
          <Errore testo={m.errore} /><div className="modulo__azioni"><Invia attesa={m.attesa}>Registra</Invia><button type="button" className="btn" onClick={() => setNuovo(false)}>Annulla</button></div>
        </form>
      </Finestra>
      <Finestra aperta={!!aperto} chiudi={() => { setAperto(null); l.ricarica(); }} titolo="Rendiconto del 5 per mille" larga>{aperto && <Incasso iid={aperto} chiudi={() => { setAperto(null); l.ricarica(); }} />}</Finestra>
    </>);
}
