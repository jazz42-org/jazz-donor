// Pagina pubblica del link nelle email: il donatore smette di ricevere appelli e newsletter con un clic (art. 21 GDPR).
import { useState } from 'react';
import { api } from '../api.js';
import { useDati, Stati } from '../ui.jsx';
import { PaginaAccesso } from '../App.jsx';

export default function Opposizione() {
  const t = new URLSearchParams(location.search).get('t') || '';
  const s = useDati(t ? `/opposizione/${encodeURIComponent(t)}` : null);
  const [fatto, setFatto] = useState(false), [errore, setErrore] = useState('');
  const conferma = async () => { try { await api(`/opposizione/${encodeURIComponent(t)}`, { metodo: 'POST' }); setFatto(true); } catch (e) { setErrore(e.message); } };
  return (
    <PaginaAccesso titolo="Non ricevere più email" sotto="Smetterai di ricevere appelli e newsletter. Le ricevute delle tue donazioni continueranno ad arrivare.">
      {!t ? <p>Link non valido.</p> : <Stati stato={s} righe={2} vuoto={<p>Link non valido.</p>}>
        {d => fatto || d.opposto_marketing ? <p role="status">Fatto: {d.ente} non ti manderà più appelli né newsletter.</p>
          : <><p>Ente: <strong>{d.ente}</strong></p><button type="button" className="btn btn--primario" onClick={conferma}>Conferma</button>{errore && <p className="errore-campo">{errore}</p>}</>}
      </Stati>}
    </PaginaAccesso>);
}
