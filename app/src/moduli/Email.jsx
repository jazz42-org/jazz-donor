// Email: appelli e newsletter solo a chi ha il consenso; anteprima di chi riceve e chi no; archivio.
import { useState } from 'react';
import { api } from '../api.js';
import { Link } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, Errore, dataBreve } from '../ui.jsx';

const STATI = { inviata: ['Inviata', 'tag--fatto'], prova: ['In prova', ''], errore: ['Errore', 'tag--urgente'] };

export default function Email() {
  const { org } = useOrg();
  const e = useDati(`/org/${org.slug}/email`);
  const donatori = useDati(`/org/${org.slug}/donatori`);
  const [tipo, setTipo] = useState('appello'), [oggetto, setOggetto] = useState(''), [testo, setTesto] = useState(''), [scelti, setScelti] = useState([]);
  const [ant, setAnt] = useState(null), [errore, setErrore] = useState(''), [esito, setEsito] = useState('');
  const modello = e.dati?.modelli[tipo];
  const anteprima = async () => { setErrore(''); try { setAnt(await api(`/org/${org.slug}/email/anteprima`, { metodo: 'POST', dati: { tipo, donatori: scelti, oggetto: oggetto || undefined, testo: testo || undefined } })); } catch (x) { setErrore(x.message); } };
  const invia = async () => {
    if (!confirm(`Mandare l'email a ${ant.riceve.length} persone?`)) return;
    try { const r = await api(`/org/${org.slug}/email/invia`, { metodo: 'POST', dati: { tipo, donatori: scelti, oggetto: oggetto || undefined, testo: testo || undefined } });
      setEsito(`Inviate ${r.inviata}, in prova ${r.prova}, errori ${r.errore}, escluse ${r.esclusi}.`); setAnt(null); e.ricarica(); } catch (x) { setErrore(x.message); }
  };
  const tutti = (donatori.dati || []).filter(d => !d.opposto_marketing && d.consenso_email && d.email).map(d => d.id);
  return (
    <>
      <Testata titolo="Email" sotto="Ricevute e ringraziamenti si mandano dalle Donazioni. Qui appelli e newsletter: partono solo a chi ha dato il consenso, con il link per opporsi." />
      <Stati stato={e} vuoto={null}>
        {d => (<>
          {!d.fornitore && <p className="nastro nastro--pagina">Nessun fornitore di email configurato: le email restano «in prova» nell'archivio e non partono. Per inviarle davvero serve la chiave di Brevo sul server.</p>}
          {!d.mittente && <p className="nastro nastro--pagina">Manca l'indirizzo del mittente: impostalo in <Link a="/ente">Ente</Link>.</p>}
          <Scrive><section className="sezione foglio modulo">
            <div className="griglia-campi">
              <Campo etichetta="Tipo"><select value={tipo} onChange={x => { setTipo(x.target.value); setAnt(null); }}><option value="appello">Appello</option><option value="newsletter">Newsletter</option></select></Campo>
              <Campo etichetta="Oggetto"><input value={oggetto} placeholder={modello?.oggetto} onChange={x => setOggetto(x.target.value)} maxLength={200} /></Campo>
            </div>
            <Campo etichetta="Testo" aiuto="Puoi usare {nome} e {ente}."><textarea rows={8} value={testo} placeholder={modello?.testo} onChange={x => setTesto(x.target.value)} /></Campo>
            <fieldset className="scelte"><legend className="campo__etichetta">A chi ({scelti.length} scelti)</legend>
              <p><button type="button" className="btn btn--piccolo" onClick={() => setScelti(tutti)}>Tutti quelli con il consenso ({tutti.length})</button> <button type="button" className="btn btn--piccolo btn--testo" onClick={() => setScelti([])}>Nessuno</button></p>
              <div className="scelte scelte--riga">{(donatori.dati || []).filter(x => x.email).map(x => <label key={x.id} className="scelta"><input type="checkbox" checked={scelti.includes(x.id)} onChange={c => setScelti(c.target.checked ? [...scelti, x.id] : scelti.filter(k => k !== x.id))} />
                {x.tipo === 'azienda' ? x.ragione_sociale : `${x.nome} ${x.cognome}`}</label>)}</div>
            </fieldset>
            <Errore testo={errore} />
            <div className="modulo__azioni"><button type="button" className="btn" disabled={!scelti.length} onClick={anteprima}>Anteprima</button></div>
            {ant && <div className="modulo">
              <p><strong>Riceveranno: {ant.riceve.length}.</strong> {ant.esclusi.length > 0 && `Esclusi ${ant.esclusi.length}: ${ant.esclusi.map(x => `${x.chi} (${x.motivo})`).join('; ')}.`}</p>
              {ant.esempio && <div className="foglio"><p><strong>{ant.esempio.oggetto}</strong></p>
                {/* sandbox senza permessi: l'anteprima non esegue nulla */}
                <iframe className="anteprima-email" sandbox="" title="Anteprima dell'email" srcDoc={ant.html} /></div>}
              <div className="modulo__azioni"><button type="button" className="btn btn--primario" disabled={!ant.riceve.length} onClick={invia}>Manda</button></div>
            </div>}
            {esito && <p className="nastro" role="status">{esito}</p>}
          </section></Scrive>
          <section className="sezione"><h2>Archivio</h2>
            {d.archivio.length ? <table className="tabella"><thead><tr><th>Quando</th><th>A chi</th><th>Oggetto</th><th>Stato</th></tr></thead>
              <tbody>{d.archivio.map(x => <tr key={x.id}><td>{dataBreve(x.quando.slice(0, 10))}</td><td>{x.destinatario}<span className="tabella__meta">{d.tipi[x.tipo]}</span></td><td>{x.oggetto}</td>
                <td><span className={'tag ' + STATI[x.stato][1]}>{STATI[x.stato][0]}</span>{x.errore && <span className="tabella__meta">{x.errore}</span>}</td></tr>)}</tbody></table> : <p className="tabella__meta">Nessuna email.</p>}
          </section>
        </>)}
      </Stati>
    </>);
}
