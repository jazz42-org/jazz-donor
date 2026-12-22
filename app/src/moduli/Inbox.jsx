// Inbox: le risposte dei donatori e ogni messaggio da Gmail, Outlook, WhatsApp, Telegram, più le note della squadra.
// Divisa per fonte (schede con il logo) e per motivo: a quale email di JazzDonor si risponde (appello, newsletter, campagna...).
// Le inbox delle altre app Jazz collegate (JazzAsso, JazzGrant) compaiono qui: si leggono e si risponde senza cambiare app.
// Presa da JazzAsso (moduli/Posta.jsx), senza AI.
import { useState } from 'react';
import { api } from '../api.js';
import { Link, usePercorso, impostaParametro } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, Finestra, Errore, usePuoScrivere, dataBreve, oggiISO } from '../ui.jsx';
import { Logo } from '../Loghi.jsx';
import { Promemoria } from './Oggi.jsx';

const FONTI = [['', 'Tutto'], ['gmail', 'Gmail'], ['outlook', 'Outlook'], ['whatsapp', 'WhatsApp'], ['telegram', 'Telegram'], ['jazz', 'Note interne'], ['rete', 'Altre app Jazz']];
export const MOTIVI_EMAIL = { appello: 'Appello', newsletter: 'Newsletter', ringraziamento: 'Ringraziamento', ricevuta: 'Ricevuta', sollecito: 'Sollecito', altro: 'Nessuna email nostra' };
const EMAIL = ['gmail', 'outlook'];
const quando = d => d?.slice(0, 10) === oggiISO() ? d.slice(11, 16) : dataBreve(d?.slice(0, 10));

function Messaggio({ m, org }) {
  const nostro = m.verso === 'esce';
  return (
    <article className={'messaggio' + (nostro ? ' messaggio--nostro' : '') + (m.canale === 'jazz' ? ' messaggio--nota' : '')}>
      <header className="messaggio__testa"><Logo di={m.canale} /><strong>{nostro ? (m.canale === 'jazz' ? `Nota di ${m.autore || 'squadra'}` : `${org.nome}${m.autore ? `, ${m.autore}` : ''}`) : (m.da_nome || m.da)}</strong>
        {!nostro && m.da_nome && m.da && <span className="tabella__meta">{m.da}</span>}<span className="tabella__meta messaggio__quando">{quando(m.data)}</span></header>
      {m.oggetto && <p className="messaggio__oggetto">{m.oggetto}</p>}
      <div className="messaggio__testo">{m.testo}</div>
      {m.allegati?.length > 0 && <ul className="allegati__lista">{m.allegati.map((a, i) => typeof a === 'string' ? <li key={i}>{a}</li> : typeof a === 'number'
        ? <li key={i}><a href={`/api/org/${org.slug}/documenti/${a}/file`} target="_blank" rel="noreferrer">Allegato {i + 1}</a></li>
        : <li key={i}><a href={`/api/org/${org.slug}/posta/${m.id}/allegato/${i}`}>{a.nome}</a></li>)}</ul>}
    </article>);
}

function ScegliDocumenti({ scelti, cambia }) {
  const { org } = useOrg();
  const d = useDati(`/org/${org.slug}/documenti`);
  return (
    <fieldset className="scelte"><legend className="campo__etichetta">Allega documenti dell'ente</legend>
      {(d.dati || []).slice(0, 60).map(x => <label key={x.id} className="scelta"><input type="checkbox" checked={scelti.includes(x.id)} onChange={e => cambia(e.target.checked ? [...scelti, x.id] : scelti.filter(y => y !== x.id))} />{x.nome}</label>)}
      {!d.dati?.length && <p className="tabella__meta">Nessun documento caricato in Ente.</p>}
    </fieldset>);
}

