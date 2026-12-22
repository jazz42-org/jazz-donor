// Donazioni dell'anno con le ricevute: nuova donazione, ricevuta da stampare o mandare, annullamento.
import { useState } from 'react';
import { api } from '../api.js';
import { Link, usePercorso, impostaParametro } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, Finestra, useModulo, Errore, Invia, dataBreve, euro, oggiISO } from '../ui.jsx';

export const METODI = { bonifico: 'Bonifico', carta: 'Carta', paypal: 'PayPal', satispay: 'Satispay', assegno: 'Assegno', contanti: 'Contanti', altro: 'Altro' };

export function NuovaDonazione({ donatoreId, fatto, annulla }) {
  const { org } = useOrg();
  const donatori = useDati(donatoreId ? null : `/org/${org.slug}/donatori`);
  const campagne = useDati(`/org/${org.slug}/campagne`);
  const [avviso, setAvviso] = useState('');
  const m = useModulo({ data: oggiISO(), metodo: 'bonifico', ricevuta: true, donatore_id: donatoreId || '' }, async v => {
    const r = await api(`/org/${org.slug}/donazioni`, { metodo: 'POST', dati: v });
    if (r.avviso) alert(r.avviso);
    setAvviso(''); fatto(r);
  });
  return (
    <form className="modulo foglio" onSubmit={m.manda}>
      {!donatoreId && <Campo etichetta="Donatore" aiuto={donatori.dati && !donatori.dati.length ? 'Aggiungi prima il donatore.' : ''}>
        <select {...m.campo('donatore_id', { required: true })}><option value="">Scegli…</option>
          {(donatori.dati || []).map(d => <option key={d.id} value={d.id}>{d.tipo === 'azienda' ? d.ragione_sociale : `${d.cognome} ${d.nome}`.trim()}</option>)}</select></Campo>}
      <div className="griglia-campi">
        <Campo etichetta="Importo (€)"><input {...m.campo('importo', { inputMode: 'decimal', required: true, placeholder: '25,00' })} /></Campo>
        <Campo etichetta="Data del dono"><input {...m.campo('data', { type: 'date', required: true })} /></Campo>
        <Campo etichetta="Metodo" aiuto={m.v.metodo === 'contanti' ? 'In contanti non dà diritto a detrazioni o deduzioni.' : ''}>
          <select {...m.campo('metodo')}>{Object.entries(METODI).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
        <Campo etichetta="Campagna"><select {...m.campo('campagna_id')}><option value="">Nessuna</option>{(campagne.dati || []).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Campo>
      </div>
      <div className="griglia-campi">
        <Campo etichetta="Luogo" aiuto="Dove è avvenuto: piazza, via, evento."><input {...m.campo('luogo', { maxLength: 200, placeholder: 'Piazza Castello' })} /></Campo>
        <Campo etichetta="Città"><input {...m.campo('citta', { maxLength: 100 })} /></Campo>
        <Campo etichetta="Nazione"><input {...m.campo('nazione', { maxLength: 60, placeholder: 'Italia' })} /></Campo>
      </div>
      <label className="scelta"><input {...m.spunta('ricevuta')} />Crea la ricevuta numerata</label>
      <Campo etichetta="Note"><input {...m.campo('note', { maxLength: 500 })} /></Campo>
      {avviso && <p className="nastro">{avviso}</p>}
      <Errore testo={m.errore} />
      <div className="modulo__azioni"><Invia attesa={m.attesa}>Registra</Invia>{annulla && <button type="button" className="btn" onClick={annulla}>Annulla</button>}</div>
    </form>);
}

export default function Donazioni() {
  const { org } = useOrg();
  const { parametri } = usePercorso();
  const anno = +(parametri.get('anno') || oggiISO().slice(0, 4));
  const l = useDati(`/org/${org.slug}/donazioni?anno=${anno}`);
  const [nuova, setNuova] = useState(false);
  const annulla = async x => { if (!confirm(`Annullare la ricevuta ${x.ricevuta ? `n. ${x.ricevuta}/${anno}` : ''}? Il numero non verrà riusato.`)) return; await api(`/org/${org.slug}/donazioni/${x.id}/annulla`, { metodo: 'POST' }); l.ricarica(); };
  const manda = async (x, tipo) => {
    try {
      const a = await api(`/org/${org.slug}/email/anteprima`, { metodo: 'POST', dati: { tipo, donazione_id: x.id } });
      if (!a.riceve.length) return alert(`Non si può mandare: ${a.esclusi[0]?.motivo}.`);
      if (!confirm(`Mandare ${tipo === 'ricevuta' ? 'la ricevuta' : 'il ringraziamento'} a ${a.riceve[0].email}?`)) return;
      const r = await api(`/org/${org.slug}/email/invia`, { metodo: 'POST', dati: { tipo, donazione_id: x.id } });
      alert(r.inviata ? 'Email inviata.' : r.prova ? 'Nessun fornitore di email configurato: l\'email è salvata in prova nell\'archivio.' : 'Invio non riuscito: guarda l\'archivio delle email.');
      l.ricarica();
    } catch (e) { alert(e.message); }
  };
  const totale = (l.dati || []).filter(x => !x.annullata).reduce((t, x) => t + x.importo_cent, 0);
  return (
    <>
      <Testata titolo="Donazioni e ricevute" sotto="Le ricevute sono numerate per anno e non si cancellano: si annullano."
        azioni={<><label className="campo campo--riga"><span className="campo__etichetta">Anno</span>
          <select value={anno} onChange={e => impostaParametro('anno', e.target.value)}>{Array.from({ length: 6 }, (_, i) => +oggiISO().slice(0, 4) + 1 - i).map(a => <option key={a}>{a}</option>)}</select></label>
          <Scrive><button type="button" className="btn btn--primario" onClick={() => setNuova(true)}>Nuova donazione</button></Scrive></>} />
      <Stati stato={l} vuoto={<p>Nessuna donazione nel {anno}.</p>}>
        {lista => (<>
          <p className="conta">{lista.filter(x => !x.annullata).length} donazioni, {euro(totale)}</p>
          <table className="tabella">
            <thead><tr><th className="num">N.</th><th>Data</th><th>Donatore</th><th className="num">Importo</th><th>Metodo</th><th><span className="visually-hidden">Azioni</span></th></tr></thead>
            <tbody>{lista.map(x => (
              <tr key={x.id} className={x.annullata ? 'riga--spenta' : ''}>
                <td className="num">{x.ricevuta ? `${x.ricevuta}/${anno}` : '—'}</td><td>{dataBreve(x.data)}</td>
                <td>{x.chi}{(x.campagna || x.luogo || x.citta) && <span className="tabella__meta">{[x.campagna, x.luogo, x.citta, x.nazione].filter(Boolean).join(' · ')}</span>}</td><td className="num">{euro(x.importo_cent)}</td>
                <td>{METODI[x.metodo]}{!x.tracciabile && <span className="tabella__meta">Non agevolabile</span>}{x.annullata ? <span className="tabella__meta">Annullata</span> : ''}{!x.annullata && x.ringraziato ? <span className="tabella__meta">Ringraziato</span> : ''}</td>
                <td className="azioni">{!x.annullata && <>
                  {x.ricevuta && <Link a={`/stampa/ricevuta/${x.id}`} className="btn btn--piccolo">Ricevuta</Link>}
                  <Scrive>{x.ricevuta && <button type="button" className="btn btn--piccolo" onClick={() => manda(x, 'ricevuta')}>Manda</button>}
                    {!x.ringraziato && <button type="button" className="btn btn--piccolo" onClick={() => manda(x, 'ringraziamento')}>Ringrazia</button>}
                    <button type="button" className="btn btn--piccolo btn--testo" onClick={() => annulla(x)}>Annulla</button></Scrive></>}</td>
              </tr>))}</tbody>
          </table></>)}
      </Stati>
      <Finestra aperta={nuova} chiudi={() => setNuova(false)} titolo="Nuova donazione">{nuova && <NuovaDonazione fatto={() => { setNuova(false); l.ricarica(); }} annulla={() => setNuova(false)} />}</Finestra>
    </>);
}
