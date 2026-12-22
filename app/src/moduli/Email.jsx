// Email: scrivi con l'editor (grassetto, corsivo, link, elenchi, segnaposto), salva modelli anche in più lingue, allega documenti dell'ente,
// manda da Brevo o dal vostro Gmail/Outlook, lega l'invio a una campagna. Sequenze che partono da sole. Invii con le risposte arrivate nell'Inbox.
import { useRef, useState } from 'react';
import { api } from '../api.js';
import { Link, usePercorso, impostaParametro } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, Errore, dataBreve } from '../ui.jsx';
import { LINGUE } from './Donatori.jsx';

const STATI = { inviata: ['Inviata', 'tag--fatto'], prova: ['In prova', ''], errore: ['Errore', 'tag--urgente'] };
const NOMI_SEGNAPOSTO = { nome: 'Nome', cognome: 'Cognome', ente: 'Ente', importo: 'Importo del dono', data: 'Data del dono', ultimo_dono: 'Ultimo dono', ultima_data: 'Data ultimo dono',
  totale_anno: "Totale dell'anno", campagna: 'Campagna', link_campagna: 'Link della campagna' };
const nomeDi = x => x.tipo === 'azienda' ? x.ragione_sociale : `${x.nome || ''} ${x.cognome || ''}`.trim() || x.email;