function Rispondi({ f, filo, fatto }) {
  const { org } = useOrg();
  const rete = f.startsWith('rete:'), fonte = filo.messaggi.find(m => m.canale !== 'jazz')?.canale || 'jazz', soloNota = fonte === 'jazz' || fonte === 'app';
  const risposte = useDati(rete ? null : `/org/${org.slug}/risposte`);
  const [testo, setTesto] = useState(''), [nota, setNota] = useState(soloNota), [allegati, setAllegati] = useState([]), [vediDoc, setVediDoc] = useState(false);
  const [errore, setErrore] = useState(''), [attesa, setAttesa] = useState(false);
  const manda = async e => {
    e.preventDefault(); setErrore(''); setAttesa(true);
    try { await api(`/org/${org.slug}/posta/invia`, { metodo: 'POST', dati: { filo: f, testo, nota, allegati } }); setTesto(''); setAllegati([]); fatto(); }
    catch (x) { setErrore(x.message); } finally { setAttesa(false); }
  };
  return (
    <form className="rispondi" onSubmit={manda}>
      <div className="rispondi__barra">
        {!soloNota && <div className="schede schede--piccole" role="tablist">
          <button type="button" role="tab" className="scheda" aria-selected={!nota} onClick={() => setNota(false)}><Logo di={fonte} />Rispondi</button>
          <button type="button" role="tab" className="scheda" aria-selected={nota} onClick={() => setNota(true)}><Logo di="jazz" />Nota interna</button></div>}
        {!nota && risposte.dati?.length > 0 && <select aria-label="Risposta tipo" value="" onChange={e => { const r = risposte.dati.find(x => String(x.id) === e.target.value); if (r) setTesto(r.testo); }}>
          <option value="">Risposta tipo…</option>{risposte.dati.map(r => <option key={r.id} value={r.id}>{r.nome}</option>)}</select>}
        {rete && <span className="tabella__meta">Parte da {filo.app}, con il suo account.</span>}
      </div>
      <textarea rows={5} value={testo} onChange={e => setTesto(e.target.value)} placeholder={nota ? 'La vede solo la squadra.' : 'Scrivi la risposta…'} required aria-label="Testo" />
      {!nota && !rete && <>
        <button type="button" className="btn btn--piccolo btn--testo" aria-expanded={vediDoc} onClick={() => setVediDoc(!vediDoc)}>Allegati{allegati.length ? ` (${allegati.length})` : ''}</button>
        {vediDoc && <ScegliDocumenti scelti={allegati} cambia={setAllegati} />}</>}
      <Errore testo={errore} />
      <div className="modulo__azioni"><button className="btn btn--primario" disabled={attesa}>{attesa ? 'Mando…' : nota ? 'Salva la nota' : 'Manda'}</button></div>
    </form>);
}

function Filo({ f, ricarica }) {
  const { org } = useOrg();
  const d = useDati(`/org/${org.slug}/posta/filo/${encodeURIComponent(f)}`, [f]);
  const [agenda, setAgenda] = useState(false), rete = f.startsWith('rete:');
  const archivia = async no => { await api(`/org/${org.slug}/posta/filo/${encodeURIComponent(f)}/archivia`, { metodo: 'POST', dati: { no } }); ricarica(); if (!no) impostaParametro('filo', ''); };
  return (
    <Stati stato={d} vuoto={null}>{filo => {
      const ultimo = [...filo.messaggi].reverse().find(m => m.verso === 'entra') || filo.messaggi.at(-1), archiviato = filo.messaggi.some(m => m.stato === 'archiviato');
      const r = filo.in_risposta;
      return (<>
        <div className="filo__testa">
          <h2>{filo.messaggi.find(m => m.oggetto)?.oggetto || ultimo.da_nome || ultimo.da || 'Conversazione'}</h2>
          {rete && <span className="tag">Da {filo.app}</span>}
          {filo.donatore && <Link a={`/donatori?d=${filo.donatore.id}`} className="tag">Donatore: {filo.donatore.nome}</Link>}
          {!rete && !filo.donatore && <span className="tabella__meta">Non è tra i donatori.</span>}
          <Scrive>
            {filo.donatore && <button type="button" className="btn btn--piccolo" onClick={() => setAgenda(true)}>Metti in agenda</button>}
            {!rete && <button type="button" className="btn btn--piccolo" onClick={() => archivia(archiviato)}>{archiviato ? 'Riporta in arrivo' : 'Archivia'}</button>}
          </Scrive>
        </div>
        {r && <p className="nastro">Risponde a: <strong>{r.oggetto}</strong> ({MOTIVI_EMAIL[r.tipo] || r.tipo}{r.campagna ? `, campagna ${r.campagna}` : ''}, {dataBreve(r.quando.slice(0, 10))})</p>}
        <div className="filo__messaggi">{filo.messaggi.map(m => <Messaggio key={m.id} m={m} org={org} />)}</div>
        <Scrive><Rispondi key={f} f={f} filo={filo} fatto={() => { d.ricarica(); ricarica(); }} /></Scrive>
        <Finestra aperta={agenda} chiudi={() => setAgenda(false)} titolo={`Metti in agenda: ${filo.donatore?.nome}`}>
          {agenda && <Promemoria donatoreId={filo.donatore.id} p={{ nota: `Ha risposto: ${(ultimo.oggetto || ultimo.testo).slice(0, 120)}` }} fatto={() => setAgenda(false)} annulla={() => setAgenda(false)} />}
        </Finestra>
      </>);
    }}</Stati>);
}

