// Impostazioni, Connessioni: Gmail e Outlook (più account), WhatsApp, Telegram per l'inbox; inbox collegate con le altre app Jazz.
// I segreti vanno al server e lì restano cifrati: qui si vede solo cosa è collegato. Preso da JazzAsso (moduli/Connettori.jsx).
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { usePercorso } from '../router.jsx';
import { useOrg, useDati, Campo, CampoPassword, Errore, dataBreve } from '../ui.jsx';
import { Logo } from '../Loghi.jsx';

function Collega({ tipo, campi, aiuto, fatto }) {
  const { org } = useOrg();
  const [v, setV] = useState({}), [errore, setErrore] = useState(''), [attesa, setAttesa] = useState(false);
  const manda = async e => {
    e.preventDefault(); setErrore(''); setAttesa(true);
    try { await api(`/org/${org.slug}/connettori/${tipo}`, { metodo: 'PUT', dati: v }); setV({}); fatto(); } catch (x) { setErrore(x.message); } finally { setAttesa(false); }
  };
  return (
    <form className="modulo" onSubmit={manda}>
      {aiuto && <p className="tabella__meta">{aiuto}</p>}
      <div className="griglia-campi">{campi.map(([k, nome, segreto]) => segreto
        ? <CampoPassword key={k} etichetta={nome} value={v[k] || ''} onChange={e => setV({ ...v, [k]: e.target.value })} autoComplete="off" />
        : <Campo key={k} etichetta={nome}><input value={v[k] || ''} onChange={e => setV({ ...v, [k]: e.target.value })} autoComplete="off" /></Campo>)}</div>
      <Errore testo={errore} />
      <div className="modulo__azioni"><button className="btn btn--primario" disabled={attesa}>{attesa ? 'Controllo…' : 'Collega'}</button></div>
    </form>);
}

function Voce({ logo, titolo, collegato, dettaglio, togli, children }) {
  const [aperta, setAperta] = useState(false);
  return (
    <li className="connettore">
      <div className="connettore__testa"><Logo di={logo} /><strong>{titolo}</strong>
        {collegato ? <span className="tag tag--fatto">Collegato</span> : <span className="tag">Da collegare</span>}
        {dettaglio && <span className="tabella__meta">{dettaglio}</span>}
        <span className="connettore__azioni">{collegato ? togli && <button type="button" className="btn btn--piccolo btn--testo" onClick={togli}>Scollega</button>
          : children && <button type="button" className="btn btn--piccolo" aria-expanded={aperta} onClick={() => setAperta(!aperta)}>{aperta ? 'Chiudi' : 'Collega'}</button>}</span>
      </div>
      {aperta && !collegato && children}
    </li>);
}

