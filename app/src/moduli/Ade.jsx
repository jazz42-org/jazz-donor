// Comunicazione delle donazioni all'Agenzia delle Entrate: anteprima, file EON00, protocollo dell'invio.
import { useState } from 'react';
import { api } from '../api.js';
import { usePercorso, impostaParametro, Link } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Scrive, Campo, useModulo, Errore, Invia, euro, dataLunga, oggiISO } from '../ui.jsx';

function Registra({ anno, fatto }) {
  const { org } = useOrg();
  const m = useModulo({ tipologia: '0' }, async v => { await api(`/org/${org.slug}/ade/${anno}/invii`, { metodo: 'POST', dati: v }); fatto(); });
  return (
    <form className="vassoio" onSubmit={m.manda}>
      <Campo etichetta="Tipo di invio"><select {...m.campo('tipologia')}><option value="0">Ordinario</option><option value="1">Sostitutivo</option><option value="2">Annullamento</option></select></Campo>
      <Campo etichetta="Protocollo ricevuto (17 cifre)"><input {...m.campo('protocollo', { required: true, pattern: '\\d{17}', inputMode: 'numeric' })} /></Campo>
      {m.v.tipologia !== '0' && <Campo etichetta="Protocollo sostituito"><input {...m.campo('protocollo_sostituito', { pattern: '\\d{17}', inputMode: 'numeric' })} /></Campo>}
      <Invia attesa={m.attesa}>Registra l'invio</Invia><Errore testo={m.errore} />
    </form>);
}

export default function Ade() {
  const { org } = useOrg();
  const { parametri } = usePercorso();
  const anno = +(parametri.get('anno') || +oggiISO().slice(0, 4) - (oggiISO().slice(5) < '03-17' ? 1 : 0));
  const a = useDati(`/org/${org.slug}/ade/${anno}`);
  const [tip, setTip] = useState('0'), [prot, setProt] = useState('');
  const file = `/api/org/${org.slug}/ade/${anno}/file?tipologia=${tip}${tip !== '0' ? `&protocollo=${prot}` : ''}`;
  if (!org.ade) return (<><Testata titolo="Agenzia delle Entrate" /><div className="vuoto"><p>Per il tipo di ente scelto ({org.tipo_nome}) non c'è la comunicazione delle donazioni. Cambia il tipo in <Link a="/ente">Ente</Link> se è sbagliato.</p></div></>);
  return (
    <>
      <Testata titolo="Comunicazione all'Agenzia delle Entrate" sotto="Le donazioni dell'anno delle persone fisiche, per la dichiarazione precompilata. JazzDonor prepara il file; lo controlli e lo invii tu."
        azioni={<label className="campo campo--riga"><span className="campo__etichetta">Donazioni del</span>
          <select value={anno} onChange={e => impostaParametro('anno', e.target.value)}>{Array.from({ length: 4 }, (_, i) => +oggiISO().slice(0, 4) - i).map(y => <option key={y}>{y}</option>)}</select></label>} />
      <Stati stato={a} vuoto={null}>
        {d => (<>
          <p><strong>Da inviare entro il {dataLunga(d.scadenza)}.</strong> {org.entrate_oltre_soglia ? 'Obbligatoria: entrate oltre 220.000 €.' : 'Sotto 220.000 € di entrate è facoltativa; per le donazioni dal 2026 potrebbe diventare obbligatoria per tutti gli ETS (da verificare).'}</p>
          {d.problema && <p className="nastro nastro--pagina" role="alert">{d.problema} Completa i dati in <Link a="/ente">Ente</Link>.</p>}
          <section className="sezione"><h2>Nel file: {d.righe.length === 1 ? '1 donatore' : `${d.righe.length} donatori`}, {d.totale_euro.toLocaleString('it-IT')} € {d.rimborsi ? `e ${d.rimborsi} rimborsi` : ''}</h2>
            {d.righe.length > 0 && <table className="tabella"><thead><tr><th>Donatore</th><th>Codice fiscale</th><th className="num">Donazioni</th><th className="num">Totale</th><th className="num">Nel file</th></tr></thead>
              <tbody>{d.righe.map(r => <tr key={r.cf}><td>{r.chi}</td><td>{r.cf}</td><td className="num">{r.donazioni}</td><td className="num">{euro(r.importo_cent)}</td><td className="num">{r.euro} €</td></tr>)}</tbody></table>}
            <p className="tabella__meta">Un totale per codice fiscale, in euro interi: da 0,50 € in su si arrotonda per eccesso (specifiche AdE).</p>
          </section>
          {d.esclusi.length > 0 && <section className="sezione"><h2>Fuori dal file: {d.esclusi.length}</h2>
            <table className="tabella"><thead><tr><th>Donatore</th><th className="num">Importo</th><th>Perché</th></tr></thead>
              <tbody>{d.esclusi.map((e, i) => <tr key={i}><td>{e.chi}</td><td className="num">{euro(e.importo_cent)}</td><td>{e.motivo}</td></tr>)}</tbody></table>
            <p className="tabella__meta">Se manca un codice fiscale, aggiungilo nella scheda del donatore e torna qui.</p></section>}
          <section className="sezione"><h2>Scarica e invia</h2>
            <ol className="passi">
              <li><div className="vassoio"><Campo etichetta="Tipo di invio"><select value={tip} onChange={e => setTip(e.target.value)}><option value="0">Ordinario</option><option value="1">Sostitutivo</option><option value="2">Annullamento</option></select></Campo>
                {tip !== '0' && <Campo etichetta="Protocollo da sostituire o annullare"><input value={prot} onChange={e => setProt(e.target.value)} inputMode="numeric" /></Campo>}
                <a className={'btn btn--primario' + (d.problema ? ' btn--spento' : '')} href={d.problema ? undefined : file} download aria-disabled={!!d.problema}>Scarica il file EON00</a></div></li>
              <li>Controllalo con il software gratuito dell'AdE (<a href="https://www.agenziaentrate.gov.it/portale/schede/comunicazioni/comunicazione-erogazioni-liberali-2018/sw-controllo-comunicaz-erogazioni-liberali" target="_blank" rel="noreferrer">Desktop Telematico, controllo obbligatorio</a>).</li>
              <li>Invialo con Entratel o Fisconline, o tramite un intermediario.</li>
              <li>Registra qui il protocollo della ricevuta: serve per sostituire o annullare.<Scrive><Registra anno={anno} fatto={a.ricarica} /></Scrive></li>
            </ol>
            {d.invii.map(i => <p key={i.id} className="tabella__meta">{['Ordinario', 'Sostitutivo', 'Annullamento'][i.tipologia]} del {i.creato.slice(0, 10)}: protocollo {i.protocollo}, {i.righe} donatori, {i.totale_euro} €</p>)}
            <p className="tabella__meta">Tracciato: <a href="https://www.agenziaentrate.gov.it/portale/it/stbozza-comunicazione-erogazioni-liberali" target="_blank" rel="noreferrer">specifiche tecniche AdE</a> (provv. 83793 del 2024-03-04). Ricontrollale a febbraio: possono cambiare prima del 16 marzo.</p>
          </section>
        </>)}
      </Stati>
    </>);
}
