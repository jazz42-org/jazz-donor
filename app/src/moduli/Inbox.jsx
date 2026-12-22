// Inbox: le risposte dei donatori e ogni messaggio da Gmail, Outlook, WhatsApp, Telegram, più le note della squadra.
// Divisa per cartella, per motivo (a quale email di JazzDonor si risponde: appello, newsletter, campagna...) e per casella (Gmail, Outlook, WhatsApp...).
// Le inbox delle altre app Jazz collegate (JazzAsso, JazzGrant) compaiono qui: si leggono e si risponde senza cambiare app.
// Presa da JazzAsso (moduli/Posta.jsx), senza AI.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Link, usePercorso, impostaParametro, vai } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, Finestra, Errore, usePuoScrivere, Disco, dataBreve, oggiISO } from '../ui.jsx';
import { Logo } from '../Loghi.jsx';
import { Promemoria } from './Oggi.jsx';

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

// Come la Inbox di JazzGrant: a sinistra cartelle, motivi e caselle; a destra l'elenco con le scelte in blocco, o la conversazione aperta.
const CARTELLE = [
  ['', 'Da rispondere', x => !x.app && !x.archiviato && x.verso === 'entra', 'Niente da rispondere. La posta si controlla ogni 5 minuti.'],
  ['risposte', 'Risposte', x => !x.app && !x.archiviato && x.verso !== 'entra', 'Qui restano le conversazioni a cui avete già risposto e le note della squadra.'],
  ['archiviate', 'Archiviate', x => !x.app && !!x.archiviato, 'Nessuna conversazione archiviata.'],
  ['rete', 'Altre app Jazz', x => !!x.app, 'Nessun messaggio dalle altre app Jazz. Si collegano in Impostazioni, Inbox collegate.'],
];
const VISTE = ['tipo'];
const CANALI = [['gmail', 'Gmail'], ['outlook', 'Outlook'], ['whatsapp', 'WhatsApp'], ['telegram', 'Telegram'], ['jazz', 'Note interne']];
const chi = x => x.persona || x.da_nome || x.da || (x.canale === 'jazz' ? 'Nota interna' : x.a) || 'Senza nome';
// Più filtri insieme, con una voce di cronologia: «indietro» torna all'elenco.
const apri = nuovi => { const p = new URLSearchParams(location.search); for (const [k, v] of Object.entries(nuovi)) v ? p.set(k, v) : p.delete(k); vai('/inbox' + (p.toString() ? '?' + p : '')); };

const Voce = ({ attiva, n, dentro, filtri, children }) => (
  <button type="button" className={'posta__cartella' + (dentro ? ' posta__cartella--dentro' : '')} aria-current={attiva ? 'true' : undefined} onClick={() => apri({ filo: '', ...(VISTE.includes(new URLSearchParams(location.search).get('cartella')) && { cartella: '' }), ...filtri })}>
    <span>{children}</span>{n > 0 && <span className="posta__n">{n}</span>}</button>);