export function ConnettoriInbox() {
  const { org } = useOrg();
  const { parametri } = usePercorso();
  const c = useDati(`/org/${org.slug}/connettori`);
  const [errore, setErrore] = useState(''), [esito, setEsito] = useState('');
  const lista = c.dati?.collegati || [], di = t => lista.find(x => x.tipo === t);
  const togli = async t => { if (!confirm('Scollegare? Le chiavi vengono cancellate; i messaggi già arrivati restano.')) return; await api(`/org/${org.slug}/connettori/${encodeURIComponent(t)}`, { metodo: 'DELETE' }); c.ricarica(); };
  const oauth = async chi => { setErrore(''); try { location.href = (await api(`/org/${org.slug}/${chi}/collega`, { metodo: 'POST' })).url; } catch (x) { setErrore(x.message); } };
  useEffect(() => {
    const g = parametri.get('google'), o = parametri.get('outlook');
    if (g) setEsito({ ok: 'Gmail collegato.', annullato: 'Collegamento a Gmail annullato.', errore: 'Google non ha dato il permesso: riprova.' }[g] || '');
    if (o) setEsito({ ok: 'Outlook collegato.', annullato: 'Collegamento a Outlook annullato.', errore: 'Microsoft non ha dato il permesso: riprova.' }[o] || '');
  }, []);
  if (!c.dati) return null;
  const email = lista.filter(x => /^(google|outlook):/.test(x.tipo)), tg = di('telegram'), wa = di('whatsapp');
  return (<>
    {esito && <li className="nastro" role="status">{esito}</li>}
    {!c.dati.segreto && <li className="nastro">Per collegare account e chiavi il server ha bisogno del segreto SEGRETO (vedi README): senza, restano spenti.</li>}
    {email.map(x => <Voce key={x.tipo} logo={x.tipo.startsWith('google:') ? 'gmail' : 'outlook'} titolo={x.email} collegato dettaglio="email in arrivo e in uscita nell'Inbox, controllate ogni 5 minuti" togli={() => togli(x.tipo)} />)}
    <li className="connettore"><div className="connettore__testa"><Logo di="gmail" /><Logo di="outlook" /><strong>Gmail e Outlook</strong>
      <span className="tabella__meta">Le risposte dei donatori entrano nell'Inbox e nella loro scheda. Anche più account insieme.</span>
      <span className="connettore__azioni"><button type="button" className="btn btn--piccolo" onClick={() => oauth('google')} disabled={!c.dati.google}>Collega Gmail</button>
        <button type="button" className="btn btn--piccolo" onClick={() => oauth('microsoft')} disabled={!c.dati.microsoft}>Collega Outlook</button></span></div>
      {(!c.dati.google || !c.dati.microsoft) && <p className="tabella__meta">Chi installa JazzDonor registra una volta l'app da Google (GOOGLE_ID, GOOGLE_SEGRETO) e da Microsoft (MS_ID, MS_SEGRETO), gratis: vedi README.</p>}
      <Errore testo={errore} /></li>
    <Voce logo="whatsapp" titolo="WhatsApp" collegato={!!wa} dettaglio={wa ? wa.numero : 'WhatsApp Business, Cloud API di Meta'} togli={() => togli('whatsapp')}>
      <Collega tipo="whatsapp" fatto={c.ricarica} campi={[['token', 'Token di accesso', true], ['numero_id', 'Id del numero di telefono'], ['app_segreto', "Segreto dell'app", true]]}
        aiuto="Da developers.facebook.com: app di tipo Business, prodotto WhatsApp, Configurazione API. Serve un numero solo per l'ente." />
    </Voce>
    {wa && <li className="connettore"><span className="tabella__meta">In Meta, Webhook: indirizzo <code>{wa.webhook}</code>, token di verifica <code>{wa.verifica}</code>, campo «messages».</span></li>}
    <Voce logo="telegram" titolo="Telegram" collegato={!!tg} dettaglio={tg ? `${tg.bot}${tg.webhook ? '' : ', riceve i messaggi solo quando JazzDonor è online'}` : 'un bot creato con @BotFather'} togli={() => togli('telegram')}>
      <Collega tipo="telegram" fatto={c.ricarica} campi={[['token', 'Token del bot', true]]} aiuto="Su Telegram scrivi a @BotFather, /newbot, poi incolla qui il token che ti dà." />
    </Voce>
  </>);
}

// Inbox collegate: JazzAsso, JazzGrant o un altro JazzDonor leggono e rispondono qui con una nostra chiave; noi leggiamo loro con la loro.
export function InboxCollegate() {
  const { org } = useOrg();
  const chiavi = useDati(`/org/${org.slug}/chiavi`), coll = useDati(`/org/${org.slug}/collegamenti`);
  const [nuova, setNuova] = useState(''), [v, setV] = useState({ nome: 'JazzAsso', url: '', chiave: '' }), [errore, setErrore] = useState(''), [attesa, setAttesa] = useState(false);
  const crea = async () => { const nome = prompt('Per quale app è la chiave? (per esempio JazzAsso)'); if (!nome) return; setNuova((await api(`/org/${org.slug}/chiavi`, { metodo: 'POST', dati: { nome } })).chiave); chiavi.ricarica(); };
  const togliChiave = async k => { if (!confirm(`Revocare la chiave «${k.nome}»? Quell'app non legge più questa inbox.`)) return; await api(`/org/${org.slug}/chiavi/${k.id}`, { metodo: 'DELETE' }); chiavi.ricarica(); };
  const collega = async e => { e.preventDefault(); setErrore(''); setAttesa(true); try { await api(`/org/${org.slug}/collegamenti`, { metodo: 'POST', dati: v }); setV({ nome: '', url: '', chiave: '' }); coll.ricarica(); } catch (x) { setErrore(x.message); } finally { setAttesa(false); } };
  const scollega = async x => { if (!confirm(`Scollegare ${x.nome}?`)) return; await api(`/org/${org.slug}/collegamenti/${x.id}`, { metodo: 'DELETE' }); coll.ricarica(); };
  return (
    <section className="sezione"><h2>Inbox collegate con le altre app Jazz</h2>
      <p className="testata__sotto">Se l'ente usa anche JazzAsso o JazzGrant, le inbox si parlano: i messaggi arrivati di là si leggono qui (scheda «Altre app Jazz») e si risponde da qui, con l'account dell'altra app. E al contrario.</p>
      <h3>Leggere le altre app da qui</h3>
      <ul className="connettori">{(coll.dati || []).map(x => <li key={x.id} className="connettore"><div className="connettore__testa"><Logo di="app" /><strong>{x.nome}</strong><span className="tag tag--fatto">Collegata</span>
        <span className="tabella__meta">{x.url}</span><span className="connettore__azioni"><button type="button" className="btn btn--piccolo btn--testo" onClick={() => scollega(x)}>Scollega</button></span></div></li>)}</ul>
      <form className="vassoio" onSubmit={collega}>
        <Campo etichetta="App"><input value={v.nome} onChange={e => setV({ ...v, nome: e.target.value })} required maxLength={60} /></Campo>
        <Campo etichetta="Indirizzo"><input value={v.url} onChange={e => setV({ ...v, url: e.target.value })} required placeholder="https://asso.esempio.it" /></Campo>
        <Campo etichetta="Chiave" aiuto="La crea l'altra app, nelle sue impostazioni."><input value={v.chiave} onChange={e => setV({ ...v, chiave: e.target.value })} required placeholder="jazz_…" autoComplete="off" /></Campo>
        <button className="btn btn--primario" disabled={attesa}>{attesa ? 'Provo…' : 'Collega'}</button>
      </form>
      <Errore testo={errore} />
      <h3>Far leggere questa inbox alle altre app</h3>
      <ul className="connettori">{(chiavi.dati || []).map(k => <li key={k.id} className="connettore"><div className="connettore__testa"><Logo di="app" /><strong>{k.nome}</strong>
        <span className="tabella__meta">creata il {dataBreve(k.creata.slice(0, 10))}{k.ultimo_uso ? `, usata il ${dataBreve(k.ultimo_uso.slice(0, 10))}` : ', mai usata'}</span>
        <span className="connettore__azioni"><button type="button" className="btn btn--piccolo btn--testo" onClick={() => togliChiave(k)}>Revoca</button></span></div></li>)}</ul>
      {nuova && <div className="utenti-link"><input readOnly value={nuova} onFocus={e => e.target.select()} aria-label="Chiave nuova" /><button type="button" className="btn" onClick={() => navigator.clipboard.writeText(nuova)}>Copia</button>
        <span className="tabella__meta">Incollala nell'altra app con l'indirizzo {location.origin}. Non si rivede più.</span></div>}
      <p><button type="button" className="btn" onClick={crea}>Crea una chiave</button></p>
    </section>);
}