function NuovoMessaggio({ conti, chiudi, fatto }) {
  const { org } = useOrg();
  const [v, setV] = useState({ conto: conti[0] ? `${conti[0].canale}|${conti[0].conto}` : '', a: '', oggetto: '', testo: '' }), [allegati, setAllegati] = useState([]), [errore, setErrore] = useState('');
  const manda = async e => {
    e.preventDefault(); setErrore('');
    const [canale, conto] = v.conto.split('|');
    try { await api(`/org/${org.slug}/posta/invia`, { metodo: 'POST', dati: { canale, conto, a: v.a, oggetto: v.oggetto, testo: v.testo, allegati } }); fatto(); } catch (x) { setErrore(x.message); }
  };
  if (!conti.length) return <p>Collega prima un account Gmail o Outlook in <Link a="/impostazioni">Impostazioni</Link>. Appelli e newsletter a tanti donatori si mandano da <Link a="/email">Email</Link>.</p>;
  return (
    <form className="modulo" onSubmit={manda}>
      <Campo etichetta="Da"><select value={v.conto} onChange={e => setV({ ...v, conto: e.target.value })}>{conti.map(c => <option key={c.canale + c.conto} value={`${c.canale}|${c.conto}`}>{c.conto} ({c.canale === 'gmail' ? 'Gmail' : 'Outlook'})</option>)}</select></Campo>
      <Campo etichetta="A" aiuto="Più indirizzi separati da virgola."><input value={v.a} onChange={e => setV({ ...v, a: e.target.value })} required /></Campo>
      <Campo etichetta="Oggetto"><input value={v.oggetto} onChange={e => setV({ ...v, oggetto: e.target.value })} required maxLength={300} /></Campo>
      <Campo etichetta="Testo"><textarea rows={8} value={v.testo} onChange={e => setV({ ...v, testo: e.target.value })} required /></Campo>
      <ScegliDocumenti scelti={allegati} cambia={setAllegati} />
      <Errore testo={errore} /><div className="modulo__azioni"><button className="btn btn--primario">Manda</button><button type="button" className="btn" onClick={chiudi}>Annulla</button></div>
    </form>);
}

