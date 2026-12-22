// Pagina web pubblica di una campagna (/c/ente/campagna): a cosa servono i soldi, a che punto è la raccolta, come donare, modulo per lasciare i contatti.
// Solo per le campagne con «Pagina web» accesa. Non mostra mai nomi dei donatori né note di lavoro.
import { useDati, Stati, euro, dataBreve } from '../ui.jsx';

export default function PaginaCampagna() {
  const [, , slug, cid] = location.pathname.split('/');
  const s = useDati(`/pubblico/${encodeURIComponent(slug || '')}/campagna/${encodeURIComponent(cid || '')}`);
  const grazie = new URLSearchParams(location.search).has('grazie');
  return (
    <main className="landing">
      <Stati stato={s} righe={4} vuoto={<p>Pagina non trovata.</p>}>
        {({ ente: e, campagna: c }) => {
          const colore = /^#[0-9a-f]{6}$/i.test(e.colore || '') ? e.colore : '#1d3a6b';
          const quota = c.obiettivo_cent ? Math.min(100, Math.round(c.raccolto_cent / c.obiettivo_cent * 100)) : null;
          document.title = `${c.nome}, ${e.nome}`;
          return (<article style={{ '--colore-ente': colore }}>
            <header className="landing__testa">{e.logo && <img src={e.logo} alt="" className="landing__logo" />}<p className="landing__ente">{e.nome}</p></header>
            <h1>{c.nome}</h1>
            {(c.tipo || c.luogo || c.citta || c.dal) && <p className="landing__meta">{[c.tipo, [c.luogo, c.citta].filter(Boolean).join(', '), c.dal && `${dataBreve(c.dal)}${c.al ? ` – ${dataBreve(c.al)}` : ''}`].filter(Boolean).join(' · ')}</p>}
            {c.descrizione && <p className="landing__testo">{c.descrizione}</p>}
            {c.oggetto && <p><strong>A cosa serve:</strong> {c.oggetto}</p>}
            <section className="landing__raccolta" aria-label="La raccolta">
              <p><strong className="landing__cifra">{euro(c.raccolto_cent)}</strong>{c.obiettivo_cent ? ` raccolti su ${euro(c.obiettivo_cent)}` : ' raccolti'}{c.donatori ? `, da ${c.donatori} ${c.donatori === 1 ? 'persona' : 'persone'}` : ''}</p>
              {quota != null && <div className="landing__barra" role="progressbar" aria-valuenow={quota} aria-valuemin="0" aria-valuemax="100" aria-label="Avanzamento"><span style={{ width: quota + '%' }} /></div>}
            </section>
            <section className="landing__dona"><h2>Come donare</h2>
              {e.link_dona && <p><a className="landing__bottone" href={e.link_dona}>Dona ora</a></p>}
              {e.iban && <p>Con un bonifico: IBAN <strong>{e.iban}</strong>{e.intestatario_iban ? `, intestato a ${e.intestatario_iban}` : ''}. Nella causale scrivi «{c.nome}».</p>}
              {e.cinque_mille && <p>Con il 5 per mille: firma nel riquadro del Terzo settore e scrivi il codice fiscale <strong>{e.cinque_mille}</strong>.</p>}
              {c.premi && <p>Per chi dona: {c.premi}.</p>}
              {e.inviti.length > 0 && <p>{e.inviti.map(x => <a key={x.url} className="landing__bottone landing__bottone--secondario" href={x.url}>{x.testo}</a>)}</p>}
            </section>
            {e.modulo && <section className="landing__modulo"><h2>Restiamo in contatto</h2>
              {grazie ? <p role="status">Grazie! {e.nome} ha ricevuto i tuoi dati.</p> : <form method="post" action={e.modulo}>
                <input type="hidden" name="ritorno" value={`${location.origin}${location.pathname}?grazie`} />
                <input type="hidden" name="messaggio" value={`Dalla pagina della campagna «${c.nome}»`} />
                <label className="campo"><span className="campo__etichetta">Nome</span><input name="nome" autoComplete="given-name" /></label>
                <label className="campo"><span className="campo__etichetta">Email</span><input name="email" type="email" required autoComplete="email" /></label>
                {/* trappola per i robot: le persone non lo vedono */}
                <input name="sito_web" tabIndex="-1" autoComplete="off" className="landing__trappola" aria-hidden="true" />
                <label className="scelta"><input type="checkbox" name="consenso" value="si" />Voglio ricevere notizie e appelli da {e.nome}</label>
                <p className="landing__meta">I dati li tratta {e.nome} solo per questo. Puoi chiedere di cancellarli quando vuoi.</p>
                <button className="btn btn--primario">Invia</button>
              </form>}</section>}
            {e.sito && <p className="landing__meta"><a href={e.sito}>{e.sito.replace(/^https?:\/\//, '')}</a></p>}
          </article>);
        }}
      </Stati>
    </main>);
}