// Editor: una textarea con i bottoni che scrivono i segni (** **, * *, [testo](link), «- »). L'anteprima mostra il risultato.
function Editor({ valore, cambia, segnaposto, placeholder }) {
  const r = useRef(null);
  const avvolgi = (prima, dopo = prima, vuoto = 'testo') => {
    const el = r.current, a = el.selectionStart, b = el.selectionEnd, sel = valore.slice(a, b) || vuoto;
    cambia(valore.slice(0, a) + prima + sel + dopo + valore.slice(b));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + prima.length, a + prima.length + sel.length); });
  };
  const link = () => { const u = prompt('Indirizzo del link (https://…)'); if (u && /^https?:\/\//.test(u)) avvolgi('[', `](${u})`, 'clicca qui'); };
  const elenco = () => { const el = r.current, a = valore.lastIndexOf('\n', el.selectionStart - 1) + 1; cambia(valore.slice(0, a) + '- ' + valore.slice(a)); };
  return (
    <div className="editor">
      <div className="editor__barra" role="toolbar" aria-label="Formato">
        <button type="button" className="btn btn--piccolo" onClick={() => avvolgi('**')} title="Grassetto"><strong>G</strong></button>
        <button type="button" className="btn btn--piccolo" onClick={() => avvolgi('*')} title="Corsivo"><em>C</em></button>
        <button type="button" className="btn btn--piccolo" onClick={link}>Link</button>
        <button type="button" className="btn btn--piccolo" onClick={elenco}>Elenco</button>
        <select aria-label="Inserisci un segnaposto" value="" onChange={e => e.target.value && avvolgi(`{${e.target.value}}`, '', '')}>
          <option value="">Inserisci…</option>{segnaposto.map(k => <option key={k} value={k}>{NOMI_SEGNAPOSTO[k] || k}</option>)}</select>
      </div>
      <textarea ref={r} rows={10} value={valore} placeholder={placeholder} onChange={e => cambia(e.target.value)} aria-label="Testo" />
    </div>);
}

function ScegliDocumenti({ scelti, cambia }) {
  const { org } = useOrg();
  const d = useDati(`/org/${org.slug}/documenti`);
  if (!d.dati?.length) return <p className="tabella__meta">Per allegare file caricali prima in <Link a="/ente">Ente</Link>, Documenti.</p>;
  return (
    <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Allegati</legend>
      {d.dati.slice(0, 60).map(x => <label key={x.id} className="scelta"><input type="checkbox" checked={scelti.includes(x.id)} onChange={e => cambia(e.target.checked ? [...scelti, x.id] : scelti.filter(y => y !== x.id))} />{x.nome}</label>)}
    </fieldset>);
}

function Componi({ d, donatori, ricarica }) {
  const { org } = useOrg();
  const campagne = useDati(`/org/${org.slug}/campagne`);
  const vuoto = { tipo: 'appello', modello: '', via: 'brevo', campagna_id: '', oggetto: '', testo: '', allegati: [] };
  const [v, setV] = useState(vuoto), [scelti, setScelti] = useState([]), [cerca, setCerca] = useState('');
  const [ant, setAnt] = useState(null), [errore, setErrore] = useState(''), [esito, setEsito] = useState(''), [attesa, setAttesa] = useState(false);
  const cambia = (k, x) => { setV(s => ({ ...s, [k]: x })); setAnt(null); };
  const nomiModelli = [...new Set(d.salvati.map(m => m.nome))];
  const scegliModello = nome => {
    const m = d.salvati.find(x => x.nome === nome && x.lingua === 'it') || d.salvati.find(x => x.nome === nome);
    setV(s => ({ ...s, modello: nome, ...(m && { tipo: m.tipo, oggetto: m.oggetto, testo: m.testo, allegati: m.allegati }) })); setAnt(null);
  };
  const dati = () => ({ ...v, donatori: scelti, oggetto: v.oggetto || undefined, testo: v.testo || undefined, campagna_id: v.campagna_id || undefined, modello: v.modello || undefined });
  const anteprima = async () => { setErrore(''); try { setAnt(await api(`/org/${org.slug}/email/anteprima`, { metodo: 'POST', dati: dati() })); } catch (x) { setErrore(x.message); } };
  const manda = async () => {
    if (!confirm(`Mandare l'email a ${ant.riceve.length} persone?`)) return;
    setAttesa(true);
    try { const r = await api(`/org/${org.slug}/email/invia`, { metodo: 'POST', dati: dati() }); setEsito(`Inviate ${r.inviata}, in prova ${r.prova}, errori ${r.errore}, escluse ${r.esclusi}.${r.interrotto ? ` Invio interrotto (${r.interrotto}): chi l'ha già ricevuta è nell'archivio, non rimandarla a loro.` : ''}`); setAnt(null); ricarica(); }
    catch (x) { setErrore(x.message); } finally { setAttesa(false); }
  };
  const salvaModello = async () => {
    const nome = prompt('Nome del modello (per una versione in un\'altra lingua usa lo stesso nome)', v.modello || ''); if (!nome) return;
    const lingua = prompt(`Lingua: ${Object.entries(LINGUE).map(([k, n]) => `${k} = ${n}`).join(', ')}`, 'it'); if (!lingua) return;
    try { await api(`/org/${org.slug}/email-modelli`, { metodo: 'POST', dati: { nome, lingua, tipo: v.tipo, oggetto: v.oggetto || d.modelli[v.tipo].oggetto, testo: v.testo || d.modelli[v.tipo].testo, allegati: v.allegati } });
      setEsito(`Modello «${nome}» salvato (${LINGUE[lingua] || lingua}).`); ricarica(); } catch (x) { setErrore(x.message); }
  };
  const collegati = async () => { try { const c = await api(`/org/${org.slug}/campagne/${v.campagna_id}`); setScelti(c.collegati.map(x => x.id)); setAnt(null); } catch (x) { setErrore(x.message); } };
  const marketing = v.tipo === 'appello' || v.tipo === 'newsletter';
  const possibili = donatori.filter(x => x.email && (!marketing || (!x.opposto_marketing && x.consenso_email)) && (v.tipo !== 'sollecito' || !x.opposto_marketing));
  const visti = donatori.filter(x => x.email && (!cerca || nomeDi(x).toLowerCase().includes(cerca.toLowerCase())));
  const modello = d.modelli[v.tipo];
  return (
    <section className="sezione foglio modulo">
      <div className="griglia-campi">
        <Campo etichetta="Tipo"><select value={v.tipo} onChange={e => cambia('tipo', e.target.value)}>{['appello', 'newsletter', 'sollecito'].map(k => <option key={k} value={k}>{d.tipi[k]}</option>)}</select></Campo>
        <Campo etichetta="Modello salvato"><select value={v.modello} onChange={e => scegliModello(e.target.value)}><option value="">Nessuno</option>{nomiModelli.map(n => <option key={n} value={n}>{n}</option>)}</select></Campo>
        <Campo etichetta="Da" aiuto={v.via === 'brevo' ? d.mittente || 'Mittente da impostare in Ente' : 'Le risposte tornano nell\'Inbox, nello stesso filo.'}>
          <select value={v.via} onChange={e => cambia('via', e.target.value)}><option value="brevo">Brevo{d.fornitore ? '' : ' (in prova)'}</option>{d.conti.map(c => <option key={c.via} value={c.via}>{c.nome}</option>)}</select></Campo>
        <Campo etichetta="Campagna"><select value={v.campagna_id} onChange={e => cambia('campagna_id', e.target.value)}><option value="">Nessuna</option>{(campagne.dati || []).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Campo>
      </div>
      {v.modello && <p className="tabella__meta">Chi ha un'altra lingua riceve la versione del modello «{v.modello}» nella sua lingua, se c'è: {d.salvati.filter(m => m.nome === v.modello).map(m => LINGUE[m.lingua] || m.lingua).join(', ')}.</p>}
      <Campo etichetta="Oggetto"><input value={v.oggetto} placeholder={modello?.oggetto} onChange={e => cambia('oggetto', e.target.value)} maxLength={200} /></Campo>
      <Campo etichetta="Testo"><Editor valore={v.testo} cambia={x => cambia('testo', x)} segnaposto={d.segnaposto} placeholder={modello?.testo} /></Campo>
      <ScegliDocumenti scelti={v.allegati} cambia={x => cambia('allegati', x)} />
      <fieldset className="scelte"><legend className="campo__etichetta">A chi ({scelti.length} scelti)</legend>
        <p className="vassoio">
          <button type="button" className="btn btn--piccolo" onClick={() => { setScelti(possibili.map(x => x.id)); setAnt(null); }}>{marketing ? 'Tutti quelli con il consenso' : 'Tutti quelli che possono riceverla'} ({possibili.length})</button>
          {v.campagna_id && <button type="button" className="btn btn--piccolo" onClick={collegati}>I collegati alla campagna</button>}
          <button type="button" className="btn btn--piccolo btn--testo" onClick={() => setScelti([])}>Nessuno</button>
          <input type="search" placeholder="Cerca un nome" value={cerca} onChange={e => setCerca(e.target.value)} aria-label="Cerca un donatore" /></p>
        <div className="scelte scelte--riga">{visti.slice(0, 200).map(x => <label key={x.id} className="scelta"><input type="checkbox" checked={scelti.includes(x.id)} onChange={c => { setScelti(c.target.checked ? [...scelti, x.id] : scelti.filter(y => y !== x.id)); setAnt(null); }} />
          {nomeDi(x)}{x.lingua && x.lingua !== 'it' ? ` (${x.lingua})` : ''}</label>)}</div>
      </fieldset>
      <Errore testo={errore} />
      <div className="modulo__azioni"><button type="button" className="btn" disabled={!scelti.length} onClick={anteprima}>Anteprima</button><button type="button" className="btn btn--testo" onClick={salvaModello}>Salva come modello</button></div>
      {ant && <div className="modulo">
        <p><strong>Riceveranno: {ant.riceve.length}</strong>{Object.keys(ant.lingue).length > 1 && ` (${Object.entries(ant.lingue).map(([l, n]) => `${n} in ${(LINGUE[l] || l).toLowerCase()}`).join(', ')})`}.
          {ant.esclusi.length > 0 && ` Esclusi ${ant.esclusi.length}: ${ant.esclusi.map(x => `${x.chi} (${x.motivo})`).join('; ')}.`}</p>
        {ant.esempio && <div className="foglio"><p><strong>{ant.esempio.oggetto}</strong> <span className="tabella__meta">esempio con il primo donatore</span></p>
          {/* sandbox senza permessi: l'anteprima non esegue nulla */}
          <iframe className="anteprima-email" sandbox="" title="Anteprima dell'email" srcDoc={ant.html} /></div>}
        <p className={ant.riceve.length > ant.massimo ? 'avviso' : 'tabella__meta'}><span>
          {ant.gratuito ? <>Con il piano gratuito di Cloudflare si mandano al massimo <strong>{ant.massimo} email per invio</strong> da questo mittente{v.allegati.length ? ' con questi allegati' : ''}: oltre, Cloudflare ferma l'invio a metà.
            Per liste più lunghe dividi l'invio in più volte, oppure passa al piano a pagamento (Workers Paid) e imposta SOTTORICHIESTE come spiega il README:{' '}
            <a href="https://developers.cloudflare.com/workers/platform/pricing/" target="_blank" rel="noreferrer">come cambiare piano su Cloudflare</a>.</>
            : <>Al massimo <strong>{ant.massimo} email per invio</strong> da questo mittente.</>}
          {ant.riceve.length > ant.massimo && <> Ora ne hai scelte {ant.riceve.length}: togline {ant.riceve.length - ant.massimo}.</>}</span></p>
        {ant.oggi != null && <p className={ant.riceve.length > ant.oggi ? 'avviso' : 'tabella__meta'}><span>Brevo manda al massimo {ant.al_giorno} email al giorno per tutta l'installazione (piano gratuito; con un piano più grande si alza con EMAIL_AL_GIORNO, vedi il README): <strong>oggi ne restano {ant.oggi}</strong>.{ant.riceve.length > ant.oggi && ' Le altre mandale domani.'}</span></p>}
        <div className="modulo__azioni"><button type="button" className="btn btn--primario" disabled={!ant.riceve.length || ant.riceve.length > ant.massimo || (ant.oggi != null && ant.riceve.length > ant.oggi) || attesa} onClick={manda}>{attesa ? 'Mando…' : 'Manda'}</button></div>
      </div>}
      {esito && <p className="nastro" role="status">{esito}</p>}
    </section>);
}

function Modelli({ d, ricarica }) {
  const { org } = useOrg();
  const togli = async m => { if (!confirm(`Togliere «${m.nome}» (${LINGUE[m.lingua] || m.lingua})?`)) return; await api(`/org/${org.slug}/email-modelli/${m.id}`, { metodo: 'DELETE' }); ricarica(); };
  return (
    <section className="sezione"><h2>Modelli salvati</h2>
      {d.salvati.length ? <table className="tabella"><thead><tr><th>Nome</th><th>Lingua</th><th>Tipo</th><th>Oggetto</th><th /></tr></thead>
        <tbody>{d.salvati.map(m => <tr key={m.id}><td>{m.nome}</td><td>{LINGUE[m.lingua] || m.lingua}</td><td>{d.tipi[m.tipo]}</td><td>{m.oggetto}{m.allegati.length ? <span className="tabella__meta">{m.allegati.length} allegati</span> : null}</td>
          <td><Scrive><button type="button" className="btn btn--piccolo btn--testo" onClick={() => togli(m)}>Togli</button></Scrive></td></tr>)}</tbody></table>
        : <p className="tabella__meta">Nessun modello: scrivi un'email nella scheda Scrivi e premi «Salva come modello». Per la versione inglese salva con lo stesso nome e lingua «en».</p>}
    </section>);
}

function Sequenze({ d, donatori }) {
  const { org } = useOrg();
  const s = useDati(`/org/${org.slug}/sequenze`);
  const nomi = [...new Set(d.salvati.map(m => m.nome))];
  const vuota = { nome: '', quando: 'manuale', passi: [{ giorni: 0, modello: nomi[0] || '' }], attiva: true };
  const [v, setV] = useState(null), [errore, setErrore] = useState(''), [esito, setEsito] = useState(''), [iscrivi, setIscrivi] = useState(null), [scelti, setScelti] = useState([]);
  const passo = (i, k, x) => setV({ ...v, passi: v.passi.map((p, j) => j === i ? { ...p, [k]: x } : p) });
  const salva = async e => { e.preventDefault(); setErrore(''); try { await api(`/org/${org.slug}/sequenze${v.id ? '/' + v.id : ''}`, { metodo: v.id ? 'PUT' : 'POST', dati: v }); setV(null); s.ricarica(); } catch (x) { setErrore(x.message); } };
  const togli = async x => { if (!confirm(`Togliere la sequenza «${x.nome}»? Le email già mandate restano nell'archivio.`)) return; await api(`/org/${org.slug}/sequenze/${x.id}`, { metodo: 'DELETE' }); s.ricarica(); };
  const manda = async () => { setEsito(''); try { const r = await api(`/org/${org.slug}/sequenze/esegui`, { metodo: 'POST' }); setEsito(`${r.mandate} email delle sequenze mandate.`); s.ricarica(); } catch (x) { setEsito(x.message); } };
  const iscriviScelti = async () => { try { await api(`/org/${org.slug}/sequenze/${iscrivi.id}/iscrivi`, { metodo: 'POST', dati: { donatori: scelti } }); setIscrivi(null); setScelti([]); s.ricarica(); } catch (x) { setErrore(x.message); } };
  return (
    <section className="sezione"><div className="sezione__testa"><h2>Sequenze</h2>
      <Scrive><button type="button" className="btn btn--piccolo" onClick={manda}>Manda ora i passi di oggi</button>
        <button type="button" className="btn btn--piccolo" disabled={!nomi.length} onClick={() => setV(vuota)}>Nuova sequenza</button></Scrive></div>
      <p className="tabella__meta">Email che partono da sole: per esempio il grazie subito, una notizia dopo 30 giorni, un invito dopo 90. Ogni passo usa un modello salvato, nella lingua del donatore; consensi e opposizioni valgono come sempre. {!nomi.length && 'Salva prima almeno un modello.'}</p>
      {esito && <p className="nastro" role="status">{esito}</p>}
      <Stati stato={s} vuoto={null}>{x => x.sequenze.length ? <table className="tabella"><thead><tr><th>Sequenza</th><th>Quando si entra</th><th>Passi</th><th className="num">In corso</th><th /></tr></thead>
        <tbody>{x.sequenze.map(q => <tr key={q.id} className={q.attiva ? '' : 'riga--spenta'}><td>{q.nome}{!q.attiva && <span className="tabella__meta">Ferma</span>}</td><td>{x.quando[q.quando]}</td>
          <td>{q.passi.map(p => `${p.giorni === 0 ? 'subito' : `dopo ${p.giorni} gg`}: ${p.modello}`).join(' · ')}</td><td className="num">{q.in_corso}<span className="tabella__meta">su {q.iscritti}</span></td>
          <td><Scrive>{q.quando === 'manuale' && <button type="button" className="btn btn--piccolo" onClick={() => setIscrivi(q)}>Iscrivi</button>}
            <button type="button" className="btn btn--piccolo" onClick={() => setV({ ...q, attiva: !!q.attiva })}>Cambia</button><button type="button" className="btn btn--piccolo btn--testo" onClick={() => togli(q)}>Togli</button></Scrive></td></tr>)}</tbody></table>
        : <p className="tabella__meta">Nessuna sequenza.</p>}</Stati>
      {iscrivi && <div className="foglio modulo"><p><strong>Iscrivi a «{iscrivi.nome}»</strong>: partono da oggi.</p>
        <div className="scelte scelte--riga">{donatori.filter(x => x.email && !x.opposto_marketing).slice(0, 300).map(x => <label key={x.id} className="scelta"><input type="checkbox" checked={scelti.includes(x.id)} onChange={c => setScelti(c.target.checked ? [...scelti, x.id] : scelti.filter(y => y !== x.id))} />{nomeDi(x)}</label>)}</div>
        <div className="modulo__azioni"><button type="button" className="btn btn--primario" disabled={!scelti.length} onClick={iscriviScelti}>Iscrivi {scelti.length}</button><button type="button" className="btn" onClick={() => setIscrivi(null)}>Annulla</button></div></div>}
      {v && <form className="foglio modulo" onSubmit={salva}>
        <div className="griglia-campi">
          <Campo etichetta="Nome"><input value={v.nome} onChange={e => setV({ ...v, nome: e.target.value })} required maxLength={100} placeholder="Benvenuto ai nuovi donatori" /></Campo>
          <Campo etichetta="Quando si entra"><select value={v.quando} onChange={e => setV({ ...v, quando: e.target.value })}>{Object.entries(s.dati?.quando || {}).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
        </div>
        {v.passi.map((p, i) => <div key={i} className="vassoio">
          <Campo etichetta="Dopo quanti giorni"><input type="number" min="0" max="730" value={p.giorni} onChange={e => passo(i, 'giorni', e.target.value)} required /></Campo>
          <Campo etichetta="Modello"><select value={p.modello} onChange={e => passo(i, 'modello', e.target.value)} required><option value="">Scegli…</option>{nomi.map(n => <option key={n} value={n}>{n}</option>)}</select></Campo>
          {v.passi.length > 1 && <button type="button" className="btn btn--piccolo btn--testo" onClick={() => setV({ ...v, passi: v.passi.filter((_, j) => j !== i) })}>Togli il passo</button>}
        </div>)}
        <p><button type="button" className="btn btn--piccolo" onClick={() => setV({ ...v, passi: [...v.passi, { giorni: (Number(v.passi.at(-1)?.giorni) || 0) + 30, modello: nomi[0] }] })}>Aggiungi un passo</button></p>
        <label className="scelta"><input type="checkbox" checked={v.attiva} onChange={e => setV({ ...v, attiva: e.target.checked })} />Attiva</label>
        <Errore testo={errore} />
        <div className="modulo__azioni"><button className="btn btn--primario">Salva</button><button type="button" className="btn" onClick={() => setV(null)}>Annulla</button></div>
      </form>}
    </section>);
}

function Invii({ d, parte }) {
  const { org } = useOrg();
  const [aperta, setAperta] = useState(null);
  const apri = async x => setAperta(aperta?.id === x.id ? null : await api(`/org/${org.slug}/email/${x.id}`));
  return (<>
    {parte === 'invii' && <section className="sezione"><h2>Invii</h2>
      {d.invii.length ? <table className="tabella"><thead><tr><th>Giorno</th><th>Oggetto</th><th className="num">Persone</th><th>Esito</th><th className="num">Risposte</th></tr></thead>
        <tbody>{d.invii.map(x => <tr key={x.giorno + x.oggetto + x.tipo}><td>{dataBreve(x.giorno)}</td><td>{x.oggetto}<span className="tabella__meta">{[d.tipi[x.tipo], x.campagna && `campagna ${x.campagna}`, x.sequenza && `sequenza ${x.sequenza}`, x.via && x.via !== 'brevo' && `da ${x.via.split(':').slice(1).join(':')}`].filter(Boolean).join(' · ')}</span></td>
          <td className="num">{x.n}</td><td>{[x.inviate && `${x.inviate} inviate`, x.prova && `${x.prova} in prova`, x.errori && `${x.errori} errori`].filter(Boolean).join(', ')}</td>
          <td className="num">{x.risposte ? <Link a={`/inbox?motivo=${x.tipo}`}>{x.risposte}</Link> : '—'}</td></tr>)}</tbody></table> : <p className="tabella__meta">Nessuna email.</p>}
    </section>}
    {parte === 'archivio' && <section className="sezione"><h2>Archivio</h2>
      {d.archivio.length ? <table className="tabella"><thead><tr><th>Quando</th><th>A chi</th><th>Oggetto</th><th>Stato</th></tr></thead>
        <tbody>{d.archivio.map(x => <tr key={x.id}><td>{dataBreve(x.quando.slice(0, 10))}</td><td>{x.destinatario}<span className="tabella__meta">{d.tipi[x.tipo]}</span></td>
          <td><button type="button" className="collegamento" onClick={() => apri(x)}>{x.oggetto}</button>{aperta?.id === x.id && <pre className="bozza">{aperta.testo}</pre>}</td>
          <td><span className={'tag ' + STATI[x.stato][1]}>{STATI[x.stato][0]}</span>{x.errore && <span className="tabella__meta">{x.errore}</span>}</td></tr>)}</tbody></table> : <p className="tabella__meta">Nessuna email.</p>}
    </section>}
  </>);
}

// Come le pagine di JazzGrant: una scheda per volta (?vista=).
const VISTE = [['scrivi', 'Scrivi'], ['modelli', 'Modelli'], ['sequenze', 'Sequenze'], ['invii', 'Invii'], ['archivio', 'Archivio']];
export default function Email() {
  const { org } = useOrg();
  const { parametri } = usePercorso();
  const vista = VISTE.some(([k]) => k === parametri.get('vista')) ? parametri.get('vista') : 'scrivi';
  const e = useDati(`/org/${org.slug}/email`);
  const donatori = useDati(`/org/${org.slug}/donatori`);
  return (
    <>
      <Testata titolo="Email" sotto="Appelli, newsletter e solleciti, personalizzati con la storia di ogni donatore e nella sua lingua. Ricevute e ringraziamenti partono dalle Donazioni. Le risposte arrivano nell'Inbox." />
      <Stati stato={e} vuoto={null}>
        {d => (<>
          {!d.fornitore && !d.conti.length && <p className="nastro nastro--pagina">Nessun invio configurato: le email restano «in prova» nell'archivio. Per mandarle davvero: la chiave di Brevo sul server, oppure collega Gmail o Outlook in <Link a="/impostazioni">Impostazioni</Link>.</p>}
          {!d.mittente && <p className="nastro nastro--pagina">Manca l'indirizzo del mittente per Brevo: impostalo in <Link a="/ente">Ente</Link>.</p>}
          <div className="schede" role="tablist" aria-label="Viste delle email">
            {VISTE.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={vista === k} className="scheda" onClick={() => impostaParametro('vista', k)}>{n}</button>)}
          </div>
          {vista === 'scrivi' ? <Scrive><Componi d={d} donatori={donatori.dati || []} ricarica={e.ricarica} /></Scrive>
            : vista === 'modelli' ? <Modelli d={d} ricarica={e.ricarica} />
            : vista === 'sequenze' ? <Sequenze d={d} donatori={donatori.dati || []} />
            : <Invii d={d} parte={vista} />}
        </>)}
      </Stati>
    </>);
}