function RisposteTipo() {
  const { org } = useOrg();
  const d = useDati(`/org/${org.slug}/risposte`);
  const vuota = { nome: '', testo: '', automatica: false, canali: [] };
  const [v, setV] = useState(vuota), [errore, setErrore] = useState('');
  const salva = async e => { e.preventDefault(); setErrore(''); try { await api(`/org/${org.slug}/risposte${v.id ? '/' + v.id : ''}`, { metodo: v.id ? 'PUT' : 'POST', dati: v }); setV(vuota); d.ricarica(); } catch (x) { setErrore(x.message); } };
  const togli = async r => { if (!confirm(`Togliere «${r.nome}»?`)) return; await api(`/org/${org.slug}/risposte/${r.id}`, { metodo: 'DELETE' }); d.ricarica(); };
  return (
    <div className="modulo">
      <ul className="allegati__lista">{(d.dati || []).map(r => <li key={r.id}><strong>{r.nome}</strong>{r.automatica ? <span className="tag">Automatica: {r.canali.join(', ')}</span> : null}
        <button type="button" className="btn btn--piccolo" onClick={() => setV({ ...r, automatica: !!r.automatica })}>Cambia</button><button type="button" className="btn btn--piccolo btn--testo" onClick={() => togli(r)}>Togli</button></li>)}</ul>
      <form className="modulo" onSubmit={salva}>
        <Campo etichetta="Nome"><input value={v.nome} onChange={e => setV({ ...v, nome: e.target.value })} required maxLength={100} placeholder="Grazie per la risposta" /></Campo>
        <Campo etichetta="Testo"><textarea rows={4} value={v.testo} onChange={e => setV({ ...v, testo: e.target.value })} required /></Campo>
        <label className="scelta"><input type="checkbox" checked={v.automatica} onChange={e => setV({ ...v, automatica: e.target.checked })} />Mandala da sola al primo messaggio di una conversazione</label>
        {v.automatica && <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Su quali canali</legend>
          {[['gmail', 'Gmail'], ['outlook', 'Outlook'], ['whatsapp', 'WhatsApp'], ['telegram', 'Telegram']].map(([k, n]) => <label key={k} className="scelta"><input type="checkbox" checked={v.canali.includes(k)} onChange={e => setV({ ...v, canali: e.target.checked ? [...v.canali, k] : v.canali.filter(x => x !== k) })} /><Logo di={k} />{n}</label>)}</fieldset>}
        <p className="tabella__meta">Mai a risposte automatiche, newsletter o indirizzi no-reply.</p>
        <Errore testo={errore} /><div className="modulo__azioni"><button className="btn btn--primario">{v.id ? 'Salva' : 'Aggiungi'}</button>{v.id && <button type="button" className="btn" onClick={() => setV(vuota)}>Annulla</button>}</div>
      </form>
    </div>);
}

