// Impostazioni. Per tutti: aspetto e password. Solo per l'amministratore: persone, inviti e ruoli; connessioni; rubrica di JazzAsso; fonti esterne.
import { useState } from 'react';
import { api } from '../api.js';
import { useOrg, useDati, Stati, Testata, Campo, useModulo, Errore, Invia, useIo, dataBreve, CampoPassword } from '../ui.jsx';
import { Logo } from '../Loghi.jsx';
import { ConnettoriInbox, InboxCollegate } from './Connettori.jsx';

const RUOLI = { admin: 'Amministratore', membro: 'Membro', lettore: 'Sola lettura' };

function Utenti() {
  const { elenco } = useOrg(), io = useIo();
  const u = useDati('/utenti'), inviti = useDati('/inviti');
  const [link, setLink] = useState('');
  const m = useModulo({ ruolo: 'membro', org: [] }, async v => { setLink((await api('/inviti', { metodo: 'POST', dati: v })).link); m.setV({ ruolo: 'membro', org: [] }); inviti.ricarica(); });
  const revoca = async x => { if (!confirm(`Revocare l'invito per ${x.email}? Il link smette di funzionare.`)) return; try { await api(`/inviti/${x.id}`, { metodo: 'DELETE' }); inviti.ricarica(); } catch (e) { alert(e.message); } };
  const cambia = async (x, d) => { try { await api(`/utenti/${x.id}`, { metodo: 'PUT', dati: { ruolo: x.ruolo, attivo: !!x.attivo, org: x.org, ...d } }); u.ricarica(); } catch (e) { alert(e.message); } };
  const enti = elenco.dati || [];
  return (
    <section className="sezione">
      <h2>Persone che entrano</h2>
      <form className="vassoio" onSubmit={m.manda}>
        <Campo etichetta="Email"><input {...m.campo('email', { type: 'email', required: true })} /></Campo>
        <Campo etichetta="Ruolo"><select {...m.campo('ruolo')}>{Object.entries(RUOLI).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
        {m.v.ruolo !== 'admin' && <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Enti</legend>
          {enti.map(o => <label key={o.id} className="scelta"><input type="checkbox" checked={m.v.org.includes(o.id)} onChange={e => m.cambia('org', e.target.checked ? [...m.v.org, o.id] : m.v.org.filter(x => x !== o.id))} />{o.nome}</label>)}</fieldset>}
        <Invia attesa={m.attesa}>Crea l'invito</Invia><Errore testo={m.errore} />
      </form>
      {link && <div className="utenti-link"><input readOnly value={link} onFocus={e => e.target.select()} aria-label="Link di invito" />
        <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(link)}>Copia</button>
        <span className="tabella__meta">Mandalo tu alla persona: vale 7 giorni e una volta sola.</span></div>}
      {inviti.dati?.length > 0 && <table className="tabella">
        <thead><tr><th>Inviti in attesa</th><th>Ruolo</th><th>Scade</th><th><span className="visually-hidden">Azioni</span></th></tr></thead>
        <tbody>{inviti.dati.map(x => <tr key={x.id}><td>{x.email}</td><td>{RUOLI[x.ruolo]}</td><td>{dataBreve(new Date(x.scade).toISOString().slice(0, 10))}</td>
          <td className="azioni"><button type="button" className="btn btn--piccolo btn--pericolo" onClick={() => revoca(x)}>Revoca</button></td></tr>)}</tbody>
      </table>}
      <Stati stato={u} righe={2} vuoto={null}>
        {lista => (
          <table className="tabella">
            <thead><tr><th>Persona</th><th>Ruolo</th><th>Enti</th><th>Attivo</th></tr></thead>
            <tbody>{lista.map(x => <tr key={x.id} className={x.attivo ? '' : 'riga--spenta'}>
              <td>{x.nome}<span className="tabella__meta">{x.email}{x.ultimo_accesso ? `, ultimo accesso ${dataBreve(x.ultimo_accesso.slice(0, 10))}` : ''}</span></td>
              <td><select value={x.ruolo} disabled={x.id === io.id} onChange={e => cambia(x, { ruolo: e.target.value })}>{Object.entries(RUOLI).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></td>
              <td>{x.ruolo === 'admin' ? 'Tutti' : enti.map(o => <label key={o.id} className="scelta"><input type="checkbox" checked={x.org.includes(o.id)} onChange={e => cambia(x, { org: e.target.checked ? [...x.org, o.id] : x.org.filter(k => k !== o.id) })} />{o.nome}</label>)}</td>
              <td><input type="checkbox" aria-label="Attivo" checked={!!x.attivo} disabled={x.id === io.id} onChange={e => cambia(x, { attivo: e.target.checked })} /></td>
            </tr>)}</tbody>
          </table>)}
      </Stati>
    </section>);
}

function Rubrica() {
  const { org, elenco } = useOrg();
  const m = useModulo({ url: org.rubrica_url || '', chiave: '' }, async v => { await api(`/org/${org.slug}/rubrica`, { metodo: 'PUT', dati: v }); elenco.ricarica(); m.cambia('chiave', ''); });
  const [esito, setEsito] = useState(null), [errore, setErrore] = useState('');
  const leggi = async () => { setErrore(''); try { setEsito(await api(`/org/${org.slug}/rubrica/leggi`, { metodo: 'POST' })); elenco.ricarica(); } catch (e) { setErrore(e.message); } };
  const collega = async (persona_id, donatore_id) => { try { await api(`/org/${org.slug}/rubrica/collega`, { metodo: 'POST', dati: { persona_id, donatore_id } }); await leggi(); } catch (e) { setErrore(e.message); } };
  const scollega = async () => { if (!confirm('Scollegare JazzAsso? I donatori restano, con i dati di adesso.')) return; await api(`/org/${org.slug}/rubrica`, { metodo: 'PUT', dati: { scollega: true } }); elenco.ricarica(); setEsito(null); };
  return (
    <section className="sezione">
      <h2>Rubrica di JazzAsso</h2>
      <p className="testata__sotto">Facoltativa. Se l'ente usa JazzAsso, JazzDonor ne legge la rubrica: nome, email, telefono e consensi arrivano da lì e non si cambiano qui. Il codice fiscale resta in JazzDonor. La chiave si crea in JazzAsso, Impostazioni.</p>
      <form className="vassoio" onSubmit={m.manda}>
        <Campo etichetta="Indirizzo di JazzAsso"><input {...m.campo('url', { required: true, placeholder: 'https://asso.esempio.it' })} /></Campo>
        <Campo etichetta="Chiave" aiuto={org.rubrica_chiave ? 'Già salvata: lascia vuoto per tenerla.' : ''}><input {...m.campo('chiave', { placeholder: 'jazz_…', autoComplete: 'off' })} /></Campo>
        <Invia attesa={m.attesa}>Salva</Invia><Errore testo={m.errore} />
      </form>
      {org.rubrica_url && <p><button type="button" className="btn" onClick={leggi}>Leggi la rubrica adesso</button> <button type="button" className="btn btn--testo" onClick={scollega}>Scollega</button>
        {org.rubrica_letta && <span className="tabella__meta">Ultima lettura {dataBreve(org.rubrica_letta.slice(0, 10))}</span>}</p>}
      <Errore testo={errore} />
      {esito && <div className="modulo">
        <p>{esito.aggiornati} donatori aggiornati, {esito.scollegati} scollegati perché non più in rubrica.</p>
        {esito.proposte.map(x => <p key={x.donatore_id}>Il donatore <strong>{x.chi}</strong> ha la stessa email di {x.persona.nome} {x.persona.cognome} in rubrica. <button type="button" className="btn btn--piccolo" onClick={() => collega(x.persona.id, x.donatore_id)}>Collega</button></p>)}
        {esito.nuove.length > 0 && <details><summary>{esito.nuove.length} persone della rubrica non sono donatori</summary>
          {esito.nuove.map(p => <p key={p.id}>{p.nome} {p.cognome} <span className="tabella__meta">{p.email}</span> <button type="button" className="btn btn--piccolo" onClick={() => collega(p.id)}>Aggiungi ai donatori</button></p>)}</details>}
      </div>}
    </section>);
}

function Fonti() {
  const { org, elenco } = useOrg();
  const f = useDati(`/org/${org.slug}/fonti`);
  return <Stati stato={f} righe={3} vuoto={null}>{d => <ModuloFonti d={d} fatto={() => { f.ricarica(); elenco.ricarica(); }} />}</Stati>;
}
function ModuloFonti({ d, fatto }) {
  const { org } = useOrg();
  const m = useModulo({ bilanciamento: d.bilanciamento || {}, accese: d.accese, chiave_opencorporates: '' }, async v => { await api(`/org/${org.slug}/fonti`, { metodo: 'PUT', dati: v }); fatto(); });
  const b = k => ({ value: m.v.bilanciamento[k] || '', onChange: e => m.cambia('bilanciamento', { ...m.v.bilanciamento, [k]: e.target.value }) });
  return (
    <section className="sezione">
      <h2>Fonti esterne</h2>
      <p className="testata__sotto">Spente di base. Servono a capire chi è un donatore (ruoli pubblici, aziende) da fonti aperte. Prima di accenderle l'ente scrive il test di bilanciamento (Linee guida EDPB 1/2024) e, per ogni dato salvato, manda l'informativa alla persona entro un mese (art. 14 GDPR). Mai stime di patrimonio, social o dati su religione, politica e salute.</p>
      <form className="modulo foglio" onSubmit={m.manda}>
        <h3>Test di bilanciamento</h3>
        {Object.entries(d.domande).map(([k, q]) => <Campo key={k} etichetta={q} aiuto="Almeno 40 caratteri."><textarea rows={3} maxLength={4000} {...b(k)} /></Campo>)}
        <div className="griglia-campi">
          <Campo etichetta="Chi ne risponde"><input maxLength={100} {...b('responsabile')} /></Campo>
          <Campo etichetta="Data"><input type="date" {...b('data')} /></Campo>
        </div>
        <fieldset className="scelte"><legend className="campo__etichetta">Fonti accese</legend>
          {d.fonti.map(x => <label key={x.id} className="scelta"><input type="checkbox" checked={m.v.accese.includes(x.id)} onChange={e => m.cambia('accese', e.target.checked ? [...m.v.accese, x.id] : m.v.accese.filter(k => k !== x.id))} />
            <span><strong>{x.nome}</strong><span className="tabella__meta">{x.per}. Licenza {x.licenza}. <a href={x.sito} target="_blank" rel="noreferrer">Sito</a>{x.chiave ? '. Serve una chiave gratuita.' : ''}</span></span></label>)}
        </fieldset>
        {m.v.accese.includes('opencorporates') && <Campo etichetta="Chiave di OpenCorporates" aiuto={d.chiave_opencorporates ? 'Già salvata: lascia vuoto per tenerla.' : ''}><input {...m.campo('chiave_opencorporates', { autoComplete: 'off' })} /></Campo>}
        <Errore testo={m.errore} /><div className="modulo__azioni"><Invia attesa={m.attesa}>Salva</Invia></div>
      </form>
    </section>);
}

// La propria password: serve quella attuale. Gli altri computer dove eri entrato escono.
function Password() {
  const [fatto, setFatto] = useState(false);
  const m = useModulo({ attuale: '', nuova: '', conferma: '' }, async v => {
    if (v.nuova !== v.conferma) throw new Error('Le due password nuove non sono uguali.');
    await api('/io/password', { metodo: 'PUT', dati: { attuale: v.attuale, nuova: v.nuova } });
    m.setV({ attuale: '', nuova: '', conferma: '' }); setFatto(true);
  });
  return (
    <form className="foglio modulo" onSubmit={m.manda}><h2 className="sezione__titolo">Password</h2>
      <CampoPassword etichetta="Password attuale" {...m.campo('attuale', { required: true, autoComplete: 'current-password' })} />
      <CampoPassword etichetta="Password nuova" aiuto="Almeno 12 caratteri. Gli altri computer dove sei entrato escono." {...m.campo('nuova', { required: true, minLength: 12, maxLength: 72, autoComplete: 'new-password' })} />
      <CampoPassword etichetta="Conferma la password nuova" {...m.campo('conferma', { required: true, autoComplete: 'new-password' })} />
      <Errore testo={m.errore} />
      <div className="modulo__azioni"><Invia attesa={m.attesa}>Cambia password</Invia>{fatto && <span className="tabella__meta" role="status">Password cambiata.</span>}</div>
    </form>);
}

export default function Impostazioni() {
  if (useIo()?.ruolo !== 'admin') return <><Testata titolo="Impostazioni" sotto="Aspetto di JazzDonor e la tua password." /><Aspetto /><Password /></>;
  return (<><Testata titolo="Impostazioni" sotto="Chi entra in JazzDonor e con quale ruolo, l'aspetto, i collegamenti con calendario, sito, JazzAsso e le fonti esterne." /><Utenti /><Aspetto /><Password /><Connessioni /><InboxCollegate /><Rubrica /><Fonti /></>);
}
// Aspetto: chiaro, scuro o come il sistema. La scelta vale per tutte le app Jazz di questo browser (chiave jazz-tema).
export function applicaTema(t) {
  localStorage.setItem('jazz-tema', t);
  document.documentElement.dataset.tema = t === 'sistema' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'scuro' : 'chiaro') : t;
}
function Aspetto() {
  const [t, setT] = useState(localStorage.getItem('jazz-tema') || 'chiaro');
  const scegli = x => { applicaTema(x); setT(x); };
  return (
    <section className="sezione"><h2>Aspetto</h2>
      <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Tema</legend>
        {[['chiaro', 'Chiaro'], ['scuro', 'Scuro'], ['sistema', 'Come il computer']].map(([k, n]) => <label key={k} className="scelta"><input type="radio" name="tema" checked={t === k} onChange={() => scegli(k)} />{n}</label>)}</fieldset>
      <p className="tabella__meta">Vale per questo browser e per tutte le app Jazz. Il colore delle email si sceglie in Ente, nel piè di pagina.</p>
    </section>);
}