function Elenco({ lista, cartella, ricarica }) {
  const { org } = useOrg();
  const puo = usePuoScrivere();
  const [scelte, setScelte] = useState([]), [errore, setErrore] = useState('');
  const [chiave, , , vuota] = cartella, ids = lista.filter(x => !x.app).map(x => x.filo), valide = scelte.filter(f => ids.includes(f)), ferma = !valide.length;
  const blocco = async no => {
    setErrore('');
    try { for (const f of valide) await api(`/org/${org.slug}/posta/filo/${encodeURIComponent(f)}/archivia`, { metodo: 'POST', dati: { no } }); setScelte([]); } catch (x) { setErrore(x.message); }
    ricarica();
  };
  if (!lista.length) return <div className="vuoto"><p>{vuota}</p></div>;
  return (
    <>
      {puo && ids.length > 0 && <div className="posta__blocco">
        <label className="posta__tutte"><input type="checkbox" checked={valide.length === ids.length} onChange={e => setScelte(e.target.checked ? ids : [])} /> {ferma ? 'Seleziona tutte' : valide.length === 1 ? 'Una selezionata' : `${valide.length} selezionate`}</label>
        {chiave === 'archiviate' ? <button type="button" className="btn btn--piccolo" disabled={ferma} onClick={() => blocco(true)}>Riporta in elenco</button>
          : <button type="button" className="btn btn--piccolo" disabled={ferma} onClick={() => blocco(false)}>Archivia</button>}
      </div>}
      <Errore testo={errore} />
      <ul className="posta__elenco">{lista.map(x => (
        <li key={x.filo}>{puo && !x.app ? <input type="checkbox" aria-label={`Seleziona la conversazione con ${chi(x)}`} checked={valide.includes(x.filo)} onChange={e => setScelte(e.target.checked ? [...valide, x.filo] : valide.filter(f => f !== x.filo))} /> : <span className="posta__senza-scelta" />}
          <button type="button" className={'posta__voce' + (x.da_leggere ? ' posta__voce--nuova' : '')} onClick={() => apri({ filo: x.filo })}>
            <span className="posta__testa"><span className="posta__da"><Logo di={x.app ? 'app' : x.fonte} />{chi(x)}</span><span className="tabella__meta">{quando(x.data)}</span></span>
            <span className="posta__oggetto">{x.oggetto || (x.testo || '').slice(0, 140)}</span>
            {x.oggetto && x.testo && <span className="posta__sintesi">{x.testo.slice(0, 160)}</span>}
            <span className="tags">{x.da_leggere > 0 && <span className="tag tag--attivo">{x.da_leggere === 1 ? 'Da leggere' : `${x.da_leggere} da leggere`}</span>}
              {x.app && <span className="tag">{x.app}</span>}{x.motivo && <span className="tag">Risponde a: {MOTIVI_EMAIL[x.motivo] || x.motivo}</span>}{x.campagna && <span className="tag">{x.campagna}</span>}
              {x.donatore ? <span className="tag tag--fatto">Donatore</span> : null}{x.n > 1 && <span className="tag">{x.n} messaggi</span>}</span>
          </button></li>))}</ul>
    </>);
}

