// Pagine da stampare o salvare in PDF dal browser: ricevuta, prospetto della raccolta, Mod. A del 5 per mille. Niente librerie PDF.
import { usePercorso, Link } from '../router.jsx';
import { useOrg, useDati, Stati, dataBreve, dataLunga, euro, oggiISO } from '../ui.jsx';

// Firma: nome, ruolo e immagine del firmatario incaricato; senza firmatario, la riga da firmare a mano.
function Firma({ org, f, luogo }) {
  return (
    <div className="stampa__firma">{luogo && <p>{luogo}</p>}
      {f ? <>{f.ha_firma && <img className="firma-img firma-img--stampa" src={`/api/org/${org.slug}/firmatari/${f.id}/firma`} alt="" />}<p>{f.nome}<br />{f.ruolo}</p></>
        : <p>Il legale rappresentante ______________________</p>}
    </div>);
}

function Ricevuta({ org, id }) {
  const r = useDati(`/org/${org.slug}/donazioni/${id}`);
  return (
    <Stati stato={r} vuoto={null}>
      {x => (<>
        <h1>Ricevuta n. {x.ricevuta}/{x.anno}{x.annullata ? ' (ANNULLATA)' : ''}</h1>
        <p className="stampa__sotto">{x.ente.nome}{x.ente.comune ? `, ${x.ente.comune}` : ''}{x.ente.codice_fiscale ? ` · C.F. ${x.ente.codice_fiscale}` : ''}</p>
        <div className="prosa stampa__corpo">{x.righe.map(t => <p key={t}>{t}</p>)}</div>
        <Firma org={org} f={x.firmatario} luogo={`${x.ente.comune || 'Luogo'}, ${dataLunga(oggiISO())}`} /></>)}
    </Stati>);
}

function Raccolta({ org, id }) {
  const r = useDati(`/org/${org.slug}/campagne/${id}`);
  return (
    <Stati stato={r} vuoto={null}>
      {c => (<>
        <h1>Rendiconto della raccolta: {c.nome}</h1>
        <p className="stampa__sotto">{c.ente.nome}. {c.dal ? `Dal ${dataLunga(c.dal)}` : ''}{c.al ? ` al ${dataLunga(c.al)}` : ''}. {c.pubblica ? 'Raccolta pubblica occasionale (art. 87 c.6 D.Lgs. 117/2017).' : ''}</p>
        <h2>Entrate</h2>
        <table className="tabella tabella--stampa"><thead><tr><th>Data</th><th>Da</th><th className="num">Importo</th></tr></thead>
          <tbody>{c.donazioni.map(x => <tr key={x.id}><td>{dataBreve(x.data)}</td><td>{x.chi}</td><td className="num">{euro(x.importo_cent)}</td></tr>)}
            <tr><td colSpan="2"><strong>Totale entrate</strong></td><td className="num"><strong>{euro(c.entrate_cent)}</strong></td></tr></tbody></table>
        <h2>Spese</h2>
        <table className="tabella tabella--stampa"><thead><tr><th>Data</th><th>Descrizione</th><th className="num">Importo</th></tr></thead>
          <tbody>{c.spese.map(s => <tr key={s.id}><td>{dataBreve(s.data)}</td><td>{s.descrizione}</td><td className="num">{euro(s.importo_cent)}</td></tr>)}
            <tr><td colSpan="2"><strong>Totale spese</strong></td><td className="num"><strong>{euro(c.spese_cent)}</strong></td></tr></tbody></table>
        <p><strong>Saldo: {euro(c.saldo_cent)}</strong></p>
        <Firma org={org} f={c.firmatario} /></>)}
    </Stati>);
}

function ModA({ org, id }) {
  const r = useDati(`/org/${org.slug}/cinque-mille/${id}`);
  return (
    <Stati stato={r} vuoto={null}>
      {x => (<>
        <h1>Rendiconto del contributo 5 per mille (Mod. A)</h1>
        <p className="stampa__sotto">Bozza preparata con JazzDonor sullo schema del Mod. A (DD 257 del 2026-10-15): ricopiala sul modello ufficiale.</p>
        <h2>Anagrafica</h2>
        <p>{x.ente.nome}{x.ente.codice_fiscale ? `, C.F. ${x.ente.codice_fiscale}` : ''}. Anno finanziario {x.anno_finanziario}. Importo percepito {euro(x.importo_cent)}, incassato il {dataLunga(x.data_incasso)}.</p>
        <h2>Rendiconto</h2>
        <table className="tabella tabella--stampa"><thead><tr><th>Voce</th><th className="num">Importo</th></tr></thead>
          <tbody>{Object.entries(x.voci).map(([k, n]) => <tr key={k}><td>{k}. {n}</td><td className="num">{euro(x.per_voce[k])}</td></tr>)}
            <tr><td><strong>Totale</strong></td><td className="num"><strong>{euro(x.totale)}</strong></td></tr></tbody></table>
        <h2>Relazione illustrativa</h2>
        <div className="stampa__testo">{x.relazione || '(da scrivere)'}</div>
        <h2>Elenco dei giustificativi (da non pubblicare)</h2>
        <table className="tabella tabella--stampa"><thead><tr><th>Voce</th><th>Pagato il</th><th className="num">Importo</th><th>Descrizione</th></tr></thead>
          <tbody>{x.spese.map(s => <tr key={s.id}><td>{s.voce}</td><td>{dataBreve(s.data)}</td><td className="num">{euro(s.importo_cent)}</td><td>{s.descrizione}</td></tr>)}</tbody></table>
        <Firma org={org} f={x.firmatario} /></>)}
    </Stati>);
}

export default function Stampa() {
  const { org } = useOrg();
  const { percorso } = usePercorso();
  const [, , cosa, id] = percorso.split('/');
  const indietro = { ricevuta: '/donazioni', raccolta: '/campagne', 'cinque-mille': '/cinque-mille' }[cosa] || '/oggi';
  return (
    <main className="stampa">
      <p className="stampa__comandi"><Link a={indietro} className="btn">Indietro</Link><button type="button" className="btn btn--primario" onClick={() => print()}>Stampa o salva in PDF</button></p>
      {cosa === 'ricevuta' && <Ricevuta org={org} id={id} />}
      {cosa === 'raccolta' && <Raccolta org={org} id={id} />}
      {cosa === 'cinque-mille' && <ModA org={org} id={id} />}
    </main>);
}
