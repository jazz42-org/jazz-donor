// Scadenze calcolate dal server (logica/scadenze.js), ognuna con la sua fonte.
import { api } from '../api.js';
import { useOrg, useDati, Stati, Testata, Etichetta, Scrive } from '../ui.jsx';

export default function Scadenze() {
  const { org } = useOrg();
  const s = useDati(`/org/${org.slug}/scadenze`);
  const fatta = async chiave => { await api(`/org/${org.slug}/scadenze/fatta`, { metodo: 'POST', dati: { chiave } }); s.ricarica(); };
  return (
    <>
      <Testata titolo="Scadenze" sotto="Comunicazione all'AdE, 5 per mille, ringraziamenti e informative. Segna «Fatta» quando hai finito." />
      <Stati stato={s} vuoto={<p>Nessuna scadenza aperta.</p>}>
        {lista => (
          <table className="tabella">
            <thead><tr><th>Quando</th><th>Cosa</th><th><span className="visually-hidden">Azioni</span></th></tr></thead>
            <tbody>{lista.map(x => (
              <tr key={x.chiave}><td><Etichetta data={x.data} /></td>
                <td>{x.cosa}<span className="tabella__meta">{x.fonte ? <a href={x.fonte} target="_blank" rel="noreferrer">Fonte</a> : 'Regola interna di JazzDonor'}</span></td>
                <td className="azioni"><Scrive><button type="button" className="btn btn--piccolo" onClick={() => fatta(x.chiave)}>Fatta</button></Scrive></td></tr>))}</tbody>
          </table>)}
      </Stati>
    </>);
}