export default function Inbox() {
  const { org } = useOrg();
  const puo = usePuoScrivere();
  const { parametri } = usePercorso();
  const g = k => parametri.get(k) || '';
  const vista = g('cartella'), motivo = g('motivo'), campagna = g('campagna'), canale = g('canale'), conto = g('conto'), filo = g('filo'), q = g('q');
  const p = useDati(`/org/${org.slug}/posta?tutti=1${q ? '&q=' + encodeURIComponent(q) : ''}`, [org.slug, q]);
  const conn = useDati(`/org/${org.slug}/connettori`, [org.slug]);
  // Ogni 3 minuti, e solo se la scheda è in primo piano: ogni ricarica legge tutti i fili dell'ente.
  useEffect(() => { const t = setInterval(() => document.visibilityState === 'visible' && p.ricarica(), 180_000); return () => clearInterval(t); }, [p.ricarica]);
  const [nuova, setNuova] = useState(false);
  // Gli account email collegati, anche prima che arrivi il primo messaggio.
  const contiEmail = (conn.dati?.collegati || []).filter(c => /^(google|outlook):/.test(c.tipo)).map(c => ({ canale: c.tipo.startsWith('google:') ? 'gmail' : 'outlook', conto: c.email }));
  const collegamenti = '/impostazioni';
  return (
    <>
      <Testata titolo="Inbox" sotto="Le risposte dei donatori e i messaggi da email, WhatsApp e Telegram, divisi per cartella, per motivo e per casella. Anche quelli delle altre app Jazz collegate."
        azioni={<><Link a={collegamenti} className="btn">Caselle collegate</Link>{puo && <button type="button" className="btn btn--primario" onClick={() => setNuova(true)}>Nuova email</button>}</>} />
      {p.dati?.errori?.map(e => <p key={e} className="nastro">{e}</p>)}
      <Stati stato={p} vuoto={null}>
        {s => {
          const tutti = s.fili, collegata = contiEmail.length > 0 || (conn.dati?.collegati || []).length > 0;
          if (!collegata && !tutti.length && !q && !VISTE.includes(vista)) return <div className="vuoto"><p>Nessuna casella da leggere. Collega Gmail, Outlook, WhatsApp o Telegram: le risposte dei donatori arrivano qui.</p>
            <div className="zona__azioni"><Link a={collegamenti} className="btn btn--primario">Vai ai collegamenti</Link><button type="button" className="btn" onClick={() => apri({ cartella: 'tipo' })}>Risposte tipo</button></div></div>;
          const cartella = CARTELLE.find(c => c[0] === vista) || CARTELLE[0];
          const filtra = x => (!motivo || (motivo === 'altro' ? !x.motivo && !x.app : x.motivo === motivo)) && (!campagna || String(x.campagna_id) === campagna) && (!canale || (!x.app && x.fonte === canale)) && (!conto || x.conto_filo === conto);
          const inCartella = c => tutti.filter(x => c[2](x) && filtra(x));
          const daFare = f => tutti.filter(x => CARTELLE[0][2](x) && f(x)).length;
          const motivi = Object.keys(MOTIVI_EMAIL).filter(k => k === motivo || tutti.some(x => k === 'altro' ? !x.motivo && !x.app : x.motivo === k));
          const campagne = [...new Map(tutti.filter(x => x.campagna_id).map(x => [String(x.campagna_id), x.campagna])).entries()];
          const conti = [...new Map([...s.conti.filter(c => c.conto), ...contiEmail].map(c => [c.canale + '|' + c.conto, c])).values()];
          const canali = CANALI.filter(([k]) => k === canale || tutti.some(x => !x.app && x.fonte === k) || conti.some(c => c.canale === k));
          const fuori = VISTE.includes(vista);
          return (
            <div className={'posta' + (filo ? ' posta--aperta' : '')}>
              <nav className="posta__nav" aria-label="Cartelle, motivi e caselle">
                <div>{CARTELLE.map(c => <Voce key={c[0]} attiva={cartella === c && !fuori} n={inCartella(c).length} filtri={{ cartella: c[0] }}>{c[0] === 'rete' && <Disco className="jazz__disco" />}{c[1]}</Voce>)}</div>
                <div><p className="posta__gruppo">Risponde a</p>
                  <Voce attiva={!motivo && !campagna && !fuori} n={daFare(() => true)} filtri={{ motivo: '', campagna: '' }}>Tutto</Voce>
                  {motivi.map(k => <Voce key={k} attiva={motivo === k && !fuori} n={daFare(x => k === 'altro' ? !x.motivo : x.motivo === k)} filtri={{ motivo: k, campagna: '' }}>{MOTIVI_EMAIL[k]}</Voce>)}
                  {campagne.map(([id, nome]) => <Voce key={id} dentro attiva={campagna === id && !fuori} n={daFare(x => String(x.campagna_id) === id)} filtri={{ campagna: id, motivo: '' }}>{nome}</Voce>)}</div>
                <div><p className="posta__gruppo">Caselle</p>
                  <Voce attiva={!canale && !fuori} n={daFare(() => true)} filtri={{ canale: '', conto: '' }}>Tutte insieme</Voce>
                  {canali.map(([k, n]) => <div key={k}>
                    <Voce attiva={canale === k && !conto && !fuori} n={daFare(x => x.fonte === k)} filtri={{ canale: k, conto: '' }}><Logo di={k} />{n}</Voce>
                    {conti.filter(c => c.canale === k).map(c => <Voce key={c.conto} dentro attiva={canale === k && conto === c.conto && !fuori} n={daFare(x => x.fonte === k && x.conto_filo === c.conto)} filtri={{ canale: k, conto: c.conto }}>{c.conto}</Voce>)}</div>)}</div>
                <div><Voce attiva={vista === 'tipo'} filtri={{ cartella: 'tipo' }}>Risposte tipo</Voce></div>
              </nav>
              <div className="posta__corpo">
                {filo ? <section className="posta__aperta"><p><button type="button" className="btn btn--testo btn--piccolo" onClick={() => history.length > 1 ? history.back() : apri({ filo: '' })}>‹ Torna all'elenco</button></p><Filo key={filo} f={filo} ricarica={p.ricarica} /></section>
                  : vista === 'tipo' ? <section className="posta__aperta" aria-labelledby="tipo-titolo"><h2 id="tipo-titolo">Risposte tipo</h2><RisposteTipo /></section>
                  : <><input type="search" className="posta__cerca" aria-label="Cerca nella Inbox" placeholder="Cerca per nome, oggetto o testo" defaultValue={q} onChange={e => impostaParametro('q', e.target.value)} />
                    <Elenco key={[vista, motivo, campagna, canale, conto].join()} lista={inCartella(cartella)} cartella={q ? [...cartella.slice(0, 3), 'Nessun messaggio con «' + q + '».'] : cartella} ricarica={p.ricarica} /></>}
              </div>
            </div>);
        }}
      </Stati>
      <Finestra aperta={nuova} chiudi={() => setNuova(false)} titolo="Nuova email" larga>{nuova && <NuovoMessaggio conti={contiEmail} chiudi={() => setNuova(false)} fatto={() => { setNuova(false); p.ricarica(); }} />}</Finestra>
    </>);
}
