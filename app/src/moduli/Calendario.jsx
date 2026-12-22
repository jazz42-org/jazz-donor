// Calendario del mese: chi chiamare e a che ora, scadenze, inizio e fine delle campagne, compleanni dei donatori.
// Si aggiunge un promemoria toccando un giorno. Lega "Chi contattare" e "Scadenze".
import { useState } from 'react';
import { Link, usePercorso, impostaParametro } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Finestra, oggiISO } from '../ui.jsx';
import { Promemoria } from './Oggi.jsx';

const GIORNI = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const TIPI = { contatto: 'Da contattare', fatto: 'Contattato', scadenza: 'Scadenza', campagna: 'Campagna', compleanno: 'Compleanno' };
const sposta = (mese, n) => { const [a, m] = mese.split('-').map(Number), d = new Date(Date.UTC(a, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };

export default function Calendario() {
  const { org } = useOrg();
  const { parametri } = usePercorso();
  const mese = parametri.get('mese') || oggiISO().slice(0, 7);
  const c = useDati(`/org/${org.slug}/calendario?mese=${mese}`);
  const [nuovo, setNuovo] = useState(null);
  const [a, m] = mese.split('-').map(Number);
  const primo = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7, giorni = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const celle = [...Array(primo).fill(null), ...Array.from({ length: giorni }, (_, i) => `${mese}-${String(i + 1).padStart(2, '0')}`)];
  return (
    <>
      <Testata titolo="Calendario" sotto="Chi chiamare e quando, scadenze, campagne e compleanni dei donatori. Tocca un giorno per mettere qualcuno in agenda."
        azioni={<>
          <button type="button" className="btn" onClick={() => impostaParametro('mese', sposta(mese, -1))} aria-label="Mese prima">‹</button>
          <strong className="calendario__mese">{MESI[m - 1]} {a}</strong>
          <button type="button" className="btn" onClick={() => impostaParametro('mese', sposta(mese, 1))} aria-label="Mese dopo">›</button>
          <button type="button" className="btn" onClick={() => impostaParametro('mese', '')}>Oggi</button></>} />
      <p className="calendario__legenda">{Object.entries(TIPI).map(([k, n]) => <span key={k} className={`evento evento--${k}`}>{n}</span>)}</p>
      <Stati stato={c} vuoto={null}>
        {d => (
          <div className="calendario" role="grid" aria-label={`${MESI[m - 1]} ${a}`}>
            {GIORNI.map(g => <div key={g} className="calendario__intestazione" role="columnheader">{g}</div>)}
            {celle.map((g, i) => g === null ? <div key={'v' + i} className="calendario__giorno calendario__giorno--vuoto" /> : (
              <div key={g} role="gridcell" className={'calendario__giorno' + (g === d.oggi ? ' calendario__giorno--oggi' : '')}>
                <Scrive><button type="button" className="calendario__numero" onClick={() => setNuovo(g)} aria-label={`Aggiungi un promemoria il ${+g.slice(8)} ${MESI[m - 1]}`}>{+g.slice(8)}</button></Scrive>
                {d.eventi.filter(e => e.data === g).map((e, j) => (
                  <Link key={j} a={e.a} className={`evento evento--${e.tipo}`} title={[e.titolo, e.sotto].filter(Boolean).join(': ')}>{e.ora && <b>{e.ora} </b>}{e.titolo}</Link>))}
              </div>))}
          </div>)}
      </Stati>
      <Finestra aperta={!!nuovo} chiudi={() => setNuovo(null)} titolo="Metti in agenda">{nuovo && <Promemoria p={{ quando: nuovo }} fatto={() => { setNuovo(null); c.ricarica(); }} annulla={() => setNuovo(null)} />}</Finestra>
    </>);
}
