// Il guscio di JazzDonor (preso da JazzAsso): accesso, barra laterale, pagina. La pagina di opposizione è pubblica.
import { useEffect, useRef, useState } from 'react';
import { Link, usePercorso, vai } from './router.jsx';
import { api } from './api.js';
import { OrgProvider, IoProvider, useOrg, useDati, Stati, Disco, Logo, Campo, CampoPassword, useModulo, Errore, Invia } from './ui.jsx';
import Inbox from './moduli/Inbox.jsx';
import Oggi from './moduli/Oggi.jsx';
import CercaDonatori from './moduli/CercaDonatori.jsx';
import Donatori from './moduli/Donatori.jsx';
import Donazioni from './moduli/Donazioni.jsx';
import Campagne from './moduli/Campagne.jsx';
import Scadenze from './moduli/Scadenze.jsx';
import Calendario from './moduli/Calendario.jsx';
import { dataBreve } from './ui.jsx';
import Ade from './moduli/Ade.jsx';
import CinqueMille from './moduli/CinqueMille.jsx';
import Email from './moduli/Email.jsx';
import Ente, { NuovoEnte } from './moduli/Ente.jsx';
import Impostazioni from './moduli/Impostazioni.jsx';
import Stampa from './moduli/Stampa.jsx';
import Opposizione from './moduli/Opposizione.jsx';
import PaginaCampagna from './moduli/PaginaCampagna.jsx';
import './styles/accesso.css';

