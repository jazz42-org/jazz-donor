// Chi contattare: l'agenda (promemoria scritti a mano o nati da un "richiamare") e i suggeriti dai dati dell'ente,
// ognuno con i suoi motivi e una cifra indicativa ("circa"). Chi si è opposto non compare.
import { useState } from 'react';
import { api } from '../api.js';
import { Link } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, Finestra, useModulo, Errore, Invia, dataBreve, euro, euroCampo, oggiISO } from '../ui.jsx';

const TAG = { a_rischio: 'tag--urgente', nuovo: 'tag--fatto', fedele: 'tag--fatto', attivo: '', dormiente: '' };
const domani = () => new Date(Date.now() + 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const quandoTesto = p => `${p.quando === oggiISO() ? 'Oggi' : dataBreve(p.quando)}${p.ora ? ` alle ${p.ora}` : ''}`;

// Scelta dei motivi: più di uno, come etichette da accendere.
function Motivi({ tutti, scelti, cambia }) {
  return (
    <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Perché</legend>
      {Object.entries(tutti).map(([k, n]) => <label key={k} className="scelta"><input type="checkbox" checked={scelti.includes(k)} onChange={e => cambia(e.target.checked ? [...scelti, k] : scelti.filter(x => x !== k))} />{n}</label>)}
    </fieldset>);
}

// Promemoria: chi, quando (giorno e ora), perché, circa quanto, cosa fare. Usato qui e nella scheda del donatore.
export function Promemoria({ p = {}, donatoreId, fatto, annulla }) {
  const { org } = useOrg();
  const info = useDati(`/org/${org.slug}/intelligence`);
  const donatori = useDati(donatoreId || p.donatore_id ? null : `/org/${org.slug}/donatori`);
  const campagne = useDati(`/org/${org.slug}/campagne`);
  const m = useModulo({ quando: domani(), motivi: [], ...p, donatore_id: donatoreId || p.donatore_id || '', circa: p.circa_cent ? euroCampo(p.circa_cent) : p.circa || '' }, async v => {
    await api(`/org/${org.slug}/promemoria${p.id ? '/' + p.id : ''}`, { metodo: p.id ? 'PUT' : 'POST', dati: v }); fatto();
  });
  return (
    <form className="modulo" onSubmit={m.manda}>
      {!donatoreId && !p.donatore_id && <Campo etichetta="Chi" aiuto="Non c'è? Aggiungilo prima in Donatori: anche chi non ha ancora donato.">
        <select {...m.campo('donatore_id', { required: true })}><option value="">Scegli…</option>
          {(donatori.dati || []).filter(d => !d.opposto_marketing).map(d => <option key={d.id} value={d.id}>{d.tipo === 'azienda' ? d.ragione_sociale : `${d.cognome || ''} ${d.nome || ''}`.trim()}</option>)}</select></Campo>}
      <div className="griglia-campi">
        <Campo etichetta="Giorno"><input {...m.campo('quando', { type: 'date', required: true })} /></Campo>
        <Campo etichetta="Ora" aiuto="Facoltativa."><input {...m.campo('ora', { type: 'time' })} /></Campo>
        <Campo etichetta="Come"><select {...m.campo('canale')}><option value="">—</option>{(info.dati?.canali || []).map(c => <option key={c}>{c}</option>)}</select></Campo>
        <Campo etichetta="Circa quanto chiedere (€)" aiuto="Una cifra indicativa, non un impegno."><input {...m.campo('circa', { inputMode: 'decimal', placeholder: '50' })} /></Campo>
      </div>
      {info.dati && <Motivi tutti={info.dati.motivi} scelti={m.v.motivi} cambia={x => m.cambia('motivi', x)} />}
      <Campo etichetta="Campagna"><select {...m.campo('campagna_id')}><option value="">Nessuna</option>{(campagne.dati || []).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Campo>
      <Campo etichetta="Cosa fare" aiuto="Per esempio: chiedere del figlio, mandare le foto del pulmino."><textarea {...m.campo('nota', { rows: 2, maxLength: 2000 })} /></Campo>
      <Errore testo={m.errore} />
      <div className="modulo__azioni"><Invia attesa={m.attesa}>{p.id ? 'Salva' : 'Metti in agenda'}</Invia>{annulla && <button type="button" className="btn" onClick={annulla}>Annulla</button>}</div>
    </form>);
}

// Esito di un contatto. "Richiamare" chiede quando, e il promemoria nuovo nasce da solo.
function Esito({ p, fatto }) {
  const { org } = useOrg();
  const m = useModulo({ data: oggiISO(), canale: p.canale || 'telefono', esito: 'parlato', richiamare_il: domani() }, async v => {
    await api(`/org/${org.slug}/contatti`, { metodo: 'POST', dati: { ...v, donatore_id: p.donatore_id, promemoria_id: p.id, motivi: p.motivi?.map(x => x.chiave || x) } }); fatto();
  });
  return (
    <form className="modulo" onSubmit={m.manda}>
      <div className="griglia-campi">
        <Campo etichetta="Canale"><select {...m.campo('canale')}>{['telefono', 'email', 'di persona', 'whatsapp', 'altro'].map(x => <option key={x}>{x}</option>)}</select></Campo>
        <Campo etichetta="Esito"><select {...m.campo('esito')}>{['parlato', 'non risponde', 'promessa', 'richiamare', 'no grazie'].map(x => <option key={x}>{x}</option>)}</select></Campo>
        {m.v.esito === 'promessa' && <Campo etichetta="Promessa (€)"><input {...m.campo('impegno', { inputMode: 'decimal' })} /></Campo>}
        {m.v.esito === 'richiamare' && <>
          <Campo etichetta="Richiamare il"><input {...m.campo('richiamare_il', { type: 'date', required: true })} /></Campo>
          <Campo etichetta="Alle"><input {...m.campo('richiamare_ora', { type: 'time' })} /></Campo></>}
      </div>
      {m.v.esito === 'no grazie' && <label className="scelta"><input {...m.spunta('opposizione')} />Non vuole più essere contattato</label>}
      <Campo etichetta="Nota"><input {...m.campo('nota', { maxLength: 1000 })} /></Campo>
      <Errore testo={m.errore} /><div className="modulo__azioni"><Invia attesa={m.attesa}>Segna il contatto</Invia></div>
    </form>);
}

export default function Oggi() {
  const { org } = useOrg();
  const s = useDati(`/org/${org.slug}/intelligence`), posta = useDati(`/org/${org.slug}/posta/conta`);
  const [esito, setEsito] = useState(null), [agenda, setAgenda] = useState(null);
  const fine = () => { setEsito(null); setAgenda(null); s.ricarica(); };
  const togli = async p => { if (!confirm(`Togliere il promemoria per ${p.chi}?`)) return; await api(`/org/${org.slug}/promemoria/${p.id}`, { metodo: 'DELETE' }); s.ricarica(); };
  return (
    <>
      <Testata titolo="Chi contattare" sotto="In alto chi hai messo in agenda; sotto chi ti suggeriscono i dati dell'ente, con i motivi. Chi si è opposto non compare."
        azioni={<Scrive><button type="button" className="btn btn--primario" onClick={() => setAgenda({})}>Aggiungi a mano</button></Scrive>} />
      {posta.dati?.donatori > 0 && <p className="nastro"><Link a="/inbox">{posta.dati.donatori === 1 ? '1 donatore ti ha scritto' : `${posta.dati.donatori} donatori ti hanno scritto`}: leggi nell'Inbox</Link>, poi mettili in agenda da lì.</p>}
      <Stati stato={s} vuoto={null}>
        {d => (<>
          <section className="sezione"><h2>In agenda</h2>
            {d.agenda.length ? <table className="tabella">
              <thead><tr><th>Quando</th><th>Chi</th><th>Perché</th><th className="num">Circa</th><th><span className="visually-hidden">Azioni</span></th></tr></thead>
              <tbody>{d.agenda.map(p => (
                <tr key={p.id}><td>{p.in_ritardo ? <span className="tag tag--urgente">{quandoTesto(p)}</span> : quandoTesto(p)}{p.canale && <span className="tabella__meta">{p.canale}</span>}</td>
                  <td><Link a={`/donatori?d=${p.donatore_id}`}>{p.chi}</Link><span className="tabella__meta">{p.telefono || p.email || ''}</span></td>
                  <td>{p.motivi.map(k => <span key={k} className="tag">{d.motivi[k]}</span>)}{p.campagna && <span className="tabella__meta">{p.campagna}</span>}{p.nota && <span className="tabella__meta">{p.nota}</span>}</td>
                  <td className="num">{p.circa_cent ? euro(p.circa_cent) : '—'}</td>
                  <td className="azioni"><Scrive><button type="button" className="btn btn--piccolo btn--primario" onClick={() => setEsito(p)}>Fatto</button>
                    <button type="button" className="btn btn--piccolo" onClick={() => setAgenda(p)}>Sposta</button>
                    <button type="button" className="btn btn--piccolo btn--testo" onClick={() => togli(p)}>Togli</button></Scrive></td></tr>))}</tbody>
            </table> : <p className="tabella__meta">Niente in agenda nei prossimi 7 giorni. Aggiungi qualcuno a mano o metti in agenda un suggerito.</p>}
          </section>
          <section className="sezione"><h2>Suggeriti</h2>
            <p className="conta">{Object.entries(d.conta).filter(([, n]) => n).map(([k, n]) => `${n} ${d.segmenti[k].split(':')[0].toLowerCase()}`).join(' · ') || 'Nessun donatore con donazioni.'}{d.esclusi ? ` · ${d.esclusi} esclusi perché opposti` : ''}</p>
            {d.oggi.length ? <table className="tabella">
              <thead><tr><th>Donatore</th><th>Perché</th><th className="num">Circa</th><th>Contatto</th><th><span className="visually-hidden">Azioni</span></th></tr></thead>
              <tbody>{d.oggi.map(p => (
                <tr key={p.donatore_id}><td><Link a={`/donatori?d=${p.donatore_id}`}>{p.chi}</Link><span className="tabella__meta">ultimo dono {dataBreve(p.ultimo)}, {p.doni} in tutto</span></td>
                  <td><span className={'tag ' + TAG[p.segmento]}>{d.segmenti[p.segmento].split(':')[0]}</span>
                    <ul className="motivi">{p.motivi.map((x, i) => <li key={i}>{x.testo}</li>)}</ul><span className="tabella__meta">RFM {p.rfm}</span></td>
                  <td className="num">{euro(p.suggerito_cent)}<span className="tabella__meta">media degli ultimi doni</span></td>
                  <td>{p.telefono || p.email || '—'}</td>
                  <td className="azioni"><Scrive><button type="button" className="btn btn--piccolo btn--primario" onClick={() => setEsito(p)}>Fatto</button>
                    <button type="button" className="btn btn--piccolo" onClick={() => setAgenda({ donatore_id: p.donatore_id, chi: p.chi, motivi: [...new Set(p.motivi.map(x => x.chiave))], circa: euroCampo(p.suggerito_cent) })}>In agenda</button></Scrive></td></tr>))}</tbody>
            </table> : <div className="vuoto"><p>Nessun suggerito oggi.</p></div>}
            <details className="sezione"><summary>Come si calcola</summary>
              <p className="tabella__meta">R (recenza): 5 se l'ultimo dono è entro 90 giorni, 4 entro 180, 3 entro un anno, 2 entro due, poi 1. F (frequenza): doni negli ultimi 24 mesi, 5 da 6 in su. M (valore): totale negli ultimi 24 mesi, 5 da 1.000 € in su, 4 da 500, 3 da 200, 2 da 50. Altri motivi: compleanno entro 7 giorni, promessa degli ultimi 120 giorni non ancora arrivata, campagna in cui è «da contattare». La cifra «circa» è la media degli ultimi 3 doni, arrotondata ai 5 € sopra. Chi è stato contattato negli ultimi 30 giorni o è già in agenda non compare.</p></details>
          </section>
        </>)}
      </Stati>
      <Finestra aperta={!!esito} chiudi={() => setEsito(null)} titolo={`Contatto con ${esito?.chi || ''}`}>{esito && <Esito p={esito} fatto={fine} />}</Finestra>
      <Finestra aperta={!!agenda} chiudi={() => setAgenda(null)} titolo={agenda?.id ? `Sposta: ${agenda.chi}` : agenda?.chi ? `In agenda: ${agenda.chi}` : 'Aggiungi in agenda'}>{agenda && <Promemoria p={agenda} fatto={fine} annulla={() => setAgenda(null)} />}</Finestra>
    </>);
}