export default function Inbox() {
  const { org } = useOrg();
  const puo = usePuoScrivere();
  const { parametri } = usePercorso();
  const g = k => parametri.get(k) || '';
  const canale = g('canale'), q = g('q'), motivo = g('motivo'), campagna = g('campagna'), archivio = g('archivio') === '1', filo = g('filo');
  const p = useDati(`/org/${org.slug}/posta?${new URLSearchParams({ ...(canale && { canale }), ...(g('conto') && { conto: g('conto') }), ...(q && { q }), ...(motivo && { motivo }), ...(campagna && { campagna }), ...(archivio && { archivio: '1' }) })}`);
  const conn = useDati(`/org/${org.slug}/connettori`, [org.slug]), campagne = useDati(`/org/${org.slug}/campagne`);
  const [aperta, setAperta] = useState(null), [stato, setStato] = useState('');
  const conti = p.dati?.conti || [];
  // Gli account email collegati, anche prima che arrivi il primo messaggio.
  const contiEmail = (conn.dati?.collegati || []).filter(c => /^(google|outlook):/.test(c.tipo)).map(c => ({ canale: c.tipo.startsWith('google:') ? 'gmail' : 'outlook', conto: c.email }));
  const aggiorna = async () => { setStato('Controllo la posta…'); try { const r = await api(`/org/${org.slug}/posta/aggiorna`, { metodo: 'POST' }); setStato([r.nuovi ? `${r.nuovi} messaggi nuovi.` : 'Nessun messaggio nuovo.', ...r.errori].join(' ')); p.ricarica(); } catch (x) { setStato(x.message); } };
  return (
    <>
      <Testata titolo="Inbox" sotto="Le risposte dei donatori e i messaggi da email, WhatsApp e Telegram, divisi per fonte e per motivo. Anche quelli delle altre app Jazz collegate."
        azioni={<><button type="button" className="btn" onClick={aggiorna}>Aggiorna</button>
          {puo && <><button type="button" className="btn" onClick={() => setAperta('risposte')}>Risposte tipo</button>
            <button type="button" className="btn btn--primario" onClick={() => setAperta('nuovo')}>Nuova email</button></>}</>} />
      {stato && <p className="nastro" role="status">{stato}</p>}
      {p.dati?.errori?.map(e => <p key={e} className="nastro">{e}</p>)}
      <div className="schede" role="tablist">{FONTI.map(([k, n]) => <button key={k} type="button" role="tab" className="scheda" aria-selected={canale === k} onClick={() => { impostaParametro('conto', ''); impostaParametro('canale', k); }}>{k && <Logo di={k === 'rete' ? 'app' : k} />}{n}</button>)}</div>
      <div className="vassoio">
        <Campo etichetta="Cerca"><input type="search" defaultValue={q} placeholder="Nome, oggetto, testo" onChange={e => impostaParametro('q', e.target.value)} /></Campo>
        {canale !== 'rete' && <Campo etichetta="Risponde a"><select value={motivo} onChange={e => impostaParametro('motivo', e.target.value)}>
          <option value="">Tutto</option>{Object.entries(MOTIVI_EMAIL).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>}
        {canale !== 'rete' && campagne.dati?.length > 0 && <Campo etichetta="Campagna"><select value={campagna} onChange={e => impostaParametro('campagna', e.target.value)}>
          <option value="">Tutte</option>{campagne.dati.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Campo>}
        {conti.filter(c => !canale || c.canale === canale).length > 1 && <Campo etichetta="Account"><select value={g('conto')} onChange={e => impostaParametro('conto', e.target.value)}>
          <option value="">Tutti</option>{conti.filter(c => !canale || c.canale === canale).map(c => <option key={c.canale + c.conto} value={c.conto}>{c.conto || c.canale}</option>)}</select></Campo>}
        {canale !== 'rete' && <label className="scelta"><input type="checkbox" checked={archivio} onChange={e => impostaParametro('archivio', e.target.checked ? '1' : '')} />Archivio</label>}
      </div>
      <div className={'posta' + (filo ? ' posta--aperta' : '')}>
        <div className="posta__elenco">
          <Stati stato={p} vuoto={null}>{d => !d.fili.length ? <div className="vuoto"><p>{q || canale || motivo || campagna ? 'Nessun messaggio con questi filtri.' : 'L\'inbox è vuota. Collega Gmail, Outlook, WhatsApp o Telegram in Impostazioni, Connessioni.'}</p></div> : (
            <ul className="fili">{d.fili.map(x => (
              <li key={x.filo}><button type="button" className={'filo' + (x.da_leggere ? ' filo--nuovo' : '')} aria-current={x.filo === filo || undefined} onClick={() => impostaParametro('filo', x.filo)}>
                <Logo di={x.app ? 'app' : x.fonte} />
                <span className="filo__chi">{x.persona || x.da_nome || x.da || (x.canale === 'jazz' ? 'Nota interna' : x.a) || 'Senza nome'}{x.n > 1 && <span className="tabella__meta"> {x.n}</span>}</span>
                <span className="filo__quando">{quando(x.data)}</span>
                <span className="filo__oggetto">{x.app && <span className="tag">{x.app}</span>} {x.motivo && <span className="tag">{x.campagna || MOTIVI_EMAIL[x.motivo] || x.motivo}</span>} {x.oggetto || x.testo.slice(0, 120)}</span>
                {x.da_leggere > 0 && <span className="filo__pallino" aria-label={`${x.da_leggere} da leggere`} />}
              </button></li>))}</ul>)}</Stati>
        </div>
        <div className="posta__filo">
          {filo ? <><button type="button" className="btn btn--piccolo btn--testo posta__indietro" onClick={() => impostaParametro('filo', '')}>‹ Torna all'elenco</button><Filo key={filo} f={filo} ricarica={p.ricarica} /></>
            : <div className="vuoto"><p>Scegli una conversazione.</p></div>}
        </div>
      </div>
      <Finestra aperta={aperta === 'nuovo'} chiudi={() => setAperta(null)} titolo="Nuova email" larga>{aperta === 'nuovo' && <NuovoMessaggio conti={contiEmail} chiudi={() => setAperta(null)} fatto={() => { setAperta(null); p.ricarica(); }} />}</Finestra>
      <Finestra aperta={aperta === 'risposte'} chiudi={() => setAperta(null)} titolo="Risposte tipo" larga>{aperta === 'risposte' && <RisposteTipo />}</Finestra>
    </>);
}
