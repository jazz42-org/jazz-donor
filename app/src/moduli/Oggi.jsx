// Chi contattare oggi: donor intelligence sui soli dati dell'ente (recenza, frequenza, valore), spiegata a parole.
import { useState } from 'react';
import { api } from '../api.js';
import { Link } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, Finestra, useModulo, Errore, Invia, dataBreve, euro, oggiISO } from '../ui.jsx';

const TAG = { a_rischio: 'tag--urgente', nuovo: 'tag--fatto', fedele: 'tag--fatto', attivo: '', dormiente: '' };

function Esito({ p, fatto }) {
  const { org } = useOrg();
  const m = useModulo({ data: oggiISO(), canale: 'telefono', esito: 'parlato' }, async v => { await api(`/org/${org.slug}/contatti`, { metodo: 'POST', dati: { ...v, donatore_id: p.donatore_id } }); fatto(); });
  return (
    <form className="modulo" onSubmit={m.manda}>
      <p className="tabella__meta">{p.perche}</p>
      <div className="griglia-campi">
        <Campo etichetta="Canale"><select {...m.campo('canale')}>{['telefono', 'email', 'di persona', 'altro'].map(x => <option key={x}>{x}</option>)}</select></Campo>
        <Campo etichetta="Esito"><select {...m.campo('esito')}>{['parlato', 'non risponde', 'promessa', 'richiamare', 'no grazie'].map(x => <option key={x}>{x}</option>)}</select></Campo>
        {m.v.esito === 'promessa' && <Campo etichetta="Promessa (€)"><input {...m.campo('impegno', { inputMode: 'decimal' })} /></Campo>}
      </div>
      {m.v.esito === 'no grazie' && <label className="scelta"><input {...m.spunta('opposizione')} />Non vuole più essere contattato</label>}
      <Campo etichetta="Nota"><input {...m.campo('nota', { maxLength: 1000 })} /></Campo>
      <Errore testo={m.errore} /><div className="modulo__azioni"><Invia attesa={m.attesa}>Segna il contatto</Invia></div>
    </form>);
}

export default function Oggi() {
  const { org } = useOrg();
  const s = useDati(`/org/${org.slug}/intelligence`);
  const [chi, setChi] = useState(null);
  return (
    <>
      <Testata titolo="Chi contattare oggi" sotto="Prima chi ha donato l'anno scorso e quest'anno non ancora, poi i nuovi e i fedeli. Solo dati dell'ente; chi si è opposto non compare." />
      <Stati stato={s} vuoto={null}>
        {d => (<>
          <p className="conta">{Object.entries(d.conta).filter(([, n]) => n).map(([k, n]) => `${n} ${d.segmenti[k].split(':')[0].toLowerCase()}`).join(' · ') || 'Nessun donatore con donazioni.'}{d.esclusi ? ` · ${d.esclusi} esclusi perché opposti` : ''}</p>
          {d.oggi.length ? <table className="tabella">
            <thead><tr><th>Donatore</th><th>Perché</th><th className="num">Da chiedere</th><th>Contatto</th><th><span className="visually-hidden">Azioni</span></th></tr></thead>
            <tbody>{d.oggi.map(p => (
              <tr key={p.donatore_id}><td><Link a={`/donatori?d=${p.donatore_id}`}>{p.chi}</Link><span className="tabella__meta">ultimo dono {dataBreve(p.ultimo)}, {p.doni} in tutto</span></td>
                <td><span className={'tag ' + TAG[p.segmento]}>{d.segmenti[p.segmento].split(':')[0]}</span><span className="tabella__meta">RFM {p.rfm}</span></td>
                <td className="num">{euro(p.suggerito_cent)}<span className="tabella__meta">media degli ultimi doni</span></td>
                <td>{p.telefono || p.email || '—'}</td>
                <td className="azioni"><Scrive><button type="button" className="btn btn--piccolo" onClick={() => setChi(p)}>Fatto</button></Scrive></td></tr>))}</tbody>
          </table> : <div className="vuoto"><p>Nessuno da contattare oggi.</p></div>}
          <details className="sezione"><summary>Come si calcola</summary>
            <p className="tabella__meta">R (recenza): 5 se l'ultimo dono è entro 90 giorni, 4 entro 180, 3 entro un anno, 2 entro due, poi 1. F (frequenza): doni negli ultimi 24 mesi, 5 da 6 in su. M (valore): totale negli ultimi 24 mesi, 5 da 1.000 € in su, 4 da 500, 3 da 200, 2 da 50. Chi è stato contattato negli ultimi 30 giorni non compare.</p></details>
        </>)}
      </Stati>
      <Finestra aperta={!!chi} chiudi={() => setChi(null)} titolo={`Contatto con ${chi?.chi || ''}`}>{chi && <Esito p={chi} fatto={() => { setChi(null); s.ricarica(); }} />}</Finestra>
    </>);
}