// Connessioni: quelle che funzionano senza account esterni sono attive subito; le altre hanno il loro posto.
const PROSSIME = [
  ['drive', 'Google Drive', 'prendere statuto, bilanci e fogli dei donatori da Drive'],
  ['calendar', 'Google Calendar', 'scrivere l\'agenda direttamente nel vostro calendario (intanto c\'è il link qui sopra)'],
  ['slack', 'Slack', 'un avviso nel canale quando arriva una donazione o un modulo dal sito'],
];
function Link_({ url, nuovo, togli, testo }) {
  if (!url) return <button type="button" className="btn btn--piccolo" onClick={nuovo}>{testo}</button>;
  return (<div className="utenti-link"><input readOnly value={url} onFocus={e => e.target.select()} aria-label="Link segreto" />
    <button type="button" className="btn btn--piccolo" onClick={() => navigator.clipboard.writeText(url)}>Copia</button>
    <button type="button" className="btn btn--piccolo btn--testo" onClick={nuovo}>Cambia link</button>
    <button type="button" className="btn btn--piccolo btn--testo" onClick={togli}>Spegni</button></div>);
}
const sniperModulo = url => `<form method="post" action="${url}">
  <input name="nome" placeholder="Nome">
  <input name="cognome" placeholder="Cognome">
  <input name="email" type="email" placeholder="Email" required>
  <input name="telefono" placeholder="Telefono">
  <textarea name="messaggio" placeholder="Messaggio"></textarea>
  <label><input type="checkbox" name="consenso" value="si"> Voglio ricevere notizie e appelli via email</label>
  <p>Leggi l'<a href="https://IL-VOSTRO-SITO/privacy">informativa privacy</a>.</p>
  <input name="sito_web" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
  <input type="hidden" name="ritorno" value="https://IL-VOSTRO-SITO/grazie">
  <button>Invia</button>
</form>`;
function Connessioni() {
  const { org } = useOrg();
  const c = useDati(`/org/${org.slug}/connessioni`);
  const fai = async (k, metodo) => { if (metodo === 'DELETE' && !confirm('Spegnere? Il link smette di funzionare.')) return; await api(`/org/${org.slug}/connessioni/${k}`, { metodo }); c.ricarica(); };
  const nuovo = k => { if (c.dati?.[k] && !confirm('Fare un link nuovo? Quello vecchio smette di funzionare.')) return; fai(k, 'POST'); };
  return (
    <section className="sezione"><h2>Connessioni</h2>
      <Stati stato={c} righe={3} vuoto={null}>
        {d => (<ul className="connettori">
          <li className="connettore"><div className="connettore__testa"><Logo di="email" /><strong>Invio delle email</strong>
            {d.email === 'brevo' ? <span className="tag tag--fatto">Attivo (Brevo)</span> : <span className="tag">In prova</span>}
            <span className="tabella__meta">{d.email === 'brevo' ? `Mittente ${d.mittente || 'da impostare in Ente'}` : 'Le email restano nell\'archivio, segnate «prova». Si attiva con una chiave Brevo sul server (piano gratuito: 300 email al giorno).'}</span></div></li>
          <li className="connettore"><div className="connettore__testa"><Logo di="jazz" /><strong>Rubrica di JazzAsso</strong>
            {d.rubrica ? <span className="tag tag--fatto">Collegata</span> : <span className="tag">Da collegare</span>}<span className="tabella__meta">Qui sotto, in Rubrica di JazzAsso.</span></div></li>
          <li className="connettore"><div className="connettore__testa"><Logo di="calendar" /><Logo di="outlook" /><strong>Calendario da abbonare</strong>
            {d.calendario ? <span className="tag tag--fatto">Attivo</span> : <span className="tag">Spento</span>}</div>
            <p className="tabella__meta">Agenda, scadenze e campagne nel vostro calendario. Google Calendar: «Altri calendari», «Da URL». Outlook: «Aggiungi calendario», «Sottoscrivi dal Web». Contiene i nomi dei donatori: date il link solo a chi lavora con voi.</p>
            <Link_ url={d.calendario} testo="Crea il link" nuovo={() => nuovo('calendario')} togli={() => fai('calendario', 'DELETE')} /></li>
          <li className="connettore"><div className="connettore__testa"><Logo di="sito" /><strong>Modulo del sito</strong>
            {d.modulo ? <span className="tag tag--fatto">Attivo</span> : <span className="tag">Spento</span>}</div>
            <p className="tabella__meta">Chi compila il modulo sul vostro sito diventa un donatore «da modulo», con l'informativa data quel giorno. Se spunta la casella delle notizie, il consenso resta da confermare: chiunque può scrivere un'email non sua. Se c'è già, si aggiunge una nota.</p>
            <Link_ url={d.modulo} testo="Crea il link" nuovo={() => nuovo('modulo')} togli={() => fai('modulo', 'DELETE')} />
            {d.modulo && <details><summary>Codice da incollare nel sito</summary><pre className="bozza">{sniperModulo(d.modulo)}</pre>
              <p className="tabella__meta">Cambiate i due indirizzi IL-VOSTRO-SITO. Il campo nascosto «sito_web» ferma i robot.</p></details>}</li>
          <ConnettoriInbox />
          {PROSSIME.map(([k, n, cosa]) => <li key={k} className="connettore"><div className="connettore__testa"><Logo di={k} /><strong>{n}</strong><span className="tag">In arrivo</span><span className="tabella__meta">Servirà a {cosa}.</span></div></li>)}
        </ul>)}
      </Stati>
    </section>);
}

