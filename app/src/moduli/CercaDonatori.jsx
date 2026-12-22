// Cerca donatori: 1) chi è già vicino all'ente ma non ha mai donato, con i motivi; 2) nuovi possibili donatori da fonti aperte
// (stesse regole delle fonti esterne: test di bilanciamento, fonte accesa, informativa entro un mese); 3) il posto per gli strumenti a pagamento, spenti.
import { useState } from 'react';
import { api } from '../api.js';
import { Link, usePercorso, impostaParametro } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, Finestra, Errore } from '../ui.jsx';
import { Promemoria } from './Oggi.jsx';

// Strumenti a pagamento: solo il posto. Niente stime di patrimonio (wealth screening): in Europa non passano il test di bilanciamento.
const A_PAGAMENTO = [
  ['Registro delle imprese (InfoCamere)', 'visure e bilanci delle aziende, a pagamento per ogni visura'],
  ['LinkedIn Sales Navigator', 'trovare referenti di aziende e fondazioni; i dati si copiano a mano, niente estrazione automatica'],
  ['Banche dati delle fondazioni erogatrici', 'bandi e fondazioni che finanziano il Terzo settore (per i bandi c\'è JazzGrant)'],
];

function Vicini({ dati, ricarica }) {
  const [agenda, setAgenda] = useState(null);
  return (
    <section className="sezione">
      <p className="tabella__meta">Persone e aziende già nei vostri dati: hanno lasciato i contatti, fanno volontariato, vi hanno scritto. Chi si è opposto non compare.</p>
      {dati.length ? <table className="tabella"><thead><tr><th>Chi</th><th>Perché</th><th /></tr></thead>
        <tbody>{dati.map(v => <tr key={v.id}><td><Link a={`/donatori?d=${v.id}`}>{v.chi}</Link><span className="tabella__meta">{[v.email, v.telefono].filter(Boolean).join(' · ')}</span></td>
          <td><ul className="motivi">{v.motivi.map(m => <li key={m}>{m}</li>)}</ul></td>
          <td><Scrive>{!v.in_agenda && <button type="button" className="btn btn--piccolo" onClick={() => setAgenda(v)}>Metti in agenda</button>}</Scrive></td></tr>)}</tbody></table>
        : <p className="tabella__meta">Nessuno: tutti quelli che conoscete hanno già donato, oppure non ci sono ancora contatti senza dono.</p>}
      <Finestra aperta={!!agenda} chiudi={() => setAgenda(null)} titolo={`Metti in agenda: ${agenda?.chi}`}>
        {agenda && <Promemoria donatoreId={agenda.id} p={{ nota: `Primo contatto per una donazione. ${agenda.motivi.join('; ')}` }} fatto={() => { setAgenda(null); ricarica(); }} annulla={() => setAgenda(null)} />}
      </Finestra>
    </section>);
}

