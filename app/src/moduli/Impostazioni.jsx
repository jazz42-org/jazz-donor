// Impostazioni (solo amministratore): persone che entrano, collegamento alla rubrica di JazzAsso, fonti esterne.
import { useState } from 'react';
import { api } from '../api.js';
import { useOrg, useDati, Stati, Testata, Campo, useModulo, Errore, Invia, useIo, dataBreve } from '../ui.jsx';

const RUOLI = { admin: 'Amministratore', membro: 'Membro', lettore: 'Sola lettura' };

function Utenti() {
  const { elenco } = useOrg(), io = useIo();
  const u = useDati('/utenti');
  const [link, setLink] = useState('');
  const m = useModulo({ ruolo: 'membro', org: [] }, async v => { setLink((await api('/inviti', { metodo: 'POST', dati: v })).link); m.setV({ ruolo: 'membro', org: [] }); });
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

export default function Impostazioni() {
  return (<><Testata titolo="Impostazioni" sotto="Chi entra in JazzDonor, il collegamento con JazzAsso e le fonti esterne." /><Utenti /><Rubrica /><Fonti /></>);
}