const CATALOGO = 'JAZZ ———'; // il numero si assegna quando l'app esce (regola del DESIGN.md comune)
const SEZIONI = [
  { a: '/inbox', nome: 'Inbox', C: Inbox, i: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5' },
  { a: '/oggi', nome: 'Chi contattare', C: Oggi, i: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2' },
  { a: '/cerca-donatori', nome: 'Cerca donatori', C: CercaDonatori, i: 'M10 4a6 6 0 1 0 0 12a6 6 0 1 0 0-12M14.5 14.5L20 20M10 7v6M7 10h6' },
  { a: '/donatori', nome: 'Donatori', C: Donatori, i: 'M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 1 0 0 7M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14c2 .8 3 3 3 6' },
  { a: '/donazioni', nome: 'Donazioni e ricevute', C: Donazioni, i: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6' },
  { a: '/campagne', nome: 'Campagne', C: Campagne, i: 'M4 20V5M4 5h12l-2 4 2 4H4' },
  { a: '/calendario', nome: 'Calendario', C: Calendario, i: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2' },
  { a: '/scadenze', nome: 'Scadenze', C: Scadenze, i: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
  { a: '/ade', nome: 'Agenzia delle Entrate', C: Ade, i: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5' },
  { a: '/cinque-mille', nome: '5 per mille', C: CinqueMille, i: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M9 9h.01M15 15h.01M15 9l-6 6' },
  { a: '/email', nome: 'Email', C: Email, i: 'M3 6h18v12H3zM3 7l9 6 9-6' },
  { a: '/ente', nome: 'Ente', C: Ente, i: 'M4 21V5l8-2v18M12 9h8v12M8 8v1M8 12v1M8 16v1M16 13v1M16 17v1M3 21h18' },
];
const IMPOSTAZIONI = { a: '/impostazioni', nome: 'Impostazioni', C: Impostazioni, i: 'M9.9 5.3L10.2 2.6L13.8 2.6L14.1 5.3L15.3 5.8L17.4 4.1L19.9 6.6L18.2 8.7L18.7 9.9L21.4 10.2L21.4 13.8L18.7 14.1L18.2 15.3L19.9 17.4L17.4 19.9L15.3 18.2L14.1 18.7L13.8 21.4L10.2 21.4L9.9 18.7L8.7 18.2L6.6 19.9L4.1 17.4L5.8 15.3L5.3 14.1L2.6 13.8L2.6 10.2L5.3 9.9L5.8 8.7L4.1 6.6L6.6 4.1L8.7 5.8zM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6' }; // ingranaggio, come JazzGrant
// Parole che portano a una pagina anche se non sono nel suo nome.
const ALTRE = { '/inbox': 'posta risposte messaggi gmail outlook whatsapp telegram conversazioni', '/oggi': 'agenda telefonate promemoria richiamare suggeriti', '/cerca-donatori': 'prospect nuovi potenziali vicini aziende fondazioni fonti aperte wikidata opencorporates', '/donatori': 'persone aziende contatti rubrica doppioni importa excel', '/donazioni': 'ricevute doni bonifici',
  '/campagne': 'raccolte eventi banchetti volontari', '/calendario': 'agenda mese giorno', '/scadenze': 'date termini', '/ade': 'agenzia entrate dichiarazione precompilata file',
  '/cinque-mille': '5x1000 rendiconto', '/email': 'posta newsletter appelli ringraziamenti', '/ente': 'statuto firma deleghe logo iban documenti pif', '/impostazioni': 'utenti inviti ruoli rubrica fonti password tema' };
const semplice = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const combacia = (q, testo) => { const p = semplice(testo).split(/[^a-z0-9]+/), w = semplice(q).split(/[^a-z0-9]+/).filter(Boolean); return w.length > 0 && w.every(x => p.some(y => y.startsWith(x))); };
const fuori = e => { const r = e.currentTarget.getBoundingClientRect(); return e.target === e.currentTarget && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };

// Ctrl K: si scrive e si cerca ovunque nell'ente: pagine, donatori, campagne, ricevute, agenda, documenti (come JazzGrant).
function Cerca({ dialogo, sezioni }) {
  const { org } = useOrg();
  const [q, setQ] = useState(''), [attiva, setAttiva] = useState(0), [trovati, setTrovati] = useState({ t: '', lista: [] });
  const t = q.trim().toLowerCase();
  useEffect(() => {
    if (t.length < 2 || !org) return;
    let vale = true;
    const fine = lista => { if (vale) { setTrovati({ t, lista }); setAttiva(0); } };
    const attesa = setTimeout(() => api(`/org/${org.slug}/cerca?q=` + encodeURIComponent(t)).then(fine, e => fine([{ errore: e.message }])), 200);
    return () => { vale = false; clearTimeout(attesa); };
  }, [t, org?.slug]);
  const cerco = t.length > 1 && trovati.t !== t, errore = trovati.lista[0]?.errore;
  const voci = [...sezioni.filter(s => !t || combacia(t, s.nome + ' ' + (ALTRE[s.a] || ''))).map(s => ({ gruppo: 'Pagine', nome: s.nome, a: s.a })),
    ...(t.length < 2 || errore ? [] : trovati.lista)];
  const esegui = v => { dialogo.current.close(); setQ(''); vai(v.a); };
  const i = Math.min(attiva, voci.length - 1), idVoce = n => 'cerca-voce-' + n;
  useEffect(() => { document.getElementById(idVoce(i))?.scrollIntoView({ block: 'nearest' }); }, [i]);
  const tasti = e => { const n = voci.length; if (!n) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setAttiva((i + 1) % n); } else if (e.key === 'ArrowUp') { e.preventDefault(); setAttiva((i - 1 + n) % n); } };
  return (
    <dialog ref={dialogo} className="finestra cerca" aria-label="Cerca" onPointerDown={e => { e.currentTarget.premuto = fuori(e); }} onClick={e => { if (e.currentTarget.premuto && fuori(e)) e.currentTarget.close(); }}
      onClose={() => { setQ(''); setAttiva(0); }}>
      <form onSubmit={e => { e.preventDefault(); if (voci[i] && !cerco) esegui(voci[i]); }}>
        <input type="text" className="cerca__campo" value={q} onChange={e => { setQ(e.target.value); setAttiva(0); }} onKeyDown={tasti} placeholder="Cerca un donatore, una campagna, una ricevuta (12/2026), un documento…"
          aria-label="Cerca ovunque" role="combobox" aria-expanded={voci.length > 0} aria-controls="cerca-lista" aria-autocomplete="list" aria-activedescendant={voci.length ? idVoce(i) : undefined} autoComplete="off" />
      </form>
      <div id="cerca-lista" role="listbox" aria-label="Risultati">
        {t.length > 1 && <p className="cerca__esito" role="status">{cerco ? 'Cerco…' : errore || (voci.length ? '' : `Niente con «${q.trim()}» tra donatori, campagne, ricevute, agenda e documenti.`)}</p>}
        {[...new Set(voci.map(v => v.gruppo))].map(g => (
          <div key={g} role="group" aria-label={g}>
            <p className="cerca__gruppo">{g}</p>
            {voci.map((v, n) => v.gruppo === g && <div key={n} id={idVoce(n)} role="option" aria-selected={n === i} className="cerca__voce"
              onMouseMove={() => setAttiva(n)} onMouseDown={e => e.preventDefault()} onClick={() => esegui(v)}><span className="cerca__nome">{v.nome}</span>{(v.sotto || v.data) && <span className="cerca__sotto">{[v.sotto, dataBreve(v.data)].filter(Boolean).join(', ')}</span>}</div>)}
          </div>))}
      </div>
    </dialog>);
}

const Icona = ({ d }) => <svg className="icona" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

export function PaginaAccesso({ titolo, sotto, children }) {
  return (
    <main className="accesso">
      <div className="accesso__copertina" aria-hidden="true"><Disco className="accesso__grande" /></div>
      <div className="accesso__foglio">
        <p className="accesso__marchio"><Disco className="accesso__disco" /><span>JazzDonor</span><span className="catalogo">{CATALOGO}</span></p>
        <h1>{titolo}</h1>
        {sotto && <p className="accesso__sotto">{sotto}</p>}
        {children}
      </div>
    </main>);
}
const ricarica = () => { location.href = '/'; };

function Accesso({ primo, codice }) {
  const invito = new URLSearchParams(location.search).get('t');
  const m = useModulo({ resta: true }, async v => {
    if (!primo && !invito) { await api('/auth/entra', { metodo: 'POST', dati: v }); return ricarica(); }
    if (v.password !== v.conferma) throw new Error('Le due password non sono uguali.');
    await api(primo ? '/auth/primo' : '/auth/invito', { metodo: 'POST', dati: { ...v, token: invito } });
    ricarica();
  });
  const nuova = primo || invito;
  return (
    <PaginaAccesso titolo={primo ? 'Crea il primo account' : invito ? 'Accetta l\'invito' : 'Entra'}
      sotto={primo ? "Sarai l'amministratore: potrai creare gli enti e invitare le altre persone." : invito ? 'Scegli il tuo nome e una password.' : 'Donatori, donazioni, ricevute e 5 per mille del tuo ente.'}>
      <form className="accesso__modulo" onSubmit={m.manda}>
        {nuova && <Campo etichetta="Nome e cognome"><input {...m.campo('nome', { required: true, autoComplete: 'name' })} /></Campo>}
        {primo && codice && <Campo etichetta="Codice di installazione" aiuto="È il SEGRETO che hai messo con wrangler secret put: così solo chi ha installato JazzDonor crea l'amministratore."><input {...m.campo('codice', { required: true, type: 'password', autoComplete: 'off' })} /></Campo>}
        {!invito && <Campo etichetta="Email"><input {...m.campo('email', { type: 'email', required: true, autoComplete: 'email' })} /></Campo>}
        <CampoPassword etichetta="Password" aiuto={nuova ? 'Almeno 12 caratteri.' : ''} {...m.campo('password', { required: true, minLength: nuova ? 12 : undefined, autoComplete: nuova ? 'new-password' : 'current-password' })} />
        {nuova && <CampoPassword etichetta="Conferma la password" {...m.campo('conferma', { required: true, autoComplete: 'new-password' })} />}
        {!nuova && <label className="accesso__spunta"><input {...m.spunta('resta')} /> Resta connesso per 30 giorni</label>}
        <Errore testo={m.errore} />
        <Invia attesa={m.attesa}>{nuova ? 'Crea e entra' : 'Entra'}</Invia>
      </form>
    </PaginaAccesso>);
}

function Spazio({ io }) {
  const { org, elenco, scegli } = useOrg();
  const [aperto, setAperto] = useState(false);
  const radice = useRef(null);
  useEffect(() => {
    if (!aperto) return;
    const fuori = e => { if (!radice.current?.contains(e.target)) setAperto(false); };
    const tasto = e => { if (e.key === 'Escape') setAperto(false); };
    document.addEventListener('pointerdown', fuori); document.addEventListener('keydown', tasto);
    return () => { document.removeEventListener('pointerdown', fuori); document.removeEventListener('keydown', tasto); };
  }, [aperto]);
  const esci = async () => { await api('/auth/esci', { metodo: 'POST' }).catch(() => {}); ricarica(); };
  return (
    <div className="spazio" ref={radice}>
      <button type="button" className="spazio__pulsante" aria-expanded={aperto} aria-controls="spazio-menu" onClick={() => setAperto(!aperto)}>
        <Disco className="spazio__disco" /><span className="spazio__nome">Jazz<small>{org?.logo && <Logo org={org} className="logo" />}{org?.nome || 'Nessun ente'}</small></span>
        <svg className="icona" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5" /></svg></button>
      <div className="spazio__menu" id="spazio-menu" hidden={!aperto}>
        {elenco.dati?.length > 0 && <label className="campo"><span className="campo__etichetta">Ente su cui lavori</span>
          <select value={org?.slug || ''} onChange={e => { scegli(e.target.value); setAperto(false); }}>
            {elenco.dati.map(o => <option key={o.slug} value={o.slug}>{o.nome}</option>)}</select></label>}
        {io.ruolo === 'admin' && <Link a="/ente/nuovo" className="btn btn--piccolo" onClick={() => setAperto(false)}>Aggiungi un ente</Link>}
        <div className="utente"><span className="utente__nome">{io.nome}</span><button type="button" className="btn btn--testo btn--piccolo" onClick={esci}>Esci</button></div>
      </div>
    </div>);
}

function Barra({ io, sez, apriCerca }) {
  const [aperta, setAperta] = useState(false);
  const { percorso } = usePercorso();
  useEffect(() => setAperta(false), [percorso]);
  return (
    <aside className="barra" aria-label="JazzDonor">
      <div className="barra__testa">
        <Spazio io={io} />
        <button type="button" className="barra__menu" aria-expanded={aperta} aria-controls="barra-corpo" onClick={() => setAperta(!aperta)}>
          <Icona d="M4 7h16M4 12h16M4 17h16" /><span className="visually-hidden">Menu</span></button>
      </div>
      <div className="barra__corpo" id="barra-corpo" data-aperta={aperta}>
        <Link a="/oggi" className="voce voce--app"><Disco className="voce__disco" />Donor<span className="catalogo">{CATALOGO}</span></Link>
        <button type="button" className="voce" onClick={apriCerca}><Icona d="M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M15.5 15.5L20 20" />Cerca<kbd>Ctrl K</kbd></button>
        <nav className="viste" aria-label="Viste di JazzDonor">
          {SEZIONI.map(s => <Link key={s.a} a={s.a} className="voce" aria-current={s === sez ? 'page' : undefined}><Icona d={s.i} />{s.nome}</Link>)}
        </nav>
        <div className="barra__piede">
          <Link a="/impostazioni" className="voce" aria-current={sez === IMPOSTAZIONI ? 'page' : undefined}><Icona d={IMPOSTAZIONI.i} />Impostazioni</Link>
        </div>
      </div>
    </aside>);
}

function Guscio({ io }) {
  const { percorso } = usePercorso();
  const { org, elenco } = useOrg();
  const cerca = useRef(null);
  useEffect(() => {
    const tasti = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && cerca.current) { e.preventDefault(); if (!cerca.current.open) cerca.current.showModal(); } };
    addEventListener('keydown', tasti); return () => removeEventListener('keydown', tasti);
  }, []);
  if (elenco.caricamento && !elenco.dati) return null;
  if (!org || percorso === '/ente/nuovo') return (
    <main className="contenuto"><div className="pagina">
      {io.ruolo === 'admin' ? <NuovoEnte primo={!org} /> : <div className="vuoto"><p>Nessun ente assegnato al tuo account: chiedilo all'amministratore.</p></div>}
    </div></main>);
  if (percorso.startsWith('/stampa/')) return <Stampa />;
  const sez = (percorso.startsWith('/impostazioni') && IMPOSTAZIONI) || SEZIONI.find(s => percorso.startsWith(s.a)) || SEZIONI[0];
  const sezioni = [...SEZIONI, IMPOSTAZIONI];
  return (
    <div className="guscio">
      <a className="salta" href="#contenuto">Vai al contenuto</a>
      <Barra io={io} sez={sez} apriCerca={() => cerca.current?.showModal()} />
      <Cerca dialogo={cerca} sezioni={sezioni} />
      <div className="app">
        <header className="barra-alta">
          <nav className="percorso" aria-label="Percorso"><span>Jazz</span><span aria-hidden="true">/</span><Link a="/oggi">Donor</Link><span aria-hidden="true">/</span><span aria-current="page">{sez.nome}</span></nav>
        </header>
        {io.ruolo === 'lettore' && <p className="nastro" role="status">Hai accesso in sola lettura: puoi guardare tutto, ma non cambiare nulla.</p>}
        <main id="contenuto" className="contenuto"><div className="pagina"><sez.C key={org.slug} /></div></main>
      </div>
    </div>);
}

export default function App() {
  const { percorso } = usePercorso();
  if (percorso === '/opposizione') return <Opposizione />;
  if (percorso.startsWith('/c/')) return <PaginaCampagna />;
  return <ConAccesso percorso={percorso} />;
}
function ConAccesso({ percorso }) {
  const io = useDati('/auth/io');
  useEffect(() => { if (io.dati?.utente && percorso === '/') vai('/oggi', { sostituisci: true }); }, [io.dati, percorso]);
  if (!io.dati) return <main className="contenuto"><div className="pagina"><Stati stato={io} righe={3} vuoto={null}>{() => null}</Stati></div></main>;
  if (!io.dati.utente) return <Accesso primo={io.dati.primo} codice={io.dati.codice} />;
  return <IoProvider value={io.dati.utente}><OrgProvider><Guscio io={io.dati.utente} /></OrgProvider></IoProvider>;
}