function FontiAperte({ fonti, bilanciamento, ricarica }) {
  const { org } = useOrg();
  const accese = fonti.filter(f => f.accesa);
  const [v, setV] = useState({ fonte: accese[0]?.id || '', q: '', tipo: 'azienda' }), [ris, setRis] = useState(null), [errore, setErrore] = useState(''), [esito, setEsito] = useState(''), [attesa, setAttesa] = useState(false);
  const cerca = async e => { e.preventDefault(); setErrore(''); setEsito(''); setAttesa(true); try { setRis(await api(`/org/${org.slug}/prospect/cerca`, { metodo: 'POST', dati: v })); } catch (x) { setErrore(x.message); } finally { setAttesa(false); } };
  const aggiungi = async r => {
    setErrore('');
    try { const x = await api(`/org/${org.slug}/prospect/aggiungi`, { metodo: 'POST', dati: { ...r, fonte: v.fonte, tipo: v.tipo } });
      setEsito(`«${r.titolo}» aggiunto ai donatori, come possibile donatore.${x.informativa ? " È una persona: mandale l'informativa entro un mese (la trovi in Scadenze)." : ''}`); ricarica(); }
    catch (x) { setErrore(x.message); }
  };
  return (
    <section className="sezione">
      <p className="tabella__meta">Aziende, fondazioni e persone note che potrebbero sostenere un progetto. Si salva solo ciò che scegli, con fonte e data; niente stime di patrimonio, niente social.</p>
      {!bilanciamento || !accese.length ? <p className="nastro">Prima {!bilanciamento ? 'compila il test di bilanciamento e ' : ''}accendi almeno una fonte in <Link a="/impostazioni">Impostazioni</Link>, Fonti esterne.</p> : <>
        <form className="vassoio" onSubmit={cerca}>
          <Campo etichetta="Fonte"><select value={v.fonte} onChange={e => setV({ ...v, fonte: e.target.value })}>{accese.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></Campo>
          <Campo etichetta="Cosa cerchi"><input value={v.q} onChange={e => setV({ ...v, q: e.target.value })} required maxLength={120} placeholder="Fondazione, azienda del territorio, nome" /></Campo>
          <Campo etichetta="È"><select value={v.tipo} onChange={e => setV({ ...v, tipo: e.target.value })}><option value="azienda">Un'azienda o un ente</option><option value="persona">Una persona</option></select></Campo>
          <button className="btn btn--primario" disabled={attesa}>{attesa ? 'Cerco…' : 'Cerca'}</button>
        </form>
        {ris && (ris.risultati.length ? <ul className="connettori">{ris.risultati.map(r => <li key={r.url || r.titolo} className="connettore"><div className="connettore__testa"><strong>{r.titolo}</strong>
          <span className="tabella__meta">{r.descrizione}</span>{/^https?:\/\//.test(r.url || '') && <a href={r.url} target="_blank" rel="noreferrer">Fonte</a>}
          <Scrive><span className="connettore__azioni"><button type="button" className="btn btn--piccolo" onClick={() => aggiungi(r)}>Aggiungi ai donatori</button></span></Scrive></div></li>)}</ul>
          : <p className="tabella__meta">Nessun risultato.</p>)}
      </>}
      <Errore testo={errore} />{esito && <p className="nastro" role="status">{esito}</p>}
    </section>);
}

// Come le pagine di JazzGrant: una scheda per volta (?vista=).
const VISTE = [['vicini', 'Vicini che non hanno donato'], ['fonti', 'Fonti aperte'], ['pagamento', 'Strumenti a pagamento']];
export default function CercaDonatori() {
  const { org } = useOrg();
  const { parametri } = usePercorso();
  const vista = VISTE.some(([k]) => k === parametri.get('vista')) ? parametri.get('vista') : 'vicini';
  const s = useDati(`/org/${org.slug}/prospect`);
  return (
    <>
      <Testata titolo="Cerca donatori" sotto="Chi vi conosce ma non ha ancora donato, e nuovi possibili donatori da fonti aperte. Da qui li mettete in agenda in Chi contattare." />
      <Stati stato={s} vuoto={null}>{d => (<>
        <div className="schede" role="tablist" aria-label="Dove cercare">
          {VISTE.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={vista === k} className="scheda" onClick={() => impostaParametro('vista', k)}>{n}{k === 'vicini' && d.vicini.length > 0 && <span className="scheda__n">{d.vicini.length}</span>}</button>)}
        </div>
        {vista === 'vicini' && <Vicini dati={d.vicini} ricarica={s.ricarica} />}
        {vista === 'fonti' && <FontiAperte fonti={d.fonti} bilanciamento={d.bilanciamento} ricarica={s.ricarica} />}
        {vista === 'pagamento' && <section className="sezione">
          <p className="tabella__meta">Hanno il loro posto ma restano spenti: si collegano solo se l'ente decide di pagarli.</p>
          <ul className="connettori">{A_PAGAMENTO.map(([n, cosa]) => <li key={n} className="connettore"><div className="connettore__testa"><strong>{n}</strong><span className="tag">Spento</span><span className="tabella__meta">Servirebbe a {cosa}.</span></div></li>)}</ul>
        </section>}
      </>)}</Stati>
    </>);
}
